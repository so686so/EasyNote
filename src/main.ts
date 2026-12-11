import "./theme.css";
import type { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createEditor } from "./editor/editor";
import { DEFAULT_FONT_SIZE, fontSizeLabel } from "./editor/fontSize";
import { type HighlightMode, highlightModeNotice, nextHighlightMode } from "./editor/highlightMode";
import { type HintGroup, matchGlobalShortcut, SHORTCUT_HINTS } from "./editor/keymap";
import { protectGuard } from "./editor/protect";
import { scrollMarks, selectionMarkSources } from "./editor/scrollMarks";
import { smartPaste } from "./editor/smartPaste";
import { trimTrailingSpace } from "./editor/trailingSpace";
import { linkFieldsActive } from "./editor/linkFields";
import {
  clearLines,
  clearPins,
  cursorLinesAllIn,
  isLineIn,
  lineMarks,
  lineMarksChanged,
  lineMarkSource,
  markCount,
  pinCount,
  toggleLineNumbers,
  toggleMarkCommand,
  togglePinCommand,
} from "./editor/lineMarks";
import { pinBand } from "./editor/pinBand";
import {
  foldAll,
  foldAllOff,
  foldSectionCommand,
  foldSectionOff,
  foldsChanged,
  sectionFolding,
  unfoldAll,
  unfoldAllOff,
  unfoldSectionCommand,
  unfoldSectionOff,
} from "./editor/sectionFold";
import type { OptionPopup } from "./shell/optionPopup";
import { acceptSuggestion, currentSuggestion, suggestionCount } from "./editor/wordSuggest";
import { createSession, type Session } from "./session/session";
import {
  defaultSessionState,
  parseSessionState,
  SESSION_VERSION,
  type SessionState,
} from "./session/sessionState";
import { blockWebviewDefaults } from "./shell/blockDefaults";
import { type DroppedMessage, DROPPED_EVENT, dropNotice, sendToHost, watchFileDrops } from "./link/fileDrop";
import {
  type Choice,
  createLinkController,
  type LinkBackend,
  type LinkController,
} from "./link/linkController";
import type { FileStamp, FileText } from "./link/linkFile";
import { addRecent, removeRecent } from "./link/recentLinks";
import type { RecentPicker } from "./link/recentPicker";
import { createKeyHints, type Hint } from "./shell/keyHints";
import { createRadialBar } from "./shell/radialBar";
import { ALT_RING, CTRL_RING } from "./shell/radialGeometry";
import { createHelpCard } from "./shell/helpCard";
import { attachInstantHelp } from "./shell/instantHelp";
import { HIGHLIGHT_MODE_LABELS } from "./editor/highlightMode";
import { glideToEdge } from "./editor/scrollGlide";
import { createLinkButton } from "./shell/linkButton";
import { createLockButton } from "./shell/lockButton";
import { createModeButton } from "./shell/modeButton";
import { createPinButton } from "./shell/pinButton";
import { createPanes, createSplitButton } from "./shell/panes";
import { DIVIDER, type SavedSplit, SPLIT_MIN } from "./tabs/splitState";
import { type Inspected, pathClick, pathHovered } from "./shell/pathClick";
import { showProtectedNotice } from "./shell/protectedNotice";
import { charCount, formatCursor } from "./statusbar/cursorText";
import { createStatusBar } from "./statusbar/statusbar";
import { formatLineCount, HEAVY_NOTES, heavyLevel } from "./statusbar/lineCount";
import { TAB_COUNT } from "./tabs/tabNames";
import { createFindPanel } from "./find/findPanel";
import type { AboutKind, AboutPanel, AppInfo } from "./about/aboutPanel";
import type { HelpPanel } from "./help/helpPanel";
import { createRepairPanel } from "./repair/repairPanel";
import { createLocationNav, type LocationNav } from "./history/locationNav";
import type { Palette } from "./palette/palette";
import type { SystemActions } from "./palette/system";
import { createPreviewController, type PreviewController } from "./preview/controller";
import { toggleTaskAt } from "./preview/taskToggle";
import { createPreviewButton } from "./shell/previewButton";
import type { SearchSidebar } from "./search/sidebar";
import type { SettingsPanel } from "./settings/settingsPanel";
import { applyColors, sameColors } from "./settings/colors";
import { applyCustomColors, sameCustomSyntax } from "./editor/customSyntax/rules";
import { fontStack, glassAlpha, sameSettings, type SettingsDraft } from "./settings/settingsValues";
import { createTabs, type Tabs } from "./tabs/tabs";
import { createToaster } from "./toast/toast";
import { createUpdateController, type UpdateController } from "./update/updateController";
import type { UpdatePanel } from "./update/updatePanel";
import { type FoundUpdate, newer, planNews } from "./update/updateState";

// Dev builds keep reload and devtools available.
if (import.meta.env.PROD) blockWebviewDefaults();

const inTauri = "__TAURI_INTERNALS__" in window;
/** SPEC-028 3.3 */
const HOTKEY_TAKEN = "전역 단축키 Win+Shift+N을 쓸 수 없습니다 (다른 프로그램이 쓰고 있습니다)";

interface LoadedTab {
  content: string;
  status: "ok" | "backup" | "new" | "unreadable" | "locked";
}
interface LoadedSession {
  tabs: LoadedTab[];
  state: unknown;
  dir: string;
}

/** Outside the app (plain browser during development) nothing is loaded or saved. */
async function loadSession(): Promise<LoadedSession | null> {
  if (!inTauri) return null;
  try {
    return await invoke<LoadedSession>("load_session");
  } catch (error) {
    console.error("load_session failed", error);
    return null;
  }
}

