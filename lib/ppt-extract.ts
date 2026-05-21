import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { ExtractedSlide, ExtractedTextItem } from "@/lib/types";

const parser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  removeNSPrefix: true,
  parseTagValue: false
});

type Relationship = {
  id: string;
  target: string;
  type: string;
};

export async function extractSlidesFromPptx(file: File): Promise<ExtractedSlide[]> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort(compareNumericPath);

  const slides: ExtractedSlide[] = [];

  for (const [index, slidePath] of slidePaths.entries()) {
    const slideXml = await readZipText(zip, slidePath);
    const slideRelationships = await readRelationships(zip, relationshipPathFor(slidePath));
    const items: ExtractedTextItem[] = [];

    items.push(...extractItemsFromXml(slideXml, "slide-shape"));

    const notesTarget = resolveRelationshipTarget(slidePath, slideRelationships, "notesSlide");
    if (notesTarget) {
      const notesXml = await readZipText(zip, notesTarget);
      if (notesXml) {
        items.push(...extractItemsFromXml(notesXml, "speaker-notes"));
      }
    }

    const layoutTarget = resolveRelationshipTarget(slidePath, slideRelationships, "slideLayout");
    if (layoutTarget) {
      const layoutXml = await readZipText(zip, layoutTarget);
      if (layoutXml) {
        items.push(...extractItemsFromXml(layoutXml, "slide-layout"));
      }

      const layoutRelationships = await readRelationships(zip, relationshipPathFor(layoutTarget));
      const masterTarget = resolveRelationshipTarget(layoutTarget, layoutRelationships, "slideMaster");
      if (masterTarget) {
        const masterXml = await readZipText(zip, masterTarget);
        if (masterXml) {
          items.push(...extractItemsFromXml(masterXml, "slide-master"));
        }
      }
    }

    slides.push({
      slideNumber: index + 1,
      text: joinExtractedTexts(items),
      textBlocks: items.filter((item) => item.extracted && item.text.trim()).map((item) => item.text),
      extractedItems: items,
      extractionWarnings: buildWarnings(items)
    });
  }

  return slides;
}

function extractItemsFromXml(xml: string | null, source: ExtractedTextItem["source"]) {
  if (!xml) {
    return [] as ExtractedTextItem[];
  }

  const parsed = parser.parse(xml) as unknown;
  const texts = collectTextNodes(parsed);
  const pictureCount = countPictureNodes(parsed);
  const items: ExtractedTextItem[] = [];

  for (const text of texts) {
    items.push({
      source,
      objectType: inferObjectType(source, text),
      objectName: null,
      text,
      extracted: Boolean(text.trim()),
      extractionFailed: false,
      failureReason: null,
      requiresOcr: false,
      ocrHint: null
    });
  }

  for (let index = 0; index < pictureCount; index += 1) {
    items.push({
      source: "image",
      objectType: "PICTURE",
      objectName: null,
      text: "",
      extracted: false,
      extractionFailed: false,
      failureReason: null,
      requiresOcr: true,
      ocrHint: "이미지라서 일반 텍스트 추출 불가. 추후 OCR 옵션 연결 필요"
    });
  }

  return items;
}

function collectTextNodes(node: unknown): string[] {
  const results: string[] = [];

  visitNode(node, (key, value) => {
    if (key === "t" && typeof value === "string" && value.trim()) {
      results.push(value);
    }
  });

  return results;
}

function countPictureNodes(node: unknown) {
  let count = 0;

  visitNode(node, (key, value) => {
    if (key === "pic" && value) {
      count += Array.isArray(value) ? value.length : 1;
    }
  });

  return count;
}

function visitNode(
  node: unknown,
  visitor: (key: string, value: unknown) => void
): void {
  if (Array.isArray(node)) {
    for (const item of node) {
      visitNode(item, visitor);
    }
    return;
  }

  if (!node || typeof node !== "object") {
    return;
  }

  for (const [key, value] of Object.entries(node)) {
    visitor(key, value);
    visitNode(value, visitor);
  }
}

function inferObjectType(source: ExtractedTextItem["source"], text: string) {
  if (source === "table-cell") {
    return "TABLE_CELL";
  }

  if (/\t/.test(text)) {
    return "TABLE_CELL";
  }

  return "TEXT";
}

function buildWarnings(items: ExtractedTextItem[]) {
  const warnings: string[] = [];

  if (items.some((item) => item.requiresOcr)) {
    warnings.push("이미지 객체가 포함되어 있습니다. 일반 텍스트 추출이 불가하며 OCR이 필요할 수 있습니다.");
  }

  return warnings;
}

function joinExtractedTexts(items: ExtractedTextItem[]) {
  return items
    .filter((item) => item.extracted && item.text.trim())
    .map((item) => item.text)
    .join("\n\n");
}

async function readZipText(zip: JSZip, filePath: string) {
  const file = zip.file(filePath);
  return file ? file.async("text") : null;
}

async function readRelationships(zip: JSZip, filePath: string) {
  const xml = await readZipText(zip, filePath);

  if (!xml) {
    return [] as Relationship[];
  }

  const parsed = parser.parse(xml) as {
    Relationships?: {
      Relationship?: Record<string, string> | Array<Record<string, string>>;
    };
  };

  const relationshipNode = parsed.Relationships?.Relationship;
  const list = Array.isArray(relationshipNode)
    ? relationshipNode
    : relationshipNode
      ? [relationshipNode]
      : [];

  return list.map((item) => ({
    id: item.Id ?? "",
    target: item.Target ?? "",
    type: item.Type ?? ""
  }));
}

function relationshipPathFor(contentPath: string) {
  const [directory, filename] = splitDirectoryAndFilename(contentPath);
  return `${directory}/_rels/${filename}.rels`;
}

function splitDirectoryAndFilename(filePath: string) {
  const lastSlashIndex = filePath.lastIndexOf("/");
  return [filePath.slice(0, lastSlashIndex), filePath.slice(lastSlashIndex + 1)] as const;
}

function resolveRelationshipTarget(
  contentPath: string,
  relationships: Relationship[],
  typeKeyword: "notesSlide" | "slideLayout" | "slideMaster"
) {
  const relationship = relationships.find((item) => item.type.includes(`/${typeKeyword}`));
  if (!relationship) {
    return null;
  }

  return normalizeZipPath(contentPath, relationship.target);
}

function normalizeZipPath(basePath: string, relativePath: string) {
  const [directory] = splitDirectoryAndFilename(basePath);
  const baseParts = directory.split("/");
  const relativeParts = relativePath.split("/");
  const resolved = [...baseParts];

  for (const part of relativeParts) {
    if (!part || part === ".") {
      continue;
    }
    if (part === "..") {
      resolved.pop();
      continue;
    }
    resolved.push(part);
  }

  return resolved.join("/");
}

function compareNumericPath(left: string, right: string) {
  const leftValue = Number(left.match(/slide(\d+)\.xml$/)?.[1] ?? "0");
  const rightValue = Number(right.match(/slide(\d+)\.xml$/)?.[1] ?? "0");
  return leftValue - rightValue;
}
