import json
import sys
from typing import Dict, Iterable, List, Optional, Tuple

from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE

EMU_PER_PX = 9525


def get_shape_box(shape) -> Optional[Tuple[int, int, int, int]]:
    if not hasattr(shape, "left") or not hasattr(shape, "top"):
        return None

    width = getattr(shape, "width", 0)
    height = getattr(shape, "height", 0)

    if width <= 0 or height <= 0:
        return None

    left = int(shape.left)
    top = int(shape.top)
    return left, top, left + int(width), top + int(height)


def shape_name(shape) -> str:
    return getattr(shape, "name", "") or ""


def shape_text(shape) -> str:
    if not hasattr(shape, "text"):
        return ""
    return (shape.text or "").strip()


def is_placeholder_shape(shape) -> bool:
    try:
        return bool(getattr(shape, "is_placeholder", False))
    except Exception:
        return False


def is_background_like(shape, slide_width: int, slide_height: int) -> bool:
    box = get_shape_box(shape)
    if not box:
        return False
    left, top, right, bottom = box
    width = right - left
    height = bottom - top
    return width >= int(slide_width * 0.9) and height >= int(slide_height * 0.9)


def is_page_number_like(shape) -> bool:
    text = shape_text(shape)
    if not text:
        return False
    normalized = text.replace(" ", "")
    return normalized.isdigit() and len(normalized) <= 3


def is_logo_like(shape) -> bool:
    if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
        return True
    name = shape_name(shape).lower()
    return "logo" in name or "brand" in name


def should_exclude_shape(shape, settings: dict, slide_width: int, slide_height: int) -> Optional[str]:
    options = settings["excludeOptions"]

    if options.get("excludePlaceholdersAndLockedLikeShapes") and is_placeholder_shape(shape):
        return "플레이스홀더/잠긴 객체 유사 대상"

    if options.get("excludeBackgroundLikeShapes") and is_background_like(shape, slide_width, slide_height):
        return "배경 유사 객체"

    if options.get("excludePageNumbers") and is_page_number_like(shape):
        return "페이지 번호 유사 객체"

    if options.get("excludeLogos") and is_logo_like(shape):
        return "로고/이미지 유사 객체"

    return None


def get_move_delta(shape, slide_width: int, slide_height: int, settings: dict) -> Tuple[int, int, List[str]]:
    directions = settings["directions"]
    box = get_shape_box(shape)
    if not box:
        return 0, 0, []

    left, top, right, bottom = box
    width = right - left
    height = bottom - top

    dx = 0
    dy = 0
    details: List[str] = []

    left_config = directions.get("left", {})
    if left_config.get("enabled"):
        target_left = int(float(left_config.get("value", 0)) * EMU_PER_PX)
        dx = target_left - left
        details.append(f"left -> {int(left_config.get('value', 0))}px")

    right_config = directions.get("right", {})
    if right_config.get("enabled"):
        target_left = int(slide_width - float(right_config.get("value", 0)) * EMU_PER_PX - width)
        dx = target_left - left
        details.append(f"right -> {int(right_config.get('value', 0))}px")

    top_config = directions.get("top", {})
    if top_config.get("enabled"):
        target_top = int(float(top_config.get("value", 0)) * EMU_PER_PX)
        dy = target_top - top
        details.append(f"top -> {int(top_config.get('value', 0))}px")

    bottom_config = directions.get("bottom", {})
    if bottom_config.get("enabled"):
        target_top = int(slide_height - float(bottom_config.get("value", 0)) * EMU_PER_PX - height)
        dy = target_top - top
        details.append(f"bottom -> {int(bottom_config.get('value', 0))}px")

    return dx, dy, details


def move_shape(shape, dx: int, dy: int) -> None:
    if dx and hasattr(shape, "left"):
        shape.left = int(shape.left + dx)
    if dy and hasattr(shape, "top"):
        shape.top = int(shape.top + dy)


def align_slide(slide, slide_width: int, slide_height: int, settings: dict, apply_changes: bool) -> Dict:
    moved_shapes = 0
    excluded_shapes = 0
    unchanged_shapes = 0
    details: List[str] = []

    for shape in slide.shapes:
        box = get_shape_box(shape)
        if not box:
            continue

        exclusion_reason = should_exclude_shape(shape, settings, slide_width, slide_height)
        if exclusion_reason:
            excluded_shapes += 1
            details.append(f"{shape_name(shape) or '이름 없는 객체'} 제외: {exclusion_reason}")
            continue

        dx, dy, move_details = get_move_delta(shape, slide_width, slide_height, settings)
        if dx == 0 and dy == 0:
            unchanged_shapes += 1
            continue

        if apply_changes:
            move_shape(shape, dx, dy)

        moved_shapes += 1
        detail_text = ", ".join(move_details)
        details.append(
            f"{shape_name(shape) or '이름 없는 객체'} 이동: dx={round(dx / EMU_PER_PX, 1)}px, dy={round(dy / EMU_PER_PX, 1)}px ({detail_text})"
        )

    return {
        "movedShapes": moved_shapes,
        "excludedShapes": excluded_shapes,
        "unchangedShapes": unchanged_shapes,
        "details": details[:12],
    }


def main() -> int:
    if len(sys.argv) != 5:
        print("Usage: ppt_margin.py <mode> <input.pptx> <output.pptx> <settings_json>", file=sys.stderr)
        return 1

    mode = sys.argv[1]
    input_path = sys.argv[2]
    output_path = sys.argv[3]
    settings = json.loads(sys.argv[4])

    if mode not in {"preview", "apply"}:
        print("mode must be preview or apply", file=sys.stderr)
        return 1

    preview = process_presentation(mode, input_path, output_path, settings)
    print(json.dumps(preview, ensure_ascii=False))
    return 0


def process_presentation(mode: str, input_path: str, output_path: str, settings: dict) -> Dict:
    presentation = Presentation(input_path)
    apply_changes = mode == "apply"
    slide_summaries: List[Dict] = []
    total_moved = 0
    total_excluded = 0
    total_unchanged = 0

    for index, slide in enumerate(presentation.slides, start=1):
        summary = align_slide(
            slide,
            presentation.slide_width,
            presentation.slide_height,
            settings,
            apply_changes,
        )
        summary["slideNumber"] = index
        slide_summaries.append(summary)
        total_moved += summary["movedShapes"]
        total_excluded += summary["excludedShapes"]
        total_unchanged += summary["unchangedShapes"]

    if apply_changes:
        presentation.save(output_path)

    return {
        "totalSlides": len(slide_summaries),
        "movedShapes": total_moved,
        "excludedShapes": total_excluded,
        "unchangedShapes": total_unchanged,
        "slides": slide_summaries,
    }


if __name__ == "__main__":
    raise SystemExit(main())
