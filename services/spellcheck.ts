import {
  ExtractedSlide,
  SpellcheckMatch,
  SpellcheckSlideResult,
  SpellcheckStatus
} from "@/lib/types";
import customTypos from "@/data/korean-custom-typos.json";

type SpellcheckRequest = {
  text: string;
  language?: string;
};

type SpellcheckService = {
  checkText(input: SpellcheckRequest): Promise<SpellcheckMatch[]>;
  checkSlides(slides: ExtractedSlide[], language?: string): Promise<SpellcheckSlideResult[]>;
};

type CustomTypoRule = {
  wrong: string;
  suggestions: string[];
  message: string;
};

type OpenAISpellcheckItem = {
  language: "ko" | "en";
  original: string;
  suggestion: string;
  reason: string;
};

type OpenAISpellcheckResponse = {
  hasTypos: boolean;
  items: OpenAISpellcheckItem[];
};

type OpenAIResponsesApiResponse = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

const DEFAULT_LANGUAGE = "ko-KR";
const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const EXCLUDED_PLACEHOLDER_TEXTS = [
  "클릭하여 텍스트 편집",
  "제목을 추가하려면 클릭하세요.",
  "부제목을 추가하려면 클릭하세요.",
  "마스터 제목 스타일 편집",
  "마스터 텍스트 스타일 편집",
  "Click to add title",
  "Click to add subtitle",
  "Click to edit text"
];

class OpenAISpellcheckService implements SpellcheckService {
  constructor(
    private readonly apiKey: string,
    private readonly model: string
  ) {}

  async checkText({ text }: SpellcheckRequest) {
    if (!text.trim()) {
      return [];
    }

    const filteredText = stripIgnoredPlaceholderLines(text);

    if (!filteredText.trim()) {
      return [];
    }

    const payload = await requestOpenAISpellcheck({
      apiKey: this.apiKey,
      model: this.model,
      text: filteredText
    });

    return dedupeMatches(buildOpenAIMatches(filteredText, payload));
  }

  async checkSlides(slides: ExtractedSlide[], language = DEFAULT_LANGUAGE) {
    const results: SpellcheckSlideResult[] = [];

    for (const slide of slides) {
      const status: SpellcheckStatus = {
        language,
        checkedTextLength: slide.text.length,
        skipped: false,
        skippedReason: null,
        apiError: null,
        emptyResult: false
      };

      let aiMatches: SpellcheckMatch[] = [];

      if (!slide.text.trim()) {
        status.skipped = true;
        status.skippedReason = buildEmptyTextReason(slide);
      } else {
        try {
          aiMatches = await this.checkText({ text: slide.text, language });
        } catch (error) {
          status.apiError =
            error instanceof Error ? error.message : "OpenAI API 호출 중 오류가 발생했습니다.";
        }
      }

      const matches = status.apiError
        ? []
        : dedupeMatches([...aiMatches, ...findCustomRuleMatches(slide.text)]);

      status.emptyResult = matches.length === 0;

      results.push({
        ...slide,
        matches,
        spellcheckStatus: status
      });
    }

    return results;
  }
}

export function getSpellcheckService(): SpellcheckService {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const model = process.env.OPENAI_SPELLCHECK_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  return new OpenAISpellcheckService(apiKey, model);
}

async function requestOpenAISpellcheck({
  apiKey,
  model,
  text
}: {
  apiKey: string;
  model: string;
  text: string;
}) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text:
                "다음 PPT 텍스트에서 한국어와 영어의 명확한 오타, 맞춤법 오류, 띄어쓰기 오류, 영어 문법 오류만 찾아 JSON으로 반환해줘. 정상적인 표현이나 의도적인 브랜드명/고유명사는 오류로 보지 마. PPT 기본 placeholder 문구는 검사 대상에서 제외해줘. 반드시 원문에 있는 텍스트만 original에 넣어줘."
            }
          ]
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text
            }
          ]
        }
      ],
      text: {
        format: {
          type: "json_schema",
          name: "ppt_spellcheck_result",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              hasTypos: {
                type: "boolean"
              },
              items: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    language: { type: "string", enum: ["ko", "en"] },
                    original: { type: "string" },
                    suggestion: { type: "string" },
                    reason: { type: "string" }
                  },
                  required: ["language", "original", "suggestion", "reason"]
                }
              }
            },
            required: ["hasTypos", "items"]
          }
        }
      }
    }),
    cache: "no-store"
  });

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).trim();
    throw new Error(
      `OpenAI request failed with status ${response.status}${detail ? `: ${detail}` : "."}`
    );
  }

  const payload = (await response.json()) as OpenAIResponsesApiResponse;
  const outputText = extractResponseText(payload);

  if (!outputText) {
    throw new Error("OpenAI response did not contain structured JSON output.");
  }

  return JSON.parse(outputText) as OpenAISpellcheckResponse;
}

