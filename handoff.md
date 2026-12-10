# 작업 인계 (handoff)

다른 PC에서 이 프로젝트를 이어서 작업하기 위한 문서다. 2026-12-07 회사 PC 기준이다: SPEC-024(구역 접기) 구현과 자동 검증, 이름 변경(LucidNote → EasyNote)까지 끝냈고 **아직 커밋하지 않았다** (마지막 푸시는 `5e09f9b`). 작업을 이어받으면 이 문서를 먼저 읽고, 작업이 진행되면 "3. 현재 상태"를 갱신한다.

## 1. 받은 뒤 준비할 환경

### 설치할 것 (Windows 11 기준)

| 항목 | 이 프로젝트에서 쓴 버전 | 설치 |
| --- | --- | --- |
| Node.js, npm | Node 26.13.1, npm 11.20.0 | nodejs.org 설치 파일 |
| Rust | rustc / cargo 1.100.1 | `winget install Rustlang.Rustup` |
| Microsoft C++ Build Tools | "C++를 사용한 데스크톱 개발" 워크로드 | Visual Studio Installer |
| WebView2 런타임 | Windows 11에 기본 포함 | — |
| Git | 2.56.1 | — |

버전이 정확히 같을 필요는 없다. 다르면 `npm install`과 첫 빌드에서 문제가 나는지 본다.

### 받은 뒤 순서

```powershell
git pull
npm install                 # node_modules는 저장소에 없다
npm test                    # 단위 테스트 556개가 통과해야 한다 (Rust는 src-tauri에서 cargo test, 43개)
npm run tauri build         # 첫 빌드는 Rust 의존성을 받아 몇 분 걸린다
```

- 새 터미널에서 `cargo`를 못 찾으면 `%USERPROFILE%\.cargo\bin`을 PATH에 넣는다. 한 번만 쓰려면 `$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"`.
- 개발 실행은 `npm run tauri dev`, 나머지 명령은 [CLAUDE.md](CLAUDE.md)의 표에 있다.
- **받은 뒤에는 꼭 다시 빌드한다.** `tools/verify`의 시나리오는 `src-tauri/target/release/easynote.exe`를 쓰는데, 이 파일은 저장소에 없어서 그 PC에 남아 있는 것은 옛 버전이다 (옛 빌드로 돌리면 새 기능 검사가 전부 실패한다).
- Claude에게 이어서 시킬 때는 "handoff.md를 읽고 이어서 진행해"라고 하면 된다. 일하는 규칙(제어권은 먼저 묻기, 선택지 상자로 묻기, 전체 테스트는 허락받기)은 [CLAUDE.md](CLAUDE.md)에 있어 따로 말하지 않아도 된다.

### PC마다 따로인 것 (저장소로 넘어오지 않는다)

- **메모 내용**: `%APPDATA%\com.easynote.app\session`에 있고 PC마다 따로다. 회사 PC의 메모는 재택 PC에 없다. 옮기려면 그 폴더를 직접 복사한다. 2026-12-07 이름 변경(LucidNote → EasyNote) 전에 쓴 메모는 `%APPDATA%\com.lucidnote.app\session`에 있다. 옛 앱을 닫은 채 그 폴더를 `%APPDATA%\com.easynote.app\session`으로 복사하면 새 앱에서 보인다. 회사 PC에서는 2026-12-07에 사용자가 복사했다 (옛 폴더는 그대로 남겨 두었다). 재택 PC에서는 아직이다. 옛 LucidNote 설치본이 있으면 따로 지운다 (새 설치 파일은 다른 프로그램으로 설치된다. 회사 PC에는 설치본이 없었다).
- **Windows 스마트 앱 컨트롤**: 켜져 있으면 서명 없는 빌드 도구와 산출물이 막힌다. 회사 PC에서는 사용자가 직접 껐다. 재택 PC에서도 막히면 사용자가 판단해서 끈다 (Claude가 보안 설정을 우회하지 않는다).
- **Claude Code의 기억과 대화 기록**: PC의 사용자 폴더에 있어 넘어오지 않는다. 그래서 작업 규칙은 이 문서와 [CLAUDE.md](CLAUDE.md)에 적어 두었다.
- **자동 확인용 임시 파일과 캡처**: 임시 폴더에 있었다. 다시 쓸 도우미만 `tools/verify/`로 옮겼다.

## 2. 작업 중 나온 문제와 주의 사항

### 사용자 메모 보호 (가장 중요)

- 개발 실행과 배포 빌드가 **같은 메모 폴더**를 쓴다. 앱을 자동으로 조작하는 확인은 반드시 `tools/verify/run.ps1`을 거친다. 이 스크립트가 메모 폴더를 `session.user-keep`으로 옮겨 두었다가 끝나면 되돌린다.
- 사용자가 앱을 켜 둔 상태면 확인 스크립트가 시작을 거부한다. **사용자의 앱을 강제로 끄지 않는다.** 닫아 달라고 요청한다. 앱이 켜져 있으면 빌드도 실패한다 (실행 파일이 잠긴다).
- `session.user-keep` 폴더가 남아 있으면 이전 확인이 중간에 끊긴 것이다. 사용자의 실제 메모가 그 안에 있으니 내용을 확인한 뒤 손으로 되돌린다.

### 빌드와 실행

- 빌드 직후 첫 실행은 창 표시가 1.5~2.5초로 느리다. 두 번째부터 0.8~1.0초다. OS나 백신이 새 실행 파일을 처음 검사하는 시간으로 추정한다 (확인하지 못했다). 성능 측정은 첫 실행을 빼고 한다.
- 회사 PC에서는 새로 빌드한 실행 파일을 처음 띄울 때 백신(AhnLab V3)의 "클라우드 자동 분석" 알림이 화면 오른쪽 아래에 떴고, 자동 클릭 한 번이 그 알림 위에 떨어진 일이 있다. 그래서 확인 스크립트는 시험 창을 화면 왼쪽 위로 옮긴다 (`Park`).
- 웹뷰 기본 단축키 차단(F5 등)은 배포 빌드에만 적용된다.
- 새 PC의 첫 `npm run tauri build`는 설치 파일 도구(NSIS)를 내려받아 푸는 단계에서 `액세스가 거부되었습니다 (os error 5)`로 한 번 실패할 수 있다 (재택 PC, 2026-12-03). 그대로 다시 돌리면 통과한다. 백신이 방금 풀린 파일을 검사하는 동안 잠긴 것으로 추정한다 (확인하지 못했다).
- 도구를 막 설치한 PC에서는 VS Code를 다시 켜기 전까지 터미널이 `node`, `cargo`를 못 찾는다. `$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\Program Files\nodejs;$env:PATH"`를 앞에 붙인다.

- 재택 PC에서는 Git Bash에서 `npm test`, `npm run tauri build`를 돌리면 모든 테스트 파일과 번들이 실패한다 (원인은 확인하지 못했다). PowerShell에서 돌린다.
- **`src-tauri/icons/icon.ico`만 바꾸고 빌드하면 실행 파일의 아이콘은 그대로다.** Cargo가 아이콘 변경을 알아채지 못해 아이콘을 넣는 빌드 단계(`target/release/build/easynote/*/out/resource.lib`)를 다시 돌리지 않는다. `src-tauri/build.rs`의 수정 시각을 바꾸고(`(Get-Item src-tauri\build.rs).LastWriteTime = Get-Date`) 다시 빌드한다 (2026-12-07에 겪었다). 확인은 `[System.Drawing.Icon]::ExtractAssociatedIcon("...\easynote.exe")`로 꺼내 본다.
- 프로젝트 폴더 이름을 바꿀 때 "다른 프로그램에서 사용 중"이 뜨면, 예전에 띄워 둔 개발 서버(`npx vite --port 5173`)가 남아 있는지 먼저 본다 (회사 PC, 2026-12-07: 12월 2일부터 남은 프로세스가 폴더를 잡고 있었다). 폴더 이름을 바꾸면 Claude Code의 기억 폴더(`%USERPROFILE%\.claude\projects\c--<경로>\memory`)도 새 경로 이름으로 복사해야 한다.
- 재택 PC에는 NVIDIA 오버레이가 있어 `Alt+Z`(자동 줄바꿈)를 스크립트로 보내면 오버레이가 열린다. 확인 스크립트에서는 하단 바의 줄바꿈 표시를 클릭해서 바꾼다. 사용자가 직접 누를 때도 겹칠 수 있다 (사용자에게 알렸다).

### 릴리스와 업데이트 (SPEC-060, 061, 062. 2026-12-10)

