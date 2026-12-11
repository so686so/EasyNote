# 작업 인계 (handoff)

다른 PC에서 이 프로젝트를 이어서 작업하기 위한 문서다. 작업을 이어받으면 이 문서를 먼저 읽고, 작업이 진행되면 "3. 현재 상태"를 갱신한다. 날짜순의 옛 기록은 [docs/HISTORY.md](HISTORY.md)에 있다.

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
- 개발 실행은 `npm run tauri dev`, 나머지 명령은 [CLAUDE.md](../CLAUDE.md)의 표에 있다.
- **받은 뒤에는 꼭 다시 빌드한다.** `tools/verify`의 시나리오는 `src-tauri/target/release/easynote.exe`를 쓰는데, 이 파일은 저장소에 없어서 그 PC에 남아 있는 것은 옛 버전이다 (옛 빌드로 돌리면 새 기능 검사가 전부 실패한다).
- Claude에게 이어서 시킬 때는 "docs/HANDOFF.md를 읽고 이어서 진행해"라고 하면 된다. 일하는 규칙(제어권은 먼저 묻기, 선택지 상자로 묻기, 전체 테스트는 허락받기)은 [CLAUDE.md](../CLAUDE.md)에 있어 따로 말하지 않아도 된다.

### PC마다 따로인 것 (저장소로 넘어오지 않는다)

- **메모 내용**: `%APPDATA%\com.easynote.app\session`에 있고 PC마다 따로다. 회사 PC의 메모는 재택 PC에 없다. 옮기려면 그 폴더를 직접 복사한다. 2026-12-07 이름 변경(LucidNote → EasyNote) 전에 쓴 메모는 `%APPDATA%\com.lucidnote.app\session`에 있다. 옛 앱을 닫은 채 그 폴더를 `%APPDATA%\com.easynote.app\session`으로 복사하면 새 앱에서 보인다. 회사 PC에서는 2026-12-07에 사용자가 복사했다 (옛 폴더는 그대로 남겨 두었다). 재택 PC에서는 아직이다. 옛 LucidNote 설치본이 있으면 따로 지운다 (새 설치 파일은 다른 프로그램으로 설치된다. 회사 PC에는 설치본이 없었다).
- **Windows 스마트 앱 컨트롤**: 켜져 있으면 서명 없는 빌드 도구와 산출물이 막힌다. 회사 PC에서는 사용자가 직접 껐다. 재택 PC에서도 막히면 사용자가 판단해서 끈다 (Claude가 보안 설정을 우회하지 않는다).
- **Claude Code의 기억과 대화 기록**: PC의 사용자 폴더에 있어 넘어오지 않는다. 그래서 작업 규칙은 이 문서와 [CLAUDE.md](../CLAUDE.md)에 적어 두었다.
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
- **릴리스 순서**: `npm run release -- 0.3.0` (세 파일과 잠금 파일의 버전, 변경 기록의 날짜) → 커밋 → `git tag v0.3.0` → `git push origin main v0.3.0` → `.github/workflows/release.yml`이 테스트, 빌드, 서명을 하고 GitHub Release에 설치 파일, `.sig`, `latest.json`을 올린다 (바로 공개). 그 뒤 `CHANGELOG.md` 맨 위에 다음 `(예정)` 구역을 새로 만든다. 워크플로는 `v0.3.0`, `v0.3.1`에서 두 번 돌았고 둘 다 성공했다.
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
- **확인 문구는 `NNN AC-M 무엇을`로 시작한다** (SPEC-064. 스펙 번호와 AC 번호. 여러 AC면 `038 AC-3,4`, AC에 걸리지 않는 준비 확인은 `pre 무엇을`). 어기면 `npm test`가 실패한다. `run.ps1`은 돌 때마다 `tools/verify/results/<시나리오>.json`을 쓰고(저장소에 넣는다), 대조표와 확인 결과 화면이 그것을 읽는다. 새 시나리오는 `scenarios.json`에 `group`과 `specs`를 넣어 등록한다.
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

