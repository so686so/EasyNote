import { describe, expect, it } from "vitest";
import featureMap from "../../docs/FEATURES.md?raw";
import shotPlan from "../../docs/HELP-SHOTS.md?raw";
import { SHORTCUT_HINTS } from "../editor/keymap";
import { SYSTEM_COMMANDS } from "../palette/system";
import { CATEGORIES, copyText, countOf, FEATURES, keyGroupOf, keyGroupsOf, SHOTS, treeOf } from "./features";
import sizes from "./gifs/sizes.json";

const allKeys = new Set(FEATURES.flatMap((f) => f.keys));
const gifFiles = Object.keys(import.meta.glob("./gifs/*.gif")).map((path) => path.replace(/^\.\/gifs\/|\.gif$/g, ""));

describe("the list of features (SPEC-013 3.7)", () => {
  it("gives every feature its own id, a place and a summary; a detail is one sentence a line", () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FEATURES) {
      expect(CATEGORIES[f.cat]?.groups[f.group], f.id).toBeDefined();
      expect(f.summary.length, f.id).toBeGreaterThan(0);
      if (f.detail) for (const line of f.detail.split("\n")) expect(line, f.id).toMatch(/^\S.*\.$/);
    }
    for (const id of Object.keys(SHOTS)) expect(ids, id).toContain(id);
  });

  it("matches docs/FEATURES.md: the same categories, groups and names in the same order", () => {
    const fromDoc: string[] = [];
    for (const line of featureMap.split(/\r?\n/)) {
      const cat = /^## \d+\. (.+?)(?: \(.*\))?$/.exec(line);
      const group = /^### \d+\.\d+ (.+)$/.exec(line);
      const item = /^- (.+?)(?::| \(저절로\)|$)/.exec(line);
      if (cat) fromDoc.push(`# ${cat[1]}`);
      else if (group) fromDoc.push(`## ${group[1]}`);
      else if (item && fromDoc.length) fromDoc.push(item[1]);
    }
    const fromList: string[] = [];
    CATEGORIES.forEach((c, ci) => {
      fromList.push(`# ${c.name}`);
      c.groups.forEach((g, gi) => {
        fromList.push(`## ${g}`);
        for (const f of FEATURES.filter((x) => x.cat === ci && x.group === gi)) fromList.push(f.name);
      });
    });
    expect(fromDoc).toEqual(fromList);
  });

  it("shows the keys the app declares: every system command shortcut and shortcut hint", () => {
    for (const command of SYSTEM_COMMANDS) {
      if ("shortcut" in command) expect(allKeys, command.id).toContain(command.shortcut);
    }
    const { ctrl, alt } = SHORTCUT_HINTS;
    for (const [name, key] of Object.entries(ctrl)) {
      if (typeof key === "string" && key.length === 1) expect(allKeys, `ctrl.${name}`).toContain(`Ctrl+${key}`);
    }
    for (const [name, key] of Object.entries(alt)) expect(allKeys, `alt.${name}`).toContain(`Alt+${key}`);
  });

  it("knows the size of every picture it has, and only pictures of known features", () => {
    const ids = new Set(FEATURES.map((f) => f.id));
    for (const name of gifFiles) {
      expect(ids, name).toContain(name);
      expect(sizes, name).toHaveProperty(name);
    }
    for (const name of Object.keys(sizes)) expect(gifFiles, name).toContain(name);
    // SPEC-013 3.4: every feature gets a picture. Until they are all taken (step 2 of the
    // work), the ones missing are only listed.
    const missing = FEATURES.filter((f) => !gifFiles.includes(f.id)).map((f) => f.id);
    if (missing.length) console.warn(`help pictures still missing: ${missing.length} of ${FEATURES.length}`);
  });
});

describe("the two groupings (SPEC-013 3.1)", () => {
  it("puts a way of doing it under the key group it starts with", () => {
    expect(keyGroupOf("Ctrl+D")).toBe("Ctrl");
    expect(keyGroupOf("Ctrl+Shift+F")).toBe("Ctrl+Shift");
    expect(keyGroupOf("Ctrl+Alt+↑/↓")).toBe("Ctrl+Alt");
    expect(keyGroupOf("Alt+Shift+↑/↓")).toBe("Alt+Shift");
    expect(keyGroupOf("Alt+클릭")).toBe("마우스");
    expect(keyGroupOf("Ctrl+클릭")).toBe("마우스");
    expect(keyGroupOf("명령창 > fold all")).toBe("명령창");
    expect(keyGroupOf("Shift+Tab")).toBe("단독 키");
    expect(keyGroupOf("Win+Shift+N")).toBe("Win");
    expect(keyGroupOf("Ctrl 누르고 있기")).toBe("Ctrl");
  });

  it("puts a feature with keys of several groups under each, and one without keys apart", () => {
    const mark = FEATURES.find((f) => f.id === "mark.mark")!;
    expect(keyGroupsOf(mark)).toEqual(["Ctrl", "마우스"]);
    expect(keyGroupsOf(FEATURES.find((f) => f.id === "text.trailingSpace")!)).toEqual(["키 없음 (저절로)"]);
  });

  it("counts each feature once at level 1, though it may sit in several kids", () => {
    const byFunction = treeOf("func");
    expect(byFunction.map((b) => b.name)).toEqual(CATEGORIES.map((c) => c.name));
    expect(byFunction.reduce((sum, b) => sum + countOf(b), 0)).toBe(FEATURES.length);
    const byKey = treeOf("key");
    expect(byKey[0].name).toBe("Ctrl");
    for (const branch of byKey) {
      expect(branch.kids.every((kid) => kid.items.length > 0)).toBe(true);
      expect(countOf(branch)).toBeLessThanOrEqual(branch.kids.reduce((sum, kid) => sum + kid.items.length, 0));
    }
    // Every feature can be found by its keys.
    const reached = new Set(byKey.flatMap((b) => b.kids.flatMap((k) => k.items.map((f) => f.id))));
    expect(reached.size).toBe(FEATURES.length);
  });
});

describe("the capture plan docs/HELP-SHOTS.md (SPEC-013 3.7)", () => {
  it("defines one picture for every feature, except the ones put off for later", () => {
    const planned = [...shotPlan.matchAll(/^#### ([a-z]+\.[A-Za-z]+) — /gm)].map((m) => m[1]);
    expect(new Set(planned).size, "an id is defined twice").toBe(planned.length);
    const wanted = FEATURES.map((f) => f.id).filter((id) => !SHOTS[id]?.later);
    expect([...planned].sort()).toEqual([...wanted].sort());
  });
});

describe("copying a card (SPEC-013 3.6, temporary)", () => {
  it("writes the id, place, keys, texts and key groups, and only the name of the picture", () => {
    const text = copyText(FEATURES.find((f) => f.id === "line.newLine")!);
    expect(text.split("\n")).toEqual([
      "[line.newLine] 텍스트 편집 › 줄 다루기",
      "새 줄 열기 — Ctrl+Enter, Ctrl+Shift+Enter",
      "요약: 커서 줄 아래에 빈 줄 추가 (Shift: 위)",
      "상세: 줄 가운데에서도 줄을 나누지 않음.",
      "단축키 묶음: Ctrl, Ctrl+Shift",
      "그림: line.newLine.gif",
    ]);
  });
});
