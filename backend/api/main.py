from contextlib import asynccontextmanager
import logging
from pathlib import Path
import os

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.services.image_validation import ImageValidationError, validate_brain_mri_upload
from backend.services.model_service import ModelService

logger = logging.getLogger(__name__)
PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODEL_PATH = Path(os.getenv("NEUROSCAN_MODEL_PATH", PROJECT_ROOT / "models" / "neuroscan_final.keras"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.model_service = ModelService(MODEL_PATH)
    yield


app = FastAPI(title="NEUROSCAN // AI API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health():
    service = getattr(app.state, "model_service", None)
    return {
        "status": "ok",
        "model_loaded": bool(service and service.loaded),
        "model_error": getattr(service, "load_error", None),
    }


@app.get("/api/model-info")
async def model_info():
    service = app.state.model_service
    return service.model_info()


@app.post("/api/analyze")
async def analyze(file: UploadFile = File(...)):
    try:
        image_rgb = await validate_brain_mri_upload(file)
        return app.state.model_service.analyze(image_rgb)
    except ImageValidationError as error:
        logger.warning("Rejected MRI upload code=%s", error.error_code)
        return JSONResponse(
            status_code=error.status_code,
            content=error.as_response(),
        )
