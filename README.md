# JUNS Browser

[한국어](#한국어) · [English](#english)

## 한국어

[보안](SECURITY.md) · [기여 방법](CONTRIBUTING.md)

직접 승인한 Chrome 탭만 로컬 AI 앱에 연결합니다. AI가 화면을 확인하고 버튼을 클릭하거나 텍스트를 입력하는 동안 사이드 패널에서 접근을 관리할 수 있습니다.

승인한 Chrome 탭을 여러 AI 앱에서 조작할 수 있게 합니다. 영상과 음악 제작 앱은 선택 사항입니다. 서로 다른 탭의 병렬 실행과 사이트 재확인에는 0.3.0 이상 확장과 로컬 서버를 함께 사용하세요.

![AI와 공유할 Chrome 탭을 선택합니다. 예시 탭 두 개에 각각 해제 버튼이 표시됩니다.](docs/screenshots/ko/tabs.png)

<details>
<summary>0.2.0 사이드 패널과 설치 화면 더 보기</summary>

설치 화면은 연결 전 상태입니다. 나머지 화면은 예시 데이터를 사용했습니다.

![최근 활동에서 화면 확인, 클릭, 입력 횟수를 확인합니다. 입력 내용은 기록되지 않습니다.](docs/screenshots/ko/activity.png)

![일시정지 상태에서 작업을 재개하거나 모든 탭의 접근을 해제할 수 있습니다.](docs/screenshots/ko/pause.png)

![첫 탭을 승인하기 전의 설치 및 연결 확인 화면입니다.](docs/screenshots/ko/setup.png)

![로컬 서버와 연결이 끊겼을 때 다시 연결하는 방법을 안내합니다.](docs/screenshots/ko/reconnect.png)

</details>

### MCP 설정

[Chrome에 JUNS Browser 추가](https://chromewebstore.google.com/detail/juns-browser/ndbdgfepjnnaklagomokafoedhnpffcj) 후 사용하는 앱의 설정만 적용하세요. 기존 `mcpServers`에는 `juns-browser` 항목만 추가하세요.

**Codex**

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
```

**Claude Code**

```sh
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

**Antigravity / Cursor / Gemini CLI**

```json
{
  "mcpServers": {
    "juns-browser": {
      "command": "npx",
      "args": [
        "-y",
        "@zunstar/browser@alpha"
      ]
    }
  }
}
```

앱을 다시 시작하고 HTTPS 탭에서 강아지 아이콘을 누르세요.

[개발자용 설치와 제거](docs/install/README.md)

### 여러 탭에서 작업하기

AI 앱에 “승인한 탭을 보여 줘”라고 요청하세요. 같은 사이트가 여러 개면 사이드 패널에 표시된 탭 번호를 지정하세요. 예를 들어 “7번과 8번 탭에서 각각 어떤 버튼이 보이는지 동시에 확인해 줘”라고 요청할 수 있습니다.

서로 다른 탭의 요청은 동시에 처리할 수 있습니다. 같은 탭에 작업이 겹치면 뒤의 요청을 거절합니다. 화면을 다시 확인하고 제출 여부를 모를 때는 재전송하지 마세요. 탭은 특정 AI 앱에 독점 배정되지 않습니다.

### 사이드 패널

일반 HTTPS 탭에서 확장 아이콘을 누르면 해당 탭을 승인하고 Chrome 사이드 패널을 엽니다. 패널만 열려면 Chrome 확장 프로그램 단축키 설정에서 JUNS Browser의 패널 열기에 키를 지정하세요. 패널을 닫아도 승인은 유지됩니다. **요청 수신됨**은 로컬 프로그램에서 요청을 받았다는 뜻이며 AI 앱의 현재 접속을 보장하지 않습니다.

- 개별 해제는 해당 탭의 접근을 취소합니다. 전체 해제는 모든 창의 승인과 로컬 연결을 끊습니다.
- 일시정지(II)는 승인 목록을 유지하면서 조회를 포함한 새 요청을 차단합니다. 이미 전달한 동작은 취소할 수 없습니다. 재개한 후에는 먼저 화면을 다시 검사하세요.
- `browser_new_tab`은 현재 탭을 유지하고 새 탭을 백그라운드에서 엽니다. 새 탭은 별도로 승인하세요.
- 확장이 실행되는 동안 최근 활동 50건의 동작과 시각, 결과를 보관합니다. 대상 탭이 확인되면 탭 번호도 표시합니다. 기록 지우기는 목록만 지우며 성공 횟수는 유지합니다.
- 화면 확인은 초록색으로 최대 8개 요소, 클릭은 노란색, 입력은 파란색, 대상을 확인할 수 있는 실패는 빨간색으로 표시합니다. 동작 표시는 패널에서 끄거나 시스템 모션 감소 설정으로 끌 수 있습니다.

---

## English

[한국어](#한국어) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Share only the Chrome tabs you choose with a local MCP client. Inspect visible controls, fill ordinary text, click buttons, scroll, open HTTPS tabs and group approved tabs.

Control approved Chrome tabs without installing either production app. Use the 0.3.0 extension and local server together for concurrent requests and site checks.

![Choose which Chrome tabs to share with your AI client. The panel shows two example tabs with separate Revoke buttons.](docs/screenshots/en/tabs.png)

<details>
<summary>Explore the 0.2.0 side panel and setup screens</summary>

The setup screen shows the initial state. The other previews use sample data.

![Recent activity shows example inspections, clicks and text entries without logging the typed text.](docs/screenshots/en/activity.png)

![Paused access blocks new requests. Resume or revoke all approved tabs.](docs/screenshots/en/pause.png)

![Setup and diagnostics before granting access to the first tab.](docs/screenshots/en/setup.png)

![Connection recovery instructions when the local server is unavailable.](docs/screenshots/en/reconnect.png)

</details>

### MCP setup

[Add JUNS Browser to Chrome](https://chromewebstore.google.com/detail/juns-browser/ndbdgfepjnnaklagomokafoedhnpffcj), then use the setup for your app. If you already have `mcpServers`, add only the `juns-browser` entry.

**Codex**

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
```

**Claude Code**

```sh
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

**Antigravity / Cursor / Gemini CLI**

```json
{
  "mcpServers": {
    "juns-browser": {
      "command": "npx",
      "args": [
        "-y",
        "@zunstar/browser@alpha"
      ]
    }
  }
}
```

Restart your app and click the dog icon on an HTTPS tab.

Only grant access to tabs you trust. Local programs running as your OS user can reach the host. Website content can reach your AI provider through your MCP client. Do not use this on sensitive pages. See SECURITY.md.

[Privacy](PRIVACY.md) · [Setup and removal](docs/install/README.md)

### Toolbar status

- **ON** means you approved this tab. Call `browser_tabs` in your MCP client to check the connection. Click the icon again to revoke access.
- **ERR** means the local connection failed or closed. Start the JUNS Browser MCP server in your client, then click the icon again.
- **NO** means the tab is unavailable. Wait for a regular HTTPS tab to finish loading outside Incognito.

### Working across tabs

Ask your AI app to list approved tabs, then use the IDs in the side panel to identify each target. Requests for different tabs can run concurrently. An overlapping operation on the same tab is rejected. Inspect again before continuing. Never repeat a submission with an unknown outcome. Tab access is shared across local clients.

### Side panel

Click the toolbar icon to approve an HTTPS tab and open the panel. Assign a shortcut in Chrome's extension shortcuts to open the panel without granting access. Closing the panel does not revoke access. “Request received” indicates a local request, not a persistent AI connection.

Pause (II) blocks new requests including inspection. Resume requires a fresh inspection. Revoke all disconnects all approved tabs across windows. Neither action undoes already dispatched operations. `browser_new_tab` opens a background tab that requires separate approval. The activity log holds 50 entries in worker memory, including target tab IDs when available. Clear log leaves session counts intact. Disable action outlines in the panel or use reduced motion.
