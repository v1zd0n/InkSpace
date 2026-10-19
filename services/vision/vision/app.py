"""The HTTP service: `POST /photo` with a photo of a paper sketch, the strokes back as JSON."""

from __future__ import annotations

import os
from typing import Any, Literal

from fastapi import FastAPI, File, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from vision.pipeline import decode_image, read_photo

#: Larger photos are refused; the studio sends them made smaller (at most 2400 px a side).
MAX_BYTES = 12 * 1024 * 1024
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


class Stroke(BaseModel):
    id: str
    pointer: Literal["pen"]
    points: list[tuple[float, float, float, float]]


class Sketch(BaseModel):
    """The sketch format of packages/sketch (`Sketch` in src/types.ts)."""

    width: int
    height: int
    strokes: list[Stroke]
    shapes: list[dict[str, Any]] = Field(default_factory=list)


class Sheet(BaseModel):
    found: bool = Field(description="Whether the edges of a sheet of paper were found.")
    corners: list[tuple[float, float]] | None = Field(
        description="The sheet's corners in the photo: top-left, top-right, bottom-right, bottom-left."
    )


class PhotoResult(BaseModel):
    sketch: Sketch
    sheet: Sheet
    marks: int = Field(description="How many marks (boxes, lines, crosses, …) were found.")


class Problem(Exception):
    """An answer with the `Error` shape of the API: a code for the studio, a message for people."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


app = FastAPI(
    title="Sketch Site Builder – vision",
    version="0.1.0",
    description="Reads photos of paper sketches and returns their strokes (task A22).",
    license_info={"name": "GPL-3.0-only", "identifier": "GPL-3.0-only"},
)

_origins = [origin.strip() for origin in os.environ.get("VISION_CORS_ORIGINS", "").split(",")]
if any(_origins):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin for origin in _origins if origin],
        allow_methods=["GET", "POST"],
        allow_headers=["*"],
    )


@app.exception_handler(Problem)
async def problem_answer(_: Request, problem: Problem) -> JSONResponse:
    return JSONResponse({"code": problem.code, "message": problem.message}, status_code=problem.status)


@app.exception_handler(RequestValidationError)
async def validation_answer(_: Request, error: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        {"code": "validation_failed", "message": "Send the photo as the multipart field 'file'."},
        status_code=400,
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/photo", response_model=PhotoResult)
async def photo(file: UploadFile = File(...)) -> PhotoResult:
    if file.content_type not in IMAGE_TYPES:
        raise Problem(415, "unsupported_type", "Send a JPEG, PNG or WebP photo.")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise Problem(413, "too_large", "The photo is larger than 12 MB.")
    image = decode_image(data)
    if image is None:
        raise Problem(400, "not_an_image", "The file is not a photo that can be read.")
    # Reading a photo takes about a second of work; the event loop stays free meanwhile.
    reading = await run_in_threadpool(read_photo, image)
    return PhotoResult(
        sketch=Sketch.model_validate(reading.sketch),
        sheet=Sheet(found=reading.sheet_found, corners=reading.corners),
        marks=reading.marks,
    )
