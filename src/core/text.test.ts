import { describe, expect, it } from "vitest";
import {
  changedTextStyle,
  clampFontSize,
  cssFont,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
} from "./text";
import type { TextStyle } from "./types";

const style: TextStyle = {
  runs: [
    { text: "Hi ", fontWeight: 400, italic: false, highlight: false },
    { text: "there", fontWeight: 700, italic: true, highlight: true },
  ],
  fontSize: 40,
  align: "left",
  wrap: false,
};

describe("text", () => {
  it("keeps font sizes whole and in range", () => {
    expect(clampFontSize(12.6)).toBe(13);
    expect(clampFontSize(0)).toBe(MIN_FONT_SIZE);
    expect(clampFontSize(99999)).toBe(MAX_FONT_SIZE);
  });

  it("changes only what's given", () => {
    expect(changedTextStyle(style, { fontSize: 1 })).toEqual({
      ...style,
      fontSize: MIN_FONT_SIZE,
    });
  });

  it("applies a style to every run, joining them", () => {
    expect(
      changedTextStyle(style, {
        fontWeight: 500,
        italic: false,
        highlight: false,
      }).runs,
    ).toEqual([
      { text: "Hi there", fontWeight: 500, italic: false, highlight: false },
    ]);
  });

  it("writes a run's weight and slant as a font", () => {
    expect(cssFont({ fontWeight: 700, italic: true }, 20)).toBe(
      'italic 700 20px "Atkinson Hyperlegible Soft"',
    );
  });
});
