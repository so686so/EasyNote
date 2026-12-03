# LucidNote

가볍고, 핵심 기능만 쓰기 편한 마크다운 메모장 데스크톱 앱 (Windows).

파일을 열거나 저장하지 않는다. 고정된 탭 5개가 항상 열려 있고, 내용은 앱이 알아서 보존한다. 켜면 어제 쓰던 그대로다.

![LucidNote 화면](docs/images/screenshot-main.png)

찾기 창을 연 모습:

![찾기 창](docs/images/screenshot-find.png)

## 원칙

1. **가벼움**: 시작 속도, 메모리, 설치 용량이 기능 추가보다 우선한다.
2. **핵심 기능만, 쓰기 편하게**: 기능 수를 늘리지 않는다.

| 항목 | 목표 | 실측 (2026-12-03) |
| --- | --- | --- |
| 설치 파일 | 10 MB 이하 | 1.21 MB |
| 실행부터 창 표시까지 | 1.5초 이하 | 0.8~1.0초 |
| 초기 번들 (gzip) | 300 KB 이하 | 약 137 KB |

기술 스택은 Tauri 2 (Rust) + CodeMirror 6 + TypeScript/Vite다. 자세한 내용은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있다.

## 구현된 기능

**탭과 저장**

- 고정 탭 5개. `Ctrl+Tab`, `Ctrl+1`~`5`, 탭 바 위에서 휠로 전환
- 탭을 끌어다 놓아 순서 변경, `F2`로 탭 이름 지정 (기본은 내용 첫머리)
- 세션 자동 보존과 복원, `Ctrl+S` 즉시 저장, 저장 실패 시 하단 바 경고
- 탭 잠금 (`Ctrl+L` 또는 오른쪽 아래 자물쇠 버튼): 잠긴 탭은 읽기, 찾기, 복사만 된다
- 창 위치와 크기 기억

**편집**

- 줄 편집: `Ctrl+Enter` 아래에 새 줄, `Alt+↑/↓` 줄 이동, 선택 없는 `Ctrl+C` / `Ctrl+X`는 줄 단위
- `Ctrl+D` 같은 글자 추가 선택, `Alt`+클릭 커서 추가, 줄 번호 끌기로 줄 선택
- 마크다운 감싸기: `Ctrl+B` 굵게, `Ctrl+I` 기울임, `` Ctrl+` `` 인라인 코드. 선택한 채 `*`, `` ` ``, `"`, `'`, `(`, `[`, `{`, `<`를 치면 감싼다
- `Alt+C` 체크박스 토글, `Enter`로 목록 이어쓰기
- 줄 끝 공백 표시와 `Ctrl+S` 때 정리
- 붙여넣은 글의 줄바꿈 자동 정리 (Windows, Mac, 웹, Word 어디서 복사해 와도 줄이 원래대로 나뉜다)
- 테이블: `Tab` / `Shift+Tab`으로 칸을 옮기면 열 너비가 맞춰진다 (한글은 두 칸). `| 이름 | 설명 |` 뒤 `Enter`로 테이블 시작, `Enter`로 새 행
- 단어 제안: 이 탭에 있는 단어의 앞 두 글자를 치면 나머지를 흐린 글자로 보여 준다 (대소문자 무관). `Tab`으로 받고 `Esc`로 거부한다. 후보가 여럿이면 `1/3`처럼 알려 주고 `Ctrl` 키로 넘겨 본다
- 명령 팔레트 (`Ctrl+/`): `table`, `link`, `image`, `now`(한글 이름도 된다)로 표, 링크, 이미지, 지금 시각을 넣는다. `table 3 5`는 3열 5줄 표. 링크와 이미지는 `Tab`으로 글 칸과 주소 칸을 오간다
- 팔레트 계산: `(2+3)*4`처럼 숫자나 괄호로 시작하면 계산해서 결과를 넣는다
- 한/영 상관없이 찾기: 한글 상태에서 `table`을 쳐 `ㅅ뮤ㅣㄷ`이 돼도 표를 찾는다
- 테이블 칸 안내: 칸마다 `Tab`, `Enter`, `|`가 하는 일을 커서 위에 반투명하게 알려 준다. 머리 줄에서도 `|`로 열을 늘릴 수 있다
- 똑똑한 붙여넣기: 엑셀 표 → 마크다운 테이블, 글을 선택한 채 주소 → `[글](주소)`. `Ctrl+Z` 한 번이면 그대로 붙여넣은 모습으로 돌아간다
- 하단 바 `문자 복구`: 깨져 보이는 글자(`ì•ˆë…•`, `¾È³ç`)를 미리 보고 원래 글자로 되돌리기

