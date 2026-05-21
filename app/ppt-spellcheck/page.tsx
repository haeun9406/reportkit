"use client";

import { DragEvent, FormEvent, useMemo, useState } from "react";
import { SectionCard } from "@/components/section-card";
import { SiteShell } from "@/components/site-shell";
import { StatusPanel } from "@/components/status-panel";
import { SpellcheckSlideResult } from "@/lib/types";

export default function PptSpellcheckPage() {
  const [file, setFile] = useState<File | null>(null);
  const [slides, setSlides] = useState<SpellcheckSlideResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const typoSlides = useMemo(
    () =>
      slides
        .filter((slide) => slide.text.trim() && slide.matches.length > 0 && !slide.spellcheckStatus.apiError)
        .map((slide) => slide.slideNumber),
    [slides]
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file) {
      setError("PPTX 파일을 먼저 선택해 주세요.");
      return;
    }

    setLoading(true);
    setError(null);
    setSlides([]);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/ppt-spellcheck", {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "텍스트 추출 및 오탈자 검사에 실패했습니다.");
      }

      const payload = (await response.json()) as { slides: SpellcheckSlideResult[] };
      setSlides(payload.slides);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "알 수 없는 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  function handleDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragActive(false);
    const droppedFile = event.dataTransfer.files?.[0] ?? null;
    if (droppedFile) {
      setFile(droppedFile);
      setError(null);
    }
  }

  return (
    <SiteShell
      title="PPT 오탈자 체크"
      description="슬라이드별로 추출된 텍스트와 오타 여부만 간단히 표시합니다. 내부 추출/검사 로그는 서버에서 유지하고 화면에는 노출하지 않습니다."
    >
      <div className="space-y-6">
        <SectionCard title="텍스트 추출 및 검사" description="PPTX에서 추출한 텍스트를 기준으로 오타 여부를 슬라이드별로 판별합니다.">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 md:flex-row md:items-end">
            <div className="flex-1">
              <label className="mb-2 block text-sm font-medium">PPTX 업로드</label>
              <label
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-[1.75rem] border border-dashed px-4 py-6 text-center text-sm transition ${
                  isDragActive
                    ? "border-ember bg-ember/10 text-ember"
                    : "border-ink/15 bg-white text-ink/70 hover:border-ember hover:text-ember"
                }`}
              >
                <input
                  type="file"
                  accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="hidden"
                />
                <span className="font-medium">
                  {file ? file.name : "PPTX 파일을 드래그해서 놓거나 클릭해서 선택"}
                </span>
                <span className="mt-2 text-xs">
                  {file ? "다른 파일로 바꾸려면 다시 드롭하거나 클릭하세요." : "`.pptx` 파일만 지원합니다."}
                </span>
              </label>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="rounded-full bg-ember px-5 py-3 text-sm font-medium text-white transition hover:bg-ember/90 disabled:cursor-not-allowed disabled:bg-ember/50"
            >
              {loading ? "분석 중..." : "텍스트 추출 및 검사"}
            </button>
          </form>
        </SectionCard>

        {error ? <StatusPanel title="오류" message={error} tone="error" /> : null}
        {!error && !loading && slides.length === 0 ? (
          <StatusPanel
            title="빈 상태"
            message="업로드 후 검사를 실행하면 슬라이드별 텍스트와 LanguageTool 경고가 여기에 표시됩니다."
          />
        ) : null}

        {slides.length > 0 ? (
          <SectionCard
            title="오타 의심 슬라이드"
            description={
              typoSlides.length > 0
                ? `오타 의심이 있는 슬라이드 번호를 상단에 모아 표시합니다.`
                : "현재 오타 의심 슬라이드는 없습니다."
            }
          >
            <div className="flex flex-wrap gap-2">
              {typoSlides.length > 0 ? (
                typoSlides.map((slideNumber) => (
                  <span
                    key={`typo-slide-${slideNumber}`}
                    className="rounded-full bg-red-100 px-3 py-1 text-sm font-medium text-red-700"
                  >
                    슬라이드 {slideNumber}
                  </span>
                ))
              ) : (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
                  없음
                </span>
              )}
            </div>
          </SectionCard>
        ) : null}

        {slides.length > 0 ? (
          <div className="grid gap-5">
            {slides.map((slide) => (
              <SectionCard
                key={slide.slideNumber}
                title={`슬라이드 ${slide.slideNumber}`}
                description=""
              >
                <div className="space-y-4 text-sm">
                  <div className="rounded-3xl border border-ink/10 bg-white p-4">
                    <p className="font-semibold text-ink">추출된 텍스트</p>
                    <div className="mt-2 whitespace-pre-wrap leading-7 text-ink/80">
                      {slide.text.trim() ? (
                        <HighlightedSpellcheckText text={slide.text} slide={slide} />
                      ) : (
                        "없음"
                      )}
                    </div>
                  </div>
                  <div className="rounded-3xl border border-ink/10 bg-white p-4">
                    <p className="font-semibold text-ink">오타 여부</p>
                    <p className="mt-2 text-ink/80">
                      {getSpellcheckResultLabel(slide)}
                    </p>
                  </div>
                </div>
              </SectionCard>
            ))}
          </div>
        ) : null}
      </div>
    </SiteShell>
  );
}

function getSpellcheckResultLabel(slide: SpellcheckSlideResult) {
  if (!slide.text.trim()) {
    return "검사 불가";
  }

  if (slide.spellcheckStatus.apiError) {
    return formatSpellcheckErrorLabel(slide.spellcheckStatus.apiError);
  }

  if (slide.matches.length > 0) {
    return "오타 의심 있음";
  }

  return "오타 없음";
}

function formatSpellcheckErrorLabel(apiError: string) {
  const normalized = apiError.toLowerCase();

  if (normalized.includes("insufficient_quota")) {
    return "검사 불가 (OpenAI 할당량 초과)";
  }

  if (normalized.includes("invalid_api_key") || normalized.includes("incorrect api key")) {
    return "검사 불가 (OpenAI API 키 오류)";
  }

  if (normalized.includes("openai request failed")) {
    return "검사 불가 (OpenAI API 오류)";
  }

  return "검사 불가";
}

function HighlightedSpellcheckText({
  text,
  slide
}: {
  text: string;
  slide: SpellcheckSlideResult;
}) {
  const segments = buildHighlightedSegments(text, slide.matches);

  return (
    <p className="whitespace-pre-wrap leading-7">
      {segments.map((segment) =>
        segment.highlighted ? (
          <span
            key={segment.key}
            className="rounded px-1 font-semibold text-red-600"
            style={{ backgroundColor: "#fee2e2" }}
          >
            {segment.text}
          </span>
        ) : (
          <span key={segment.key}>{segment.text}</span>
        )
      )}
    </p>
  );
}

function buildHighlightedSegments(
  text: string,
  matches: SpellcheckSlideResult["matches"]
) {
  const sortedMatches = [...matches]
    .filter((match) => match.length > 0)
    .sort((left, right) => left.offset - right.offset);
  const segments: Array<{ key: string; text: string; highlighted: boolean }> = [];
  let cursor = 0;

  sortedMatches.forEach((match, index) => {
    const start = Math.max(0, match.offset);
    const end = Math.min(text.length, match.offset + match.length);

    if (end <= start || start < cursor) {
      return;
    }

    if (cursor < start) {
      segments.push({
        key: `plain-${index}-${cursor}`,
        text: text.slice(cursor, start),
        highlighted: false
      });
    }

    segments.push({
      key: `highlight-${index}-${start}`,
      text: text.slice(start, end),
      highlighted: true
    });
    cursor = end;
  });

  if (cursor < text.length) {
    segments.push({
      key: `plain-tail-${cursor}`,
      text: text.slice(cursor),
      highlighted: false
    });
  }

  return segments;
}
