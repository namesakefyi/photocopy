import {
  createContext,
  type Dispatch,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import type { EditorAction } from "../../core/editor";
import type { RunStyle } from "../../core/richText";
import type { Credit, TextAlign, TextChanges, Tool } from "../../core/types";
import type { ValueStore } from "../../core/valueStore";
import type { ZoomAction } from "../../core/zoom";

export interface EditorStatus {
  canUndo: boolean;
  canRedo: boolean;
  canCopy: boolean;
  canExport: boolean;
  selectedId: string | null;
  tool: Tool;
  brushSize: number;
  /** The selected layer is text, with no mask or cutout. */
  isText: boolean;
  /** The selected text layer's size, or null. */
  fontSize: number | null;
  fontWeight: number | null;
  isItalic: boolean;
  isHighlighted: boolean;
  textAlign: TextAlign | null;
  /** Whether the selected text wraps in a set width, rather than fitting its text. */
  textWraps: boolean;
  /** Which text layer is being typed into on the canvas. */
  editingTextId: string | null;
  canEditMask: boolean;
  canRemoveBackground: boolean;
  canCrop: boolean;
  canBringForward: boolean;
  canSendBack: boolean;
}

export interface EditorCommands {
  dispatch: Dispatch<EditorAction>;
  undo: () => void;
  redo: () => void;
  copy: () => void;
  cut: () => void;
  paste: () => void;
  addFiles: (files: File[], credit?: Credit) => Promise<void>;
  removeBackground: (layerId: string) => void;
  cropToVisible: (layerId: string) => void;
  addText: () => void;
  /** Whether the layer was redrawn; false when its font couldn't load. */
  updateText: (layerId: string, changes: TextChanges) => Promise<boolean>;
  /** Weight, slant or highlight: for the selected words while typing, or else all of the text. */
  formatText: (layerId: string, style: Partial<RunStyle>) => void;
  /** Opens the selected text layer (or none, with null) for typing on the canvas. */
  editText: (layerId: string | null) => void;
  /** The open text field takes weight and slant changes for its selection. */
  registerTextFormatter: (formatter: TextFormatter | null) => void;
  /** The open text field's selection style, for the toolbar to show. */
  reportTextStyle: (style: RunStyle | null) => void;
  showBrushSize: () => void;
  zoom: (action: ZoomAction) => void;
  reportZoom: (scale: number) => void;
  openUpload: () => void;
  openSearch: () => void;
  export: () => void;
  status: ValueStore<EditorStatus>;
}

export type TextFormatter = (changes: Partial<RunStyle>) => void;

export const EditorContext = createContext<EditorCommands | null>(null);

export type Editor = EditorCommands & Readonly<EditorStatus>;

const STATUS_KEYS: (keyof EditorStatus)[] = [
  "canUndo",
  "canRedo",
  "canCopy",
  "canExport",
  "selectedId",
  "tool",
  "brushSize",
  "isText",
  "fontSize",
  "fontWeight",
  "isItalic",
  "isHighlighted",
  "textAlign",
  "textWraps",
  "editingTextId",
  "canEditMask",
  "canRemoveBackground",
  "canCrop",
  "canBringForward",
  "canSendBack",
];

interface Tracking {
  isRendering: boolean;
  /** The status this component last rendered with, and which of it the render read. */
  rendered: EditorStatus;
  read: Set<keyof EditorStatus>;
}

/**
 * The editor's commands and status. Status values read while rendering are
 * tracked, so the component re-renders only when one of those changes.
 */
export function useEditor(): Editor {
  const commands = useContext(EditorContext);
  if (!commands) throw new Error("useEditor needs an Editor above it");
  const store = commands.status;
  const tracking = useRef<Tracking | null>(null);
  tracking.current ??= {
    isRendering: true,
    rendered: store.get(),
    read: new Set(),
  };
  const state = tracking.current;

  // The last-rendered status until a value it read changes, then the current one.
  useSyncExternalStore(store.subscribe, () => {
    const current = store.get();
    for (const key of state.read) {
      if (!Object.is(current[key], state.rendered[key])) return current;
    }
    return state.rendered;
  });
  state.rendered = store.get();
  state.read.clear();
  state.isRendering = true;
  useLayoutEffect(() => {
    state.isRendering = false;
  });

  return useMemo(() => {
    const editor = { ...commands } as Editor;
    for (const key of STATUS_KEYS) {
      Object.defineProperty(editor, key, {
        enumerable: false,
        get() {
          if (state.isRendering) state.read.add(key);
          return store.get()[key];
        },
      });
    }
    return editor;
  }, [commands, store, state]);
}