async function start() {
  const loaded = await loadSession();
  const restored: SessionState = loaded ? parseSessionState(loaded.state) : defaultSessionState();

  // SPEC-025: the font of the text, the see-through background and tab lock on/off. Set
  // before the window is shown, so the text never appears in another font first (AC-10).
  let fontFamily = restored.settings.fontFamily;
  let glass = restored.settings.glass;
  let tabLockOn = restored.settings.tabLock;
  // SPEC-061, SPEC-062: what is known about updates (saved with the session), and the
  // setting that lets the start look for a new version.
  const updateState = restored.update;
  let updateCheckOn = restored.settings.updateCheck;
  // SPEC-050: syntax colours, also before the window shows (AC-8).
  let colors = restored.settings.colors;
  applyColors(colors);
  // SPEC-037: the Custom Syntax rules; their colours are CSS variables like the ones above.
  let customSyntax = restored.settings.customSyntax;
  applyCustomColors(customSyntax);
  const applyLook = () => {
    const root = document.documentElement.style;
    root.setProperty("--font-editor", fontStack(fontFamily));
    root.setProperty("--glass-alpha", glassAlpha(glass));
  };
  applyLook();
  const lookNow = (): SettingsDraft => ({
    fontFamily,
    fontSize: editor.fontSize(),
    glass,
    suggest: { ...editor.suggestLanguages() },
    tabLock: tabLockOn,
    updateCheck: updateCheckOn,
    colors,
    customSyntax,
  });

  const statusBar = createStatusBar(document.getElementById("statusbar")!);
  const toaster = createToaster();

  // SPEC-038: files linked to tabs. The dialogs and the disk are on the Rust side.
  const linkBackend: LinkBackend = {
    pickOpen: () => invoke<string | null>("pick_file_open"),
    pickSave: (current) => invoke<string | null>("pick_file_save", { current }),
    read: (path) => invoke<FileText>("read_linked", { path }),
    write: (link, text) => invoke<FileStamp>("write_linked", { ...link, text }),
    stat: (path) => invoke<FileStamp | null>("stat_linked", { path }),
  };
  // SPEC-038 3.6: a linked tab starts with what is in its file now. A file that is gone
  // or cannot be read leaves a memo tab with the copy the session kept of it.
  const linkedFiles = new Map<number, FileText>();
  const lostLinks: string[] = [];
  if (loaded) {
    await Promise.all(
      restored.tabs.map(async (tab, index) => {
        if (!tab.link) return;
        try {
          linkedFiles.set(index, await linkBackend.read(tab.link.path));
        } catch {
          lostLinks.push(tab.link.path);
          tab.link = null;
        }
      }),
    );
  }
  for (const path of lostLinks) {
    toaster.show(`링크된 파일을 찾을 수 없어 메모로 남겼습니다: ${path}`, {
      warn: true,
      ms: 8000,
    });
  }
  // A failed save of a linked file and a failed save of the session share the status bar.
  let linkError: string | null = null;
  let sessionNote: { text: string | null; detail?: string } = { text: null };
  const renderError = () => {
    if (linkError !== null) statusBar.setError(`파일 저장 실패 — ${linkError}`, linkError);
    else statusBar.setError(sessionNote.text, sessionNote.detail);
  };

  const cursorItem = document.createElement("span");
  // SPEC-061 3.2: "새 버전 0.3.1" on the right of the status bar while a new version is on offer.
  const updateButton = document.createElement("button");
  updateButton.type = "button";
  updateButton.className = "update-toggle update-hidden";
  updateButton.tabIndex = -1;
  let updates: UpdateController | undefined;
  /** The version of the build, known once the updates start (SPEC-063 3.5). */
  let buildVersion = "";
  updateButton.addEventListener("click", () => updates?.openOffer());
  const wrapButton = document.createElement("button");
  wrapButton.type = "button";
  wrapButton.setAttribute("aria-label", "자동 줄바꿈 켜기/끄기 (Alt+Z)");

  const renderCursor = (state: EditorState) => {
    const head = state.selection.main.head;
    const line = state.doc.lineAt(head);
    const column = charCount(line.text.slice(0, head - line.from)) + 1;
    let selected = 0;
    for (const range of state.selection.ranges) selected += range.to - range.from;
    cursorItem.textContent = formatCursor(
      line.number,
      column,
      selected,
      state.selection.ranges.length,
    );
  };

  let tabs: Tabs | undefined;
  let session: Session | undefined;
  let locations: LocationNav | undefined;
  // SPEC-005: the palette (Ctrl+/). Its code is loaded on the first use.
  let palette: Palette | undefined;
  // SPEC-001: the preview window (Ctrl+').
  let preview: PreviewController | undefined;
  // SPEC-032: the sidebar that searches all tabs (Ctrl+Shift+F). Loaded on the first use.
  let sidebar: SearchSidebar | undefined;
  // SPEC-022 3.3: the choice popup. Loaded on the first use.
  let popup: OptionPopup | undefined;
  // SPEC-038: linking tabs to files.
  let links: LinkController | undefined;
  // SPEC-049: the files linked lately, and their picker (loaded on the first use).
  let recentLinks = restored.recentLinks;
  let picker: RecentPicker | undefined;
  let renderLink: () => void = () => {};
  // SPEC-055: the line count of the tab shown, and the colour of a heavy memo tab.
  let renderWeight: () => void = () => {};

  const renderWrap = (enabled: boolean) => {
    wrapButton.textContent = enabled ? "줄바꿈 켬" : "줄바꿈 끔";
  };

  const editorHost = document.getElementById("editor")!;
  // SPEC-012: the text area is one half or two, with a line to drag between them.
  const panes = createPanes(editorHost, {
    ratio: restored.split?.ratio,
    onRatio: () => {
      placeFinder();
      session?.markStateDirty();
    },
  });
  const splitButton = createSplitButton(() => tabs?.toggleSplit());
  // SPEC-012 3.11: a split kept by the session that the window had no room for at the start.
  let keptSplit: SavedSplit | null = null;
  const splitShown = () => tabs?.split()?.shown ?? false;
  // SPEC-012 3.6: the find box sits at the top right of the half in use.
  const placeFinder = () => {
    const onLeft = splitShown() && tabs!.split()!.focus === "left";
    if (onLeft) editorHost.style.setProperty("--find-right", `${panes.right.offsetWidth + DIVIDER + 8}px`);
    else editorHost.style.removeProperty("--find-right");
  };
  // SPEC-012 3.11: a split window cannot be made narrower than its two halves.
  const BASE_MIN = { width: 480, height: 320 };
  // Setting the least size makes the window take its own size again, and that ends a maximized
  // window (tao's set_min_inner_size). So it is set only when the value changes, and never
  // while the window is maximized: it is set when the window is restored (its size changes then).
  let minApplied = BASE_MIN.width;
  const applyMinWidth = async () => {
    if (!inTauri) return;
    const wanted = () => {
      const chrome = window.innerWidth - panes.width();
      return panes.isSplit() ? Math.max(BASE_MIN.width, Math.ceil(chrome + SPLIT_MIN)) : BASE_MIN.width;
    };
    if (wanted() === minApplied) return;
    const win = getCurrentWindow();
    try {
      if (await win.isMaximized()) return;
      const width = wanted();
      if (width === minApplied) return;
      minApplied = width;
      await win.setMinSize(new LogicalSize(width, BASE_MIN.height));
    } catch (error) {
      console.error("setMinSize failed", error);
    }
  };
  /** Everything that follows the half in use, after it or the split changed. */
  const syncPanes = () => {
    const split = tabs?.split();
    panes.setFocus(split?.shown && split.focus === "right" ? "right" : "left");
    splitButton.set(!!split?.shown);
    finder.attach(editor.view);
    placeFinder();
  };
  const finder = createFindPanel(editorHost, toaster);
  // SPEC-003: the status bar button that repairs text read with the wrong encoding.
  const repair = createRepairPanel(() => editor.view, toaster);

  const editor = createEditor({
    parent: panes.left,
    onFocusView: (view) => tabs?.noteFocus(view),
    // SPEC-038 3.8: Ctrl+Z past the start of a tab that was linked over a memo.
    onUndoAtStart: () => {
      if (!tabs || !links) return false;
      if (tabs.hasMemo(tabs.activeId())) {
        void links.backToMemo();
        return true;
      }
      // SPEC-038 3.9: on a tab an unlink has just emptied, back to that file.
      if (links.canRelink()) {
        void links.relink();
        return true;
      }
      return false;
    },
    extensions: [
      finder.extension,
      repair.extension,
      // SPEC-027: a pasted spreadsheet table becomes a markdown table, a URL over a selection a link.
      smartPaste(() =>
        toaster.show("표로 바꿔 붙여넣었습니다 (Ctrl+Z: 원래대로)", {
          key: "smartPaste",
        }),
      ),
      scrollMarks([...selectionMarkSources(finder.isSearching), finder.marks, lineMarkSource]),
      // SPEC-022: marked and pinned lines, and the band of pinned lines scrolled past.
      lineMarks({
        notify: (text, key = "lineMarks") => toaster.show(text, { key }),
        onMenu: (view, line) => void openLineMenu(view, line),
      }),
      pinBand,
      // SPEC-024: folding the sections between rule lines.
      sectionFolding,
      // SPEC-031 3.3: say why nothing happened on a locked tab.
      protectGuard((kind) => showProtectedNotice(toaster, kind)),
      // SPEC-021: Ctrl+click on a path or address: the choices to open it.
      pathClick({
        inspect: (candidates, base) => invoke<Inspected>("inspect_path", { candidates, base }),
        reveal: (path) => invoke("reveal_path", { path }),
        openAddress: (url) => invoke("open_address", { url }),
        copy: (text) => navigator.clipboard.writeText(text),
        linkedPath: () => (tabs ? (tabs.link(tabs.activeId())?.path ?? null) : null),
        popup: async () => (popup ??= (await import("./shell/optionPopup")).createOptionPopup(editorHost)),
        notify: (text, warn = false) => toaster.show(text, { warn, key: "pathClick", ms: warn ? 4000 : undefined }),
      }),
    ],
    lineWrap: restored.settings.lineWrap,
    fontSize: restored.settings.fontSize,
    highlightMode: restored.settings.highlightMode,
    suggestLanguages: restored.settings.wordSuggest,
    customSyntax: restored.settings.customSyntax,
    onUpdate: (update) => {
      if (!tabs) return;
      // SPEC-012: either half of a split window. The bars and the preview follow the one in use.
      const id = tabs.idOf(update.view);
      const inUse = update.view === editor.view;
      if (inUse) locations?.onUpdate(update);
      if (inUse && (update.docChanged || update.selectionSet)) renderCursor(update.state);
      if (inUse && update.docChanged) renderWeight();
      if (update.docChanged) {
        tabs.refreshActivePreview(id);
        // SPEC-038 3.2: a linked tab is not saved by itself, only with Ctrl+S.
        if (!tabs.link(id)) session?.markTabDirty(id + 1);
        if (inUse) preview?.textChanged();
        sidebar?.refresh();
      }
      // The cursor position is part of the saved state, and so are marked and pinned lines and
      // folded sections.
      if (update.docChanged || update.selectionSet || lineMarksChanged(update) || foldsChanged(update)) {
        session?.markStateDirty();
      }
    },
    onLineWrapChange: (enabled) => {
      renderWrap(enabled);
      session?.markStateDirty();
    },
  });

  finder.attach(editor.view);

  // SPEC-022 3.3: the choices for a line whose number was right-clicked.
  const ICON = (path: string) =>
    `<path d="${path}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  const openLineMenu = async (view: EditorView, line: number) => {
    popup ??= (await import("./shell/optionPopup")).createOptionPopup(editorHost);
    const marked = isLineIn(view.state, "marks", line);
    const pinned = isLineIn(view.state, "pins", line);
    const pins = pinCount(view.state);
    popup.open({
      about: `${line}번 줄`,
      onClose: () => view.focus(),
      options: [
        {
          icon: ICON("M4.5 2.5h7v11L8 11l-3.5 2.5z"),
          label: marked ? "하이라이트 해제" : "줄 하이라이트",
          description: marked
            ? `${line}번 줄의 하이라이트를 지웁니다 (Ctrl+H)`
            : `${line}번 줄을 하이라이트합니다 (Ctrl+H)`,
          run: () => toggleLineNumbers(view, "marks", [line]),
        },
        {
          icon: ICON("M6 2.5h4l-.5 4L12 9H4l2.5-2.5zM8 9v4.5"),
          label: pinned ? "고정 해제" : "줄 고정",
          description: pinned
            ? `${line}번 줄의 고정을 풉니다 (Ctrl+M)`
            : `${line}번 줄을 스크롤해도 화면 위에 남깁니다 (Ctrl+M)`,
          run: () => toggleLineNumbers(view, "pins", [line]),
        },
        {
          icon: ICON("M6 2.5h4l-.5 4L12 9H4l2.5-2.5zM8 9v4.5M2.5 2.5l11 11"),
          label: "모두 해제",
          description: pins ? `이 탭에 고정된 ${pins}줄을 모두 풉니다` : "이 탭에 고정된 줄이 없습니다",
          disabled: pins === 0,
          run: () =>
            toaster.show(`고정 ${clearPins(view)}줄을 풀었습니다`, {
              key: "lineMarks",
            }),
        },
      ],
    });
  };

  // SPEC-038: choices in the popup, answered with the index picked (null: closed).
  const ask = async (about: string, choices: Choice[]): Promise<number | null> => {
    popup ??= (await import("./shell/optionPopup")).createOptionPopup(editorHost);
    const shown = popup;
    return new Promise((resolve) => {
      let picked = false;
      shown.open({
        about,
        onClose: () => {
          editor.view.focus();
          // A choice runs right after the popup closed; only then is it known to be none.
          setTimeout(() => {
            if (!picked) resolve(null);
          }, 0);
        },
        options: choices.map((choice, index) => ({
          ...choice,
          run: () => {
            picked = true;
            resolve(index);
          },
        })),
      });
    });
  };

  // The four buttons over the bottom right of the text (SPEC-043 3.2). Top row: preview,
  // highlight mode. Bottom row: link, lock.
  // SPEC-038 3.3: link button, left of the lock button.
  const linkButton = createLinkButton(() => void links?.pressButton());
  // SPEC-031: lock button in the corner.
  const lockButton = createLockButton(() => toggleLock());
  // SPEC-004 3.2: highlight mode button above it; each press moves to the next mode.
  const setMode = (mode: HighlightMode) => {
    editor.setHighlightMode(mode);
    modeButton.set(mode);
    toaster.show(highlightModeNotice(mode), { key: "highlightMode" });
    session?.markStateDirty();
    editor.view.focus();
  };
  const cycleMode = () => setMode(nextHighlightMode(editor.highlightMode()));
  const modeButton = createModeButton(cycleMode);
  modeButton.set(editor.highlightMode());
  // SPEC-001 3.6: preview button to the left of that.
  const previewButton = createPreviewButton(() => {
    preview?.toggle();
    editor.view.focus();
  });
  editorHost.append(previewButton.element, modeButton.element, linkButton.element, lockButton.element);
  lockButton.element.classList.toggle("lock-disabled", !tabLockOn);

  tabs = createTabs({
    bar: document.getElementById("tabs")!,
    editor,
    initial: restored.tabs.map((tab, index) => {
      const file = linkedFiles.get(index);
      return {
        content: file?.text ?? loaded?.tabs[index]?.content ?? "",
        link:
          tab.link && file
            ? {
                path: tab.link.path,
                eol: file.eol,
                bom: file.bom,
                encoding: file.encoding,
                stamp: file.stamp,
              }
            : null,
        customName: tab.name,
        cursor: tab.cursor,
        scrollLine: tab.scrollLine,
        protected: tab.protected,
        marks: tab.marks,
        pins: tab.pins,
        folds: tab.folds,
      };
    }),
    onUnlink: (id) => void links?.unlink(id),
    onLinkChange: () => renderLink(),
    initialActive: restored.activeTab - 1,
    initialOrder: restored.order.map((id) => id - 1),
    initialSplit: restored.split && { left: restored.split.left - 1, right: restored.split.right - 1, focus: restored.split.focus },
    rightHost: () => panes.right,
    onLayout: (on) => {
      panes.setSplit(on);
      if (on) keptSplit = null;
      void applyMinWidth();
    },
    canSplit: () => {
      if (panes.width() >= SPLIT_MIN) return true;
      toaster.show("창이 좁아 화면을 나눌 수 없습니다", { warn: true, key: "split" });
      return false;
    },
    dropSide: (x, y) => panes.sideAt(x, y),
    onDragOver: (id, side) =>
      panes.showDrop(side, side && tabs ? tabs.name(id) : ""),
    // SPEC-012 3.6: the keyboard went to the other half: what follows the tab in use is drawn again.
    onFocusSide: () => {
      syncPanes();
      palette?.close();
      renderCursor(editor.view.state);
      finder.refresh();
      repair.close();
      repair.refresh();
      locations?.onSwitch();
      lockButton.set(editor.isProtected());
      renderLink();
      preview?.refresh();
      sidebar?.activeChanged();
      session?.markStateDirty();
    },
    onSwitch: (from) => {
      syncPanes();
      palette?.close();
      popup?.close();
      picker?.close();
      renderCursor(editor.view.state);
      // SPEC-015 3.1: an open find box searches the tab that is now shown.
      finder.refresh();
      repair.close();
      repair.refresh();
      locations?.onSwitch();
      lockButton.set(editor.isProtected());
      renderLink();
      preview?.refresh();
      sidebar?.activeChanged();
      // SPEC-014 3.2: the tab being left is saved right away.
      void session?.flushTab(from + 1);
      session?.markStateDirty();
    },
    onRename: () => {
      session?.markStateDirty();
      preview?.refresh();
      sidebar?.refresh();
    },
    onReorder: () => {
      session?.markStateDirty();
      preview?.refresh();
      sidebar?.refresh();
    },
  });
  const activeTabs = tabs;
  lockButton.set(activeTabs.isActiveProtected());
  // SPEC-012 3.11: no room for the split of the last run: the session keeps it for the next.
  if (restored.split && !activeTabs.split()) keptSplit = restored.split;
  syncPanes();
  new ResizeObserver(() => {
    panes.fit();
    placeFinder();
    void applyMinWidth();
  }).observe(panes.root);

  renderLink = () => {
    const id = activeTabs.activeId();
    const linked = activeTabs.link(id) !== null;
    // SPEC-042: the mode colour of the whole window follows the tab shown.
    document.body.classList.toggle("mode-link", linked);
    linkButton.set(!linked ? "off" : activeTabs.isUnsaved(id) ? "unsaved" : "saved");
    renderWeight();
  };
  renderWeight = () => {
    const lines = editor.view.state.doc.lines;
    const level = activeTabs.link(activeTabs.activeId()) !== null ? 0 : heavyLevel(lines);
    statusBar.setLines(formatLineCount(lines), HEAVY_NOTES[level]);
    for (const n of [1, 2, 3]) document.body.classList.toggle(`mode-heavy-${n}`, level === n);
  };
  renderLink();

  links = createLinkController({
    tabs: activeTabs,
    backend: linkBackend,
    ask,
    notify: (text, warn = false) => toaster.show(text, { warn, key: "link", ms: warn ? 4000 : undefined }),
    blocked: (id) => {
      const locked = activeTabs.snapshot()[id].protected;
      if (locked) showProtectedNotice(toaster);
      return locked;
    },
    insert: (text) => {
      const view = editor.view;
      // Not a paste: the text is not turned into a table or a link (SPEC-027).
      view.dispatch({
        ...view.state.replaceSelection(text),
        userEvent: "input.import",
        scrollIntoView: true,
      });
      view.focus();
    },
    trim: () => trimTrailingSpace(editor.view),
    clear: () => {
      const view = editor.view;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length },
        userEvent: "delete.export",
      });
      view.focus();
    },
    stored: (id) => session?.markTabDirty(id + 1),
    changed: (id) => {
      // The cache file of a linked tab follows the text in its file, not what is typed.
      session?.markTabDirty(id + 1);
      session?.markStateDirty();
      if (id === activeTabs.activeId()) {
        renderCursor(editor.view.state);
        finder.refresh();
        repair.close();
        repair.refresh();
        lockButton.set(editor.isProtected());
        editor.view.focus();
      }
      preview?.refresh();
      sidebar?.refresh();
      renderLink();
    },
    setError: (message) => {
      linkError = message;
      renderError();
    },
    recent: {
      list: () => recentLinks,
      remember: (path) => {
        recentLinks = addRecent(recentLinks, path);
        session?.markStateDirty();
      },
      forget: (paths) => {
        recentLinks = removeRecent(recentLinks, paths);
        session?.markStateDirty();
      },
    },
    chooseRecent: async (paths) => {
      picker ??= (await import("./link/recentPicker")).createRecentPicker(editorHost);
      const shown = picker;
      return new Promise((resolve) =>
        shown.open({
          paths,
          peek: (path) => invoke<string>("peek_linked", { path }),
          onDone: (result) => {
            editor.view.focus();
            resolve(result);
          },
        }),
      );
    },
  });
  const activeLinks = links;

  // SPEC-025 3.5: with tab lock switched off in the settings, every way of locking says so.
  const LOCK_OFF = "탭 잠금 기능이 꺼져 있습니다 (설정)";
  const toggleLock = () => {
    if (!tabLockOn) {
      toaster.show(LOCK_OFF, { key: "lock" });
      editor.view.focus();
      return;
    }
    const apply = () => {
      const on = !activeTabs.isActiveProtected();
      activeTabs.setActiveProtected(on);
      lockButton.set(on);
      toaster.show(on ? "탭 잠금" : "탭 잠금 해제", { key: "lock" });
      session?.markStateDirty();
      editor.view.focus();
    };
    // An unfinished 한글 composition is committed first (dropping focus does that).
    if (editor.view.composing) {
      editor.view.contentDOM.blur();
      setTimeout(apply, 0);
    } else {
      apply();
    }
  };

  // SPEC-040 3.3: `system` opens it with ">" in the input. That way it opens on a locked tab
  // too: some of the functions behind ">" work there (unlocking it, for one).
  const togglePalette = (system = false) => {
    if (palette?.isOpen()) {
      palette.close();
      return;
    }
    if (editor.view.state.readOnly && !system) {
      showProtectedNotice(toaster);
      return;
    }
    const open = async () => {
      palette ??= (await import("./palette/palette")).createPalette(editorHost, () => editor.view, systemActions);
      if (system || !editor.view.state.readOnly) palette.toggle(system ? "> " : "");
    };
    // An unfinished 한글 composition is committed first (dropping focus does that).
    if (editor.view.composing) {
      editor.view.contentDOM.blur();
      setTimeout(() => void open(), 0);
    } else {
      void open();
    }
  };

  // SPEC-032 3.1: a result of the search goes to its tab and selects the text found.
  const goToResult = (tab: number, from: number, to: number) => {
    const move = () => {
      // SPEC-012 3.10: on a half of the split window: there. Otherwise the tab bar goes to it.
      if (!activeTabs.focusTab(tab)) activeTabs.select(tab);
      const view = editor.view;
      const length = view.state.doc.length;
      const anchor = Math.min(from, length);
      view.dispatch({
        selection: { anchor, head: Math.min(to, length) },
        effects: EditorView.scrollIntoView(anchor, { y: "center" }),
        userEvent: "select",
      });
    };
    const apply = () => {
      // One entry in the location history: Alt+Left returns to where the jump started.
      if (locations) locations.during(move);
      else move();
      editor.view.focus();
    };
    // An unfinished 한글 composition is committed first (dropping focus does that).
    if (editor.view.composing) {
      editor.view.contentDOM.blur();
      setTimeout(apply, 0);
    } else {
      apply();
    }
  };
  let sidebarLoading: Promise<SearchSidebar> | undefined;
  const toggleSearch = async () => {
    // SPEC-012 3.11: the sidebar would leave the two halves too little room.
    if (splitShown() && !sidebar?.isOpen()) {
      const width = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sidebar-width")) || 0;
      if (panes.width() - width < SPLIT_MIN) {
        toaster.show("창이 좁아 화면을 나눌 수 없습니다", { warn: true, key: "split" });
        return;
      }
    }
    sidebarLoading ??= import("./search/sidebar").then(({ createSearchSidebar }) =>
      createSearchSidebar({
        editorHost,
        view: () => editor.view,
        order: () => activeTabs.order(),
        activeTab: () => activeTabs.activeId(),
        name: (id) => activeTabs.name(id),
        doc: (id) => activeTabs.doc(id),
        go: goToResult,
      }),
    );
    sidebar = await sidebarLoading;
    sidebar.toggle();
  };

  if (inTauri) {
    preview = createPreviewController({
      view: () => editor.view,
      width: restored.settings.preview.width,
      side: restored.settings.preview.side,
      pinned: restored.settings.preview.pinned,
      tab: () => ({ id: activeTabs.activeId(), name: activeTabs.activeName() }),
      fontSize: () => editor.fontSize(),
      onChange: () => {
        previewButton.set(preview?.isOpen() ?? false);
        session?.markStateDirty();
      },
      // SPEC-001 3.6: a checkbox pressed in the preview flips its line here.
      onCheck: (line) => {
        if (editor.view.state.readOnly) {
          showProtectedNotice(toaster);
          return;
        }
        const spec = toggleTaskAt(editor.view.state, line);
        if (spec) editor.view.dispatch(spec);
      },
    });
  }

  // SPEC-033: Alt+Left / Alt+Right through the places the cursor has been.
  locations = createLocationNav({
    view: () => editor.view,
    toaster,
    activeTab: () => activeTabs.activeId(),
    // SPEC-012 3.10: a tab on a half of the split window is gone to there.
    selectTab: (id) => {
      if (!activeTabs.focusTab(id)) activeTabs.select(id);
    },
  });
  const activeLocations = locations;

  // SPEC-020 3.1: always on top. The setting only changes when the window accepted it.
  let alwaysOnTop = false;
  const applyAlwaysOnTop = async (on: boolean): Promise<boolean> => {
    if (inTauri) {
      try {
        await getCurrentWindow().setAlwaysOnTop(on);
      } catch (error) {
        console.error("setAlwaysOnTop failed", error);
        return false;
      }
    }
    alwaysOnTop = on;
    pinButton.set(on);
    return true;
  };
  const toggleAlwaysOnTop = async () => {
    if (await applyAlwaysOnTop(!alwaysOnTop)) {
      toaster.show(alwaysOnTop ? "항상 맨 위 켬" : "항상 맨 위 끔", {
        key: "onTop",
      });
      session?.markStateDirty();
    } else {
      toaster.show("적용하지 못했습니다", { warn: true });
    }
  };
  const pinButton = createPinButton(() => void toggleAlwaysOnTop());
  document.getElementById("tabbar")!.append(splitButton.element, pinButton.element);

  // SPEC-025 3.6: while the settings window shows values not yet confirmed, the session keeps
  // the ones from before it opened.
  let settingsBase: SettingsDraft | null = null;
  const collectState = (): SessionState => {
    const look = settingsBase ?? lookNow();
    return {
    version: SESSION_VERSION,
    // SPEC-012 3.1: the tab of the tab bar, which is the left half of a split window.
    activeTab: activeTabs.barId() + 1,
    order: activeTabs.order().map((id) => id + 1),
    split: ((split) =>
      split ? { left: split.left + 1, right: split.right + 1, ratio: panes.ratio(), focus: split.focus } : keptSplit)(
      activeTabs.split(),
    ),
    tabs: activeTabs.snapshot().map((tab, index) => ({
      id: index + 1,
      name: tab.customName,
      cursor: tab.cursor,
      scrollLine: tab.scrollLine,
      protected: tab.protected,
      marks: tab.marks,
      pins: tab.pins,
      folds: tab.folds,
      link: tab.link,
    })),
    settings: {
      lineWrap: editor.isLineWrapEnabled(),
      fontSize: look.fontSize,
      alwaysOnTop,
      highlightMode: editor.highlightMode(),
      wordSuggest: look.suggest,
      fontFamily: look.fontFamily,
      glass: look.glass,
      tabLock: look.tabLock,
      updateCheck: look.updateCheck,
      colors: look.colors,
      customSyntax: look.customSyntax,
      preview: preview
        ? {
            open: preview.isOpen(),
            width: preview.width(),
            side: preview.side(),
            pinned: preview.pinned(),
          }
        : { ...restored.settings.preview },
    },
    recentLinks,
    update: updateState,
    };
  };

  if (loaded) {
    const tabIds = Array.from({ length: TAB_COUNT }, (_, i) => i + 1);
    const lockedTabIds = tabIds.filter((id) => loaded.tabs[id - 1]?.status === "locked");
    const lockedNote = lockedTabIds.length
      ? `탭 ${lockedTabIds.join(", ")}의 저장 파일을 읽지 못해 이 탭은 저장하지 않습니다`
      : null;

    session = createSession({
      backend: {
        saveTab: (id, content) => invoke("save_tab", { id, content }),
        saveState: (state) => invoke("save_state", { state }),
      },
      tabIds,
      lockedTabIds,
      // SPEC-038 3.2: for a linked tab the session folder keeps a copy of what is in the
      // file, not what is typed. It is what the tab falls back to when the file is gone.
      getTabContent: (id) => activeTabs.link(id - 1)?.saved.toString() ?? activeTabs.content(id - 1),
      getState: collectState,
      onFailureChange: (message) => {
        sessionNote =
          message !== null
            ? {
                text: "저장 실패 — 내용은 화면에 그대로 있습니다. 다시 시도하는 중",
                detail: message,
              }
            : { text: lockedNote, detail: loaded.dir };
        renderError();
      },
    });
    if (lockedNote) {
      sessionNote = { text: lockedNote, detail: loaded.dir };
      renderError();
    }
    // A link that was dropped at the start is dropped from the session file too.
    if (lostLinks.length) session.markStateDirty();
    // A file that changed while the app was closed: its copy follows.
    for (const [index, file] of linkedFiles) {
      if (file.text !== loaded.tabs[index]?.content) session.markTabDirty(index + 1);
    }

    const setAside = tabIds.filter((id) => {
      const status = loaded.tabs[id - 1]?.status;
      return status === "backup" || status === "unreadable";
    });
    // A tab opened from its backup has no main file any more: write it again right away
    // so there are two copies and the notice is not repeated on every start.
    for (const id of tabIds) {
      if (loaded.tabs[id - 1]?.status === "backup") session.markTabDirty(id);
    }
    if (setAside.length && !lockedNote) {
      toaster.show(`탭 파일 ${setAside.join(", ")}번: 저장 파일에 문제가 있어 이전 저장본으로 열었습니다`, {
        ms: 8000,
        warn: true,
      });
    }
  }
  const activeSession = session;

  // SPEC-041: the "정보" and "패치 노트" windows, loaded on first use (F4: SPEC-063).
  let about: AboutPanel | undefined;
  const loadAbout = async () => {
    about ??= (await import("./about/aboutPanel")).createAboutPanel(
      editorHost,
      toaster,
      () => invoke<AppInfo>("app_info"),
      () => editor.view.focus(),
      {
        checkUpdate: () => void updates?.checkNow(),
        // SPEC-063 3.1: the ways of the path click (SPEC-021).
        openAddress: (url) => invoke("open_address", { url }),
        openFolder: (path) => invoke("reveal_path", { path }),
      },
    );
    return about;
  };
  const showAbout = async (kind: AboutKind) => {
    const panel = await loadAbout();
    helpFromSettings = false;
    if (help?.isOpen()) help.close();
    settings?.close(false);
    panel.show(kind);
  };

  // SPEC-013: the help window, loaded on the first F1 or `> help`.
  let help: HelpPanel | undefined;
  /** SPEC-066 3.1: the help was opened from the settings window; closing it goes back there. */
  let helpFromSettings = false;
  const toggleHelp = async () => {
    help ??= (await import("./help/helpPanel")).createHelpPanel(editorHost, () => {
      if (!helpFromSettings) return editor.view.focus();
      helpFromSettings = false;
      void openSettings();
    });
    about?.close();
    help.toggle();
  };

  // SPEC-025: the settings window, loaded on the first Esc or `> setting`.
  let settings: SettingsPanel | undefined;
  /** Returns how many locked tabs were unlocked. */
  const setTabLock = (on: boolean) => {
    tabLockOn = on;
    lockButton.element.classList.toggle("lock-disabled", !on);
    if (on) return 0;
    // 3.5: every locked tab is unlocked at once; the text does not change.
    const unlocked = activeTabs.unprotectAll();
    lockButton.set(false);
    return unlocked;
  };
  // Shows the look of these values (tab lock is applied only on 확인).
  const showLook = (look: SettingsDraft) => {
    if (look.fontFamily !== fontFamily || look.glass !== glass) {
      fontFamily = look.fontFamily;
      glass = look.glass;
      applyLook();
      editor.view.requestMeasure();
    }
    if (!sameColors(look.colors, colors)) {
      colors = look.colors;
      applyColors(colors);
    }
    if (!sameCustomSyntax(look.customSyntax, customSyntax)) {
      customSyntax = look.customSyntax;
      applyCustomColors(customSyntax);
      editor.setCustomSyntax(customSyntax);
    }
    if (editor.setFontSize(look.fontSize)) preview?.refresh();
    editor.setSuggestLanguages({ ...look.suggest });
  };
  const openSettings = async () => {
    settings ??= (await import("./settings/settingsPanel")).createSettingsPanel(editorHost, {
      current: lookNow,
      preview: (look) => {
        settingsBase ??= lookNow();
        showLook(look);
      },
      revert: () => {
        if (settingsBase) showLook(settingsBase);
        settingsBase = null;
      },
      commit: (look) => {
        const before = settingsBase ?? lookNow();
        settingsBase = null;
        showLook(look);
        const unlocked = look.tabLock !== tabLockOn ? setTabLock(look.tabLock) : 0;
        updateCheckOn = look.updateCheck;
        if (sameSettings(before, look)) return;
        session?.markStateDirty();
        // One toast: the unlocked tabs say more than "saved" (3.5).
        toaster.show(unlocked ? `잠긴 탭 ${unlocked}개를 풀었습니다` : "설정을 저장했습니다", { key: "settings" });
      },
      openHelp: () => {
        helpFromSettings = true;
        void toggleHelp();
      },
      focusBack: () => editor.view.focus(),
      // SPEC-063 3.5: what the 업데이트 category shows and starts.
      update: () => {
        const controller = updates;
        if (!controller) return null;
        const found = newer(updateState, buildVersion);
        return {
          current: buildVersion,
          latest: found ? found.version : updateState.checkedAt ? buildVersion : null,
          checkedAt: updateState.checkedAt || null,
          check: () => controller.refresh(),
          run: () => {
            const now = newer(updateState, buildVersion);
            if (now) void runUpdate(now);
          },
        };
      },
    });
    about?.close();
    helpFromSettings = false;
    if (help?.isOpen()) help.close();
    settings.open();
  };

  // SPEC-040: what the commands behind ">" in the palette do. Each one runs what its shortcut
  // or button runs; the names are in palette/system.ts.
  const lockedReason = () => (editor.view.state.readOnly ? "잠긴 탭입니다" : null);
  const unlinkedReason = () => (activeTabs.link(activeTabs.activeId()) ? null : "링크된 탭이 아닙니다");
  const syntax = (mode: HighlightMode) => ({
    off: () => (editor.highlightMode() === mode ? "지금 모드입니다" : null),
    run: () => setMode(mode),
  });
  const systemActions: SystemActions = {
    mark: { on: () => cursorLinesAllIn(editor.view.state, "marks"), run: () => void toggleMarkCommand(editor.view) },
    pin: { on: () => cursorLinesAllIn(editor.view.state, "pins"), run: () => void togglePinCommand(editor.view) },
    clearMarks: {
      off: () => (markCount(editor.view.state) ? null : "하이라이트한 줄이 없습니다"),
      run: () => toaster.show(`하이라이트 ${clearLines(editor.view, "marks")}줄을 지웠습니다`, { key: "lineMarks" }),
    },
    clearPins: {
      off: () => (pinCount(editor.view.state) ? null : "고정한 줄이 없습니다"),
      run: () => toaster.show(`고정 ${clearPins(editor.view)}줄을 풀었습니다`, { key: "lineMarks" }),
    },
    // SPEC-024 3.3
    foldSection: { off: () => foldSectionOff(editor.view.state), run: () => void foldSectionCommand(editor.view) },
    unfoldSection: { off: () => unfoldSectionOff(editor.view.state), run: () => void unfoldSectionCommand(editor.view) },
    foldAll: {
      off: () => foldAllOff(editor.view.state),
      run: () => toaster.show(`구역 ${foldAll(editor.view)}개를 접었습니다`, { key: "sectionFold" }),
    },
    unfoldAll: {
      off: () => unfoldAllOff(editor.view.state),
      run: () => toaster.show(`구역 ${unfoldAll(editor.view)}개를 펼쳤습니다`, { key: "sectionFold" }),
    },
    openFile: { off: lockedReason, run: () => void activeLinks.open() },
    saveAs: { off: unlinkedReason, run: () => void activeLinks.saveAs() },
    unlink: { off: () => unlinkedReason() ?? lockedReason(), run: () => void activeLinks.unlink(activeTabs.activeId()) },
    preview: { on: () => !!preview?.isOpen(), run: () => preview?.toggle() },
    syntaxOff: syntax("off"),
    syntaxMarkdown: syntax("markdown"),
    syntaxCustom: syntax("custom"),
    lock: {
      off: () => (!tabLockOn ? LOCK_OFF : activeTabs.isActiveProtected() ? "이미 잠긴 탭입니다" : null),
      run: () => toggleLock(),
    },
    unlock: {
      off: () => (!tabLockOn ? LOCK_OFF : activeTabs.isActiveProtected() ? null : "잠긴 탭이 아닙니다"),
      run: () => toggleLock(),
    },
    wrap: { on: () => editor.isLineWrapEnabled(), run: () => editor.toggleLineWrap() },
    onTop: { on: () => alwaysOnTop, run: () => void toggleAlwaysOnTop() },
    searchTabs: { run: () => void toggleSearch() },
    repair: { off: lockedReason, run: () => repair.toggle() },
    about: { run: () => void showAbout("about") },
    patchLog: { run: () => void showAbout("log") },
    // SPEC-061 3.1: looks now, whatever the last look was, and always answers.
    checkUpdate: { off: () => (updates ? null : "앱에서만 쓸 수 있습니다"), run: () => void updates?.checkNow() },
    help: { run: () => void toggleHelp() },
    settings: { run: () => void openSettings() },
  };

  wrapButton.addEventListener("click", () => {
    editor.toggleLineWrap();
    editor.view.focus();
  });

  // Scrolling changes the saved scroll position.
  // (Either half of a split window, SPEC-012: scroll events do not bubble, so they are caught on the way down.)
  editorHost.addEventListener(
    "scroll",
    (e) => {
      if (e.target instanceof Element && e.target.classList.contains("cm-scroller")) activeSession?.markStateDirty();
    },
    { passive: true, capture: true },
  );

  // SPEC-025 3.3: what was up when an Esc started, before anything closed on it.
  let escapeCalm = false;
  let escapeSidebar = false;

  // Window-level shortcuts (declared in editor/keymap.ts).
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") {
        escapeCalm = !hintsBlocked();
        escapeSidebar = !!sidebar?.isOpen();
      }
      // SPEC-015 3.5: Esc in the text closes the find box, unless several places are
      // selected (then the editor first goes back to one selection, SPEC-010).
      if (
        e.key === "Escape" &&
        finder.isOpen() &&
        !finder.hasFocus() &&
        editor.view.hasFocus &&
        editor.view.state.selection.ranges.length < 2 &&
        // SPEC-017 3.4: a suggested word is turned down first.
        !currentSuggestion(editor.view.state) &&
        // SPEC-005 3.5: and the Tab stops of a link end first.
        !linkFieldsActive(editor.view.state)
      ) {
        e.preventDefault();
        e.stopPropagation();
        finder.close();
        return;
      }
      // SPEC-017 3.3: while candidates are shown, Ctrl+Tab does not switch tabs: Ctrl is
      // being used to go through them, and the Tab that follows means "take this one".
      if (e.key === "Tab" && e.ctrlKey && editor.view.hasFocus && suggestionCount(editor.view.state).of > 1) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.shiftKey) acceptSuggestion(editor.view);
        return;
      }
      const shortcut = matchGlobalShortcut(e);
      if (!shortcut) return;
      e.preventDefault();
      e.stopPropagation();
      // SPEC-049 3.5: the picker of recent files stays; Ctrl+O and Ctrl+L do nothing then.
      if (picker?.isOpen() && (shortcut.type === "openFile" || shortcut.type === "linkButton")) return;
      // SPEC-041 3.6: while the window is up only the keys of the palette are heard; they
      // close it and open the palette.
      // SPEC-063 3.1: F4 opens the 정보 window from the other windows as F1 opens the help,
      // and closes it again.
      const overWindows = shortcut.type === "palette" || shortcut.type === "help" || shortcut.type === "about";
      const aboutWasOpen = !!about?.isOpen();
      if (about?.isOpen()) {
        if (!overWindows) return;
        about.close();
      }
      // SPEC-025 3.3: and for the settings window.
      if (settings?.isOpen()) {
        if (!overWindows) return;
        settings.close();
      }
      // SPEC-013 3.3: the same goes for the help; F1 closes it again.
      if (help?.isOpen()) {
        if (!overWindows) return;
        // Another window's key: the help does not go back to the settings window (SPEC-066 3.1).
        if (shortcut.type !== "help") {
          helpFromSettings = false;
          help.close();
        }
      }
      // SPEC-005 3.4: any other window shortcut closes the palette and then does its work.
      if (shortcut.type !== "palette") palette?.close();
      popup?.close();
      picker?.close();
      switch (shortcut.type) {
        case "palette":
          togglePalette(shortcut.system);
          break;
        case "help":
          void toggleHelp();
          break;
        case "about":
          if (!aboutWasOpen) void showAbout("about");
          break;
        case "preview":
          preview?.toggle();
          break;
        case "searchTabs":
          void toggleSearch();
          break;
        case "toggleSplit":
          activeTabs.toggleSplit();
          break;
        case "paneFocus":
          activeTabs.focusSide(shortcut.side);
          break;
        case "nextTab":
          activeTabs.step(1, true);
          break;
        case "prevTab":
          activeTabs.step(-1, true);
          break;
        case "selectTab":
          activeTabs.selectAt(shortcut.index);
          break;
        case "renameTab":
          activeTabs.startRename();
          break;
        case "openFile":
          void activeLinks.open();
          break;
        case "saveNow":
          if (activeTabs.link(activeTabs.activeId())) {
            // SPEC-038 3.2: a linked tab is saved to its file.
            void activeLinks.save();
            activeSession?.markStateDirty();
            void activeSession?.flushAll();
          } else if (activeSession) {
            // SPEC-030 3.3: clean the line-end blanks of this tab first, then save. A tab
            // whose file could not be read is never saved, so it is not changed either.
            const unsaved = loaded?.tabs[activeTabs.activeId()]?.status === "locked";
            const cleaned = unsaved ? 0 : trimTrailingSpace(editor.view);
            activeSession.markStateDirty();
            void activeSession.flushAll().then((ok) => {
              if (ok) {
                toaster.show(cleaned ? `저장됨 · 줄 끝 공백 ${cleaned}줄 정리` : "저장됨", {
                  key: "saved",
                });
              }
            });
          }
          break;
        case "find":
          finder.openFind();
          break;
        case "gotoLine":
          finder.openGoto();
          break;
        case "findNext":
          finder.next();
          break;
        case "findPrev":
          finder.prev();
          break;
        case "locationBack":
        case "locationForward":
          // SPEC-033 3.3: not while a tab name is being edited.
          if (!activeTabs.isRenaming()) {
            activeLocations.go(shortcut.type === "locationBack" ? -1 : 1);
          }
          break;
        case "toggleLock":
          toggleLock();
          break;
        case "linkButton":
          void activeLinks.pressButton();
          break;
        case "highlightMode":
          cycleMode();
          break;
        case "repair":
          repair.toggle();
          break;
        case "toggleOnTop":
          void toggleAlwaysOnTop();
          break;
        case "fontSize": {
          // SPEC-019: at either end of the range further presses do nothing.
          const size =
            shortcut.change === "reset" ? DEFAULT_FONT_SIZE : editor.fontSize() + shortcut.change;
          if (editor.setFontSize(size)) {
            activeSession?.markStateDirty();
            preview?.refresh();
          }
          toaster.show(fontSizeLabel(editor.fontSize()), { key: "fontSize" });
          break;
        }
      }
    },
    { capture: true },
  );

  // SPEC-025 3.3: an Esc nothing else took. It closes the search sidebar first; with nothing
  // up at all it opens the settings window. The editor's own uses of Esc (turning a suggested
  // word down, ending the fields of a link, back to one selection) stop it with preventDefault.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || e.defaultPrevented || e.repeat) return;
    if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey || !escapeCalm) return;
    if (escapeSidebar && sidebar?.isOpen()) {
      e.preventDefault();
      sidebar.close();
      editor.view.focus();
      return;
    }
    const focused = document.activeElement;
    if (!editor.view.hasFocus && focused instanceof HTMLElement && focused.closest("input, textarea, select")) return;
    e.preventDefault();
    void openSettings();
  });

  // SPEC-043 3.3: the shortcut letters shown while Ctrl, Alt or Ctrl+Shift is held. Every
  // place is measured when the hints come up, so tab order and window size need no care.
  const hintsFor = (group: HintGroup): Hint[] => {
    const view = editor.view;
    // SPEC-054: what a chip says when the mouse rests on it. `why`: why it is dim now; `press`:
    // the chip itself runs the function.
    const chipHelp = (title: string, lines: string[], how: string[], why?: string | false, press = false) => ({
      title,
      lines: why ? [...lines, why] : lines,
      how: press && !why ? [...how, "꼬리표를 누르면 실행합니다."] : how,
    });
    const lockedWhy = "잠긴 탭에서는 쓸 수 없습니다.";
    const area = editorHost.getBoundingClientRect();
    const locked = view.state.readOnly;
    // On a button: over its middle.
    const middle = (element: Element) => {
      const box = element.getBoundingClientRect();
      return {
        x: (box.left + box.right) / 2,
        y: (box.top + box.bottom) / 2,
        place: "center" as const,
      };
    };
    // Functions without a button: stacked in the top right of the text, flush with its edge
    // (over the scroll bar).
    let topRight = {
      x: area.right - 2,
      y: area.top + 4,
      place: "corner" as const,
    };
    // Next to the cursor, when it is on the screen: right of it, or left of it near the edge.
    const besideCursor = (chips: Hint["chips"], room: number): Hint[] => {
      const at = view.coordsAtPos(view.state.selection.main.head);
      const scroller = view.scrollDOM.getBoundingClientRect();
      if (!at || at.top < scroller.top || at.bottom > scroller.bottom) return [];
      const fits = at.right + 10 + room <= area.right - 16;
      // The chips in the top right make way when the cursor is up there.
      if (at.top < topRight.y + 40 && at.right + room > area.right - 150)
        topRight = { ...topRight, y: at.bottom + 6 };
      return [
        {
          chips,
          x: fits ? at.right + 10 : at.left - 10,
          y: (at.top + at.bottom) / 2,
          place: fits ? "right" : "left",
        },
      ];
    };

    if (group === "ctrl") {
      const keys = SHORTCUT_HINTS.ctrl;
      const hints: Hint[] = [];
      [...document.querySelectorAll("#tabs .tab")]
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .slice(0, keys.tabs.length)
        .forEach((tab, index) => {
          const box = tab.getBoundingClientRect();
          hints.push({
            chips: [
              {
                key: keys.tabs[index],
                help: chipHelp(`${index + 1}번 탭으로`, [`${index + 1}번째 탭으로 바로 갑니다.`], [`\`Ctrl+${keys.tabs[index]}\`을 누르거나 탭을 누릅니다.`]),
              },
            ],
            x: box.left + 4,
            y: (box.top + box.bottom) / 2,
            place: "right",
          });
        });
      hints.push(
        ...besideCursor(
          [
            {
              key: keys.mark,
              label: cursorLinesAllIn(view.state, "marks") ? "이 줄 하이라이트 해제" : "이 줄 하이라이트",
              help: chipHelp(
                cursorLinesAllIn(view.state, "marks") ? "하이라이트 해제" : "줄 하이라이트",
                ["커서가 있는 줄의 배경을 칠하고 스크롤 바에 눈금을 남깁니다.", "다시 하면 풀립니다."],
                [`\`Ctrl+${keys.mark}\`를 누릅니다.`],
                false,
                true,
              ),
              run: systemActions.mark.run,
            },
            {
              key: keys.pin,
              label: cursorLinesAllIn(view.state, "pins") ? "줄 고정 해제" : "줄 고정",
              help: chipHelp(
                cursorLinesAllIn(view.state, "pins") ? "줄 고정 해제" : "줄 고정",
                ["스크롤해 지나간 줄을 본문 위쪽 띠에 남깁니다.", "다시 하면 풀립니다."],
                [`\`Ctrl+${keys.pin}\`을 누릅니다.`],
                false,
                true,
              ),
              run: systemActions.pin.run,
            },
            // SPEC-047 3.4: Ctrl+PageUp / PageDown, between pinned lines.
            {
              key: keys.pinJump,
              label: "고정 줄 이동",
              dim: pinCount(view.state) === 0,
              help: chipHelp(
                "고정 줄 이동",
                ["고정한 줄 사이를 위아래로 오갑니다."],
                ["`Ctrl+PageUp` 또는 `Ctrl+PageDown`을 누릅니다."],
                pinCount(view.state) === 0 && "고정한 줄이 없어 지금은 쓸 수 없습니다.",
              ),
            },
          ],
          400,
        ),
        {
          chips: [
            {
              key: keys.preview,
              help: chipHelp("미리보기", ["마크다운 미리보기 창을 열고 닫습니다."], [`\`Ctrl+${keys.preview}\`를 누르거나 버튼을 누릅니다.`]),
            },
          ],
          ...middle(previewButton.element),
        },
        {
          chips: [
            {
              key: keys.link,
              dim: locked,
              help: chipHelp(
                "파일 링크",
                ["이 탭을 파일 하나와 연결하거나, 연결한 파일을 다룹니다."],
                [`\`Ctrl+${keys.link}\`을 누르거나 버튼을 누릅니다.`],
                locked && lockedWhy,
              ),
            },
          ],
          ...middle(linkButton.element),
        },
        {
          chips: [
            {
              key: keys.onTop,
              help: chipHelp("항상 맨 위", ["창을 다른 창들 위에 늘 띄워 둡니다.", "다시 하면 풀립니다."], [`\`Ctrl+${keys.onTop}\`를 누르거나 버튼을 누릅니다.`]),
            },
          ],
          ...middle(pinButton.element),
        },
        {
          chips: [
            {
              key: keys.split,
              help: chipHelp(
                splitShown() ? "분할 끄기" : "화면 분할",
                splitShown() ? ["왼쪽 화면의 탭만 남깁니다."] : ["지금 탭을 오른쪽에 하나 더 띄웁니다.", "다시 하면 꺼집니다."],
                [`\`Ctrl+${keys.split}\`를 누르거나 버튼을 누릅니다.`],
              ),
            },
          ],
          ...middle(splitButton.element),
        },
      );
      hints.push({
        chips: [
          {
            key: keys.palette,
            label: "명령창",
            dim: locked,
            help: chipHelp(
              "명령창",
              ["계산, 날짜, 기호를 넣거나 앱의 기능을 이름으로 찾아 실행합니다."],
              [`\`Ctrl+${keys.palette}\`를 누릅니다.`],
              locked && lockedWhy,
              true,
            ),
            run: () => togglePalette(false),
          },
          {
            key: keys.open,
            label: "파일 가져오기",
            dim: locked,
            help: chipHelp(
              "파일 가져오기",
              ["최근에 링크한 파일이나 다른 파일을 골라 이 탭에 링크합니다."],
              [`\`Ctrl+${keys.open}\`를 누릅니다.`],
              locked && lockedWhy,
              true,
            ),
            run: () => void activeLinks.open(),
          },
        ],
        ...topRight,
      });
      return hints;
    }
    if (group === "alt") {
      const keys = SHORTCUT_HINTS.alt;
      return [
        {
          chips: [
            {
              key: keys.wrap,
              label: "줄바꿈",
              help: chipHelp(
                "자동 줄바꿈",
                ["창 너비보다 긴 줄을 다음 줄로 넘겨 보이는 것을 켜고 끕니다."],
                [`\`Alt+${keys.wrap}\`를 누르거나 하단 바의 버튼을 누릅니다.`],
                false,
                true,
              ),
              run: () => editor.toggleLineWrap(),
            },
            {
              key: keys.repair,
              label: "문자 복구",
              dim: locked,
              help: chipHelp(
                "문자 복구",
                ["깨져 보이는 글자를 찾아 원래 글자로 바꿉니다.", "바꾸기 전에 미리 보여 줍니다."],
                [`\`Alt+${keys.repair}\`을 누르거나 하단 바의 버튼을 누릅니다.`],
                locked && lockedWhy,
                true,
              ),
              run: () => repair.toggle(),
            },
          ],
          ...topRight,
        },
        {
          chips: [
            {
              key: keys.lock,
              dim: !tabLockOn,
              help: chipHelp(
                "탭 잠금",
                ["이 탭을 읽기만 할 수 있게 잠그고 풉니다."],
                [`\`Alt+${keys.lock}\`을 누르거나 버튼을 누릅니다.`],
                !tabLockOn && "설정에서 탭 잠금이 꺼져 있습니다.",
              ),
            },
          ],
          ...middle(lockButton.element),
        },
        {
          chips: [
            {
              key: keys.mode,
              help: chipHelp("강조 모드", ["꾸미지 않음, 마크다운, 내 규칙 강조를 차례로 바꿉니다."], [`\`Alt+${keys.mode}\`를 누르거나 버튼을 누릅니다.`]),
            },
          ],
          ...middle(modeButton.element),
        },
      ];
    }
    // Ctrl+Alt: cursors added above and below (SPEC-047), and the keyboard to the other half of
    // a split window (SPEC-012 3.6), dim while the window is not split.
    const keys = SHORTCUT_HINTS.ctrlAlt;
    return besideCursor(
      [
        {
          key: keys.addCursor,
          label: "커서 추가",
          help: chipHelp("커서 추가", ["위나 아래 줄의 같은 자리에 커서를 더합니다."], ["`Ctrl+Alt+↑` 또는 `Ctrl+Alt+↓`를 누릅니다."]),
        },
        {
          key: keys.paneTabs,
          label: "분할 탭 이동",
          dim: !splitShown(),
          help: chipHelp(
            "분할 탭 이동",
            ["나눈 화면의 다른 쪽으로 키보드를 옮깁니다."],
            ["`Ctrl+Alt+←` 또는 `Ctrl+Alt+→`를 누릅니다."],
            !splitShown() && "화면을 나눴을 때만 쓸 수 있습니다.",
            true,
          ),
          run: () => activeTabs.focusSide(activeTabs.split()?.focus === "left" ? "right" : "left"),
        },
      ],
      230,
    );
  };
  // SPEC-044: the ring of actions around the mouse comes and goes with the Ctrl hints.
  const hintsBlocked = () =>
    !!popup?.isOpen() || !!picker?.isOpen() || !!palette?.isOpen() || finder.isOpen() || repair.isOpen() || !!about?.isOpen() || !!help?.isOpen() || !!settings?.isOpen() || activeTabs.isRenaming();
  const helpCard = createHelpCard(editorHost);
  // SPEC-039: a file dragged onto the window. The Rust side answers a drop with its path.
  watchFileDrops({
    card: helpCard,
    state: () =>
      popup?.isOpen() || activeLinks.busy() ? "busy" : activeTabs.isActiveProtected() ? "locked" : "open",
    send: sendToHost,
    // SPEC-012 3.10: the half the file is held over is the one that takes it.
    aim: (x, y) => {
      const side = panes.isSplit() ? panes.sideAt(x, y) : null;
      if (side) activeTabs.focusSide(side);
    },
  });
  if (inTauri) {
    void listen<DroppedMessage>(DROPPED_EVENT, ({ payload }) => {
      if (payload.kind === "file") void activeLinks.openPath(payload.path);
      else toaster.show(dropNotice(payload)!, { warn: true, key: "link", ms: 4000 });
    });
    // SPEC-028 3.3: another program has Win+Shift+N: said once, the rest of the app as usual.
    void invoke<boolean>("hotkey_registered").then((ok) => {
      if (!ok) toaster.show(HOTKEY_TAKEN, { warn: true, key: "hotkey", ms: 6000 });
    });
  }
  createRadialBar({
    host: editorHost,
    card: helpCard,
    // SPEC-021 3.7: not over a path or address that Ctrl has coloured.
    blocked: () => hintsBlocked() || pathHovered(),
    rings: {
      // SPEC-046: the ring of Alt, the link above and the lock below.
      alt: {
        layout: ALT_RING,
        key: "Alt",
        actions: {
          link: {
            title: () => (linkButton.element.dataset.link === "off" ? "파일 링크" : "링크된 파일"),
            detail: () =>
              linkButton.element.dataset.link === "off"
                ? ["탭을 파일과 연동하거나 파일의 글을 가져옵니다.", "할 일을 고르는 창이 뜹니다."]
                : ["다른 파일로 저장하거나 링크를 풉니다.", "할 일을 고르는 창이 뜹니다."],
            run: () => void activeLinks.pressButton(),
          },
          lock: {
            title: () => (editor.view.state.readOnly ? "잠금 풀기" : "탭 잠금"),
            detail: () =>
              !tabLockOn
                ? ["탭 잠금 기능이 꺼져 있습니다.", "본문에서 Esc를 눌러 설정 창에서 켭니다."]
                : editor.view.state.readOnly
                  ? ["이 탭을 다시 고칠 수 있게 합니다."]
                  : ["잠긴 탭은 읽기, 찾기, 복사만 됩니다."],
            // SPEC-025 3.5: dim while tab lock is off; picked, it says why.
            dim: () => !tabLockOn,
            run: () => toggleLock(),
          },
        },
      },
      ctrl: {
        layout: CTRL_RING,
        key: "Ctrl",
        actions: {
          top: {
            title: () => "맨 위로",
            detail: () => ["커서와 화면이 문서의 처음으로 갑니다.", "Alt+←로 떠난 자리에 돌아옵니다."],
            run: () => {
              glideToEdge(editor.view, "top");
              toaster.show("맨 위로 이동했습니다", { key: "radial" });
            },
          },
          bottom: {
            title: () => "맨 아래로",
            detail: () => ["커서와 화면이 문서의 끝으로 갑니다.", "Alt+←로 떠난 자리에 돌아옵니다."],
            run: () => {
              glideToEdge(editor.view, "bottom");
              toaster.show("맨 아래로 이동했습니다", { key: "radial" });
            },
          },
          // SPEC-012 3.2: the same as the split button.
          split: {
            title: () => (splitShown() ? "분할 끄기" : "화면 분할"),
            detail: () =>
              splitShown()
                ? ["왼쪽 화면의 탭만 남깁니다."]
                : ["지금 탭을 오른쪽에 하나 더 띄웁니다.", "같은 글의 두 곳을 나란히 봅니다."],
            run: () => activeTabs.toggleSplit(),
          },
          preview: {
            title: () => (preview?.isOpen() ? "미리보기 닫기" : "미리보기 열기"),
            detail: () =>
              preview?.isOpen()
                ? ["마크다운 미리보기 창을 닫습니다."]
                : ["마크다운 미리보기 창을 이 창 옆에 엽니다."],
            run: () => {
              const wasOpen = preview?.isOpen() ?? false;
              preview?.toggle();
              editor.view.focus();
              toaster.show(wasOpen ? "미리보기를 닫았습니다" : "미리보기를 열었습니다", {
                key: "radial",
              });
            },
          },
        },
      },
    },
  });
  createKeyHints({ hints: hintsFor, blocked: hintsBlocked, card: helpCard });

  // SPEC-045: the mouse resting on one of these buttons brings up what it does.
  const press = (key: string) => [`클릭하거나 \`${key}\`를 누르면 실행합니다.`];
  const lockedNote = () => (editor.view.state.readOnly ? ["잠긴 탭에서는 쓸 수 없습니다."] : []);
  attachInstantHelp({
    card: helpCard,
    blocked: hintsBlocked,
    targets: [
      {
        element: previewButton.element,
        help: () =>
          preview?.isOpen()
            ? {
                title: "미리보기 닫기",
                lines: ["마크다운 미리보기 창을 닫습니다."],
                how: press("Ctrl+'"),
              }
            : {
                title: "미리보기 열기",
                lines: ["마크다운 미리보기 창을 이 창 옆에 엽니다."],
                how: press("Ctrl+'"),
              },
      },
      {
        element: splitButton.element,
        help: () =>
          splitShown()
            ? { title: "분할 끄기", lines: ["왼쪽 화면의 탭만 남깁니다."], how: press("Ctrl+\\") }
            : {
                title: "화면 분할",
                lines: ["지금 탭을 오른쪽에 하나 더 띄웁니다.", "탭을 본문에 끌어다 놓으면 그 탭을 옆에 띄웁니다."],
                how: press("Ctrl+\\"),
              },
      },
      {
        element: modeButton.element,
        help: () => ({
          title: `구문 강조: ${HIGHLIGHT_MODE_LABELS[editor.highlightMode()]}`,
          lines: ["누를 때마다 None → Markdown → Custom 순서로 바뀝니다."],
          how: press("Alt+'"),
        }),
      },
      {
        element: linkButton.element,
        help: () =>
          linkButton.element.dataset.link === "off"
            ? {
                title: "파일 링크",
                lines: [
                  "탭을 파일 하나와 연동합니다.",
                  "링크한 뒤에는 Ctrl+S로 그 파일에 저장합니다.",
                  ...lockedNote(),
                ],
                how: press("Ctrl+L"),
              }
            : {
                title: "링크된 파일",
                lines: ["다른 파일로 링크하거나 링크를 풉니다.", ...lockedNote()],
                how: press("Ctrl+L"),
              },
      },
      {
        element: lockButton.element,
        help: () =>
          !tabLockOn
            ? {
                title: "탭 잠금 (꺼짐)",
                lines: ["탭 잠금 기능이 꺼져 있습니다."],
                how: ["본문에서 `Esc`를 눌러 설정 창의 탭에서 켭니다."],
              }
            : editor.view.state.readOnly
            ? {
                title: "잠금 풀기",
                lines: ["이 탭을 다시 고칠 수 있게 합니다."],
                how: press("Alt+L"),
              }
            : {
                title: "탭 잠금",
                lines: ["잠긴 탭은 읽기, 찾기, 복사만 됩니다."],
                how: press("Alt+L"),
              },
      },
      {
        element: updateButton,
        help: () => ({
          title: "새 버전",
          lines: ["새 버전의 바뀐 내용을 보여 줍니다.", "거기서 바로 업데이트하거나 이 버전을 건너뜁니다."],
          how: ["클릭하면 엽니다."],
        }),
      },
      {
        element: repair.button,
        help: () => ({
          title: "깨진 문자 복구",
          lines: [
            "깨져 보이는 글자를 원래 글자로 되돌립니다.",
            "적용하기 전에 결과를 미리 보여 줍니다.",
            ...lockedNote(),
          ],
          how: press("Alt+R"),
        }),
      },
      {
        element: wrapButton,
        help: () =>
          editor.isLineWrapEnabled()
            ? {
                title: "자동 줄바꿈 끄기",
                lines: ["긴 줄을 한 줄로 두고 옆으로 스크롤합니다."],
                how: press("Alt+Z"),
              }
            : {
                title: "자동 줄바꿈 켜기",
                lines: ["긴 줄을 창 너비에서 접어 보여 줍니다."],
                how: press("Alt+Z"),
              },
      },
    ],
  });

  statusBar.addItem("right", updateButton);
  statusBar.addItem("right", repair.button);
  repair.refresh();
  statusBar.addItem("right", cursorItem);
  statusBar.addItem("right", wrapButton);
  renderCursor(editor.view.state);
  renderWrap(editor.isLineWrapEnabled());
  editor.view.focus();

  if (activeSession) {
    // SPEC-014 3.2: save when the window loses focus or is minimized.
    window.addEventListener("blur", () => void activeSession.flushAll());
    // SPEC-038 3.7: back in front, linked tabs without changes follow their file.
    window.addEventListener("focus", () => void activeLinks.checkOutside());
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void activeSession.flushAll();
    });
  }

  if (!inTauri) return;
  const appWindow = getCurrentWindow();

  if (activeSession) {
    // Finish saving before the window closes. Only a failed save asks for confirmation.
    await appWindow.onCloseRequested(async (event) => {
      event.preventDefault();
      // SPEC-038 3.6: linked tabs with unsaved changes are asked about first.
      if (!(await activeLinks.confirmClose())) return;
      activeSession.markStateDirty();
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000));
      const saved = await Promise.race([activeSession.flushAll(), timeout]);
      if (saved || window.confirm("저장하지 못한 내용이 있습니다. 그래도 닫을까요?")) {
        await preview?.shutdown();
        await appWindow.destroy();
      }
    });
  }

  // SPEC-061 3.4: the update box, loaded when it is first opened.
  let updateBox: UpdatePanel | undefined;
  const loadUpdateBox = async () =>
    (updateBox ??= (await import("./update/updatePanel")).createUpdatePanel(editorHost, () => editor.view.focus()));

  /** Downloads, saves the session and starts the installer; the app ends in `update_install`. */
  const runUpdate = async (found: FoundUpdate) => {
    const box = await loadUpdateBox();
    const fail = (reason: string) => box.showFailure(reason, () => void runUpdate(found));
    // 3.5: a linked tab keeps what was typed only in the window; ask before it is lost.
    if (!(await activeLinks.confirmClose())) return;
    let cancelled = false;
    box.showProgress(found.version, () => {
      cancelled = true;
      void invoke("update_cancel");
      box.close();
    });
    const onProgress = new Channel<{ received: number; total: number | null }>();
    onProgress.onmessage = (progress) => {
      if (!cancelled) box.setProgress(progress.received, progress.total);
    };
    try {
      await invoke("update_download", { onProgress });
    } catch (error) {
      if (cancelled) return;
      console.error("update download failed", error);
      return fail("새 버전을 받지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.");
    }
    if (cancelled) return;
    box.showInstalling(found.version);
    // The session is saved the way a closing window saves it; without it nothing is installed.
    activeSession?.markStateDirty();
    const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000));
    if (activeSession && !(await Promise.race([activeSession.flushAll(), timeout]))) {
      return fail("메모를 저장하지 못해 업데이트를 멈췄습니다.");
    }
    try {
      await preview?.shutdown();
      await invoke("update_install");
    } catch (error) {
      console.error("update install failed", error);
      fail("설치를 시작하지 못했습니다. 받은 파일의 서명이 맞지 않을 수 있습니다.");
    }
  };

  /** After the window is up: what is new since the last version (SPEC-062), then the look for the next one (SPEC-061). */
  const startUpdates = async () => {
    let current: string;
    try {
      current = (await invoke<AppInfo>("app_info")).version;
    } catch (error) {
      console.error("app_info failed", error);
      return;
    }
    const seen = () => {
      if (updateState.lastSeen === current) return;
      updateState.lastSeen = current;
      activeSession?.markStateDirty();
    };
    buildVersion = current;
    const news = planNews(updateState.lastSeen, current, !!loaded?.state);
    if (news.show) (await loadAbout()).showNews(news.after, seen);
    else seen();

    updates = createUpdateController({
      state: updateState,
      current,
      // 3.5: a development run does not look by itself.
      enabled: () => updateCheckOn && !import.meta.env.DEV,
      check: () => invoke<FoundUpdate | null>("update_check"),
      now: () => Date.now(),
      render: (offer) => {
        updateButton.textContent = offer ? `새 버전 ${offer.version}` : "";
        updateButton.classList.toggle("update-hidden", !offer);
        updateButton.setAttribute("aria-hidden", String(!offer));
      },
      notify: (text, warn) => toaster.show(text, { warn, key: "update", ms: warn ? 3000 : 2400 }),
      open: (found) => {
        about?.close();
        void loadUpdateBox().then((box) =>
          box.showOffer(found, current, {
            update: () => void runUpdate(found),
            skip: () => updates?.skip(found.version),
          }),
        );
      },
      changed: () => activeSession?.markStateDirty(),
    });
    updates.start();
  };

  // Applied before the window is shown, so it never appears in the wrong state.
  if (restored.settings.alwaysOnTop) await applyAlwaysOnTop(true);

  // The window is created hidden; show it once the content is in place and painted.
  requestAnimationFrame(() => {
    requestAnimationFrame(async () => {
      await appWindow.show();
      await appWindow.setFocus();
      editor.view.focus();
      // SPEC-001 3.1: open again when it was open the last time. After the main window, so
      // the start is not held up.
      if (restored.settings.preview.open) preview?.toggle();
      void startUpdates();
    });
  });
}

start().catch((error) => {
  console.error(error);
  // Never leave the window hidden if startup fails part-way.
  if (inTauri) void getCurrentWindow().show();
});
