// SPEC-013: every feature the help shows, in one place. A new or changed feature is one entry
// here (and its picture, src/help/gifs/<id>.gif). docs/FEATURES.md lists the same categories,
// groups and names; a unit test keeps the two in step.
//
// Writing (SPEC-013 3.5): report style, mostly noun endings. `summary` is one phrase; `detail`
// is one sentence per line (a line break between them), or empty when the summary says it all.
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
    ["md.listContinue", "목록 이어쓰기", ["Enter", "Shift+Enter", "Tab", "Shift+Tab"], "목록 줄에서 Enter 시 다음 줄에 - , 1. , - [ ] 이어짐", "번호는 하나씩 늘어남.\n빈 항목에서 Enter는 목록 끝, 들여쓴 빈 항목은 한 단계 내어씀.\nShift+Enter는 기호 없이 줄만 바꿈.\n기호만 있는 목록 줄에서 Tab은 줄 전체를 한 단계 들여씀, 글이 있으면 커서 자리에 들여씀.\nShift+Tab은 목록 줄을 한 단계 내어씀."],
  ]],
  [1, 1, [
    ["table.align", "테이블 칸 이동과 정렬", ["Tab", "Shift+Tab"], "표 안에서 Tab으로 칸 이동, 열 너비 자동 정렬", "| 이름 | 설명 |을 쓰고 Enter 시 테이블 시작.\n||||처럼 빈 칸만 써도 시작.\n명령창(Ctrl+/)에서 table 3 5로도 넣음.\nShift+Tab은 이전 칸.\n마지막 셀에서 Tab 시 새 행 추가.\n머리줄 끝에 |를 더 쓰면 새 열 추가."],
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
    ["move.pathClick", "경로·주소 열기", ["Ctrl+클릭"], "주소나 경로를 웹이나 탐색기로 열기", "Ctrl을 누르고 올리면 열 수 있는 것은 파란/초록색, 열 수 없는 것은 주황색 표기.\n파일 경로는 따옴표, 괄호, 표 칸 안에 있을 때만 알아봄.\n누르면 무엇을 할지 고르는 상자가 뜸.\n파일은 실행하지 않고 위치만 표시."],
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
    ["tab.lock", "탭 잠금", [`Alt+${alt.lock}`, "자물쇠 버튼 클릭"], "현재 탭 잠그기, 풀기", "잠긴 탭은 읽기, 찾기, 복사만 가능.\n글을 치면 잠긴 탭이라는 경고가 뜸.\n탭 이름 앞에 모드 색 자물쇠 표시.\n다시 켜도 유지.\n암호 기능은 아님.\n설정 창에서 기능을 끄면 잠긴 탭이 모두 풀리고 자물쇠 버튼이 흐려짐."],
  ]],
  [3, 3, [
    ["split.toggle", "화면 분할", [`Ctrl+${ctrl.split}`, "분할 버튼 클릭"], "지금 탭을 좌우 두 화면으로 나눠 보기, 끄기",
      "분할 버튼은 탭 바 오른쪽, 항상 맨 위 버튼의 왼쪽.\nCtrl 행동바의 분할 조각도 같은 일.\n켜면 같은 탭이 오른쪽에 하나 더 뜨고 포커스가 오른쪽으로 이동.\n한쪽에서 쓴 글은 다른 쪽에 바로 보이고 실행 취소 기록도 하나.\n커서, 선택, 스크롤은 화면마다 따로.\n구역 접기, 줄 하이라이트, 줄 고정은 양쪽이 같음.\n분할에 없는 탭을 고르면 한 화면으로 보이고, 분할의 탭으로 돌아오면 다시 분할.\n끄면 포커스가 있던 화면의 탭만 남음.\n다시 켜도 유지.\n창이 좁으면 나누지 않고 경고가 뜸."],
    ["split.drag", "탭을 옆에 띄우기", ["탭을 본문에 끌기"], "탭을 본문에 끌어다 놓아 다른 탭과 나란히 보기",
      "끄는 동안 놓일 절반에 반투명 영역과 탭 이름이 든 안내 상자 표시.\n오른쪽 절반에 놓으면 그 탭이 오른쪽 화면에 뜸.\n왼쪽 절반에 놓으면 그 탭이 왼쪽 화면에 뜸.\n놓은 쪽 화면에 포커스.\n분할 중에 놓으면 놓은 쪽 화면의 탭이 교체.\n분할에 든 탭은 이름 앞에 분할 표시.\n왼쪽 화면의 탭은 왼쪽이, 오른쪽 화면의 탭은 오른쪽이 채워진 표시.\n같은 탭을 양쪽에 띄우면 속이 빈 표시.\n오른쪽 화면의 탭은 끌어다 놓기로만 교체."],
    ["split.focus", "분할 탭 이동", [`Ctrl+Alt+${SHORTCUT_HINTS.ctrlAlt.paneTabs.replace(" ", "/")}`, "화면 클릭"], "두 화면 사이에서 포커스 옮기기",
      "포커스가 있는 화면의 위쪽에 모드 색 선 표시.\n모드 색, 미리보기, 하단 바, 오른쪽 아래 버튼, 찾기 창, 명령창, Ctrl+S는 포커스가 있는 화면의 탭을 따름.\n탭 바에서 켜진 탭은 포커스가 있는 화면의 탭.\n탭 바, 탭 전환 키, 휠로 다른 쪽 화면의 탭에 가면 포커스만 이동.\n파일을 끌어다 놓으면 놓은 쪽 화면의 탭이 대상."],
    ["split.resize", "분할 너비 조절", ["가름선 끌기", "가름선 더블 클릭"], "두 화면 사이의 세로선을 끌어 너비 비율 바꾸기",
      "더블 클릭 시 반반으로 복귀.\n한쪽은 240px보다 좁아지지 않음.\n비율은 다시 켜도 유지."],
  ]],
  [4, 0, [
    ["link.open", "파일 열기", [`Ctrl+${ctrl.open}`], "최근 링크 파일이나 고른 파일을 탭에 링크하거나 내용만 가져오기",
      "최근 링크한 파일 5개와 고른 파일의 첫 줄들을 보여 주는 선택 창이 먼저 뜸.\n↑/↓나 마우스로 후보를 고르고, 누르거나 Enter로 엶.\n다른 파일 선택하기: 파일 창에서 직접 고름.\n지금 링크된 파일과 없어진 파일은 후보에 없음.\n최근 링크한 파일이 없으면 바로 파일 창이 뜸.\n선택 창, 파일 창, 선택지를 Esc나 바깥 누르기로 닫으면 링크를 취소했습니다 알림.\n파일을 고르면 링크해서 열기 / 내용만 가져오기 중 선택.\n링크해서 열기: 지금 탭과 파일을 연동해 파일 내용을 탭에 표시.\n지금 탭에 메모가 있으면 지울지 한 번 더 물어봄.\n링크 직후 Ctrl+Z 시 링크 전의 메모로 돌아가기 가능.\n내용만 가져오기: 파일의 글을 커서 자리에 넣고, 탭은 메모 그대로 둠.\n가져온 글은 Ctrl+Z 한 번으로 되돌림.\n다른 탭에 이미 링크된 파일은 링크하지 않고 그 탭으로 이동.\nUTF-8, UTF-16, 옛 메모장 한글(CP949) 파일만 열림.\n5 MB를 넘는 파일은 열지 않음."],
    ["link.button", "링크 버튼", [`Ctrl+${ctrl.link}`, "링크 버튼 클릭"], "링크 안 된 탭은 네 가지 선택지, 링크된 탭은 링크 메뉴 표시",
      "링크 안 된 탭: 내용만 가져오기, 링크해서 열기, 내보내고 비우기, 저장하고 링크 중 선택.\n내용만 가져오기: 고른 파일의 글을 커서 자리에 넣음.\n링크해서 열기: 고른 파일과 이 탭을 연동.\n두 가지 모두 Ctrl+O와 같은 최근 링크 파일 선택 창에서 파일을 고름.\n내보내고 비우기: 지금 메모를 새 파일로 저장하고 탭을 비움.\n비운 내용은 Ctrl+Z로 되돌림.\n저장하고 링크: 지금 메모를 새 파일로 저장하고 그 파일과 연동.\n메모가 없으면 내보내고 비우기, 저장하고 링크는 흐리게 표시.\n링크된 탭: 다른 파일로 저장, 링크 해제 중 선택."],
    ["link.drop", "끌어다 놓아 열기", ["파일 끌어 놓기"], "탐색기의 파일을 창에 놓으면 같은 선택지 표시",
      "끄는 동안 본문 위에 놓기 안내 표시.\n놓으면 Ctrl+O와 같은 링크해서 열기 / 내용만 가져오기 선택지 표시.\n내용만 가져오기는 놓은 자리가 아니라 커서 자리에 넣음.\n파일은 한 번에 하나만 놓을 수 있음.\n잠긴 탭에는 놓을 수 없음."],
    ["link.choice", "링크해서 열기 / 내용만 가져오기", [], "파일을 열 때 둘 중 하나 선택",
      "Ctrl+O, 링크 버튼, 파일 끌어 놓기 모두 같은 선택지.\n링크해서 열기: 탭과 파일을 연동하고 탭 색이 초록으로 바뀜.\n링크된 탭은 자동 저장 없이 Ctrl+S로만 파일에 저장.\n앱을 다시 켜면 그 파일을 다시 읽어 표시.\n내용만 가져오기: 파일의 글을 지금 탭의 커서 자리에 한 번 복사해 넣음.\n가져온 뒤 파일과 연결은 없고, 탭은 메모로서 자동 저장."],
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
    ["palette.about", "정보·패치 노트", ["F4", "명령창 > about", "명령창 > show patch log"], "버전과 바뀐 것 보기", "저장소는 주소 복사와 웹으로 열기, 노트 폴더는 경로 복사와 폴더 열기 가능.\n패치 노트는 버전마다 접고 펼 수 있음.\n정보 창에서 연 패치 노트를 닫으면 정보 창으로 돌아옴.\n업데이트한 뒤 처음 켜면 바뀐 내용을 한 번 보임."],
    ["palette.update", "업데이트", ["명령창 > check update"], "새 버전을 알리고 버튼 한 번으로 업데이트", "새 버전이 나오면 하단 바에 새 버전 버튼이 보임.\n버튼을 누르면 바뀐 내용과 함께 지금 업데이트나 이 버전 알람 건너뛰기를 고름.\n건너뛴 버전은 다음 버전이 나올 때까지 알리지 않음.\n업데이트하면 다시 시작하고 탭과 내용은 그대로.\n명령창 > check update와 정보 창의 최신 버전인지 확인은 바로 확인.\n설정 창의 업데이트에서 지금 버전과 최신 버전을 보고 바로 업데이트 가능.\n시작할 때의 확인은 하루 한 번이고 설정 창에서 끌 수 있음."],
    ["help.open", "도움말", ["F1", "명령창 > help"], "이 화면 열기", ""],
    ["settings.open", "설정 창", ["Esc", "명령창 > setting"], "글꼴, 글자 크기, 배경 비침, 단어 제안, 탭 잠금 기능, 새 버전 확인, 구문 색 고르기", "떠 있는 창이나 선택이 없을 때 본문에서 Esc.\n바꾸면 바로 보이고, 확인을 눌러야 저장.\n취소하면 원래대로.\n색상을 고르면 공용 코드 문법, Markdown Syntax, Custom Syntax 상자가 나오고, 상자로 들어가 색과 규칙을 바꿈.\n들어간 화면에서 제목의 색상이나 Backspace로 상자 화면에 복귀."],
  ]],
  [6, 1, [
    ["radial.ctrl", "Ctrl 행동바", ["Ctrl 누르고 있기"], "마우스 둘레에 맨 위로, 화면 분할, 맨 아래로, 미리보기 메뉴 표시", "조각 위에서 Ctrl을 떼면 실행.\n조각을 눌렀다 떼도 실행.\n경로·주소 위에서는 뜨지 않음."],
    ["radial.alt", "Alt 행동바", ["Alt 누르고 있기"], "위쪽 반은 파일 링크, 아래쪽 반은 탭 잠금", "조각 위에서 Alt를 떼면 실행.\n조각을 눌렀다 떼도 실행."],
  ]],
  [6, 2, [
    ["guide.keyHints", "단축키 꼬리표", ["Ctrl 누르고 있기", "Alt 누르고 있기", "Ctrl+Alt 누르고 있기"], "누르고 있는 키로 쓸 수 있는 단축키를 기능 자리에 표시", "꼬리표 위에 마우스를 0.5초 두면 그 기능을 설명.\n줄 하이라이트, 줄 고정, 명령창, 파일 가져오기, 줄바꿈, 문자 복구, 분할 탭 이동 꼬리표는 그 뒤 누르면 실행.\n분할 탭 이동 꼬리표는 화면을 나눴을 때만 또렷함."],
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