- **버전**: `Major.Minor.Patch`. 0.x는 정식 전, 1.0.0이 정식이다. `CHANGELOG.md`의 맨 위는 다음에 낼 `## X.Y.Z (예정)` 구역이고, 빌드의 버전은 릴리스 스크립트가 올릴 때까지 그 앞 버전이다 (2026-12-10에 0.3.0을 첫 릴리스로 냈다. 다음 변경을 적을 때 `## 0.3.1 (예정)` 구역을 새로 만든다).
- **서명 키 (사용자가 한 번만 한다. 비밀 키와 암호는 대화창과 저장소에 넣지 않는다)**
  1. 프로젝트 폴더에서 `New-Item -ItemType Directory -Force "$env:USERPROFILE\.tauri"` 뒤 `npx tauri signer generate -w "$env:USERPROFILE\.tauri\easynote.key"` (암호를 묻는다. `npm run tauri ... -- -w`는 PowerShell이 `--`를 삼킬 수 있어 `npx`로 한다). 비밀 키 파일과 `.key.pub`이 생긴다.
  2. GitHub 저장소 Settings → Secrets and variables → Actions에 `TAURI_SIGNING_PRIVATE_KEY`(비밀 키 파일의 내용)와 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`(암호)를 넣는다.
  3. `.key.pub`의 내용(공개 키)을 `src-tauri/tauri.conf.json`의 `plugins.updater.pubkey`에 넣는다. 공개 키는 저장소에 있어도 된다. 비어 있으면 앱의 업데이트 확인이 언제나 실패한다.
  4. 비밀 키 파일과 암호를 따로 보관한다. 잃으면 이미 설치된 앱은 다음 업데이트를 받지 못한다 (새로 설치해야 한다).
- **릴리스 순서**: `npm run release -- 0.3.0` (세 파일과 잠금 파일의 버전, 변경 기록의 날짜) → 커밋 → `git tag v0.3.0` → `git push origin main v0.3.0` → `.github/workflows/release.yml`이 테스트, 빌드, 서명을 하고 GitHub Release에 설치 파일, `.sig`, `latest.json`을 올린다 (바로 공개). 그 뒤 `CHANGELOG.md` 맨 위에 다음 `(예정)` 구역을 새로 만든다. 워크플로는 아직 한 번도 돌지 않았다.
- **시험**: 환경 변수 `EASYNOTE_UPDATE_FILE`이 있으면 앱이 네트워크 대신 그 파일을 읽는다 (알림까지만. 설치는 못 한다). `run.ps1`이 없는 파일로 정해 두어 시나리오는 네트워크를 쓰지 않는다. `lib.ps1`의 `Start-App`은 손으로 쓴 `session.json`에 `update.lastSeen`을 넣어 안내 팝업이 시나리오를 막지 않게 한다 (`-News`를 주면 넣지 않는다).
- **로컬 빌드**: `npm run tauri build`는 서명 파일을 만들지 않아 비밀 키가 필요 없다 (워크플로만 `tauri.release.conf.json`을 더한다).

### 자동 확인 스크립트 (PowerShell 5.1)

- 키 입력은 `SendKeys`로 보낸다. 창이 맨 앞이 아니면 그 입력을 건너뛰고 `SKIPPED`를 출력한다. 마우스 클릭도 드물게 빗나간다. 결과가 이상하면 코드를 의심하기 전에 한 번 더 돌린다.
- `SendKeys`로는 탭 문자를 넣을 수 없다 (`Tab` 키는 공백 4칸이 된다). 한글 조합도 재현하지 못한다. 한글 입력이 걸린 수용 기준은 사용자가 직접 확인한다.
- 본문 배경이 반투명(불투명도 90%)이라 캡처에 뒤 창이 비친다. README용 캡처는 검은 창을 뒤에 깔고 찍는다 (`Show-Backdrop`).
- 큰 문서로 시험할 때는 빈 줄로 문단을 나눈다. 빈 줄이 없으면 전체가 마크다운 한 문단이 되고, 문단은 글자마다 통째로 다시 분석돼 1 MB에서는 입력이 눈에 띄게 늦게 보인다 (SPEC-036 3.5). 기능 탓으로 오해하기 쉽다.
- 찾기 창의 버튼처럼 작은 것을 누를 때는 누름과 뗌 사이에 60ms쯤 둔다. 사이가 없으면 클릭이 가끔 먹지 않았다 (`tools/verify/find-emphasis.ps1`의 `Click-At`).
- `SendKeys`로 보낸 키는 웹뷰에 글쇠 코드(`event.code`) 없이 올 수 있다. 글쇠 코드로 알아보는 단축키는 `keybd_event`에 스캔 코드를 넣어 보낸다 (`tools/verify/preview.ps1`의 `Ctrl-Key`).
- **배율과 모니터** (회사 PC: 주 모니터 125%, 둘째 모니터 100%): 시나리오의 창 배치는 CSS px로 적고 배율을 곱해 쓴다 (`preview.ps1`의 `Place`. 물리 픽셀로 적으면 125%에서 화면이 1536px 폭이라 자리가 모자란다). `lib.ps1`은 스레드를 모니터별 배율 인식으로 바꾼다. 그러지 않으면 배율이 다른 모니터의 좌표가 늘어나 보여(1920px 모니터가 2400px로) 창 옮기기와 끌기가 어긋난다. 이런 실패는 앱 버그처럼 보이므로 먼저 스크립트의 좌표를 의심한다.
- 캡처는 임시 폴더에 저장하고 저장소에는 README용만 `docs/images/`에 둔다.
- **아무것도 열려 있지 않을 때의 `Esc`는 설정 창을 연다** (SPEC-025 3.3). 시나리오에서 "혹시 몰라" 보내는 `Esc`가 설정 창을 열어 뒤의 키와 클릭을 모두 가로챈다 (2026-12-09 `hint-help`, `mode-hints`, `radial-bar`에서 겪었다). 닫을 것이 있을 때만 보낸다. 파일 창처럼 앱 밖의 창에 보내는 `Esc`는 `Send-Keys`가 아니라 `SendKeys.SendWait`로 보낸다 (`Send-Keys`는 본창을 먼저 앞으로 가져와 키가 본창으로 간다).
- 시나리오의 가상 키(`keybd_event`)는 눌린 채 되풀이되지 않는다. 실제 키보드는 누르고 있는 키를 30 ms 남짓마다 다시 보낸다. 키를 누르고 있는 동안의 동작은 되풀이를 흉내 내어 확인한다 (`radial-bar.ps1`의 SPEC-052 항목).
- PowerShell 변수 이름은 대소문자를 가리지 않는다. `$P`를 쓰면 `lib.ps1`의 앱 프로세스 `$p`를 덮어쓴다 (`hint-help.ps1`에서 겪었다).
- 메모 탭이 1만 줄 이상이면 모드 색이 노랑·주황·빨강이 된다 (SPEC-055). 메모 탭을 파랑으로 기대하는 시나리오의 시험 글은 1만 줄보다 짧게 둔다 (`radial-bar.ps1`은 9,000줄).
- `session.json`은 Rust가 키를 **알파벳 순서**로 쓴다 (`folds`가 `id`보다 앞에 온다). 시나리오에서 세션 값을 볼 때는 정규식이 아니라 `ConvertFrom-Json`으로 읽는다 (`folding.ps1`의 `Folds-Of`. 2026-12-07에 정규식으로 짰다가 17건이 거짓 실패했다).
- 시험 글의 길이에 맞춘 값(키 입력 횟수, 표의 열 너비, 커서 위치)이 시나리오에 박혀 있다. 시험 글을 바꾸면 이런 값도 함께 본다 (이름 변경 때 `smart-paste.ps1`의 선택 글자 수 13 → 12).

### PowerShell로 파일을 고칠 때

- `npm test`는 `c:\TEMP_PERSONAL\EasyNote`(소문자 드라이브 글자)에서 돌린다. Git Bash에서 `cd /c/...`로 들어가면 드라이브 글자가 대문자가 되어 vitest가 모든 파일에서 `Cannot read properties of undefined (reading 'config')`로 실패한다 (코드 문제가 아니다. 2026-12-10에 겪었다).

- PowerShell 5.1의 `Get-Content` / `Set-Content`는 한글 파일을 깨뜨릴 수 있다. `[IO.File]::ReadAllText` / `WriteAllText`에 BOM 없는 UTF-8을 지정해서 쓴다.
- 단, **PowerShell 5.1이 실행하는 `.ps1`** 은 BOM이 있는 UTF-8로 저장한다. BOM이 없으면 ANSI로 읽어 스크립트 안의 한글이 깨진다 (`tools/verify`의 스크립트는 한글이 없는 `find-emphasis.ps1`을 빼고 모두 BOM이 있다. 문서와 소스는 BOM 없이).
- Claude Code의 편집 도구와 셸 명령에 역슬래시 u 이스케이프(줄 구분자 U+2028 등)를 적으면 실제 문자로 바뀌어 파일에 들어갈 수 있다. 정규식 안에 들어가면 빌드가 깨진다. 스크립트에서 역슬래시를 문자 코드(92)로 만들어 붙이고, 결과를 `cat -A`로 확인한다.
- 큰따옴표 문자열 안의 백틱은 PowerShell의 이스케이프 문자다. 마크다운 백틱이 든 글은 작은따옴표 문자열로 쓰거나 편집 도구를 쓴다.
- `2>$null`을 붙이면 `npm run tauri build`의 출력이 통째로 사라진다. `cmd /c "npm run tauri build 2>&1"`로 받는다.

### 코드에서 알아 둘 것

- 마크다운 분석은 `@lezer/markdown`을 직접 감싸 쓴다 ([src/editor/markdownLanguage.ts](src/editor/markdownLanguage.ts)). `@codemirror/lang-markdown`은 HTML·CSS·JS 문법과 자동 완성 패키지를 끌어와 번들이 커지므로 쓰지 않는다.
- 글자 줄 바로 아래의 `---`, `===`가 윗줄을 제목으로 만드는 규칙(Setext 제목)은 본문의 강조에서 일부러 뺐다. 미리보기(SPEC-001)만은 표준대로 윗줄을 제목으로 그린다 (사용자 결정, 2026-12-04).
- REQ-61(에디터 안 서식 표시)은 2026-12-08 사용자 결정으로 없앴고, 남아 있던 `src/editor/inlineFormat.ts`도 지웠다 (SPEC-037).
- 코드의 "locked"는 저장 파일을 읽지 못해 저장하지 않는 탭(SPEC-014)이고, 탭 잠금(SPEC-031)은 `protected`다. 서로 다른 개념이다.
- 탭 잠금은 에디터의 읽기 전용 상태다. 문서를 바꾸는 기능을 새로 만들면 잠긴 탭에서 동작하지 않는지 확인한다. 에디터 엔진을 거치지 않고 문서를 바꾸는 코드는 직접 확인해야 한다 (찾기 창의 바꾸기가 그랬다).
- 창 단위 단축키는 [src/editor/keymap.ts](src/editor/keymap.ts)의 `matchGlobalShortcut` 한곳에서만 선언한다. 단축키를 더하거나 바꾸면 같은 파일의 `SHORTCUT_HINTS`와 `main.ts`의 `hintsFor`(누르고 있을 때의 안내)도 본다.
- 웹뷰 창이 둘이다 (EasyNote 창 `main`, 미리보기 창 `preview`). **창을 만드는 Tauri 명령은 `async`로 쓴다.** 동기 명령 안에서 창을 만들면 Windows에서 멈춘다. 새 명령을 만들면 미리보기 창이 불러도 되는지 본다 (세션 명령은 `main_only`로 막았다).
- **웹뷰의 접근성 정보**: 창을 한 번 누르면 Windows가 접근성 정보를 묻기 시작하고, 그 뒤로는 웹뷰가 그리는 요소마다 정보를 만든다. 요소가 수십만 개인 페이지를 통째로 다시 그리면 앱 전체의 입력이 십수 초 멈춘다 (미리보기 1 MB에서 겪었다. `--disable-renderer-accessibility`로는 막히지 않았고 `aria-hidden`으로 막았다, SPEC-001 3.7). 큰 내용을 한꺼번에 그리는 화면을 만들면 "창을 누른 뒤"의 상태로 확인한다.
- 웹뷰 안을 들여다볼 때는 환경 변수 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`을 주고 앱을 띄우면 배포 빌드에도 개발자 도구 프로토콜로 붙을 수 있다 (멈춤의 원인을 이 방법으로 찾았다).

## 3. 현재 상태

### 끝난 것 (Done)

SPEC-000 앱 골격, 002 줄바꿈 정상화, 003 깨진 문자 복구, 004 구문 강조, 008 테이블 정렬, 027 똑똑한 붙여넣기, 017 단어 자동 제안, 005 명령 팔레트, 006 팔레트 계산, 007 자모 역변환, 009 줄 편집, 010 `Ctrl+D`, 011 고정 탭, 014 세션 복원, 015 찾기/바꾸기, 016 목록 이어쓰기, 018 탭 바, 019 글자 크기, 020 항상 맨 위와 배경 비침, 029 마크다운 감싸기, 030 줄 끝 공백, 031 탭 잠금, 033 위치 이동, 036 강조 찾기, 001 미리보기, 022 줄 표시와 줄 고정, 032 전체 탭 검색, 038 파일 링크, 042 모드 색, 043 단축키 재배치와 안내, 044 원형 행동바, 045 버튼 즉석 도움말, 046 Alt 원형 행동바, 039 파일 끌어다 놓기, 040 명령창의 시스템 명령, 041 정보와 변경 기록, 024 구역 접기, 047 위아래 줄 커서 추가, 021 경로·주소 `Ctrl+클릭`, 028 전역 단축키, 013 도움말 (2026-12-08), 025 설정 창 (2026-12-08). (026 형광펜과 035는 폐기) 049 최근 링크 파일 선택 창은 2026-12-07 밤 Done (디자인 피드백 반영, 전체 회귀 통과). `Done` 가운데 남은 확인이 있는 스펙은 아래 "남은 확인"에 있다.

### 지금 상태 (2026-12-07 밤, 회사 PC)

**커밋**: SPEC-013 도움말 진행분까지 커밋했다 (`1b0c972`). 푸시는 하지 않았다 (사용자가 커밋을 더 한 뒤 요청한다). 그 뒤의 일은 작업 폴더에만 있다: SPEC-049 스펙(Approved), 외부 문서 검토(`ref/EasyNote_ReviewReport.pdf`)를 반영한 문서 정리, 버전 0.2.0.

**문서 정리 (2026-12-07 밤)**: 다른 폴더의 세션이 저장소의 Markdown만 읽고 쓴 검토 보고서를 받아, 현재 코드와 동작을 기준으로 문서를 맞췄다. 사용자 결정 여덟 가지는 [DECISIONS.md](docs/DECISIONS.md)의 2026-12-07 행들에 있다: `Done`과 남은 확인 칸, 스펙 현재형(옛 내용은 "변경 이력"으로), 버전 0.2.0과 변경 기록 나누기, 작업 순서는 이 문서 한곳, 도움말 그림 용량은 실제 기준, 찾기 설명에 바꾸기 한 줄, 배포 관련 REQ-80~82 등록, 작업 중 메모리 기준은 남은 일로.

아래는 그 전의 기록이다.


[SPEC-024](docs/specs/SPEC-024-section-folding.md)(구역 접기)는 **Done**이다 (사용자 확인). 이어서 이름을 LucidNote에서 EasyNote로 바꾸고 아이콘을 사용자가 준 파일로 바꿨다. 같은 날 초창기부터 있던 "X를 두 번 눌러야 닫힘" 버그를 고쳤다 (아래 "닫기 버튼"). 모두 작업 폴더에만 있다 (커밋 전).

#### 작업 분할: Opus와 Fable (2026-12-07 사용자 결정)

Fable 주간 사용량이 초기화되기 전까지 Opus로 아래 표를 차례로 진행하고, 초기화 뒤 Fable 몫으로 넘어간다. Opus 진행 지시 (사용자 원문 그대로):

- 위의 "구현 예정 (Opus 사용)" 표를 1번부터 순서대로 진행해.
- 스펙 하나가 끝날 때마다 커밋하지 말고 결과만 보고한 뒤 다음으로 넘어가.
- 세션 저장이나 링크 파일 쓰기 코드를 고칠 때는, 고치기 전에 무엇을 왜 바꾸는지 먼저 보고하고, 관련 단위 테스트를 더한 뒤 진행해.

