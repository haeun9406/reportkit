"use client";

import { useEffect, useMemo, useState } from "react";
import { SectionCard } from "@/components/section-card";
import { SiteShell } from "@/components/site-shell";
import { StatusPanel } from "@/components/status-panel";
import { formatNumberLike, formatReportCode } from "@/lib/format";
import { CorpSearchResult, FinancialResponse } from "@/lib/types";

const reportOptions = [
  { value: "11011", label: "사업보고서" },
  { value: "11012", label: "반기보고서" },
  { value: "11013", label: "1분기보고서" },
  { value: "11014", label: "3분기보고서" }
];

const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 8 }, (_, index) => String(currentYear - index));

export default function DartReportPage() {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [companies, setCompanies] = useState<CorpSearchResult[]>([]);
  const [selectedCorp, setSelectedCorp] = useState<CorpSearchResult | null>(null);
  const [year, setYear] = useState(yearOptions[0] ?? "2025");
  const [reportCode, setReportCode] = useState("11011");
  const [financials, setFinancials] = useState<FinancialResponse | null>(null);
  const [financialLoading, setFinancialLoading] = useState(false);
  const [financialError, setFinancialError] = useState<string | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setCompanies([]);
      setSearchError(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);

      try {
        const response = await fetch(`/api/dart/corp-search?query=${encodeURIComponent(query)}`);

        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? "회사 검색에 실패했습니다.");
        }

        const payload = (await response.json()) as { items: CorpSearchResult[] };
        setCompanies(payload.items);
      } catch (searchRequestError) {
        setSearchError(
          searchRequestError instanceof Error
            ? searchRequestError.message
            : "회사 검색 중 오류가 발생했습니다."
        );
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query]);

  const selectedLabel = useMemo(() => {
    if (!selectedCorp) {
      return "선택된 회사 없음";
    }

    return `${selectedCorp.corpName} (${selectedCorp.corpCode})`;
  }, [selectedCorp]);

  async function handleLoadFinancials() {
    if (!selectedCorp) {
      setFinancialError("회사를 먼저 선택해 주세요.");
      return;
    }

    setFinancialLoading(true);
    setFinancialError(null);
    setFinancials(null);

    try {
      const params = new URLSearchParams({
        corpCode: selectedCorp.corpCode,
        corpName: selectedCorp.corpName,
        year,
        reportCode
      });
      const response = await fetch(`/api/dart/financials?${params.toString()}`);

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "재무정보 조회에 실패했습니다.");
      }

      const payload = (await response.json()) as FinancialResponse;
      setFinancials(payload);
    } catch (financialRequestError) {
      setFinancialError(
        financialRequestError instanceof Error
          ? financialRequestError.message
          : "재무정보 조회 중 오류가 발생했습니다."
      );
    } finally {
      setFinancialLoading(false);
    }
  }

  return (
    <SiteShell
      title="DART 사업보고서/재무정보 조회"
      description="OpenDART의 corpCode.xml, fnlttSinglAcntAll.json, list.json, document.xml API를 서버에서 호출해 회사 검색과 재무제표 조회, 사업보고서 다운로드를 제공합니다."
    >
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-6">
          <SectionCard title="회사 검색" description="회사명 2글자 이상 입력 시 corpCode.xml 기준으로 검색합니다.">
            <div className="space-y-4">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="예: 삼성전자"
                className="w-full rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm"
              />
              {searching ? <p className="text-sm text-ink/60">검색 중...</p> : null}
              {searchError ? <p className="text-sm text-red-700">{searchError}</p> : null}
              <div className="space-y-2">
                {companies.map((company) => (
                  <button
                    key={company.corpCode}
                    type="button"
                    onClick={() => setSelectedCorp(company)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm transition ${
                      selectedCorp?.corpCode === company.corpCode
                        ? "border-pine bg-pine/10"
                        : "border-ink/10 bg-white hover:border-ember"
                    }`}
                  >
                    <span>{company.corpName}</span>
                    <span className="text-xs text-ink/55">
                      {company.stockCode ? `${company.stockCode} · ${company.corpCode}` : company.corpCode}
                    </span>
                  </button>
                ))}
                {!searching && query.trim().length >= 2 && companies.length === 0 && !searchError ? (
                  <p className="text-sm text-ink/60">검색 결과가 없습니다.</p>
                ) : null}
              </div>
            </div>
          </SectionCard>

          <SectionCard title="조회 조건" description={`선택 회사: ${selectedLabel}`}>
            <div className="grid gap-4">
              <div>
                <label className="mb-2 block text-sm font-medium">사업연도</label>
                <select
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  className="w-full rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm"
                >
                  {yearOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-2 block text-sm font-medium">보고서 종류</label>
                <select
                  value={reportCode}
                  onChange={(event) => setReportCode(event.target.value)}
                  className="w-full rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm"
                >
                  {reportOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleLoadFinancials}
                disabled={financialLoading}
                className="rounded-full bg-pine px-5 py-3 text-sm font-medium text-white transition hover:bg-pine/90 disabled:cursor-not-allowed disabled:bg-pine/50"
              >
                {financialLoading ? "조회 중..." : "재무정보 조회"}
              </button>
            </div>
          </SectionCard>

          {selectedCorp ? (
            <a
              href={`/api/dart/report-download?corpCode=${encodeURIComponent(selectedCorp.corpCode)}&year=${encodeURIComponent(year)}&reportCode=${encodeURIComponent(reportCode)}`}
              className="inline-flex rounded-full border border-ink/10 bg-white px-5 py-3 text-sm font-medium transition hover:border-ember hover:text-ember"
            >
              {formatReportCode(reportCode)} 원문 다운로드
            </a>
          ) : null}
        </div>

        <div className="space-y-6">
          {financialError ? <StatusPanel title="오류" message={financialError} tone="error" /> : null}
          {!financialError && !financials && !financialLoading ? (
            <StatusPanel
              title="빈 상태"
              message="회사를 선택하고 사업연도/보고서 종류를 정한 뒤 재무정보 조회를 실행해 주세요."
            />
          ) : null}

          {financials ? (
            <>
              <SectionCard
                title={`${financials.corpName} 재무 요약`}
                description={`${financials.year}년 ${formatReportCode(financials.reportCode)} 기준`}
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {financials.metrics.map((metric) => (
                    <div key={metric.key} className="rounded-3xl border border-ink/10 bg-white p-5">
                      <p className="text-xs uppercase tracking-[0.2em] text-ink/45">{metric.label}</p>
                      <p className="mt-3 text-2xl font-semibold">
                        {formatNumberLike(metric.value)}
                        {metric.currency ? (
                          <span className="ml-2 text-sm font-normal text-ink/50">{metric.currency}</span>
                        ) : null}
                      </p>
                    </div>
                  ))}
                </div>
              </SectionCard>

              <SectionCard title="재무정보 표" description="동일 재무제표 구분(CFS 우선) 기준의 원본 계정 행입니다.">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="border-b border-ink/10 text-ink/55">
                      <tr>
                        <th className="px-3 py-3 font-medium">계정명</th>
                        <th className="px-3 py-3 font-medium">당기 금액</th>
                        <th className="px-3 py-3 font-medium">전기 금액</th>
                        <th className="px-3 py-3 font-medium">통화</th>
                      </tr>
                    </thead>
                    <tbody>
                      {financials.rows.map((row, index) => (
                        <tr
                          key={`${row.accountName}-${row.currentAmount}-${row.previousAmount}-${row.statementType}-${index}`}
                          className="border-b border-ink/5"
                        >
                          <td className="px-3 py-3">{row.accountName}</td>
                          <td className="px-3 py-3">{formatNumberLike(row.currentAmount)}</td>
                          <td className="px-3 py-3">{formatNumberLike(row.previousAmount)}</td>
                          <td className="px-3 py-3">{row.currency ?? "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            </>
          ) : null}
        </div>
      </div>
    </SiteShell>
  );
}
