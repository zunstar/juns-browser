// Answers page dialogs and hears page errors while a client runs steps. This belongs in the
// page's own world, where alert, confirm and console are. The worker sends watchPage there. On
// sites the user always allows, Chrome also runs this file in new pages before their own scripts.
(() => {
  // Goes to the page on its own, so it brings everything it needs. Without a wish it continues
  // the run that an earlier page of the same tab belonged to. False if it came too late.
  function watchPage(wish, latest = Infinity) {
    const KEY = "junsWatch", LASTS = 15000, MOST = 20, LONGEST = 2000;
    const inner = window !== window.top;
    const stored = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
    const left = stored();
    if (Date.now() > latest || !(wish || left?.until > Date.now())) return false;
    const { answer, errors } = wish || left, choice = answer + " " + errors;
    if (window.junsWatch?.choice === choice) return window.junsWatch.renew(wish?.typed);
    // A run that broke off may have left another answer behind.
    window.junsWatch?.stop();

    // Kept with the tab, so that its next page goes on.
    let own = { answer, errors, choice, until: left?.until };
    const read = () => { const kept = !inner && stored(); return kept?.choice === choice ? kept : own; };
    // Windows that a page opens receive a copy of what its tab stores. So a page that only found
    // a run there never says yes, and answers for a moment, until the worker names its tab.
    const patience = Date.now() + 1000;
    let named = Boolean(wish);
    let end, typed;
    // Without another request the page gets its own dialogs back, even if the run never finished.
    function expire() {
      clearTimeout(end);
      end = setTimeout(stop, read().until - Date.now());
    }
    let told = { dialogs: 0, errors: 0, late: 0 };
    // The text for prompt windows comes with every request and waits nowhere.
    function renew(text) {
      named = true;
      typed = text;
      told = { dialogs: 0, errors: 0, late: 0 };
      own.until = Date.now() + LASTS;
      try { if (!inner) sessionStorage.setItem(KEY, JSON.stringify(own)); } catch { /* This page stores nothing. */ }
      expire();
      return true;
    }
    // Goes out to relay.js at once, because a page often says something and moves on. Nothing of it stays.
    const note = (kind, text) => { if (told[kind]++ < MOST) dispatchEvent(new CustomEvent("junsSaid", { detail: [kind, String(text).slice(0, LONGEST)] })); };

    const undo = [];
    const watch = window.junsWatch = { choice, renew, stop };
    // Timers run late in tabs behind others, so the time counts too.
    const live = () => window.junsWatch === watch && Date.now() < read().until && (named || Date.now() < patience);
    // Clients see internet addresses nowhere else either. Same rule as isLocal in access.js.
    const local = /^(localhost|127\.0\.0\.1|\[::1\]|.+\.(localhost|test))$/.test(window.location?.hostname);
    function missing({ tagName = "", src, href }) {
      const address = String(src || href?.baseVal || href || ""), from = /^\w+:\/\/[^/]*/.exec(address);
      return "Failed to load " + (local ? address.replace(/[?#].*/, "") : tagName.toLowerCase() + (from ? " from " + from[0] : ""));
    }
    // The first line of code in the error, or where Chrome gave up reading a script.
    function placeOf({ error, reason, filename, lineno, colno }) {
      const [, path, line, column] = /\w+:\/\/[^/\s]+(\/[^\s?#:)]*)[^\s)]*?:(\d+):(\d+)/.exec((error || reason)?.stack || `${filename}:${lineno}:${colno}`) || [];
      return local && path ? ` at ${path}:${line}:${column}` : "";
    }
    function failed(event) {
      if (!live()) return;
      const said = "reason" in event ? event.reason?.message || event.reason || "A promise was rejected" : event.message;
      note("errors", said ? said + placeOf(event) : missing(event.target));
    }
    // The page may put its own function there meanwhile, and that one stays.
    function replace(owner, name, make) {
      const kept = owner[name], mine = owner[name] = make(kept);
      undo.push(() => { if (owner[name] === mine) owner[name] = kept; });
    }
    const agrees = () => named && answer === "accept";
    // As in a field for a password, a client writes none of these on the internet.
    const SECRET = /pass\s?(?:word|code|phrase)|\b(?:pin|otp|cvc|cvv)\b|one[- ]time|(?:verification|security|authentication|access) code|card number|비밀\s*번호|암호|인증\s*(?:번호|코드)|보안\s*(?:번호|코드|카드)|카드\s*번호/i;
    const isSecret = (message) => typed !== undefined && !local && SECRET.test(message);
    const answers = {
      alert: () => undefined,
      print: () => undefined,
      confirm: agrees,
      prompt: (message, preset = "") => agrees() && !isSecret(message) ? String(typed ?? preset) : null,
    };
    function refused(name, message) {
      if (answer !== "accept" || !/confirm|prompt/.test(name)) return "";
      if (!named) return ", answered with no because the page had just opened";
      return name === "prompt" && isSecret(message) ? ", answered with no because only the user enters passwords and codes" : "";
    }
    if (answer) for (const name in answers) replace(window, name, (kept) => function (message = "", ...rest) {
      if (!live()) return kept.call(window, message, ...rest);
      note("dialogs", name + refused(name, message) + (message === "" ? "" : ": " + message));
      return answers[name](message, ...rest);
    });
    if (errors) {
      addEventListener("error", failed, true);
      addEventListener("unhandledrejection", failed);
      replace(console, "error", (kept) => function (...parts) {
        if (live()) note("errors", parts.map((part) => part?.message || part).join(" "));
        return kept.apply(console, parts);
      });
    }
    // Chrome keeps earlier pages whole and may show one again after the run has ended.
    const returned = (event) => { if (event.persisted && (read() === own || !live())) stop(); };
    addEventListener("pageshow", returned);
    function stop() {
      clearTimeout(end);
      removeEventListener("pageshow", returned);
      removeEventListener("error", failed, true);
      removeEventListener("unhandledrejection", failed);
      for (const one of undo) one();
      delete window.junsWatch;
      try { if (!inner) sessionStorage.removeItem(KEY); } catch { /* This page stores nothing. */ }
    }
    if (!wish) return expire();
    renew(wish.typed);
    // This page loaded during the run, unheard until now.
    if (errors && !inner && performance.timeOrigin > wish.began) note("late", "");
    return true;
  }

  if (typeof document === "undefined") globalThis.watchPage = watchPage;
  else watchPage();
})();