| # | 구현 예정 (Opus 사용) | 상태 |
| --- | --- | --- |
| 1 | 회사 PC 환경 확인 (설치, 테스트, 빌드) | 끝남. 단위 482개, Rust 35개, 배포 빌드 |
| 2 | SPEC-039~041 시나리오와 `perf-idle` (회사 PC 125%) | 끝남. `file-drop` 22건, `about` 8건, `palette` 31건 통과. 시작 0.78~0.94초, 대기 메모리 105~115 MB |
| 3 | SPEC-024 구역 접기 | 끝남. Done (사용자 확인) |
| — | (사이에 끼운 일) 이름 EasyNote, 아이콘, 저장소 이름 | 끝남. 아래 "이름 변경" |
| — | (사이에 끼운 일) SPEC-038 닫기 버튼 한 번에 닫기, SPEC-047 `Ctrl+Alt+↑/↓` 커서 추가와 고정 줄 이동 키 | 끝남. 둘 다 사용자 확인 |
| 4 | SPEC-021 경로·주소 `Ctrl+클릭` → 선택지 팝업 | 구현과 자동 확인 끝 (2026-12-07). 사용자 확인(웹 열기, 링크된 탭의 상대 경로) 뒤 정책을 바꿨다 (스펙 3.7: RTSP는 `주소 복사`, 그 밖의 `이름://`는 토스트만, 열 수 없는 것은 주황, 색이 바뀐 곳에서는 도넛 안 뜸, 맞지 않는 곳은 토스트 없음, 웹 주소는 확인 안 함). 3.7 판: 단위 546개, Rust 41개, `path-click.ps1` 28건, `radial-bar` 실패 없음. **2026-12-07 사용자 확인으로 `Done`**, 커밋함. 코드: `src/editor/pathLink.ts`, `src/shell/pathClick.ts`, `src-tauri/src/path_open.rs`, `optionPopup.ts`의 `target` |
| 5 | SPEC-028 전역 단축키 | 구현과 자동 확인 끝 (2026-12-07). 플러그인 없이 `RegisterHotKey` 직접 호출 (`src-tauri/src/hotkey.rs`), 숨기기는 최소화. 단위 546개, Rust 43개, `global-shortcut.ps1` 21건, `perf-idle` 통과. **2026-12-07 사용자 확인으로 `Done`**, 커밋함 |
| 6 | SPEC-013 도움말 (`F1`, `> help`) | **2026-12-08 `Done`**: 시나리오 `help.ps1` 17건 통과, README 도움말 스크린샷, 임시 기능(카드 우클릭 복사)은 사용자 결정으로 뺌, 목록에 스크롤 막대 자리 고정. 그 전 기록: 기능 지도 `docs/FEATURES.md` 확정 (2026-12-07). 목업 A안(두 칸 탐색기). 스펙 In Progress. 1단계(도움말 창, `src/help/`) 구현과 사용자 1차 피드백(문구, 8개 항목 빼기, 색, 모두 접기) 반영 끝 (피드백 파일은 반영 뒤 지웠다). **촬영 (2026-12-07)**: 촬영 정의 `docs/HELP-SHOTS.md`(기능마다 영역과 크기, 글, 장면, 설명 대조. 다시 찍을 때의 기준)와 도구(`help-shots.ps1` 틀, `help-shots-list.ps1` 장면, `gif.ps1` 작성기. 바뀌지 않은 픽셀은 투명, 개인 정보는 `Mask`로 덮음)를 만들고, 2.1~2.7의 69장을 찍어 `src/help/gifs/`에 넣었다 (사용자 일괄 승인). 합계 1.63 MB(스펙 어림 약 1 MB), 32장이 목표 KB를 넘음, 설치 파일 2.84 MiB. 촬영 중 찾은 설명 차이 6건은 사용자 확인으로 `features.ts`에 반영 (line.move의 접기 문장 삭제, table.align·move.pathClick·tab.lock·find.next에 더함). 남은 것: 시나리오 `help.ps1`, README 도움말 화면, 검증 표, 스펙 3.4의 용량 어림 갱신(사용자 확인 필요). **피드백에 같이 적힌 다음 요청(스펙 미작성)**: `Ctrl+O`·링크 버튼 뒤, 링크해서 열기·내용만 가져오기로 들어가기 전에 뜨는 선택 창. 배치: 위쪽 왼편에 후보 목록, 오른편에 고른 후보의 미리보기, 아래에 `다른 파일 선택하기` | `취소` 두 버튼. 후보는 지금 열리지 않은 탭 링크 중 최신순 최대 5개. 미리보기는 그 파일의 위쪽 몇 줄을 줄 수와 줄당 글자 수로 잘라 보여 준다. 5개 미만이면 빈 칸은 비활성 "후보 목록이 없습니다"로 채운다. 후보를 누르면 그 파일로 링크를 시도한다. 다른 파일은 `다른 파일 선택하기`로 고른다. 새 스펙으로 쓴다. 그때 `link.open`, `link.button`의 그림을 찍는다 |
| 끝 | SPEC-049 디자인 변경 마무리 | 2026-12-07 사용자 디자인 피드백(박스 모양, `취소` 버튼 삭제, 미리보기를 오른쪽 전체의 어두운 박스로, 호버 모드 색 테두리, 열기 흐름의 취소 토스트, 가름선, `최근 링크 파일 없음`)을 반영했다. 같은 날 밤 전체 회귀 23개 570건 통과, `perf-idle` 통과, 그림 두 장 재촬영. `Done`. 그림은 2026-12-08 사용자가 앱에서 확인. 커밋하고 푸시함 |
| 7 | SPEC-025 설정 창 (`Esc`, `> setting`) | **2026-12-08 `Done` (남은 확인 3)**: 목업 B안(왼쪽 범주). 글꼴(`queryLocalFonts`, Rust `fonts.rs`가 WebView2 권한 자동 허락), 글자 크기, 배경 비침, 단어 제안 영어·한글, 탭 잠금 기능(끄면 잠긴 탭을 모두 풀고 자물쇠는 흐리게). 같은 날 사용자 요청으로 즉시 적용을 확인·취소로 바꿈(미리 보이고 `확인`/`Ctrl+Enter`에 저장, `Esc`·×·바깥·`도움말 열기`는 취소). 단위 581개, Rust 45개, `settings.ps1` 49건 통과, `perf-idle` 0.77~0.82초·108~135 MB(즉시 적용 때 측정). 그림 `settings.open` 51.0 KB(목표 35 KB 넘음): 사용자 앱 확인 대기. 다른 스펙(017, 020, 031, 032, 040, 043, 046)을 지금 동작으로 고쳤다. 커밋 안 함 |
| 8 | SPEC-034 코드 블록 언어별 강조 | **2026-12-08 `Done`**: 미결 질문 7개와 구현 전 보고 6개 모두 권고안 (불러오는 동안의 색은 본문색으로 사용자 확인). `@lezer/markdown`의 `parseCode`로 블록 안을 언어 문법에 맡기고, 문법 18개는 언어마다 지연 로드 (`codeLanguages.ts`, CSV·Makefile은 `codeLanguages/`의 자체 규칙). 마크다운 색과 코드 색은 트리 범위로 나눈다 (`markdownLanguage.ts`). 확인: 단위 605개(새로 24), `code-languages` 32건(첫 실행 16건·둘째 1건 실패는 시나리오의 색 허용 거리 탓, 앱은 고치지 않음), `highlight-modes`·`find-emphasis`·`table-align`·`smart-paste`·`folding` 52건, 시작 0.74~0.82초, 대기 메모리 109~118 MB. 초기 번들 160.39 → 166.63 KB, 설치 파일 2.99 → 3.20 MiB. 도움말 `view.codeLanguages` 그림 12.7 KB. 2026-12-09 AC-9를 `code-languages-big`(1 MB, 블록 안과 밖, 두 모드 입력 시간 같음)으로 확인해 남은 확인 없음 |
| 9 | SPEC-050 구문별 색상 설정 (설정 창의 `색상`) | **2026-12-08 `Done` (남은 확인 1)**: 미결 질문 7개와 구현 전 보고 5개 모두 권고안 (도움말 요약에 "구문 색"을 더한 것은 구현 중 사용자 확인). 코드(`settings/colors.ts`, `settingsPanel.ts`, `settings.css`, `main.ts`, 세션 `settings.colors`: 기본값과 다른 색만). 영역 제목은 `<details>` 대신 펼치기 단추 (`<summary>` 안의 단추가 `Enter`를 받지 못했다). 확인: 단위 614개(새로 9), `settings-colors` 20건(첫 실행 1건 실패는 앱 탓, 고쳐 다시 20건 통과), `settings` 49건, 시작 0.76~0.87초, 대기 메모리 107~119 MB. 초기 번들 167.54 KB, 설치 파일 3.22 MiB. 그림 `settings.open` 다시 찍음 (51.2 KB, 목표 35 KB 초과는 전과 같다). 남은 확인: 색 단추로 고르기 (어떤 색 창이 뜨는지 포함) |
| 10 | SPEC-037 커스텀 구문 강조 (`Custom Syntax`) | **2026-12-08 `Done`**: 사용자가 준 규칙 목록으로 종류를 고정하고(규칙을 직접 쓰는 방식이 아니다) 켜기·색·줄 전체만 고른다. 고정 규칙이라 Fable 대신 Opus로 했다 (사용자 결정). 미결 질문 15개(B·G·J는 권고와 다르게 끝남)와 구현 전 보고 5개는 권고안. REQ-61(에디터 안 서식 표시)은 사용자 결정으로 없애고 `inlineFormat.ts`를 지웠다. 코드: `src/editor/customSyntax/`(규칙 표 `rules.ts`, 순수 판정 `classify.ts`, 보이는 줄만 칠하는 `customSyntax.ts`), 세션 `settings.customSyntax`(기본값과 다른 것만), 설정 창의 `색상`을 제목으로 두고 하위 범주 `공용(코드)`·`Markdown Syntax`·`Custom Syntax`. `Custom Syntax`에서도 코드 언어색(SPEC-034를 고쳤다). 확인: 단위 643개(새로 29), `custom-syntax` 34건(첫 실행 10건 실패는 시나리오 탓: 한글 입력기로 색을 친 것, 배경 비침, 가는 글자. 앱은 고치지 않음), `settings-colors` 20건, `settings` 49건, `code-languages` 32건, `highlight-modes` 2건, 시작 0.77~0.87초, 대기 메모리 109~124 MB. 초기 번들 171.78 KB, 설치 파일 3.22 MiB. 그림: 새 `view.customSyntax` 8.4 KB, `view.syntaxMode` 25.4 KB, `settings.open` 52.6 KB(목표 35 KB 초과는 전과 같다). 시나리오의 색 입력은 클립보드 붙여넣기로 바꿨다(입력기 상태와 무관). 같은 날 사용자 확인 뒤 고침: 물결 가름선(`~` 46자)을 마크다운이 블록 시작으로 읽어 아래 줄이 블록 제목 색이 되던 것(최소 길이 이상의 `~` 줄은 블록을 열지 않음), 가름선 사이 제목 규칙 삭제. 단위 646개, `custom-syntax` 34건 다시 통과. 2026-12-09 AC-13을 `custom-syntax-big`(1 MB, 두 모드 입력 시간 같음)으로 확인해 남은 확인 없음. 그 화면에서 물결 가름선 사이 구간의 표 머리 색이 빠지던 것을 찾아 고침 (단위 646개, `custom-syntax` 34건 다시 통과) |
| 11 | SPEC-051~056 (줄 번호 칸 고정 너비, 원형 행동바 조각 클릭, 이름 통일 `줄 하이라이트`·`줄 고정`, 꼬리표 2초 설명과 클릭 실행, 하단 바 줄 수와 무거운 메모 경고, 목록 줄 `Tab` 들여쓰기) | **2026-12-09 `Done`** (051은 커밋·푸시함, 052~056은 커밋 안 함. 남은 확인 053 1건, 056 1건). 052~056 확인: 단위 660개, 배포 빌드, `hint-help`(새로) 23건, `line-count`(새로) 18건, `radial-bar` 54건, `mode-hints` 45건, `palette` 31건, `line-marks` 65건 모두 통과. 첫 실행의 실패는 모두 시나리오 탓이었고 앱은 고치지 않았다 (아래 "자동 확인 스크립트"의 `Esc`, `$P`, 1만 줄 메모 항목). 그림 `md.listContinue`, `mark.pin`, `mark.clear`, `guide.keyHints`, 새 `view.lineCount`를 다시 찍음 (네 장이 목표 용량을 넘음: 14.6~57.4 KB, 목표 10~35 KB). 다른 스펙(000, 016, 022, 040, 042, 043, 044, 046)을 지금 동작으로 고쳤다 |
| 12 | SPEC-052 버그(조각 클릭으로 맨 위·맨 아래), SPEC-057 표 줄 수에 머리 줄 포함, SPEC-058 깨진 문자가 있을 때만 `문자 복구` 버튼 | **2026-12-10 `Done`** (커밋 안 함). 버그: 조각을 눌러 실행하면 `Ctrl`이 눌린 채 되풀이 입력되어 스크롤 애니메이션이 멈췄다 → `scrollGlide.ts`가 보조 키만의 입력을 무시. 058은 입력이 0.3초 멈춘 뒤 보고 있는 탭만 확인하고, 단서 글자가 없으면 찾기 코드를 불러오지 않는다 (1 MB 찾기 약 40 ms). 미결 질문 1은 사용자 결정으로 "원래 글자를 알 수 없는 것만 있어도 보인다". 확인: 단위 664개, `radial-bar` 55건(`Ctrl` 되풀이 검사 추가), `repair-button`(새로) 13건, `mojibake-repair` 9건, `palette` 31건, `mode-hints` 45건 통과. 그림 `text.repair` 22.8 KB, `palette.table` 26.6 KB (둘 다 목표 초과, 전과 비슷). 첫 실행의 실패 3건은 시나리오 탓(알림이 비교 영역을 가림, 스크롤 여백 차이, 옛 `table 2 1` 기대값) |
| 13 | 꼬리표 도움말 0.5초(SPEC-054 수정), 기호만 있는 목록 줄만 `Tab` 줄 들여쓰기(SPEC-056 수정), 미리보기 아이콘(SPEC-001, 시안 C: 마크다운 상자와 눈), SPEC-059 시나리오 진행판 | **2026-12-10 `Done`** (커밋 안 함. 059 남은 확인 3). 아이콘은 HTML 시안 5개 중 사용자가 C를 고름. 059는 개발 도구: `run.ps1`이 쉼표로 여러 시나리오를 받고 오른쪽 위에 진행판(`board.ps1`, 캡처 제외·클릭 통과·포커스 없음)을 띄움. 시나리오 설명은 `tools/verify/scenarios.json`, 걸린 시간은 `.timings.json`(git 제외). 확인: 단위 665개, 배포 빌드, `hint-help` 23건 + `radial-bar` 55건(진행판을 띄운 채 이어서), 캡처 제외 확인. 그림 `guide.keyHints`(첫 촬영은 0.5초 기다림을 빼먹어 장면이 어긋남, 고쳐 다시), `view.preview`, `view.previewMove`, `view.syntaxMode`, `guide.buttonHelp`, `radial.ctrl` 다시 찍음. `md.listContinue`는 장면이 그대로 맞아 다시 찍지 않음 |
| 14 | SPEC-060 버저닝과 릴리스 자동화, SPEC-061 앱 안 업데이트, SPEC-062 업데이트 안내 팝업 | **2026-12-10**: 060·061 `In Progress`, 062 `Done`(남은 확인 2). 커밋 안 함. 확인: 단위 692개, Rust 49개, 배포 빌드(설치 파일 3.51 MiB), `update-notice` 34건(새 시나리오, 시험용 파일), `settings` 49건, `settings-colors` 20건, `about` 8건, `perf-idle`(시작 690~731 ms, 대기 108~121 MB), 그림 `palette.update`(새로)·`palette.about`·`settings.open`. 첫 실행은 시나리오 쪽 문제로 22건 실패(범주와 버튼이 하나씩 늘어 키 횟수가 어긋남)했고 시나리오를 고쳐 111건 통과. **남은 것**: 사용자가 서명 키를 만들어 GitHub Secrets에 넣고 공개 키를 `tauri.conf.json`에 넣기 → 첫 릴리스 0.3.0 → 0.3.1을 내어 진짜 업데이트 확인(060 AC-3·4·8, 061 AC-4·10·11·12, 062 AC-1). 순서는 2절 "릴리스와 업데이트" |
| 15 | SPEC-063 정보·패치 노트·업데이트 화면 다듬기 (사용자 요청 8건 + 목업 뒤 5건), 릴리스 0.3.1 | **2026-12-10 `Done` (남은 확인 5)**. 목업 `docs/mock/update-ui-mock.html`에서 A안(면)을 고름. `F4` 정보 창, 아이콘 버튼(복사·웹으로 열기·폴더 열기), 정보 창에서 연 패치 노트는 닫으면 정보 창으로, `변경 기록` → `패치 노트`, 버전별 접기, `CHANGELOG.md`의 `**굵게**`는 모드 색 글자, 업데이트 상자의 안쪽 박스와 큰 버튼, 설정의 `업데이트`를 `도움말 열기` 아래로(버전 박스, 새로고침, `지금 업데이트하기`), 본문 쪽지의 `z-index`를 4로. 확인: 단위 697개, 배포 빌드, `about` 9건, `update-notice` 36건, 그림 3장. `settings`와 `settings-colors`는 키 횟수만 되돌리고 돌리지 않음 |
| 수시 | README 다듬기, 문서 갱신, 시나리오 좌표 수정 | — |

