import { NextResponse } from "next/server";
import { buildDocumentDownloadUrl, getReportReceiptNo } from "@/lib/dart";
import { buildDownloadContentDisposition } from "@/lib/server-download";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const corpCode = searchParams.get("corpCode")?.trim() ?? "";
  const year = searchParams.get("year")?.trim() ?? "";
  const reportCode = searchParams.get("reportCode")?.trim() ?? "";

  if (!corpCode || !year || !reportCode) {
    return NextResponse.json({ error: "corpCode, year, reportCode가 필요합니다." }, { status: 400 });
  }

  try {
    const receiptNo = await getReportReceiptNo({ corpCode, year, reportCode });
    const documentUrl = buildDocumentDownloadUrl(receiptNo);
    const documentResponse = await fetch(documentUrl, { cache: "no-store" });

    if (!documentResponse.ok) {
      throw new Error("사업보고서 원문 다운로드에 실패했습니다.");
    }

    const fileBuffer = Buffer.from(await documentResponse.arrayBuffer());

    return new Response(fileBuffer, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": buildDownloadContentDisposition(
          `${corpCode}-${year}-${reportCode}-document.zip`
        )
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "사업보고서 다운로드 처리 중 오류가 발생했습니다."
      },
      { status: 500 }
    );
  }
}
