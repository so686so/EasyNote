// SPEC-013: every feature the help shows, in one place. A new or changed feature is one entry
// here (and its picture, src/help/gifs/<id>.gif). docs/FEATURES.md lists the same categories,
// groups and names; a unit test keeps the two in step.
//
// Writing (SPEC-013 3.5): report style, mostly noun endings. `summary` is one phrase; `detail`
// is one sentence per line (a line break between them), or empty when the summary says it all.
// SPEC-066 3.3: a detail may also hold `**bold**` (a heading of a few lines), numbered lines and
// one empty line between groups of lines.
import { SHORTCUT_HINTS } from "../editor/keymap";

const { ctrl, alt } = SHORTCUT_HINTS;

export interface Category {
  name: string;
  groups: string[];
}

/** SPEC-013 3.1: level 1 and 2 of the grouping by function (docs/FEATURES.md). */
export const CATEGORIES: Category[] = [
  { name: "텍스트 편집", groups: ["줄 다루기", "여러 곳 동시 편집", "입력 도움", "붙여넣기와 글자 정리"] },
  { name: "마크다운 작성", groups: ["서식", "테이블", "명령창으로 넣기", "보기"] },
  { name: "찾기와 이동", groups: ["찾기", "위치 이동", "줄 하이라이트와 고정", "구역 접기"] },
  { name: "탭과 메모 보존", groups: ["고정 탭 5개", "자동 보존", "탭 잠금", "화면 분할"] },
  { name: "파일 링크", groups: ["열기", "저장과 해제", "표시"] },
  { name: "창과 화면", groups: ["창", "화면 조절"] },
  { name: "기능 찾기와 안내", groups: ["명령창", "원형 행동바", "화면 안내"] },
];

export interface Feature {
  /** Stable id: the picture is gifs/<id>.gif; other screens point at a feature with it. */
  id: string;
  cat: number;
  group: number;
  name: string;
  /**
   * How it is done. A key combination (`Ctrl+D`), a mouse action (`줄 번호 더블 클릭`), or
   * `명령창 <text>` for what is typed in the palette. Empty: it happens by itself.
   */
  keys: string[];
  summary: string;
  /** One sentence per line; may be empty. */
  detail: string;
}

type Row = [id: string, name: string, keys: string[], summary: string, detail: string];

