import { PLAIN } from "../../core/richText";
import type { TextRun } from "../../core/types";

/** On spans of highlighted words, which the field's styles mark like the canvas. */
const HIGHLIGHT_MARK = "data-highlight";

/** Shows the empty line after a final line break; not part of the text. */
const END_MARK = "data-end";

const isEndMark = (node: Node) =>
  node instanceof HTMLBRElement && node.hasAttribute(END_MARK);

/** Each text node and line break, in order, with how many characters it stands for. */
function* pieces(root: Node) {
  const walker = document.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Text) yield { node, text: node.data };
    else if (node instanceof HTMLBRElement && !isEndMark(node)) {
      yield { node, text: "\n" };
    }
  }
}

function styleOf(element: Element | null): Omit<TextRun, "text"> {
  if (!element) return PLAIN;
  const style = getComputedStyle(element);
  return {
    fontWeight: Number.parseInt(style.fontWeight, 10) || PLAIN.fontWeight,
    italic: style.fontStyle === "italic",
    // CSS can't say a word is marked, so its span carries the flag.
    highlight: element.closest(`[${HIGHLIGHT_MARK}]`) !== null,
  };
}

/** The field's words with the weight and slant each is shown in. */
export function readRuns(root: HTMLElement): TextRun[] {
  return [...pieces(root)].map(({ node, text }) => ({
    text,
    ...styleOf(node.parentElement),
  }));
}

/** Replaces the field's contents with the runs, each in its own span. */
export function renderRuns(root: HTMLElement, runs: TextRun[]) {
  const spans = runs
    .filter((run) => run.text !== "")
    .map((run) => {
      const span = document.createElement("span");
      span.style.fontWeight = String(run.fontWeight);
      span.style.fontStyle = run.italic ? "italic" : "normal";
      if (run.highlight) span.setAttribute(HIGHLIGHT_MARK, "");
      span.textContent = run.text;
      return span;
    });
  root.replaceChildren(...spans);
  markEnd(root);
}

/** Keeps an empty last line visible, which a final line break alone doesn't show. */
export function markEnd(root: HTMLElement) {
  for (const mark of root.querySelectorAll(`[${END_MARK}]`)) mark.remove();
  const text = [...pieces(root)].map((piece) => piece.text).join("");
  if (text === "" || text.endsWith("\n")) {
    const mark = document.createElement("br");
    mark.setAttribute(END_MARK, "");
    root.append(mark);
  }
}

/** How many characters come before a point in the field. */
function offsetOf(root: HTMLElement, node: Node, offset: number) {
  const range = document.createRange();
  range.setStart(root, 0);
  range.setEnd(node, offset);
  let length = 0;
  for (const piece of pieces(range.cloneContents())) {
    length += piece.text.length;
  }
  return length;
}

/** The selection as character offsets, or null when it's outside the field. */
export function selectionOffsets(root: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;
  return {
    start: offsetOf(root, range.startContainer, range.startOffset),
    end: offsetOf(root, range.endContainer, range.endOffset),
  };
}

function pointAt(root: HTMLElement, position: number): [Node, number] {
  let passed = 0;
  for (const { node, text } of pieces(root)) {
    if (node instanceof Text && position <= passed + text.length) {
      return [node, position - passed];
    }
    if (!(node instanceof Text) && position === passed) {
      const parent = node.parentNode ?? root;
      return [parent, [...parent.childNodes].indexOf(node as ChildNode)];
    }
    passed += text.length;
  }
  return [root, root.childNodes.length];
}

export function selectOffsets(root: HTMLElement, start: number, end: number) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.setStart(...pointAt(root, start));
  range.setEnd(...pointAt(root, end));
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * Types plain text over the selection, into the text it lands in. Done by
 * hand: Chrome turns an inserted line break into a new block.
 */
export function insertPlainText(root: HTMLElement, text: string) {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer)) return;
  range.deleteContents();
  const { startContainer, startOffset } = range;
  let caret: [Node, number];
  if (startContainer instanceof Text) {
    startContainer.insertData(startOffset, text);
    caret = [startContainer, startOffset + text.length];
  } else {
    const node = document.createTextNode(text);
    range.insertNode(node);
    caret = [node, text.length];
  }
  range.setStart(...caret);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}
