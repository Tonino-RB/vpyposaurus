"""Builds a vpype pipeline from a PipelineConfig and executes it stage-by-stage
so we can report before/after statistics for every individual optimisation step.

Stage order is fixed and mirrors the tab order in the UI:

    Layers -> Occult -> Operations -> Line Optimisation -> Transform -> Layout

Layer restructuring (copy/move/swap/delete/reverse, colour/alpha/penwidth) runs
first because Occult's hidden-line removal - and everything downstream - depends
on the final layer structure and draw order. Every layer-targeting dropdown in
the UI is populated from the *original* uploaded file's layers, so subsequent
restructuring inside the same run isn't reflected back into those dropdowns;
this is a deliberate simplification rather than a full reactive layer-state
simulation in the frontend.
"""
from __future__ import annotations

import os
import re
import tempfile
from typing import Any

import vpype
import vpype_cli

from .schemas import PipelineConfig

# Some tools (e.g. Bantam Tools Draw App) export per-path presentation
# attributes as the literal CSS keyword `inherit` rather than omitting them,
# deferring to the enclosing layer's <g> attributes - standard, valid SVG.
# vpype's reader (via svgelements) resolves stroke="inherit" (colour)
# correctly but not stroke-width="inherit", which silently resolves to a 0
# pen width: every stroke becomes invisible once vpype writes the SVG back
# out, even though the geometry itself was read correctly. Simply removing
# the attribute lets normal attribute-absence inheritance apply, which
# resolves correctly for both - verified against a real file exhibiting this.
_INHERIT_ATTR_RE = re.compile(r'\s+(?:stroke-width|stroke|fill)=(["\'])inherit\1', re.IGNORECASE)


def strip_inherited_presentation_attrs(svg_bytes: bytes) -> bytes:
    text = svg_bytes.decode("utf-8", errors="replace")
    return _INHERIT_ATTR_RE.sub("", text).encode("utf-8")

PX_PER_MM = 96.0 / 25.4

NUMERIC_KEYS = ("path_count", "segment_count", "length_mm", "pen_up_mm", "total_mm")


def mm(value: float) -> str:
    return f"{value}mm"


def snapshot(doc: "vpype.Document") -> dict[str, Any]:
    path_count = sum(len(lc) for lc in doc.layers.values())
    length_px = doc.length()
    pen_up_px = doc.pen_up_length()
    bounds = doc.bounds()
    return {
        "path_count": path_count,
        "segment_count": doc.segment_count(),
        "layer_count": len(doc.layers),
        "layer_ids": sorted(doc.layers.keys()),
        "length_mm": length_px / PX_PER_MM,
        "pen_up_mm": pen_up_px / PX_PER_MM,
        "total_mm": (length_px + pen_up_px) / PX_PER_MM,
        "bounds_mm": [b / PX_PER_MM for b in bounds] if bounds else None,
        "page_size_mm": [v / PX_PER_MM for v in doc.page_size] if doc.page_size else None,
    }


def layer_summary(doc: "vpype.Document") -> list[dict[str, Any]]:
    """Per-layer info used to populate 'target layer' pickers in the UI."""
    out = []
    for lid in sorted(doc.layers.keys()):
        lc = doc.layers[lid]
        color = lc.property("vp_color")
        name = lc.property("vp_name")
        out.append(
            {
                "id": lid,
                "name": str(name) if name else f"Layer {lid}",
                "color": str(color) if color else None,
                "path_count": len(lc),
            }
        )
    return out


def _lflag(layer: str) -> list[str]:
    """Builds the -l/--layer flag, omitted entirely when targeting 'all'
    (vpype's own default), which keeps generated commands minimal."""
    return [] if layer == "all" else ["-l", layer]


