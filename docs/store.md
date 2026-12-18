# Chrome Web Store listing draft

## JUNS Browser

### 한국어

JUNS Browser는 사용자가 승인한 Chrome 탭을 AI 앱에 연결합니다. AI가 버튼을 클릭하고 텍스트를 입력하거나 화면을 스크롤하는 동안 사이드 패널에서 작업을 확인하고 접근을 해제할 수 있습니다.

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
일반 HTTPS 페이지에서 강아지 아이콘을 누르세요. ON이 표시되면 AI 앱에 browser_tabs 실행을 요청해 연결을 확인하세요. 새 탭은 따로 승인해야 합니다. 아이콘을 다시 누르거나 페이지를 새로고침하면 승인이 해제됩니다.

같은 운영체제 계정의 다른 프로그램도 승인한 탭에 접근할 수 있습니다. 도구 결과가 AI 제공자에게 전달될 수 있으므로 민감한 정보가 있는 탭은 연결하지 마세요.

### English

JUNS Browser connects Chrome tabs you approve to your AI app. Your AI can inspect controls, click buttons, enter text, scroll, open HTTPS tabs and group approved tabs. Monitor actions and revoke access in the side panel.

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
Click the dog icon on a regular HTTPS page. When ON appears, ask your AI app to run browser_tabs to check the connection. Approve each new tab separately. Click again, reload, navigate away or close the tab to revoke access.

Your AI provider may receive tool results. Other programs running under your OS account may access approved tabs. Avoid sensitive pages. Review actions involving payments or publishing before allowing them.

No Google affiliation.

## Permissions for reviewers

- activeTab limits access to tabs selected with the toolbar icon.
- scripting runs packaged inspection and interaction code on selected tabs.
- nativeMessaging exchanges requests with the local JUNS Browser host.
- tabGroups lets the user group approved tabs under a chosen title.

Privacy documentation is in PRIVACY.md. Test with a harmless HTTPS page and an isolated Chrome profile. Verify browser_tabs, browser_inspect and revocation. Confirm the store-assigned extension ID matches the native host allowlist before distributing the package.

## Side panel permission (0.2.0)

sidePanel — Shows approved sites, recent action types and results, and lets the user pause requests or revoke tab access without leaving the current page. Opening the panel by shortcut does not grant access.
