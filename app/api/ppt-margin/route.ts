import path from "path";
import { NextResponse } from "next/server";
import { readBuffer, runPythonScript, withTempDir, writeUploadedFile } from "@/lib/python";
import { buildDownloadContentDisposition } from "@/lib/server-download";
import { PptMarginPreviewResponse, PptMarginSettings } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const margins = formData.get("margins");
    const mode = formData.get("mode");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "PPTX 파일이 필요합니다." }, { status: 400 });
    }

    if (typeof margins !== "string") {
      return NextResponse.json({ error: "여백 정보가 필요합니다." }, { status: 400 });
    }

    if (mode !== "preview" && mode !== "apply") {
      return NextResponse.json({ error: "mode는 preview 또는 apply여야 합니다." }, { status: 400 });
    }

    const parsedMargins = JSON.parse(margins) as PptMarginSettings;

    const result = await withTempDir(async (dir) => {
      const inputPath = path.join(dir, file.name);
      const outputPath = path.join(dir, `aligned-${file.name}`);

      await writeUploadedFile(file, inputPath);
      const stdout = await runPythonScript("ppt_margin.py", [
        mode,
        inputPath,
        outputPath,
        JSON.stringify(parsedMargins)
      ]);
      const preview = JSON.parse(stdout) as PptMarginPreviewResponse;

      if (mode === "preview") {
        return { preview };
      }

      return {
        preview,
        fileBuffer: await readBuffer(outputPath)
      };
    });

    if (mode === "preview") {
      return NextResponse.json(result.preview);
    }

    return new Response(result.fileBuffer, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "Content-Disposition": buildDownloadContentDisposition(`aligned-${file.name}`)
      }
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "PPT 정렬 처리 중 오류가 발생했습니다."
      },
      { status: 500 }
    );
  }
}
