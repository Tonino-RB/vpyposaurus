"""Pydantic models describing the optimisation pipeline configuration.

Every value the frontend can send is a bounded number, an enum choice, or a
tightly-regex-validated layer selector - nothing here is ever spliced into
the vpype pipeline as free text, so the pipeline builder in pipeline.py stays
injection-safe by construction.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

PageSize = Literal[
    "tight", "a6", "a5", "a4", "a3", "a2", "a1", "a0",
    "letter", "legal", "executive", "tabloid", "custom",
]

# vpype accepts 'all', a single layer id, or a comma-separated (no whitespace)
# list of ids for every -l/--layer option - confirmed against vpype 1.15's
# own --help text and by direct testing of `color -l 1,3 red`.
def _layer_field(default: str = "all") -> Field:
    return Field(default, pattern=r"^(all|\d+(,\d+)*)$", max_length=200)


# ---------------------------------------------------------------------------
# Layers tab: restructuring + per-layer styling. Runs first in the pipeline,
# before Occult, since occlusion and everything downstream depends on the
# final layer structure and draw order.
# ---------------------------------------------------------------------------


class LCopyConfig(BaseModel):
    enabled: bool = False
    sources: str = _layer_field()
    dest: str = Field("new", pattern=r"^(new|\d+)$")
    prob: float = Field(1.0, ge=0.0, le=1.0)
    no_prop: bool = False


class LMoveConfig(BaseModel):
    enabled: bool = False
    sources: str = _layer_field()
    dest: str = Field("new", pattern=r"^(new|\d+)$")
    prob: float = Field(1.0, ge=0.0, le=1.0)
    no_prop: bool = False


class LSwapConfig(BaseModel):
    enabled: bool = False
    first: int = Field(1, ge=1, le=1000)
    second: int = Field(2, ge=1, le=1000)
    prob: float = Field(1.0, ge=0.0, le=1.0)
    no_prop: bool = False


class LReverseConfig(BaseModel):
    enabled: bool = False
    layers: str = _layer_field()


class LDeleteConfig(BaseModel):
    enabled: bool = False
    layers: str = _layer_field()
    keep: bool = False
    prob: float = Field(1.0, ge=0.0, le=1.0)


class ColorConfig(BaseModel):
    enabled: bool = False
    color: str = Field("black", pattern=r"^[A-Za-z0-9#]{1,32}$")
    layer: str = _layer_field()


class AlphaConfig(BaseModel):
    enabled: bool = False
    alpha: float = Field(1.0, ge=0.0, le=1.0)
    layer: str = _layer_field()


class PenWidthConfig(BaseModel):
    enabled: bool = False
    width_mm: float = Field(0.3, gt=0, le=20)
    layer: str = _layer_field()


class LayersConfig(BaseModel):
    lcopy: LCopyConfig = Field(default_factory=LCopyConfig)
    lmove: LMoveConfig = Field(default_factory=LMoveConfig)
    lswap: LSwapConfig = Field(default_factory=LSwapConfig)
    lreverse: LReverseConfig = Field(default_factory=LReverseConfig)
    ldelete: LDeleteConfig = Field(default_factory=LDeleteConfig)
    color: ColorConfig = Field(default_factory=ColorConfig)
    alpha: AlphaConfig = Field(default_factory=AlphaConfig)
    penwidth: PenWidthConfig = Field(default_factory=PenWidthConfig)


# ---------------------------------------------------------------------------
# Occult
# ---------------------------------------------------------------------------


class OccultConfig(BaseModel):
    enabled: bool = False
    tolerance_mm: float = Field(0.01, ge=0, le=10)
    keep_occulted: bool = False
    ignore_layers: bool = False
    across_layers: bool = False
    reverse: bool = False
    layer: str = _layer_field()


# ---------------------------------------------------------------------------
# Operations tab: general geometric/path operations.
# ---------------------------------------------------------------------------


class CircleCropConfig(BaseModel):
    enabled: bool = False
    x_mm: float = Field(0, ge=-5000, le=5000)
    y_mm: float = Field(0, ge=-5000, le=5000)
    r_mm: float = Field(50, gt=0, le=5000)
    quantization_mm: float = Field(0.1, gt=0, le=50)
    layer: str = _layer_field()


class LineShuffleConfig(BaseModel):
    enabled: bool = False
    layer: str = _layer_field()


class PageRotateConfig(BaseModel):
    enabled: bool = False
    clockwise: bool = False
    orientation: Literal["always", "portrait", "landscape"] = "always"


class ReverseConfig(BaseModel):
    enabled: bool = False
    flip: bool = False
    layer: str = _layer_field()


class SnapConfig(BaseModel):
    enabled: bool = False
    pitch_mm: float = Field(1.0, gt=0, le=100)
    layer: str = _layer_field()


class SplitAllConfig(BaseModel):
    enabled: bool = False
    layer: str = _layer_field()


class SplitDistConfig(BaseModel):
    enabled: bool = False
    distance_mm: float = Field(1000, gt=0, le=100000)
    layer: str = _layer_field()


class SquigglesConfig(BaseModel):
    enabled: bool = False
    amplitude_mm: float = Field(0.5, gt=0, le=50)
    period_mm: float = Field(3, gt=0, le=500)
    quantization_mm: float = Field(0.05, gt=0, le=50)
    layer: str = _layer_field()


class OperationsConfig(BaseModel):
    circlecrop: CircleCropConfig = Field(default_factory=CircleCropConfig)
    lineshuffle: LineShuffleConfig = Field(default_factory=LineShuffleConfig)
    pagerotate: PageRotateConfig = Field(default_factory=PageRotateConfig)
    reverse: ReverseConfig = Field(default_factory=ReverseConfig)
    snap: SnapConfig = Field(default_factory=SnapConfig)
    splitall: SplitAllConfig = Field(default_factory=SplitAllConfig)
    splitdist: SplitDistConfig = Field(default_factory=SplitDistConfig)
    squiggles: SquigglesConfig = Field(default_factory=SquigglesConfig)


# ---------------------------------------------------------------------------
# Line Optimisation tab
# ---------------------------------------------------------------------------


class FilterConfig(BaseModel):
    enabled: bool = False
    min_length_mm: Optional[float] = Field(None, ge=0, le=10000)
    max_length_mm: Optional[float] = Field(None, ge=0, le=10000)
    closed_mode: Literal["any", "closed_only", "open_only"] = "any"
    tolerance_mm: float = Field(0.05, ge=0, le=10)
    layer: str = _layer_field()


class LineMergeConfig(BaseModel):
    enabled: bool = False
    tolerance_mm: float = Field(0.05, ge=0, le=50)
    no_flip: bool = False
    layer: str = _layer_field()


class LineSimplifyConfig(BaseModel):
    enabled: bool = False
    tolerance_mm: float = Field(0.05, ge=0, le=50)
    layer: str = _layer_field()


class ReloopConfig(BaseModel):
    enabled: bool = False
    tolerance_mm: float = Field(0.05, ge=0, le=50)
    layer: str = _layer_field()


class LineSortConfig(BaseModel):
    enabled: bool = False
    no_flip: bool = False
    two_opt: bool = False
    passes: int = Field(250, ge=1, le=5000)
    layer: str = _layer_field()


class MultipassConfig(BaseModel):
    enabled: bool = False
    count: int = Field(2, ge=2, le=10)
    layer: str = _layer_field()


class LineOptConfig(BaseModel):
    filter: FilterConfig = Field(default_factory=FilterConfig)
    linemerge: LineMergeConfig = Field(default_factory=LineMergeConfig)
    linesimplify: LineSimplifyConfig = Field(default_factory=LineSimplifyConfig)
    reloop: ReloopConfig = Field(default_factory=ReloopConfig)
    linesort: LineSortConfig = Field(default_factory=LineSortConfig)
    multipass: MultipassConfig = Field(default_factory=MultipassConfig)


# ---------------------------------------------------------------------------
# Transform tab
# ---------------------------------------------------------------------------


class ScaleConfig(BaseModel):
    enabled: bool = False
    uniform: bool = True
    x: float = Field(1.0, gt=0, le=100)
    y: float = Field(1.0, gt=0, le=100)
    layer: str = _layer_field()


class ScaleToConfig(BaseModel):
    enabled: bool = False
    width_mm: float = Field(100, gt=0, le=5000)
    height_mm: float = Field(100, gt=0, le=5000)
    fit_dimensions: bool = False
    layer: str = _layer_field()


class RotateConfig(BaseModel):
    enabled: bool = False
    angle_deg: float = Field(0.0, ge=-360, le=360)
    layer: str = _layer_field()


class TranslateConfig(BaseModel):
    enabled: bool = False
    dx_mm: float = Field(0.0, ge=-2000, le=2000)
    dy_mm: float = Field(0.0, ge=-2000, le=2000)
    layer: str = _layer_field()


class SkewConfig(BaseModel):
    enabled: bool = False
    x_deg: float = Field(0.0, ge=-89, le=89)
    y_deg: float = Field(0.0, ge=-89, le=89)
    layer: str = _layer_field()


class CropConfig(BaseModel):
    enabled: bool = False
    x_mm: float = Field(0, ge=0, le=5000)
    y_mm: float = Field(0, ge=0, le=5000)
    w_mm: float = Field(100, gt=0, le=5000)
    h_mm: float = Field(100, gt=0, le=5000)
    layer: str = _layer_field()


class TrimConfig(BaseModel):
    enabled: bool = False
    mx_mm: float = Field(0, ge=0, le=1000)
    my_mm: float = Field(0, ge=0, le=1000)
    layer: str = _layer_field()


class TransformConfig(BaseModel):
    scale: ScaleConfig = Field(default_factory=ScaleConfig)
    scaleto: ScaleToConfig = Field(default_factory=ScaleToConfig)
    rotate: RotateConfig = Field(default_factory=RotateConfig)
    translate: TranslateConfig = Field(default_factory=TranslateConfig)
    skew: SkewConfig = Field(default_factory=SkewConfig)
    crop: CropConfig = Field(default_factory=CropConfig)
    trim: TrimConfig = Field(default_factory=TrimConfig)


# ---------------------------------------------------------------------------
# Layout tab (page-level; no per-layer targeting in vpype for these)
# ---------------------------------------------------------------------------


class LayoutConfig(BaseModel):
    enabled: bool = False
    page_size: PageSize = "a4"
    custom_w_mm: float = Field(210, gt=0, le=5000)
    custom_h_mm: float = Field(297, gt=0, le=5000)
    landscape: bool = False
    fit_to_margins_mm: Optional[float] = Field(None, ge=0, le=500)
    align: Literal["left", "center", "right"] = "center"
    valign: Literal["top", "center", "bottom"] = "center"


# ---------------------------------------------------------------------------
# Top level
# ---------------------------------------------------------------------------


class PipelineConfig(BaseModel):
    layers: LayersConfig = Field(default_factory=LayersConfig)
    occult: OccultConfig = Field(default_factory=OccultConfig)
    operations: OperationsConfig = Field(default_factory=OperationsConfig)
    line_opt: LineOptConfig = Field(default_factory=LineOptConfig)
    transform: TransformConfig = Field(default_factory=TransformConfig)
    layout: LayoutConfig = Field(default_factory=LayoutConfig)


class ProcessRequest(BaseModel):
    file_id: str
    config: PipelineConfig
    preview_mode: Literal["normal", "path_colors", "pen_up"] = "normal"
