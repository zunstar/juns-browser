# JUNS Browser

[한국어](#한국어) · [English](#english)

## 한국어

[보안](SECURITY.md) · [기여 방법](CONTRIBUTING.md)

직접 승인한 Chrome 탭만 로컬 AI 앱에 연결합니다. AI가 화면을 확인하고 버튼을 클릭하거나 텍스트를 입력하는 동안 사이드 패널에서 접근을 관리할 수 있습니다.

![AI와 공유할 Chrome 탭을 선택합니다. 예시 탭 두 개에 각각 해제 버튼이 표시됩니다.](docs/screenshots/ko/tabs.png)

<details>
<summary>0.2.0 사이드 패널과 설치 화면 더 보기</summary>

설치 화면은 연결 전 상태입니다. 나머지 화면은 예시 데이터를 사용했습니다.

![최근 활동에서 화면 확인, 클릭, 입력 횟수를 확인합니다. 입력 내용은 기록되지 않습니다.](docs/screenshots/ko/activity.png)

![일시정지 상태에서 작업을 재개하거나 모든 탭의 접근을 해제할 수 있습니다.](docs/screenshots/ko/pause.png)

![첫 탭을 승인하기 전의 설치 및 연결 확인 화면입니다.](docs/screenshots/ko/setup.png)

![로컬 서버와 연결이 끊겼을 때 다시 연결하는 방법을 안내합니다.](docs/screenshots/ko/reconnect.png)

</details>

### 알파 설치

아래 명령 중 사용하는 AI 앱에 맞는 한 줄만 실행하고 앱을 다시 시작하세요. npm에서 설치한 경우 로컬 파일 설치 단계는 건너뛰세요.

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

### 연결 확인

AI 앱에서 JUNS Browser MCP 서버를 시작하세요. 개발용 확장을 설치하려면 `npx -y @zunstar/browser@alpha doctor`가 출력하는 확장 폴더를 Chrome 개발자 모드에서 불러오세요. 일반 HTTPS 탭에서 강아지 아이콘을 클릭하고 AI 앱에 `browser_tabs`를 요청해 승인한 탭이 표시되는지 확인하세요.

- ON이 표시되면 해당 탭의 접근을 허용한 상태입니다. 다시 클릭하거나 새로고침하면 해제됩니다.
- ERR이 표시되면 MCP 서버를 시작한 뒤 다시 클릭하세요.
- NO가 표시되면 시크릿 모드를 벗어나 HTTPS 페이지의 로딩이 끝난 후 다시 클릭하세요.

### 로컬 파일로 설치하는 경우

Node.js 26 LTS를 권장합니다. 기존 22·24 LTS도 사용할 수 있습니다. 지원 계열은 macOS 27과 Windows 11 26H2 클라이언트입니다. Windows ARM64의 x64 에뮬레이션은 실기기 검증 전입니다.

로컬 tgz 파일을 이동하지 않을 위치에 둡니다. 아래 /path를 실제 절대 경로로 바꾸세요. Windows는 C:/Downloads 같은 경로를 사용합니다. 최초 실행에는 인터넷이 필요하며 사용자 홈의 .juns-browser 아래에 별도 Python 환경을 준비합니다.

```sh
npx -y --package="/path/zunstar-browser-0.2.0-alpha.1.tgz" juns-browser doctor
```

doctor는 환경을 준비하고 확장 폴더와 ID를 표시합니다. MCP 등록 명령은 사용하는 앱에 맞게 하나만 고릅니다.

```sh
codex mcp add juns-browser -- npx -y --package="/path/zunstar-browser-0.2.0-alpha.1.tgz" juns-browser
claude mcp add --scope user juns-browser -- npx -y --package="/path/zunstar-browser-0.2.0-alpha.1.tgz" juns-browser
```

다른 로컬 stdio 앱에서는 아래 예시의 실행 파일과 인자를 해당 앱의 서버 설정에 넣습니다. 호스팅된 원격 MCP 전용 앱에는 직접 연결되지 않습니다. 개별 앱의 실사용 검증은 아직 진행하지 않았습니다.

```json
{"mcpServers":{"juns-browser":{"command":"npx","args":["-y","--package=/path/zunstar-browser-0.2.0-alpha.1.tgz","juns-browser"]}}}
```

1. AI 앱을 다시 시작해 서버를 구동합니다. 이때 현재 사용자 Chrome에 juns.browser.hands가 등록됩니다. 기존 등록이 다르면 중단합니다.
2. Chrome의 chrome://extensions에서 개발자 모드를 켜고 압축해제된 확장 프로그램 로드에서 doctor가 표시한 packages/extension을 고릅니다. ID가 일치하는지 확인합니다.
3. 일반 HTTPS 탭에서 JUNS Browser를 누릅니다. ON 표시 후 AI에게 browser_tabs와 browser_inspect로 확인만 요청하세요. ERR이면 호스트 경로와 ID, 실행 중인 Chrome 프로필을 확인하세요. 프로필은 한 번에 하나만 연결합니다.
4. Flow와 Music은 별도 확장이 필요 없습니다. 해당 서비스마다 한 탭만 승인합니다. 탭 주소 변경, 새로고침, 탭 닫기, 아이콘 재클릭으로 승인이 사라집니다.

업데이트할 때는 tgz 경로를 새 버전으로 교체하고 앱과 확장을 다시 시작합니다. 제거할 때는 앱에서 juns-browser 서버를 제거하고 확장을 삭제합니다. macOS의 ~/Library/Application Support/Google/Chrome/NativeMessagingHosts/juns.browser.hands.json 또는 Windows의 HKCU\Software\Google\Chrome\NativeMessagingHosts\juns.browser.hands가 이 설치본을 가리키는지 확인한 뒤 해당 등록만 제거합니다. Windows의 %LOCALAPPDATA%\JUNSBrowser와 홈의 .juns-browser는 이 제품 전용입니다. Flow와 Music 프로젝트는 삭제할 필요가 없습니다.

### 0.2.0 사이드 패널

일반 HTTPS 탭에서 확장 아이콘을 누르면 해당 탭을 승인하고 Chrome 사이드 패널을 엽니다. 패널만 열려면 Chrome 확장 프로그램 단축키 설정에서 JUNS Browser의 패널 열기에 키를 지정하세요. 패널을 닫아도 승인은 유지됩니다. **요청 수신됨**은 로컬 프로그램에서 요청을 받았다는 뜻이며 AI 앱의 현재 접속을 보장하지 않습니다.

- 개별 해제는 해당 탭의 접근을 취소합니다. 전체 해제는 모든 창의 승인과 로컬 연결을 끊습니다.
- 일시정지(II)는 승인 목록을 유지하면서 조회를 포함한 새 요청을 차단합니다. 이미 전달한 동작은 취소할 수 없습니다. 재개한 후에는 먼저 화면을 다시 검사하세요.
- 활동에는 현재 서비스 워커가 실행되는 동안 최근 50건의 동작 종류와 시각, 결과만 남습니다. 기록 지우기는 목록만 지우며 성공 횟수는 유지합니다.
- 화면 확인은 초록색으로 최대 8개 요소, 클릭은 노란색, 입력은 파란색, 대상을 확인할 수 있는 실패는 빨간색으로 표시합니다. 동작 표시는 패널에서 끄거나 시스템 모션 감소 설정으로 끌 수 있습니다.

---

## English

[한국어](#한국어) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Share only the Chrome tabs you choose with a local MCP client. Inspect visible controls, fill ordinary text, click buttons, scroll, open HTTPS tabs and group approved tabs.

![Choose which Chrome tabs to share with your AI client. The panel shows two example tabs with separate Revoke buttons.](docs/screenshots/en/tabs.png)

<details>
<summary>Explore the 0.2.0 side panel and setup screens</summary>

The setup screen shows the initial state. The other previews use sample data.

![Recent activity shows example inspections, clicks and text entries without logging the typed text.](docs/screenshots/en/activity.png)

![Paused access blocks new requests. Resume or revoke all approved tabs.](docs/screenshots/en/pause.png)

![Setup and diagnostics before granting access to the first tab.](docs/screenshots/en/setup.png)

![Connection recovery instructions when the local server is unavailable.](docs/screenshots/en/reconnect.png)

</details>

### Alpha quick start

Requires macOS 27 or Windows 11 26H2 (build 26300). Windows desktop testing is pending. Use Node 26 LTS or an existing Node 22 or 24 LTS. The first run downloads a managed Python environment into your home directory. No repository clone is needed for the npm alpha.

```sh
npx -y @zunstar/browser@alpha doctor
```

Choose one client, then restart it.

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

For other local stdio clients, use command `npx` and arguments `["-y", "@zunstar/browser@alpha"]`. If the alpha is not yet available, run `npm pack --ignore-scripts` in a source checkout and replace `npx -y @zunstar/browser@alpha` with `npx -y --package="/absolute/path/zunstar-browser-0.2.0-alpha.1.tgz" juns-browser`.

Start the MCP server to register the per-user Chrome host. Load the extension directory printed by doctor in developer mode. Click the toolbar icon on an HTTPS tab. Ask for browser_tabs, then browser_inspect. Click again to revoke. New tabs need approval. Tab navigation revokes access.

The extension and its native host live in packages/extension and packages/native_host. packages/mcp exposes seven tools. packages/protocol/client.py is the client source for both production apps. Run python3 scripts/sync_clients.py --check with the sibling checkouts to detect drift. The apps can edit media without this server.

Only grant access to tabs you trust. Local programs running as your OS user can reach the host. Website content can reach your AI provider through your MCP client. Do not use this on sensitive pages. See SECURITY.md.

[Privacy](PRIVACY.md) · [Setup and removal](docs/install/README.md)

### Toolbar status

- **ON** means you approved this tab. Call `browser_tabs` in your MCP client to check the connection. Click the icon again to revoke access.
- **ERR** means the local connection failed or closed. Start the JUNS Browser MCP server in your client, then click the icon again.
- **NO** means the tab is unavailable. Wait for a regular HTTPS tab to finish loading outside Incognito.

### Side panel (0.2.0)

Click the toolbar icon to approve an HTTPS tab and open the panel. Assign a shortcut in Chrome's extension shortcuts to open the panel without granting access. Closing the panel does not revoke access. “Request received” indicates a local request, not a persistent AI connection.

Pause (II) blocks new requests including inspection. Resume requires a fresh inspection. Revoke all disconnects all approved tabs across windows. Neither action undoes already dispatched operations. The activity log holds 50 entries in worker memory. Clear log leaves session counts intact. Disable action outlines in the panel or use reduced motion.
