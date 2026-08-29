"use strict";

/* ---------------------------------------------------------------------- *
 * Pipeline schema (mirrors backend/schemas.py exactly). This declarative
 * definition drives both the sidebar UI and the JSON sent to /api/process.
 *
 * Tabs are listed in the order the pipeline actually executes:
 *   Layers -> Occult -> Operations -> Line Optimisation -> Transform -> Layout
 * Layer restructuring runs first because Occult (and everything after it)
 * depends on the final layer structure and draw order.
 * ---------------------------------------------------------------------- */

const LAYER_FIELD = { type: "layer_picker", label: "Target layer" };

const TAB_DEFS = [
  {
    key: "layers",
    label: "Layers",
    subtitle: "Restructure and style layers. Runs first - Occult and everything after it sees the result.",
    sections: [
      {
        path: "layers.lcopy",
        title: "Layer copy",
        desc: "Copy one or more layers' content into another (or a new) layer, without removing the source.",
        fields: [
          { key: "sources", label: "Source layer(s)", type: "layer_picker" },
          { key: "dest", label: "Destination", type: "dest_picker" },
          { key: "prob", label: "Copy probability", type: "number", step: 0.05, min: 0, max: 1 },
          { key: "no_prop", label: "Don't copy layer metadata", type: "bool" },
        ],
      },
      {
        path: "layers.lmove",
        title: "Layer move",
        desc: "Move one or more layers' content into another (or a new) layer. Emptied source layers are discarded.",
        fields: [
          { key: "sources", label: "Source layer(s)", type: "layer_picker" },
          { key: "dest", label: "Destination", type: "dest_picker" },
          { key: "prob", label: "Move probability", type: "number", step: 0.05, min: 0, max: 1 },
          { key: "no_prop", label: "Don't move layer metadata", type: "bool" },
        ],
      },
      {
        path: "layers.lswap",
        title: "Layer swap",
        desc: "Swap the content of two layers.",
        fields: [
          { key: "first", label: "Layer A", type: "existing_layer_single" },
          { key: "second", label: "Layer B", type: "existing_layer_single" },
          { key: "prob", label: "Swap probability", type: "number", step: 0.05, min: 0, max: 1 },
          { key: "no_prop", label: "Don't swap layer metadata", type: "bool" },
        ],
      },
      {
        path: "layers.lreverse",
        title: "Layer reverse",
        desc: "Reverse the path draw order within layer(s), without changing each path's own direction.",
        fields: [{ key: "layers", label: "Layer(s)", type: "layer_picker" }],
      },
      {
        path: "layers.ldelete",
        title: "Layer delete",
        desc: "Delete layer(s) entirely. \"Invert\" keeps the selected layer(s) and deletes every other one instead.",
        fields: [
          { key: "layers", label: "Layer(s) to delete", type: "layer_picker" },
          { key: "keep", label: "Invert (keep these, delete the rest)", type: "bool" },
          { key: "prob", label: "Deletion probability", type: "number", step: 0.05, min: 0, max: 1 },
        ],
      },
      {
        path: "layers.color",
        title: "Layer colour",
        desc: "Set the stroke colour for layer(s). Accepts a hex code (#ff0000) or an SVG colour name (red).",
        fields: [
          { key: "color", label: "Colour", type: "text", placeholder: "red or #ff0000" },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "layers.alpha",
        title: "Layer opacity",
        desc: "Set the opacity for layer(s), without changing their base colour.",
        fields: [
          { key: "alpha", label: "Opacity", type: "number", step: 0.05, min: 0, max: 1 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "layers.penwidth",
        title: "Pen width",
        desc: "Set the pen width for layer(s) (affects the exported stroke width, not the geometry).",
        fields: [
          { key: "width_mm", label: "Pen width", type: "number", unit: "mm", step: 0.05, min: 0.01 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
    ],
  },
  {
    key: "occult",
    label: "Occult",
    subtitle: "Hidden-line removal (the vpype-occult plugin). A closed shape hides any line drawn before it, in plot order.",
    sections: [
      {
        path: "occult",
        title: "Occult",
        desc: "Removes lines occulted by polygons drawn later. Occlusion runs layer by layer unless overridden below.",
        fields: [
          { key: "tolerance_mm", label: "Closed-path tolerance", type: "number", unit: "mm", step: 0.01, min: 0, max: 10 },
          { key: "keep_occulted", label: "Keep occulted lines (new layer)", type: "bool" },
          { key: "ignore_layers", label: "Ignore layers (occlude across all)", type: "bool" },
          { key: "across_layers", label: "Only occlude across layers", type: "bool" },
          { key: "reverse", label: "Reverse geometry order first", type: "bool" },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
    ],
  },
  {
    key: "operations",
    label: "Operations",
    subtitle: "General path/geometry operations that don't fit elsewhere.",
    sections: [
      {
        path: "operations.circlecrop",
        title: "Circle crop",
        desc: "Keep only geometry inside a circular area.",
        fields: [
          { key: "x_mm", label: "Centre X", type: "number", unit: "mm", step: 1 },
          { key: "y_mm", label: "Centre Y", type: "number", unit: "mm", step: 1 },
          { key: "r_mm", label: "Radius", type: "number", unit: "mm", step: 1, min: 0.1 },
          { key: "quantization_mm", label: "Quantisation", type: "number", unit: "mm", step: 0.01, min: 0.01 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "operations.lineshuffle",
        title: "Line shuffle",
        desc: "Randomises line draw order within layer(s). Usually increases plot time - mainly for effect or letting ink dry.",
        fields: [{ key: "layer", ...LAYER_FIELD }],
      },
      {
        path: "operations.pagerotate",
        title: "Page rotate",
        desc: "Rotate the page by 90°. Requires a page size to already be set (e.g. via Layout).",
        fields: [
          { key: "clockwise", label: "Clockwise (default: counter-clockwise)", type: "bool" },
          {
            key: "orientation", label: "Only rotate if final orientation is", type: "select",
            options: [["always", "Always rotate"], ["portrait", "Portrait"], ["landscape", "Landscape"]],
          },
        ],
      },
      {
        path: "operations.reverse",
        title: "Reverse line order",
        desc: "Reverses line draw order within layer(s). Optionally also flips each line's own direction.",
        fields: [
          { key: "flip", label: "Also flip path direction", type: "bool" },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "operations.snap",
        title: "Snap to grid",
        desc: "Snaps every point to the nearest grid point; degenerate paths are discarded.",
        fields: [
          { key: "pitch_mm", label: "Grid pitch", type: "number", unit: "mm", step: 0.1, min: 0.01 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "operations.splitall",
        title: "Split all segments",
        desc: "Splits every path into its individual segments. Pairs well with Line merge for densely-connected meshes.",
        fields: [{ key: "layer", ...LAYER_FIELD }],
      },
      {
        path: "operations.splitdist",
        title: "Split by distance",
        desc: "Keeps the first lines whose cumulated length is under the given distance; the rest spill into new layers.",
        fields: [
          { key: "distance_mm", label: "Distance per layer", type: "number", unit: "mm", step: 10, min: 0.1 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "operations.squiggles",
        title: "Squiggles filter",
        desc: "Resamples lines and applies Perlin-noise displacement - a \"shaky-hand\" or liquid-like effect.",
        fields: [
          { key: "amplitude_mm", label: "Amplitude", type: "number", unit: "mm", step: 0.1, min: 0.01 },
          { key: "period_mm", label: "Period", type: "number", unit: "mm", step: 0.5, min: 0.01 },
          { key: "quantization_mm", label: "Resample quantisation", type: "number", unit: "mm", step: 0.01, min: 0.01 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
    ],
  },
  {
    key: "line_opt",
    label: "Line Optimisation",
    subtitle: "Reduce plot time: fewer pen lifts, shorter travel moves, cleaner paths.",
    sections: [
      {
        path: "line_opt.filter",
        title: "Filter paths",
        desc: "Drop paths that don't meet a length or open/closed criterion.",
        fields: [
          { key: "min_length_mm", label: "Minimum length", type: "number", unit: "mm", step: 0.1, min: 0, nullable: true },
          { key: "max_length_mm", label: "Maximum length", type: "number", unit: "mm", step: 0.1, min: 0, nullable: true },
          { key: "closed_mode", label: "Keep", type: "select", options: [["any", "Any path"], ["closed_only", "Closed only"], ["open_only", "Open only"]] },
          { key: "tolerance_mm", label: "Closed-path tolerance", type: "number", unit: "mm", step: 0.01, min: 0 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "line_opt.linemerge",
        title: "Line merge",
        desc: "Joins lines whose endpoints are within tolerance, removing needless pen lifts.",
        fields: [
          { key: "tolerance_mm", label: "Tolerance", type: "number", unit: "mm", step: 0.01, min: 0 },
          { key: "no_flip", label: "Don't reverse direction to merge", type: "bool" },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "line_opt.linesimplify",
        title: "Line simplify",
        desc: "Reduces the number of segments per line within a distance tolerance.",
        fields: [
          { key: "tolerance_mm", label: "Tolerance", type: "number", unit: "mm", step: 0.01, min: 0 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "line_opt.reloop",
        title: "Reloop",
        desc: "Randomises the seam location of closed paths, so a repeating start/stop mark doesn't line up.",
        fields: [
          { key: "tolerance_mm", label: "Closed-path tolerance", type: "number", unit: "mm", step: 0.01, min: 0 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "line_opt.linesort",
        title: "Line sort",
        desc: "Reorders paths to minimise total pen-up travel distance. Run after Line merge for best results.",
        fields: [
          { key: "no_flip", label: "Don't reverse direction to optimise", type: "bool" },
          { key: "two_opt", label: "Use two-opt (slower, more optimal)", type: "bool" },
          { key: "passes", label: "Two-opt passes", type: "number", step: 1, min: 1, max: 5000, showWhen: (v) => v.two_opt },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "line_opt.multipass",
        title: "Multipass",
        desc: "Retraces every line multiple times - useful for pens/media that need several passes.",
        fields: [
          { key: "count", label: "Passes per line", type: "number", step: 1, min: 2, max: 10 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
    ],
  },
  {
    key: "transform",
    label: "Transform",
    subtitle: "Geometric transforms, applied after line optimisation.",
    sections: [
      {
        path: "transform.scale",
        title: "Scale",
        desc: "Scale by a factor, around the bounding-box centre.",
        fields: [
          { key: "uniform", label: "Uniform (lock X/Y)", type: "bool", affectsVisibility: true },
          { key: "x", label: "Scale X", type: "number", step: 0.05, min: 0.01, max: 100 },
          { key: "y", label: "Scale Y", type: "number", step: 0.05, min: 0.01, max: 100, showWhen: (v) => !v.uniform },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.scaleto",
        title: "Scale to size",
        desc: "Scale to fit specific target dimensions, around the bounding-box centre.",
        fields: [
          { key: "width_mm", label: "Target width", type: "number", unit: "mm", step: 1, min: 0.1 },
          { key: "height_mm", label: "Target height", type: "number", unit: "mm", step: 1, min: 0.1 },
          { key: "fit_dimensions", label: "Distort to fit exactly (ignore aspect ratio)", type: "bool" },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.rotate",
        title: "Rotate",
        desc: "Clockwise-positive rotation around the bounding-box centre.",
        fields: [
          { key: "angle_deg", label: "Angle", type: "number", unit: "°", step: 1, min: -360, max: 360 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.translate",
        title: "Translate",
        desc: "Shift the geometry.",
        fields: [
          { key: "dx_mm", label: "Offset X", type: "number", unit: "mm", step: 1 },
          { key: "dy_mm", label: "Offset Y", type: "number", unit: "mm", step: 1 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.skew",
        title: "Skew",
        desc: "Shear the geometry along X/Y.",
        fields: [
          { key: "x_deg", label: "Skew X", type: "number", unit: "°", step: 1, min: -89, max: 89 },
          { key: "y_deg", label: "Skew Y", type: "number", unit: "°", step: 1, min: -89, max: 89 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.crop",
        title: "Crop",
        desc: "Keep only geometry inside a rectangle.",
        fields: [
          { key: "x_mm", label: "X", type: "number", unit: "mm", step: 1, min: 0 },
          { key: "y_mm", label: "Y", type: "number", unit: "mm", step: 1, min: 0 },
          { key: "w_mm", label: "Width", type: "number", unit: "mm", step: 1, min: 0.1 },
          { key: "h_mm", label: "Height", type: "number", unit: "mm", step: 1, min: 0.1 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
      {
        path: "transform.trim",
        title: "Trim margins",
        desc: "Trim by a margin relative to the current bounding box.",
        fields: [
          { key: "mx_mm", label: "Margin X", type: "number", unit: "mm", step: 0.5, min: 0 },
          { key: "my_mm", label: "Margin Y", type: "number", unit: "mm", step: 0.5, min: 0 },
          { key: "layer", ...LAYER_FIELD },
        ],
      },
    ],
  },
  {
    key: "layout",
    label: "Layout",
    subtitle: "Position the drawing on a page and set the export page size. Runs last; vpype has no per-layer targeting here.",
    sections: [
      {
        path: "layout",
        title: "Layout / page size",
        desc: "Centres (or aligns) the geometry on a page.",
        fields: [
          {
            key: "page_size", label: "Page size", type: "select", affectsVisibility: true,
            options: [["tight", "Tight (fit to art)"], ["a6", "A6"], ["a5", "A5"], ["a4", "A4"], ["a3", "A3"], ["a2", "A2"], ["a1", "A1"], ["a0", "A0"], ["letter", "Letter"], ["legal", "Legal"], ["executive", "Executive"], ["tabloid", "Tabloid"], ["custom", "Custom…"]],
          },
          { key: "custom_w_mm", label: "Custom width", type: "number", unit: "mm", step: 1, min: 1, showWhen: (v) => v.page_size === "custom" },
          { key: "custom_h_mm", label: "Custom height", type: "number", unit: "mm", step: 1, min: 1, showWhen: (v) => v.page_size === "custom" },
          { key: "landscape", label: "Landscape", type: "bool" },
          { key: "fit_to_margins_mm", label: "Fit to margin", type: "number", unit: "mm", step: 1, min: 0, nullable: true },
          { key: "align", label: "Horizontal align", type: "select", options: [["left", "Left"], ["center", "Center"], ["right", "Right"]] },
          { key: "valign", label: "Vertical align", type: "select", options: [["top", "Top"], ["center", "Center"], ["bottom", "Bottom"]] },
        ],
      },
    ],
  },
];

const DEFAULT_STATE = {
  layers: {
    lcopy: { enabled: false, sources: "all", dest: "new", prob: 1.0, no_prop: false },
    lmove: { enabled: false, sources: "all", dest: "new", prob: 1.0, no_prop: false },
    lswap: { enabled: false, first: 1, second: 2, prob: 1.0, no_prop: false },
    lreverse: { enabled: false, layers: "all" },
    ldelete: { enabled: false, layers: "all", keep: false, prob: 1.0 },
    color: { enabled: false, color: "black", layer: "all" },
    alpha: { enabled: false, alpha: 1.0, layer: "all" },
    penwidth: { enabled: false, width_mm: 0.3, layer: "all" },
  },
  occult: { enabled: false, tolerance_mm: 0.01, keep_occulted: false, ignore_layers: false, across_layers: false, reverse: false, layer: "all" },
  operations: {
    circlecrop: { enabled: false, x_mm: 0, y_mm: 0, r_mm: 50, quantization_mm: 0.1, layer: "all" },
    lineshuffle: { enabled: false, layer: "all" },
    pagerotate: { enabled: false, clockwise: false, orientation: "always" },
    reverse: { enabled: false, flip: false, layer: "all" },
    snap: { enabled: false, pitch_mm: 1.0, layer: "all" },
    splitall: { enabled: false, layer: "all" },
    splitdist: { enabled: false, distance_mm: 1000, layer: "all" },
    squiggles: { enabled: false, amplitude_mm: 0.5, period_mm: 3, quantization_mm: 0.05, layer: "all" },
  },
  line_opt: {
    filter: { enabled: false, min_length_mm: null, max_length_mm: null, closed_mode: "any", tolerance_mm: 0.05, layer: "all" },
    linemerge: { enabled: false, tolerance_mm: 0.05, no_flip: false, layer: "all" },
    linesimplify: { enabled: false, tolerance_mm: 0.05, layer: "all" },
    reloop: { enabled: false, tolerance_mm: 0.05, layer: "all" },
    linesort: { enabled: false, no_flip: false, two_opt: false, passes: 250, layer: "all" },
    multipass: { enabled: false, count: 2, layer: "all" },
  },
  transform: {
    scale: { enabled: false, uniform: true, x: 1, y: 1, layer: "all" },
    scaleto: { enabled: false, width_mm: 100, height_mm: 100, fit_dimensions: false, layer: "all" },
    rotate: { enabled: false, angle_deg: 0, layer: "all" },
    translate: { enabled: false, dx_mm: 0, dy_mm: 0, layer: "all" },
    skew: { enabled: false, x_deg: 0, y_deg: 0, layer: "all" },
    crop: { enabled: false, x_mm: 0, y_mm: 0, w_mm: 100, h_mm: 100, layer: "all" },
    trim: { enabled: false, mx_mm: 0, my_mm: 0, layer: "all" },
  },
  layout: { enabled: false, page_size: "a4", custom_w_mm: 210, custom_h_mm: 297, landscape: false, fit_to_margins_mm: null, align: "center", valign: "center" },
};

const OVERLAY_ORIGINAL_COLOR = "#9aa0b4";
const OVERLAY_PROCESSED_COLOR = "#e0483e";

let state = deepClone(DEFAULT_STATE);
let currentFileId = null;
let currentPreviewStyle = "normal";
let currentViewMode = "side";
let lastResult = null;
let debounceTimer = null;
let uploadedLayers = []; // [{id, name, color, path_count}, ...] from the most recent upload
let activeTabIndex = 0;

/* ---------------------------------------------------------------------- *
 * Small utilities
 * ---------------------------------------------------------------------- */

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getPath(obj, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), obj);
}

function setPath(obj, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
}

function fmt(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function fmtDelta(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return "–";
  const sign = n > 0 ? "+" : "";
  return sign + fmt(n, digits);
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 4500);
}

function layerLabel(id) {
  const l = uploadedLayers.find((l) => l.id === id);
  return l ? l.name : `Layer ${id}`;
}

/* ---------------------------------------------------------------------- *
 * Sidebar rendering
 * ---------------------------------------------------------------------- */

function renderTabs() {
  const nav = document.getElementById("tabs");
  const panels = document.getElementById("tab-panels");
  nav.innerHTML = "";
  panels.innerHTML = "";

  TAB_DEFS.forEach((tab, i) => {
    const btn = document.createElement("button");
    btn.textContent = tab.label;
    btn.className = i === activeTabIndex ? "active" : "";
    btn.addEventListener("click", () => {
      activeTabIndex = i;
      nav.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      panels.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(`panel-${tab.key}`).classList.add("active");
    });
    nav.appendChild(btn);

    const panel = document.createElement("div");
    panel.className = "tab-panel" + (i === activeTabIndex ? " active" : "");
    panel.id = `panel-${tab.key}`;

    const subtitle = document.createElement("p");
    subtitle.className = "muted small tab-panel-subtitle";
    subtitle.textContent = tab.subtitle;
    panel.appendChild(subtitle);

    tab.sections.forEach((section) => panel.appendChild(renderSection(section)));
    panels.appendChild(panel);
  });
}

function renderSection(section) {
  const enabledNow = !!getPath(state, `${section.path}.enabled`);

  const el = document.createElement("div");
  el.className = "section" + (enabledNow ? " enabled" : "");
  el.dataset.path = section.path;

  const head = document.createElement("div");
  head.className = "section-head";

  const switchLabel = document.createElement("label");
  switchLabel.className = "switch";
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.checked = enabledNow;
  checkbox.addEventListener("change", () => {
    setPath(state, `${section.path}.enabled`, checkbox.checked);
    el.classList.toggle("enabled", checkbox.checked);
    scheduleProcess(0);
  });
  const track = document.createElement("span");
  track.className = "switch-track";
  switchLabel.append(checkbox, track);

  const title = document.createElement("span");
  title.className = "section-title";
  title.textContent = section.title;
  title.style.cursor = "pointer";
  title.addEventListener("click", () => checkbox.click());

  head.append(switchLabel, title);
  el.appendChild(head);

  const desc = document.createElement("p");
  desc.className = "muted small section-desc";
  desc.textContent = section.desc;
  el.appendChild(desc);

  const body = document.createElement("div");
  body.className = "section-body";
  el.appendChild(body);

  renderSectionBody(body, section);

  return el;
}

function renderSectionBody(body, section) {
  body.innerHTML = "";
  const subState = getPath(state, section.path);

  section.fields.forEach((field) => {
    const visible = field.showWhen ? field.showWhen(subState) : field.hideWhen ? !field.hideWhen(subState) : true;
    const row = document.createElement("div");
    row.className = "field";
    row.style.display = visible ? "flex" : "none";
    if (field.type === "layer_picker") row.classList.add("field-wide");

    const label = document.createElement("label");
    label.textContent = field.label;
    row.appendChild(label);

    const fullPath = `${section.path}.${field.key}`;

    if (field.type === "layer_picker") {
      row.appendChild(renderLayerPicker(subState[field.key], (value) => {
        setPath(state, fullPath, value);
        renderSectionBody(body, section);
        scheduleProcess(0);
      }, { multi: true }));
      body.appendChild(row);
      return;
    }

    if (field.type === "dest_picker") {
      const select = document.createElement("select");
      const newOpt = document.createElement("option");
      newOpt.value = "new";
      newOpt.textContent = "New layer";
      select.appendChild(newOpt);
      uploadedLayers.forEach((l) => {
        const opt = document.createElement("option");
        opt.value = String(l.id);
        opt.textContent = l.name;
        select.appendChild(opt);
      });
      select.value = subState[field.key];
      select.addEventListener("change", () => {
        setPath(state, fullPath, select.value);
        scheduleProcess(0);
      });
      row.appendChild(select);
      body.appendChild(row);
      return;
    }

    if (field.type === "existing_layer_single") {
      const select = document.createElement("select");
      const layers = uploadedLayers.length ? uploadedLayers : [{ id: subState[field.key], name: `Layer ${subState[field.key]}` }];
      layers.forEach((l) => {
        const opt = document.createElement("option");
        opt.value = String(l.id);
        opt.textContent = l.name;
        select.appendChild(opt);
      });
      select.value = String(subState[field.key]);
      select.addEventListener("change", () => {
        setPath(state, fullPath, parseInt(select.value, 10));
        scheduleProcess(0);
      });
      row.appendChild(select);
      body.appendChild(row);
      return;
    }

    let input;

    if (field.type === "bool") {
      input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!subState[field.key];
      input.addEventListener("change", () => {
        setPath(state, fullPath, input.checked);
        if (field.affectsVisibility) renderSectionBody(body, section);
        scheduleProcess(0);
      });
    } else if (field.type === "select") {
      input = document.createElement("select");
      field.options.forEach(([value, text]) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = text;
        if (subState[field.key] === value) opt.selected = true;
        input.appendChild(opt);
      });
      input.addEventListener("change", () => {
        setPath(state, fullPath, input.value);
        if (field.affectsVisibility) renderSectionBody(body, section);
        scheduleProcess(0);
      });
    } else if (field.type === "text") {
      input = document.createElement("input");
      input.type = "text";
      input.maxLength = 32;
      if (field.placeholder) input.placeholder = field.placeholder;
      input.value = subState[field.key] ?? "";
      input.addEventListener("input", () => {
        setPath(state, fullPath, input.value);
        scheduleProcess();
      });
    } else {
      input = document.createElement("input");
      input.type = "number";
      if (field.step !== undefined) input.step = field.step;
      if (field.min !== undefined) input.min = field.min;
      if (field.max !== undefined) input.max = field.max;
      const v = subState[field.key];
      input.value = v === null || v === undefined ? "" : v;
      if (field.nullable) input.placeholder = "off";
      input.addEventListener("input", () => {
        let value;
        if (input.value === "" && field.nullable) {
          value = null;
        } else {
          value = parseFloat(input.value);
          if (Number.isNaN(value)) return;
        }
        setPath(state, fullPath, value);
        scheduleProcess();
      });
    }

    row.appendChild(input);
    if (field.unit) {
      const unit = document.createElement("span");
      unit.className = "field-unit";
      unit.textContent = field.unit;
      row.appendChild(unit);
    }
    body.appendChild(row);
  });
}

// A row of pill buttons: "All layers" plus one per detected layer. Clicking
// "All" selects only "all"; clicking a specific layer toggles it into a
// comma-separated set (deselecting "all"); emptying that set falls back to
// "all" automatically. This mirrors vpype's own -l syntax: 'all', a single
// id, or a comma-separated (no whitespace) list of ids.
function renderLayerPicker(currentValue, onChange, { multi = true } = {}) {
  const wrap = document.createElement("div");
  wrap.className = "layer-pills";

  const selected = currentValue === "all" ? new Set() : new Set(currentValue.split(",").map((s) => s.trim()));
  const isAll = currentValue === "all";

  function makePill(value, text, active) {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "layer-pill" + (active ? " active" : "");
    pill.textContent = text;
    pill.addEventListener("click", () => {
      if (value === "all") {
        onChange("all");
        return;
      }
      const next = new Set(isAll ? [] : selected);
      if (next.has(value)) next.delete(value);
      else {
        if (!multi) next.clear();
        next.add(value);
      }
      if (next.size === 0) onChange("all");
      else onChange(Array.from(next).sort((a, b) => Number(a) - Number(b)).join(","));
    });
    return pill;
  }

  wrap.appendChild(makePill("all", "All layers", isAll));
  const layers = uploadedLayers.length ? uploadedLayers : [];
  layers.forEach((l) => {
    wrap.appendChild(makePill(String(l.id), l.name, !isAll && selected.has(String(l.id))));
  });
  if (!layers.length) {
    const hint = document.createElement("span");
    hint.className = "muted small";
    hint.textContent = "(upload a file to pick specific layers)";
    wrap.appendChild(hint);
  }
  return wrap;
}

/* ---------------------------------------------------------------------- *
 * Upload
 * ---------------------------------------------------------------------- */

async function uploadFile(file) {
  if (!file.name.toLowerCase().endsWith(".svg")) {
    showToast("Please choose a .svg file.");
    return;
  }
  const form = new FormData();
  form.append("file", file);
  try {
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Upload failed");
    }
    const data = await res.json();
    currentFileId = data.file_id;
    uploadedLayers = data.layers || [];
    // Fresh file, fresh config: per-file layer targets (e.g. "layer 2") would
    // otherwise silently dangle if the new file has a different layer count.
    state = deepClone(DEFAULT_STATE);
    renderTabs();

    document.getElementById("dropzone").classList.add("hidden");
    document.getElementById("workspace").classList.remove("hidden");
    document.getElementById("download-btn").disabled = false;
    renderSvgInto(document.getElementById("frame-original"), data.original_preview_svg);
    renderSvgInto(document.getElementById("frame-overlay-original"), data.original_preview_svg, {
      transparent: true,
      strokeColor: OVERLAY_ORIGINAL_COLOR,
    });
    lastResult = { original_stats: data.original_stats, final_stats: data.original_stats, overall_delta: zeroDelta(), stage_log: [], preview_svg: data.original_preview_svg };
    renderResult(lastResult);
    runProcess();
  } catch (e) {
    showToast(e.message);
  }
}

function zeroDelta() {
  return { path_count: 0, segment_count: 0, length_mm: 0, pen_up_mm: 0, total_mm: 0 };
}

/* ---------------------------------------------------------------------- *
 * Processing
 * ---------------------------------------------------------------------- */

function scheduleProcess(delay = 300) {
  if (!currentFileId) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(runProcess, delay);
}

async function runProcess() {
  if (!currentFileId) return;
  const indicator = document.getElementById("processing-indicator");
  indicator.classList.remove("hidden");
  try {
    const res = await fetch("/api/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file_id: currentFileId, config: state, preview_mode: currentPreviewStyle }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || "Processing failed");
    }
    const data = await res.json();
    lastResult = data;
    renderResult(data);
  } catch (e) {
    showToast(e.message);
  } finally {
    indicator.classList.add("hidden");
  }
}

/* ---------------------------------------------------------------------- *
 * Rendering results: preview panes, stats table, stage log
 * ---------------------------------------------------------------------- */

function renderSvgInto(container, svgText, { transparent = false, strokeColor = null } = {}) {
  // Always mint a fresh iframe rather than reusing one: reassigning `srcdoc`
  // to a byte-identical value is a no-op in some browsers and can leave a
  // previous in-flight navigation stuck blank, which happens often here
  // since re-processing frequently yields the same output SVG.
  container.querySelectorAll("iframe").forEach((f) => f.remove());
  const iframe = document.createElement("iframe");
  iframe.setAttribute("sandbox", "");
  const strokeRule = strokeColor ? `svg * { stroke: ${strokeColor} !important; fill: none !important; }` : "";
  const wrapped = `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;height:100%;display:flex;align-items:center;justify-content:center;background:${transparent ? "transparent" : "#fff"};}
    svg{max-width:100%;max-height:100%;width:auto;height:auto;}
    ${strokeRule}
  </style></head><body>${svgText}</body></html>`;
  iframe.srcdoc = wrapped;
  container.appendChild(iframe);
}

const STAT_ROWS = [
  { key: "path_count", label: "Path count", digits: 0 },
  { key: "segment_count", label: "Segment count", digits: 0 },
  { key: "length_mm", label: "Pen-down length (mm)", digits: 1 },
  { key: "pen_up_mm", label: "Pen-up travel (mm)", digits: 1, highlight: true },
  { key: "total_mm", label: "Total distance (mm)", digits: 1, highlight: true },
  { key: "layer_count", label: "Layer count", digits: 0 },
];

function renderResult(data) {
  renderSvgInto(document.getElementById("frame-processed"), data.preview_svg);
  renderSvgInto(document.getElementById("frame-overlay-processed"), data.preview_svg, {
    transparent: true,
    strokeColor: OVERLAY_PROCESSED_COLOR,
  });
  renderStatsTable(data.original_stats, data.final_stats, data.overall_delta);
  renderStageLog(data.stage_log || []);
}

function renderStatsTable(before, after, delta) {
  const table = document.getElementById("stats-table");
  table.innerHTML = "";
  const head = document.createElement("tr");
  ["Metric", "Before", "After", "Δ"].forEach((h) => {
    const th = document.createElement("th");
    th.textContent = h;
    head.appendChild(th);
  });
  table.appendChild(head);

  STAT_ROWS.forEach((row) => {
    const tr = document.createElement("tr");
    const tdLabel = document.createElement("td");
    tdLabel.textContent = row.label;
    const tdBefore = document.createElement("td");
    tdBefore.textContent = fmt(before[row.key], row.digits);
    const tdAfter = document.createElement("td");
    tdAfter.textContent = fmt(after[row.key], row.digits);
    const tdDelta = document.createElement("td");
    tdDelta.textContent = fmtDelta(delta[row.key], row.digits);
    if (row.highlight && delta[row.key] < -0.0001) tdDelta.classList.add("delta-neg");
    if (row.highlight && delta[row.key] > 0.0001) tdDelta.classList.add("delta-pos");
    tr.append(tdLabel, tdBefore, tdAfter, tdDelta);
    table.appendChild(tr);
  });
}

function renderStageLog(log) {
  const container = document.getElementById("stage-log");
  const countEl = document.getElementById("log-count");
  container.innerHTML = "";

  if (!log.length) {
    countEl.textContent = "";
    const p = document.createElement("p");
    p.className = "muted small";
    p.textContent = "Enable an optimisation on the left to see its effect here, step by step.";
    container.appendChild(p);
    return;
  }
  countEl.textContent = `(${log.length} step${log.length > 1 ? "s" : ""})`;

  log.forEach((stage, i) => {
    const item = document.createElement("div");
    item.className = "log-item";

    const head = document.createElement("div");
    head.className = "log-item-head";
    const name = document.createElement("span");
    name.textContent = `${i + 1}. ${stage.label}`;
    const cmd = document.createElement("span");
    cmd.className = "muted";
    cmd.textContent = stage.command;
    head.append(name, cmd);

    const metrics = document.createElement("div");
    metrics.className = "log-item-metrics";
    metrics.innerHTML = `
      <span>Paths: <b>${fmt(stage.before.path_count, 0)} → ${fmt(stage.after.path_count, 0)}</b> (${fmtDelta(stage.delta.path_count, 0)})</span>
      <span>Pen-up: <b>${fmt(stage.before.pen_up_mm, 1)} → ${fmt(stage.after.pen_up_mm, 1)}mm</b> (${fmtDelta(stage.delta.pen_up_mm, 1)}mm)</span>
      <span>Total: <b>${fmt(stage.before.total_mm, 1)} → ${fmt(stage.after.total_mm, 1)}mm</b> (${fmtDelta(stage.delta.total_mm, 1)}mm)</span>
    `;

    item.append(head, metrics);
    container.appendChild(item);
  });
}

/* ---------------------------------------------------------------------- *
 * Toolbar: view mode / preview style / download / reset
 * ---------------------------------------------------------------------- */

function setupToolbar() {
  document.querySelectorAll("#view-mode button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#view-mode button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentViewMode = btn.dataset.value;
      document.getElementById("viewer-side").classList.toggle("hidden", currentViewMode !== "side");
      document.getElementById("viewer-overlay").classList.toggle("hidden", currentViewMode !== "overlay");
    });
  });

  document.querySelectorAll("#preview-style button").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#preview-style button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentPreviewStyle = btn.dataset.value;
      runProcess();
    });
  });

  document.getElementById("download-btn").addEventListener("click", () => {
    if (!lastResult) return;
    const blob = new Blob([lastResult.download_svg || lastResult.preview_svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "optimised.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  document.getElementById("reset-btn").addEventListener("click", () => {
    state = deepClone(DEFAULT_STATE);
    renderTabs();
    scheduleProcess(0);
  });
}

/* ---------------------------------------------------------------------- *
 * Upload wiring (input + drag & drop)
 * ---------------------------------------------------------------------- */

function setupUpload() {
  const fileInput = document.getElementById("file-input");
  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) uploadFile(fileInput.files[0]);
    fileInput.value = "";
  });

  const dropzone = document.getElementById("dropzone");
  ["dragenter", "dragover"].forEach((evt) =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add("drag-over");
    })
  );
  ["dragleave", "drop"].forEach((evt) =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove("drag-over");
    })
  );
  dropzone.addEventListener("drop", (e) => {
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  });

  // Allow dropping a replacement file anywhere on the page once a workspace is open.
  ["dragenter", "dragover"].forEach((evt) => document.body.addEventListener(evt, (e) => e.preventDefault()));
  document.body.addEventListener("drop", (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) uploadFile(file);
  });
}

/* ---------------------------------------------------------------------- *
 * Boot
 * ---------------------------------------------------------------------- */

async function checkHealth() {
  const line = document.getElementById("health-line");
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    line.textContent = `vpype ${data.vpype_version} · Occult plugin loaded`;
  } catch {
    line.textContent = "backend unreachable — is the server running?";
    line.style.color = "var(--danger)";
  }
}

renderTabs();
setupToolbar();
setupUpload();
checkHealth();
