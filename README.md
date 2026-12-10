# EasyNote

[![빌드](https://github.com/so686so/EasyNote/actions/workflows/ci.yml/badge.svg)](https://github.com/so686so/EasyNote/actions/workflows/ci.yml)
[![커버리지](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/coverage.json)](https://so686so.github.io/EasyNote/)
[![릴리스](https://img.shields.io/github/v/release/so686so/EasyNote)](https://github.com/so686so/EasyNote/releases/latest)
[![마지막 커밋](https://img.shields.io/github/last-commit/so686so/EasyNote)](https://github.com/so686so/EasyNote/commits/main)
[![라이선스](https://img.shields.io/github/license/so686so/EasyNote)](LICENSE)

가볍고, 핵심 기능만 쓰기 편한 마크다운 메모장 데스크톱 앱 (Windows).

고정된 탭 5개가 항상 열려 있고, 내용은 앱이 알아서 보존한다. 켜면 어제 쓰던 그대로다. 설치 파일 약 2.8 MB, 실행부터 창이 뜨기까지 1초 안쪽.

![EasyNote 화면](docs/images/screenshot-main.png)

## 핵심 기능

### 1. 버튼 하나로 항상 맨 위

탭 바 오른쪽의 핀 버튼(또는 `Ctrl+P`)을 누르면 창이 다른 창들 위에 고정된다. 한 번 더 누르면 풀린다. 본문 배경을 비치게 해서 뒤의 화면을 보면서 적을 수도 있다.

다른 프로그램을 쓰다가도 `Win+Shift+N`을 누르면 EasyNote가 앞에 오고 커서가 본문에 있어 바로 적을 수 있다. 다 쓰고 한 번 더 누르면 최소화된다.

![핀 버튼으로 항상 맨 위를 켜고 끄기](docs/images/pin.gif)

### 2. 메모장에는 없는 편집 편의

VS Code에서 손에 익은 편집을 그대로 쓴다. Windows 메모장에서는 안 되는 것들이다.

| 하고 싶은 일 | 방법 |
| --- | --- |
| 줄을 통째로 위아래로 옮기기 | `Alt+↑/↓` |
| 선택 없이 줄 복사, 잘라내기 | `Ctrl+C`, `Ctrl+X` |
| 같은 글자를 하나씩 더 선택해 한꺼번에 고치기 | `Ctrl+D` |
| 여러 곳에 커서를 두고 동시에 쓰기 | `Alt`+클릭 |
| 위아래 줄에 커서를 더해 같은 열을 한꺼번에 고치기 | `Ctrl+Alt+↑/↓` |
| 줄 어디에 있든 아래에 새 줄 열기 | `Ctrl+Enter` |
| 선택한 글을 괄호나 따옴표로 감싸기 | 선택한 채 `(`, `[`, `{`, `"`, `'`, `` ` ``, `*`, `<` |
| 이전에 고치던 자리로 돌아가기 (탭을 넘나든다) | `Alt+←/→` |
| 주소를 웹으로, 경로를 탐색기로 열기 (경로는 괄호·따옴표 안이나 표의 한 칸에 쓴다) | `Ctrl`+클릭 |

`Alt+↑/↓`로 줄 옮기기:

![줄 옮기기](docs/images/move-line.gif)

`Ctrl+D`로 같은 단어를 모두 골라 한꺼번에 고치기:

![Ctrl+D로 여러 곳 고치기](docs/images/ctrl-d.gif)

선택한 채 `(`나 `*`를 쳐서 감싸기:

![선택한 글 감싸기](docs/images/wrap.gif)

### 3. Syntax: 꾸미지 않음 | 마크다운 | 내 규칙

오른쪽 아래 버튼이나 `Alt+'`로 세 가지를 오간다.

| None Syntax | Markdown Syntax | Custom Syntax |
| --- | --- | --- |
| ![None Syntax](docs/images/syntax-none.png) | ![Markdown Syntax](docs/images/syntax-markdown.png) | **준비 중** |
| 아무것도 꾸미지 않는 순수 텍스트 | 제목, 굵게, 목록, 코드, 테이블, `#RRGGBB` 색상 값을 색으로 구별. `` ```python `` 처럼 언어를 적은 코드 블록은 그 언어의 색으로 (18개 언어) | 내가 정한 규칙으로 꾸미는 텍스트. 지금은 자리만 있고 None과 같게 보인다 |

### 4. 마크다운 작성 편의와 미리보기

**테이블을 손으로 맞추지 않는다.** `| 이름 | 설명 |`을 쓰고 `Enter`를 누르면 테이블이 시작된다. `Tab`으로 칸을 옮길 때마다 열 너비가 자동으로 맞춰지고(한글은 두 칸으로 센다), `|`를 치면 열이 늘고, `Enter`로 행이 는다. 명령창(`Ctrl+/`)에서 `table 3 5`라고 쓰면 3열 5줄 표가 바로 들어간다. 엑셀에서 복사한 표는 붙여넣으면 마크다운 테이블이 된다.

![테이블 만들기, 열 늘리기, 자동 정렬](docs/images/table.gif)

**미리보기는 버튼 하나로 열고 닫는다.** 오른쪽 아래 미리보기 버튼(또는 `Ctrl+'`)을 누르면 창 옆에 미리보기가 붙어 뜬다. 쓰는 대로 따라 바뀌고, 본문과 스크롤이 서로 따라간다. 미리보기의 체크박스를 누르면 본문이 바뀐다.

![미리보기 버튼으로 열고 닫기](docs/images/preview.gif)

## 나머지는 도움말 한 곳에서

`F1`을 누르거나 명령창에서 `> help`를 치면 모든 기능과 단축키를 한 화면에서 볼 수 있다. 기능별·단축키별로 묶어 보고, 기능마다 상세 설명과 그 기능만 잘라낸 움직이는 그림이 있다.

![도움말 창: 기능별 트리와 펼친 기능 카드](docs/images/screenshot-help.png)

지금도 외우지 않고 쓸 수 있다. `Ctrl`이나 `Alt`를 누르고 있으면 쓸 수 있는 단축키가 그 기능 자리에 뜨고, 버튼 위에 마우스를 1초 멈추면 그 버튼이 하는 일을 알려 준다.

## 기타 기능 및 편의성

**탭과 저장**

- 고정 탭 5개: `Ctrl+Tab`, `Ctrl+1`~`5`, 휠로 전환. 끌어서 순서 변경, `F2`로 이름 지정
- 세션 자동 보존과 복원, `Ctrl+S` 즉시 저장, 창 위치와 크기 기억
- 파일 링크 (`Ctrl+O`, `Ctrl+L`): 탭을 파일 하나와 연동해 열고 `Ctrl+S`로 그 파일에 저장한다. 옛 메모장 한글(CP949) 파일도 된다. 탐색기에서 파일을 창에 끌어다 놓아도 같은 선택지가 뜬다
- 탭 잠금 (`Alt+L`): 잠긴 탭은 읽기, 찾기, 복사만 된다

**쓰기**

- `Ctrl+B` 굵게, `Ctrl+I` 기울임, `` Ctrl+` `` 인라인 코드, `Alt+C` 체크박스, `Enter`로 목록 이어쓰기
- 단어 제안: 이 탭에 있는 단어의 앞 두 글자를 치면 나머지를 흐리게 보여 주고 `Tab`으로 받는다
- 명령창 (`Ctrl+/`): `table`, `link`, `image`, `now`로 표, 링크, 이미지, 지금 시각 넣기. `(2+3)*4`처럼 쓰면 계산. 한글 상태로 잘못 쳐도(`ㅅ뮤ㅣㄷ`) 찾는다
- 시스템 명령 (`Ctrl+Shift+P` 또는 명령창에서 `>`): 줄 하이라이트, 파일 열기, 미리보기, 강조 모드, 탭 잠금 같은 앱 기능을 이름으로 찾아 실행한다 (`> lock`, `> 잠금`). 목록에 단축키와 지금 상태가 함께 보인다
- 정보와 패치 노트: `F4`, 명령창에서 `> about`, `> show patch log`
- 똑똑한 붙여넣기: 글을 선택한 채 주소를 붙여넣으면 `[글](주소)`. 어디서 복사해 와도 줄바꿈이 원래대로 나뉜다
- 문자 복구 (`Alt+R`): 깨져 보이는 글자(`ì•ˆë…•`, `¾È³ç`)를 미리 보고 되돌린다
- 줄 끝 공백 표시와 `Ctrl+S` 때 정리

**찾기와 이동**

- `Ctrl+F` 찾기와 바꾸기, `Ctrl+G` 줄 이동, 스크롤 바의 일치 위치 눈금, 강조한 곳만 찾기
- 전체 탭 검색 (`Ctrl+Shift+F`): 5개 탭을 한 번에 찾는다
- 줄 하이라이트 (`Ctrl+H`)와 줄 고정 (`Ctrl+M`): 고정한 줄은 스크롤해도 화면 위아래에 남고, `Ctrl+PageUp/PageDown`으로 고정한 줄 사이를 오간다
- 구역 접기: `---`, `===`, `***` 줄로 나눈 구역을 줄 번호 옆 버튼이나 `Ctrl+Shift+[`로 접고 `Ctrl+Shift+]`로 펼친다. 명령창의 `> fold all`, `> unfold all`. 접힌 상태는 탭마다 기억한다
- 원형 행동바: `Ctrl`을 누르고 있으면 마우스 둘레에 도넛 메뉴(맨 위로, 맨 아래로, 미리보기), `Alt`는 파일 링크와 탭 잠금. 조각 위에서 키를 떼면 실행한다

**보기**

- 어두운 테마 하나 (VS Code Dark 계열). 강조색은 보고 있는 탭이 메모면 파랑, 링크면 초록
- `Ctrl++`, `Ctrl+-`, `Ctrl+0` 글자 크기, `Alt+Z` 자동 줄바꿈

찾기 창을 연 모습:

![찾기 창](docs/images/screenshot-find.png)

## 가볍다

기능보다 가벼움이 먼저다. 시작 속도, 메모리, 설치 용량에 예산을 두고 기능을 더할 때마다 잰다.

| 항목 | 예산 | 실측 (2026-12-07) |
| --- | --- | --- |
| 설치 파일 | 10 MB 이하 | **2.99 MiB** (도움말 그림 1.78 MB 포함) |
| 실행부터 창 표시까지 | 1.5초 이하 | **0.75~0.94초** |
| 대기 메모리 (빈 탭) | 150 MB 이하 | **105~117 MB** |
| 초기 번들 (gzip) | 300 KB 이하 | **약 158 KB** |

기술 스택은 Tauri 2 (Rust) + CodeMirror 6 + TypeScript/Vite다. 자세한 내용은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있다.

## 설치와 업데이트

설치 파일은 [Releases](https://github.com/so686so/EasyNote/releases/latest)에서 받는다 (`EasyNote_<버전>_x64-setup.exe`).

- 코드 서명이 아직 없어서, 받은 파일을 처음 실행하면 Windows가 "PC 보호" 화면을 보일 수 있다 (`추가 정보` → `실행`). 정식 1.0 전에 서명 여부를 정한다.
- 한 번 설치하면 새 버전이 나왔을 때 하단 바에 `새 버전` 버튼이 생기고, 버튼 한 번으로 업데이트한다. 건너뛴 버전은 다음 버전이 나올 때까지 다시 알리지 않는다. 업데이트 파일은 앱에 든 공개 키로 서명을 확인한 뒤에만 설치한다.
- 버전은 `Major.Minor.Patch`다. 0.x는 정식 전 버전이고, 바뀐 내용은 [CHANGELOG.md](CHANGELOG.md)와 앱의 `> show patch log`에 있다.

## 앞으로

스펙 목록은 [docs/specs/README.md](docs/specs/README.md)에, 작업 순서는 [handoff.md](handoff.md)에 있다.

- 화면 좌우 2분할 (다음 작업)
- 코드 서명 (정식 1.0 전에 정한다)
- 다른 OS는 요구가 생기면 검토한다

## 소스에서 빌드

**준비**

- Node.js와 npm
- Rust (`winget install Rustlang.Rustup`)
- Microsoft C++ Build Tools의 "C++를 사용한 데스크톱 개발" 워크로드
- Windows 스마트 앱 컨트롤이 켜져 있으면 서명 없는 빌드 산출물이 막힐 수 있다

**빌드**

```powershell
git clone https://github.com/so686so/EasyNote.git
cd EasyNote
npm install
npm run tauri build
```

- 설치 파일: `src-tauri/target/release/bundle/nsis/EasyNote_<버전>_x64-setup.exe`
- 설치 없이 실행: `src-tauri/target/release/easynote.exe`

**개발**

| 목적 | 명령 |
| --- | --- |
| 개발 실행 (코드 수정 시 자동 반영) | `npm run tauri dev` |
| 단위 테스트 (프런트) | `npm test` |
| 단위 테스트 (Rust) | `cargo test` (`src-tauri` 폴더에서) |
| 단위 테스트의 줄 커버리지 | `npm run test:coverage` |
| 프런트만 타입 검사와 빌드 | `npm run build` |
| 확인 대조표 다시 만들기 | `npm run verify:map` |

메모는 `%APPDATA%\com.easynote.app\session`에 저장된다. 개발 실행과 배포 빌드가 같은 폴더를 쓰므로, 실제 메모가 있는 PC에서 시험할 때는 주의한다. 배포 빌드를 자동으로 조작하는 확인은 `tools/verify/run.ps1`을 거치면 메모 폴더를 옮겨 두었다가 되돌린다.

## 개발 방식

스펙 주도 개발(SDD)로 만든다. 스펙을 먼저 쓰고, 승인된 수용 기준만 구현하고, 기준마다 검증 결과를 기록한다. 절차는 [CLAUDE.md](CLAUDE.md)에 있다.

확인은 세 가지로 한다. 단위 테스트는 푸시마다 CI에서 돌고, 화면 시나리오(`tools/verify/`)는 배포 빌드를 실제로 조작해 개발 PC에서 돌리고, 느낌과 모양은 사용자가 본다. 수용 기준마다 무엇이 확인하는지는 [확인 결과 화면](https://so686so.github.io/EasyNote/)과 [docs/VERIFICATION.md](docs/VERIFICATION.md)에 있다.

| 문서 | 내용 |
| --- | --- |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | 요구 사항과 범위 (하는 것 / 하지 않는 것) |
| [docs/specs/README.md](docs/specs/README.md) | 스펙 목록과 상태 |
| [docs/VERIFICATION.md](docs/VERIFICATION.md) | 확인 대조표: 수용 기준마다 무엇이 확인하는가, 남은 확인 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 기술 스택, 구조, 성능 예산 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 주요 결정 기록 |
| [handoff.md](handoff.md) | 작업 인계: 환경, 주의 사항, 현재 상태 |

## 라이선스

[MIT](LICENSE)
