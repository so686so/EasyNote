import { history, redo, undo, undoDepth } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { highlightSelectionMatches } from "@codemirror/search";
import { Annotation, Compartment, EditorState, type Extension, Prec, Transaction } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  tooltips,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { addCursorGoal } from "./addCursor";
import { colorSwatches } from "./colorSwatch";
import { customSyntaxHighlighting } from "./customSyntax/customSyntax";
import { type CustomSyntaxSettings, rulesOf, samePlaces } from "./customSyntax/rules";
import { clampFontSize, DEFAULT_FONT_SIZE } from "./fontSize";
import { DEFAULT_HIGHLIGHT_MODE, type HighlightMode } from "./highlightMode";
import { buildKeymap } from "./keymap";
import { pasteLineBreaks } from "./lineBreaks";
import { gutterContextMenu, gutterMouseDown, savedLines, savedLinesSpec } from "./lineMarks";
import { savedFolds, savedFoldsSpec } from "./sectionFold";
import { startLineSelect } from "./lineSelect";
import { markdownHighlighting, markdownLanguage } from "./markdownLanguage";
import { typedWrap } from "./markdownWrap";
import { DEFAULT_SUGGEST_LANGUAGES, type SuggestLanguages } from "./suggestLanguages";
import { suggestLanguages, wordSuggestion } from "./wordSuggest";
import { linkFields } from "./linkFields";
import { tableHint } from "./tableHint";
import { GUTTER_NUMBER_FONT, GUTTER_NUMBER_LINE, GUTTER_WIDTH, gutterNumberSize } from "./gutterWidth";
import { headerColumn } from "./tableKeys";
import { trailingSpaceMarks } from "./trailingSpace";

