import { describe, expect, it } from "vitest";
import {
  type LayoutOptions,
  layoutText,
  normalizeRuns,
  rangeStyle,
  styleRange,
} from "./richText";
import type { TextRun } from "./types";

const plain = (text: string): TextRun => ({
  text,
  fontWeight: 400,
  italic: false,
  highlight: false,
});
const bold = (text: string): TextRun => ({ ...plain(text), fontWeight: 700 });
const marked = (text: string): TextRun => ({ ...plain(text), highlight: true });

/** Every character 10 wide, so lines are easy to reason about. */
const options: LayoutOptions = {
  width: 100,
  wrap: true,
  fontSize: 10,
  lineHeight: 1.2,
  padding: 0,
  align: "left",
  measure: (text) => text.length * 10,
  ascent: 0.8,
  descent: 0.2,
};

const lineTexts = (runs: TextRun[], overrides: Partial<LayoutOptions> = {}) =>
  layoutText(runs, { ...options, ...overrides }).lines.map((line) =>
    line.pieces.map((piece) => piece.text).join(""),
  );

describe("styleRange", () => {
  it("styles just the selected characters", () => {
    expect(styleRange([plain("one two")], 4, 7, { fontWeight: 700 })).toEqual([
      plain("one "),
      bold("two"),
    ]);
  });

  it("joins runs that end up alike", () => {
    expect(
      styleRange([plain("a"), bold("b"), plain("c")], 1, 2, {
        fontWeight: 400,
      }),
    ).toEqual([plain("abc")]);
  });
});

describe("rangeStyle", () => {
  it("is italic only when all of the range is", () => {
    const runs = [plain("ab"), { ...plain("cd"), italic: true }];
    expect(rangeStyle(runs, 2, 4).italic).toBe(true);
    expect(rangeStyle(runs, 1, 4).italic).toBe(false);
  });

  it("shows the first character's weight", () => {
    expect(rangeStyle([bold("ab"), plain("cd")], 1, 4).fontWeight).toBe(700);
  });

  it("is highlighted only when all of the range is", () => {
    const runs = [plain("ab"), marked("cd")];
    expect(rangeStyle(runs, 2, 4).highlight).toBe(true);
    expect(rangeStyle(runs, 1, 4).highlight).toBe(false);
  });
});

describe("highlight", () => {
  it("marks just the selected word", () => {
    expect(
      styleRange([plain("one two three")], 4, 7, { highlight: true }),
    ).toEqual([plain("one "), marked("two"), plain(" three")]);
  });

  it("keeps marked words apart from the rest when laid out", () => {
    const [line] = layoutText(
      [plain("a "), marked("bc"), plain(" d")],
      options,
    ).lines;
    expect(line.pieces.map((piece) => [piece.text, piece.highlight])).toEqual([
      ["a ", false],
      ["bc", true],
      [" d", false],
    ]);
  });
});

describe("normalizeRuns", () => {
  it("keeps an empty run to type into", () => {
    expect(normalizeRuns([bold("")])).toEqual([bold("")]);
  });
});

describe("layoutText", () => {
  it("wraps between words, keeping each word's styles", () => {
    expect(lineTexts([plain("one "), bold("two"), plain(" three")])).toEqual([
      "one two",
      "three",
    ]);
  });

  it("keeps a word whole across a style change", () => {
    expect(lineTexts([plain("aaaaaa bb"), bold("bb")])).toEqual([
      "aaaaaa",
      "bbbb",
    ]);
  });

  it("starts a line at each line break, blank ones included", () => {
    expect(lineTexts([plain("a\n\nb")])).toEqual(["a", "", "b"]);
  });

  it("breaks a word too long for the box between letters", () => {
    expect(lineTexts([plain("abcdefghijkl")])).toEqual(["abcdefghij", "kl"]);
  });

  it("breaks a long word after leading spaces into full-width lines", () => {
    expect(lineTexts([plain("   abcdefghijklmnopqrstuvwxy")])).toEqual([
      "",
      "abcdefghij",
      "klmnopqrst",
      "uvwxy",
    ]);
  });

  it("aligns each line by its words, not its trailing spaces", () => {
    const layout = layoutText([plain("ab  ")], { ...options, align: "right" });
    expect(layout.lines[0]).toMatchObject({ x: 80, width: 20 });
  });

  it("fits a box to its widest line without wrapping", () => {
    const layout = layoutText([plain("a long line of text\nab")], {
      ...options,
      wrap: false,
      align: "right",
    });
    expect(layout.lines.map((line) => line.width)).toEqual([190, 20]);
    expect(layout.width).toBe(190);
    expect(layout.lines[1].x).toBe(170);
  });

  it("puts the baseline where CSS would", () => {
    const layout = layoutText([plain("a")], options);
    // A 12-tall line around 8 above and 2 below the baseline.
    expect(layout.baseline).toBeCloseTo(9);
    expect(layout.height).toBeCloseTo(12);
  });
});
