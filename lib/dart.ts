import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { FinancialMetric, FinancialMetricKey, FinancialRow } from "./types";

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false
});

type CorpCodeItem = {
  corpCode: string;
  corpName: string;
  stockCode?: string;
  modifyDate?: string;
};

type DartApiResponse<T> = {
  status: string;
  message: string;
  list?: T[];
};

let corpCodeCache: Promise<CorpCodeItem[]> | null = null;

export function getDartApiKey() {
  const apiKey = process.env.DART_API_KEY;

  if (!apiKey) {
    throw new Error("DART_API_KEY is not configured.");
  }

  return apiKey;
}

export async function getCorpCodes() {
  if (!corpCodeCache) {
    corpCodeCache = loadCorpCodes();
  }

  return corpCodeCache;
}

async function loadCorpCodes(): Promise<CorpCodeItem[]> {
  const apiKey = getDartApiKey();
  const response = await fetch(
    `https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${apiKey}`,
    {
      cache: "no-store"
    }
  );

  if (!response.ok) {
    throw new Error("Failed to fetch corpCode.xml from OpenDART.");
  }

  const buffer = await response.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const xmlFile = zip.file("CORPCODE.xml");

  if (!xmlFile) {
    throw new Error("CORPCODE.xml not found in OpenDART response.");
  }

  const xml = await xmlFile.async("text");
  const parsed = parser.parse(xml) as {
    result?: {
      list?: Array<{
        corp_code: string;
        corp_name: string;
        stock_code?: string;
        modify_date?: string;
      }>;
    };
  };

  const items = parsed.result?.list ?? [];

  return items
    .filter((item) => item.corp_code && item.corp_name)
    .map((item) => ({
      corpCode: normalizeCorpCode(item.corp_code),
      corpName: item.corp_name,
      stockCode: item.stock_code ? normalizeStockCode(item.stock_code) : undefined,
      modifyDate: item.modify_date
    }));
}

export async function searchCorpByName(query: string) {
  const normalizedQuery = query.trim().toLowerCase();

  if (!normalizedQuery) {
    return [];
  }

  const corpCodes = await getCorpCodes();

  return rankCorpSearchResults(
    corpCodes.filter((item) => item.corpName.toLowerCase().includes(normalizedQuery)),
    normalizedQuery
  ).slice(0, 20);
}

