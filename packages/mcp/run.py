"""Runs several page steps in one call. The extension checks approval again for every step."""
from asyncio import CancelledError, create_task, sleep
import re
from secrets import token_hex
from time import monotonic
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, model_validator
from packages.protocol.client import HELP, request_async

PASSIVE = ("wait", "expect", "read", "inspect")
MOVES = ("goto", "back", "forward", "reload")
SETS = ("fill", "type", "select", "check", "uncheck")
# The native host gives up after 15 seconds, so a longer wait is several requests. Each takes one of the
# eight places there. In between, whoever was turned away gets a chance.
HOLD, TURN, REST = 10000, 5000, 0.15
# How long a repeated step looks for the text of until before it goes on. What a button brings often comes from a server.
LOOK, GLANCE = 1000, 200
# What a person gets at least to answer a dialog, in seconds.
ASKED = 14
# How an answer begins when nothing was sent, because eight other requests or another run came first.
BUSY = ("Browser busy", "Tab busy")
NOBODY = "No tab is approved, or Chrome is not running. The user has to click the JUNS Browser icon in the tab to work on."
UNKNOWN = "Outcome unknown. Inspect before any further action. Never repeat a submission."
UNHEARD = "A page was loaded during the run, and its first errors may be missing. A reload shows them all on sites that the user always allows."
UNENDED = "The browser did not confirm the end of the run. The page may go on answering its dialogs for up to 15 seconds."
LOCKED = 'The new tab can be used once the user clicks the JUNS Browser icon in it. With "Always allow" for the site its new tabs need no click.'
UNSURE = "Tab {} came up around a step. Chrome does not tell whether this page, another tab in use or the user opened it."
ANSWERED = "The page asked something and the answer was no. If the user agrees to it, repeat that step with dialogs set to accept."
TO_TYPE = " A prompt window then gets the text in prompt_text."
PRESET = "A prompt window got the text that was in it already, which may be none. To type another one, set prompt_text."
KEYS = (r"^((Control|Shift|Alt|Meta)\+)*(Enter|Escape|Tab|Backspace|Delete|Space|Home|End|PageUp|PageDown"
        r"|Arrow(Up|Down|Left|Right)|F([1-9]|1[0-2])|[^\s])$")
# What a step can name. Anything else in it would be passed over in silence.
TARGET = ("name", "text", "css", "kind", "nth", "within")
AGAIN = ("repeat", "until")
MOST = 50
CHECKS = ("url", "gone", "state", "value", "count")
USES = {"goto": ("url",), "back": (), "forward": (), "reload": (), "wait": ("ms",), "read": ("text", "css", "nth"), "inspect": ("name", "kind", "css", "nth", "within"), "expect": (*TARGET, *CHECKS),
        "fill": (*TARGET, "value"), "type": (*TARGET, "value"), "select": (*TARGET, "value"), "click": (*TARGET, *AGAIN), "press": (*TARGET, "key", *AGAIN), "scroll": (*TARGET, "delta", *AGAIN)}
# Some clients fill in every parameter. An empty text would match anything.
FILLED = BeforeValidator(lambda value: None if isinstance(value, str) and not value.strip() else value)
Words = Annotated[str | None, FILLED]