def build_stages(cfg: PipelineConfig) -> list[tuple[str, str, str, dict]]:
    """Returns an ordered list of (key, label, vpype_command, params) for enabled stages."""
    stages: list[tuple[str, str, str, dict]] = []

    # --- Layers: restructuring + styling, runs first -----------------------

    lc = cfg.layers.lcopy
    if lc.enabled:
        parts = ["lcopy", "-p", str(lc.prob)]
        if lc.no_prop:
            parts.append("-m")
        parts += [lc.sources, lc.dest]
        stages.append(("lcopy", "Layer Copy", " ".join(parts), lc.model_dump()))

    lmv = cfg.layers.lmove
    if lmv.enabled:
        parts = ["lmove", "-p", str(lmv.prob)]
        if lmv.no_prop:
            parts.append("-m")
        parts += [lmv.sources, lmv.dest]
        stages.append(("lmove", "Layer Move", " ".join(parts), lmv.model_dump()))

    lsw = cfg.layers.lswap
    if lsw.enabled:
        parts = ["lswap", "-p", str(lsw.prob)]
        if lsw.no_prop:
            parts.append("-m")
        parts += [str(lsw.first), str(lsw.second)]
        stages.append(("lswap", "Layer Swap", " ".join(parts), lsw.model_dump()))

    lrv = cfg.layers.lreverse
    if lrv.enabled:
        stages.append(("lreverse", "Layer Reverse", f"lreverse {lrv.layers}", lrv.model_dump()))

    ldl = cfg.layers.ldelete
    if ldl.enabled:
        parts = ["ldelete"]
        if ldl.keep:
            parts.append("-k")
        parts += ["-p", str(ldl.prob), ldl.layers]
        stages.append(("ldelete", "Layer Delete", " ".join(parts), ldl.model_dump()))

    col = cfg.layers.color
    if col.enabled:
        parts = ["color"] + _lflag(col.layer) + [col.color]
        stages.append(("color", "Layer Colour", " ".join(parts), col.model_dump()))

    alp = cfg.layers.alpha
    if alp.enabled:
        parts = ["alpha"] + _lflag(alp.layer) + [str(alp.alpha)]
        stages.append(("alpha", "Layer Opacity", " ".join(parts), alp.model_dump()))

    pw = cfg.layers.penwidth
    if pw.enabled:
        parts = ["penwidth"] + _lflag(pw.layer) + [mm(pw.width_mm)]
        stages.append(("penwidth", "Pen Width", " ".join(parts), pw.model_dump()))

    # --- Occult --------------------------------------------------------------

    o = cfg.occult
    if o.enabled:
        parts = ["occult", "-t", mm(o.tolerance_mm)]
        if o.keep_occulted:
            parts.append("-k")
        if o.ignore_layers:
            parts.append("-i")
        if o.across_layers:
            parts.append("-a")
        if o.reverse:
            parts.append("-r")
        parts += _lflag(o.layer)
        stages.append(("occult", "Occult — Hidden Line Removal", " ".join(parts), o.model_dump()))

    # --- Operations ------------------------------------------------------------

    cc = cfg.operations.circlecrop
    if cc.enabled:
        parts = ["circlecrop", "-q", mm(cc.quantization_mm)] + _lflag(cc.layer) + [mm(cc.x_mm), mm(cc.y_mm), mm(cc.r_mm)]
        stages.append(("circlecrop", "Circle Crop", " ".join(parts), cc.model_dump()))

    lsh = cfg.operations.lineshuffle
    if lsh.enabled:
        parts = ["lineshuffle"] + _lflag(lsh.layer)
        stages.append(("lineshuffle", "Line Shuffle", " ".join(parts), lsh.model_dump()))

    pr = cfg.operations.pagerotate
    if pr.enabled:
        parts = ["pagerotate"]
        if pr.clockwise:
            parts.append("-cw")
        if pr.orientation != "always":
            parts += ["-o", pr.orientation]
        stages.append(("pagerotate", "Page Rotate", " ".join(parts), pr.model_dump()))

    rv = cfg.operations.reverse
    if rv.enabled:
        parts = ["reverse"]
        if rv.flip:
            parts.append("-f")
        parts += _lflag(rv.layer)
        stages.append(("reverse", "Reverse Line Order", " ".join(parts), rv.model_dump()))

    sn = cfg.operations.snap
    if sn.enabled:
        parts = ["snap"] + _lflag(sn.layer) + [mm(sn.pitch_mm)]
        stages.append(("snap", "Snap to Grid", " ".join(parts), sn.model_dump()))

    sa = cfg.operations.splitall
    if sa.enabled:
        parts = ["splitall"] + _lflag(sa.layer)
        stages.append(("splitall", "Split All Segments", " ".join(parts), sa.model_dump()))

    sd = cfg.operations.splitdist
    if sd.enabled:
        parts = ["splitdist"] + _lflag(sd.layer) + [mm(sd.distance_mm)]
        stages.append(("splitdist", "Split by Distance", " ".join(parts), sd.model_dump()))

    sq = cfg.operations.squiggles
    if sq.enabled:
        parts = ["squiggles", "-a", mm(sq.amplitude_mm), "-p", mm(sq.period_mm), "-q", mm(sq.quantization_mm)] + _lflag(sq.layer)
        stages.append(("squiggles", "Squiggles Filter", " ".join(parts), sq.model_dump()))

    # --- Line Optimisation -----------------------------------------------------

    fl = cfg.line_opt.filter
    if fl.enabled and (fl.min_length_mm is not None or fl.max_length_mm is not None or fl.closed_mode != "any"):
        parts = ["filter"]
        if fl.min_length_mm is not None:
            parts += ["-m", mm(fl.min_length_mm)]
        if fl.max_length_mm is not None:
            parts += ["-M", mm(fl.max_length_mm)]
        if fl.closed_mode == "closed_only":
            parts.append("-c")
        elif fl.closed_mode == "open_only":
            parts.append("-o")
        parts += ["-t", mm(fl.tolerance_mm)] + _lflag(fl.layer)
        stages.append(("filter", "Filter Paths", " ".join(parts), fl.model_dump()))

    lm = cfg.line_opt.linemerge
    if lm.enabled:
        parts = ["linemerge", "-t", mm(lm.tolerance_mm)]
        if lm.no_flip:
            parts.append("-f")
        parts += _lflag(lm.layer)
        stages.append(("linemerge", "Line Merge", " ".join(parts), lm.model_dump()))

    ls = cfg.line_opt.linesimplify
    if ls.enabled:
        parts = ["linesimplify", "-t", mm(ls.tolerance_mm)] + _lflag(ls.layer)
        stages.append(("linesimplify", "Line Simplify", " ".join(parts), ls.model_dump()))

    rl = cfg.line_opt.reloop
    if rl.enabled:
        parts = ["reloop", "-t", mm(rl.tolerance_mm)] + _lflag(rl.layer)
        stages.append(("reloop", "Reloop (Seam Randomisation)", " ".join(parts), rl.model_dump()))

    lsort = cfg.line_opt.linesort
    if lsort.enabled:
        parts = ["linesort"]
        if lsort.no_flip:
            parts.append("-f")
        if lsort.two_opt:
            parts += ["-t", "-p", str(lsort.passes)]
        parts += _lflag(lsort.layer)
        stages.append(("linesort", "Line Sort (Minimise Pen-Up Travel)", " ".join(parts), lsort.model_dump()))

    mp = cfg.line_opt.multipass
    if mp.enabled:
        parts = ["multipass", "-n", str(mp.count)] + _lflag(mp.layer)
        stages.append(("multipass", "Multipass", " ".join(parts), mp.model_dump()))

    # --- Transform ---------------------------------------------------------

    sc = cfg.transform.scale
    if sc.enabled and not (sc.x == 1.0 and sc.y == 1.0):
        y = sc.x if sc.uniform else sc.y
        parts = ["scale"] + _lflag(sc.layer) + ["--", str(sc.x), str(y)]
        stages.append(("scale", "Scale", " ".join(parts), sc.model_dump()))

    st = cfg.transform.scaleto
    if st.enabled:
        parts = ["scaleto"] + _lflag(st.layer)
        if st.fit_dimensions:
            parts.append("-f")
        parts += [mm(st.width_mm), mm(st.height_mm)]
        stages.append(("scaleto", "Scale To", " ".join(parts), st.model_dump()))

    rot = cfg.transform.rotate
    if rot.enabled and rot.angle_deg != 0:
        parts = ["rotate"] + _lflag(rot.layer) + ["--", str(rot.angle_deg)]
        stages.append(("rotate", "Rotate", " ".join(parts), rot.model_dump()))

    sk = cfg.transform.skew
    if sk.enabled and (sk.x_deg != 0 or sk.y_deg != 0):
        parts = ["skew"] + _lflag(sk.layer) + ["--", str(sk.x_deg), str(sk.y_deg)]
        stages.append(("skew", "Skew", " ".join(parts), sk.model_dump()))

    tr = cfg.transform.translate
    if tr.enabled and (tr.dx_mm != 0 or tr.dy_mm != 0):
        parts = ["translate"] + _lflag(tr.layer) + ["--", mm(tr.dx_mm), mm(tr.dy_mm)]
        stages.append(("translate", "Translate", " ".join(parts), tr.model_dump()))

    cr = cfg.transform.crop
    if cr.enabled:
        parts = ["crop"] + _lflag(cr.layer) + [mm(cr.x_mm), mm(cr.y_mm), mm(cr.w_mm), mm(cr.h_mm)]
        stages.append(("crop", "Crop", " ".join(parts), cr.model_dump()))

    tm = cfg.transform.trim
    if tm.enabled:
        parts = ["trim"] + _lflag(tm.layer) + [mm(tm.mx_mm), mm(tm.my_mm)]
        stages.append(("trim", "Trim", " ".join(parts), tm.model_dump()))

    # --- Layout --------------------------------------------------------------

    lo = cfg.layout
    if lo.enabled:
        size = f"{lo.custom_w_mm}mmx{lo.custom_h_mm}mm" if lo.page_size == "custom" else lo.page_size
        parts = ["layout"]
        if lo.landscape:
            parts.append("-l")
        if lo.fit_to_margins_mm is not None:
            parts += ["-m", mm(lo.fit_to_margins_mm)]
        parts += ["-h", lo.align, "-v", lo.valign, size]
        stages.append(("layout", "Layout / Page Size", " ".join(parts), lo.model_dump()))

    return stages


