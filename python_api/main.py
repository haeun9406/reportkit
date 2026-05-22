import json
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask

from scripts.ppt_margin import process_presentation

app = FastAPI(title="ReportKit PPT API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/ppt/align")
async def align_ppt(
    file: UploadFile = File(...),
    margins: str = Form(...),
    mode: str = Form("apply"),
):
    try:
        if mode not in {"preview", "apply"}:
            raise HTTPException(status_code=400, detail="mode는 preview 또는 apply여야 합니다.")

        if not file.filename or not file.filename.lower().endswith(".pptx"):
            raise HTTPException(status_code=400, detail="PPTX 파일이 필요합니다.")

        settings = json.loads(margins)
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=400, detail="여백 설정 JSON이 올바르지 않습니다.") from error

    try:
        with tempfile.TemporaryDirectory(prefix="reportkit-ppt-") as temp_dir:
            input_path = Path(temp_dir) / file.filename
            output_fd, output_name = tempfile.mkstemp(prefix="aligned-", suffix=".pptx")
            os.close(output_fd)
            output_path = Path(output_name)

            input_path.write_bytes(await file.read())
            preview = process_presentation(mode, str(input_path), str(output_path), settings)

            if mode == "preview":
                if output_path.exists():
                    output_path.unlink(missing_ok=True)
                return JSONResponse(preview)

            if not output_path.exists():
                raise HTTPException(status_code=500, detail="정렬된 PPTX 파일 생성에 실패했습니다.")

            return FileResponse(
                path=str(output_path),
                media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
                filename=f"aligned-{file.filename}",
                background=BackgroundTask(output_path.unlink, missing_ok=True),
            )
    except HTTPException:
        raise
    except Exception as error:
        return JSONResponse(
            status_code=500,
            content={
                "error": str(error) or "PPT 정렬 처리 중 알 수 없는 오류가 발생했습니다."
            },
        )