/** Rows under [category, group]. */
const rows: [number, number, Row[]][] = [
  [0, 0, [
    ["line.newLine", "새 줄 열기", ["Ctrl+Enter", "Ctrl+Shift+Enter"], "커서 줄 아래에 빈 줄 추가 (Shift: 위)", "줄 가운데에서도 줄을 나누지 않음."],
    ["line.move", "줄 옮기기", ["Alt+↑/↓"], "커서 줄(또는 선택한 줄들)을 통째로 위아래 이동", "여러 줄 선택 시 함께 이동."],
    ["line.copy", "줄 복사", ["Alt+Shift+↑/↓"], "커서가 위치한 줄을 위나 아래에 하나 더 복사", "여러 줄 선택 시 함께 복사."],
    ["line.copyWhole", "줄 단위 복사하기", ["Ctrl+C"], "선택이 없으면 커서 줄 전체 복사", ""],
    ["line.cutWhole", "줄 단위 잘라내기", ["Ctrl+X"], "선택이 없으면 커서 줄 전체 잘라내기", ""],
    ["line.gutterSelect", "줄 번호로 여러 줄 선택", ["줄 번호 끌기"], "줄 번호 영역을 위아래로 끌어 여러 줄 선택", "줄 번호 클릭 시 한 줄 선택."],
  ]],
  [0, 1, [
    ["cursor.nextMatch", "같은 글자 더 선택", ["Ctrl+D"], "선택한 글자와 같은 다음 곳을 하나씩 추가 선택", ""],
    ["cursor.altClick", "클릭한 곳에 커서 더하기", ["Alt+클릭"], "Alt를 누른 채 누르는 곳마다 커서 추가", ""],
    ["cursor.addVertical", "위아래 줄에 커서 더하기", [`Ctrl+Alt+${SHORTCUT_HINTS.ctrlAlt.addCursor.replace(" ", "/")}`], "같은 열을 따라 위아래 줄에 커서 추가", "한글·전각 글자는 VS Code처럼 2칸으로 셈.\n줄 끝에서 시작하면 줄 끝끼리 이어짐.\n접힌 구역은 건너뜀."],
    ["cursor.single", "커서를 하나로", ["Esc"], "여러 커서와 여러 선택을 처음 것 하나로 축소", "단어 제안이 떠 있으면 제안 거부가 먼저."],
  ]],
  [0, 2, [
    ["input.suggest", "자동 단어 완성", ["Tab", "Esc"], "이 탭의 단어 앞 두 글자를 치면 나머지를 흐리게 제안", "Tab으로 받고 Esc로 거부.\n자동 완성 후보가 여러 개 있을 시 Ctrl로 순회 가능.\n한글과 영어는 설정 창에서 따로 켜고 끔."],
    ["input.surround", "선택한 글 감싸기", ["( [ { \" ' ` * <"], "글을 선택한 채 괄호나 따옴표를 치면 그 글을 감쌈", ""],
  ]],
  [0, 3, [
    ["paste.table", "표 붙여넣기", ["Ctrl+V"], "엑셀에서 복사한 표를 마크다운 테이블로 붙여넣기", "엑셀이나 구글 시트의 표가 열을 맞춘 테이블로 들어감.\n원하지 않으면 Ctrl+Z 입력 시 변경 없이 복사된 그대로 출력."],
    ["paste.link", "주소를 링크로 붙여넣기", ["Ctrl+V"], "글을 선택한 채 주소를 붙여넣으면 [글](주소)로 변환", "http(s):// 주소일 때만 동작.\n원하지 않으면 Ctrl+Z 입력 시 변경 없이 복사된 그대로 출력."],
    ["text.repair", "깨진 글자 복구", [`Alt+${alt.repair}`, "하단 바 버튼 클릭"], "깨져 보이는 글자(ì•ˆë…•, ¾È³ç)를 원래 글자로 복구", "선택한 글이 있으면 그 안에서, 없으면 현재 탭에서 찾아 미리 표시.\n적용 후 Ctrl+Z로 되돌림.\n?나 �로 바뀐 글자는 복구 불가.\n버튼은 깨진 글자가 있을 때만 하단 바에 보임."],
    ["text.trailingSpace", "줄 끝 공백 정리", [], "줄 끝 공백을 붉게 표시하고 Ctrl+S 때 제거", "두 칸 공백은 마크다운 줄바꿈이라 남김.\n커서가 닿은 공백과 자동 저장 때는 지우지 않음.\nCtrl+Z로 되돌림."],
  ]],
  [1, 0, [
    ["md.bold", "굵게", ["Ctrl+B"], "선택한 글을 **굵게** 감싸거나 풀기", "선택이 없으면 커서 자리에 ** 한 쌍 입력."],
    ["md.italic", "기울임", ["Ctrl+I"], "선택한 글을 *기울임*으로 감싸거나 풀기", "선택이 없으면 커서 자리에 * 한 쌍 입력."],
    ["md.code", "인라인 코드", ["Ctrl+`"], "선택한 글을 `코드`로 감싸거나 풀기", "선택이 없으면 커서 자리에 ` 한 쌍 입력."],
    ["md.checkbox", "체크박스", ["Alt+C"], "줄 머리에 체크박스 추가, 있으면 체크 전환", "여러 줄 선택 시 함께 전환."],
    ["md.listContinue", "목록 이어쓰기", ["Enter", "Shift+Enter", "Tab", "Shift+Tab"], "목록 줄에서 Enter 시 다음 줄에 - , 1. , - [ ] 이어짐", "Tab : 해당 줄에 기호만 있을 때 기호를 들여씀 ( 반대: Shift+Tab )\n기호 없이 줄만 바꾸고 싶을 때는 Shift+Enter"],
  ]],
  [1, 1, [
    ["table.align", "테이블 칸 이동과 정렬", ["Tab", "Shift+Tab"], "표 안에서 Tab으로 칸 이동, 열 너비 자동 정렬", `**표 생성 방법**\n1. |이름|설명| 입력하고 Enter 시 테이블 시작\n2. |||| 처럼 가름선만 입력하고 Enter 해도 빈 테이블 생성\n3. 명령창(Ctrl+${ctrl.palette})에서 table 3 5 명령어로 줄 · 칸 지정해서 생성 가능\n\n**표 내부 이동 방법**\n마지막 셀에서 Tab 시 새 행 추가.\n머리줄 끝에서 | 입력 시 새 열 추가.`],
    ["table.enter", "표 안의 Enter", ["Enter"], "표 안에서 Enter 시 아래에 새 행 추가", "빈 행에서 Enter 시 테이블에서 나감."],
  ]],
  [1, 2, [
    ["palette.table", "표 넣기", ["명령창 table"], "빈 표 넣기", "table 4 3 입력 시 머리 줄을 포함해 4열 3줄 표.\n한글 이름(표, ㅅ뮤ㅣㄷ)으로도 찾음."],
    ["palette.link", "링크 넣기", ["명령창 link"], "[글](주소) 틀 넣기", "넣은 뒤 Tab으로 글 칸과 주소 칸 이동."],
    ["palette.image", "이미지 넣기", ["명령창 image"], "![설명](경로) 틀 넣기", "Tab으로 설명과 경로 칸 이동."],
    ["palette.now", "지금 시각", ["명령창 now", "명령창 date", "명령창 time"], "지금 날짜와 시각 넣기", "now, date, time 모두 같은 항목.\nYYYY-MM-DD HH:mm:SS 형식.\n목록 오른쪽에 넣을 값 미리 표시."],
    ["palette.calc", "계산", ["명령창 (2+3)*4"], "숫자나 (로 시작하면 계산 결과 넣기", "+ - * /와 괄호, 소수 사용 가능.\n↓로 식과 결과를 고르면 (2+3)*4 = 20 입력."],
    ["palette.jamo", "한글 자판으로 친 명령", ["명령창 ㅅ뮤ㅣㄷ"], "한글 상태로 잘못 친 명령도 찾기", "한글로 찾아 없으면 누른 영문 글쇠로 바꿔 다시 찾음.\nㅅ뮤ㅣㄷ는 table.\n한/영 키 전환 불필요."],
  ]],
  [1, 3, [
    ["view.preview", "미리보기", [`Ctrl+${ctrl.preview}`, "미리보기 버튼 클릭"], "마크다운이 그려진 모습을 창 옆에 띄움", "쓰는 대로 따라 바뀌고 본문과 스크롤이 서로 따라감.\n미리보기의 체크박스를 누르면 본문도 바뀜.\n한 번 더 누르면 닫힘."],
    ["view.previewMove", "미리보기 옮기기·넓게 보기", ["미리보기 위 버튼 클릭"], "미리보기를 반대쪽으로 옮기거나 넓게 보기", "다시 누르면 원래대로."],
    ["view.syntaxMode", "강조 모드", [`Alt+${alt.mode}`, "강조 모드 버튼 클릭"], "꾸미지 않음 / 마크다운 / 내 규칙을 차례로 전환", "마크다운은 제목, 굵게, 코드, 링크, 인용, 목록을 색으로 구분.\n모든 탭에 공통."],
    ["view.colorCode", "색상 코드 표시", [], "#RRGGBB 색상 값 앞에 그 색의 작은 사각형 표시", "#00ff00 같은 값을 쓰면 바로 보임.\n마크다운 강조 모드에서만 보임."],
    ["view.codeLanguages", "코드 블록 언어별 강조", [], "``` 뒤에 적은 언어대로 코드 블록 안을 색칠", "JSON, Python, Rust, SQL 등 18개 언어.\n마크다운·내 규칙 강조 모드에서 보임."],
    ["view.customSyntax", "내 규칙 강조 (Custom Syntax)", [`Alt+${alt.mode}`], "줄 머리 기호, 가름선, 체크박스, 괄호 등에 색", "규칙마다 켜기와 색은 설정 창 색상 › Custom Syntax에서.\n강조 모드 버튼의 세 번째 모드."],
  ]],
  [2, 0, [
    ["find.find", "찾기", ["Ctrl+F"], "현재 탭에서 글자 찾기", "일치하는 곳을 모두 칠하고 스크롤 바에 눈금 표시.\nEnter로 다음, Esc로 닫기.\n펼치기 버튼이나 Alt+↓로 바꾸기 칸이 열림."],
    ["find.next", "다음·이전 찾기", ["F3", "Shift+F3"], "다음, 이전 일치로 이동", "찾기 창이 닫혀 있으면 F3으로 다시 열림."],
    ["find.emphasis", "강조만 찾기", ["찾기 창 B 버튼 클릭"], "마크다운 문법으로 굵게(**)·기울임(*)으로 강조한 곳만 찾기", "찾을 글자를 비우면 모든 강조를 차례로, 넣으면 강조 안의 그 글자만.\n목록 기호 *는 찾지 않음."],
    ["find.allTabs", "전체 탭 검색", ["Ctrl+Shift+F"], "5개 탭에서 한 번에 찾기", ""],
  ]],
  [2, 1, [
    ["move.gotoLine", "줄 번호로 이동", ["Ctrl+G"], "줄 번호를 쳐서 그 줄로 이동", "도착한 줄을 잠깐 강조."],
    ["move.history", "이전·다음 위치", ["Alt+←/→"], "방금 있던 위치로 돌아가기 / 다시 앞으로", "찾기, 줄 번호 이동, 탭 전환처럼 멀리(10줄 이상) 옮겨 간 자리를 최대 500개 기억.\n탭을 넘나듦.\n앱을 끄면 기록 사라짐."],
    ["move.pathClick", "경로·주소 열기", ["Ctrl+클릭"], "주소나 경로를 웹이나 탐색기로 열기", "Ctrl을 누르고 올리면 열 수 있는 것은 파란/초록색, 열 수 없는 것은 주황색 표기.\n파일 경로는 **'따옴표', ([괄호]), |표 칸| 안에 있을 때만** 경로로 판단.\n파일은 실행하지 않고 해당 파일의 경로로 이동만."],
  ]],
  [2, 2, [
    ["mark.mark", "줄 하이라이트", [`Ctrl+${ctrl.mark}`, "줄 번호 더블 클릭"], "줄 배경을 칠하고 스크롤 바에 눈금 표시", "다시 하면 풀림.\n여러 줄 선택 시 함께 표시."],
    ["mark.pin", "줄 고정", [`Ctrl+${ctrl.pin}`, "줄 번호 우클릭"], "스크롤해 지나간 고정 줄을 본문 위쪽 띠에 남김", "띠의 줄을 누르면 그 줄로 이동.\n줄 번호 우클릭은 하이라이트·고정 선택지."],
    ["mark.pinJump", "고정 줄 사이 이동", [`Ctrl+${ctrl.pinJump.replace(" ", "/")}`], "고정한 줄 사이 이동", "도착한 줄이 잠깐 깜빡임."],
    ["mark.clear", "하이라이트·고정 모두 지우기", ["명령창 > clear highlights", "명령창 > clear pins"], "이 탭의 하이라이트나 고정을 한 번에 지우기", "다른 탭은 그대로."],
  ]],
  [2, 3, [
    ["fold.section", "구역 접기·펼치기", ["Ctrl+Shift+[", "Ctrl+Shift+]", "줄 번호 옆 버튼 클릭"], "---, ===, *** 줄로 나눈 구역 접기·펼치기", "접힌 상태는 탭마다 기억."],
    ["fold.all", "모두 접기·펼치기", ["명령창 > fold all", "명령창 > unfold all"], "이 탭의 구역을 한꺼번에 접기·펼치기", "접을 구역이 없으면 명령창에서 흐리게 표시."],
  ]],
  [3, 0, [
    ["tab.switch", "탭 전환", ["Ctrl+Tab", "Ctrl+Shift+Tab", `Ctrl+${ctrl.tabs[0]}~${ctrl.tabs[ctrl.tabs.length - 1]}`, "탭 바 위 휠"], "5개 탭 사이 이동", "돌아오면 내용, 커서, 선택, 스크롤 자리가 떠날 때 그대로."],
    ["tab.reorder", "탭 순서 바꾸기", ["탭 끌기"], "탭을 끌어 놓아 자리 바꾸기", "끄는 동안 다른 탭이 비켜 줌.\n탭 바 밖 본문에 놓으면 화면 분할."],
    ["tab.rename", "탭 이름", ["F2"], "탭에 이름 붙이기", "비워 두면 첫 줄이 이름."],
  ]],
  [3, 1, [
    ["save.now", "즉시 저장", ["Ctrl+S"], "지금 탭 바로 저장", "링크된 탭은 파일에 저장."],
    ["view.lineCount", "줄 수와 무거운 메모 경고", [], "하단 바 왼쪽에 지금 탭의 줄 수 표시", "메모 탭이 1만 줄 이상이면 노랑, 1만 5천 줄 이상이면 주황, 2만 줄 이상이면 빨강으로 앱 색이 바뀌고 정리 안내가 뜸.\n링크된 탭은 색이 바뀌지 않음."],
  ]],
  [3, 2, [
    ["tab.lock", "탭 잠금", [`Alt+${alt.lock}`, "자물쇠 버튼 클릭"], "현재 탭 잠그기, 풀기", "잠긴 탭은 읽기, 찾기, 복사만 가능.\n설정 창에서 해당 기능 비활성화 가능."],
  ]],
  [3, 3, [
    ["split.toggle", "화면 분할", [`Ctrl+${ctrl.split}`, "분할 버튼 클릭"], "지금 탭을 좌우 두 화면으로 나눠 보기, 끄기",
      `**분할 탭 생성 방법**\n1. 화면 우측 상단의 탭 분할 버튼(Ctrl+${ctrl.split}) 누르기.\n2. Ctrl 꾹 누를 때 나오는 행동바의 탭 분할 버튼.\n3. 상단 탭 창에서 분할을 원하는 탭을 화면으로 드래그.\n\n분할된 탭은 최소 너비가 존재하며,\n프로그램 크기가 그 이하일 시 탭이 나눠지지 않음.`],
    ["split.drag", "탭을 옆에 띄우기", ["탭을 본문에 끌기"], "탭을 본문에 끌어다 놓아 다른 탭과 나란히 보기",
      ""],
    ["split.focus", "분할 탭 이동", [`Ctrl+Alt+${SHORTCUT_HINTS.ctrlAlt.paneTabs.replace(" ", "/")}`, "화면 클릭"], "두 화면 사이에서 포커스 옮기기",
      "프로그램의 테마 색 및 대부분의 기능 적용은 포커스된 탭을 따름."],
    ["split.resize", "분할 너비 조절", ["가름선 끌기", "가름선 더블 클릭"], "두 화면 사이의 세로선을 끌어 너비 비율 바꾸기",
      "더블 클릭 시 반반으로 복귀.\n분할 탭 최소 너비(240px) 존재."],
  ]],
  [4, 0, [
    ["link.open", "파일 열기", [`Ctrl+${ctrl.open}`], "최근 링크 파일이나 고른 파일을 탭에 링크하거나 내용만 가져오기",
      "링크 연결이나 링크 해제 직후 Ctrl+Z로 이전 상태로 복귀 가능.\n파일 링크 대상 인코딩 : UTF-8, UTF-16, 옛 메모장 한글(CP949)\n파일 링크 용량 제한 : 5MB 이하."],
    ["link.button", "링크 버튼", [`Ctrl+${ctrl.link}`, "링크 버튼 클릭"], "링크 안 된 탭은 네 가지 선택지, 링크된 탭은 링크 메뉴 표시",
      "링크 연결이나 링크 해제 직후 Ctrl+Z로 이전 상태로 복귀 가능.\n링크 팝업창에서 ESC로 기능 동작 취소 가능."],
    ["link.drop", "끌어다 놓아 열기", ["파일 끌어 놓기"], "탐색기의 파일을 창에 놓으면 같은 선택지 표시",
      "파일은 한 번에 하나만 끌어다 놓을 수 있음.\n잠긴 탭에는 끌어다 놓을 수 없음."],
    ["link.choice", "링크해서 열기 / 내용만 가져오기", [], "파일을 열 때 둘 중 하나 선택",
      `파일 열기(Ctrl+${ctrl.open}), 하단 링크 버튼, 파일 끌어 놓기 모두 같은 선택지\n\n**링크해서 열기**\n탭과 파일을 연동하고 해당 탭 색이 초록색으로 바뀜.\n링크된 탭은 자동 저장 없이 Ctrl+S로 수동 저장.\n앱을 다시 켜면 링크는 그대로 유지.\n\n**내용만 가져오기**\n파일의 글만 지금 탭의 커서 자리에 복사해서 삽입.\n해당 탭은 특정 파일과의 연동 없이 계속해서 메모장으로 기능.`],
  ]],
  [4, 1, [
    ["link.save", "파일에 저장", ["Ctrl+S"], "링크된 탭은 Ctrl+S로만 파일에 저장", "자동 저장 없이 수동 저장 필요.\n저장되지 않은 파일은 주황색 링크 아이콘으로 표시."],
    ["link.saveAs", "다른 파일로 저장", ["명령창 > save as"], "지금 내용을 새 파일로 저장하고 그 파일에 링크", "원래 파일은 그대로 남아 있음.\n새로 저장한 파일과 자동으로 링크."],
    ["link.unlink", "링크 해제", ["명령창 > unlink file"], "파일과의 연동을 끊고 메모로 복귀", "저장하지 않은 내용이 있으면 저장하고 해제 / 버리고 해제 중 선택.\n해제 후 탭은 빈 메모 탭으로 초기화.\n파일은 디스크에 그대로 남음.\n해제 직후 Ctrl+Z 시 같은 파일로 다시 링크."],
  ]],
  [4, 2, [
    ["link.mark", "링크 표시", [], "링크된 탭은 초록 모드 색과 사슬 아이콘으로 표시", "탭 바, 하단 바, 버튼이 함께 초록."],
  ]],
  [5, 0, [
    ["window.onTop", "항상 맨 위", [`Ctrl+${ctrl.onTop}`, "핀 버튼 클릭"], "창을 다른 창들 위에 고정", "핀 버튼이 모드 색으로 켜짐.\n한 번 더 누르면 풀림."],
    ["window.globalKey", "어디서든 불러오기", ["Win+Shift+N"], "다른 프로그램 사용 중에 EasyNote를 앞으로 불러옴", "앞에 있을 때 누르면 최소화.\n다른 프로그램이 이 키를 쓰면 시작 때 알림."],
  ]],
  [5, 1, [
    ["view.fontSize", "글자 크기", ["Ctrl++", "Ctrl+-", "Ctrl+0"], "본문 글자 키우기, 줄이기, 되돌리기", "8~32px.\n바뀐 크기를 토스트로 표시.\nCtrl+0 시 기본 사이즈인 14px로 복귀.\n설정 창에서도 바꿈.\n글꼴은 설정 창에서 고름."],
    ["view.wrap", "자동 줄바꿈", [`Alt+${alt.wrap}`], "긴 줄을 창 너비에서 접어 표시", ""],
  ]],
  [6, 0, [
    ["palette.open", "명령창", [`Ctrl+${ctrl.palette}`], "넣기와 계산을 하는 명령창 열기", ""],
    ["palette.system", "시스템 명령", ["Ctrl+Shift+P", "명령창 >"], "앱 기능을 이름으로 찾아 실행", "목록에 단축키와 지금 상태 표시."],
    ["palette.about", "정보·패치 노트", ["F4", "명령창 > about", "명령창 > show patch log"], "버전과 바뀐 것 보기", "업데이트한 뒤 처음 열면 패치 로그를 한 번 띄움."],
    ["palette.update", "업데이트", ["명령창 > check update"], "새 버전을 알리고 버튼 한 번으로 업데이트", "**자동 업데이트 확인**\n앱을 켤 때 하루 한 번까지만 최신 버전 자동 확인.\n새 버전이 나오면 하단 바에 새 버전 버튼 표시.\n\n**자동 업데이트 무시**\n업데이트 항목에서 이 버전 알람 건너뛰기를 누르면 해당 버전 업데이트 알람 무시.\n건너 뛴 버전은 다음 버전 배포가 나올 때까지 알람을 제공하지 않음."],
    ["help.open", "도움말", ["F1", "명령창 > help"], "이 화면 열기", ""],
    ["settings.open", "설정 창", ["Esc", "명령창 > setting"], "글꼴, 글자 크기, 배경 비침, 단어 제안, 탭 잠금 기능, 새 버전 확인, 구문 색 고르기", ""],
  ]],
  [6, 1, [
    ["radial.ctrl", "Ctrl 행동바", ["Ctrl 누르고 있기"], "마우스 둘레에 맨 위로, 화면 분할, 맨 아래로, 미리보기 메뉴 표시", "조각 위에서 Ctrl을 떼면 실행.\n조각을 눌렀다 떼도 실행.\n경로·주소 위에서는 뜨지 않음."],
    ["radial.alt", "Alt 행동바", ["Alt 누르고 있기"], "위쪽 반은 파일 링크, 아래쪽 반은 탭 잠금", "조각 위에서 Alt를 떼면 실행.\n조각을 눌렀다 떼도 실행."],
  ]],
  [6, 2, [
    ["guide.keyHints", "단축키 꼬리표", ["Ctrl 누르고 있기", "Alt 누르고 있기", "Ctrl+Alt 누르고 있기"], "누르고 있는 키로 쓸 수 있는 단축키를 기능 자리에 표시", "꼬리표 위에 마우스를 잠시(0.5s) 올려두면 해당 기능 설명.\n특정 기능은 기능 설명 중 꼬리표 클릭 시 해당 기능 즉시 실행."],
    ["guide.buttonHelp", "버튼 도움말", ["버튼 위 1초 머물기"], "버튼 위에 마우스를 멈추면 그 버튼의 일을 설명", "버튼을 벗어나면 사라짐."],
  ]],
];

