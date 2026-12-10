// SPEC-061: when to look for a new version, what to say about it, and the skipped version.
// No DOM and no Tauri here: main.ts gives the backend, the button of the status bar, the
// toasts and the box. The state object is the one the session saves.
import {
  CHECK_DELAY_MS,
  dueForCheck,
  type FoundUpdate,
  newer,
  offered,
  type UpdateState,
  withParticle,
} from "./updateState";

export interface UpdateControllerOptions {
  /** The object of the session; changed in place, `changed` asks for a save. */
  state: UpdateState;
  /** The version of the build. */
  current: string;
  /** The setting "시작할 때 새 버전 확인". */
  enabled: () => boolean;
  /** Reads latest.json: the newer version, or null when the build is the newest. Rejects when it could not be read. */
  check: () => Promise<FoundUpdate | null>;
  now: () => number;
  /** The status bar button: the version it offers, or null for no button. */
  render: (offer: FoundUpdate | null) => void;
  notify: (text: string, warn?: boolean) => void;
  /** Opens the update box for this version. */
  open: (found: FoundUpdate) => void;
  changed: () => void;
  /** For tests: runs `run` after `ms`. */
  later?: (run: () => void, ms: number) => void;
}

export interface UpdateController {
  /** At the start: shows what is known already and looks again when a day has passed. */
  start(): void;
  /** `> check update` and the button of the 정보 window: looks now and always answers. */
  checkNow(): Promise<void>;
  /** The status bar button: the box of the version on offer. */
  openOffer(): void;
  /** "이 버전 알람 건너뛰기". */
  skip(version: string): void;
  /**
   * SPEC-063 3.5: the refresh button of the settings window. Looks now and says nothing: the
   * window shows the answer itself. False when it could not be read.
   */
  refresh(): Promise<boolean>;
}

export function createUpdateController(options: UpdateControllerOptions): UpdateController {
  const { state, current, render, notify, changed } = options;
  const later = options.later ?? ((run, ms) => void setTimeout(run, ms));
  let looking: Promise<FoundUpdate | null> | undefined;

  /** One look; a second one asked for meanwhile waits for the same answer. */
  const look = () => {
    looking ??= options
      .check()
      .then((found) => {
        // 3.1: only a look that was answered counts as the last look.
        state.checkedAt = options.now();
        state.found = found;
        changed();
        return found;
      })
      .finally(() => {
        looking = undefined;
      });
    return looking;
  };

  const show = () => {
    const offer = offered(state, current);
    render(offer);
    // 3.2: one toast for each version; the button stays until it is taken or skipped.
    if (offer && state.noticed !== offer.version) {
      state.noticed = offer.version;
      changed();
      notify(`새 버전 ${withParticle(offer.version, "이", "가")} 있습니다`);
    }
  };

  return {
    start() {
      // A version found before and installed since is no longer on offer.
      if (state.found && !newer(state, current)) {
        state.found = null;
        changed();
      }
      render(offered(state, current));
      if (!dueForCheck(state, options.now(), options.enabled())) return;
      later(() => {
        // 3.1 4: without the network nothing is said; the next start looks again.
        look().then(show, () => undefined);
      }, CHECK_DELAY_MS);
    },

    async checkNow() {
      let found: FoundUpdate | null;
      try {
        found = await look();
      } catch (error) {
        console.error("update check failed", error);
        notify("업데이트를 확인하지 못했습니다", true);
        return;
      }
      render(offered(state, current));
      // 3.1 5: asked by hand, a skipped version is shown as well.
      if (found) options.open(found);
      else notify(`최신 버전입니다 (${current})`);
    },

    openOffer() {
      const found = newer(state, current);
      if (found) options.open(found);
    },

    async refresh() {
      try {
        await look();
      } catch (error) {
        console.error("update check failed", error);
        return false;
      }
      render(offered(state, current));
      return true;
    },

    skip(version) {
      state.skipped = version;
      changed();
      render(offered(state, current));
      notify(`${withParticle(version, "은", "는")} 다시 알리지 않습니다`);
    },
  };
}
