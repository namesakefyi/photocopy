import { useLayoutEffect, useRef } from "react";
import {
  normalizeRuns,
  plainText,
  type RunStyle,
  rangeStyle,
  styleRange,
} from "../../core/richText";
import {
  HIGHLIGHT_COLOR,
  HIGHLIGHT_TEXT_COLOR,
  loadTextFonts,
  TEXT_COLOR,
  TEXT_FONT,
  TEXT_LINE_HEIGHT,
  textPadding,
} from "../../core/text";
import type { Layer, TextRun } from "../../core/types";
import { useEditor } from "../../hooks/editor/useEditor";
import { useEventListener } from "../../hooks/useEventListener";
import {
  insertPlainText,
  markEnd,
  readRuns,
  renderRuns,
  selectionOffsets,
  selectOffsets,
} from "./richTextDom";
import styles from "./TextEditor.module.css";

export interface TextEditorProps {
  layer: Layer;
  /** The canvas's zoom and pan, to sit exactly over the layer. */
  scale: number;
  offset: { x: number; y: number };
  onCommit: (runs: TextRun[]) => void;
  /** `isKeyboard` when closed with a key, so focus returns to the canvas. */
  onClose: (isKeyboard: boolean) => void;
}

/** Where the field hangs from: a box fitting its text grows away from its aligned side. */
function anchorX(layer: Layer) {
  const half = `${layer.width / 2}px`;
  if (layer.text?.wrap) return "-50%";
  switch (layer.text?.align) {
    case "right":
      return `calc(-100% + ${half})`;
    case "center":
      return "-50%";
    default:
      return `-${half}`;
  }
}

/** Typing into a text layer, in a field laid over it on the canvas. */
export function TextEditor({
  layer,
  scale,
  offset,
  onCommit,
  onClose,
}: TextEditorProps) {
  const editor = useEditor();
  const rootRef = useRef<HTMLDivElement>(null);
  // Kept as it changes: once unmounted, the field can't be read.
  const runs = useRef<TextRun[]>(layer.text?.runs ?? []);
  const selection = useRef({ start: 0, end: 0 });
  const isDone = useRef(false);

  /** The selected words, or all of them with nothing selected. */
  const targetRange = () => {
    // The live selection while it's in the field; a toolbar press may have taken it.
    const live = rootRef.current && selectionOffsets(rootRef.current);
    if (live) selection.current = live;
    const { start, end } = selection.current;
    return start === end
      ? { start: 0, end: plainText(runs.current).length }
      : { start, end };
  };

  const report = () => {
    const { start, end } = targetRange();
    latest.current.editor.reportTextStyle(rangeStyle(runs.current, start, end));
  };

  /** After any change to the words, typed or put in by hand. */
  const handleChange = () => {
    const root = rootRef.current;
    if (!root) return;
    markEnd(root);
    runs.current = readRuns(root);
    report();
  };

  const insertText = (inserted: string) => {
    const root = rootRef.current;
    if (!root) return;
    insertPlainText(root, inserted);
    handleChange();
  };

  const commit = () => {
    if (isDone.current) return;
    isDone.current = true;
    latest.current.onCommit(normalizeRuns(runs.current));
  };

  function format(changes: Partial<RunStyle>) {
    const root = rootRef.current;
    if (!root) return;
    const { start, end } = targetRange();
    // Replacing the words below loses the selection, so it's put back from here.
    const kept = selection.current;
    const styled = styleRange(runs.current, start, end, changes);
    loadTextFonts(styled).catch((cause) =>
      console.warn("Couldn’t load the text font", cause),
    );
    renderRuns(root, styled);
    runs.current = styled;
    // Again after the toolbar control that sent this takes focus back, if it does.
    const restore = () => {
      root.focus({ preventScroll: true });
      selectOffsets(root, kept.start, kept.end);
    };
    restore();
    report();
    setTimeout(restore);
  }
  // Read by the setup below, which runs once, so it always calls the current ones.
  const latest = useRef({ onCommit, editor, format });
  latest.current = { onCommit, editor, format };

  // biome-ignore lint/correctness/useExhaustiveDependencies: set up once per opening; later changes come from typing
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    isDone.current = false;
    renderRuns(root, runs.current);
    root.focus({ preventScroll: true });
    const length = plainText(runs.current).length;
    selectOffsets(root, 0, length);
    selection.current = { start: 0, end: length };
    const { editor } = latest.current;
    editor.registerTextFormatter((changes) => latest.current.format(changes));
    report();
    return () => {
      editor.registerTextFormatter(null);
      editor.reportTextStyle(null);
      // Closing by selecting something else unmounts it without a blur.
      commit();
    };
  }, []);

  // React's own beforeinput event carries no input type.
  useEventListener(rootRef, "beforeinput", (event) => {
    const { inputType } = event;
    // Line breaks stay plain characters, not new blocks.
    if (inputType === "insertParagraph" || inputType === "insertLineBreak") {
      event.preventDefault();
      insertText("\n");
    }
    // Styles come from the toolbar and shortcuts, not the browser's own tags.
    if (inputType.startsWith("format")) event.preventDefault();
  });

  useEventListener(document, "selectionchange", () => {
    const root = rootRef.current;
    const offsets = root && selectionOffsets(root);
    if (!offsets) return;
    selection.current = offsets;
    report();
  });

  const text = layer.text;
  const fontSize = text?.fontSize ?? 0;
  const padding = textPadding(fontSize);

  return (
    <div
      className={styles.editor}
      style={{
        width: text?.wrap ? layer.width : "max-content",
        transform: [
          `translate(${offset.x + layer.x * scale}px, ${offset.y + layer.y * scale}px)`,
          `rotate(${layer.rotation}deg)`,
          `scale(${scale * layer.scale})`,
          `translate(${anchorX(layer)}, -50%)`,
        ].join(" "),
      }}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: a textarea can't show bold and italic words */}
      <div
        ref={rootRef}
        className={styles.field}
        role="textbox"
        aria-multiline="true"
        aria-label="Text"
        tabIndex={0}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        data-own-keys
        data-wrap={text?.wrap || undefined}
        style={
          {
            padding,
            minHeight: fontSize * TEXT_LINE_HEIGHT + padding * 2,
            fontFamily: `"${TEXT_FONT}"`,
            fontSize,
            lineHeight: TEXT_LINE_HEIGHT,
            textAlign: text?.align,
            color: TEXT_COLOR,
            "--highlight": HIGHLIGHT_COLOR,
            "--highlight-text": HIGHLIGHT_TEXT_COLOR,
            "--padding": `${padding}px`,
          } as React.CSSProperties
        }
        onInput={handleChange}
        onPaste={(event) => {
          event.preventDefault();
          insertText(event.clipboardData.getData("text/plain"));
        }}
        onBlur={(event) => {
          const next = event.relatedTarget as Element | null;
          if (next?.closest("[data-text-tools]")) return;
          commit();
          onClose(false);
        }}
        onKeyDown={(event) => {
          const isMod = event.metaKey || event.ctrlKey;
          const key = event.key.toLowerCase();
          if (isMod && (key === "b" || key === "i")) {
            event.preventDefault();
            const { start, end } = targetRange();
            const style = rangeStyle(runs.current, start, end);
            format(
              key === "b"
                ? { fontWeight: style.fontWeight >= 700 ? 400 : 700 }
                : { italic: !style.italic },
            );
            return;
          }
          if (event.key === "Escape" || (event.key === "Enter" && isMod)) {
            event.preventDefault();
            commit();
            onClose(true);
          }
        }}
      />
    </div>
  );
}