| 구현 예정 (Fable 사용) | 이유 |
| --- | --- |
| SPEC-012 화면 좌우 2분할 | 가장 큰 구조 변경 (탭, 세션 형식, 찾기, 고정 띠, 미리보기, 사이드바, 원형 행동바) |
| 자동 업데이트, 설치 파일 배포, 코드 서명 | 서명 키와 네트워크가 걸린 보안 설계. 요구 사항 등록부터 |
| SPEC-023 탭 간 내용 비교 | 012 뒤에 |

세션 저장이나 링크 파일 쓰기를 고치는 일은 Opus로 해도 된다 (위 지시대로 먼저 보고한다). Fable로 남길 것은 저장 **구조 자체**를 바꾸는 일이다 (SPEC-012).

#### SPEC-024 구역 접기 (2026-12-07)

- 승인: 미결 질문 4개와 구현 전 보고 6개 모두 권고안. 세션에 `folds`를 더하는 것은 고치기 전에 보고했다.
- 코드: `src/editor/sectionFold.ts`(구역 판별, 명령, 세션 값, 지우기 전에 펼치기. CodeMirror 내장 접기를 쓴다, 새 의존성 없음), `keymap.ts`(`Ctrl+Shift+[`, `Ctrl+Shift+]`), `palette/system.ts`(명령 23개), `main.ts`, `pinBand.ts`(접힌 고정 줄 빼기), `editor.ts`(버튼과 `… N줄`), 세션 `sessionState.ts`·`tabs.ts`(`folds`. 이 값이 없는 옛 세션 파일도 그대로 읽힌다). 시나리오 `tools/verify/folding.ps1`.
- 확인: 단위 505개(새로 23개), `folding` 26건(첫 실행 18건 실패는 시나리오 탓, 앱은 고치지 않음), `line-marks` 65건, `palette` 31건 통과. 시작 0.75~0.82초, 대기 메모리 106~117 MB. 초기 번들 151.34 → 154.35 KB(+3.01 KB), 설치 파일 1.37 MiB 그대로. 미실행은 스펙 8절.
- 사용자 확인 (2026-12-07, 배포 빌드를 직접 써 봄) → `Done`. `CHANGELOG.md`에 한 줄, README의 "구현 예정인 기능"에서 "찾기와 이동"으로 옮겼다.

#### 이름 변경: LucidNote → EasyNote (2026-12-07)

- 사용자 결정: 식별자를 `com.easynote.app`으로 바꾸고 옛 메모는 사용자가 직접 복사한다 (앱에 옮기는 코드를 넣지 않는다). 로컬 폴더와 GitHub 저장소 이름은 사용자가 직접 바꾼다. 시험 글의 예시 단어는 모두 `EasyNote`, `Ea…`로 바꾼다. 기록은 [docs/DECISIONS.md](docs/DECISIONS.md).
- 바꾼 것: 창 제목, 식별자, 실행 파일 `easynote.exe`, 설치 파일 `EasyNote_0.1.0_x64-setup.exe`, 정보 화면의 이름과 저장소 주소, 미리보기 창 제목, 아이콘, 모든 문서, 시나리오의 실행 파일·프로세스·메모 폴더·창 제목, 시험 글. README 그림 9개를 다시 찍었다.
- 남겨 둔 것: 단위 테스트의 `Lux`, `abc Lu^`, `Lu^` (프로그램 이름이 아니라 "맞는 단어가 없는 경우"의 시험 글). 옛 메모 폴더 `%APPDATA%\com.lucidnote.app\session`과 `C:\TEMP_PERSONAL\lucidnote_export_test`, `…test2`, `…test3` 파일 (12-04에 링크의 내보내기를 시험한 결과로 보이고, `test3`은 실제 메모 `tab-3.md`와 크기가 같다. 실제 메모일 수 있어 건드리지 않았다).
- 지운 것 (2026-12-07, 사용자 요청): 빌드 폴더의 옛 이름 산출물 12개 (`release`/`debug`의 `lucidnote.exe`·`.pdb`·`.d`, `build/lucidnote`, `incremental/lucidnote-*`, `LucidNote_0.1.0_x64-setup.exe`, 약 1.1 GB), `%LOCALAPPDATA%\com.lucidnote.app`(옛 앱의 웹뷰 캐시 58 MB). `target`의 Cargo 의존성 정보 파일에는 옛 폴더 경로가 남아 있지만 다음 빌드 때 Cargo가 다시 만든다. 탐색기 아이콘 캐시는 `ie4uinit.exe -show`로 새로 고쳤다.
- 확인: 단위 505개, Rust 35개, 배포 빌드. 시나리오 7개(`smart-paste`, `table-align`, `word-suggestion`, `word-suggestion-default`, `highlight-modes`, `about`, `preview`) 통과. `smart-paste`는 첫 실행에서 2건 실패했다 (선택 글자 수가 옛 이름 길이에 맞춰져 있었다). 고친 뒤 다시 돌려 통과했다.
- 아이콘: 처음에는 Windows 메모장 모양을 VS Code Dark 색으로 그렸다. 같은 날 사용자가 준 `EasyNoteIcon.ico`(16~256px, 모두 PNG 프레임)로 바꿨다. `src-tauri/icons/icon.ico`는 그 파일 그대로이고, `icon.png`(정보 화면, `aboutPanel.ts`가 읽는다)는 그 안의 256px 그림을 꺼낸 것이다. 원본은 저장소 루트에서 지웠다 (`icon.ico`와 같은 파일). README 그림의 제목 표시줄에는 아직 앞의 아이콘이 보인다.
- 사용자가 마친 것 (회사 PC): 폴더 `c:\TEMP_PERSONAL\EasyNote`로 이름 바꾸기, Claude 기억 폴더 복사, 메모 폴더 복사, GitHub 저장소 이름 `so686so/EasyNote` (원격 주소도 바꿨다).

#### 닫기 버튼: X를 두 번 눌러야 닫힘 (2026-12-07 고침, SPEC-038 3.6, AC-25)

- 증상 (사용자 보고, 초창기부터): X를 한 번 눌러서는 닫히지 않고 두 번 이상 눌러야 닫혔다. 사용자가 직접 확인한 조건은 항상 맨 위 + 다른 프로그램에 포커스였다.
- 원인: 항상 맨 위인 창은 포커스 없이 보이므로 X를 누르는 클릭이 창도 앞으로 가져온다. 창이 앞으로 오면 `checkOutside`(링크 파일이 밖에서 바뀌었는지 Rust에 묻는 배경 검사)가 시작되고, 바로 뒤의 `confirmClose`가 `alone()` 안에서 "다른 흐름이 도는 중"이라 `false`를 돌려 닫기를 버렸다. 두 번째 클릭 때는 창이 이미 앞이라 검사가 없어 닫혔다.
- 재현 (진단 스크립트, 실제 마우스): 항상 맨 위 + 링크 탭 2개 + 작업 표시줄에 포커스면 네 번 눌러도 안 닫힘 (매번 작업 표시줄을 다시 앞에 둠). 링크가 없거나 앱이 앞이면 한 번에 닫힘. 링크 기능(12-04) 전의 증상은 이번에 재현되지 않았다.
- 고침: [linkController.ts](src/link/linkController.ts)의 `confirmClose`가 돌고 있는 흐름이 배경 검사면 끝날 때까지 기다린 뒤 이어 간다 (`openPath`가 이미 쓰던 방식). 사용자가 연 흐름(선택지 팝업)이 떠 있으면 지금처럼 닫지 않는다 (사용자 결정: 모두 권고안). 파일을 쓰는 코드는 바꾸지 않았다.
- 확인: 단위 507개 (새 테스트 2개, 하나는 고치기 전 코드에서 실패하는 것을 확인), 새 시나리오 `tools/verify/close-button.ps1` 4건, `file-link.ps1` 76건 통과.
- 진단 중에 알게 된 것: `window.__TAURI_INTERNALS__.invoke`는 덮어써지지 않아 개발자 도구 연결로 호출을 가로채 기록할 수 없었다 (덮어쓰기가 조용히 무시된다). 호출을 보려면 앱 코드에 기록을 넣어야 한다. 시나리오에서 `$script:p.MainWindowHandle`이 엉뚱한 창을 가리킨 일이 한 번 있었다 (창 크기가 0으로 읽힘): `close-button.ps1`은 창 크기를 확인하고 누른다.

### 이전 상태 (2026-12-06 밤, 재택 PC. 모두 커밋하고 푸시했다): [SPEC-039](docs/specs/SPEC-039-file-drop.md)(파일 끌어다 놓기) Done. [SPEC-040](docs/specs/SPEC-040-system-commands.md)(명령창의 `>` 시스템 명령) Done. [SPEC-041](docs/specs/SPEC-041-about-patch-log.md)(정보와 변경 기록) Done (2026-12-06 사용자 확인). [SPEC-024](docs/specs/SPEC-024-section-folding.md)(구역 접기)는 그때 초안과 미결 질문 4개의 답까지였다 (2026-12-07에 구현: 위 "지금 상태")