/**
 * What a picture has to show beyond the summary (user notes, 2026-12-07). `later`: the picture
 * waits for a coming change of the feature. Read by the capture tool, not shown in the help.
 */
export const SHOTS: Record<string, { note?: string; later?: true }> = {
  "line.move": { note: "한 줄 위아래 이동, 세 줄 위아래 이동을 찍어 이어 붙이기" },
  "table.align": { note: "|이름|설명|, ||||, Ctrl+/ table 3 5로 테이블 만들기 / 칸 이동과 자동 정렬 / 마지막 셀 Tab 새 행 / | 입력 새 열: 모두 찍어 하나로 합치기" },
  "link.mark": { note: "테마 색이 바뀌는 모습" },
};

export const FEATURES: Feature[] = rows.flatMap(([cat, group, list]) =>
  list.map(([id, name, keys, summary, detail]) => ({ id, cat, group, name, keys, summary, detail })),
);

/** SPEC-066 3.3: a detail cut at its `**bold**` stretches, as [words, bold]. */
export function detailParts(detail: string): [string, boolean][] {
  return detail
    .split(/\*\*(.+?)\*\*/)
    .map((words, i): [string, boolean] => [words, i % 2 === 1])
    .filter(([words]) => words !== "");
}

// --- SPEC-013 3.1: the grouping by keys ---