const editorTheme = EditorView.theme(
  {
    "&": {
      height: "100%",
      color: "var(--fg-text)",
      // SPEC-020: the translucent background is painted once, behind the whole editor.
      backgroundColor: "transparent",
      fontSize: "var(--font-size-editor)",
    },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      fontFamily: "var(--font-editor)",
      lineHeight: "1.5",
      overflow: "auto",
    },
    // SPEC-020 3.3: the gutter has no opaque background any more, so text scrolled
    // sideways is cut off at the gutter edge instead of showing through the line numbers.
    ".cm-content": {
      caretColor: "var(--cursor)",
      clipPath: clipLeftOf("--clip-content"),
    },
    ".cm-layer": {
      clipPath: clipLeftOf("--clip-layer"),
    },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--cursor)" },
    ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
      { backgroundColor: "var(--bg-selection)" },
    ".cm-selectionMatch": { backgroundColor: "var(--bg-selection-match)" },
    // Ticks over the scroll bar (REQ-58). The layer sits on top of the scroll bar and lets
    // the mouse through. A tick is 2px high, half as wide as the scroll bar and centred.
    ".cm-scrollMarks": {
      position: "absolute",
      top: "0",
      right: "0",
      width: "10px",
      pointerEvents: "none",
      overflow: "hidden",
      zIndex: "3",
    },
    ".cm-scrollMark": {
      position: "absolute",
      left: "2.5px",
      width: "5px",
      height: "2px",
      marginTop: "-1px",
    },
    ".cm-scrollMark-rest": { backgroundColor: "var(--scrollmark-rest)" },
    ".cm-scrollMark-picked": { backgroundColor: "var(--scrollmark-picked)" },
    ".cm-scrollMark-find": { backgroundColor: "var(--scrollmark-find)" },
    ".cm-scrollMark-line": { backgroundColor: "var(--scrollmark-line)" },
    // SPEC-022 3.1: a marked line. The number cell in the mark colour, the text line in a
    // fainter one. Painted as an image so that it lies over the active line colour.
    ".cm-markedLine": {
      backgroundImage: "linear-gradient(var(--bg-line-mark), var(--bg-line-mark))",
    },
    // SPEC-051 3.3: every gutter of the line, the fold column too, so the colour and the pin
    // lines run unbroken from the number to the text.
    ".cm-gutterElement.cm-markedGutter": {
      backgroundColor: "var(--bg-line-mark-number)",
      color: "var(--fg-line-mark-number)",
    },
    // SPEC-022 3.2: a pinned line has a thin line above and below, from the number on.
    ".cm-pinnedLine, .cm-gutterElement.cm-pinnedGutter": {
      boxShadow: "inset 0 1px 0 var(--pin-line), inset 0 -1px 0 var(--pin-line)",
    },
    // The band of pinned lines that were scrolled past.
    ".cm-pinBand": {
      position: "absolute",
      top: "0",
      left: "0",
      right: "10px",
      zIndex: "4",
      overflow: "hidden",
      // A little greyer than the text area, so the band is not taken for a line of the text.
      backgroundColor: "var(--bg-pin-band)",
      borderBottom: "1px solid var(--pin-line)",
      boxShadow: "0 3px 8px rgb(0 0 0 / 40%)",
      fontFamily: "var(--font-editor)",
      lineHeight: "1.5",
    },
    // The nearest pinned line further down, as one row at the bottom. Under the buttons of
    // the bottom right corner (z-index 4), and its text ends before them.
    ".cm-pinBand-lower": {
      top: "auto",
      bottom: "0",
      zIndex: "3",
      borderBottom: "none",
      borderTop: "1px solid var(--pin-line)",
      boxShadow: "0 -3px 8px rgb(0 0 0 / 40%)",
    },
    ".cm-pinBand-lower .cm-pinRow-text": { paddingRight: "72px" },
    ".cm-pinRow": { display: "flex", cursor: "pointer", whiteSpace: "pre" },
    ".cm-pinRow:hover": { backgroundColor: "var(--bg-active-line)" },
    ".cm-pinRow-number": {
      flex: "0 0 auto",
      boxSizing: "border-box",
      // The cell spans the fold column too (SPEC-024): 4px + its 12px, so the number ends
      // where the line numbers end (SPEC-051 AC-8).
      padding: "0 16px 0 8px",
      color: "var(--fg-line-active)",
      textAlign: "right",
      fontSize: GUTTER_NUMBER_FONT,
      lineHeight: GUTTER_NUMBER_LINE,
    },
    ".cm-pinRow-text": {
      flex: "1 1 0",
      // Where the text of a line starts (the padding of a line).
      paddingLeft: "6px",
      minWidth: "0",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    // SPEC-015: find matches, and the one the cursor is on.
    ".cm-findMatch": { backgroundColor: "var(--bg-find-match)" },
    ".cm-findMatch-current": {
      backgroundColor: "var(--bg-find-current)",
      outline: "1px solid var(--border-find-current)",
    },
    ".cm-trailingSpace": { backgroundColor: "var(--bg-trailing-space)" },
    // SPEC-004 3.3: square in the colour of a #RRGGBB value, with an edge so that colours
    // close to the background can still be told apart.
    ".cm-colorSwatch": {
      display: "inline-block",
      width: "0.7em",
      height: "0.7em",
      marginRight: "0.3em",
      border: "1px solid var(--fg-muted)",
      boxSizing: "border-box",
      verticalAlign: "baseline",
    },
    // SPEC-004 3.2.1: the "inline" mode shows these the way they render.
    ".cm-mdEm": { fontStyle: "italic" },
    ".cm-mdStrong": { fontWeight: "bold" },
    ".cm-mdCode": {
      color: "var(--md-code)",
      backgroundColor: "rgb(255 255 255 / 8%)",
      borderRadius: "3px",
    },
    // A rule line (---): one thin line through the middle of the row.
    ".cm-mdRule": {
      backgroundImage:
        "linear-gradient(transparent calc(50% - 0.5px), var(--md-mark) calc(50% - 0.5px), var(--md-mark) calc(50% + 0.5px), transparent calc(50% + 0.5px))",
    },
    ".cm-activeLine": { backgroundColor: "var(--bg-active-line)" },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "var(--fg-line-number)",
      border: "none",
    },
    // SPEC-051: one width whatever the number of lines; long documents get smaller numbers.
    ".cm-lineNumbers": { flex: "0 0 auto", width: GUTTER_WIDTH, overflow: "hidden" },
    ".cm-lineNumbers .cm-gutterElement": {
      boxSizing: "border-box",
      minWidth: "0",
      padding: "0 4px 0 8px",
      cursor: "default",
      fontSize: GUTTER_NUMBER_FONT,
      lineHeight: GUTTER_NUMBER_LINE,
    },
    // SPEC-024 3.4: the fold buttons beside the line numbers. The open ones only show while the
    // mouse is over the gutters; a folded one always does.
    ".cm-foldGutter .cm-gutterElement": { width: "12px", padding: "0", textAlign: "center", cursor: "pointer" },
    ".cm-foldMarker": { color: "var(--fg-line-number)" },
    ".cm-foldMarker:hover": { color: "var(--fg-text)" },
    ".cm-gutters:not(:hover) .cm-foldMarker-open": { visibility: "hidden" },
    ".cm-foldMarker-closed": { color: "var(--fg-line-active)" },
    // SPEC-024 3.2: "… 12줄" behind the head of a folded section.
    ".cm-foldPlaceholder": {
      marginLeft: "0.6em",
      padding: "0 4px",
      border: "none",
      borderRadius: "3px",
      backgroundColor: "rgb(255 255 255 / 6%)",
      color: "var(--fg-muted)",
      cursor: "pointer",
    },
    ".cm-foldPlaceholder:hover": { color: "var(--fg-text)" },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "var(--fg-line-active)",
    },
  },
  { dark: true },
);

