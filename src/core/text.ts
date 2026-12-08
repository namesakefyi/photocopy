import { baseLayer, nextRevision, setMask, shiftInLayerSpace } from "./layers";
import { context2d, createCanvas } from "./render";
import {
  layoutText,
  normalizeRuns,
  PLAIN,
  plainText,
  type RunStyle,
  type TextLayout,
} from "./richText";
import type { Layer, Region, TextChanges, TextRun, TextStyle } from "./types";

export const TEXT_FONT = "Atkinson Hyperlegible Soft";
export const TEXT_LINE_HEIGHT = 1.2;
export const TEXT_COLOR = "#000";
export const HIGHLIGHT_TEXT_COLOR = "#fff";
export const HIGHLIGHT_COLOR = "#000";
export const MIN_FONT_SIZE = 4;
export const MAX_FONT_SIZE = 1000;
const DEFAULT_TEXT = "Text";

export const FONT_WEIGHTS = [
  { id: "400", name: "Regular" },
  { id: "500", name: "Medium" },
  { id: "600", name: "SemiBold" },
  { id: "700", name: "Bold" },
];

const FONT_FILES = import.meta.glob<string>("../assets/fonts/*.woff2", {
  eager: true,
  query: "?url",
  import: "default",
});

type FaceStyle = Pick<RunStyle, "fontWeight" | "italic">;

function fontUrl({ fontWeight, italic }: FaceStyle) {
  const weight =
    FONT_WEIGHTS.find((option) => option.id === String(fontWeight)) ??
    FONT_WEIGHTS[0];
  // The regular weight's italic is named "RegularItalic", unlike Bold's "BoldItalic".
  const file = `AtkinsonHyperlegibleSoft-${weight.name}${italic ? "Italic" : ""}`;
  return FONT_FILES[`../assets/fonts/${file}.woff2`];
}

const faceLoads = new Map<string, Promise<unknown>>();

/** Each face loads when first used. Text drawn before it arrives would measure and wrap with a fallback. */
function loadFace(style: FaceStyle) {
  const key = `${style.fontWeight}${style.italic ? "i" : ""}`;
  let load = faceLoads.get(key);
  if (!load) {
    load = new FontFace(TEXT_FONT, `url(${fontUrl(style)})`, {
      weight: String(style.fontWeight),
      style: style.italic ? "italic" : "normal",
    })
      .load()
      .then((face) => document.fonts.add(face))
      .catch((cause) => {
        faceLoads.delete(key);
        throw cause;
      });
    faceLoads.set(key, load);
  }
  return load;
}

/** Every face the runs use, so they measure and draw in the real font. */
export function loadTextFonts(runs: FaceStyle[]) {
  return Promise.all(runs.map(loadFace));
}

/** A canvas or CSS font for one run. */
export function cssFont(style: FaceStyle, fontSize: number) {
  return `${style.italic ? "italic " : ""}${style.fontWeight} ${fontSize}px "${TEXT_FONT}"`;
}

