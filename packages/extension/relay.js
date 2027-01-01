// Hands on to the worker what a page said, because dialogs.js cannot reach it from the page's own world. This
// runs in Chrome's isolated world. Chrome runs one file only once at the start of a page, so it is not part of
// dialogs.js. A page can send the event as well, so only so much goes through until the next request.
globalThis.junsSpare = 60;
globalThis.junsEar ??= ({ detail }) => {
  if (!Array.isArray(detail) || !detail.every((part) => typeof part === "string") || detail.length !== 2 || junsSpare-- <= 0) return;
  chrome.runtime?.sendMessage(detail.map((part) => part.slice(0, 2000))).catch(() => {});
};
addEventListener("junsSaid", globalThis.junsEar);