- 사용자 지침 추가 (2026-12-04 밤, [CLAUDE.md](CLAUDE.md) "사용자와 일하는 규칙" 6, 7번): 구현 전에 ① 구현할 내용 ② 더 정할 사항과 권고안 ③ 선택지 상자(`이대로 진행` / 기타 입력)로 보고한다. 구현 뒤 테스트는 영향 범위만, 돌리기 전에 반드시 묻는다. 전체 테스트는 이유와 함께 허락을 받는다.
- 코드: Rust `src-tauri/src/dropped.rs`(WebView2에서 놓은 파일의 경로를 받는다), `main.rs`의 `dropped::listen`. 웹 `src/link/fileDrop.ts`(끄는 동안의 안내, 놓기), `linkController.ts`의 `openPath`/`busy`, `helpCard.ts`의 `show(text, tint)`, `main.ts`.
- **웹뷰에서 Rust로 파일 객체를 넘길 때는 메시지를 문자열로 보낸다** (`chrome.webview.postMessageWithAdditionalObjects("...", files)`). 객체로 보내면 Tauri(wry)의 수신 처리가 실패하고 뒤에 단 수신 처리가 불리지 않는다 (스펙 6절). 배포 빌드에서 웹뷰 안을 볼 때 쓴 방법: 2절의 `--remote-debugging-port` + Node의 `WebSocket`으로 `Runtime.evaluate`.
- 확인 (재택 PC): 단위 468개, Rust 35개, `file-drop.ps1` 22건, `file-link.ps1` 76건 통과. 그 밖의 시나리오와 `perf-idle.ps1`은 미실행. 초기 번들 150.61 KB, 설치 파일 1.36 MiB.
- 자동으로 확인하지 못한 것: 미리보기 창에 놓기(코드 확인만), 경로 없는 파일의 토스트, 대기 메모리. 회사 PC(125%)에서의 `file-drop.ps1`은 2026-12-07에 22건 모두 통과했다 (끌기 시작 창은 앱 창 오른쪽 30px에 뜬다: 화면이 좁으면 자리를 본다).
- 시나리오에서 파일을 놓을 때는 창 가운데를 피한다: 팝업이 마우스 밑에 뜨면 마우스가 올라간 선택지가 골라진다 (`file-drop.ps1`의 `$dropY`).
- **SPEC-040**: 코드 `src/palette/system.ts`(명령 17개의 목록과 찾기), `commands.ts`의 `readSystem`, `palette.ts`(흐린 줄은 건너뛴다), `main.ts`의 `systemActions`/`togglePalette(system)`, `keymap.ts`의 `Ctrl+Shift+P`, `lineMarks.ts`의 `clearLines`. 스펙과 달라져 스펙에 적은 것: 잠긴 탭에서 `Ctrl+/`는 그대로 안내만, `Ctrl+Shift+P`는 열린다. 모두 지우기 두 가지는 `Ctrl+Z`로 되돌릴 수 있다 (SPEC-022 팝업의 `모두 해제`도 함께).
- SPEC-040 확인: 단위 478개, `palette.ps1` 31건 통과. 초기 번들 151.10 KB, 명령창 조각 4.14 KB, 설치 파일 1.36 MiB. 미실행: 링크된 탭에서의 `> save as`/`> unlink file`, `> preview`, `> always on top`의 화면 확인, `perf-idle.ps1`, 조용한 상태의 창 표시 시간 (시나리오에서 1.3~1.8초).
- **SPEC-041**: 코드 `src/about/`(`aboutPanel.ts`, `about.css`, `changelog.ts`), Rust `app_info` 명령, `main.ts`의 `showAbout`, `system.ts`의 두 줄(명령 19개), 루트의 `CHANGELOG.md`, 시나리오 `tools/verify/about.ps1`. CLAUDE.md 작업 방식 4번에 "`Done`으로 바꿀 때 `CHANGELOG.md`에 한 줄"을 넣었다.
- SPEC-041 확인: 단위 482개, Rust 35개, `about.ps1` 8건, `palette.ps1` 31건 통과. 초기 번들 151.34 KB, 설치 파일 1.37 MiB. 미실행: 닫기 버튼(×) 누르기, `perf-idle.ps1`.
- **창 표시 시간** (해소, 2026-12-07): 재택 PC의 시나리오 실행에서 1.3~2.45초가 나왔었다 (예산 1.5초). 회사 PC의 `perf-idle.ps1`에서는 0.75~0.94초로 예산 안이다. 재택 PC 값은 빌드 직후 첫 실행과 PC 차이로 본다.
- **SPEC-024**: 사용자 답(모두 권고안): 접으면 구역의 첫 글자 줄과 구분선이 남는다, `Ctrl+Shift+[` 접기와 `Ctrl+Shift+]` 펼치기, 접힌 상태는 탭마다 세션에 저장, 접기 버튼은 마우스가 줄 번호 영역에 있을 때만(접힌 구역의 버튼은 늘). 구현은 위 "지금 상태".

재택 PC 환경 확인 (2026-12-04 밤): `npm install`, `npm test` 460개, `cargo test` 33개, `npm run tauri build`(설치 파일 1.35 MiB) 모두 통과 (SPEC-039 구현 전). NSIS 단계 실패는 없었다.

**커밋과 푸시를 마쳤다 (2026-12-04 저녁, `origin/main`).** 네 단위로 나눴다: 앱 코드(`5551c1f`. 기능들이 `main.ts`, `theme.css`, `keymap.ts`를 함께 고쳐서 파일 단위로 더 나눌 수 없었다), 검증 시나리오(`8bdb36e`), 스펙과 문서(`bbf37cf`), README와 이미지(`3f6fb73`). README는 사용자가 "초안"으로 두었다: 뒤에 고칠 수 있다.

**사용자가 정한 진행 규칙 (2026-12-04, [CLAUDE.md](CLAUDE.md)의 "사용자와 일하는 규칙"과 4절)**: 마우스나 키보드의 제어권이 필요한 작업(`tools/verify` 시나리오 전부)은 **실행 전에 묻는다**. 질문과 결정 요청은 선택지 + 기타 입력 상자로 묻는다. 테스트는 새로 개발한 것 위주로 하고, 전체 시나리오 테스트는 **사유를 밝히고 허가를 받은 뒤에만** 돌린다.

#### 2026-12-04에 한 일

| 스펙 | 내용 | 코드에서 볼 곳 |
| --- | --- | --- |
| SPEC-038 파일 링크 | 탭과 파일 하나를 연동. 링크 안 된 탭의 버튼은 네 선택지(내용만 가져오기, 링크해서 열기, 내보내고 비우기, 저장하고 링크). 링크된 파일이 없어지면 메모 탭으로 바꿈. 메모 위에 링크한 직후 `Ctrl+Z`는 `메모로 돌아가기`를 물음 (3.8). CP949 파일 읽기와 다시 저장. 링크 해제 직후 `Ctrl+Z`는 묻지 않고 그 파일로 다시 링크 (3.9) | `src/link/linkController.ts`(`canRelink`, `relink`), `main.ts`의 `onUndoAtStart`, Rust 명령 |
| SPEC-042 모드 색 | 보는 탭이 메모면 파랑, 링크면 초록. 앱 틀의 강조는 `--mode`, `--mode-edge`만 쓴다 | `theme.css`, `main.ts`의 `renderLink` (`<body>`에 `mode-link`) |
| SPEC-043 단축키 재배치와 안내 | 잠금 `Alt+L`, 링크 `Ctrl+L`, 강조 모드 `Alt+'`, 문자 복구 `Alt+R`, 항상 맨 위 `Ctrl+P`. `Ctrl`/`Alt`/`Ctrl+Alt`를 0.4초 누르면 꼬리표. 버튼은 `[미리보기][강조 모드] / [링크][잠금]` | `keymap.ts`의 `SHORTCUT_HINTS`, `src/shell/keyHints.ts`, `main.ts`의 `hintsFor` |
| SPEC-044 원형 행동바 | `Ctrl`을 누르고 있으면 마우스 둘레에 도넛(맨 위로, 분할(흐림), 맨 아래로, 미리보기). 조각 위에서 떼면 실행하고 토스트. 최근 3초 안에 마우스를 움직였으면 0.25초에, 아니면 1초 뒤 테두리만 뜨고 마우스를 움직여야 나머지가 뜬다. 가장자리는 반원, 모서리는 사분원(맨 위로, 맨 아래로만). 맨 위·맨 아래는 200ms 스크롤 | `src/shell/radialGeometry.ts`, `radialBar.ts`, `src/editor/scrollGlide.ts`, `keyHints.ts`의 `watchModifiers` |
| SPEC-045 버튼 즉석 도움말 | 오른쪽 아래 버튼 넷과 하단 바의 문자 복구·줄바꿈 위에 마우스를 1초 멈추면, 본문을 모드 색으로 덮고 본문 가운데에 설명 상자. 벗어나면 사라지고 누르면 숨는다. 이 버튼들의 `title`은 없앴다 | `src/shell/helpCard.ts`(도넛과 함께 쓴다), `instantHelp.ts` |
| SPEC-046 Alt 원형 행동바 | `Alt`의 도넛: 위쪽 반 파일 링크, 아래쪽 반 탭 잠금 | `radialGeometry.ts`의 `ALT_RING`, `radialBar.ts`의 `rings` |

그 밖에: 겹침 순서는 덮는 색 510 < 도넛 520 < 설명 상자 530 (CodeMirror의 말풍선 500보다 위). `` Ctrl+` ``은 명령창 키에서 뺐다 (인라인 코드가 쓴다).

#### 전체 회귀 결과 (2026-12-07 밤, 사용자 허락을 받고 무인 실행. 회사 PC 배포 빌드 0.2.0, SPEC-049 디자인 변경까지)

| 구분 | 결과 |
| --- | --- |
| 단위 테스트 | 프런트 572개, Rust 45개 통과 |
| recent-picker (SPEC-049), file-link (SPEC-038) | 20, 76 통과 |
| preview, line-marks, radial-bar, mode-hints | 76, 65, 47, 45 통과 |
| palette, path-click, folding, file-drop, global-shortcut | 31, 28, 26, 22, 21 통과 |
| search-all-tabs, smart-paste, word-suggestion, add-cursor | 14, 12, 12, 10 통과 |
| mojibake-repair, about, paste-line-breaks, table-align | 9, 8, 8, 8 통과 |
| close-button, find-emphasis, highlight-modes, word-suggestion-default | 4, 4, 2, 2 통과 |
| **시나리오 합계** | **23개, 570건 모두 통과 (실패 0, 다시 돌린 것 없음)** |
| perf-idle | 시작 0.80 / 0.74 / 0.76초, 대기 메모리 119 / 106 / 117 MB |
| 크기 | 설치 파일 2.85 MiB (회귀 때). 그림 두 장을 넣고 다시 만든 빌드는 2.99 MiB (3,134,300바이트), 초기 번들 159.11 KB(gzip) |
| 도움말 그림 | `link.open` 53.8 KB, `link.button` 92.2 KB 재촬영, `src/help/gifs`에 넣음 |

기존 시나리오로 확인할 수 없어 남은 것: SPEC-039 AC-11·12, 040 AC-9·10 일부, 041 AC-5 닫기 버튼, 000 AC-14 입력 지연, 사용자 눈 확인 항목, 아래 "재확인 필요" 목록. 시나리오 스크린샷에서 바탕 가림막(`lib.ps1`의 `Show-Backdrop`, 1400×1000, 맨 위 아님) 밖으로 뒤 창이 비치는 것은 판정에 영향이 없다 (로컬 스크린샷만).

#### 전체 검수 결과 (2026-12-04 저녁, 사용자 허가를 받고 실행. 회사 PC 배포 빌드)

| 구분 | 결과 |
| --- | --- |
| 단위 테스트 (프런트) | 460개 통과 |
| radial-bar (SPEC-044, 046) | 47 통과 |
| file-link (SPEC-038) | 76 통과 |
| mode-hints (SPEC-042, 043) | 45 통과 |
| line-marks (SPEC-022) | 65 통과 |
| preview (SPEC-001) | 76 통과 |
| palette (SPEC-005~007) | 15 통과 |
| search-all-tabs (SPEC-032) | 14 통과 |
| smart-paste | 12 통과 |
| word-suggestion, word-suggestion-default | 12, 2 통과 |
| mojibake-repair | 9 통과 |
| table-align, paste-line-breaks | 8, 8 통과 |
| find-emphasis, highlight-modes | 4, 2 통과 |
| **시나리오 합계** | **15개, 396건 모두 통과** |
| perf-idle | 시작 0.76~0.80초, 대기 메모리 107~120 MB (빈 탭, 세 번) |
| 크기 | 설치 파일 1.35 MiB, 초기 JS 149.91 KB(gzip), CSS 4.48 KB |

- 첫 실행에서는 preview 6건과 radial-bar 7건이 실패했다. 둘 다 시나리오 쪽 문제였다 (preview는 옛 키 `Ctrl+Shift+T`와 옛 버튼 자리를 썼고, radial-bar는 가운데 설명 상자가 도넛 색을 가렸고 같은 좌표로 돌려놓은 마우스가 "움직이지 않음"으로 처리됐다). 앱 코드는 고치지 않고 시나리오만 고쳐 두 개를 다시 돌려 통과했다.
- 5만 줄(1.2 MB) 문서를 연 채로는 메모리가 164~288 MB까지 는다 (첫 실행과 다시 돌린 실행을 합친 범위. 다시 돌린 쪽만 보면 177~259 MB). 예산(150 MB)은 빈 탭 대기 기준이다.
- **자동으로 확인하지 않은 것**: 즉석 도움말의 화면 모습 (사용자가 직접 확인), 다시 링크에서 파일이 없어졌거나 탭이 잠긴 경우 (단위 테스트만), 애니메이션 끄기 설정 (코드 확인만).
- 실행이 끝날 때마다 사용자 메모 폴더가 14개 파일로 되돌아왔고 `session.user-keep`은 남지 않았다.

#### 이번에 알게 된 주의 사항

- **이 PC의 모니터는 색 보정을 한다**: 캡처한 색이 CSS 값과 다르다 (`#007acc` → `72,121,197`). 색은 값이 아니라 색상 계열로 본다.
- **`Ctrl+Shift`만 눌렀다 떼면 Windows가 입력기를 바꾼다** (이 PC에는 한국어 입력기가 둘 있다). 그 뒤의 `Ctrl+/` 등이 글자로 들어가 다른 시나리오가 통째로 실패한다. **시나리오에서 `Ctrl+Shift`나 `Alt+Shift`만 눌렀다 떼지 않는다.** 앱도 그 조합으로는 안내를 띄우지 않는다 (SPEC-043 3.3). 둘째 입력기 상태에서는 `Ctrl+/`가 명령창을 열면서 본문에 `/`도 들어간다 (사용자가 실제로 그 입력기를 쓰는지는 확인하지 못했고, 고치지 않았다).
- PowerShell에서 `Diff`는 `Compare-Object`의 별칭이고, 변수 이름은 대소문자를 가리지 않는다 (`lib.ps1`의 `$script:p`를 시나리오의 `$p`가 덮어쓴다). 시나리오에서 `$p`, `Diff`를 쓰지 않는다.
- 앱은 좌표가 그대로인 마우스 이동을 "움직이지 않음"으로 본다 (`radialBar.ts`). 도넛을 띄우기 전에 마우스를 몇 픽셀 떨어진 곳에서 실제로 옮긴다 (`radial-bar.ps1`의 `Pick`). 설명 상자는 늘 본문 가운데에 떠서 도넛을 덮으므로, 색을 읽는 검사는 도넛을 가운데에서 떨어진 곳에 띄운다.
- 단축키나 버튼 자리를 바꾸면 그것을 쓰는 시나리오도 같이 고친다 (preview 시나리오가 이것 때문에 실패했다).
- file-link 시나리오는 파일 창의 이름 칸에 경로를 직접 써넣는다 (클립보드 방식은 실행 중 다른 복사와 겹쳐 깨졌고, 써넣은 뒤 키를 한 번 눌러 줘야 저장 창이 바뀐 이름을 받아들인다).
- 실수로 `npx prettier`를 돌려 `src/main.ts`의 줄 나눔이 바뀌었다 (프로젝트에는 prettier가 없다). 폭 112로 다시 맞추고 커밋본과 달라진 두 곳을 손으로 고쳤다. 동작은 같다. **이 프로젝트에서 포매터를 돌리지 않는다.**
- 오후에 팔레트 시나리오가 도는 중에 사용자가 실행을 끊어 `session.user-keep`이 남았다. 두 폴더를 확인하고(시험 폴더에는 시험 글뿐) 손으로 되돌렸다 (14개 파일). 남아 있으면 지우지 말고 먼저 들여다본다.
### 그 전에 끝난 것: SPEC-001 미리보기, SPEC-032 전체 탭 검색, SPEC-022 줄 표시와 줄 고정 (모두 Done, 2026-12-04 사용자 확인)