- 마크다운 분석은 `@lezer/markdown`을 직접 감싸 쓴다 ([src/editor/markdownLanguage.ts](../src/editor/markdownLanguage.ts)). `@codemirror/lang-markdown`은 HTML·CSS·JS 문법과 자동 완성 패키지를 끌어와 번들이 커지므로 쓰지 않는다.
- 글자 줄 바로 아래의 `---`, `===`가 윗줄을 제목으로 만드는 규칙(Setext 제목)은 본문의 강조에서 일부러 뺐다. 미리보기(SPEC-001)만은 표준대로 윗줄을 제목으로 그린다 (사용자 결정, 2026-12-04).
- REQ-61(에디터 안 서식 표시)은 2026-12-08 사용자 결정으로 없앴고, 남아 있던 `src/editor/inlineFormat.ts`도 지웠다 (SPEC-037).
- 코드의 "locked"는 저장 파일을 읽지 못해 저장하지 않는 탭(SPEC-014)이고, 탭 잠금(SPEC-031)은 `protected`다. 서로 다른 개념이다.
- 탭 잠금은 에디터의 읽기 전용 상태다. 문서를 바꾸는 기능을 새로 만들면 잠긴 탭에서 동작하지 않는지 확인한다. 에디터 엔진을 거치지 않고 문서를 바꾸는 코드는 직접 확인해야 한다 (찾기 창의 바꾸기가 그랬다).
- 창 단위 단축키는 [src/editor/keymap.ts](../src/editor/keymap.ts)의 `matchGlobalShortcut` 한곳에서만 선언한다. 단축키를 더하거나 바꾸면 같은 파일의 `SHORTCUT_HINTS`와 `main.ts`의 `hintsFor`(누르고 있을 때의 안내)도 본다.
- 웹뷰 창이 둘이다 (EasyNote 창 `main`, 미리보기 창 `preview`). **창을 만드는 Tauri 명령은 `async`로 쓴다.** 동기 명령 안에서 창을 만들면 Windows에서 멈춘다. 새 명령을 만들면 미리보기 창이 불러도 되는지 본다 (세션 명령은 `main_only`로 막았다).
- **웹뷰의 접근성 정보**: 창을 한 번 누르면 Windows가 접근성 정보를 묻기 시작하고, 그 뒤로는 웹뷰가 그리는 요소마다 정보를 만든다. 요소가 수십만 개인 페이지를 통째로 다시 그리면 앱 전체의 입력이 십수 초 멈춘다 (미리보기 1 MB에서 겪었다. `--disable-renderer-accessibility`로는 막히지 않았고 `aria-hidden`으로 막았다, SPEC-001 3.7). 큰 내용을 한꺼번에 그리는 화면을 만들면 "창을 누른 뒤"의 상태로 확인한다.
- 웹뷰 안을 들여다볼 때는 환경 변수 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333`을 주고 앱을 띄우면 배포 빌드에도 개발자 도구 프로토콜로 붙을 수 있다 (멈춤의 원인을 이 방법으로 찾았다).

## 3. 현재 상태 (2026-12-11)

### 지금

- **버전 1.0.0** (2026-12-11, 태그 `v1.0.0`, 커밋 `cc38116`. 릴리스와 `ci` 워크플로 성공, 릴리스에 설치 파일·서명·`latest.json`): 0.4.0을 써 본 사용자의 피드백을 [SPEC-066](specs/SPEC-066-pre-release-feedback-1.md)으로 반영했다 (설정 창에서 연 도움말은 설정 창으로 복귀, 색상 상자의 예시 글, 도움말 상세 설명 16개, 패치 노트는 1.0.0부터이고 0.x 기록은 [CHANGELOG-0.x.md](CHANGELOG-0.x.md), 이 문서를 `docs/`로). README의 첫 그림은 움직이는 `docs/images/screenshot-main.gif`다 (`readme-shots-list.ps1`의 `main`: 창 안의 이름표 띠, 클릭 강조).
- **1.0.0 배포 빌드의 시나리오** (2026-12-11, 걸리는 것만): `settings`, `settings-colors`, `help`, `about`, `about-close`, `update-notice`와 새 시나리오 `button-help`, `eye-checks`, `typing-speed`, `window-place`, `split-view-more` 모두 통과. 남은 확인은 30건에서 8건이 됐다: 릴리스로만 볼 수 있는 060-5·8, 061-10·11·12, 062-7과 064 AC-5·6. 060-5와 061-11은 릴리스 뒤에 할 수 있는 절반만 했다 (버전 확인 명령, 올라간 파일의 서명 계산). 나머지 절반(틀린 태그를 실제로 푸시, 서명이 틀린 릴리스)은 사용자가 보류했다.
- **버전 0.4.0** (2026-12-10): 화면 좌우 2분할(SPEC-012)을 넣고 태그 `v0.4.0`으로 낸다. 0.3.1은 태그 `v0.3.1`, 커밋 `0f605ef`.
- **1.0.0 전의 릴리스와 태그는 지웠다** (2026-12-11 사용자 결정): GitHub Release `v0.3.0`, `v0.3.1`, `v0.4.0`과 같은 이름의 태그 셋. 커밋(`90f6cb3`, `0f605ef`, `5a21cad`)은 `main`에 그대로 있고, 0.x의 변경 기록은 `docs/CHANGELOG-0.x.md`에 있다. 문서에 남은 옛 태그 이름은 기록이다. 남은 태그와 릴리스는 `v1.0.0` 하나다.
- **전체 시나리오** (2026-12-10, 0.4.0 배포 빌드): 56개, 처음 실행 974 PASS·28 FAIL. 실패는 모두 시나리오가 새 화면을 못 따라간 것이었다 (탭 바의 분할 버튼 31px, 설정의 `색상` 상자, 분할 조각이 이제 동작함, 경로가 아닌 줄에서 뜨는 원형 행동바). 시나리오를 고쳐 다시 돌린 8개와 `path-click`이 모두 통과했다. 결과는 `tools/verify/results/`에 있다. `perf-idle`: 시작 1.04~1.17초, 대기 메모리 119~123 MB.
- **진행판의 일시 정지 버튼** (SPEC-059 3.5, 2026-12-10 사용자 요청): 실제 마우스로 누르면 도는 시나리오를 끝내고 메모를 되돌린 뒤 기다린다. 다시 누르면 끊긴 시나리오의 처음부터(도움말 그림은 찍은 그림 다음부터) 이어 간다. `<상태 파일>.pause`를 지워도 이어 간다.
- 끝난 스펙과 상태는 [docs/specs/README.md](specs/README.md)에 있다. 폐기: 026 형광펜, 035 에디터 안 서식 표시, 023 탭 비교(2026-12-10, 정식 릴리스 뒤 재검토).
- **릴리스 전 정리** (2026-12-10 사용자 요청: 지난 테스트와 문서 정리. 0.4.0과 함께 커밋됐다).
  - - [SPEC-064](specs/SPEC-064-verification-map.md) 확인 정리 (Done 2026-12-11, 남은 확인 2): 확인 문구 규칙(`NNN AC-M …`)을 모든 시나리오에 적용, `remaining-*` 4개를 스펙별 파일 19개로 나눔, `run.ps1`의 결과 파일과 `-Group`/`-Spec`, 진행판의 지난 결과 줄, 대조표 [docs/VERIFICATION.md](VERIFICATION.md)(`npm run verify:map`), 남은 확인 목록 `tools/verify/remaining.json`, 재검토 목록 [docs/VERIFICATION-REVIEW.md](VERIFICATION-REVIEW.md)까지 했다. **고친 시나리오와 나눈 시나리오는 아직 한 번도 돌리지 않았다.** 전체 실행(약 90분)은 사용자가 자리를 비울 때 직접 말하면 돌린다 (2026-12-10 사용자 결정). 돌리면 AC-4, 5, 6, 10을 닫는다.
  - [SPEC-065](specs/SPEC-065-ci-coverage-badges.md) CI·커버리지·배지·공개 (Done 2026-12-11. CI, Pages, 배지, 릴리스 워크플로가 돌고 있다): `ci.yml`, `npm run test:coverage`, `tools/site.mjs`, `LICENSE`(MIT), README 배지까지 썼다. 푸시해서 CI와 Pages가 도는 것은 **아직 보지 않았다**. 저장소 설정의 Pages 출처를 "GitHub Actions"로 바꾸는 일은 사용자가 한다.
  - 문서 정리: 이 문서의 옛 기록을 [docs/HISTORY.md](HISTORY.md)로 옮겼다.
  - [SPEC-012](specs/SPEC-012-split-view.md) 화면 좌우 2분할 (Done. 남은 확인 9건은 2026-12-11에 마쳤다): 시나리오 `split-view` 35건 통과, 도움말 그림 80장을 모두 다시 찍었다 (탭 바에 분할 버튼이 생겨서).

### 다음 순서

1. 릴리스 뒤 사용자 확인 3건: 061 AC-10(받는 중 `취소`), 061 AC-12(링크된 탭의 저장 안 된 글과 설치 전 저장), 060 AC-8(다른 PC에서 설치 파일로 처음 설치). 사용자가 1.0.0으로 이미 올려서 다음 릴리스 때 본다.
2. SPEC-064의 남은 확인 2건 (`run.ps1 -Group`/`-Spec`으로 실제로 골라 돌리기, 진행판의 지난 결과 줄).
3. [docs/VERIFICATION-REVIEW.md](VERIFICATION-REVIEW.md)의 항목을 사용자와 정한다 (약해진 확인, 캡처로만 본 것, 겹침).
4. 코드 서명(REQ-82)은 2026-12-11 사용자 결정으로 전면 보류다 (유료 인증서). 다시 묻지 않는다.

### 남은 확인

`Done`이지만 확인이 남은 것은 [docs/VERIFICATION.md](VERIFICATION.md)의 "남은 확인"에 필요한 것(사용자의 눈, 시나리오 실행, 다음 릴리스, 다른 장비, 그림 다시 찍기)으로 묶여 있다. 출처는 `tools/verify/remaining.json` 하나이고, 스펙 목록의 "남은 확인" 칸과 수가 다르면 단위 테스트가 실패한다. 항목을 확인했으면 그 파일에서 지우고 `npm run verify:map`을 돌린다.

### 남은 일

- **작업 중 메모리 기준** (2026-12-07 사용자 결정: 지금은 기록만): 빈 탭 대기(150 MB) 말고 "1 MB 문서를 열고 찾기·미리보기를 쓴 뒤" 같은 기준을 정하고, SPEC-001·032·043에서 본 증가의 원인을 가려 본다. SPEC-012 화면 분할 전에 한다. 재려면 화면 제어권이 필요하다.
- **업데이트 설치 직전의 창 크기** (2026-12-10 코드 읽기로 찾음, 재현은 안 해 봄): 창 상태는 포커스를 잃거나 닫을 때만 저장되는데(`src-tauri/src/window_state.rs`), 업데이트 설치는 닫기 요청 없이 끝난다. 크기를 바꾼 직후 포커스를 잃지 않고 `지금 업데이트`를 누르면 그 크기를 잃을 수 있다. 설치 전에 창 상태를 쓰는 것을 제안했고 사용자 답을 기다린다 (SPEC-061 3.4).
- **빈 줄 없는 큰 문단** (2026-12-11 `typing-speed`를 쓰다 찾음, 고치지 않았다): 빈 줄이 하나도 없는 1 MB 글(문단 하나)에서는 글자마다 마크다운 해석기가 그 문단을 통째로 다시 읽어 글자당 약 70 ms씩 밀리고, 분할해 양쪽에 띄우면 두 배다 (Node 실측 133 ms, 빈 줄이 있으면 0.01 ms). 보통 문서에서는 생기지 않는다. 다루려면 새 스펙이 필요하다.
- **시나리오를 쓸 때**: 함수 이름을 `Diff`처럼 PowerShell 기본 별칭과 같게 짓지 않는다 (별칭이 먼저 실행돼 값이 빈다. 2026-12-11에 확인 5건이 그렇게 실패했고 3건은 빈 값으로 통과했다).

### 실측

- **2026-12-11, 1.0.0**: 단위 테스트 747개 (프런트), 설치 파일 3.61 MiB. 빈 탭에 100자 3,212 ms, 약 1.1 MB 탭 3,231 ms, 양쪽 화면 3,232 ms (`typing-speed`). 분할을 쓰고 끈 뒤 대기 메모리 146 MB.
- **2026-12-10, 0.4.0**: 단위 테스트 740개 (프런트), 설치 파일 3.62 MiB, 도움말 그림 80장 2.02 MB.
- **2026-12-10, 0.3.1**: 단위 테스트 712개 (프런트). 단위 테스트의 줄 커버리지는 소스 전체 기준 28.8% (프런트 2,865 / 9,933줄. 화면 코드는 시나리오가 확인한다).
- 그 전의 실측(설치 파일 2.99 MiB, 창 표시 0.74~0.80초, 대기 메모리 106~119 MB 등)과 날짜별 기록은 [docs/HISTORY.md](HISTORY.md)의 "실측"에 있다. 예산은 [docs/ARCHITECTURE.md](ARCHITECTURE.md)에 있다.

## 4. 사용자와 일하는 방식

[CLAUDE.md](../CLAUDE.md)의 SDD 절차에 더해, 지금까지 이렇게 진행했다.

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
| 1 | [CLAUDE.md](../CLAUDE.md) | 최우선 원칙, SDD 절차, 명령, UI/UX와 코드 규칙 |
| 2 | 이 문서 | 현재 상태와 주의 사항 |
| 3 | [docs/specs/README.md](specs/README.md) | 스펙 목록과 상태, 남은 확인 수, 스펙 간 충돌 지점, 선후 관계 (작업 순서는 이 문서의 작업 표) |
| 4 | [docs/VERIFICATION.md](VERIFICATION.md) | 수용 기준마다 무엇이 확인하는가, 남은 확인. 재검토할 확인은 [docs/VERIFICATION-REVIEW.md](VERIFICATION-REVIEW.md) |
| 5 | [docs/REQUIREMENTS.md](REQUIREMENTS.md) | 요구 사항 원문과 메모, 하지 않는 것 |
| 6 | [docs/DECISIONS.md](DECISIONS.md) | 왜 그렇게 정했는지 |
| 7 | [docs/ARCHITECTURE.md](ARCHITECTURE.md) | 기술 스택, 성능 예산과 실측 |
| 필요할 때 | [tools/verify/](../tools/verify/) | 배포 빌드 자동 확인 도우미. `run.ps1`로 시작한다 (시나리오 이름, `-Group <묶음>`, `-Spec <번호>`). 시나리오 목록과 묶음은 `scenarios.json`, 지난 결과는 `results/`. 실행 전에 사용자 허락을 받는다 |
| 필요할 때 | [docs/HISTORY.md](HISTORY.md) | 2026-12-10까지의 날짜순 작업 기록, 전체 회귀 결과, 실측 |
| 필요할 때 | [docs/HELP-SHOTS.md](HELP-SHOTS.md) | 도움말 그림 촬영 기준 |