export async function getFinancialData({
  corpCode,
  year,
  reportCode
}: {
  corpCode: string;
  year: string;
  reportCode: string;
}) {
  const preferredOrders = ["CFS", "OFS"] as const;
  let lastError: Error | null = null;
  const normalizedCorpCode = normalizeCorpCode(corpCode);

  for (const fsDiv of preferredOrders) {
    try {
      const rows = await fetchFinancialRows({
        corpCode: normalizedCorpCode,
        year,
        reportCode,
        fsDiv
      });

      if (rows.length === 0) {
        continue;
      }

      const tableRows: FinancialRow[] = rows.map((row) => ({
        accountName: row.account_nm,
        currentAmount: row.thstrm_amount ?? null,
        previousAmount: row.frmtrm_amount ?? null,
        statementType: row.fs_div ?? fsDiv,
        currency: row.currency ?? null
      }));

      const metrics = buildFinancialMetrics(tableRows);

      return {
        rows: tableRows,
        metrics
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error("OpenDART financial API returned an error.");
    }
  }

  if (lastError) {
    throw lastError;
  }

  throw new Error("조회 가능한 재무정보가 없습니다.");
}

async function fetchFinancialRows({
  corpCode,
  year,
  reportCode,
  fsDiv
}: {
  corpCode: string;
  year: string;
  reportCode: string;
  fsDiv: "CFS" | "OFS";
}) {
  const apiKey = getDartApiKey();
  const url = new URL("https://opendart.fss.or.kr/api/fnlttSinglAcntAll.json");

  url.searchParams.set("crtfc_key", apiKey);
  url.searchParams.set("corp_code", corpCode);
  url.searchParams.set("bsns_year", year);
  url.searchParams.set("reprt_code", reportCode);
  url.searchParams.set("fs_div", fsDiv);

  const response = await fetch(url, { cache: "no-store" });

  if (!response.ok) {
    throw new Error("Failed to fetch financial statements from OpenDART.");
  }

  const payload = (await response.json()) as DartApiResponse<{
    account_nm: string;
    thstrm_amount?: string;
    frmtrm_amount?: string;
    currency?: string;
    fs_div?: string;
  }>;

  if (payload.status !== "000") {
    throw new Error(payload.message || "OpenDART financial API returned an error.");
  }

  return payload.list ?? [];
}

export async function getReportReceiptNo({
  corpCode,
  year,
  reportCode
}: {
  corpCode: string;
  year: string;
  reportCode: string;
}) {
  const apiKey = getDartApiKey();
  const url = new URL("https://opendart.fss.or.kr/api/list.json");
  const normalizedCorpCode = normalizeCorpCode(corpCode);

  url.searchParams.set("crtfc_key", apiKey);
  url.searchParams.set("corp_code", normalizedCorpCode);
  url.searchParams.set("bgn_de", `${year}0101`);
  url.searchParams.set("end_de", `${year}1231`);
  url.searchParams.set("pblntf_ty", "A");
  url.searchParams.set("last_reprt_at", "Y");

  const response = await fetch(url, { cache: "no-store" });

  if (!response.ok) {
    throw new Error("Failed to fetch report list from OpenDART.");
  }

  const payload = (await response.json()) as DartApiResponse<{
    report_nm: string;
    rcept_no: string;
  }>;

  if (payload.status !== "000") {
    throw new Error(payload.message || "OpenDART list API returned an error.");
  }

  const reportName = reportCodeToName(reportCode);
  const item = (payload.list ?? []).find((entry) => entry.report_nm.includes(reportName));

  if (!item?.rcept_no) {
    throw new Error("Requested report was not found in OpenDART list.");
  }

  return item.rcept_no;
}

export function buildDocumentDownloadUrl(rceptNo: string) {
  const apiKey = getDartApiKey();
  const url = new URL("https://opendart.fss.or.kr/api/document.xml");

  url.searchParams.set("crtfc_key", apiKey);
  url.searchParams.set("rcept_no", rceptNo);

  return url.toString();
}

function buildFinancialMetrics(rows: FinancialRow[]): FinancialMetric[] {
  const metricDefinitions: Array<{
    key: FinancialMetricKey;
    label: string;
    patterns: string[];
  }> = [
    { key: "revenue", label: "매출액", patterns: ["매출액", "영업수익", "수익(매출액)", "매출총수익"] },
    { key: "operatingIncome", label: "영업이익", patterns: ["영업이익"] },
    { key: "netIncome", label: "당기순이익", patterns: ["당기순이익", "반기순이익", "분기순이익", "연결당기순이익"] },
    { key: "assets", label: "자산총계", patterns: ["자산총계"] },
    { key: "liabilities", label: "부채총계", patterns: ["부채총계"] },
    { key: "equity", label: "자본총계", patterns: ["자본총계"] }
  ];

  return metricDefinitions.map((definition) => {
    const matchedRow = rows.find((row) =>
      definition.patterns.some((pattern) =>
        normalizeAccountName(row.accountName).includes(normalizeAccountName(pattern))
      )
    );

    return {
      key: definition.key,
      label: definition.label,
      value: matchedRow?.currentAmount ?? null,
      currency: matchedRow?.currency ?? null
    };
  });
}

function normalizeAccountName(name: string) {
  return name.replace(/\s+/g, "").toLowerCase();
}

function rankCorpSearchResults(items: CorpCodeItem[], normalizedQuery: string) {
  const deduped = new Map<string, CorpCodeItem>();

  for (const item of items) {
    const key = item.corpName.trim().toLowerCase();
    const existing = deduped.get(key);

    if (!existing || compareCorpPriority(item, existing) < 0) {
      deduped.set(key, item);
    }
  }

  return [...deduped.values()].sort((left, right) => {
    const leftName = left.corpName.toLowerCase();
    const rightName = right.corpName.toLowerCase();

    const leftExact = leftName === normalizedQuery ? 0 : 1;
    const rightExact = rightName === normalizedQuery ? 0 : 1;
    if (leftExact !== rightExact) {
      return leftExact - rightExact;
    }

    return compareCorpPriority(left, right);
  });
}

function compareCorpPriority(left: CorpCodeItem, right: CorpCodeItem) {
  const leftListed = left.stockCode?.trim() ? 0 : 1;
  const rightListed = right.stockCode?.trim() ? 0 : 1;
  if (leftListed !== rightListed) {
    return leftListed - rightListed;
  }

  const leftModified = left.modifyDate ?? "";
  const rightModified = right.modifyDate ?? "";
  if (leftModified !== rightModified) {
    return rightModified.localeCompare(leftModified);
  }

  return left.corpCode.localeCompare(right.corpCode);
}

function normalizeCorpCode(value: string) {
  return value.trim().padStart(8, "0");
}

function normalizeStockCode(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed.padStart(6, "0") : trimmed;
}

function reportCodeToName(reportCode: string) {
  switch (reportCode) {
    case "11011":
      return "사업보고서";
    case "11012":
      return "반기보고서";
    case "11013":
      return "분기보고서";
    case "11014":
      return "분기보고서";
    default:
      return reportCode;
  }
}
