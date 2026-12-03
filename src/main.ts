import "./theme.css";
import type { EditorState } from "@codemirror/state";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { createEditor } from "./editor/editor";
import { DEFAULT_FONT_SIZE, fontSizeLabel } from "./editor/fontSize";
import { highlightModeNotice, nextHighlightMode } from "./editor/highlightMode";
import { matchGlobalShortcut } from "./editor/keymap";
import { protectGuard } from "./editor/protect";
import { scrollMarks, selectionMarkSources } from "./editor/scrollMarks";
import { trimTrailingSpace } from "./editor/trailingSpace";
import { createSession, type Session } from "./session/session";
import {
  defaultSessionState,
  parseSessionState,
  SESSION_VERSION,
  type SessionState,
} from "./session/sessionState";
import { blockWebviewDefaults } from "./shell/blockDefaults";
import { createLockButton } from "./shell/lockButton";
import { createModeButton } from "./shell/modeButton";
import { createPinButton } from "./shell/pinButton";
import { showProtectedNotice } from "./shell/protectedNotice";
import { charCount, formatCursor } from "./statusbar/cursorText";
import { createStatusBar } from "./statusbar/statusbar";
import { TAB_COUNT } from "./tabs/tabNames";
import { createFindPanel } from "./find/findPanel";
import { createLocationNav, type LocationNav } from "./history/locationNav";
import { createTabs, type Tabs } from "./tabs/tabs";
import { createToaster } from "./toast/toast";

// Dev builds keep reload and devtools available.
if (import.meta.env.PROD) blockWebviewDefaults();

