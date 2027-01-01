# Contributing to JUNS

Open an issue with the product version, OS release, expected behavior and a minimal reproduction using synthetic content. Keep account data, credentials, private URLs and personal files out of reports.

Run the following checks in the project directory using a supported Node LTS release and Python 3.15 with uv.

```sh
npm ci --ignore-scripts
node --test
uv sync --locked
uv run --no-sync python -m unittest discover -s tests
npm audit
uv audit --locked
npm pack --dry-run --ignore-scripts
```

On macOS with Chrome installed, also run the real browser check. It uses a disposable profile and leaves your own Chrome alone.

```sh
node tests/live/check.mjs
```

Give a part of a case's name to run that case alone. On a busy computer, `SUITES=1` runs one Chrome at a time.

The files in `packages/extension/page` run inside web pages, in the order that `inpage.js` lists. The other files belong to the service worker and the side panel.

Include a regression test for a fix. Use isolated user profiles for native host tests. Do not publish packages, register tools in another user's environment or submit paid prompts as part of tests.