class Step(BaseModel):
    """Everything that a step names about its target has to fit."""
    model_config = ConfigDict(extra="forbid")

    do: Literal["click", "double_click", "right_click", "hover", "fill", "type", "select", "check", "uncheck",
                "press", "scroll", "goto", "back", "forward", "reload", "wait", "expect", "read", "inspect"]
    name: Words = Field(None, description="Control name as listed by browser_inspect, or whole words of it")
    text: Words = Field(None, description="Visible text of the target, text to expect, or text of the lines to read. Whole words of a line are enough, and capital letters make no difference. Phone numbers and email addresses match only in full")
    css: Words = Field(None, description="CSS selector. With text as well, the element that also shows this text")
    kind: Words = Field(None, description="Narrows matches: button, link, textbox, checkbox, select...")
    nth: int | None = Field(None, ge=1, description="Which match to use, from 1")
    within: Words = Field(None, description="Text in the same table row, card or section as the target, such as an order number")
    value: str | None = Field(None, max_length=2000, description="Text that fill or type puts in place of what the field holds, option to select by its visible name, or by group and name such as Seoul > Mapo, or the value a field is expected to have")
    key: Words = Field(None, pattern=KEYS, description="Key to press, such as Enter or Control+s")
    url: Words = Field(None, max_length=2048, description="Address to go to, or whole parts of the address to expect, such as /orders or page=2")
    gone: Words = Field(None, description="Text expected to disappear. Holds as well if it has not come yet")
    state: Annotated[Literal["enabled", "disabled", "checked", "unchecked", "selected", "unselected", "expanded",
                             "collapsed"] | None, FILLED] = Field(None, description="Expected state of the control. checked also holds for a button that is pressed in")
    count: int | None = Field(None, ge=0, description="Expected number of matches")
    delta: int | None = Field(None, ge=-2000, le=2000, description="Pixels to scroll down")
    ms: int | None = Field(None, ge=0, le=60000, description="Time to wait")
    repeat: int | None = Field(None, ge=1, le=MOST, description="For click, press and scroll: do it again up to this many times, as long as the control is there or something scrolls")
    until: Words = Field(None, description="For click, press and scroll: do it again until this text shows. Nothing is pressed any more once it is there")
    timeout_ms: int | None = Field(None, ge=0, le=60000, description="Overrides the timeout of the run")
    confirmed: bool = Field(False, description="True only after the user approved this exact step")

    @model_validator(mode="after")
    def complete(self):
        extra = [name for name, value in self if value and name not in ("do", "timeout_ms", "confirmed", *USES.get(self.do, TARGET))]
        if extra:
            raise ValueError(f"{self.do} does not use {', '.join(extra)}" + (". Use expect to wait for something on the page" if self.do == "wait" else ""))
        if self.do in ("read", "inspect") and self.nth and self.css is None:
            raise ValueError(f"nth of {self.do} needs css")
        if self.do == "scroll" and self.delta is None and (self.repeat or self.until):
            raise ValueError("scroll needs delta to go on")
        aimed = any(value is not None for value in (self.name, self.text, self.css, self.within and self.kind))
        if self.within and not aimed and self.do != "inspect":
            raise ValueError("within needs name, text, css or kind")
        checks = [name for name in CHECKS if self.do == "expect" and getattr(self, name) is not None]
        if len(checks) > 1 or (aimed and checks and checks[0] in ("url", "gone")):
            raise ValueError("expect checks one thing. Give each check its own step")
        needs = {"fill": self.value, "type": self.value, "select": self.value, "press": self.key, "goto": self.url,
                 "wait": self.ms, "scroll": self.delta if not aimed else True,
                 "expect": self.url if self.url is not None else self.gone if self.gone is not None else aimed or None}
        if self.do in needs and needs[self.do] is None:
            raise ValueError(f"{self.do} is missing its value, key, url, ms, delta or target")
        if not aimed and (self.state or self.do in ("click", "double_click", "right_click", "hover", "fill", "type",
                                                    "select", "check", "uncheck")):
            raise ValueError(f"{self.do} needs name, text or css")
        return self


def brief_control(item, *marks):
    """Drops what is false or only useful for drawing. A page can list 150 controls."""
    always, marks = ("index", "kind", "name", "options", "checked", "expanded", "selected", "pressed"), ("disabled", "focused", *marks)
    return {key: item[key] for key in (*always, *marks) if key in item and (item[key] or key in always)}


def _brief(rows):
    """A page can repeat an error at every step. The first and the latest ones tell the most."""
    rows = list(dict.fromkeys(rows))
    return rows if len(rows) <= 21 else rows[:10] + [f"{len(rows) - 20} more"] + rows[-10:]


def _on_page(step):
    """Whether this step only looks for a text, no matter where on the page."""
    return step.do == "expect" and step.model_dump(exclude_none=True, exclude={"do", "timeout_ms", "confirmed"}).keys() == {"text"}


def _checks(step, later):
    """What the steps right after an action take as proof of it, by their place among them. A new page shows nothing
    from before, and a step that sets a field is there for its value."""
    found = {}
    for number, check in enumerate(later, 1):
        if check.do == "expect" and not (step.do in SETS and (check.value is not None or check.state)):
            found[number] = check.model_dump(exclude_none=True, exclude={"do", "timeout_ms", "confirmed"})
        elif check.do not in PASSIVE:
            break
    short = [] if step.do in (*PASSIVE, *MOVES) else [one for one in found.items() if len(str(one[1])) <= 400]
    return dict(short[:5])