function extractResponseText(payload: OpenAIResponsesApiResponse) {
  if (payload.output_text) {
    return payload.output_text;
  }

  for (const item of payload.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && content.text) {
        return content.text;
      }
      if (content.text) {
        return content.text;
      }
    }
  }

  return null;
}

function buildOpenAIMatches(text: string, payload: OpenAISpellcheckResponse) {
  const matches: SpellcheckMatch[] = [];

  for (const item of payload.items) {
    if (!item.original.trim()) {
      continue;
    }

    let searchStart = 0;

    while (searchStart < text.length) {
      const index = text.indexOf(item.original, searchStart);

      if (index === -1) {
        break;
      }

      matches.push({
        language: item.language ?? "unknown",
        message: item.reason,
        shortMessage: "AI 오타 의심",
        offset: index,
        length: item.original.length,
        sentence: extractSentenceAround(text, index, item.original.length),
        checkedText: text,
        contextText: text.slice(
          Math.max(0, index - 20),
          Math.min(text.length, index + item.original.length + 20)
        ),
        contextOffset: null,
        contextLength: null,
        replacements: item.suggestion ? [item.suggestion] : [],
        ruleId: `OPENAI_AI_TYPO_${item.original}`,
        issueType: "misspelling",
        categoryId: "OPENAI_AI_TYPO",
        categoryName: "OpenAI AI Spellcheck"
      });

      searchStart = index + item.original.length;
    }
  }

  return matches;
}

function dedupeMatches(matches: SpellcheckMatch[]) {
  const seen = new Set<string>();

  return matches.filter((match) => {
    const key = [
      match.offset,
      match.length,
      match.message,
      match.ruleId ?? "",
      match.replacements.join("|")
    ].join("::");

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

function buildEmptyTextReason(slide: ExtractedSlide) {
  const hasImagesOnly =
    slide.extractedItems.length > 0 &&
    slide.extractedItems.every((item) => item.requiresOcr || !item.extracted);

  if (hasImagesOnly) {
    return "추출된 일반 텍스트가 없습니다. 이미지 기반 슬라이드라면 OCR이 필요합니다.";
  }

  if (slide.extractedItems.length === 0) {
    return "추출 가능한 텍스트 객체를 찾지 못했습니다.";
  }

  return "텍스트가 비어 있어 맞춤법 검사를 건너뛰었습니다.";
}

function findCustomRuleMatches(text: string) {
  if (!text.trim()) {
    return [];
  }

  const rules = customTypos as CustomTypoRule[];
  const matches: SpellcheckMatch[] = [];

  for (const rule of rules) {
    let searchStart = 0;

    while (searchStart < text.length) {
      const index = text.indexOf(rule.wrong, searchStart);

      if (index === -1) {
        break;
      }

      matches.push({
        language: "ko",
        message: rule.message,
        shortMessage: "커스텀 오타 사전 감지",
        offset: index,
        length: rule.wrong.length,
        sentence: extractSentenceAround(text, index, rule.wrong.length),
        checkedText: text,
        contextText: text.slice(
          Math.max(0, index - 20),
          Math.min(text.length, index + rule.wrong.length + 20)
        ),
        contextOffset: null,
        contextLength: null,
        replacements: rule.suggestions,
        ruleId: `CUSTOM_KO_TYPO_${rule.wrong}`,
        issueType: "misspelling",
        categoryId: "CUSTOM_KOREAN_TYPO",
        categoryName: "Custom Korean Typo Rules"
      });

      searchStart = index + rule.wrong.length;
    }
  }

  return matches;
}

function extractSentenceAround(text: string, offset: number, length: number) {
  const before = text.lastIndexOf("\n", offset);
  const after = text.indexOf("\n", offset + length);
  const start = before === -1 ? 0 : before + 1;
  const end = after === -1 ? text.length : after;
  return text.slice(start, end).trim() || text;
}

function stripIgnoredPlaceholderLines(text: string) {
  return text
    .split("\n")
    .filter((line) => !EXCLUDED_PLACEHOLDER_TEXTS.includes(line.trim()))
    .join("\n");
}
