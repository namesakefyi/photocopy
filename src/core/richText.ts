import type { TextAlign, TextRun } from "./types";

export type RunStyle = Omit<TextRun, "text">;

export const PLAIN: RunStyle = {
  fontWeight: 400,
  italic: false,
  highlight: false,
};

export const sameStyle = (a: RunStyle, b: RunStyle) =>
  a.fontWeight === b.fontWeight &&
  a.italic === b.italic &&
  a.highlight === b.highlight;

export function plainText(runs: TextRun[]) {
  return runs.map((run) => run.text).join("");
}

/** Joins neighbors of the same style and drops empty runs, keeping one to type into. */
export function normalizeRuns(runs: TextRun[]): TextRun[] {
  const merged: TextRun[] = [];
  for (const run of runs) {
    if (run.text === "") continue;
    const last = merged.at(-1);
    if (last && sameStyle(last, run)) {
      merged[merged.length - 1] = { ...last, text: last.text + run.text };
    } else {
      merged.push(run);
    }
  }
  return merged.length > 0 ? merged : [{ ...PLAIN, ...runs[0], text: "" }];
}

/** Restyles the characters from `start` to `end`, leaving the rest as they were. */
export function styleRange(
  runs: TextRun[],
  start: number,
  end: number,
  changes: Partial<RunStyle>,
): TextRun[] {
  const styled: TextRun[] = [];
  let position = 0;
  for (const run of runs) {
    const runEnd = position + run.text.length;
    const from = Math.max(start, position) - position;
    const to = Math.min(end, runEnd) - position;
    if (from >= to) {
      styled.push(run);
    } else {
      styled.push({ ...run, text: run.text.slice(0, from) });
      styled.push({ ...run, ...changes, text: run.text.slice(from, to) });
      styled.push({ ...run, text: run.text.slice(to) });
    }
    position = runEnd;
  }
  return normalizeRuns(styled);
}

/** The style shown for a range: its first character's weight, and italic or highlighted only if all of it is. */
export function rangeStyle(
  runs: TextRun[],
  start: number,
  end: number,
): RunStyle {
  const covered: TextRun[] = [];
  let position = 0;
  for (const run of runs) {
    const runEnd = position + run.text.length;
    if (runEnd > start && position < end) covered.push(run);
    position = runEnd;
  }
  const [first = runs[0]] = covered;
  const all = (key: "italic" | "highlight") =>
    covered.length > 0 && covered.every((run) => run[key]);
  return {
    fontWeight: first?.fontWeight ?? PLAIN.fontWeight,
    italic: all("italic"),
    highlight: all("highlight"),
  };
}

export interface LayoutPiece extends RunStyle {
  text: string;
  x: number;
  width: number;
}

export interface LayoutLine {
  pieces: LayoutPiece[];
  /** Where its first letter starts, after alignment. */
  x: number;
  /** Up to its last letter, without trailing spaces. */
  width: number;
}

export interface TextLayout {
  lines: LayoutLine[];
  width: number;
  height: number;
  lineHeight: number;
  padding: number;
  /** From a line's top to its letters' baseline. */
  baseline: number;
}

export interface LayoutOptions {
  /** The box's width when wrapping; a box that fits its text ignores it. */
  width: number;
  wrap: boolean;
  fontSize: number;
  lineHeight: number;
  padding: number;
  align: TextAlign;
  measure: (text: string, style: RunStyle) => number;
  /** The font's ascent and descent, as fractions of its size. */
  ascent: number;
  descent: number;
}

interface Token extends RunStyle {
  text: string;
  width: number;
  isSpace: boolean;
}

/** Splits a paragraph into words and spaces, a word keeping each style it spans. */
function tokenize(runs: TextRun[], options: LayoutOptions): Token[][] {
  const words: Token[][] = [];
  for (const run of runs) {
    for (const text of run.text.match(/\s+|\S+/g) ?? []) {
      const isSpace = /^\s/.test(text);
      const token = {
        text,
        fontWeight: run.fontWeight,
        italic: run.italic,
        highlight: run.highlight,
        width: options.measure(text, run),
        isSpace,
      };
      const last = words.at(-1);
      if (!isSpace && last && !last[0].isSpace) last.push(token);
      else words.push([token]);
    }
  }
  return words;
}