def _delta(before: dict, after: dict) -> dict:
    return {k: after[k] - before[k] for k in NUMERIC_KEYS}


def render_svg(doc: "vpype.Document", color_mode: str = "default", pen_up: bool = False) -> str:
    """Serialise a Document back to SVG text via vpype's own writer.

    Routing every preview through vpype's `write` (rather than ever forwarding
    raw, user-uploaded SVG bytes to the browser) means the output can only ever
    contain the path/line geometry vpype extracted - no <script>, no foreign
    elements - which is what makes it safe to render in the frontend.
    """
    with tempfile.TemporaryDirectory(prefix="vpype_out_") as td:
        out_path = os.path.join(td, "out.svg")
        cmd = f"write --color-mode {color_mode}"
        if pen_up:
            cmd += " --pen-up"
        cmd += f' "{out_path}"'
        vpype_cli.execute(cmd, doc)
        return _read_or_blank(out_path)


def load_document(input_svg_path: str) -> "vpype.Document":
    return vpype_cli.execute(f'read "{input_svg_path}"')


def run_pipeline(input_svg_path: str, cfg: PipelineConfig, preview_mode: str = "normal") -> dict:
    doc = load_document(input_svg_path)
    original_stats = snapshot(doc)

    stages = build_stages(cfg)
    log = []
    for key, label, command, params in stages:
        before = snapshot(doc)
        doc = vpype_cli.execute(command, doc)
        after = snapshot(doc)
        log.append(
            {
                "key": key,
                "label": label,
                "command": command,
                "params": params,
                "before": before,
                "after": after,
                "delta": _delta(before, after),
            }
        )

    final_stats = snapshot(doc)
    overall_delta = _delta(original_stats, final_stats)

    color_mode = "path" if preview_mode == "path_colors" else "default"
    preview_svg = render_svg(doc, color_mode=color_mode, pen_up=(preview_mode == "pen_up"))
    download_svg = render_svg(doc)

    return {
        "original_stats": original_stats,
        "final_stats": final_stats,
        "overall_delta": overall_delta,
        "stage_log": log,
        "preview_svg": preview_svg,
        "download_svg": download_svg,
        "final_layers": layer_summary(doc),
    }


def _read_or_blank(path: str) -> str:
    if not os.path.exists(path):
        return "<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'></svg>"
    with open(path, "r", encoding="utf-8") as f:
        return f.read()
