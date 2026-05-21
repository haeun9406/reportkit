import path from "path";
import { NextResponse } from "next/server";
import { runPythonScript, withTempDir, writeUploadedFile } from "@/lib/python";
import { ExtractedSlide } from "@/lib/types";
import { getSpellcheckService } from "@/services/spellcheck";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "PPTX 파일이 필요합니다." }, { status: 400 });
    }

    const extracted = await withTempDir(async (dir) => {
      const inputPath = path.join(dir, file.name);
      await writeUploadedFile(file, inputPath);
      const stdout = await runPythonScript("extract_ppt_text.py", [inputPath]);
      return JSON.parse(stdout) as { slides: ExtractedSlide[] };
    });

    for (const slide of extracted.slides) {
      console.log(
        `[ppt-spellcheck] slide=${slide.slideNumber} extractedTextLength=${slide.text.length} text=${JSON.stringify(slide.text)}`
      );
    }

    const spellcheckService = getSpellcheckService();
    const slides = await spellcheckService.checkSlides(extracted.slides, "ko-KR");

    return NextResponse.json({ slides });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "텍스트 추출 처리 중 오류가 발생했습니다."
      },
      { status: 500 }
    );
  }
}
