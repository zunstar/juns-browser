![JUNS Browser](docs/icon.png)

# JUNS Browser

[한국어](README.ko.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Share only the Chrome tabs you choose with a local MCP client. Inspect visible controls, fill ordinary text, click buttons, scroll, open HTTPS tabs and group approved tabs.

## Alpha quick start

Requires macOS 27 or Windows 11 26H2 (build 26300). Windows desktop testing is pending. Use Node 26 LTS or an existing Node 22 or 24 LTS. The first run downloads a managed Python environment into your home directory. No repository clone is needed for the npm alpha.

```sh
npx -y @zunstar/browser@alpha doctor
```

Choose one client, then restart it.

```sh
codex mcp add juns-browser -- npx -y @zunstar/browser@alpha
claude mcp add --scope user juns-browser -- npx -y @zunstar/browser@alpha
```

For other local stdio clients, use command `npx` and arguments `["-y", "@zunstar/browser@alpha"]`. If the alpha is not yet available, run `npm pack --ignore-scripts` in a source checkout and replace `npx -y @zunstar/browser@alpha` with `npx -y --package="/absolute/path/zunstar-browser-0.1.0-alpha.3.tgz" juns-browser`.

Start the MCP server to register the per-user Chrome host. Load the extension directory printed by doctor in developer mode. Click the toolbar icon on an HTTPS tab. Ask for browser_tabs, then browser_inspect. Click again to revoke. New tabs need approval. Tab navigation revokes access.

The extension and its native host live in packages/extension and packages/native_host. packages/mcp exposes seven tools. packages/protocol/client.py is the client source for both production apps. Run python3 scripts/sync_clients.py --check with the sibling checkouts to detect drift. The apps can edit media without this server.

Only grant access to tabs you trust. Local programs running as your OS user can reach the host. Website content can reach your AI provider through your MCP client. Do not use this on sensitive pages. See SECURITY.md.

[Privacy](PRIVACY.md) · [Setup and removal](docs/install/README.md)
