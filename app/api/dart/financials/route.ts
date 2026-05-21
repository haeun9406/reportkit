import { NextResponse } from "next/server";
import { getFinancialData } from "@/lib/dart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const corpCode = searchParams.get("corpCode")?.trim() ?? "";
  const corpName = searchParams.get("corpName")?.trim() ?? "";
  const year = searchParams.get("year")?.trim() ?? "";
  const reportCode = searchParams.get("reportCode")?.trim() ?? "";

  if (!corpCode || !year || !reportCode) {
    return NextResponse.json({ error: "corpCode, year, reportCode가 필요합니다." }, { status: 400 });
  }

  try {
    const payload = await getFinancialData({ corpCode, year, reportCode });

    return NextResponse.json({
      corpName,
      corpCode,
      year,
      reportCode,
      metrics: payload.metrics,
      rows: payload.rows
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "재무정보 조회 처리 중 오류가 발생했습니다."
      },
      { status: 500 }
    );
  }
}