def _doubt(step, number, acted):
    """What a check is worth that held before the action already."""
    if step.gone is not None:
        return f'Step {number}: "{step.gone}" was not seen since step {acted} and may still come, so this proves nothing. Expect what shows in the end.'
    what = f'"{step.text}" was already shown' if _on_page(step) else "this was already so"
    return f"Step {number}: {what} before step {acted}, so it does not prove that step {acted} worked."


def _fails_with(reply, *reasons):
    """By how the error begins. Words of the page come later in it."""
    return reply.get("error", "").startswith(reasons)


def _is_final(reply):
    """Whether no other step gets anywhere. So it is after a pause and behind a dialog that the user leaves open. In a tab
    that another run has just used, only the last steps of a form might get through."""
    return bool(reply.get("ended") or reply.get("asks") or _fails_with(reply, *BUSY))


async def _insist(ask, reason, seconds=HOLD / 1000):
    """Asks again as long as this is the answer."""
    end = monotonic() + seconds
    while _fails_with(reply := await ask(), reason) and monotonic() < end:
        await sleep(0.1)
    return reply


async def ask_browser(op, patient=False, **params):
    """patient waits for a free place. The local program serves eight requests at a time and turns others away
    before they reach the browser."""
    reply = await _insist(lambda: request_async("browser", op, **params), "Browser busy", HOLD / 1000 if patient else 0)
    return {"error": NOBODY} if reply.get("error") == HELP else reply


async def _pause(look, seconds):
    """Looks at the page first and every ten seconds, so that its dialogs are answered, its notices are heard and the user
    can stop the run. A page that is still coming in is waited for."""
    end = monotonic() + seconds
    while (left := end - monotonic()) > 0:
        reply = await look(timeout=round(min(left * 1000, TURN)))
        if "error" in reply:
            return reply
        await sleep(max(0, min(end - monotonic(), REST if "waiting" in reply else HOLD / 1000)))
    return {"dispatched": True}


async def _send(page, step, options, timeout):
    params = step.model_dump(exclude_none=True, exclude_defaults=True, exclude={"timeout_ms", *AGAIN}) | options
    begun = monotonic()
    deadline = begun + timeout / 1000
    known = {}
    while True:
        left = max(0, round((deadline - monotonic()) * 1000))
        try:
            reply = await page.ask(timeout=min(left, TURN), **params, **({"said": page.said()} if _on_page(step) else {}))
        except ValueError as error:
            return {"error": f"{error}. Nothing was sent."}
        known |= {name: reply[name] for name in ("already", "shown") if name in reply}
        if "asks" in reply:
            deadline = max(deadline, begun + ASKED)
        if reply.get("typed", 0) > params.get("typed", 0):
            deadline = monotonic() + HOLD / 1000
            # What is shown from now on may be there because of this step.
            params.pop("before", None)
        elif "sent" in reply and "sent" not in params and step.do in MOVES:
            # The page gets all of the time, however long the delay before the move was.
            deadline = monotonic() + timeout / 1000
        elif not {"typed", "waiting"} & reply.keys():
            return known | reply
        elif monotonic() >= deadline:
            reason = reply.get("waiting") or f"Only {reply['typed']} characters were typed. The page did not take more."
            return {"error": reason, "unmet": not {"asks", "sent", "typed"} & reply.keys()} | {name: reply[name] for name in ("asks", "absent") if name in reply}
        # The extension keeps nothing between requests, so it hears how far the step got.
        params |= {"again": True} | {name: reply[name] for name in ("typed", "sent") if name in reply}
        await sleep(REST)


def _glance(step):
    if step.do == "scroll":
        return 0
    return LOOK if step.do == "click" or step.key in ("Enter", "Space") else GLANCE


