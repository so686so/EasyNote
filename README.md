![EasyNote 화면](docs/images/screenshot-main.gif)

[![빌드](https://github.com/so686so/EasyNote/actions/workflows/ci.yml/badge.svg)](https://github.com/so686so/EasyNote/actions/workflows/ci.yml)
[![커버리지](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/coverage.json)](https://so686so.github.io/EasyNote/)
[![릴리스](https://img.shields.io/github/v/release/so686so/EasyNote)](https://github.com/so686so/EasyNote/releases/latest)
[![마지막 커밋](https://img.shields.io/github/last-commit/so686so/EasyNote)](https://github.com/so686so/EasyNote/commits/main)
[![라이선스](https://img.shields.io/github/license/so686so/EasyNote)](LICENSE)  
[![시나리오](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/scenarios.json)](https://so686so.github.io/EasyNote/)
[![AC 자동 확인](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/criteria.json)](https://so686so.github.io/EasyNote/)

## 핵심 기능

### 1. 항상 맨 위로 고정 기능

![핀 버튼으로 항상 맨 위를 켜고 끄기](docs/images/pin.gif)

버튼을 눌러서 프로그램을 맨 위로 고정 및 고정 해제할 수 있습니다.

- 메모장을 맨 위로 올려서 다른 프로그램 작업 중에도 메모를 할 수 있습니다.

### 2. VS Code 편집 기능을 그대로 메모장에서 사용

| 줄 위아래로 옮기기 | 같은 단어 블럭 씌우기 | 줄 단위 잘라내기 / 붙여넣기 |
| --- | --- | --- |
| ![Alt+↑/↓로 줄 옮기기](docs/images/edit-move.gif) | ![Ctrl+D로 같은 단어를 골라 한꺼번에 고치기](docs/images/edit-ctrld.gif) | ![Ctrl+X로 줄을 잘라내고 Ctrl+V로 붙여넣기](docs/images/edit-cut.gif) |

| 윈도우 메모장에 없는 기능들 | VS Code 단축키 그대로        |
| --------------------------- | ---------------------------- |
| 줄 위아래로 옮기기          | `Alt+↑/↓`                    |
| 줄 단위 복사, 잘라내기      | `Ctrl+C`, `Ctrl+X`           |
| 같은 글자 블럭 선택         | `Ctrl+D`                     |
| 커서 여러 개 찍기           | `Alt`+클릭                   |
| 커서 위아래로 늘리기        | `Ctrl+Alt+↑/↓`               |
| 문장 끊지 않고 엔터         | `Ctrl+Enter`                 |
| 자동 괄호 감싸기            | 선택한 채 `(`, `[`, `{`, ... |
| 이전 커서 자리로 돌아가기   | `Alt+←/→`                    |
| 주소를 웹이나 탐색기로 열기 | `Ctrl`+클릭                  |

### 3. 편리하고 직관적인 프로그램을 위해

#### 3.1 프로그램에서 가장 공을 들이는 페이지 : 도움말

![F1로 도움말을 열고 명령창 설명을 펼치기](docs/images/help.gif)

프로그램에 있는 모든 기능들은 도움말에 안내 페이지가 있습니다.

- 모든 안내를 움직이는 이미지 예시와 함께 설명합니다.

#### 3.2 커서 위젯 기능

![Ctrl을 꾹 눌러 커서 둘레의 원형 위젯 띄우기](docs/images/radial.gif)

자주 쓰는 기능을 더 쓰기 쉽게 조작 가능합니다.

#### 3.3 도움말을 쓰지 않더라도 바로바로 확인 가능

![Ctrl을 꾹 누르면 뜨는 단축키 안내와 커서를 올리면 뜨는 설명](docs/images/hints.gif)

도움말 페이지를 들어가지 않아도 기능들을 즉시 확인 가능합니다.

- 단축키의 시작이 되는 키( Ctrl, Ctrl+Alt 등 )을 꾹 누르고 있으면 해당 키로 호출 가능한 단축키들이 화면에 즉시 표시됩니다.
- 단축키 설명 버튼들에 커서를 가져다 대면 상세 설명도 나오고 클릭해서 실행도 가능합니다.

#### 3.4 한 번만 설치하면 업데이트는 간편하게

![새 버전 알림 창](docs/images/update.png)

프로그램 내에서 가장 최신 버전 알람을 받을 수 있고(끌 수도 있어요!), 바로 설치도 가능합니다.

### 기타 기능 및 편의성도 한가득

이지만 여백이 부족하여 이만 줄입니다.

나중에 심심할 때 `Ctrl Shift P` 눌러보세용.

## 설치와 업데이트

- 페이지 상단 [Releases](https://github.com/so686so/EasyNote/releases/latest) 페이지에서 `EasyNote_<버전>_x64-setup.exe` 다운로드 후 설치하면 됩니다.
- 최초 설치 이후에는 프로그램 내부에서 업데이트 가능합니다.

## 소스에서 빌드

<details>
<summary>굳이 보고 싶은 사람만 펼치기</summary>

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

메모는 `%APPDATA%\com.easynote.app\session`에 저장됩니다.

</details>

## 개발 방식

[![시나리오](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/scenarios.json)](https://so686so.github.io/EasyNote/)
[![AC 자동 확인](https://img.shields.io/endpoint?url=https://so686so.github.io/EasyNote/criteria.json)](https://so686so.github.io/EasyNote/)

Claude Code를 사용해서 스펙 주도 개발(SDD) 방법으로 만든 프로그램입니다.

- **단위 테스트**: 푸시할 때마다 [GitHub Actions](https://github.com/so686so/EasyNote/actions/workflows/ci.yml)에서 빌드와 단위 테스트(프런트 vitest, Rust `cargo test`)를 돌리고 코드 커버리지를 잽니다.
- **시나리오 테스트**: 화면을 직접 조작해야 확인되는 것은, 배포 빌드를 실제로 띄워 키보드와 마우스를 자동으로 움직이는 시나리오로 확인합니다.
- 스펙의 수용 기준(AC)마다 무엇으로 확인했는지는 [확인 결과 페이지](https://so686so.github.io/EasyNote/)에 모아 둡니다.

## LICENSE

[MIT](LICENSE)
