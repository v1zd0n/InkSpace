import cv2
import pytest
from fastapi.testclient import TestClient

import vision.app
from vision.app import app

client = TestClient(app)


def jpeg(image) -> bytes:
    return cv2.imencode(".jpg", image)[1].tobytes()


def test_says_it_is_healthy():
    assert client.get("/health").json() == {"status": "ok"}


def test_reads_a_photo_into_strokes(page_photo):
    photo, _ = page_photo
    answer = client.post("/photo", files={"file": ("sketch.jpg", jpeg(photo), "image/jpeg")})
    assert answer.status_code == 200
    body = answer.json()
    assert body["marks"] == 10
    assert body["sheet"]["found"] is True and len(body["sheet"]["corners"]) == 4
    assert body["sketch"]["width"] == 1280 and body["sketch"]["shapes"] == []
    assert body["sketch"]["strokes"][0]["id"] == "photo-1-1"


@pytest.mark.parametrize(
    ("files", "status", "code"),
    [
        ({"file": ("notes.txt", b"hello", "text/plain")}, 415, "unsupported_type"),
        ({"file": ("broken.jpg", b"hello", "image/jpeg")}, 400, "not_an_image"),
        ({"photo": ("sketch.jpg", b"hello", "image/jpeg")}, 400, "validation_failed"),
    ],
)
def test_answers_problems_with_a_code(files, status, code):
    answer = client.post("/photo", files=files)
    assert answer.status_code == status
    assert answer.json()["code"] == code


def test_refuses_photos_that_are_too_large(monkeypatch, page_photo):
    monkeypatch.setattr(vision.app, "MAX_BYTES", 1000)
    photo, _ = page_photo
    answer = client.post("/photo", files={"file": ("big.jpg", jpeg(photo), "image/jpeg")})
    assert answer.status_code == 413
    assert answer.json()["code"] == "too_large"
