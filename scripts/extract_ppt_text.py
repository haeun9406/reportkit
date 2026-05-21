import json
import sys
from typing import Iterable, List

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE


def shape_type_name(shape) -> str:
    shape_type = getattr(shape, "shape_type", None)
    return getattr(shape_type, "name", str(shape_type))


def extract_text_from_text_frame(shape) -> str:
    if not hasattr(shape, "text_frame"):
        return ""

    paragraphs = []
    for paragraph in shape.text_frame.paragraphs:
        text = "".join(run.text for run in paragraph.runs).strip()
        if not text:
            text = paragraph.text.strip()
        if text:
            paragraphs.append(text)
    return "\n".join(paragraphs)


def build_item(
    source: str,
    object_type: str,
    object_name: str,
    text: str,
    extracted: bool,
    extraction_failed: bool = False,
    failure_reason: str = None,
    requires_ocr: bool = False,
    ocr_hint: str = None,
):
    return {
        "source": source,
        "objectType": object_type,
        "objectName": object_name or None,
        "text": text,
        "extracted": extracted,
        "extractionFailed": extraction_failed,
        "failureReason": failure_reason,
        "requiresOcr": requires_ocr,
        "ocrHint": ocr_hint,
    }


def extract_table_items(shape, source: str) -> List[dict]:
    items = []
    table = getattr(shape, "table", None)
    if table is None:
        return items

    for row_index, row in enumerate(table.rows, start=1):
      for col_index, cell in enumerate(row.cells, start=1):
            try:
                cell_text = cell.text.strip()
                items.append(
                    build_item(
                        source=source,
                        object_type="TABLE_CELL",
                        object_name=f"{getattr(shape, 'name', '')} R{row_index}C{col_index}",
                        text=cell_text,
                        extracted=bool(cell_text),
                    )
                )
            except Exception as error:
                items.append(
                    build_item(
                        source=source,
                        object_type="TABLE_CELL",
                        object_name=f"{getattr(shape, 'name', '')} R{row_index}C{col_index}",
                        text="",
                        extracted=False,
                        extraction_failed=True,
                        failure_reason=str(error),
                    )
                )
    return items


def extract_shape_items(shape, source: str) -> List[dict]:
    items: List[dict] = []
    object_name = getattr(shape, "name", "") or ""
    object_type = shape_type_name(shape)

    if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
        items.append(
            build_item(
                source="image",
                object_type=object_type,
                object_name=object_name,
                text="",
                extracted=False,
                requires_ocr=True,
                ocr_hint="이미지라서 일반 텍스트 추출 불가. 추후 OCR 옵션 연결 필요",
            )
        )
        return items

    if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
        for child in shape.shapes:
            items.extend(extract_shape_items(child, "grouped-shape"))
        return items

    if getattr(shape, "has_table", False):
        items.extend(extract_table_items(shape, source))

    try:
        text = extract_text_from_text_frame(shape)
        items.append(
            build_item(
                source=source,
                object_type=object_type,
                object_name=object_name,
                text=text,
                extracted=bool(text),
            )
        )
    except Exception as error:
        items.append(
            build_item(
                source=source,
                object_type=object_type,
                object_name=object_name,
                text="",
                extracted=False,
                extraction_failed=True,
                failure_reason=str(error),
            )
        )

    return items


def extract_collection_items(shapes, source: str) -> List[dict]:
    items: List[dict] = []
    for shape in shapes:
        items.extend(extract_shape_items(shape, source))
    return items


def extract_notes_items(slide) -> List[dict]:
    items: List[dict] = []
    try:
        notes_slide = slide.notes_slide
    except Exception as error:
        return [
            build_item(
                source="speaker-notes",
                object_type="NOTES",
                object_name="speaker-notes",
                text="",
                extracted=False,
                extraction_failed=True,
                failure_reason=str(error),
            )
        ]

    for shape in notes_slide.shapes:
        items.extend(extract_shape_items(shape, "speaker-notes"))
    return items


def slide_text_from_items(items: List[dict]) -> str:
    texts = [item["text"] for item in items if item["extracted"] and item["text"].strip()]
    return "\n\n".join(texts)


def text_blocks_from_items(items: List[dict]) -> List[str]:
    return [item["text"] for item in items if item["extracted"] and item["text"].strip()]


def warnings_from_items(items: List[dict]) -> List[str]:
    warnings = []
    if any(item["requiresOcr"] for item in items):
        warnings.append("이미지 객체가 포함되어 있습니다. 일반 텍스트 추출이 불가하며 OCR이 필요할 수 있습니다.")
    if any(item["extractionFailed"] for item in items):
        warnings.append("일부 객체에서 텍스트 추출에 실패했습니다.")
    return warnings


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: extract_ppt_text.py <input.pptx>", file=sys.stderr)
        return 1

    presentation = Presentation(sys.argv[1])
    slides = []

    for index, slide in enumerate(presentation.slides, start=1):
        items: List[dict] = []
        items.extend(extract_collection_items(slide.shapes, "slide-shape"))
        items.extend(extract_notes_items(slide))
        items.extend(extract_collection_items(slide.slide_layout.shapes, "slide-layout"))
        items.extend(extract_collection_items(slide.slide_layout.slide_master.shapes, "slide-master"))

        slides.append(
            {
                "slideNumber": index,
                "text": slide_text_from_items(items),
                "textBlocks": text_blocks_from_items(items),
                "extractedItems": items,
                "extractionWarnings": warnings_from_items(items),
            }
        )

    print(json.dumps({"slides": slides}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