**SPEC-022 확인 중 변경 (2026-12-04, 반영하고 다시 검증함. 사용자 확인 완료)**: 제한 표시 100줄/고정 30줄, 범위 잘라내기의 해제 토스트(표시와 고정 따로), 줄 단위 잘라내기·붙여넣기에서 상태 되살리기(`src/editor/lineMarks.ts`의 `carried`, 앱 전체에 하나), 편집으로 없어진 표시·고정을 실행 취소로 되살리기(`invertedEffects`), `Alt+↑/↓`에서 양쪽 상태 지키기(`mapMovedLines`), 띠의 회색 배경, 고정 줄로 갈 때 파란 깜빡임(`goToPinnedLine`), 아래쪽 고정 줄 하나를 맨 아래에(`pinBand.ts`의 `lowerPin`), 팝업의 `A`/`D`/`F`. 단위 테스트 391개, `tools/verify/line-marks.ps1` 65건 통과. 이 시나리오는 잘라내기와 붙여넣기를 하므로 클립보드의 글을 저장했다 되돌린다 (그림 등 글이 아닌 내용은 되돌리지 못한다). 한글 입력 상태에서의 팝업 `A`/`D`/`F`는 자동으로 확인하지 못했다.

[SPEC-001](docs/specs/SPEC-001-preview.md)을 사용자가 승인했고 (2026-12-04: 글자 줄 아래의 `---`, `===`는 표준대로 제목, 체크박스는 누를 수 있게, 나머지는 권고안) 구현과 자동 확인을 마쳤다. **회사 PC에서 두 가지(옮기기 버튼 규칙, 넓게 보기 버튼)를 더 반영한 뒤 사용자가 확인해 `Done`이 됐다.** 다음 스펙 [SPEC-032](docs/specs/SPEC-032-search-all-tabs.md)(전체 탭 검색)는 사용자가 권고안대로 승인해 구현했고 사용자가 확인해 `Done`이 됐다. 그다음 스펙 [SPEC-022](docs/specs/SPEC-022-line-marks-pins.md)(줄 표시와 줄 고정)는 사용자가 다섯 가지를 바꿔 승인했고(본문 줄도 칠하기, 고정 줄 위아래 선, `Ctrl+H` 줄 표시·`Ctrl+M` 줄 고정·`Ctrl+Alt+↑/↓` 고정 줄 이동, 화면 가운데의 공통 선택지 팝업 REQ-64, **`Ctrl+H`를 바꾸기에서 뗌**) 구현과 자동 확인을 마쳐 **사용자 확인을 기다린다**. 코드: `src/editor/lineMarks.ts`(상태, 장식, 명령), `src/editor/pinBand.ts`(띠), `src/shell/optionPopup.ts`(공통 팝업, 처음 열 때 읽는다. 뒤의 스펙에서 메뉴가 필요하면 이것을 쓴다), `main.ts`의 `openLineMenu`, 세션의 `tabs[].marks`/`pins`. 확인: `tools/verify/line-marks.ps1`. `Ctrl+Alt+←/→`는 탭 사이 이동에 쓸 예정이라 비워 둔다 (사용자 예고). (SPEC-032의 코드: `src/search/searchTabs.ts`, `src/search/sidebar.ts`(처음 열 때 읽는다), `main.ts`의 `goToResult`, `locationNav.ts`의 `during`, `tabs.ts`의 `doc`/`name`, `index.html`의 `#body`. 확인: `tools/verify/search-all-tabs.ps1`). 회사 PC의 변경은 아직 커밋하지 않았다. (그 전 기록: 재택 PC에서 써 보며 세 가지를 더 요청했고 모두 반영했다. "확인 완료"라는 말은 아직 없다). 여기까지 커밋하고 푸시했다 (2026-12-04).

- 코드 (Rust): `src-tauri/src/preview.rs`(창 만들기·보이기·닫기·너비, 자리 계산 `place`), `main.rs`(EasyNote 창이 움직이면 `relayout`, 닫히면 미리보기도 닫기, `main_only`), `capabilities/preview.json`, `tauri.conf.json`(CSP `img-src`).
- 코드 (웹): `preview.html`, `src/preview/`의 `page.ts`(미리보기 창의 페이지), `render.ts`(markdown-it 설정, 줄 번호, 체크박스, 이미지), `scrollMap.ts`, `messages.ts`(창 사이 이벤트), `controller.ts`(EasyNote 창 쪽), `editorScroll.ts`, `taskToggle.ts`, `previewSettings.ts`. `src/shell/previewButton.ts`, `keymap.ts`(`Ctrl+'`), `sessionState.ts`(`settings.preview`), `main.ts`, `vite.config.ts`(입구 둘).
- 자동 확인: `tools/verify/preview.ps1` 모두 통과 (한글 입력, 창 따라다니기, 체크박스, 너비 끌기, 1 MB, 이미지, 링크, 다시 켜기 포함). 기존 시나리오(팔레트, 강조 모드, 표 정렬, 단어 제안) 실패 없음. 단위 테스트 349개, Rust 테스트 22개 통과.
- 실측: 초기 번들 135.39 KB + 함께 쓰는 조각 1.75 KB, 미리보기 페이지 49.64 KB, 설치 파일 1.28 MiB. 창 표시 1.1~1.25초 (연 채로 시작해도 같다), 미리보기 열기 0.10~0.15초, 1 MB 0.3~0.4초. 메모리 닫힘 96~97 MB, 열림 130~134 MB.
- 스펙에 더한 것 (사용자에게 알렸다): 15만 자 이상은 화면에 보이는 300줄을 먼저 그린 뒤 전체를 그린다. 2만 자 이상은 미리보기를 접근성 정보에서 뺀다 (이유는 2절 "코드에서 알아 둘 것"과 스펙 3.7). 세션 명령은 EasyNote 창만 부를 수 있다.
- 사용자가 확인하다 요청한 것 (2026-12-04, 구현하고 자동 확인함): 웹 링크를 누르면 확인 창을 띄우고 허락하면 기본 브라우저로 연다 (`open_link`, Rust에서 `http(s)`인지 다시 확인하고 `ShellExecuteW`로 넘긴다. `src/preview/links.ts`), 띠에 닫기 버튼과 반대쪽으로 옮기기 버튼(고른 쪽은 `settings.preview.side`, Rust의 `set_preview_side`와 `place`의 `prefer`), 너비를 한 번 끈 뒤에는 다시 바뀌지 않던 버그 수정 (`page.ts`의 `sendWidth`. 사용자는 "모니터를 옮긴 뒤"라고 알렸지만 모니터와는 무관했다). `열기`는 브라우저를 띄우므로 시나리오에 넣지 않고 한 번 따로 확인했다.
- 회사 PC에서 더한 것 (2026-12-04, 사용자 요청. 구현하고 자동 확인함, 커밋 전): **옮기기 버튼은 자리가 없어도 옮긴다.** 버튼을 누르면 지금 있는 쪽의 반대쪽으로 가고, 바깥에 자리가 없으면 그쪽 화면 끝에 맞춰 EasyNote 창 위에 겹친다. 버튼으로 고른 쪽은 창을 옮겨도 지킨다 (`settings.preview.pinned`). 버튼을 누른 적이 없으면 예전대로 자리가 없을 때 반대쪽으로 간다. Rust: `place(..., pinned)`, `flip_target`, 명령 `flip_preview`(`set_preview_side`를 대체), `Side::OverRight`(`over-right`). 스펙 3.2, AC-22, AC-23.
- 같은 날 더한 것 (사용자 요청, 자동 확인함, 커밋 전): **넓게 보기 버튼(⇗)**. 띠의 옮기기 버튼 왼쪽. 누르면 미리보기가 EasyNote 창을 덮는 데까지 넓어지고 다시 누르면 돌아온다. 기억하지 않는다 (닫으면 풀린다). Rust: `widen`, 상태 `wide`, 명령 `toggle_preview_wide`. 스펙 3.2, AC-24.
- `lib.ps1`의 `Park`는 창 크기를 CSS px로 받는다 (배율을 곱한다). 시나리오의 누를 자리가 100%와 125%에서 같아지게 하려는 것이다.
- `tools/verify/*.ps1`은 **BOM이 있는 UTF-8**로 저장해야 한다. BOM이 없으면 PowerShell 5.1이 한글을 잘못 읽어 구문 오류가 난다.
- 겹쳐 있을 때 알아 둘 것: 오른쪽 화면 끝에 겹치면 미리보기가 EasyNote 창의 제목 표시줄 버튼(최소화, 최대화, 닫기)과 오른쪽 아래 버튼들을 가린다. 사용자에게 알렸다.
- 사용자가 봐야 하는 것: 스크롤이 서로 따라오는 느낌(떨림, 어긋남), EasyNote 창을 끌 때 미리보기가 따라오는 모습, 가장자리를 끌어 너비 바꾸기, GitHub 다크 모양, 1 MB에서 고친 것이 2~3초 뒤에 보이는 것.
- 사용자가 확인하면: 스펙과 [docs/specs/README.md](docs/specs/README.md)를 `Done`으로, README의 "구현 예정"에 있는 미리보기를 구현된 기능으로 옮긴다.

### 직전에 끝난 것: SPEC-005, 006, 007 명령 팔레트

[SPEC-005](docs/specs/SPEC-005-command-palette.md)(팔레트), [SPEC-006](docs/specs/SPEC-006-palette-calc.md)(계산), [SPEC-007](docs/specs/SPEC-007-palette-jamo.md)(자모 역변환)을 구현하고 자동 확인을 마쳤으며, 사용자가 확인했다 (2026-12-04 "다음 진행해").

- 경과 (모두 2026-12-04): SPEC-005를 권고안대로 승인받아 17종 항목으로 구현 → 사용자가 바꿨다: 화면 가운데 반투명 창, 항목은 표·링크·이미지·지금의 4종, `now`·`date`·`time`은 모두 `YYYY-MM-DD HH:mm:SS`, 링크·이미지는 `Tab`으로 `[]`와 `()` 사이 이동과 반투명 안내, `table 3 5`, 숫자나 `(`로 시작하면 계산, `ㅅ뮤ㅣㄷ`도 `table`, 명령을 더하기 쉬운 구조. SPEC-006과 007은 이 요청으로 **초안 승인 없이 바로 구현**했고 미결 질문은 권고안대로 넣었다 (스펙 7절. 사용자가 확인하며 바꿀 수 있다).
- 코드: `src/palette/commands.ts`(명령 목록 `COMMANDS`, 입력 해석기 `READERS`, 찾기 `resolve`), `insert.ts`(표·링크·글 넣기), `calc.ts`, `jamo.ts`, `palette.ts`(창. 처음 `Ctrl+/`를 누를 때 읽는다). `src/editor/linkFields.ts`(링크의 `Tab` 이동), `src/editor/hintNote.ts`(커서 위 반투명 안내의 공통 모양), `keymap.ts`(`palette` 단축키, `Tab`·`Esc` 순서), `main.ts`(`togglePalette`).
- **명령을 더하는 법**: 이름으로 찾는 명령은 `COMMANDS`에 객체 하나, 입력 전체를 읽는 종류(계산 같은 것)는 `READERS`에 함수 하나. 본문을 바꾸지 않는 앱 기능을 넣을 때는 `Entry`에 실행 함수를 더한다 (SPEC-005 6절).
- 자동 확인: `tools/verify/palette.ps1` 모두 통과 (한글 조합 중 `Enter`, 한글 상태의 `table 2 1` 포함). 단위 테스트 321개 통과. 초기 번들 135.20 KB, 팔레트 조각 3.19 KB.
- 사용자가 봐야 하는 것: 반투명 정도(글 위에 겹쳤을 때), 목록 끝에서 `↑`/`↓`가 도는 것, 링크의 `Tab` 이동 사용감과 `Esc`로 끝내기, 원래 있던 링크에서는 `Tab`이 평소대로인지.

같은 날 사용자 요청으로 SPEC-008에 두 가지를 더했다 (함께 확인받았다).

