# Chrome Web Store listing draft

## JUNS Browser

Connect approved Chrome tabs to a local MCP client. Choose a tab, click the toolbar icon and check for ON. Click again to disconnect. New tabs require a separate click.

Inspect visible controls, fill ordinary text fields, click buttons, scroll, open HTTPS tabs and group approved tabs. Use one extension for JUNS Flow and JUNS Flow Music.

Requires the separate JUNS Browser native host and a compatible local MCP client. See the installation guide before installing. This alpha targets macOS 27 and Windows 11 26H2. Windows desktop testing is pending. No Google affiliation.

## Permissions for reviewers

- activeTab limits access to tabs selected with the toolbar icon.
- scripting runs packaged inspection and interaction code on selected tabs.
- nativeMessaging exchanges requests with the local JUNS Browser host.
- tabGroups lets the user group approved tabs under a chosen title.

Privacy documentation is in PRIVACY.md. Test with a harmless HTTPS page and an isolated Chrome profile. Verify browser_tabs, browser_inspect and revocation. Confirm the store-assigned extension ID matches the native host allowlist before distributing the package.