export const KEY_GROUPS = [
  "Ctrl",
  "Ctrl+Shift",
  "Ctrl+Alt",
  "Alt",
  "Alt+Shift",
  "Win",
  "단독 키",
  "마우스",
  "명령창",
  "키 없음 (저절로)",
] as const;
export type KeyGroup = (typeof KEY_GROUPS)[number];

const MOUSE = /클릭|끌기|끌어|휠|머물기/;
export const isMouse = (key: string) => MOUSE.test(key);
export const isPalette = (key: string) => key.startsWith("명령창");

/** The key group a way of doing it belongs to, by how it starts. */
export function keyGroupOf(key: string): KeyGroup {
  if (isMouse(key)) return "마우스";
  if (isPalette(key)) return "명령창";
  if (key.startsWith("Ctrl+Alt")) return "Ctrl+Alt";
  if (key.startsWith("Ctrl+Shift")) return "Ctrl+Shift";
  if (key.startsWith("Ctrl")) return "Ctrl";
  if (key.startsWith("Alt+Shift")) return "Alt+Shift";
  if (key.startsWith("Alt")) return "Alt";
  if (key.startsWith("Win")) return "Win";
  return "단독 키";
}

export function keyGroupsOf(feature: Feature): KeyGroup[] {
  return feature.keys.length ? [...new Set(feature.keys.map(keyGroupOf))] : ["키 없음 (저절로)"];
}

// --- The two trees (level 1 → level 2 → features) ---

export type Axis = "func" | "key";

export interface Branch {
  name: string;
  kids: { name: string; items: Feature[] }[];
}

export function treeOf(axis: Axis, features: Feature[] = FEATURES): Branch[] {
  if (axis === "func") {
    return CATEGORIES.map((c, ci) => ({
      name: c.name,
      kids: c.groups.map((g, gi) => ({ name: g, items: features.filter((f) => f.cat === ci && f.group === gi) })),
    }));
  }
  return KEY_GROUPS.map((group) => ({
    name: group,
    kids: CATEGORIES.map((c, ci) => ({
      name: c.name,
      items: features.filter((f) => f.cat === ci && keyGroupsOf(f).includes(group)),
    })).filter((kid) => kid.items.length > 0),
  })).filter((branch) => branch.kids.length > 0);
}

/** Different features under a level 1 (one feature may be in several of its kids). */
export const countOf = (branch: Branch) => new Set(branch.kids.flatMap((kid) => kid.items.map((f) => f.id))).size;