- **표 칸 안내** (3.7, `src/editor/tableHint.ts`, `tableKeys.ts`의 `tablePlaceAt`): 테이블 안의 커서 위에 `Tab 오른쪽 칸 · Enter 아래에 줄 추가` 같은 반투명 안내.
- **머리 줄에서 열 늘리기** (3.8, `tableKeys.ts`의 `headerColumn`): 머리 줄의 칸 수가 입력으로 늘면 구분 줄도 같이 늘린다. 키 처리가 아니라 **변경에 덧붙이는 방식**(`transactionFilter`)이다. 처음에는 `|` 키만 가로챘는데, 마지막 `|` 뒤에 글자를 쳐도 칸이 늘고 한글 조합 중에는 키를 가로채면 안 되기 때문에 바꿨다.
- 커서 위 안내(단어 제안, 표, 링크)는 에디터 영역 안에만 뜬다 (`tooltips({ tooltipSpace })`. 맨 윗줄에서는 아래에 뜬다). 안내의 CSS는 `.cm-tooltip.cm-hint-note`처럼 말풍선 요소 자체에 건다 (말풍선의 DOM이 곧 그 요소다. `:has()`로 걸면 먹지 않는다).
- Claude Code에서 스크립트로 파일을 만들 때 역슬래시 두 개는 하나로 줄어든다. 테스트 글에 역슬래시가 필요하면 `String.fromCharCode(92)`로 만든다.

### 직전에 끝난 것: SPEC-017 단어 자동 제안

SPEC-004, 036, 002, 003, 008, 027, 017은 사용자가 확인해 `Done`이 됐다 (2026-12-03~04, 재택 PC). 실행해 보지 않고 코드로만 확인한 것: SPEC-004 AC-12(색상 변수를 바꾸면 색이 바뀐다), SPEC-036 AC-10의 "다시 실행하면 버튼이 꺼져 있다", SPEC-003 AC-12의 "하단 바가 주황색일 때의 버튼".

SPEC-002를 확인하다 기존 문제 하나를 찾아 고쳤다: 약 4,700줄 아래의 본문 글자가 보이지 않던 것 (SPEC-020의 자르기 영역 한도. SPEC-002 3.5에 기록).

[SPEC-017](docs/specs/SPEC-017-word-suggestion.md)은 사용자가 승인했고(2026-12-03, 모두 권고안) 구현과 자동 확인을 마쳤으며, 사용자가 확인했다 (2026-12-04).

- 코드: `src/editor/wordSuggest.ts`, `src/editor/keymap.ts`(`Tab`, `Esc`), `src/editor/editor.ts`, `src/main.ts`(찾기 창 `Esc`가 비켜 주기), `src/theme.css`.
- 자동 확인: `tools/verify/word-suggestion.ps1` (한글을 켠 설정), `tools/verify/word-suggestion-default.ps1` (기본 설정) 모두 통과. 단위 테스트 282개 통과. 초기 번들 133.84 KB.
- 사용자 요청으로 승인 뒤에 바꾼 것 (2026-12-03, 스펙과 REQ-24에 반영): 대소문자를 구분하지 않고 찾되 친 글자는 그대로 둔다. 후보가 2개 이상이면 `1/3 · Ctrl 다음` 안내를 띄우고 `Ctrl`만 눌렀다 떼면 다음 후보로 돈다. 안내는 반투명하고 `Tab 완성 · Esc 취소`도 알려 준다. 후보가 하나일 때도 `Tab 완성 · Esc 취소` 안내는 뜬다 (2026-12-04). 제안은 한글과 영어를 따로 켜고 끈다: 기본은 영어만, 값은 `session.json`의 `settings.wordSuggest`, 화면은 SPEC-025에서 만들고 `editor.setSuggestLanguages()`를 부르면 된다 (2026-12-04 사용자 요청, 스펙 3.6). 한글 확인 시나리오는 이 값을 켠 `session.json`을 미리 써 두고 돈다. 후보가 여럿인 동안의 `Ctrl+Tab`은 탭을 바꾸지 않고 후보를 받아들인다 (`main.ts`의 창 단위 키 처리).
- 한글 조합 중에는 에디터가 키 이벤트를 확장에 넘기지 않고, 키 이름도 `Process`로 온다. 조합 중에도 들어야 하는 키는 본문 요소에서 직접 듣고 글쇠 코드로 알아본다. 스크립트로 그런 키를 보낼 때는 `keybd_event`에 스캔 코드를 넣어야 한다 (`Ctrl`은 0x1D).
- 걱정했던 한글 조합 중의 표시는 문제없이 됐다. 물러나는 방법은 쓰지 않았다.
- **한글 입력을 스크립트로 확인할 수 있다**: 한/영 키(`keybd_event`로 VK 0x15)를 누른 뒤 `Send-Keys`로 자판 글쇠(`vmfh` = 프로)를 보내면 실제 입력기를 거친다 (`word-suggestion.ps1`의 `Toggle-Hangul`). 앱은 영문 상태로 시작한다. SPEC-008 AC-14처럼 "자동으로 확인할 수 없다"고 했던 한글 조합 항목도 앞으로는 이 방법으로 확인한다.

앞 스펙들에서 남겨 둘 것:

- REQ-46(HTML → 마크다운)은 하지 않기로 했다 (요구 사항 목록에 반영).
- 에디터의 갱신 구독자(`updateListener`) 안에서 곧바로 `dispatch`하면 뒤에 등록된 구독자(하단 바의 줄·열 표시 등)가 옛 상태로 덮어쓴다. 뒤따르는 편집은 `queueMicrotask`로 미룬다.
- 확인 스크립트가 "window could not be brought to the front"로 중단되면 그대로 다시 돌린다 (두 번 겪었고 다시 돌리면 됐다).

- 표 변환은 SPEC-008의 `formatTable`(`src/editor/tableFormat.ts`)을 쓴다.

SPEC-003에서 남겨 둘 것:

- Node의 `euc-kr` 디코더는 흔히 쓰는 2,350자만 안다 (웹뷰는 CP949 전체). `똠`, `뷁` 같은 글자는 단위 테스트가 아니라 앱 시나리오(`tools/verify/mojibake-repair.ps1`)로 확인한다.
- PowerShell은 둥근 따옴표(`“ ”`)를 문자열 따옴표로 읽는다. 시나리오에 이 글자가 필요하면 `[char]0x201C`로 만든다.
- 깨질 때 보이지 않는 제어 문자가 섞이는 글자(`인`, `“`)의 깨진 모습은 문서에 적을 수 없다 (적으면 그 문자가 빠진다). 테스트 자료는 코드에서 만들어 쓴다.

### 사용자 결정 (2026-12-03, 재택)

- `Alt+Z`(자동 줄바꿈)는 그대로 둔다. 재택 PC에서 NVIDIA 오버레이 단축키와 겹치지만 바꾸지 않는다.
- 커밋 작성자는 `so686so`다 (메일은 GitHub noreply 주소. 이 PC는 git 작성자가 비어 있으므로 커밋할 때 이 저장소에만 설정한다).

### 다음 순서

**다른 PC에서 이어갈 때 (2026-12-07 이후)**: 먼저 회사 PC의 작업이 커밋·푸시됐는지 확인한다 (2026-12-07 밤: 커밋은 `1b0c972`까지, 푸시 전, 문서 정리는 커밋 전). 그다음 `git pull` → `npm install` → `npm test`(556) → `src-tauri`에서 `cargo test`(43) → `npm run tauri build`. 할 일은 아래 15번부터다. 이름이 바뀌었으니 재택 PC에서는 로컬 폴더 이름, Claude 기억 폴더, 메모 폴더(`com.lucidnote.app` → `com.easynote.app`)도 회사 PC처럼 옮긴다 (1절, 2절). 화면을 조작하는 `tools/verify` 시나리오는 돌리기 전에 매번 사용자에게 묻는다 ([CLAUDE.md](CLAUDE.md) 규칙 6, 7).

(2026-12-04 밤의 안내) 재택 PC에서만 겪은 것은 2절에 있다: Git Bash가 아니라 PowerShell에서 돌린다, NVIDIA 오버레이가 `Alt+Z`와 겹친다, 첫 빌드가 NSIS 단계에서 한 번 실패할 수 있다. 오늘 만든 시나리오(mode-hints, radial-bar, file-link, line-marks, search-all-tabs, readme-shots)는 **재택 PC에서 돌려 본 적이 없다**: 배율과 모니터 색 보정이 달라 좌표나 색 판정이 어긋날 수 있으니, 실패하면 앱보다 시나리오를 먼저 의심한다.

1. (끝남, 2026-12-04) 회사 PC에서 `npm install`, `npm test`, `npm run tauri build`가 되고 `tools/verify/preview.ps1`이 모두 통과하는 것을 확인했다 (주 모니터 125%, 둘째 모니터 100%. 배율이 다른 모니터 사이를 옮기는 경우 포함).
2. (끝남, 2026-12-04) SPEC-001 `Done`. README의 미리보기를 구현된 기능으로 옮겼다. SPEC-032도 `Done`. SPEC-022를 구현했다: 사용자가 확인하면 `Done`으로 바꾸고 README의 "구현 예정"에서 옮긴 뒤 다음 스펙(SPEC-024 구역 접기) 초안을 쓴다.
3. (끝남, 2026-12-04) SPEC-022 `Done`.
4. (끝남, 2026-12-04) SPEC-038, 042, 043 `Done`.
5. (끝남, 2026-12-04) SPEC-044, 045 `Done` (사용자 확인).
6. (끝남, 2026-12-04) SPEC-046과 SPEC-038 3.9 `Done` (전체 시나리오 검수 뒤 사용자 확인).
7. (끝남, 2026-12-04. 사용자가 초안으로 두기로 함) README 형식 변경: 핵심 기능 네 가지를 위에 두고 GIF와 화면을 넣었다. 이미지는 `tools/verify/readme-shots.ps1`로 찍는다 (`run.ps1`로 시작. 검사가 아니라 촬영이고, ffmpeg 없이 스크립트 안의 GIF 작성기로 묶는다. `README_SHOTS=wrap,table`처럼 일부만 다시 찍을 수 있다. 결과에서 고른 것을 `docs/images`로 손으로 복사한다). **남은 자리**: Custom Syntax 화면(SPEC-037 뒤), 도움말 화면(`F1`, `> help`. 도움말의 `F1` 키는 아직 요구 사항과 스펙에 없다: 만들 때 먼저 등록한다).
8. (끝남, 2026-12-04) 오늘 작업을 네 단위로 커밋하고 푸시했다. 인계 방법 최종 점검은 사용자가 따로 지시하면 한다.
9. (끝남, 2026-12-04) SPEC-039 `Done`. SPEC-040 `Done`. 다음은 SPEC-041 (구현 끝, 사용자 확인 대기). 그 뒤는 [docs/specs/README.md](docs/specs/README.md)의 "권장 작성 순서"를 따른다: 038 → 039 → 040 → 041 → 024, 021 → 028 → 012 → 013 → 025 → 037 → 023.
10. (끝남, 2026-12-06. SPEC-041 `Done`. 창 표시 시간 재측정은 사용자가 "재지 않음"을 골라 미실행으로 남았다) SPEC-041 사용자 확인 받기 (`Ctrl+Shift+P` → `about`, `patch`. `CHANGELOG.md`의 표현도 함께). 확인되면 스펙과 `docs/specs/README.md`를 `Done`으로, README의 "구현 예정"에서 옮긴다. 이어서 **창 표시 시간 재측정** (허락을 받고 조용한 상태에서 여러 번. 재택 PC 시나리오에서 1.3~2.45초가 나왔다, 예산 1.5초)과 SPEC-024(구역 접기) 초안.
11. (끝남, 2026-12-06) SPEC-039, 040, 041의 작업을 네 단위로 커밋하고 푸시했다 (코드, 시나리오, 문서, 인계). 같은 날 밤 SPEC-041 `Done`과 SPEC-024 초안을 한 번 더 커밋하고 푸시했다.
12. (끝남, 2026-12-07 회사 PC) SPEC-024 구현과 자동 검증 (승인은 모두 권고안). 같은 날 SPEC-039~041 시나리오와 `perf-idle.ps1`을 회사 PC에서 처음 돌려 모두 통과했다 (창 표시 0.75~0.94초).
13. (끝남, 2026-12-07 회사 PC) 이름 변경 LucidNote → EasyNote와 아이콘. 사용자가 로컬 폴더, 기억 폴더, 메모 폴더, GitHub 저장소 이름을 옮겼다.
14. (끝남, 2026-12-07) SPEC-024 사용자 확인 → `Done`, `CHANGELOG.md` 한 줄, README 옮기기. 아이콘을 사용자의 `EasyNoteIcon.ico`로 바꿨다. 닫기 버튼 버그를 고쳤다 (SPEC-038 AC-25). 커밋은 사용자가 요청할 때 (이름 변경과 아이콘, SPEC-024, 닫기 버그, 인계 문서로 나누는 것을 권한다).
15. **SPEC-047 커서 추가와 고정 줄 이동 키 (2026-12-07, Opus)**: SPEC-021 전에 사용자가 요청했다. `Ctrl+Alt+↑/↓`로 위아래 줄에 커서를 더한다 (`src/editor/addCursor.ts`, 열은 VS Code처럼 화면 칸 수로 센다: 한글·전각·이모지 2칸. 줄 끝끼리 이어진다). 고정 줄 이동은 `Ctrl+PageUp/PageDown`으로 옮겼다. 단위 525개, `add-cursor.ps1` 10/10, `line-marks.ps1` 전부, `mode-hints.ps1` 전부 통과. 사용자 확인 중 한글을 VS Code처럼 2칸으로 바꿨다. **2026-12-07 사용자 확인으로 `Done`**. 글꼴(한글 폭이 영문 2배인 것)은 설정 창 SPEC-025에서 다룬다 (사용자 예고). 커밋함.
16. **SPEC-021 경로 `Ctrl+클릭` (2026-12-07, Opus)**: 위 "작업 분할"의 4번. 사용자 확인을 두 번 거치며 정책을 바꿨다 (스펙 3.7). **2026-12-07 사용자 확인으로 `Done`**, 커밋함. 다음은 5번 SPEC-028, 6번 SPEC-013 순서.