/** Keeps the clip edges (see the theme) in step with sideways scrolling and gutter width. */
/**
 * A clip that only cuts off what is left of the given offset. The other three sides are
 * far outside any document: with the earlier 99999px, the text of a long document was cut
 * off below that height (about line 4,700) and the lines there looked empty.
 */
function clipLeftOf(variable: string): string {
  const far = "30000000px"; // just under the largest length the browser lays out
  const left = `var(${variable}, 0px)`;
  return `polygon(${left} -${far}, ${far} -${far}, ${far} ${far}, ${left} ${far})`;
}

const gutterClip = ViewPlugin.fromClass(
  class {
    private readonly onScroll: () => void;
    constructor(private readonly view: EditorView) {
      this.onScroll = () => this.sync();
      view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
      this.sync();
    }
    update(update: ViewUpdate) {
      if (update.geometryChanged) this.sync();
    }
    sync() {
      const view = this.view;
      view.requestMeasure({
        key: this,
        read: () => ({ left: view.scrollDOM.scrollLeft, gutter: view.contentDOM.offsetLeft }),
        write: ({ left, gutter }) => {
          view.dom.style.setProperty("--clip-content", `${left}px`);
          view.dom.style.setProperty("--clip-layer", `${left + gutter}px`);
        },
      });
    }
    destroy() {
      this.view.scrollDOM.removeEventListener("scroll", this.onScroll);
    }
  },
);

export interface EditorOptions {
  parent: HTMLElement;
  /** Called after every state change (document, selection). */
  onUpdate?: (update: ViewUpdate) => void;
  /** Called whenever line wrapping is switched. */
  onLineWrapChange?: (enabled: boolean) => void;
  /** Initial line wrap setting (default on). */
  lineWrap?: boolean;
  /** Initial highlight mode (default markdown, SPEC-004 3.2). */
  highlightMode?: HighlightMode;
  /** Languages that get word suggestions (default English only, SPEC-017 3.6). */
  suggestLanguages?: SuggestLanguages;
  /** The rules of the Custom Syntax mode (SPEC-037). */
  customSyntax?: CustomSyntaxSettings;
  /** Initial font size in px (default 14). */
  fontSize?: number;
  /** Ctrl+Z with nothing left to undo; true when it was taken (SPEC-038 3.8). */
  onUndoAtStart?: () => boolean;
  /** SPEC-012 3.6: the keyboard went to the other view. */
  onFocusView?: (view: EditorView) => void;
  /** Extensions owned by other modules (for example the find highlight, SPEC-015). */
  extensions?: Extension[];
}