export function clampFontSize(size: number) {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

/** Room around the words, so italic and wide glyphs aren't cut off at the box's edge. */
export function textPadding(fontSize: number) {
  return Math.ceil(fontSize * 0.15);
}

let measurer: CanvasRenderingContext2D | null = null;

function measuringContext() {
  measurer ??= context2d(createCanvas({ width: 1, height: 1 }));
  return measurer;
}

/** The latest layout of each text, which every redraw at the same width reuses. */
const layouts = new WeakMap<TextStyle, TextLayout>();

export function textLayout(text: TextStyle, width: number): TextLayout {
  const cached = layouts.get(text);
  if (cached && (cached.width === width || !text.wrap)) return cached;
  const ctx = measuringContext();
  ctx.font = cssFont(PLAIN, 100);
  const metrics = ctx.measureText("M");
  const layout = layoutText(text.runs, {
    width,
    fontSize: text.fontSize,
    lineHeight: TEXT_LINE_HEIGHT,
    padding: textPadding(text.fontSize),
    align: text.align,
    wrap: text.wrap,
    ascent: metrics.fontBoundingBoxAscent / 100,
    descent: metrics.fontBoundingBoxDescent / 100,
    measure(words, style) {
      ctx.font = cssFont(style, text.fontSize);
      return ctx.measureText(words).width;
    },
  });
  layouts.set(text, layout);
  return layout;
}

const wrappingTexts = new WeakMap<TextStyle, TextStyle>();

/** The same text in a wrapping box, kept per text so its layouts stay cached. */
export function asWrapping(text: TextStyle): TextStyle {
  if (text.wrap) return text;
  let wrapping = wrappingTexts.get(text);
  if (!wrapping) {
    wrapping = { ...text, wrap: true };
    wrappingTexts.set(text, wrapping);
  }
  return wrapping;
}

/**
 * A strip behind each highlighted stretch of a line, ending where its words
 * do. Each reaches the padding around its line, so strips on neighboring
 * lines overlap into one stepped shape.
 */
function highlightStrips(layout: TextLayout): Region[] {
  const { padding, lineHeight } = layout;
  return layout.lines.flatMap((line, index) => {
    const strips: Region[] = [];
    let start: number | null = null;
    let end = 0;
    const close = () => {
      if (start === null) return;
      strips.push({
        x: Math.floor(start - padding),
        y: index * lineHeight,
        width: Math.ceil(end - start + padding * 2),
        height: lineHeight + padding * 2,
      });
      start = null;
    };
    for (const piece of line.pieces) {
      if (!piece.highlight) {
        close();
        continue;
      }
      start ??= piece.x;
      end = piece.x + piece.width;
    }
    close();
    return strips;
  });
}

type PathContext = Pick<
  CanvasRenderingContext2D,
  "moveTo" | "quadraticCurveTo" | "bezierCurveTo" | "closePath"
>;

/** The same numbers for the same seed, so a layer's marker keeps its shape. */
function seededRandom(seed: string) {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    state = Math.imul(state ^ seed.charCodeAt(index), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Each line's strip as if drawn with a marker: an even thickness that
 * drifts and tilts a little along its length, with slanted, softened ends.
 * Inset by its drift, so it never spills off the layer's pixels.
 */
function traceHighlights(ctx: PathContext, layout: TextLayout, seed: string) {
  const strips = highlightStrips(layout);
  strips.forEach((strip, index) => {
    const random = seededRandom(`${seed}:${index}`);
    const drift = strip.height * 0.06;
    const slant = layout.padding * 0.7;
    // One wave for both edges, so the stroke keeps its thickness.
    const wave = Array.from({ length: 4 }, () => (random() * 2 - 1) * drift);
    const left = strip.x;
    const right = strip.x + strip.width;
    const third = (right - left) / 3;
    const top = strip.y + drift;
    const bottom = strip.y + strip.height - drift;
    const ends = {
      topLeft: left + random() * slant,
      bottomLeft: left + random() * slant,
      topRight: right - random() * slant,
      bottomRight: right - random() * slant,
    };
    ctx.moveTo(ends.topLeft, top + wave[0]);
    ctx.bezierCurveTo(
      left + third,
      top + wave[1],
      right - third,
      top + wave[2],
      ends.topRight,
      top + wave[3],
    );
    // Rounded a little past the slant, like a marker's felt tip.
    ctx.quadraticCurveTo(
      Math.min(right, Math.max(ends.topRight, ends.bottomRight) + slant * 0.4),
      (top + bottom) / 2 + wave[3],
      ends.bottomRight,
      bottom + wave[3],
    );
    ctx.bezierCurveTo(
      right - third,
      bottom + wave[2],
      left + third,
      bottom + wave[1],
      ends.bottomLeft,
      bottom + wave[0],
    );
    ctx.quadraticCurveTo(
      Math.max(left, Math.min(ends.topLeft, ends.bottomLeft) - slant * 0.4),
      (top + bottom) / 2 + wave[0],
      ends.topLeft,
      top + wave[0],
    );
    ctx.closePath();
  });
}

/** Narrower than one letter, every letter would wrap onto its own line. */
export function minTextWidth(fontSize: number) {
  return Math.ceil(fontSize + textPadding(fontSize) * 2);
}

/** The marker, then the words, from the text box's top left. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  text: TextStyle,
  width: number,
  seed: string,
) {
  const layout = textLayout(text, width);
  ctx.save();
  ctx.fillStyle = HIGHLIGHT_COLOR;
  ctx.beginPath();
  traceHighlights(ctx, layout, seed);
  ctx.fill();
  ctx.textBaseline = "alphabetic";
  layout.lines.forEach((line, index) => {
    const y = layout.padding + index * layout.lineHeight + layout.baseline;
    for (const piece of line.pieces) {
      ctx.font = cssFont(piece, text.fontSize);
      ctx.fillStyle = piece.highlight ? HIGHLIGHT_TEXT_COLOR : TEXT_COLOR;
      ctx.fillText(piece.text, piece.x, y);
    }
  });
  ctx.restore();
}

/** The first line, as a layer name. */
function nameFor(runs: TextRun[]) {
  return plainText(runs).trim().split("\n")[0].slice(0, 40) || DEFAULT_TEXT;
}

/** Draws the text into fresh canvases, so undo steps keep the old ones. */
function rasterize(layer: Layer): Layer {
  if (!layer.text) return layer;
  const layout = textLayout(layer.text, layer.width);
  const width = Math.max(1, Math.ceil(layout.width));
  const height = Math.max(1, Math.ceil(layout.height));
  const source = createCanvas({ width, height });
  drawText(context2d(source), layer.text, layer.width, layer.id);
  const rendered: Layer = {
    ...layer,
    width,
    height,
    source,
    mask: createCanvas({ width, height }),
    composed: createCanvas({ width, height }),
    revision: nextRevision(),
  };
  setMask(rendered, null);
  return rendered;
}

export async function createTextLayer(
  artboard: { width: number; height: number },
  restored?: Partial<Layer>,
): Promise<Layer> {
  const text: TextStyle = restored?.text ?? {
    runs: [{ ...PLAIN, text: DEFAULT_TEXT }],
    fontSize: clampFontSize(Math.min(artboard.width, artboard.height) * 0.1),
    align: "left",
    wrap: false,
  };
  await loadTextFonts(text.runs).catch((cause) => {
    // A saved layer is kept, in a fallback font, rather than lost at the next save.
    if (!restored) throw cause;
    console.warn("Couldn’t load the text font", cause);
  });
  const blank = createCanvas({ width: 1, height: 1 });
  return rasterize({
    ...baseLayer({
      name: DEFAULT_TEXT,
      width: Math.round(artboard.width / 2),
      height: 1,
      source: blank,
      x: artboard.width / 2,
      y: artboard.height / 2,
      scale: 1,
    }),
    ...restored,
    text,
  });
}

/** The style a change leads to, so its fonts can load before drawing. */
export function changedTextStyle(
  text: TextStyle,
  changes: TextChanges,
): TextStyle {
  const { fontWeight, italic, highlight } = changes;
  const runs = (changes.runs ?? text.runs).map((run) => ({
    ...run,
    fontWeight: fontWeight ?? run.fontWeight,
    italic: italic ?? run.italic,
    highlight: highlight ?? run.highlight,
  }));
  return {
    runs: normalizeRuns(runs),
    fontSize: clampFontSize(changes.fontSize ?? text.fontSize),
    align: changes.align ?? text.align,
    wrap: changes.wrap ?? text.wrap,
  };
}

/** A text layer with its words, style or box width changed, drawn anew. Its fonts must be loaded. */
export function updateTextLayer(layer: Layer, changes: TextChanges): Layer {
  if (!layer.text) return layer;
  const {
    runs,
    fontSize,
    fontWeight,
    italic,
    highlight,
    align,
    wrap,
    width,
    ...placement
  } = changes;
  const text = changedTextStyle(layer.text, changes);
  const isAutoNamed = layer.name === nameFor(layer.text.runs);
  const rendered = rasterize({
    ...layer,
    ...placement,
    name: isAutoNamed ? nameFor(text.runs) : layer.name,
    width: Math.max(
      minTextWidth(text.fontSize),
      Math.round(width ?? layer.width),
    ),
    text,
  });
  return placement.x === undefined && !text.wrap
    ? keepAlignedEdge(layer, rendered)
    : rendered;
}

/**
 * A box that fits its text grows away from the side it's aligned to, as
 * typing would: rightward when left-aligned, both ways when centered.
 */
function keepAlignedEdge(before: Layer, after: Layer): Layer {
  const side = { left: 1, center: 0, right: -1 }[after.text?.align ?? "left"];
  const shift = ((after.width - before.width) / 2) * side;
  return { ...after, ...shiftInLayerSpace(after, shift, 0) };
}
