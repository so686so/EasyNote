// SPEC-031 3.3: what is said when something is tried on a locked tab.
import type { Toaster } from "../toast/toast";

const HOW_TO_UNLOCK = "해제하려면 우측 하단의 잠금 버튼을 클릭하세요";

export function showProtectedNotice(toaster: Toaster, kind: "edit" | "cut" = "edit"): void {
  const first =
    kind === "cut" ? "잠금 탭은 잘라낼 수 없습니다" : "잠긴 탭입니다";
  // One shared toast: holding a key down does not stack or flicker.
  toaster.show(`${first}\n${HOW_TO_UNLOCK}`, { ms: 3200, warn: true, key: "protected" });
}