### 나중으로 미뤄 둔 요구

| 요구 | 내용 | 스펙 |
| --- | --- | --- |
| REQ-59 | 코드 블록 안의 언어별 구문 강조 (지연 로드) | SPEC-034 |
| REQ-60 | 설정 창에서 탭 잠금 기능 켜기/끄기 | SPEC-025 |
| REQ-80~82 | 자동 업데이트, 설치 파일 배포, 코드 서명 (2026-12-07 등록만) | 미작성 (Fable 몫) |

### 남은 확인 (2026-12-07 집계)

`Done`이지만 아직 돌리지 못했거나 "코드 확인", "사용자 확인 필요"로만 남은 AC다 (CLAUDE.md SDD 4). 화면을 차지하므로 허락을 받아 한 번에 돌린다. (SPEC-039 AC-11 보안 확인은 2026-12-09 Rust 테스트로 마쳤다.) 스펙 목록의 "남은 확인" 칸이 이 표의 수와 같다. 스펙 현재형 정리로 검증 기록에 "옛 키로 검증, 재확인 필요"가 붙은 행은 아래 수에 아직 넣지 않았다 (스펙마다 그 메모를 확인한다).

| 스펙 | 수 | AC와 사유 |
| --- | --- | --- |
| 001 | 3 | AC-2 색과 모양, AC-5 떨림 없이 따라옴, AC-8 창을 끌 때 따라옴: 사용자 확인 필요 |
| 005 | 1 | AC-1 비치는 정도 (사용자 확인) |
| 014 | 1 | AC-14 모니터를 떼는 상황 미확인 |
| 017 | 2 | AC-13 체감·재측정, AC-18 실제 키보드 (사용자 확인) |
| 022 | 1 | AC-21 한글 상태 수동 확인 |
| 044 | 1 | AC-2 스크롤 느낌 사용자 확인 대기 |
| 045 | 6 | AC-1~6 체크 전 (화면은 사용자 확인 대기, AC-6은 radial-bar 47건으로 확인됐다는 기록만) |
| 025 | 3 | `Esc`·탭 잠금에 걸린 기존 시나리오 17개 재실행(약 40분, 스펙 9절 목록), 잠금 기능이 꺼졌을 때 `Alt` 원형 행동바 조각과 `Alt+L` 꼬리표의 흐림, 한글 입력기로 한글 제안 (사용자 확인) |
| 053 | 1 | AC-3 토스트 문구 `하이라이트 N줄을 지웠습니다`: 코드 확인 |
| 056 | 1 | AC-6 테이블 칸·단어 제안의 `Tab`이 그대로인지: 코드 확인 (`table-align.ps1`, `word-suggestion.ps1` 미실행) |

합계 10개 스펙 20건 (2026-12-09: 053의 1건, 056의 1건을 더했다. 2026-12-09: 자동으로 돌릴 수 있는 25건을 확인해 뺐다. 000 AC-14, 003 AC-6, 004 AC-12, 005 AC-10·11·15·16, 006 AC-2, 008 AC-19·20, 015 AC-14, 017 AC-5·19, 022 AC-7, 032 AC-6, 036 AC-10, 039 AC-11·12, 040 AC-9·10, 041 AC-5, 042 AC-1·5, 044 AC-11, 050 AC-2. 시나리오 `remaining-palette`, `remaining-editor`, `remaining-marks`, `remaining-colors`, `drop-preview`와 Rust 테스트. 같은 날 034의 AC-9를 `code-languages-big`으로, 037의 AC-13을 `custom-syntax-big`으로 확인해 뺐다. 2026-12-08: 037의 1건, 050의 1건, 034의 1건, 025의 3건을 더했다. 2026-12-07 밤: 020·039·040·041·045의 시작 시간·대기 메모리를 `perf-idle`로 재서 뺐다. 049의 그림 확인은 2026-12-08 사용자가 마쳤다).

- **2026-12-10 아이콘 바꿈 뒤 그림**: 미리보기 버튼이 창 전체를 찍은 도움말 그림 약 24장에 옛 책 아이콘으로 흐리게 남아 있다 (`text.repair`, `table.align`, `find.*`, `move.*`, `mark.pin`, `mark.pinJump`, `view.lineCount`, `tab.lock`, `link.*`, `view.wrap`, `palette.*`, `help.open`, `settings.open` 등). 다음 일괄 촬영 때 다시 찍는다.
- **SPEC-059 진행판 3건**: 화면의 모양(AC-1), 직전 블록 색(AC-2), 다음 실행의 예상 소요(AC-6).

스펙 현재형 정리(2026-12-07 밤)에서 새로 "재확인 필요"가 붙은 것 (위 수에는 넣지 않았다. 남은 확인을 돌릴 때 함께 본다. 2026-12-09에 020 AC-3, 015 AC-14, 022 AC-19·12, 031 AC-1, 021 AC-4·5, 044 3.3을 다시 확인해 뺐다):

- SPEC-004 AC-14: 즉석 도움말 화면 (SPEC-045가 사용자 확인 대기)
- (해결) SPEC-010 3.2의 `Esc`: 2026-12-07 사용자 결정으로 문서를 코드(주 선택을 남김)에 맞췄다

- **SPEC-062 2건** (2026-12-10): 실제 업데이트 뒤의 팝업(AC-1), 빌드 0.3.0에서 "본 버전이 없는 세션"의 팝업 화면(AC-7). 첫 릴리스 뒤에 본다. SPEC-060과 061의 릴리스가 있어야 하는 확인은 그 스펙이 `In Progress`라 여기 세지 않았다.

- **SPEC-063 5건** (2026-12-10): 쪽지가 떠 있는 줄에서 창을 열었을 때의 겹침(AC-2), 웹으로 열기와 폴더 열기 누르기(AC-3, AC-4), 설정의 현재 버전 칸을 위아래로 고친 뒤의 화면(AC-10), `perf-idle`(AC-12). 함께: `settings.ps1`, `settings-colors.ps1`을 되돌린 키 횟수로 한 번 돌리기.

### 남은 일 (2026-12-07)

- **작업 중 메모리 기준** (사용자 결정: 지금은 기록만): 빈 탭 대기(150 MB) 말고 "1 MB 문서를 열고 찾기·미리보기를 쓴 뒤" 같은 기준을 정하고, SPEC-001·032·043에서 본 증가의 원인을 가려 본다. SPEC-012 화면 분할 전에 한다. 재려면 화면 제어권이 필요하다.

### 실측

- **2026-12-07 밤, 회사 PC 배포 빌드 0.2.0 (SPEC-049까지)**: 설치 파일 2.99 MiB (3,134,300바이트, 그림 두 장을 넣고 다시 만든 빌드), 초기 번들 159.11 KB(gzip), 창 표시 0.74~0.80초 (그림 넣기 전 빌드에서 잼. 그림은 지연 로드), 대기 메모리 106~119 MB (`perf-idle.ps1` 세 번), 단위 테스트 572개, Rust 45개. 그림 71장, 합계 1.78 MB (`link.open`, `link.button` 추가, 지연 로드).
- **2026-12-07 밤, 회사 PC (SPEC-013 진행 중, 도움말 그림 69장)**: 설치 파일 2.84 MiB (2,980,933바이트), 초기 번들 158.37 KB(gzip) + CSS 4.64 KB, 그림 합계 1.63 MB(지연 로드), 단위 테스트 556개. Rust 43개는 SPEC-028 때 값 (그 뒤 Rust 코드는 바뀌지 않았다). 창 표시와 메모리는 다시 재지 않았다 (도움말은 지연 로드).
- **2026-12-07, 회사 PC 배포 빌드 (SPEC-024와 이름 변경까지)**: 설치 파일 1.37 MiB, 초기 번들 154.35 KB(gzip) + CSS 4.51 KB, 창 표시 0.75~0.94초, 대기 메모리 105~117 MB (`perf-idle.ps1` 두 번, 세 번씩), 단위 테스트 505개, Rust 35개.
- **2026-12-05, 재택 PC 배포 빌드 (SPEC-041까지)**: 설치 파일 1.37 MiB, 초기 번들 151.34 KB(gzip), 단위 테스트 482개, Rust 35개. 창 표시는 빌드 직후 시나리오에서 1.3~2.45초 (2026-12-07 회사 PC 측정으로 해소: 위 줄), 대기 메모리 미측정.
- **2026-12-04 저녁, 회사 PC 배포 빌드 (SPEC-046까지)**: 설치 파일 1.35 MiB, 초기 번들 149.91 KB(gzip) + CSS 4.48 KB, 창 표시 0.76~0.80초, 대기 메모리 107~120 MB, 단위 테스트 460개 통과.
- 2026-12-03, 회사 PC: 설치 파일 1.21 MiB, 초기 번들 124.59 KB, 창 표시 0.8~1.0초, 단위 테스트 178개. SPEC-002 뒤(재택 PC): 번들 125.21 KB, 창 표시 1.15~1.41초. 창 표시는 PC가 달라 바로 견줄 수 없다.
- 예산은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있다.
## 4. 사용자와 일하는 방식

[CLAUDE.md](CLAUDE.md)의 SDD 절차에 더해, 지금까지 이렇게 진행했다.

- 대화, 문서, 화면 문자열은 한국어. 코드 식별자와 커밋 메시지는 영어.
- 스펙 초안의 미결 질문마다 **권고안**을 붙인다. 사용자가 "승인"만 하면 모두 권고안으로 간다.
- 구현 뒤에는 배포 빌드를 만들어 스크립트로 조작하고 캡처로 확인한다. 한글 입력이나 체감처럼 자동으로 볼 수 없는 것만 사용자에게 확인을 부탁한다.
- 사용자가 "확인 완료. 다음 SPEC 진행해 줘"라고 하면 그 스펙을 `Done`으로 바꾸고 다음 순서의 스펙 초안을 쓴다.
- 구현하다 스펙과 다르게 가야 하면 스펙을 먼저 고치고, 무엇을 바꿨는지 사용자에게 알린다.
- 사용자가 확인 중에 방향을 바꾸는 일이 잦다 (버튼 위치, 문구, 모드 구성). 바뀐 내용은 요구 사항 → 스펙 → 결정 기록 순서로 문서에 먼저 반영한다.
- 커밋과 푸시는 사용자가 요청할 때만 한다.
- 마우스나 키보드의 제어권이 필요한 작업은 실행 전에 사용자에게 묻는다 (사용자가 같은 PC에서 다른 일을 한다). 화면을 차지하지 않는 일을 먼저 끝내고, 제어권이 필요한 검증을 모아서 한 번에 묻는다.
- 질문과 결정 요청은 선택지 + 기타 입력 상자로 묻는다 (권고안을 첫 선택지로).
- 테스트는 새로 개발한 것 위주로 한다. 전체 회귀가 필요하면 사유를 밝히고 허가를 받은 뒤에만 돌린다.
- 결과는 돌린 그대로 알린다: 실패가 나오면 고치기 전에 시나리오별 결과부터 보고하고, 돌리지 않은 것은 "미실행"으로 적는다.
- 포매터를 돌리지 않는다.

## 5. 먼저 볼 문서

| 순서 | 문서 | 왜 |
| --- | --- | --- |
| 1 | [CLAUDE.md](CLAUDE.md) | 최우선 원칙, SDD 절차, 명령, UI/UX와 코드 규칙 |
| 2 | 이 문서 | 현재 상태와 주의 사항 |
| 3 | [docs/specs/README.md](docs/specs/README.md) | 스펙 목록과 상태, 남은 확인 수, 스펙 간 충돌 지점, 선후 관계 (작업 순서는 이 문서의 작업 표) |
| 4 | [docs/specs/SPEC-049-recent-link-picker.md](docs/specs/SPEC-049-recent-link-picker.md) | Done (2026-12-07 밤, 2026-12-08 그림 확인 뒤 커밋). [SPEC-013](docs/specs/SPEC-013-help.md) 도움말(2026-12-08 Done)과 촬영 기준 [docs/HELP-SHOTS.md](docs/HELP-SHOTS.md)도 함께 본다 |
| 5 | [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | 요구 사항 원문과 메모, 하지 않는 것 |
| 6 | [docs/DECISIONS.md](docs/DECISIONS.md) | 왜 그렇게 정했는지 |
| 7 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 기술 스택, 성능 예산과 실측 |
| 필요할 때 | [tools/verify/](tools/verify/) | 배포 빌드 자동 확인 도우미 (`run.ps1`, `lib.ps1`, 예시 `highlight-modes.ps1`, `find-emphasis.ps1`, `paste-line-breaks.ps1`, `mojibake-repair.ps1`, `table-align.ps1`, `smart-paste.ps1`, `word-suggestion.ps1`, `word-suggestion-default.ps1`, `palette.ps1`, `preview.ps1`, `search-all-tabs.ps1`, `line-marks.ps1`, `file-link.ps1`, `mode-hints.ps1`, `radial-bar.ps1`, `file-drop.ps1`(파일 끌기를 시작해 주는 창 `drag-source.ps1`을 쓴다). 키와 마우스 없이 성능만 재는 `perf-idle.ps1`). **실행 전에 사용자 허락을 받는다** |