**찾기와 이동**

- `Ctrl+F` 찾기, `Ctrl+H` 바꾸기, `Ctrl+G` 줄 번호로 이동
- 스크롤 바 위의 일치 위치 눈금
- 찾기 창의 `B` 버튼: 굵게·기울임으로 강조한 곳만 찾기 (목록 기호 `*`는 찾지 않는다)
- `Alt+←/→` 이전/다음 편집 위치로 이동 (탭을 넘나든다)

**보기**

- 어두운 테마 하나 (VS Code Dark 계열)
- 마크다운 구문 강조와 `#RRGGBB` 색상 값 표시. 오른쪽 아래 버튼으로 `None Syntax` / `Markdown Syntax` / `Custom Syntax` 전환 (Custom은 자리만 있다)
- `Ctrl++`, `Ctrl+-`, `Ctrl+0` 글자 크기
- 항상 맨 위 (탭 바 오른쪽 핀 버튼), 본문 배경 비침, `Alt+Z` 자동 줄바꿈

## 구현 예정인 기능

스펙 단위 계획과 순서는 [docs/specs/README.md](docs/specs/README.md)에 있다.



- 마크다운 미리보기 사이드 창 (`Ctrl+'`)
- 전체 탭 검색 (`Ctrl+Shift+F`)
- 줄 표시와 줄 고정, 구역 접기, 경로 `Ctrl+클릭`으로 탐색기 열기
- 전역 단축키로 창 불러오기/숨기기
- 화면 좌우 2분할
- 도움말 팝업, 설정 창 (글꼴, 색상, 기능 켜기/끄기)
- 커스텀 텍스트 구문 강조, 코드 블록 언어별 구문 강조, 탭 간 내용 비교

## 설치와 실행

배포된 설치 파일은 아직 없다. 소스에서 빌드한다.

**준비**

- Node.js와 npm
- Rust (`winget install Rustlang.Rustup`)
- Microsoft C++ Build Tools의 "C++를 사용한 데스크톱 개발" 워크로드
- Windows 스마트 앱 컨트롤이 켜져 있으면 서명 없는 빌드 산출물이 막힐 수 있다

**빌드**

```powershell
git clone https://github.com/so686so/LucidNote.git
cd LucidNote
npm install
npm run tauri build
```

- 설치 파일: `src-tauri/target/release/bundle/nsis/LucidNote_<버전>_x64-setup.exe`
- 설치 없이 실행: `src-tauri/target/release/lucidnote.exe`

**개발**

| 목적 | 명령 |
| --- | --- |
| 개발 실행 (코드 수정 시 자동 반영) | `npm run tauri dev` |
| 단위 테스트 (프런트) | `npm test` |
| 단위 테스트 (Rust) | `cargo test` (`src-tauri` 폴더에서) |
| 프런트만 타입 검사와 빌드 | `npm run build` |

메모는 `%APPDATA%\com.lucidnote.app\session`에 저장된다. 개발 실행과 배포 빌드가 같은 폴더를 쓰므로, 실제 메모가 있는 PC에서 시험할 때는 주의한다. 배포 빌드를 자동으로 조작하는 확인은 `tools/verify/run.ps1`을 거치면 메모 폴더를 옮겨 두었다가 되돌린다.

## 차후 고도화 예정

아직 요구 사항과 스펙으로 등록하지 않은 방향이다.

- **자동 업데이트**: Tauri의 업데이트 기능으로 새 버전을 확인하고 내려받아 설치한다. 업데이트 서명 키와 배포 위치(예: GitHub Releases)가 필요하고, 앱이 처음으로 네트워크에 접속하게 된다.
- **설치 파일 배포와 코드 서명**: 릴리스에 설치 파일을 올리고, 서명해서 Windows의 경고 없이 설치되게 한다.
- **다른 OS**: 현재 대상은 Windows 11이다. 요구가 생기면 검토한다.

## 개발 방식

스펙 주도 개발(SDD)로 만든다. 스펙을 먼저 쓰고, 승인된 수용 기준만 구현하고, 기준마다 검증 결과를 기록한다. 절차는 [CLAUDE.md](CLAUDE.md)에 있다.

| 문서 | 내용 |
| --- | --- |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | 요구 사항과 범위 (하는 것 / 하지 않는 것) |
| [docs/specs/README.md](docs/specs/README.md) | 스펙 목록과 상태 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 기술 스택, 구조, 성능 예산 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 주요 결정 기록 |
| [handoff.md](handoff.md) | 작업 인계: 환경, 주의 사항, 현재 상태 |
