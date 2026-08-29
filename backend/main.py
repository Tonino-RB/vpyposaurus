from __future__ import annotations

import os
import uuid

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import vpype

from .pipeline import layer_summary, load_document, render_svg, run_pipeline, snapshot, strip_inherited_presentation_attrs
from .schemas import ProcessRequest

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
FRONTEND_DIR = os.path.normpath(os.path.join(BASE_DIR, "..", "frontend"))
MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB
MAX_STORED_UPLOADS = 30

os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI(title="vpype Studio")


@app.middleware("http")
async def no_cache(request, call_next):
    # This is a single-user local tool that gets edited and re-run often;
    # a browser silently serving a stale cached app.js/index.html after an
    # update is a worse failure mode than the lost caching performance.
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def _prune_uploads() -> None:
    files = sorted(
        (os.path.join(UPLOAD_DIR, f) for f in os.listdir(UPLOAD_DIR)),
        key=os.path.getmtime,
    )
    while len(files) > MAX_STORED_UPLOADS:
        oldest = files.pop(0)
        try:
            os.remove(oldest)
        except OSError:
            pass


def _upload_path(file_id: str) -> str:
    # file_id is always a uuid4 we generated ourselves - never derived from
    # client-supplied text - so this can't be used for path traversal.
    return os.path.join(UPLOAD_DIR, f"{file_id}.svg")


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "vpype_version": vpype.__version__,
        "occult_available": True,
    }


@app.post("/api/upload")
async def upload_svg(file: UploadFile = File(...)):
    if not (file.filename or "").lower().endswith(".svg"):
        raise HTTPException(400, "Please upload a .svg file.")

    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(400, f"File too large (max {MAX_UPLOAD_BYTES // (1024 * 1024)} MB).")
    if not data:
        raise HTTPException(400, "Uploaded file is empty.")

    file_id = uuid.uuid4().hex
    path = _upload_path(file_id)
    with open(path, "wb") as f:
        f.write(strip_inherited_presentation_attrs(data))

    try:
        doc = load_document(path)
    except Exception as exc:  # noqa: BLE001 - surface parser errors to the user
        os.remove(path)
        raise HTTPException(400, f"Could not parse this SVG: {exc}") from exc

    _prune_uploads()

    return {
        "file_id": file_id,
        "filename": file.filename,
        # Re-serialised by vpype, never the raw upload: vpype's writer only ever
        # emits the path geometry it extracted, so this is safe to render as-is
        # (still displayed inside a sandboxed iframe on the frontend for defense
        # in depth).
        "original_preview_svg": render_svg(doc),
        "original_stats": snapshot(doc),
        "layers": layer_summary(doc),
    }


@app.post("/api/process")
def process(req: ProcessRequest):
    path = _upload_path(req.file_id)
    if not os.path.exists(path):
        raise HTTPException(404, "Unknown file_id - please re-upload the SVG.")

    try:
        result = run_pipeline(path, req.config, req.preview_mode)
    except Exception as exc:  # noqa: BLE001 - surface pipeline errors to the user
        raise HTTPException(422, f"Pipeline failed: {exc}") from exc

    return JSONResponse(result)


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
