# Chrome Web Store listing draft

## JUNS Browser

### 한국어

JUNS Browser는 사용자가 승인한 Chrome 탭을 AI 앱에 연결합니다. AI가 양식을 채우고 버튼을 누르고 결과를 확인하는 여러 단계를 한 번에 실행합니다. 사이드 패널에서 작업을 지켜보고, 동작 전 대기 시간을 정하고, 접근을 해제할 수 있습니다.

MCP 설정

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

탭 승인
일반 HTTPS 페이지나 이 컴퓨터의 개발 화면(localhost)에서 강아지 아이콘을 누르세요. ON이 표시되면 AI 앱에 browser_tabs 실행을 요청해 연결을 확인하세요. 아이콘을 다시 누르거나 탭을 닫으면 승인이 해제됩니다. 인터넷 사이트는 새로고침하거나 이동해도 해제되고, 개발 화면은 새로고침해도 유지됩니다. Chrome 121 이상, macOS 27이나 Windows 11 26H2, Node.js 22, 24, 26 LTS가 필요합니다.

선택할 수 있는 옵션
같은 사이트 안에서 승인을 유지하거나, 믿는 사이트를 계속 허용하거나, 화면 캡처를 허용할 수 있습니다. 모두 꺼진 상태로 시작합니다.

같은 운영체제 계정의 다른 프로그램도 승인한 탭에 접근할 수 있습니다. 도구 결과가 AI 제공자에게 전달될 수 있으므로 민감한 정보가 있는 탭은 연결하지 마세요.

### English

JUNS Browser connects Chrome tabs you approve to your AI app. Your AI can fill forms, press buttons and check the result in one run of several steps, and arrange tab groups. Watch each action, set a delay before it and revoke access in the side panel.

MCP setup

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

Approve a tab
Click the dog icon on a regular HTTPS page or a development page on this computer (localhost). When ON appears, ask your AI app to run browser_tabs to check the connection. Click again or close the tab to revoke access. On internet sites, reloading or navigating away revokes it too, while development pages keep it when they reload. Requires Chrome 121 or later, macOS 27 or Windows 11 26H2, and Node.js 22, 24 or 26 LTS.

Optional choices
Keep approval within the same site, always allow a site you trust, or allow screen capture. All of them start switched off.

Your AI provider may receive tool results. Other programs running under your OS account may access approved tabs. Avoid sensitive pages. Review actions involving payments or publishing before allowing them.

No Google affiliation.

## Permissions for reviewers

- activeTab limits access to tabs selected with the toolbar icon.
- scripting runs packaged inspection and interaction code on selected tabs. On sites the user always allows, a packaged script is also registered for new pages of that site while steps run, so that their first dialog can be answered.
- nativeMessaging exchanges requests with the local JUNS Browser host.
- tabGroups lets the user group approved tabs under a chosen title and color.
- storage keeps the options chosen in the side panel, such as the delay before each action. No page content is stored.
- Optional host permissions are requested one site at a time, only when the user presses Always allow next to an approved tab in the side panel. They let the client open that site in a new tab without another click on the icon. The user can remove each site in the side panel. HTTPS sites and development pages on this computer (localhost, 127.0.0.1, [::1], *.localhost, *.test) can be requested. Nothing is requested at install or update.

Privacy documentation is in PRIVACY.md. Test with a harmless HTTPS page and an isolated Chrome profile. Verify browser_tabs, browser_inspect, browser_run, the options in the side panel and revocation. Confirm the store-assigned extension ID matches the native host allowlist before distributing the package.

## Side panel permission (0.2.0)

sidePanel — Shows approved sites, recent action types and results, and lets the user pause requests or revoke tab access without leaving the current page. Opening the panel by shortcut does not grant access.
