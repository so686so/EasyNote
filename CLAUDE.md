# LucidNote

가볍고, 핵심 기능만 쓰기 편한 마크다운 메모장 데스크톱 앱. 파일을 다루지 않고, 고정 탭 5개의 내용을 앱 내부 세션으로만 보존한다.

## 최우선 원칙

1. **가벼움** — 시작 속도, 메모리, 설치 용량이 기능 추가보다 우선한다. 성능 예산은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)에 있다.
2. **핵심 기능만, 쓰기 편하게** — 기능 수를 늘리지 않는다. 스펙에 없는 기능은 만들지 않는다.
3. 두 원칙이 충돌하는 요청은 구현 전에 사용자에게 확인한다.

## 작업 방식: SDD (Spec-Driven Development)

코드는 항상 스펙에서 출발한다.

1. **스펙 작성** — [docs/specs/_TEMPLATE.md](docs/specs/_TEMPLATE.md)를 복사해 `docs/specs/SPEC-NNN-<slug>.md`로 만들고, [docs/specs/README.md](docs/specs/README.md) 목록에 등록한다.
2. **스펙 승인** — 사용자가 상태를 `Approved`로 바꾸기 전에는 구현하지 않는다. `Draft` 상태의 미결 질문은 사용자에게 묻는다.
3. **구현** — 승인된 스펙의 수용 기준(AC)만 구현한다. 범위 밖 개선은 하지 않고 새 스펙으로 제안한다.
4. **검증** — AC마다 테스트 또는 수동 확인 결과를 스펙의 검증 표에 기록한다. 모든 AC가 통과해야 `Done`이다.
5. **스펙이 진실** — 구현 중 스펙과 다르게 가야 하면 코드보다 스펙을 먼저 고치고 사용자 확인을 받는다.

스펙 상태: `Draft` → `Approved` → `In Progress` → `Done` (또는 `Dropped`)

## 문서 지도

| 문서 | 내용 |
| --- | --- |
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | 제품 요구 사항 원문과 범위(하는 것/안 하는 것) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 기술 스택, 구조, 성능 예산 |
| [docs/specs/README.md](docs/specs/README.md) | 스펙 목록과 상태, 작성 규칙 |
| [docs/specs/_TEMPLATE.md](docs/specs/_TEMPLATE.md) | 스펙 템플릿 |
| [docs/DECISIONS.md](docs/DECISIONS.md) | 주요 결정 기록(ADR 요약) |
| [handoff.md](handoff.md) | 작업 인계: 다른 PC에서 이어갈 때의 환경, 주의 사항, 현재 상태. 작업이 진행되면 갱신한다 |
| [tools/verify/](tools/verify/) | 배포 빌드를 자동으로 조작해 확인하는 도우미. 반드시 `run.ps1`로 시작한다 (사용자 메모를 옮겨 두었다가 되돌린다) |

## 기술 스택

Tauri 2 (Rust) + CodeMirror 6 + TypeScript/Vite. 상세와 색상 컨셉(VS Code Dark 계열, 어두운 테마 하나)은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 참고. 

### 준비

- Node.js와 npm
- Rust (`winget install Rustlang.Rustup`)
- Microsoft C++ Build Tools의 "C++를 사용한 데스크톱 개발" 워크로드
- Windows 스마트 앱 컨트롤이 켜져 있으면 서명 없는 빌드 도구와 산출물이 막힌다. 이 PC에서는 사용자가 껐다.

### 명령

| 목적 | 명령 |
| --- | --- |
| 의존성 설치 | `npm install` |
| 개발 실행 (앱 창, 코드 수정 시 자동 반영) | `npm run tauri dev` |
| 배포 빌드 (설치 파일 생성) | `npm run tauri build` |
| 단위 테스트 (프런트) | `npm test` |
| 단위 테스트 (Rust) | `cargo test` (`src-tauri` 폴더에서) |
| 프런트만 타입 검사와 빌드 | `npm run build` |

- 설치 파일 위치: `src-tauri/target/release/bundle/nsis/LucidNote_<버전>_x64-setup.exe`
- 실행 파일 위치: `src-tauri/target/release/lucidnote.exe`
- 새 터미널에서 `cargo`를 못 찾으면 `%USERPROFILE%\.cargo\bin`이 PATH에 있는지 확인한다.
- 사용자의 메모는 `%APPDATA%\com.lucidnote.app\session`에 있다. **개발 실행과 배포 빌드가 같은 폴더를 쓴다.** 테스트로 앱을 실행하기 전에 이 폴더에 실제 메모가 있는지 확인하고, 있으면 건드리지 않는다 (다른 곳에 복사해 두고 끝난 뒤 되돌린다).
- 웹뷰 기본 단축키 차단(F5 등)은 배포 빌드에만 적용된다. 개발 실행에서는 새로 고침과 개발자 도구를 쓸 수 있다.

## UI/UX 규칙

- **조작 결과가 눈에 보여야 한다.** 탭 순서 변경, 화면 분할처럼 화면 구성이 바뀌는 조작은 사용자가 보고 바로 이해할 수 있을 만큼의 애니메이션을 포함한다 (2026-12-03 사용자 지침). 끌어다 놓기는 놓기 전에 결과를 미리 보여 준다 (비켜 주는 탭, 반투명 예상 영역과 안내 문구 등).
- 애니메이션은 CSS `transition`/`transform`으로 150~200ms 안에서 처리한다. 애니메이션 라이브러리는 쓰지 않는다. OS의 애니메이션 끄기 설정(`prefers-reduced-motion`)을 따른다.
- 사용자가 직접 실행한 동작의 완료 알림(예: `Ctrl+S` 저장)은 화면 **왼쪽 아래**에서 떠오르는 토스트로 보여 준다 (`src/toast/`, 2026-12-03 변경: 오른쪽 아래는 탭 잠금 버튼 자리다). 토스트는 최대 3개까지 쌓이고, 넘치면 가장 오래된 것부터 사라진다. 경고성 토스트는 가장자리를 경고 주황색으로 그린다 (`warn` 옵션). 계속 유지돼야 하는 경고(저장 실패)는 하단 바에 둔다.

## 코드 규칙

- 의존성 추가는 가벼움 원칙에 직접 영향을 준다. 새 의존성은 번들 크기 영향과 대안을 스펙이나 PR 설명에 적고 추가한다.
- 단축키는 한곳(키맵 정의)에서만 선언한다. 스펙에 적힌 단축키와 항상 일치해야 한다.
- 파일 열기/저장 기능은 만들지 않는다. 내용 보존은 세션 복원(SPEC-014)이 유일한 수단이므로, 세션 저장 코드는 데이터 손실이 없도록 가장 보수적으로 작성한다.
- 문서 내용을 일괄로 바꾸는 기능(테이블 정렬, 모두 바꾸기 등)은 실행 취소가 가능해야 한다.
- 사용자에게 보이는 문자열은 한국어 기본. 코드 식별자와 커밋 메시지는 영어.
- 커밋 메시지에 관련 스펙 ID를 넣는다. 예: `feat(preview): toggle side preview (SPEC-001)`
