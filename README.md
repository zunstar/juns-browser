# JUNS Browser

[한국어](#한국어) · [English](#english)

## 한국어

[보안](SECURITY.md) · [기여 방법](CONTRIBUTING.md)

직접 승인한 Chrome 탭만 로컬 AI 앱에 연결합니다. AI가 화면을 확인하고 버튼을 클릭하거나 텍스트를 입력하는 동안 사이드 패널에서 접근을 관리할 수 있습니다.

승인한 Chrome 탭을 여러 AI 앱에서 조작할 수 있게 합니다. 영상과 음악 제작 앱은 선택 사항입니다.

`browser_run`과 동작 옵션, 되돌리기 어려운 버튼 앞에서 멈추는 기능에는 0.4.0 이상의 확장과 로컬 서버가 함께 필요합니다. 로컬 서버는 AI 앱을 다시 시작하면 새 버전으로 바뀌고, 확장은 Chrome이 자동으로 업데이트합니다. 바로 받으려면 `chrome://extensions`에서 개발자 모드를 켜고 **업데이트**를 누르세요.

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

앱을 다시 시작하고 HTTPS 탭이나 이 컴퓨터의 개발 화면(`localhost`)에서 강아지 아이콘을 누르세요. Chrome 121 이상, macOS 27이나 Windows 11 26H2(빌드 26300), Node.js 22, 24, 26 LTS에서 동작합니다.

믿을 수 있는 탭만 승인하세요. 탭의 내용은 AI 앱을 거쳐 AI 제공자에게 전달될 수 있고, 같은 계정으로 실행되는 다른 프로그램도 승인한 탭에 접근할 수 있습니다. 민감한 화면에는 쓰지 마세요.

[개인정보](PRIVACY.md) · [개발자용 설치와 제거](docs/install/README.md)

### 아이콘 표시

- **ON**은 이 탭을 승인했다는 뜻입니다. 아이콘을 다시 누르면 해제됩니다.
- **ERR**는 로컬 서버와 연결하지 못했거나 연결이 끊겼다는 뜻입니다. AI 앱에서 JUNS Browser 서버를 시작한 뒤 아이콘을 다시 누르세요.
- **NO**는 연결할 수 없는 탭이라는 뜻입니다. 시크릿 창이 아닌 곳에서 HTTPS 탭이나 개발 화면이 다 열린 뒤에 누르세요.

### 여러 탭에서 작업하기

AI 앱에 “승인한 탭을 보여 줘”라고 요청하세요. 같은 사이트가 여러 개면 사이드 패널에 표시된 탭 번호를 지정하세요. 예를 들어 “7번과 8번 탭에서 각각 어떤 버튼이 보이는지 동시에 확인해 줘”라고 요청할 수 있습니다.

서로 다른 탭의 요청은 한 번에 여덟 개까지 동시에 처리하고, 넘치면 번갈아 합니다. 같은 탭에 작업이 겹치면 뒤의 요청을 거절합니다. `browser_run`은 끝날 때까지 그 탭을 맡습니다. 화면을 다시 확인하고 제출 여부를 모를 때는 재전송하지 마세요. 탭은 특정 AI 앱에 독점 배정되지 않습니다.

오래 쓰지 않은 탭을 Chrome이 재우면 탭 번호가 바뀝니다. 계속 허용한 사이트는 승인이 이어지고, 승인한 개발 화면은 재우지 않습니다. 나머지 탭은 아이콘을 다시 누르세요.

### 여러 단계를 한 번에 실행하기

“7번 탭에서 이메일을 채우고 저장한 다음, 저장되었다는 글이 나오는지 확인해 줘”라고 요청하면 AI가 `browser_run`을 한 번만 호출합니다.

```json
{
  "tab": 7,
  "steps": [
    {"do": "fill", "name": "이메일", "value": "test@example.com"},
    {"do": "click", "name": "저장"},
    {"do": "expect", "text": "저장되었습니다"}
  ]
}
```

단계마다 대상이 나타나고 누를 수 있을 때까지 기다린 뒤 실행합니다. 실패하면 몇 번째 단계가 왜 실패했는지, 비슷한 이름이 있는지 알려 줍니다. 이름은 낱말이 통째로 맞아야 하므로 “활성화”로는 “비활성화”를 누르지 않습니다. 맞는 것이 여러 개면 아무것도 누르지 않고 몇 개인지 알려 줍니다. 잠깐 떴다가 사라진 알림과 새로 열린 탭도 결과에 담깁니다. 확인한 것이 동작 전부터 그랬다면, 그 확인으로는 성공을 알 수 없다고 알려 줍니다. 빠진 칸 때문에 Chrome이 폼을 보내지 않았으면 그 까닭도 적습니다.

| 단계 | 하는 일 |
|---|---|
| `click` `double_click` `right_click` `hover` | 마우스 동작 |
| `fill` `type` `select` `check` `uncheck` | 값을 한 번에 채우기, 자동 완성이 뜨도록 글자를 하나씩 입력하기, 목록과 체크 상자 고르기. 채우기와 입력은 칸에 있던 글을 바꿉니다. |
| `press` `scroll` | `Enter`, `ArrowDown`, `Control+k` 같은 키 누르기, 화면이나 안쪽 칸 스크롤 |
| `goto` `back` `forward` `reload` | 승인한 사이트 안에서 이동. 개발 화면이나, 승인 유지를 켰거나 계속 허용한 사이트에서 됩니다. |
| `wait` `expect` | 시간만큼 기다리기, 글, 입력값, 상태, 개수, 주소 확인하기. `expect`에 `css`와 `text`를 함께 적으면 그 칸의 글만 봅니다. 알림 창이나 잠깐 뜬 알림이 한 말도 나온 글로 봅니다. |
| `read` `inspect` | 그때의 화면 글이나 컨트롤 목록 받기. `css`를 적으면 방금 뜬 창처럼 화면의 한 부분만 받습니다. |

| 단계에 함께 적는 것 | 하는 일 |
|---|---|
| `within` | 같은 줄이나 카드, 묶음에 있는 글로 대상을 좁힙니다. 예를 들어 주문 번호를 적으면 그 주문의 버튼을 누릅니다. |
| `nth` `kind` | 여러 개가 맞을 때 몇 번째인지, 버튼인지 링크인지 정합니다. |
| `repeat` `until` | `click`, `press`, `scroll`을 정한 횟수만큼, 또는 `until`에 적은 글이 나올 때까지 되풀이합니다. “더 보기”나 계속 이어지는 목록에 씁니다. 버튼을 누른 뒤에는 `until`의 글을 1초까지 기다려 보고 다시 누릅니다. 화면이 더 느리면 `delay_ms`를 늘리세요. |

| 옵션 | 하는 일 |
|---|---|
| `delay_ms` `typing_ms` | 동작 전 대기와 글자 사이 간격. 사이드 패널에서 고른 값보다 짧아지지 않습니다. |
| `timeout_ms` | 단계마다 기다리는 최대 시간. 기본값은 5초입니다. 서버가 느려 화면이 늦게 뜨면 늘리세요. |
| `group` | 그룹에 있는 승인한 탭 최대 6개에서 동시에 실행합니다. |
| `show` | 탭을 앞으로 꺼내 실행합니다. Chrome은 뒤에 있는 탭의 그리기와 애니메이션을 멈춥니다. |
| `dialogs` | 알림, 확인, 인쇄 창에 답하는 방법. 기본값 `dismiss`는 “아니요”로 답하고 내용을 결과에 적습니다. `accept`는 “예”로 답합니다. `ask`는 사용자가 직접 답하도록 열어 두고, 답하면 다음 단계를 이어 갑니다. `timeout_ms`까지, 짧아도 14초는 기다립니다. |
| `prompt_text` | `accept`일 때 글을 묻는 창에 넣을 글. 정하지 않으면 창에 이미 있던 글로 답합니다. |
| `watch_errors` | 실행하는 동안 생긴 페이지 오류를 모아 어느 파일의 몇 번째 줄인지와 함께 알려 줍니다. 화면이 뜨면서 낸 오류는 **계속 허용**한 사이트에서만 다 모읍니다. |
| `keep_going` | 실패해도 다음 단계를 이어 갑니다. |

결제나 삭제처럼 되돌리기 어려워 보이는 버튼은 누르지 않고 멈춥니다. 되돌릴 수 없다고 적은 창의 버튼도 마찬가지입니다. 다른 화면으로 가는 링크와 목록의 선택지는 삭제하는 것에서만 멈춥니다. 약관 동의 상자를 체크할 때, 여러 줄 입력칸에서 `Enter`를 누를 때, 입력칸 밖에서 `Delete`를 누를 때도 멈춥니다. 사용자가 허락하면 AI가 그 단계에 `confirmed`를 붙여 다시 요청합니다. 이 컴퓨터의 개발 화면에서는 멈추지 않습니다.

인터넷 사이트에서는 비밀번호와 인증 코드, 카드번호를 사용자가 직접 넣습니다. 화면이나 코드가 그렇게 부르는 칸에 AI가 쓰려고 하면 `confirmed`가 있어도 거절합니다.

새 화면이 뜨자마자 나오는 알림에도 AI가 답하게 하려면 그 사이트를 **계속 허용**하세요. 아이콘으로만 승인한 탭과 다른 사이트로 옮겨 간 첫 화면에서는 Chrome 때문에 AI가 답할 수 없으니 사용자가 직접 닫아야 합니다. 실행이나 승인이 끝나거나, 일시정지하거나 사이트 허용을 취소하면 그 뒤에 뜨는 창은 바로 사용자에게 돌아옵니다. 쓰던 글이 있는 화면을 떠날 때 Chrome이 띄우는 확인 창은 언제나 사용자가 답합니다.

파일 올리기, 끌어서 놓기, 다른 사이트의 iframe 조작은 지원하지 않습니다. `hover`는 스크립트로 여는 메뉴만 엽니다. 스타일시트만으로 펼치는 메뉴는 열지 못하니, 그 안의 링크 주소를 알면 `goto`로 가세요. 버튼 스크립트가 여는 팝업은 Chrome이 막으므로, 필요하면 주소창에서 그 사이트의 팝업을 허용하세요.

### 탭 그룹

`browser_group`으로 승인한 탭을 묶고 제목과 색을 정하거나 접을 수 있습니다. 승인한 탭이 이미 있는 그룹에는 탭을 더 넣을 수 있고, `remove`로 뺄 수도 있습니다. 사용자가 만든 다른 그룹은 건드리지 않습니다. `browser_new_tab`으로 연 탭은 승인한 탭 바로 옆에 뜨고, `group`을 주면 그 그룹에서 열립니다. `browser_close`는 JUNS Browser가 연 탭만 닫습니다.

### 동작 옵션

옵션은 사이드 패널에서만 바꿀 수 있습니다. AI는 고른 값을 볼 수만 있습니다.

| 옵션 | 기본값 | 하는 일 |
|---|---|---|
| 동작 전 대기 | 없음 | 누를 곳을 먼저 표시하고 최대 5초까지 기다립니다. 탭을 열고 묶고 닫기 전에도 기다립니다. 기다리는 동안 일시정지하거나 승인을 끊으면 실행하지 않습니다. |
| 글자 사이 간격 | 한 번에 | `type` 단계에서 글자마다 최대 0.3초를 둡니다. |
| 같은 사이트에서는 승인 유지 | 꺼짐 | 새로고침하거나 같은 사이트의 다른 화면으로 이동해도 승인이 풀리지 않습니다. 개발 화면은 이 옵션과 상관없이 유지됩니다. 새로 열린 탭은 따로 승인해야 합니다. |
| 화면 캡처 허용 | 꺼짐 | 앞에 보이는 승인한 탭을 그림으로 AI에 전달합니다. 화면에 있는 개인정보는 가려지지 않습니다. |
| 페이지에서 동작 위치 표시 | 켜짐 | 동작할 곳에 테두리를 표시합니다. |

승인한 탭 옆의 **계속 허용**을 누르고 Chrome의 확인 창에서 허용하면, AI가 그 사이트를 새 탭으로 열어 바로 쓸 수 있습니다. 그 사이트가 여는 새 창도 이어서 쓸 수 있습니다. 같은 사이트라도 직접 연 탭은 아이콘을 눌러야 연결됩니다. Chrome을 다시 켠 뒤에는 HTTPS 탭이나 개발 화면에서 아이콘을 눌러 연결을 시작하세요. 이때 누른 탭도 AI와 공유되니, 원하지 않으면 한 번 더 눌러 해제하세요. 계속 허용한 사이트의 연결은 남습니다.

### 사이드 패널

일반 HTTPS 탭이나 개발 화면에서 확장 아이콘을 누르면 해당 탭을 승인하고 Chrome 사이드 패널을 엽니다. 패널만 열려면 Chrome 확장 프로그램 단축키 설정에서 JUNS Browser의 패널 열기에 키를 지정하세요. 패널을 닫아도 승인은 유지됩니다. **요청 수신됨**은 로컬 프로그램에서 요청을 받았다는 뜻이며 AI 앱의 현재 접속을 보장하지 않습니다.

- 개별 해제는 해당 탭의 접근을 취소합니다. 전체 해제는 모든 창의 승인과 로컬 연결을 끊습니다.
- 일시정지(II)는 승인 목록을 유지하면서 조회를 포함한 새 요청을 차단합니다. 이미 전달한 동작은 취소할 수 없습니다. 진행 중이던 `browser_run`은 재개해도 이어지지 않으니, 재개한 후에는 먼저 화면을 다시 검사하세요.
- `browser_new_tab`은 현재 탭을 유지하고 새 탭을 백그라운드에서 엽니다. 계속 허용한 사이트가 아니면 새 탭을 따로 승인하세요.
- 확장이 실행되는 동안 최근 활동 50건의 동작과 시각, 결과를 보관합니다. 대상 탭이 확인되면 탭 번호도 표시합니다. 기록 지우기는 목록만 지우며 성공 횟수는 유지합니다.
- 화면 확인은 초록색으로 최대 8개 요소, 클릭은 노란색, 입력은 파란색으로 표시합니다. 되돌리기 어려워 보여 멈춘 버튼과 `browser_click`이나 `browser_fill`이 다루지 못한 컨트롤은 빨간색으로 표시합니다. 동작 표시는 패널에서 끄거나 시스템 모션 감소 설정으로 끌 수 있습니다.

---

## English

[한국어](#한국어) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Share only the Chrome tabs you choose with a local MCP client. Inspect controls, fill forms, run and check several steps in one call, and arrange tab groups.

Control approved Chrome tabs without installing either production app.

`browser_run`, the options and the stop before buttons that look hard to undo need both the extension and the local server from 0.4.0 or later. Restarting your AI app brings the new server, and Chrome updates the extension by itself. To get it at once, turn on developer mode in `chrome://extensions` and press **Update**.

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

Restart your app and click the dog icon on an HTTPS tab or a local development page (`localhost`). It runs on macOS 27 and Windows 11 26H2 (build 26300) with Chrome 121 or later and Node.js 22, 24 or 26 LTS.

Only grant access to tabs you trust. Local programs running as your OS user can reach the host. Website content can reach your AI provider through your MCP client. Do not use this on sensitive pages. See SECURITY.md.

[Privacy](PRIVACY.md) · [Setup and removal](docs/install/README.md)

### Toolbar status

- **ON** means you approved this tab. Call `browser_tabs` in your MCP client to check the connection. Click the icon again to revoke access.
- **ERR** means the local connection failed or closed. Start the JUNS Browser MCP server in your client, then click the icon again.
- **NO** means the tab is unavailable. Wait for a regular HTTPS or local development tab to finish loading outside Incognito.

### Working across tabs

Ask your AI app to list approved tabs, then use the IDs in the side panel to identify each target. Up to eight requests for different tabs run at a time. More of them take turns. An overlapping operation on the same tab is rejected, and a `browser_run` keeps its tab until it ends. Inspect again before continuing. Never repeat a submission with an unknown outcome. Tab access is shared across local clients.

When Chrome puts an unused tab to sleep, the tab gets another number. Always allowed sites stay approved, and an approved development page is kept awake. Click the icon again in other tabs.

### Run several steps at once

Ask “In tab 7, fill in the email, save, and check that the profile was saved”. Your AI app makes a single `browser_run` call.

```json
{
  "tab": 7,
  "steps": [
    {"do": "fill", "name": "Email", "value": "test@example.com"},
    {"do": "click", "name": "Save"},
    {"do": "expect", "text": "Profile saved"}
  ]
}
```

Each step waits until its target is there and ready, then acts. A failure reports the step, the reason and similar names. Names match by whole words, so “Active” never presses “Inactive”. If several controls match, nothing is pressed and you learn how many there are. The result also carries short notices that already disappeared and tabs that opened. If what you check for was so before the action, the result says that the check proves nothing. If Chrome did not send a form because of a missing field, the result says why.

| Step | What it does |
|---|---|
| `click` `double_click` `right_click` `hover` | Mouse actions |
| `fill` `type` `select` `check` `uncheck` | Set a value at once, type one character at a time so that suggestions appear, choose from lists and boxes. `fill` and `type` replace what the field holds. |
| `press` `scroll` | Press keys such as `Enter`, `ArrowDown` or `Control+k`, scroll the page or an inner pane |
| `goto` `back` `forward` `reload` | Move within the approved site. Works on local development pages, always allowed sites and with “Keep approval within the site”. |
| `wait` `expect` | Wait for a time, check text, a field's value, state, count or address. `expect` with both `css` and `text` looks at the text of that element only. What a dialog or a short notice said counts as shown. |
| `read` `inspect` | Get the text or the controls of the page at that point. With `css`, only one part of it, such as a window that just opened. |

| Added to a step | What it does |
|---|---|
| `within` | Narrows the target to the row, card or section that shows this text. An order number leads to the button of that order. |
| `nth` `kind` | Which of several matches, or whether it is a button or a link |
| `repeat` `until` | Do a `click`, `press` or `scroll` this many times, or until the text in `until` shows. Made for “Show more” and endless lists. After pressing a button it looks for the text in `until` for up to a second before it presses again. Raise `delay_ms` for a slower page. |

| Option | What it does |
|---|---|
| `delay_ms` `typing_ms` | Delay before each action and between characters. Never shorter than your choice in the side panel. |
| `timeout_ms` | Longest wait per step, 5 seconds by default. Raise it for a server that is slow to deliver a page |
| `group` | Run in up to 6 approved tabs of a group at the same time |
| `show` | Bring the tab forward first. Chrome stops drawing and animations in tabs behind others. |
| `dialogs` | How to answer alerts, confirmations and print windows. The default `dismiss` answers no and lists them in the result. `accept` answers yes. `ask` leaves them open for you and goes on once you answered. It waits as long as `timeout_ms`, and 14 seconds at least. |
| `prompt_text` | What to enter into a window that asks for a text, together with `accept`. Without it the text that is there already is confirmed. |
| `watch_errors` | Report page errors that appear during the run, with the file and line they come from. Errors of a page that is just loading are complete only on sites you always allow. |
| `keep_going` | Continue after a failed step |

A button that looks hard to undo, such as a payment or a deletion, is not pressed. Links to another page and list options stop only where they delete something. The run also stops for buttons in a window that says there is no way back, for ticking a box that gives consent, for `Enter` in a multi-line field and for `Delete` outside a field. Once you agree, your AI app repeats that step with `confirmed`. Local development pages skip this stop.

On internet sites you enter passwords, one-time codes and card numbers yourself. A step that would write into a field that the page or its code calls so is refused, even with `confirmed`.

To have dialogs answered that open as soon as a page loads, choose **Always allow** for that site. Chrome prevents this in tabs approved with the icon alone and on the first page after a move to another site, so you close those yourself. Later dialogs are yours again as soon as the run or the approval ends, or when you pause or remove the site. The window in which Chrome asks before it leaves a page with unsaved changes is always yours.

File uploads, drag and drop and frames from other sites are not supported. `hover` opens menus that a script opens. It cannot open those that unfold by the style sheet alone, so use `goto` if you know the address of the entry. Chrome blocks windows opened by page scripts. If you need them, allow pop-ups for that site in the address bar.

### Tab groups

`browser_group` groups approved tabs, sets the title and color, and collapses the group. It can add tabs to a group that already holds an approved tab and take them out with `remove`. Your other groups stay untouched. `browser_new_tab` opens a tab right next to the approved one, or inside a group if you name one with `group`. `browser_close` closes only tabs that JUNS Browser opened.

### Options

Only you can change these, in the side panel. AI apps can read the current values.

| Option | Default | What it does |
|---|---|---|
| Delay before each action | None | Outlines the target and waits up to 5 seconds. Opening, grouping and closing tabs wait too. Pausing or revoking during the delay cancels the action. |
| Delay between characters | All at once | Leaves up to 0.3 seconds after each character of a `type` step |
| Keep approval within the site | Off | Reloading or moving to another page of the same site keeps access. Local development pages always keep it. New tabs still need approval. |
| Allow screen capture | Off | Sends the approved tab in front to your AI as a picture. Personal data on it is not masked. |
| Highlight actions on the page | On | Outlines the target of each action |

Choose **Always allow** next to an approved tab and confirm Chrome's prompt to let AI open that site in new tabs and use them at once. Windows opened by that site continue too. Tabs you opened yourself still need the icon. After restarting Chrome, click the icon in an HTTPS or local development tab to connect. That tab is shared too, so click once more if you do not want that. The connection stays for your allowed sites.

### Side panel

Click the toolbar icon to approve an HTTPS or local development tab and open the panel. Assign a shortcut in Chrome's extension shortcuts to open the panel without granting access. Closing the panel does not revoke access. “Request received” indicates a local request, not a persistent AI connection.

Pause (II) blocks new requests including inspection. A `browser_run` in progress ends and does not go on after you resume, so inspect again first. Revoke all disconnects all approved tabs across windows. Neither action undoes already dispatched operations. `browser_new_tab` opens a background tab that requires separate approval unless you always allow its site. The activity log holds 50 entries in worker memory, including target tab IDs when available. Clear log leaves session counts intact. Outlines are green for up to 8 inspected elements, yellow for clicks and blue for text entry. They are red for a button that a run did not press because it looks hard to undo, and for a control that `browser_click` or `browser_fill` could not use. Disable action outlines in the panel or use reduced motion.
