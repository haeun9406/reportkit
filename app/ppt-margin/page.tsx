"use client";

import { DragEvent, FormEvent, useMemo, useState } from "react";
import { SectionCard } from "@/components/section-card";
import { SiteShell } from "@/components/site-shell";
import { StatusPanel } from "@/components/status-panel";
import {
  MarginDirection,
  MarginDirectionConfig,
  MarginExcludeOptions,
  MarginFormValues,
  PptMarginPreviewResponse,
  PptMarginSettings
} from "@/lib/types";

const initialMargins: MarginFormValues = {
  top: { enabled: false, value: 40 },
  right: { enabled: false, value: 40 },
  bottom: { enabled: false, value: 40 },
  left: { enabled: false, value: 40 }
};

const initialExcludeOptions: MarginExcludeOptions = {
  excludeLogos: false,
  excludePageNumbers: false,
  excludeBackgroundLikeShapes: false,
  excludePlaceholdersAndLockedLikeShapes: false
};

export default function PptMarginPage() {
  const [margins, setMargins] = useState<MarginFormValues>(initialMargins);
  const [excludeOptions, setExcludeOptions] =
    useState<MarginExcludeOptions>(initialExcludeOptions);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [preview, setPreview] = useState<PptMarginPreviewResponse | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const resolvedSettings = useMemo<PptMarginSettings>(
    () => ({
      directions: margins,
      excludeOptions
    }),
    [excludeOptions, margins]
  );
  const pptApiBaseUrl = process.env.NEXT_PUBLIC_PPT_API_BASE_URL?.trim() ?? "";

  async function runProcess(mode: "preview" | "apply") {
    if (!file) {
      setError("PPTX 파일을 먼저 선택해 주세요.");
      return;
    }

    const hasAnyDirection = (Object.keys(margins) as MarginDirection[]).some(
      (direction) => margins[direction].enabled
    );

    if (!hasAnyDirection) {
      setError("적용할 방향을 하나 이상 선택해 주세요.");
      return;
    }

    if (!pptApiBaseUrl) {
      setError("NEXT_PUBLIC_PPT_API_BASE_URL이 설정되지 않았습니다.");
      return;
    }

    setLoading(true);
    setError(null);
    if (mode === "apply") {
      setSuccess(null);
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("margins", JSON.stringify(resolvedSettings));
    formData.append("mode", mode);

    try {
      const response = await submitMarginRequest(`${pptApiBaseUrl}/ppt/align`, formData);
      await handleMarginResponse(response, mode);
    } catch (directError) {
      try {
        const response = await submitMarginRequest("/api/ppt-margin", formData);
        await handleMarginResponse(response, mode);
      } catch (fallbackError) {
        const message =
          fallbackError instanceof Error
            ? fallbackError.message
            : directError instanceof Error
              ? directError.message
              : "알 수 없는 오류가 발생했습니다.";
        setError(message);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runProcess("apply");
  }

  async function submitMarginRequest(endpoint: string, formData: FormData) {
    return fetch(endpoint, {
      method: "POST",
      body: formData
    });
  }

  async function handleMarginResponse(response: Response, mode: "preview" | "apply") {
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(
        payload?.error ??
          payload?.detail ??
          "PPT 여백 정렬 처리에 실패했습니다."
      );
    }

    if (mode === "preview") {
      const payload = (await response.json()) as PptMarginPreviewResponse;
      setPreview(payload);
      return;
    }

    const blob = await response.blob();
    const disposition = response.headers.get("Content-Disposition");
    const filename = parseDownloadFilename(disposition) ?? `aligned-${file?.name ?? "presentation.pptx"}`;
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);

    setSuccess("정렬된 PPTX 파일을 생성했습니다.");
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
      title="PPT 여백 자동 정렬"
      description="선택한 방향만 기준 px로 맞춰 객체를 이동합니다. 크기는 바꾸지 않고, 체크하지 않은 방향의 좌표는 유지합니다. 그룹 객체는 그룹 단위로 이동하며 제외 옵션과 미리보기를 제공합니다."
    >
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <SectionCard
          title="정렬 설정"
          description="내부 변환은 1 inch = 96px 기준입니다. 업로드는 `.pptx`만 지원합니다."
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">PPTX 업로드</label>
              <label
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-[1.75rem] border border-dashed px-4 py-6 text-center text-sm transition ${
                  isDragActive
                    ? "border-pine bg-pine/10 text-pine"
                    : "border-ink/15 bg-white text-ink/70 hover:border-pine hover:text-pine"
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

            <div className="grid gap-4 md:grid-cols-2">
              {(["left", "right", "top", "bottom"] as MarginDirection[]).map((direction) => (
                <DirectionField
                  key={direction}
                  direction={direction}
                  config={margins[direction]}
                  onChange={(nextConfig) =>
                    setMargins((current) => ({
                      ...current,
                      [direction]: nextConfig
                    }))
                  }
                />
              ))}
            </div>

            <div className="rounded-3xl border border-ink/10 bg-white/70 p-4">
              <p className="text-sm font-medium">제외 옵션</p>
              <div className="mt-3 grid gap-3">
                <CheckboxField
                  checked={excludeOptions.excludeLogos}
                  label="로고/이미지성 객체 제외"
                  onChange={(checked) =>
                    setExcludeOptions((current) => ({ ...current, excludeLogos: checked }))
                  }
                />
                <CheckboxField
                  checked={excludeOptions.excludePageNumbers}
                  label="페이지 번호처럼 보이는 객체 제외"
                  onChange={(checked) =>
                    setExcludeOptions((current) => ({ ...current, excludePageNumbers: checked }))
                  }
                />
                <CheckboxField
                  checked={excludeOptions.excludeBackgroundLikeShapes}
                  label="배경처럼 슬라이드를 크게 덮는 객체 제외"
                  onChange={(checked) =>
                    setExcludeOptions((current) => ({
                      ...current,
                      excludeBackgroundLikeShapes: checked
                    }))
                  }
                />
                <CheckboxField
                  checked={excludeOptions.excludePlaceholdersAndLockedLikeShapes}
                  label="플레이스홀더/잠긴 객체로 보이는 대상 제외"
                  onChange={(checked) =>
                    setExcludeOptions((current) => ({
                      ...current,
                      excludePlaceholdersAndLockedLikeShapes: checked
                    }))
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void runProcess("preview")}
                disabled={loading}
                className="rounded-full border border-ink/10 bg-white px-5 py-3 text-sm font-medium transition hover:border-ember hover:text-ember disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "처리 중..." : "미리보기"}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-full bg-pine px-5 py-3 text-sm font-medium text-white transition hover:bg-pine/90 disabled:cursor-not-allowed disabled:bg-pine/50"
              >
                {loading ? "처리 중..." : "적용 후 다운로드"}
              </button>
            </div>
          </form>
        </SectionCard>

        <div className="space-y-6">
          <SectionCard
            title="적용 방식"
            description="MVP에서는 슬라이드 내 위치 이동 가능한 shape를 기준으로, 선택한 방향의 좌표만 객체 단위로 이동합니다."
          >
            <ul className="space-y-3 text-sm leading-6 text-ink/75">
              <li>왼쪽/오른쪽/위/아래 중 체크한 방향만 적용</li>
              <li>객체 크기 변경 없이 위치만 이동</li>
              <li>그룹 객체는 그룹 컨테이너 기준으로 한 번만 이동</li>
              <li>체크하지 않은 방향의 좌표는 유지</li>
            </ul>
          </SectionCard>

          {preview ? (
            <SectionCard
              title="미리보기 / 변경 요약"
              description={`전체 ${preview.totalSlides}개 슬라이드 · 이동 ${preview.movedShapes}개 · 제외 ${preview.excludedShapes}개 · 변경 없음 ${preview.unchangedShapes}개`}
            >
              <div className="space-y-4">
                {preview.slides.map((slide) => (
                  <div key={slide.slideNumber} className="rounded-3xl border border-ink/10 bg-white p-4">
                    <p className="text-sm font-semibold">슬라이드 {slide.slideNumber}</p>
                    <p className="mt-2 text-sm text-ink/65">
                      이동 {slide.movedShapes}개 · 제외 {slide.excludedShapes}개 · 변경 없음{" "}
                      {slide.unchangedShapes}개
                    </p>
                    {slide.details.length > 0 ? (
                      <ul className="mt-3 space-y-2 text-sm leading-6 text-ink/75">
                        {slide.details.map((detail, index) => (
                          <li key={`${slide.slideNumber}-${index}`}>{detail}</li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ))}
              </div>
            </SectionCard>
          ) : null}

          {error ? <StatusPanel title="오류" message={error} tone="error" /> : null}
          {success ? <StatusPanel title="완료" message={success} tone="success" /> : null}
          {!error && !success && !preview ? (
            <StatusPanel
              title="대기 상태"
              message="방향과 제외 옵션을 정한 뒤 먼저 미리보기로 변경 요약을 확인하고, 적용 후 다운로드를 실행할 수 있습니다."
            />
          ) : null}
        </div>
      </div>
    </SiteShell>
  );
}

function DirectionField({
  direction,
  config,
  onChange
}: {
  direction: MarginDirection;
  config: MarginDirectionConfig;
  onChange: (config: MarginDirectionConfig) => void;
}) {
  const labelMap: Record<MarginDirection, string> = {
    left: "왼쪽",
    right: "오른쪽",
    top: "위쪽",
    bottom: "아래쪽"
  };

  return (
    <div className="rounded-3xl border border-ink/10 bg-white p-4">
      <label className="flex items-center gap-3 text-sm font-medium">
        <input
          type="checkbox"
          checked={config.enabled}
          onChange={(event) => onChange({ ...config, enabled: event.target.checked })}
        />
        {labelMap[direction]} 적용
      </label>
      <input
        type="number"
        min={0}
        value={config.value}
        onChange={(event) => onChange({ ...config, value: Number(event.target.value) })}
        className="mt-3 w-full rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm"
      />
      <p className="mt-2 text-xs text-ink/55">{labelMap[direction]} 기준 여백(px)</p>
    </div>
  );
}

function CheckboxField({
  checked,
  label,
  onChange
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm text-ink/80">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function parseDownloadFilename(contentDisposition: string | null) {
  if (!contentDisposition) {
    return null;
  }

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }

  const asciiMatch = contentDisposition.match(/filename="([^"]+)"/i);
  return asciiMatch?.[1] ?? null;
}
