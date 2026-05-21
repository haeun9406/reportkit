import { NextResponse } from "next/server";
import { searchCorpByName } from "@/lib/dart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query")?.trim() ?? "";

  if (!query) {
    return NextResponse.json({ items: [] });
  }

  try {
    const items = await searchCorpByName(query);
    return NextResponse.json({ items });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "회사 검색 처리 중 오류가 발생했습니다."
      },
      { status: 500 }
    );
  }
}
