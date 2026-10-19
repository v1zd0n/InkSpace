# vision

Reads photos of paper sketches and returns their strokes in the sketch format of
`packages/sketch` (task A22). See SPEC.md for what it does and how.

## Run it

With Docker, together with the other local services:

```sh
docker compose --profile vision up -d     # http://127.0.0.1:8000/health
```

Or with Python 3.12+ on your computer:

```sh
cd services/vision
python -m venv .venv
.venv/Scripts/activate                     # Windows; on macOS and Linux: source .venv/bin/activate
pip install --no-deps -r requirements-test.txt
python -m pytest                           # the tests
uvicorn vision.app:app --port 8000         # the service
python -m vision photo.jpg --picture found.png
```

The studio's mock API forwards photos to the service when `VITE_VISION_URL` is set (for example
`VITE_VISION_URL=http://127.0.0.1:8000` in `apps/studio/.env.local`); start the service with
`VISION_CORS_ORIGINS=http://localhost:5173` so the browser may call it. Without it the mock
answers with a sample drawing.

## Photographing a drawing

- The whole sheet, from above, in daylight or under a lamp, on a darker table.
- A dark pen or felt-tip; pencil works when it is pressed hard.
- The signs of the studio's legend ("Как се рисува"): a box with a cross is an image, a zigzag is
  text, three short lines are a menu.

## Accuracy

`scripts/photo_test_set.py` makes the 20 synthetic photos of the accuracy report, and
`scripts/photos_to_test_set.py` turns photos by people into pages to label (docs/accuracy/README.md).

## Updating a package

Pick a version published at least two weeks ago, change it in `pyproject.toml`, then in a clean
environment: `pip install --uploaded-prior-to P14D <the dependencies>` and copy `pip freeze` into
`requirements.txt` (and the test packages into `requirements-test.txt`).