const inTauri = "__TAURI_INTERNALS__" in window;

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

  const statusBar = createStatusBar(document.getElementById("statusbar")!);
  const toaster = createToaster();

  const cursorItem = document.createElement("span");
  const wrapButton = document.createElement("button");
  wrapButton.type = "button";
  wrapButton.title = "자동 줄바꿈 켜기/끄기 (Alt+Z)";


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

  const renderWrap = (enabled: boolean) => {
    wrapButton.textContent = enabled ? "줄바꿈 켬" : "줄바꿈 끔";
  };

  const editorHost = document.getElementById("editor")!;
  const finder = createFindPanel(editorHost, toaster);

  const editor = createEditor({
    parent: editorHost,
    extensions: [
      finder.extension,
      scrollMarks([...selectionMarkSources(finder.isSearching), finder.marks]),
      // SPEC-031 3.3: say why nothing happened on a locked tab.
      protectGuard((kind) => showProtectedNotice(toaster, kind)),
    ],
    lineWrap: restored.settings.lineWrap,
    fontSize: restored.settings.fontSize,
    highlightMode: restored.settings.highlightMode,
    onUpdate: (update) => {
      if (!tabs) return;
      locations?.onUpdate(update);
      if (update.docChanged || update.selectionSet) renderCursor(update.state);
      if (update.docChanged) {
        tabs.refreshActivePreview();
        session?.markTabDirty(tabs.activeId() + 1);
      }
      // The cursor position is part of the saved state.
      if (update.docChanged || update.selectionSet) session?.markStateDirty();
    },
    onLineWrapChange: (enabled) => {
      renderWrap(enabled);
      session?.markStateDirty();
    },
  });

  finder.attach(editor.view);

  // SPEC-031: lock button over the bottom right of the text.
  const lockButton = createLockButton(() => toggleLock());
  // SPEC-004 3.2: highlight mode button to its left; each press moves to the next mode.
  const modeButton = createModeButton(() => {
    const mode = nextHighlightMode(editor.highlightMode());
    editor.setHighlightMode(mode);
    modeButton.set(mode);
    toaster.show(highlightModeNotice(mode), { key: "highlightMode" });
    session?.markStateDirty();
    editor.view.focus();
  });
  modeButton.set(editor.highlightMode());
  editorHost.append(modeButton.element, lockButton.element);

  tabs = createTabs({
    bar: document.getElementById("tabs")!,
    editor,
    initial: restored.tabs.map((tab, index) => ({
      content: loaded?.tabs[index]?.content ?? "",
      customName: tab.name,
      cursor: tab.cursor,
      scrollLine: tab.scrollLine,
      protected: tab.protected,
    })),
    initialActive: restored.activeTab - 1,
    initialOrder: restored.order.map((id) => id - 1),
    onSwitch: (from) => {
      renderCursor(editor.view.state);
      // SPEC-015 3.1: an open find box searches the tab that is now shown.
      finder.refresh();
      locations?.onSwitch();
      lockButton.set(editor.isProtected());
      // SPEC-014 3.2: the tab being left is saved right away.
      void session?.flushTab(from + 1);
      session?.markStateDirty();
    },
    onRename: () => session?.markStateDirty(),
    onReorder: () => session?.markStateDirty(),
  });
  const activeTabs = tabs;
  lockButton.set(activeTabs.isActiveProtected());

  const toggleLock = () => {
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

  // SPEC-033: Alt+Left / Alt+Right through the places the cursor has been.
  locations = createLocationNav({
    view: editor.view,
    toaster,
    activeTab: () => activeTabs.activeId(),
    selectTab: (id) => activeTabs.select(id),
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
      toaster.show(alwaysOnTop ? "항상 맨 위 켬" : "항상 맨 위 끔", { key: "onTop" });
      session?.markStateDirty();
    } else {
      toaster.show("적용하지 못했습니다", { warn: true });
    }
  };
  const pinButton = createPinButton(() => void toggleAlwaysOnTop());
  document.getElementById("tabbar")!.append(pinButton.element);

  const collectState = (): SessionState => ({
    version: SESSION_VERSION,
    activeTab: activeTabs.activeId() + 1,
    order: activeTabs.order().map((id) => id + 1),
    tabs: activeTabs.snapshot().map((tab, index) => ({
      id: index + 1,
      name: tab.customName,
      cursor: tab.cursor,
      scrollLine: tab.scrollLine,
      protected: tab.protected,
    })),
    settings: {
      lineWrap: editor.isLineWrapEnabled(),
      fontSize: editor.fontSize(),
      alwaysOnTop,
      highlightMode: editor.highlightMode(),
    },
  });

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
      getTabContent: (id) => activeTabs.content(id - 1),
      getState: collectState,
      onFailureChange: (message) => {
        if (message !== null) {
          statusBar.setError("저장 실패 — 내용은 화면에 그대로 있습니다. 다시 시도하는 중", message);
        } else {
          statusBar.setError(lockedNote, loaded.dir);
        }
      },
    });
    if (lockedNote) statusBar.setError(lockedNote, loaded.dir);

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

  wrapButton.addEventListener("click", () => {
    editor.toggleLineWrap();
    editor.view.focus();
  });

  // Scrolling changes the saved scroll position.
  editor.view.scrollDOM.addEventListener("scroll", () => activeSession?.markStateDirty(), {
    passive: true,
  });

  // Window-level shortcuts (declared in editor/keymap.ts).
  window.addEventListener(
    "keydown",
    (e) => {
      // SPEC-015 3.5: Esc in the text closes the find box, unless several places are
      // selected (then the editor first goes back to one selection, SPEC-010).
      if (
        e.key === "Escape" &&
        finder.isOpen() &&
        !finder.hasFocus() &&
        editor.view.hasFocus &&
        editor.view.state.selection.ranges.length < 2
      ) {
        e.preventDefault();
        e.stopPropagation();
        finder.close();
        return;
      }
      const shortcut = matchGlobalShortcut(e);
      if (!shortcut) return;
      e.preventDefault();
      e.stopPropagation();
      switch (shortcut.type) {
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
        case "saveNow":
          if (activeSession) {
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
        case "replace":
          finder.openReplace();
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
        case "toggleOnTop":
          void toggleAlwaysOnTop();
          break;
        case "fontSize": {
          // SPEC-019: at either end of the range further presses do nothing.
          const size =
            shortcut.change === "reset" ? DEFAULT_FONT_SIZE : editor.fontSize() + shortcut.change;
          if (editor.setFontSize(size)) activeSession?.markStateDirty();
          toaster.show(fontSizeLabel(editor.fontSize()), { key: "fontSize" });
          break;
        }
      }
    },
    { capture: true },
  );

  statusBar.addItem("right", cursorItem);
  statusBar.addItem("right", wrapButton);
  renderCursor(editor.view.state);
  renderWrap(editor.isLineWrapEnabled());
  editor.view.focus();

  if (activeSession) {
    // SPEC-014 3.2: save when the window loses focus or is minimized.
    window.addEventListener("blur", () => void activeSession.flushAll());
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
      activeSession.markStateDirty();
      const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000));
      const saved = await Promise.race([activeSession.flushAll(), timeout]);
      if (saved || window.confirm("저장하지 못한 내용이 있습니다. 그래도 닫을까요?")) {
        await appWindow.destroy();
      }
    });
  }

  // Applied before the window is shown, so it never appears in the wrong state.
  if (restored.settings.alwaysOnTop) await applyAlwaysOnTop(true);

  // The window is created hidden; show it once the content is in place and painted.
  requestAnimationFrame(() => {
    requestAnimationFrame(async () => {
      await appWindow.show();
      await appWindow.setFocus();
      editor.view.focus();
    });
  });
}

start().catch((error) => {
  console.error(error);
  // Never leave the window hidden if startup fails part-way.
  if (inTauri) void getCurrentWindow().show();
});