/** A word wider than the box breaks between letters, as the editor does. */
function splitWord(word: Token[], room: number, options: LayoutOptions) {
  const parts: Token[][] = [[]];
  let used = 0;
  for (const token of word) {
    for (const char of token.text) {
      const width = options.measure(char, token);
      if (used + width > room && parts.at(-1)?.length) {
        parts.push([]);
        used = 0;
      }
      parts.at(-1)?.push({ ...token, text: char, width });
      used += width;
    }
  }
  return parts;
}

/** Wraps styled runs into lines the way the editing field does. */
export function layoutText(
  runs: TextRun[],
  options: LayoutOptions,
): TextLayout {
  const { padding, fontSize } = options;
  // A box that fits its text only breaks lines where they were typed.
  const room = options.wrap
    ? Math.max(1, options.width - padding * 2)
    : Number.POSITIVE_INFINITY;
  const lineHeight = fontSize * options.lineHeight;
  const lines: Token[][] = [];

  const paragraphs: TextRun[][] = [[]];
  for (const run of runs) {
    run.text.split("\n").forEach((text, index) => {
      if (index > 0) paragraphs.push([]);
      paragraphs.at(-1)?.push({ ...run, text });
    });
  }

  for (const paragraph of paragraphs) {
    let line: Token[] = [];
    let used = 0;
    for (const word of tokenize(paragraph, options)) {
      const width = word.reduce((sum, token) => sum + token.width, 0);
      if (word[0].isSpace) {
        line.push(...word);
        used += width;
        continue;
      }
      // The break after leading spaces counts too, as in the editor.
      if (used + width > room && line.length > 0) {
        lines.push(line);
        line = [];
        used = 0;
      }
      if (width > room) {
        const parts = splitWord(word, room, options);
        parts.forEach((part, index) => {
          if (index > 0) {
            lines.push(line);
            line = [];
            used = 0;
          }
          line.push(...part);
          used += part.reduce((sum, token) => sum + token.width, 0);
        });
      } else {
        line.push(...word);
        used += width;
      }
    }
    lines.push(line);
  }

  // Trailing spaces hang past the edge, as in the editor.
  const trimmed = lines.map((tokens) => {
    let last = tokens.length;
    while (last > 0 && tokens[last - 1].isSpace) last--;
    const kept = tokens.slice(0, last);
    return { kept, width: kept.reduce((sum, token) => sum + token.width, 0) };
  });
  const widest = Math.max(0, ...trimmed.map((line) => line.width));
  const alignRoom = options.wrap ? room : widest;
  const shares = { left: 0, center: 0.5, right: 1 };
  const laidOut = trimmed.map(({ kept, width }): LayoutLine => {
    const x = padding + (alignRoom - width) * shares[options.align];
    const pieces: LayoutPiece[] = [];
    let cursor = x;
    for (const token of kept) {
      const previous = pieces.at(-1);
      if (previous && sameStyle(previous, token)) {
        previous.text += token.text;
        previous.width += token.width;
      } else {
        pieces.push({
          text: token.text,
          fontWeight: token.fontWeight,
          italic: token.italic,
          highlight: token.highlight,
          x: cursor,
          width: token.width,
        });
      }
      cursor += token.width;
    }
    return { pieces, x, width };
  });

  // Matches CSS: the font's ascent and descent centered in each line.
  const ascent = options.ascent * fontSize;
  const descent = options.descent * fontSize;
  return {
    lines: laidOut,
    width: options.wrap ? options.width : Math.ceil(widest + padding * 2),
    height: laidOut.length * lineHeight + padding * 2,
    lineHeight,
    padding,
    baseline: (lineHeight - (ascent + descent)) / 2 + ascent,
  };
}