export interface Editor {
  /**
   * The view that has the keyboard, or had it last (SPEC-012 3.6): the only one until the
   * window is split, then the one of the half in use.
   */
  readonly view: EditorView;
  /** The first view: the whole text area, or its left half. */
  readonly primary: EditorView;
  /** SPEC-012: the view of the right half. Made in `parent` the first time; null before that. */
  secondary(parent?: HTMLElement): EditorView | null;
  /** Makes a view the one in use. */
  use(view: EditorView): void;
  /**
   * SPEC-012 3.7: both views show the same tab. A change in one is made in the other, the
   * undo history is the one of the first view, and marked, pinned and folded lines and the
   * lock stay the same in both.
   */
  setMirror(on: boolean): void;
  /** Tab lock of the state in one view. */
  protectView(view: EditorView, on: boolean): void;
  /** Current font size in px (SPEC-019). */
  fontSize(): number;
  /** Sets the font size (clamped to the allowed range). Returns false when nothing changed. */
  setFontSize(size: number): boolean;
  /** A new document state with the full editor setup. Each tab owns one (SPEC-011). */
  createState(doc?: string, cursor?: number, isProtected?: boolean): EditorState;
  /** Tab lock (SPEC-031): whether the state in the view refuses changes. */
  isProtected(): boolean;
  setProtected(on: boolean): void;
  /** The same for a state that is not in the view (another tab, SPEC-025 3.5). */
  protectState(state: EditorState, on: boolean): EditorState;
  isLineWrapEnabled(): boolean;
  toggleLineWrap(): void;
  /** How the text of all tabs is dressed up (SPEC-004 3.2). */
  highlightMode(): HighlightMode;
  setHighlightMode(mode: HighlightMode): void;
  /** Which languages get word suggestions in all tabs (SPEC-017 3.6). */
  suggestLanguages(): SuggestLanguages;
  setSuggestLanguages(languages: SuggestLanguages): void;
  /** Which Custom Syntax rules are on, their whole-line switches and the separator length (SPEC-037). */
  setCustomSyntax(settings: CustomSyntaxSettings): void;
  /** Applies the app-wide settings (line wrap, highlighting, suggestions) to the state in the view. */
  syncSettings(): void;
}