async def _repeat(page, step, options, timeout):
    """Goes on like a person at a long list, until the text shows or there is no more to press or to scroll."""
    goal = step.until and Step(do="expect", text=step.until)
    first, times, most, end = {"dispatched": True}, 0, step.repeat or MOST, monotonic() + timeout / 1000
    # The page looks once more right before the press, because the text may come while the step waits.
    unless = {"unless": step.until} if goal and step.do != "scroll" else {}

    def ended(reason=""):
        if goal:
            return {"error": " ".join(filter(None, [f'"{step.until}" did not show. The step ran {times} times.', reason]))}
        return first | {"times": times} | ({"why": reason} if reason else {})

    while True:
        if goal:
            seen = await _send(page, goal, page.watch, timeout if times == most else min(_glance(step), timeout) if times else 0)
            if not seen.get("unmet"):
                return seen if "error" in seen else first | {"times": times}
        if times == most:
            return ended()
        reply = await _send(page, step, options | unless, timeout)
        if "met" in reply:
            return first | {"times": times}
        if times and "absent" in reply:
            return ended(reply["error"])
        if "error" in reply:
            return reply | ({"error": f"{reply['error']} The step ran {times} times."} if times else {})
        if "left" in reply:
            return reply
        # A list may load more a moment after it came to its end.
        if reply.get("scrolled") == 0:
            if monotonic() >= end:
                return ended("Nothing scrolls any more.")
            await sleep(0.2)
            continue
        first, times, end = first if times else reply, times + 1, monotonic() + timeout / 1000
        options = {name: value for name, value in options.items() if name != "before"}


class _Page:
    """One tab during one run. Collects what the page says along the way."""
    leaving = set()

    def __init__(self, tab, watch, asks):
        self.tab, self.watch, self.run, self.going = tab, watch, token_hex(8), {}
        self.asks = {"asks": True} if asks else {}
        self.heard = {name: [] for name in ("opened", "unsure", "messages", "dialogs", "errors")}
        self.late = False
        self.mark()

    async def ask(self, **params):
        reply = await ask_browser("act", patient=True, tab=self.tab, run=self.run, **self.asks, **self.going, **params)
        # From now on the extension refuses if the user took the tab back in between.
        if not _fails_with(reply, *BUSY):
            self.going = {"going": True} | {name: reply[name] for name in ("began",) if name in reply}
        if reply.get("error") == NOBODY:
            reply["ended"] = True
        if "earlier" in reply:
            self._hear(reply["earlier"])
            self.mark()
        self._hear(reply)
        return reply

    def _hear(self, reply):
        self.late |= reply.get("late", False)
        for name, rows in self.heard.items():
            rows += reply.get(name, [])

    def mark(self):
        """Whatever the page says from now on may come from the next action."""
        self.since = {name: len(rows) for name, rows in self.heard.items()}

    def said(self):
        """The latest of it. A request to the local program is limited in size."""
        return {name: self.heard[name][self.since[name]:][-10:] for name in ("dialogs", "messages")}

    async def look(self, timeout=0, **more):
        """Keeps the tab and notices a pause. A page whose dialogs the user answers is left alone."""
        target = {"css": "html"} if self.watch or more else {"url": "/"}
        return await self.ask(do="expect", timeout=timeout, **target, **self.watch, **more)

    async def finish(self):
        """Gives the tab back to the user. Asking for it twice does no harm."""
        return await _insist(lambda: self.ask(do="finish", timeout=0, **self.watch), "Outcome unknown")

    def leave(self):
        """The user stopped the run. This interrupts a step that still waits and frees the tab."""
        task = create_task(_insist(self.finish, "Tab busy", 5))
        self.leaving.add(task)
        task.add_done_callback(self.leaving.discard)


