# JUNS Browser 알파 설치

아래 명령 중 사용하는 AI 앱에 맞는 한 줄만 실행하고 앱을 다시 시작하세요. npm 공개 전에는 아래 로컬 파일 설치 방법을 사용하세요.

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

# 로컬 설치와 연결 확인

Node.js 26 LTS를 권장합니다. 기존 22·24 LTS도 사용할 수 있습니다. 지원 계열은 macOS 27과 Windows 11 26H2 클라이언트입니다. Windows ARM64의 x64 에뮬레이션은 실기기 검증 전입니다.

로컬 tgz 파일을 이동하지 않을 위치에 둡니다. 아래 /path를 실제 절대 경로로 바꾸세요. Windows는 C:/Downloads 같은 경로를 사용합니다. 최초 실행에는 인터넷이 필요하며 사용자 홈의 .juns-browser 아래에 별도 Python 환경을 준비합니다.

```sh
npx -y --package="/path/zunstar-browser-0.1.0-alpha.3.tgz" juns-browser doctor
```

doctor는 환경을 준비하고 확장 폴더와 ID를 표시합니다. MCP 등록 명령은 사용하는 앱에 맞게 하나만 고릅니다.

```sh
codex mcp add juns-browser -- npx -y --package="/path/zunstar-browser-0.1.0-alpha.3.tgz" juns-browser
claude mcp add --scope user juns-browser -- npx -y --package="/path/zunstar-browser-0.1.0-alpha.3.tgz" juns-browser
```

다른 로컬 stdio 앱에서는 아래 예시의 실행 파일과 인자를 해당 앱의 서버 설정에 넣습니다. 호스팅된 원격 MCP 전용 앱에는 직접 연결되지 않습니다. 개별 앱의 실사용 검증은 아직 진행하지 않았습니다.

```json
{"mcpServers":{"juns-browser":{"command":"npx","args":["-y","--package=/path/zunstar-browser-0.1.0-alpha.3.tgz","juns-browser"]}}}
```

1. AI 앱을 다시 시작해 서버를 구동합니다. 이때 현재 사용자 Chrome에 juns.browser.hands가 등록됩니다. 기존 등록이 다르면 중단합니다.
2. Chrome의 chrome://extensions에서 개발자 모드를 켜고 압축해제된 확장 프로그램 로드에서 doctor가 표시한 packages/extension을 고릅니다. ID가 일치하는지 확인합니다.
3. 일반 HTTPS 탭에서 JUNS Browser를 누릅니다. ON 표시 후 AI에게 browser_tabs와 browser_inspect로 확인만 요청하세요. ERR이면 호스트 경로와 ID, 실행 중인 Chrome 프로필을 확인하세요. 프로필은 한 번에 하나만 연결합니다.
4. Flow와 Music은 별도 확장이 필요 없습니다. 해당 서비스마다 한 탭만 승인합니다. 탭 주소 변경, 새로고침, 탭 닫기, 아이콘 재클릭으로 승인이 사라집니다.

업데이트할 때는 tgz 경로를 새 버전으로 교체하고 앱과 확장을 다시 시작합니다. 제거할 때는 앱에서 juns-browser 서버를 제거하고 확장을 삭제합니다. macOS의 ~/Library/Application Support/Google/Chrome/NativeMessagingHosts/juns.browser.hands.json 또는 Windows의 HKCU\Software\Google\Chrome\NativeMessagingHosts\juns.browser.hands가 이 설치본을 가리키는지 확인한 뒤 해당 등록만 제거합니다. Windows의 %LOCALAPPDATA%\JUNSBrowser와 홈의 .juns-browser는 이 제품 전용입니다. Flow와 Music 프로젝트는 삭제할 필요가 없습니다.
