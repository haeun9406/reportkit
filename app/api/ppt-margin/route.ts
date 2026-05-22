import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolvePptApiBaseUrl() {
  return process.env.NEXT_PUBLIC_PPT_API_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
}

async function forwardRequest(request: Request, targetUrl: string) {
  const formData = await request.formData();
  const upstream = await fetch(targetUrl, {
    method: "POST",
    body: formData
  });

  const headers = new Headers();
  const contentType = upstream.headers.get("content-type");
  const contentDisposition = upstream.headers.get("content-disposition");

  if (contentType) {
    headers.set("content-type", contentType);
  }

  if (contentDisposition) {
    headers.set("content-disposition", contentDisposition);
  }

  const body = await upstream.arrayBuffer();

  return new Response(body, {
    status: upstream.status,
    headers
  });
}

export async function POST(request: Request) {
  const baseUrl = resolvePptApiBaseUrl();

  if (!baseUrl) {
    return NextResponse.json(
      { error: "NEXT_PUBLIC_PPT_API_BASE_URL이 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  try {
    return await forwardRequest(request, `${baseUrl}/ppt/align`);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "PPT 정렬 프록시 처리에 실패했습니다."
      },
      { status: 502 }
    );
  }
}
