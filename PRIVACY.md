# JUNS Browser privacy

JUNS Browser shares individual HTTPS tabs you select with tools running on your computer. Click the toolbar icon to grant access. Click again, navigate away, reload or close the tab to revoke access. New tabs require separate approval. This release excludes incognito tabs.

When a client requests an inspection, the extension processes the page address and visible controls locally. The client can receive the site's origin, tab ID, control labels, positions and states. The extension omits form values and filters some sensitive controls. Labels and headings may still contain personal information. Do not connect a page containing private information or credentials.

Clients can request text entry, clicks, scrolling, opening HTTPS tabs and grouping approved tabs. The extension communicates with a local native host. Other programs running as your OS user can access that host. Only connect tabs on a trusted computer.

JUNS Browser has no analytics service and does not send tab content to a developer server. The AI client you connect may transmit tool results to its model provider and keep conversation logs. Websites you interact with receive actions and entered text. Revoking a tab stops future access but does not erase data already shared.

For questions, open a [GitHub issue](https://github.com/zunstar/juns-browser/issues) without personal information. Report sensitive findings privately.