export function createEditor(options: EditorOptions): Editor {
  const lineWrap = new Compartment();
  // SPEC-031: each tab's state carries its own read-only switch.
  const protection = new Compartment();
  let lineWrapEnabled = options.lineWrap ?? true;
  const wrapExtension = () => (lineWrapEnabled ? EditorView.lineWrapping : []);

  // SPEC-004 3.2: what each highlight mode adds. The syntax tree itself is always there.
  const highlight = new Compartment();
  let highlightMode = options.highlightMode ?? DEFAULT_HIGHLIGHT_MODE;
  // SPEC-037: one set of rules for all tabs; a new value only when the painted places change.
  let customSettings = options.customSyntax ?? {};
  let customRules = rulesOf(customSettings);
  const highlightExtension = (): Extension => {
    if (highlightMode === "markdown") return [markdownHighlighting, colorSwatches];
    if (highlightMode === "custom") return customSyntaxHighlighting(customRules);
    return [];
  };

  // SPEC-017 3.6: one value for all tabs, like the highlight mode.
  const suggest = new Compartment();
  let suggestOn = { ...(options.suggestLanguages ?? DEFAULT_SUGGEST_LANGUAGES) };

  // SPEC-012: the views. `current` is the one in use; `mirror` says both show the same tab.
  let second: EditorView | null = null;
  let mirror = false;
  const views = (): EditorView[] => (second ? [primary, second] : [primary]);
  /** Marks a change that only repeats what happened in the other view. */
  const mirrored = Annotation.define<boolean>();
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  /** Makes the things of the tab (marked, pinned, folded lines, the lock) in `to` those of `from`. */
  const level = (from: EditorView, to: EditorView) => {
    const lines = savedLines(from.state);
    if (!same(lines, savedLines(to.state))) to.dispatch({ ...savedLinesSpec(to.state, lines), annotations: mirrored.of(true) });
    const folds = savedFolds(from.state);
    if (!same(folds, savedFolds(to.state))) to.dispatch({ ...savedFoldsSpec(to.state, folds), annotations: mirrored.of(true) });
    if (from.state.readOnly !== to.state.readOnly) {
      to.dispatch({ effects: protection.reconfigure(EditorState.readOnly.of(from.state.readOnly)), annotations: mirrored.of(true) });
    }
  };
  const dispatchTransactions = (trs: readonly Transaction[], view: EditorView) => {
    view.update(trs);
    if (!mirror || !second) return;
    const peer = view === primary ? second : primary;
    let touched = false;
    for (const tr of trs) {
      if (tr.annotation(mirrored)) continue;
      if (tr.docChanged || tr.effects.length) touched = true;
      if (tr.changes.empty) continue;
      const userEvent = tr.annotation(Transaction.userEvent);
      peer.dispatch({
        changes: tr.changes,
        annotations: [
          mirrored.of(true),
          // The history is the first view's: what comes from it is not kept a second time.
          ...(peer === primary ? [] : [Transaction.addToHistory.of(false)]),
          ...(userEvent ? [Transaction.userEvent.of(userEvent)] : []),
        ],
      });
    }
    if (touched) level(view, peer);
  };
  /** Ctrl+Z and Ctrl+Y in the second view of a mirrored tab work on the history of the first. */
  const historyOfFirst = (command: typeof undo) => (view: EditorView) => {
    if (!mirror || view === primary) return false;
    if (command === undo && undoDepth(primary.state) === 0 && options.onUndoAtStart?.()) return true;
    command(primary);
    return true;
  };

  const syncSettings = () => {
    for (const view of views()) {
      view.dispatch({
        effects: [
          lineWrap.reconfigure(wrapExtension()),
          highlight.reconfigure(highlightExtension()),
          suggest.reconfigure(suggestLanguages.of(suggestOn)),
        ],
      });
    }
  };
  const syncLineWrap = syncSettings;

  const toggleLineWrap = () => {
    lineWrapEnabled = !lineWrapEnabled;
    syncLineWrap();
    options.onLineWrapChange?.(lineWrapEnabled);
  };

  const buildExtensions = (isProtected: boolean): Extension[] => [
    protection.of(EditorState.readOnly.of(isProtected)),
    // SPEC-009 3.2: click or drag on the line numbers selects whole lines.
    lineNumbers({
      domEventHandlers: {
        // SPEC-022: the second press of a double click marks the line; a right click opens
        // the choices for it.
        mousedown: (view, line, event) =>
          gutterMouseDown(view, line.from, event as MouseEvent) || startLineSelect(view, line.from, event as MouseEvent),
        contextmenu: (view, line, event) => gutterContextMenu(view, line.from, event),
      },
    }),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    // SPEC-010: several selections at once, and a faint mark on other occurrences of
    // the selected text.
    EditorState.allowMultipleSelections.of(true),
    // SPEC-047: the column the cursors added with Ctrl+Alt+Up / Down keep to.
    addCursorGoal,
    // Alt+click adds a cursor (VS Code style). The engine default is Ctrl+click, which
    // SPEC-021 needs for opening paths.
    EditorView.clickAddsSelectionRange.of((event) => event.altKey),
    highlightSelectionMatches(),
    // SPEC-029 3.2: a symbol typed over a selection wraps it.
    typedWrap,
    // SPEC-002: pasted and dropped text gets one kind of line break.
    pasteLineBreaks,
    // SPEC-017: the rest of a word already in the tab, faint, behind the cursor.
    wordSuggestion,
    suggest.of(suggestLanguages.of(suggestOn)),
    // Notes above the cursor stay inside the editor: on the first line they go below the
    // cursor instead of over the tab bar.
    tooltips({ tooltipSpace: (view) => view.dom.getBoundingClientRect() }),
    // SPEC-008 3.7: what Tab, Enter and | do in the table cell the cursor is in.
    tableHint,
    // SPEC-008 3.8: a | typed into the header adds a column.
    headerColumn,
    // SPEC-005 3.5: Tab stops in a link put in by the palette.
    linkFields,
    // SPEC-030: line-end blanks that Ctrl+S would remove are marked red.
    trailingSpaceMarks,
    EditorState.tabSize.of(4),
    indentUnit.of("    "),
    lineWrap.of(wrapExtension()),
    markdownLanguage,
    highlight.of(highlightExtension()),
    EditorView.contentAttributes.of({
      spellcheck: "false",
      autocorrect: "off",
      autocapitalize: "off",
    }),
    // SPEC-012 3.6: the view that takes the keyboard is the one in use.
    EditorView.domEventHandlers({
      focus: (_event, view) => {
        if (current === view) return;
        current = view;
        options.onFocusView?.(view);
      },
    }),
    Prec.high(
      keymap.of([
        { key: "Mod-z", run: historyOfFirst(undo), preventDefault: true },
        { key: "Mod-y", run: historyOfFirst(redo), preventDefault: true },
        { key: "Mod-Shift-z", run: historyOfFirst(redo), preventDefault: true },
      ]),
    ),
    keymap.of(
      buildKeymap({
        toggleLineWrap: () => {
          toggleLineWrap();
          return true;
        },
        undoAtStart: () => options.onUndoAtStart?.() ?? false,
      }),
    ),
    editorTheme,
    gutterClip,
    gutterNumberSize,
    ...(options.extensions ?? []),
    options.onUpdate ? EditorView.updateListener.of(options.onUpdate) : [],
  ];

  const createState = (doc = "", cursor = 0, isProtected = false) => {
    const state = EditorState.create({ doc, extensions: buildExtensions(isProtected) });
    if (cursor <= 0) return state;
    // A stored cursor can be past the end if the file was edited outside the app.
    return state.update({ selection: { anchor: Math.min(cursor, state.doc.length) } }).state;
  };

  const primary = new EditorView({ parent: options.parent, state: createState(), dispatchTransactions });
  let current = primary;

  // SPEC-019: one size for all tabs, applied through the CSS variable the theme reads.
  let fontSize = clampFontSize(options.fontSize ?? DEFAULT_FONT_SIZE);
  const applyFontSize = () => {
    document.documentElement.style.setProperty("--font-size-editor", `${fontSize}px`);
  };
  applyFontSize();

  return {
    get view() {
      return current;
    },
    primary,
    secondary(parent) {
      if (!second && parent) second = new EditorView({ parent, state: createState(), dispatchTransactions });
      return second;
    },
    use(view) {
      current = view;
    },
    setMirror(on) {
      mirror = on;
    },
    protectView(view, on) {
      view.dispatch({ effects: protection.reconfigure(EditorState.readOnly.of(on)) });
    },
    fontSize: () => fontSize,
    setFontSize(size) {
      const next = clampFontSize(size);
      if (next === fontSize) return false;
      fontSize = next;
      applyFontSize();
      // The editor caches line heights and does not notice a font change made through CSS.
      // Mounting the same state again makes it measure everything anew (the document,
      // selection and undo history live in the state and are kept); then restore the
      // scroll position and keep the cursor line on screen.
      for (const view of views()) {
        const scroll = view.scrollSnapshot();
        view.setState(view.state);
        view.dispatch({ effects: scroll });
        view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head) });
      }
      return true;
    },
    createState,
    isProtected: () => current.state.readOnly,
    setProtected(on) {
      current.dispatch({ effects: protection.reconfigure(EditorState.readOnly.of(on)) });
    },
    protectState: (state, on) => state.update({ effects: protection.reconfigure(EditorState.readOnly.of(on)) }).state,
    isLineWrapEnabled: () => lineWrapEnabled,
    toggleLineWrap,
    highlightMode: () => highlightMode,
    setHighlightMode(mode) {
      highlightMode = mode;
      syncSettings();
    },
    suggestLanguages: () => suggestOn,
    setSuggestLanguages(languages) {
      suggestOn = { ...languages };
      syncSettings();
    },
    setCustomSyntax(settings) {
      const repaint = !samePlaces(customSettings, settings);
      customSettings = settings;
      if (!repaint) return;
      customRules = rulesOf(settings);
      if (highlightMode === "custom") syncSettings();
    },
    syncSettings,
  };
}
