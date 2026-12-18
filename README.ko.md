# JUNS Browser

[English](README.md#english) · [보안](SECURITY.md) · [기여 방법](CONTRIBUTING.md)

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

## MCP 설정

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

## 0.2.0 사이드 패널

일반 HTTPS 탭에서 확장 아이콘을 누르면 해당 탭을 승인하고 Chrome 사이드 패널을 엽니다. 패널만 열려면 Chrome 확장 프로그램 단축키 설정에서 JUNS Browser의 패널 열기에 키를 지정하세요. 패널을 닫아도 승인은 유지됩니다. **요청 수신됨**은 로컬 프로그램에서 요청을 받았다는 뜻이며 AI 앱의 현재 접속을 보장하지 않습니다.

- 개별 해제는 해당 탭의 접근을 취소합니다. 전체 해제는 모든 창의 승인과 로컬 연결을 끊습니다.
- 일시정지(II)는 승인 목록을 유지하면서 조회를 포함한 새 요청을 차단합니다. 이미 전달한 동작은 취소할 수 없습니다. 재개한 후에는 먼저 화면을 다시 검사하세요.
- 활동에는 현재 서비스 워커가 실행되는 동안 최근 50건의 동작 종류와 시각, 결과만 남습니다. 기록 지우기는 목록만 지우며 성공 횟수는 유지합니다.
- 화면 확인은 초록색으로 최대 8개 요소, 클릭은 노란색, 입력은 파란색, 대상을 확인할 수 있는 실패는 빨간색으로 표시합니다. 동작 표시는 패널에서 끄거나 시스템 모션 감소 설정으로 끌 수 있습니다.