async def run_steps(tab, steps, *, delay_ms=0, timeout_ms=5000, typing_ms=0, dialogs="dismiss", prompt_text=None,
                    watch_errors=False, keep_going=False, show=False):
    watch = ({"dialogs": dialogs} if dialogs != "ask" else {}) | ({"errors": True} if watch_errors else {})
    watch |= {} if prompt_text is None else {"prompt": prompt_text}
    page = _Page(tab, watch, dialogs == "ask")
    try:
        if show:
            await page.look(show=True)
        options = {"pace": delay_ms, "typing": typing_ms} | watch
        result = await _walk(page, steps, options, timeout_ms, keep_going)
    except CancelledError:
        page.leave()
        raise
    found = result.pop("found") | page.heard
    # A slow page gets its approval after it was first reported.
    found["opened"] = list({one["tab"]: one for one in found["opened"]}.values())
    found["notes"] += [UNSURE.format(tab) for tab in found.pop("unsure")]
    if any(one.get("approved") is False for one in found["opened"]):
        found["notes"].append(LOCKED)
    asked = {re.match(r"\w*", text)[0] for text in found["dialogs"]}
    if dialogs == "dismiss" and asked & {"confirm", "prompt"}:
        found["notes"].append(ANSWERED + (TO_TYPE if "prompt" in asked else ""))
    if dialogs == "accept" and prompt_text is None and any(re.match("prompt(: |$)", text) for text in found["dialogs"]):
        found["notes"].append(PRESET)
    if page.late:
        found["notes"].append(UNHEARD)
    for name in ("messages", "errors"):
        found[name] = _brief(found[name])
    return result | {name: rows for name, rows in found.items() if rows}


async def _walk(page, steps, options, timeout_ms, keep_going):
    failed, notes, read, controls, repeated, times = [], [], [], [], [], []
    reply, acted, weak = {}, 0, []

    def tabs():
        return {one["tab"] for one in page.heard["opened"]}

    def fail(number, reason):
        failed.append({"step": number, "do": steps[number - 1].do, "error": reason})

    for number, step in enumerate(steps, 1):
        started, known = monotonic(), tabs()
        checks = _checks(step, steps[number:])
        if step.do == "wait":
            reply = await _pause(page.look, step.ms / 1000)
        else:
            send = _repeat if step.repeat or step.until else _send
            if step.do not in PASSIVE:
                page.mark()
            reply = await send(page, step, options | ({"before": list(checks.values())} if checks else {}),
                               timeout_ms if step.timeout_ms is None else step.timeout_ms)
        times.append(round((monotonic() - started) * 1000))
        if step.do not in PASSIVE:
            acted, weak = number, [number + list(checks)[n] for n in reply.get("already", [])]
        if "text" in reply:
            read.append({"step": number} | {name: reply[name] for name in ("text", "next") if name in reply})
        if "items" in reply:
            controls.append({"step": number, "items": [brief_control(item) for item in reply["items"]]} | ({"truncated": True} if reply["truncated"] else {}))
        if "times" in reply:
            repeated.append({"step": number, "times": reply["times"]} | ({"ended": reply["why"]} if "why" in reply else {}))
        if reply.get("differs"):
            notes.append(f"Step {number}: the page changed the value after it was filled in, to format or refuse it. Check it with expect.")
        if reply.get("gone"):
            notes.append(f"Step {number}: the control went away while it was pressed. Check with expect what came of it.")
        if reply.get("off"):
            notes.append(f"Step {number}: the control was switched off while it was pressed, so it was not clicked. Check with expect what came of it.")
        if reply.get("unsent"):
            notes.append(f"Step {number}: {reply['unsent']}")
        if tabs() - known and number < len(steps):
            notes.append(f"Step {number}: a new tab opened. The steps after it stayed in this tab.")
        if reply.get("scrolled") == 0:
            notes.append(f"Step {number}: nothing scrolled. " + ("An open window may hold the page still. Close it first." if reply.get("locked") else "This may be the end."))
        if "error" in reply or not reply.get("dispatched"):
            fail(number, reply.get("error", UNKNOWN))
            if _is_final(reply) or not keep_going:
                break
        elif number in weak and not {"shown", "said"} & reply.keys():
            notes.append(_doubt(step, number, acted))
        elif "left" in reply and number < len(steps):
            fail(number + 1, reply["left"])
            break
    if not (reply.get("ended") or "left" in reply):
        last = await page.finish()
        if "error" in last and last["error"] != reply.get("error"):
            notes.append(UNENDED if _fails_with(last, "Outcome unknown") else last["error"])
    done = len(times) - sum(one["step"] <= len(times) for one in failed)
    return {"ok": not failed, "done": done, "of": len(steps), "ms": times, "found": {"failed": failed, "notes": notes, "read": read, "controls": controls, "repeated": repeated}} \
        | ({"left": reply["left"]} if "left" in reply and number == len(steps) else {})
