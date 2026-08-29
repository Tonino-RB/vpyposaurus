# vpype Studio

A local, browser-based GUI for [vpype](https://vpype.readthedocs.io/) — the pen-plotter
toolkit — including the [vpype-occult](https://github.com/tatarize/vpype-occult) hidden-line-removal
plugin. Upload an SVG, tune optimisations across tabs, and see a live before/after preview,
statistics, and a step-by-step log of what each optimisation actually changed.

Everything runs locally in a Python virtual environment; no data leaves your machine.

## Run it

```bash
./run.sh
```

This creates `venv/` on first run, installs `requirements.txt`, and starts the server at
<http://127.0.0.1:8000>. Open that URL in a browser.

Manual equivalent:

```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn backend.main:app --reload
```

## What's inside

Six tabs, run in this fixed order (Layers first, since Occult and everything after it depends
on the final layer structure and draw order; Layout last):

- **Layers** — layer copy / move / swap / reverse / delete, and per-layer colour, opacity, pen
  width.
- **Occult** — the vpype-occult plugin: removes lines hidden behind shapes drawn later, with
  options to keep occulted lines on a separate layer, ignore/cross layers, or reverse draw order.
- **Operations** — circle crop, line shuffle, page rotate, reverse line order, snap to grid,
  split all segments, split by distance, squiggles filter.
- **Line Optimisation** — filter, line merge, line simplify, reloop, line sort (pen-up travel
  minimisation, with optional two-opt), and multipass.
- **Transform** — scale, scale-to-size, rotate, translate, skew, crop, trim.
- **Layout** — page size (standard or custom), landscape, fit-to-margin, alignment.

Every stage that vpype supports targeting by layer exposes a "target layer" picker (pill
buttons: All layers, or any specific one/combination — vpype's own `-l 1,3` comma syntax under
the hood) populated from the layers actually detected in your uploaded file.

Every optimisation is applied through vpype's own Python API (`vpype_cli.execute`), stage by
stage, so the "What changed" panel reports real before/after path counts and pen-up/pen-down
distances for each individual step, not just the end-to-end result. The comparison view can
show the original and optimised drawing side by side or overlaid.

Deliberately out of scope: geometry *generators* (arc/circle/text/random/frame/...) since this
is a tool for optimising a drawing you already have, not for drawing new shapes from scratch;
and pure introspection/config commands (`stat`, `propget`/`propset`/..., `pens`) that don't
transform geometry.

## Architecture

- `backend/` — a small FastAPI app. `schemas.py` defines the (validated, bounded) pipeline
  configuration; `pipeline.py` turns it into a vpype command pipeline and runs it stage by
  stage; `main.py` exposes `/api/upload` and `/api/process` and serves the frontend.
- `frontend/` — a dependency-free HTML/CSS/JS single-page app. All SVG previews are rendered
  through vpype's own SVG writer (never the raw uploaded file) inside sandboxed iframes, so an
  untrusted upload can't run script content in the page.

## Notes

- Uploads are capped at 20 MB and are kept in `backend/uploads/` (only the most recent 30 are
  retained); nothing is uploaded anywhere external.
- Every numeric/enum input is validated and bounded server-side (`backend/schemas.py`) before
  it's ever formatted into a vpype command — the pipeline builder never interpolates raw text
  from the browser into the command string.
