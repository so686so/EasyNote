import { describe, expect, it } from "vitest";
import changelog from "../../CHANGELOG.md?raw";
import packageJson from "../../package.json?raw";
import { itemCount, parseChangelog, releasesSince, shownReleases, splitStrong } from "./changelog";

const NL = String.fromCharCode(10);
const lines = (...all: string[]) => all.join(NL);

describe("the change log (SPEC-041)", () => {
  it("reads versions, dates, groups and items, the newest first as written", () => {
    const releases = parseChangelog(
      lines("# 변경 기록", "", "## 0.2.0 (2027-01-05)", "", "### 쓰기", "- 하나", "- 둘", "", "## 0.1.0 (2026-12-04)", "- 처음"),
    );
    expect(releases.map((release) => [release.version, release.date])).toEqual([
      ["0.2.0", "2027-01-05"],
      ["0.1.0", "2026-12-04"],
    ]);
    expect(releases[0].lines).toEqual([
      { kind: "group", text: "쓰기" },
      { kind: "item", text: "하나" },
      { kind: "item", text: "둘" },
    ]);
    expect(releases[1].lines).toEqual([{ kind: "item", text: "처음" }]);
  });

  it("takes a version without a date, and line ends of Windows", () => {
    const [release] = parseChangelog(["## v1.0.0-beta.1", "* 별표도 된다"].join(String.fromCharCode(13, 10)));
    expect([release.version, release.date]).toEqual(["1.0.0-beta.1", ""]);
    expect(release.lines).toEqual([{ kind: "item", text: "별표도 된다" }]);
  });

  it("keeps a line it does not know as plain text, and the rest still shows", () => {
    const releases = parseChangelog(lines("머리말", "## 0.1.0 (2026-12-04)", "그냥 쓴 줄", "## 이상한 제목", "- 항목"));
    expect(releases[0]).toEqual({ version: "", date: "", lines: [{ kind: "text", text: "머리말" }] });
    expect(releases[1].lines).toEqual([
      { kind: "text", text: "그냥 쓴 줄" },
      { kind: "text", text: "## 이상한 제목" },
      { kind: "item", text: "항목" },
    ]);
    expect(parseChangelog("")).toEqual([]);
  });

  it("picks the releases after an update (SPEC-062 AC-1, AC-3, AC-7, AC-8)", () => {
    const releases = parseChangelog(
      lines("## 1.1.0 (예정)", "- 다음", "## 1.0.0 (2027-03-01)", "- 정식", "## 0.3.2 (2027-01-20)", "- 셋", "## 0.3.1 (2027-01-10)", "- 둘", "## 0.3.0 (2027-01-05)", "- 하나"),
    );
    const versions = (after: string | null, current: string) => releasesSince(releases, after, current).map((release) => release.version);
    expect(versions("0.3.0", "0.3.1")).toEqual(["0.3.1"]);
    expect(versions("0.3.0", "0.3.2")).toEqual(["0.3.2", "0.3.1"]);
    // A session from before the feature: the version at hand alone.
    expect(versions(null, "0.3.0")).toEqual(["0.3.0"]);
    // From 0.x into 1.0.0: 1.0.0 alone; the planned 1.1.0 is not out.
    expect(versions("0.3.1", "1.0.0")).toEqual(["1.0.0"]);
    expect(versions("0.3.2", "0.3.2")).toEqual([]);
    expect(versions("0.2.0", "0.2.5")).toEqual([]);
  });

  it("reads the file of the app: the version of the build is in it, every line is known", () => {
    const releases = parseChangelog(changelog);
    const { version } = JSON.parse(packageJson) as { version: string };
    // SPEC-060 3.2: while the next version is planned, its section is on top and the build
    // still has the version before it; a dated top section is the version of the build.
    const numbers = (text: string) => text.split(".").map(Number);
    const [top, built] = [numbers(releases[0].version), numbers(version)];
    const higher = top.findIndex((n, i) => n !== built[i]);
    if (releases[0].date === "예정") expect(higher >= 0 && top[higher] > built[higher]).toBe(true);
    else expect(releases[0].version).toBe(version);
    expect(releases.every((release) => release.version && release.date)).toBe(true);
    // SPEC-066 3.4: the file starts at 1.0.0; the steps before it are in docs/CHANGELOG-0.x.md.
    expect(shownReleases(releases)).toEqual(releases);
  });
});

describe("key features in a line (SPEC-063 3.4)", () => {
  it("takes what stands between two ** as a key feature", () => {
    expect(splitStrong("**F4로 정보 창**을 연다")).toEqual([
      { text: "F4로 정보 창", strong: true },
      { text: "을 연다", strong: false },
    ]);
    expect(splitStrong("앞 **하나** 사이 **둘**")).toEqual([
      { text: "앞 ", strong: false },
      { text: "하나", strong: true },
      { text: " 사이 ", strong: false },
      { text: "둘", strong: true },
    ]);
    expect(splitStrong("표시 없음")).toEqual([{ text: "표시 없음", strong: false }]);
    expect(splitStrong("")).toEqual([]);
  });

  it("leaves a mark without its pair as written", () => {
    expect(splitStrong("2 ** 3은 8")).toEqual([{ text: "2 ** 3은 8", strong: false }]);
    expect(splitStrong("**하나** 그리고 ** 남음")).toEqual([
      { text: "하나", strong: true },
      { text: " 그리고 ** 남음", strong: false },
    ]);
    expect(splitStrong("빈 **** 표시")).toEqual([{ text: "빈 **** 표시", strong: false }]);
  });

  it("counts the items of a release", () => {
    const [release] = parseChangelog("## 0.3.1 (예정)\n### 쓰기\n- 하나\n- 둘\n글");
    expect(itemCount(release)).toBe(2);
  });
});

describe("versions before 1.0.0 (SPEC-066 3.4)", () => {
  it("are not shown: in the patch notes and after an update", () => {
    const all = parseChangelog("## 1.0.1 (2027-03-10)\n- 고침\n## 1.0.0 (2027-03-01)\n글\n- 정식\n## 0.4.0 (2026-12-10)\n- 분할\n## 0.3.1 (2026-12-10)\n- 둘");
    expect(shownReleases(all).map((release) => release.version)).toEqual(["1.0.1", "1.0.0"]);
    // A build before 1.0.0 has nothing to tell after its update.
    expect(releasesSince(shownReleases(all), "0.3.1", "0.4.0")).toEqual([]);
    expect(releasesSince(shownReleases(all), "0.4.0", "1.0.0").map((release) => release.version)).toEqual(["1.0.0"]);
  });

  it("keeps a plain line of a version as text", () => {
    const [release] = parseChangelog("## 1.0.0 (예정)\n**정식** 버전입니다.\n- 하나");
    expect(release.lines).toEqual([
      { kind: "text", text: "**정식** 버전입니다." },
      { kind: "item", text: "하나" },
    ]);
  });
});
