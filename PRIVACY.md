# JUNS Browser privacy

JUNS Browser shares individual tabs you select with tools running on your computer. It accepts HTTPS pages and development pages served from this computer, such as localhost. Click the toolbar icon to grant access. Click again, navigate away, reload or close the tab to revoke access. Development pages keep access while they reload or move within the same address and port. This release excludes incognito tabs.

Two choices in the side panel extend access, and both are off until you make them. “Keep approval within the site” keeps access when an approved tab reloads or moves within the same site. “Always allow” asks for Chrome's permission for one site. AI can then open that site in new tabs and use them, including windows the site opens and its return from a login page. While steps run there, Chrome also loads a small part of the extension in new pages of that site, so that their first dialog can be answered. It does nothing in tabs without a run. Remove the site in the side panel to end this. All other new tabs require separate approval.

When a client requests an inspection, the extension processes the page address and visible controls locally. The client can receive the site's origin, the title of the tab, its ID and group, control labels and states. For local development pages it also receives the path. On other pages it can only ask whether the address contains a whole part, such as /orders, and gets yes or no. Every client can see your options and the list of sites you always allow. The extension omits form values and filters some sensitive controls. A client can ask whether a field holds one exact value and gets only yes or no. For password, code and card fields on internet sites it gets no answer. Inspections list password fields by name only, and only on local development pages. Labels and headings may still contain personal information. Do not connect a page containing private information or credentials.

Clients can also read the visible text of an approved tab, without typed values and drafts. While its steps run, a client also receives short notices that the page announces, the messages of page dialogs and, when it asks, page errors. On internet sites an error about a file that failed to load names only the site of that file. The extension keeps dialog and error messages in memory until the client collects them, for at most 15 seconds after its last request, and stores none of them. The session storage of the page only holds how its dialogs are to be answered while steps run. In labels, text and messages the extension hides email addresses, Korean mobile and 050 numbers with or without the country code, Korean resident numbers written in two parts and card numbers written in groups. Landline numbers, card numbers written as one block, names, addresses and other details remain. Screen capture is off by default. When you turn it on, clients can receive a picture of the approved tab in front, and nothing on it is hidden.

Clients can request text entry, clicks, keys, scrolling, moving within an approved site, opening tabs, closing tabs that JUNS Browser opened and grouping approved tabs. The extension communicates with a local native host. Other programs running as your OS user can access that host. Only connect tabs on a trusted computer.

JUNS Browser has no analytics service and does not send tab content to a developer server. The AI client you connect may transmit tool results to its model provider and keep conversation logs. Websites you interact with receive actions and entered text. Revoking a tab stops future access but does not erase data already shared.

## Side panel

The panel shows approved site origins and tab IDs across windows. It keeps up to 50 recent action types, target tab IDs when available, timestamps and outcomes, plus aggregate success counts in service worker memory. Entries exclude page text, typed values and URLs. Clear log removes recent entries, not counts. This state is discarded when the worker stops. Closing the panel does not revoke access. Use Revoke all to disconnect all approved tabs. Your options are stored in Chrome on this computer. Allowed sites are stored with Chrome's own site permissions.

## Limited Use

JUNS Browser uses data from approved tabs only to carry out the browser tasks you request and return results to your chosen client. It does not sell user data, use it for advertising or credit decisions, or transfer it for unrelated purposes. The developer does not receive your tab contents. Review your AI client's data settings before connecting a tab.

JUNS Browser's use and transfer of user data follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including its Limited Use requirements.

## Contact

For questions, open a [GitHub issue](https://github.com/zunstar/juns-browser/issues) without personal information. Report sensitive findings privately.
