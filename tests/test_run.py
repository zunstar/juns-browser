"""Steps against a scripted extension. No browser or socket is involved."""
import asyncio
import unittest
from unittest.mock import patch

from pydantic import ValidationError
from packages.mcp import run
from packages.mcp.run import Step
from packages.protocol.client import HELP


class InNoTime(asyncio.SelectorEventLoop):
    """Jumps to the next moment for which something is planned."""
    now = 0

    def time(self):
        return self.now

    def _run_once(self):
        if not self._ready and self._scheduled:
            self.now = max(self.now, self._scheduled[0].when())
        super()._run_once()


class Steps(unittest.TestCase):
    def setUp(self):
        self.sent, self.ended = [], []
        self.now = 0.0
        self.enterContext(patch.object(run, "request_async", self.request))
        self.enterContext(patch.object(run, "sleep", self.sleep))
        self.enterContext(patch.object(run, "monotonic", lambda: self.now))
        self.answer = lambda **request: {"dispatched": True}

    async def request(self, scope, op, **params):
        (self.ended if params.get("do") == "finish" else self.sent).append(dict(op=op, **params))
        return self.answer(op=op, **params)

    async def sleep(self, seconds):
        self.now += seconds

    def run_steps(self, *steps, **options):
        return asyncio.run(run.run_steps(7, [Step(**step) for step in steps], **options))

    def test_every_step_is_sent_in_order_with_the_chosen_delay(self):
        result = self.run_steps({"do": "fill", "name": "Email", "value": "a"}, {"do": "press", "key": "Enter"}, delay_ms=300)
        self.assertEqual((result["ok"], result["done"], result["of"]), (True, 2, 2))
        self.assertEqual([(one["do"], one["pace"], one["tab"]) for one in self.sent], [("fill", 300, 7), ("press", 300, 7)])

    def test_the_tab_comes_forward_before_anything_else_and_only_on_request(self):
        for first in ({"do": "click", "name": "A"}, {"do": "read"}, {"do": "wait", "ms": 1}):
            self.sent.clear()
            self.run_steps(first, {"do": "click", "name": "B"}, show=True)
            self.assertEqual([one.get("show", False) for one in self.sent], [True] + [False] * (len(self.sent) - 1))
        self.sent.clear()
        self.run_steps({"do": "click", "name": "A"})
        self.assertFalse(any("show" in one for one in self.sent + self.ended))

    def test_the_first_failure_stops_the_rest(self):
        self.answer = lambda **request: {"error": "2 matches."} if request["do"] == "click" else {"dispatched": True}
        steps = [{"do": "click", "name": "Save"}, {"do": "reload"}]
        result = self.run_steps(*steps)
        self.assertEqual(result["failed"], [{"step": 1, "do": "click", "error": "2 matches."}])
        self.assertEqual((result["ok"], len(self.sent)), (False, 1))
        self.sent.clear()
        result = self.run_steps(*steps, keep_going=True)
        self.assertEqual((result["ok"], result["done"], len(self.sent)), (False, 1, 2))

    def test_a_pause_or_lost_approval_stops_even_when_failures_are_tolerated(self):
        self.answer = lambda **request: {"error": "JUNS Browser paused.", "ended": True}
        result = self.run_steps({"do": "click", "name": "A"}, {"do": "click", "name": "B"}, keep_going=True)
        self.assertEqual((len(self.sent), result["done"]), (1, 0))

    def test_steps_after_leaving_the_approved_page_are_not_attempted(self):
        self.answer = lambda **request: {"dispatched": True, "left": "The page moved."}
        result = self.run_steps({"do": "click", "name": "Next"}, {"do": "click", "name": "Buy"}, keep_going=True)
        self.assertEqual(len(self.sent), 1)
        self.assertEqual(result["failed"], [{"step": 2, "do": "click", "error": "The page moved."}])
        last = self.run_steps({"do": "click", "name": "Next"})
        self.assertEqual((last["ok"], last["left"]), (True, "The page moved."))
        self.answer = lambda **request: {"error": "2 matches."} if request["name"] == "A" else {"dispatched": True, "left": "The page moved."}
        mixed = self.run_steps({"do": "click", "name": "A"}, {"do": "click", "name": "Next"}, keep_going=True)
        self.assertEqual((mixed["ok"], len(mixed["failed"]), mixed["left"]), (False, 1, "The page moved."))

    def test_a_check_that_held_before_the_action_is_no_proof(self):
        self.answer = lambda **request: {"dispatched": True} | ({"already": [n for n, one in enumerate(request["before"]) if "Save" in one.values()]} if "before" in request else {})
        click, wait = {"do": "click", "name": "Save"}, {"do": "wait", "ms": 1}
        result = self.run_steps(click, wait, {"do": "expect", "text": "Save"}, click, {"do": "expect", "text": "Saved"}, {"do": "expect", "css": "#status", "text": "Save"}, click, {"do": "read"})
        self.assertEqual([one.get("before") for one in self.sent if one["do"] == "click"], [[{"text": "Save"}], [{"text": "Saved"}, {"css": "#status", "text": "Save"}], None])
        self.assertTrue(result["ok"])
        self.assertEqual(result["notes"], ['Step 3: "Save" was already shown before step 1, so it does not prove that step 1 worked.',
                                           "Step 6: this was already so before step 4, so it does not prove that step 4 worked."])

    def test_whole_checks_go_along_with_the_action_before_them(self):
        checks = [{"name": "Email", "value": ""}, {"css": "tr", "within": "1013", "count": 0}, {"name": "Save", "kind": "button", "state": "disabled"}, {"url": "/orders"}, {"gone": "Saving"}]
        expects = [{"do": "expect", "timeout_ms": 9, **one} for one in checks]
        self.run_steps({"do": "press", "key": "Enter"}, *expects, {"do": "expect", "text": "Saved"})
        self.assertEqual(self.sent[0]["before"], checks, "no more than five of them")
        # A step that sets a field is there for its value. A page that was just loaded holds nothing from before.
        for action, sent in (({"do": "fill", "name": "Email", "value": "a"}, [1, 3, 4]), ({"do": "check", "name": "News"}, [1, 3, 4]), ({"do": "reload"}, None), ({"do": "goto", "url": "http://localhost/orders"}, None)):
            self.sent.clear()
            self.run_steps(action, *expects)
            self.assertEqual(self.sent[0].get("before"), sent and [checks[n] for n in sent], action)

    def test_what_the_page_said_since_the_last_action_goes_along_with_a_text_to_expect(self):
        replies = {"A": {"messages": ["m1"], "dialogs": ["alert: d1"]}, "B": {"earlier": {"messages": ["m2"]}, "messages": ["m3"], "dialogs": ["alert: d3"]}}
        self.answer = lambda **request: {"dispatched": True} | (replies.get(request.get("name"), {}) if request["do"] == "click" else {"messages": ["m4"]} if request["do"] == "read" else {})
        text = {"do": "expect", "text": "Saved"}
        result = self.run_steps(text, {"do": "click", "name": "A"}, text, {"do": "click", "name": "B"}, text, {"do": "read"}, text, {"do": "expect", "css": "p", "text": "Saved"}, {"do": "expect", "gone": "Saving"})
        self.assertEqual([one.get("said") for one in self.sent if one["do"] == "expect"], [
            {"dialogs": [], "messages": []}, {"dialogs": ["alert: d1"], "messages": ["m1"]}, {"dialogs": ["alert: d3"], "messages": ["m3"]}, {"dialogs": ["alert: d3"], "messages": ["m3", "m4"]}, None, None])
        self.assertEqual((result["messages"], result["dialogs"]), (["m1", "m2", "m3", "m4"], ["alert: d1", "alert: d3"]))

    def test_a_long_wait_hears_of_everything_that_was_said_meanwhile(self):
        def chatty(**request):
            self.now += request.get("timeout", 0) / 1000
            return {"waiting": "not shown", "messages": [f"m{len(self.sent)}"]}
        self.answer = chatty
        self.run_steps({"do": "expect", "text": "Saved"}, timeout_ms=60000)
        self.assertEqual([one["said"]["messages"] for one in self.sent][:3], [[], ["m1"], ["m1", "m2"]])
        # A request to the local program is limited in size.
        self.assertEqual(self.sent[11]["said"]["messages"], [f"m{n}" for n in range(2, 12)])

    def test_a_text_that_was_said_is_proof_even_if_the_page_showed_it_before(self):
        self.answer = lambda **request: {"dispatched": True} | ({"already": [0]} if "before" in request else {"said": True} if request["do"] == "expect" else {})
        self.assertNotIn("notes", self.run_steps({"do": "click", "name": "Save"}, {"do": "expect", "text": "Saved"}))

    def test_a_step_goes_on_until_the_page_says_that_there_is_no_more(self):
        def shop(**request):
            if request["do"] == "expect" and "state" not in request:
                return {"dispatched": True} if "alert: End" in request["said"]["dialogs"] else {"waiting": "not shown"}
            last = request["do"] == "click" and sum(one["do"] == "click" for one in self.sent) == 2
            return {"dispatched": True} | ({"dialogs": ["alert: End"]} if last else {})
        self.answer = shop
        self.assertEqual(self.run_steps({"do": "click", "name": "More", "until": "End"})["repeated"], [{"step": 1, "times": 2}])

    def test_a_text_that_never_came_has_not_gone_away(self):
        for seen, already, noted in ((False, [0], True), (True, [0], False), (False, [], False)):
            def page(**request):
                if request["do"] == "expect" and "again" not in request and seen:
                    return {"waiting": '"Saving" is still shown.', "shown": True}
                return {"dispatched": True} | ({"already": already} if "before" in request else {})
            self.answer = page
            result = self.run_steps({"do": "click", "name": "Save"}, {"do": "expect", "gone": "Saving"})
            self.assertEqual(result.get("notes"), ['Step 2: "Saving" was not seen since step 1 and may still come, so this proves nothing. Expect what shows in the end.'] if noted else None)

    def test_a_step_that_is_too_long_fails_without_losing_the_others(self):
        def limited(**request):
            if len(request.get("text", "")) > 9000:
                raise ValueError("Request too large")
            return {"dispatched": True, "messages": [request["do"]]}
        self.answer = limited
        result = self.run_steps({"do": "click", "name": "Save"}, {"do": "expect", "text": "x" * 9001})
        self.assertEqual(result["failed"], [{"step": 2, "do": "expect", "error": "Request too large. Nothing was sent."}])
        self.assertEqual((result["done"], result["messages"]), (1, ["click", "finish"]))
        self.assertNotIn("before", self.sent[0])

    def test_the_page_can_be_read_between_and_after_the_steps(self):
        texts = iter([{"dispatched": True, "text": "3 orders"}, {"dispatched": True, "text": "Total 100", "next": 4000, "messages": ["Saved"]},
                      {"error": "This tab is not approved.", "ended": True}])
        self.answer = lambda **request: next(texts) if request["do"] == "read" else {"dispatched": True, "already": [0]}
        steps = [{"do": "read"}, {"do": "click", "name": "Save"}, {"do": "read", "text": "Total", "css": "tr", "nth": 2}, {"do": "expect", "text": "Total"}]
        result = self.run_steps(*steps)
        self.assertEqual(result["read"], [{"step": 1, "text": "3 orders"}, {"step": 3, "text": "Total 100", "next": 4000}])
        self.assertEqual([(one["do"], one.get("text"), one.get("css"), one.get("nth")) for one in self.sent],
                         [("read", None, None, None), ("click", None, None, None), ("read", "Total", "tr", 2), ("expect", "Total", None, None)])
        self.assertEqual(result["messages"], ["Saved"])
        self.assertIn('Step 4: "Total" was already shown before step 2', result["notes"][0])
        self.assertEqual(self.run_steps({"do": "read"}, {"do": "click", "name": "Save"})["failed"], [{"step": 1, "do": "read", "error": "This tab is not approved."}])

    def test_the_controls_are_listed_without_what_no_step_needs(self):
        rows = [{"kind": "button", "name": "Save", "x": 8, "disabled": True, "focused": False}, {"kind": "checkbox", "name": "Terms", "disabled": False, "focused": True, "checked": False}]
        self.answer = lambda **request: {"dispatched": True} | ({"items": rows, "truncated": "kind" not in request} if request["do"] == "inspect" else {})
        result = self.run_steps({"do": "inspect"}, {"do": "click", "name": "Save"}, {"do": "inspect", "name": "e", "kind": "button"}, {"do": "expect", "text": "Saved"})
        listed = [{"kind": "button", "name": "Save", "disabled": True}, {"kind": "checkbox", "name": "Terms", "focused": True, "checked": False}]
        self.assertEqual(result["controls"], [{"step": 1, "items": listed, "truncated": True}, {"step": 3, "items": listed}])
        self.assertEqual((self.sent[2]["name"], self.sent[2]["kind"], self.sent[1].get("before")), ("e", "button", [{"text": "Saved"}]))

    def test_a_reading_waits_for_a_slow_page_and_a_long_one_fails_alone(self):
        def slow(**request):
            self.now += 9
            return {"dispatched": True, "text": "Report"} if self.now > 20 else {"waiting": "The page is still loading."}
        self.answer = slow
        self.assertEqual(self.run_steps({"do": "read"}, timeout_ms=30000)["read"], [{"step": 1, "text": "Report"}])

        def limited(**request):
            if len(request.get("text", "")) > 9000:
                raise ValueError("Request too large")
            return {"dispatched": True}
        self.answer = limited
        result = self.run_steps({"do": "click", "name": "Save"}, {"do": "read", "text": "x" * 9001})
        self.assertEqual((result["done"], result["failed"][0]["error"]), (1, "Request too large. Nothing was sent."))

    def test_a_step_that_reports_a_problem_never_counts_as_done(self):
        self.answer = lambda **request: {"dispatched": True, "error": "The field lost focus while typing."} if request["do"] == "type" else {"dispatched": True}
        result = self.run_steps({"do": "type", "name": "Amount", "value": "10000"}, {"do": "press", "key": "Enter"})
        self.assertEqual((result["ok"], result["done"], len(self.sent)), (False, 0, 1))
        self.assertEqual(result["failed"][0]["error"], "The field lost focus while typing.")

    def test_a_value_that_the_page_changed_is_mentioned(self):
        self.answer = lambda **request: {"dispatched": True} | ({"differs": True} if request.get("value") == "a" else {})
        result = self.run_steps({"do": "fill", "name": "Phone", "value": "1"}, {"do": "fill", "name": "Phone", "value": "a"})
        self.assertEqual((result["ok"], len(result["notes"])), (True, 1))
        self.assertIn("Step 2: the page changed the value", result["notes"][0])

    def test_scrolling_that_moved_nothing_is_mentioned(self):
        self.answer = lambda **request: {"dispatched": True, "scrolled": {300: 120, 400: 0}.get(request.get("delta"))}
        result = self.run_steps({"do": "scroll", "delta": 300}, {"do": "scroll", "delta": 400}, {"do": "scroll", "name": "Footer"})
        self.assertEqual(result["notes"], ["Step 2: nothing scrolled. This may be the end."])

    def test_a_page_that_is_held_still_or_takes_the_wheel_is_not_at_its_end(self):
        self.answer = lambda **request: {"dispatched": True} | ({"scrolled": 0, "locked": True} if request.get("delta") == 300 else {})
        result = self.run_steps({"do": "scroll", "delta": 300}, {"do": "scroll", "delta": 400})
        self.assertEqual(result["notes"], ["Step 1: nothing scrolled. An open window may hold the page still. Close it first."])

    def test_every_request_of_a_run_carries_its_name(self):
        for _ in range(2):
            self.run_steps({"do": "click", "name": "A"}, {"do": "read"}, {"do": "wait", "ms": 1}, {"do": "expect", "text": "B"})
        names = [one["run"] for one in self.sent + self.ended]
        self.assertEqual([names.count(name) for name in dict.fromkeys(names)], [5, 5])

    def test_every_later_request_says_when_the_run_began_by_the_clock_of_the_extension(self):
        """So a page can tell whether it came during the run."""
        self.answer = lambda **request: {"dispatched": True, "began": request.get("began", 1700 + len(self.sent))}
        self.run_steps({"do": "click", "name": "A"}, {"do": "wait", "ms": 1500}, {"do": "read"})
        self.assertEqual([one.get("began") for one in [*self.sent, *self.ended]], [None, 1701, 1701, 1701])

    def test_a_pause_goes_on_looking_until_the_page_is_there(self):
        """Many pages say what became of an action right after they have loaded, and only for a moment."""
        def slow(**request):
            self.now += request["timeout"] / 1000 if self.now < 12 else 0.1
            return {"waiting": "The page is still loading."} if self.now < 12 else {"dispatched": True}
        self.answer = slow
        self.assertTrue(self.run_steps({"do": "wait", "ms": 20000})["ok"])
        self.assertEqual([one["timeout"] for one in self.sent], [5000, 5000, 5000])
        self.assertEqual(round(self.now), 20)

    def test_every_request_after_the_first_says_that_the_run_goes_on(self):
        self.run_steps({"do": "click", "name": "A"}, {"do": "wait", "ms": 1}, {"do": "click", "name": "B"})
        self.assertEqual([one.get("going") for one in [*self.sent, *self.ended]], [None, True, True, True])
        self.sent.clear()
        busy = iter([{"error": "Browser busy. No action was sent."}])
        self.answer = lambda **request: next(busy, {"error": "Nothing matches."})
        self.run_steps(*[{"do": "click", "name": "A"}] * 2, keep_going=True)
        self.assertEqual([one.get("going") for one in self.sent], [None, None, True])

    def test_a_run_whose_tab_is_taken_ends_even_when_failures_are_tolerated(self):
        # Otherwise the rest of an order could go out without what comes first.
        busy = iter([{"error": "Tab busy. No action was sent. Inspect again when idle."}])
        self.answer = lambda **request: next(busy, {"dispatched": True})
        result = self.run_steps({"do": "fill", "name": "Customer", "value": "Lee"}, {"do": "click", "name": "Send order"}, keep_going=True)
        self.assertEqual((len(self.sent), len(result["failed"]), result["done"]), (1, 1, 0))
        self.assertEqual([one.get("going") for one in self.ended], [None])

    def test_a_dialog_that_opens_between_two_presses_ends_the_run_for_the_user(self):
        self.answer = lambda **request: {"waiting": "A dialog is probably open.", "asks": True} if len(self.sent) > 1 else {"dispatched": True}
        result = self.run_steps({"do": "click", "name": "More", "repeat": 3}, {"do": "read"}, dialogs="ask", keep_going=True)
        self.assertEqual(result["failed"], [{"step": 1, "do": "click", "error": "A dialog is probably open. The step ran 1 times."}])
        self.assertNotIn("read", [one["do"] for one in self.sent])

    def test_words_of_the_page_do_not_pass_for_a_busy_browser(self):
        self.answer = lambda **request: {"error": '2 matches. Set nth or kind: 1 button "Browser busy", 2 button "Tab busy"'}
        self.run_steps(*[{"do": "click", "text": "busy"}] * 2, keep_going=True)
        self.assertEqual([one.get("going") for one in self.sent], [None, True])

    def test_a_run_that_the_user_stopped_lets_go_of_the_page(self):
        replies = iter([{"error": "Tab busy. No action was sent."}, {"dispatched": True}])
        self.answer = lambda **request: next(replies) if request.get("do") == "finish" else {"waiting": "Nothing matches."}

        async def request(*args, **params):
            await asyncio.sleep(0)
            return await self.request(*args, **params)

        async def stopped():
            going = asyncio.create_task(run.run_steps(7, [Step(do="expect", text="Saved")], timeout_ms=60000))
            while len(self.sent) < 3:
                await asyncio.sleep(0)
            going.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await going
            for _ in range(20):
                await asyncio.sleep(0)

        with patch.object(run, "request_async", request):
            asyncio.run(stopped())
        self.assertEqual([(one["do"], one["run"], one["dialogs"]) for one in self.ended], [("finish", self.sent[0]["run"], "dismiss")] * 2)

    def test_new_tabs_opened_by_a_step_are_reported(self):
        child = {"tab": 8, "approved": False}
        self.answer = lambda **request: {"dispatched": True, "opened": [child]} if request["do"] == "click" else {"dispatched": True}
        result = self.run_steps({"do": "click", "name": "Open"}, {"do": "expect", "text": "Done"})
        self.assertEqual(result["opened"], [child])
        self.assertIn("once the user clicks the JUNS Browser icon", result["notes"][-1])
        # A slow page gets its approval only after the step that opened it has reported it.
        self.answer = lambda **request: {"dispatched": True, "opened": [child | {"approved": request["do"] == "finish"}]}
        settled = self.run_steps({"do": "click", "name": "New window"})
        self.assertEqual((settled["opened"], "notes" in settled), ([child | {"approved": True}], False))
        self.answer = lambda **request: {"dispatched": True}
        self.assertNotIn("opened", self.run_steps({"do": "expect", "text": "Done"}))

    def test_a_step_goes_on_until_a_text_shows(self):
        def feed(**request):
            shown = sum(one["do"] == "scroll" for one in self.sent) >= 3
            return {"dispatched": True, "scrolled": 400} if request["do"] != "expect" or shown else {"waiting": "not shown"}
        self.answer = feed
        result = self.run_steps({"do": "scroll", "css": "#list", "delta": 400, "until": "Order 63"}, {"do": "expect", "text": "Order 63"})
        self.assertEqual((result["ok"], result["repeated"]), (True, [{"step": 1, "times": 3}]))
        sent = [one for one in self.sent if one["do"] == "scroll"]
        # Whether the text of a later check was there before counts only before the first time.
        self.assertEqual([("before" in one, "until" in one, one["css"]) for one in sent], [(True, False, "#list"), (False, False, "#list"), (False, False, "#list")])

    def test_a_text_that_never_shows_fails_and_says_how_far_it_got(self):
        self.answer = lambda **request: {"waiting": "not shown"} if request["do"] == "expect" else {"dispatched": True, "scrolled": 400}
        result = self.run_steps({"do": "scroll", "delta": 400, "until": "End", "repeat": 4})
        self.assertEqual(result["failed"], [{"step": 1, "do": "scroll", "error": '"End" did not show. The step ran 4 times.'}])
        self.assertEqual(sum(one["do"] == "scroll" for one in self.sent), 4)

    def test_a_list_that_loads_more_gets_its_time_before_it_counts_as_the_end(self):
        moves = iter([400, 0, 0, 400, *[0] * 99])
        self.answer = lambda **request: {"dispatched": True, "scrolled": next(moves)}
        result = self.run_steps({"do": "scroll", "delta": 400, "repeat": 50}, timeout_ms=3000)
        self.assertEqual((result["ok"], result["repeated"]), (True, [{"step": 1, "times": 2, "ended": "Nothing scrolls any more."}]))
        self.assertGreaterEqual(self.now, 3)
        self.answer = lambda **request: {"waiting": "not shown"} if request["do"] == "expect" else {"dispatched": True, "scrolled": 0}
        self.assertEqual(self.run_steps({"do": "scroll", "delta": 400, "until": "End"}, timeout_ms=1000)["failed"][0]["error"], '"End" did not show. The step ran 0 times. Nothing scrolls any more.')

    def test_a_button_is_pressed_again_as_long_as_it_is_there(self):
        def more(**request):
            pressed = sum(one["do"] == "click" and "again" not in one for one in self.sent)
            if request["do"] == "expect" or (request["do"] == "click" and pressed > 3):
                self.now += request["timeout"] / 1000
                return {"waiting": "not shown"} if request["do"] == "expect" else {"waiting": 'Nothing matches "More".', "absent": True}
            return {"dispatched": True}
        self.answer = more
        result = self.run_steps({"do": "click", "name": "More", "within": "Reviews", "repeat": 20}, {"do": "read"}, timeout_ms=1000)
        self.assertEqual((result["ok"], result["repeated"]), (True, [{"step": 1, "times": 3, "ended": 'Nothing matches "More".'}]))
        self.sent.clear()
        failed = self.run_steps({"do": "click", "name": "More", "until": "Review 99"}, timeout_ms=1000)["failed"]
        self.assertEqual(failed[0]["error"], '"Review 99" did not show. The step ran 3 times. Nothing matches "More".')

    def test_a_button_that_something_gets_in_the_way_of_is_no_end_of_a_list(self):
        def covered(**request):
            pressed = sum(one["do"] == "click" for one in self.sent)
            self.now += request["timeout"] / 1000 if pressed > 2 else 0
            return {"waiting": 'button "Add" is covered by dialog "Notice".'} if pressed > 2 else {"dispatched": True}
        self.answer = covered
        result = self.run_steps({"do": "click", "name": "Add", "repeat": 5}, timeout_ms=1000)
        self.assertEqual(result["failed"], [{"step": 1, "do": "click", "error": 'button "Add" is covered by dialog "Notice". The step ran 2 times.'}])

    def test_a_repetition_that_ran_out_still_gives_the_tab_back(self):
        self.answer = lambda **request: {"waiting": 'Nothing matches "More".', "absent": True} if len(self.sent) > 1 else {"dispatched": True}
        self.assertTrue(self.run_steps({"do": "click", "name": "More", "repeat": 3}, timeout_ms=0)["ok"])
        self.assertEqual(len(self.ended), 1)

    def page_that_answers_late(self, delay, wanted):
        """Shows what a press brings only after this many seconds."""
        self.pressed = []

        def page(**request):
            if request["do"] in ("click", "press"):
                self.pressed.append(self.now)
            if request["do"] != "expect":
                return {"dispatched": True}
            comes = self.pressed[wanted - 1] + delay if len(self.pressed) >= wanted else 1e9
            end = self.now + request["timeout"] / 1000
            self.now = max(self.now, min(end, comes))
            return {"dispatched": True} if comes <= end else {"waiting": "not shown"}
        return page

    def test_what_a_press_brings_gets_a_moment_before_the_next_one(self):
        """Otherwise one press on Load more becomes six."""
        for step in ({"do": "click", "name": "Load more"}, {"do": "press", "key": "Enter"}):
            for wanted in (1, 3):
                self.answer = self.page_that_answers_late(0.9, wanted)
                result = self.run_steps(step | {"until": "Row 1"})
                self.assertEqual((result["ok"], result["repeated"], len(self.pressed)), (True, [{"step": 1, "times": wanted}], wanted))

    def test_the_last_press_gets_all_of_the_time(self):
        self.answer = self.page_that_answers_late(8, 2)
        self.assertEqual(self.run_steps({"do": "click", "name": "Next", "repeat": 2, "until": "Page 3"}, timeout_ms=9000)["repeated"], [{"step": 1, "times": 2}])
        self.answer = self.page_that_answers_late(8, 2)
        self.assertEqual(self.run_steps({"do": "click", "name": "Next", "repeat": 2, "until": "Page 3"})["failed"][0]["error"], '"Page 3" did not show. The step ran 2 times.')

    def test_nothing_is_pressed_once_the_text_is_there(self):
        """It may come while the step waits for its control or for the delay of the user."""
        def page(**request):
            if request["do"] == "expect":
                self.now += request["timeout"] / 1000
                return {"waiting": "not shown"}
            return {"met": True} if sum(one["do"] == "click" for one in self.sent) == 3 else {"dispatched": True, "opened": []}
        self.answer = page
        result = self.run_steps({"do": "click", "name": "Next", "until": "Page 3"}, {"do": "scroll", "delta": 9, "repeat": 1})
        self.assertEqual((result["ok"], result["repeated"][0]), (True, {"step": 1, "times": 2}))
        self.assertEqual([one.get("unless") for one in self.sent if one["do"] != "expect"], ["Page 3"] * 3 + [None])

    def test_a_repeated_step_carries_all_that_the_run_was_told_about_dialogs(self):
        self.answer = lambda **request: {"waiting": "not shown"} if request["do"] == "expect" else {"dispatched": True}
        self.run_steps({"do": "click", "name": "Add", "repeat": 3, "until": "Three"}, dialogs="accept", prompt_text="Milk", watch_errors=True)
        self.assertEqual({(one["dialogs"], one["prompt"], one["errors"]) for one in self.sent}, {("accept", "Milk", True)})

    def test_whatever_stops_a_step_stops_its_repetition(self):
        for reply in ({"error": "JUNS Browser paused.", "ended": True}, {"dispatched": True, "left": "The page moved."}):
            self.sent.clear()
            self.answer = lambda **request: reply if request["do"] == "press" else {"waiting": "not shown"}
            result = self.run_steps({"do": "press", "key": "PageDown", "until": "End"}, {"do": "read"})
            self.assertEqual((result["ok"], sum(one["do"] == "press" for one in self.sent), "repeated" in result), (False, 1, False))

    def test_a_tab_that_somebody_else_may_have_opened_is_mentioned_but_not_claimed(self):
        self.answer = lambda **request: {"dispatched": True} | ({"unsure": [9]} if request["do"] == "click" else {})
        result = self.run_steps({"do": "click", "name": "Export"}, {"do": "read"})
        self.assertEqual((result["ok"], result["notes"], result.keys() & {"opened", "unsure"}),
                         (True, ["Tab 9 came up around a step. Chrome does not tell whether this page, another tab in use or the user opened it."], set()))

    def test_steps_after_a_new_tab_opened_say_where_they_ran(self):
        """Otherwise what they read or miss passes for the new page."""
        self.answer = lambda **request: {"dispatched": True} | ({"opened": [{"tab": 9, "approved": request["do"] != "click"}]} if request["do"] != "fill" else {})
        steps = [{"do": "fill", "name": "Count", "value": "2"}, {"do": "click", "name": "Receipt"}, {"do": "read"}]
        self.assertEqual(self.run_steps(*steps)["notes"], ["Step 2: a new tab opened. The steps after it stayed in this tab."])
        self.assertNotIn("notes", self.run_steps(steps[1]))

    def test_nothing_that_happened_during_a_wait_is_lost(self):
        def slow(**request):
            if request["do"] == "finish":
                return {}
            self.now += 10
            number = str(len(self.sent))
            return {"waiting": "Nothing matches.", "opened": [{"tab": number}], "messages": ["m" + number], "dialogs": ["alert: a"], "errors": ["e" + number]}
        self.answer = slow
        result = self.run_steps({"do": "expect", "text": "Saved"}, timeout_ms=15000)
        self.assertEqual([result[name] for name in ("opened", "messages", "dialogs", "errors")], [[{"tab": "1"}, {"tab": "2"}], ["m1", "m2"], ["alert: a"] * 2, ["e1", "e2"]])

    def test_a_noisy_page_does_not_flood_the_result(self):
        self.answer = lambda **request: {"dispatched": True, "errors": ["Same warning", f"Error {len(self.sent)}"], "messages": ["Tick"]}
        result = self.run_steps(*[{"do": "click", "name": "X"}] * 40, watch_errors=True)
        self.assertEqual(result["errors"][:2] + result["errors"][-1:], ["Same warning", "Error 1", "Error 40"])
        self.assertEqual((len(result["errors"]), result["errors"][10]), (21, "21 more"))
        self.assertEqual(result["messages"], ["Tick"])

    def test_the_page_is_looked_after_from_the_start_of_a_pause(self):
        self.answer = lambda **request: {"dispatched": True, "dialogs": ["alert: a"]} if request["do"] == "expect" else {}
        for ms, looks in ((25000, 3), (200, 1), (0, 0)):
            self.sent.clear()
            before, result = self.now, self.run_steps({"do": "wait", "ms": ms})
            self.assertEqual([(one["do"], one["dialogs"]) for one in self.sent], [("expect", "dismiss")] * looks)
            self.assertEqual((round(self.now - before, 3), result["ok"], result.get("dialogs", [])), (ms / 1000, True, ["alert: a"] * looks))
        self.sent.clear()
        self.run_steps({"do": "wait", "ms": 25000}, dialogs="ask")
        self.assertEqual([(one["do"], one["url"], {"css", "dialogs"} & one.keys()) for one in self.sent], [("expect", "/", set())] * 3)

    def test_a_pause_by_the_user_ends_a_wait_in_which_the_user_answers_the_dialogs(self):
        self.answer = lambda **request: {"error": "JUNS Browser paused.", "ended": True} if self.now >= 10 else {"dispatched": True}
        result = self.run_steps({"do": "click", "name": "Open"}, {"do": "wait", "ms": 40000}, {"do": "click", "name": "Save"}, dialogs="ask")
        self.assertEqual((self.now, result["done"], result["failed"][0]["error"]), (10, 1, "JUNS Browser paused."))

    def test_a_pause_takes_as_long_as_asked_however_slow_the_page_is(self):
        def slow(**request):
            self.now += min(4, request["timeout"] / 1000)
            return {"waiting": "The page is still loading."}
        self.answer = slow
        result = self.run_steps({"do": "wait", "ms": 25000})
        self.assertEqual((result["ok"], round(self.now, 3), len(self.sent)), (True, 25, 7))

    def test_a_pause_by_the_user_ends_a_wait_at_once(self):
        self.answer = lambda **request: {"error": "JUNS Browser paused.", "ended": True}
        result = self.run_steps({"do": "wait", "ms": 25000}, {"do": "click", "name": "Pay"})
        self.assertEqual((self.now, result["failed"]), (0, [{"step": 1, "do": "wait", "error": "JUNS Browser paused."}]))

    def test_a_long_wait_is_several_short_requests_that_end_on_time(self):
        def slow(**request):
            self.now += request.get("timeout", 0) / 1000 or .1
            return {"waiting": "Nothing matches."}
        self.answer = slow
        result = self.run_steps({"do": "expect", "text": "Saved"}, timeout_ms=13000)
        self.assertEqual([one["timeout"] for one in self.sent], [5000, 5000, 2700])
        self.assertEqual([one.get("again", False) for one in self.sent], [False, True, True])
        self.assertEqual(result["failed"][0]["error"], "Nothing matches.")
        self.assertLess(self.now, 14)

    def test_twelve_tabs_that_wait_share_the_eight_places(self):
        """Whoever is turned away asks again after a tenth of a second."""
        taken = 0

        def time():
            return asyncio.get_running_loop().time()

        async def request(scope, op, **params):
            nonlocal taken
            if params["do"] == "finish":
                return {"dispatched": True}
            if taken == 8:
                return {"error": "Browser busy. No action was sent."}
            taken += 1
            await asyncio.sleep(params["timeout"] / 1000 if params["do"] == "expect" else 0.2)
            taken -= 1
            return {"dispatched": True} if params["do"] == "click" or time() > 14 else {"waiting": "not shown"}

        async def twelve():
            steps = [Step(do="click", name="Make the report"), Step(do="expect", text="Ready", timeout_ms=30000)]
            return await asyncio.gather(*(run.run_steps(tab, steps) for tab in range(12)))

        with patch.object(run, "request_async", request), patch.object(run, "sleep", asyncio.sleep), patch.object(run, "monotonic", time):
            self.assertEqual([one["ok"] for one in asyncio.run(twelve(), loop_factory=InNoTime)], [True] * 12)

    def test_slow_typing_continues_where_it_stopped_and_outlives_the_timeout(self):
        def typing(**request):
            self.now += 9
            typed = request.get("typed", 0) + 30
            return {"dispatched": True} if typed >= 80 else {"typed": typed}
        self.answer = typing
        self.assertTrue(self.run_steps({"do": "type", "name": "Search", "value": "x" * 80}, timeout_ms=5000)["ok"])
        self.assertEqual([one.get("typed", 0) for one in self.sent], [0, 30, 60])

    def test_what_typing_itself_brought_up_is_not_held_against_it(self):
        def typing(**request):
            self.now += 9
            shown = {"already": request["before"]} if "typed" in request and "before" in request else {}
            return {"dispatched": True} | shown | ({"typed": 1} if request["do"] == "type" and "typed" not in request else {})
        self.answer = typing
        result = self.run_steps({"do": "type", "name": "Search", "value": "ab"}, {"do": "expect", "text": "abacus"})
        self.assertEqual((self.sent[0]["before"], result.get("notes")), ([{"text": "abacus"}], None))

    def test_typing_that_gets_nowhere_ends(self):
        def stuck(**request):
            self.now += 9
            self.assertLess(len(self.sent), 9, "never ends")
            return {"dispatched": True, "typed": 3}
        self.answer = stuck
        result = self.run_steps({"do": "type", "name": "Search", "value": "shoes"})
        self.assertEqual(result["failed"], [{"step": 1, "do": "type", "error": "Only 3 characters were typed. The page did not take more."}])

    def test_a_move_is_sent_once_and_waited_for_as_long_as_asked(self):
        def slow(**request):
            self.now += request["timeout"] / 1000
            return {"dispatched": True} if self.now >= 12 else {"waiting": "The page is still loading."} | ({} if "sent" in request else {"sent": True})
        self.answer = slow
        self.assertTrue(self.run_steps({"do": "goto", "url": "http://localhost/report"}, timeout_ms=60000)["ok"])
        self.assertEqual([one.get("sent") for one in self.sent], [None, True, True])

    def test_the_delay_before_a_move_leaves_the_page_all_of_its_time(self):
        def delayed(**request):
            self.now += request["timeout"] / 1000 if "sent" in request else 6
            return {"dispatched": True} if self.now >= 10 else {"waiting": "The page is still loading."} | ({} if "sent" in request else {"sent": True})
        self.answer = delayed
        self.assertTrue(self.run_steps({"do": "goto", "url": "http://localhost/report"}, delay_ms=5000)["ok"])

    def test_a_page_that_never_comes_ends_the_wait(self):
        def lost(**request):
            self.now += request["timeout"] / 1000 or .1
            self.assertLess(len(self.sent), 9, "never ends")
            return {"waiting": "The page is still loading.", "sent": True}
        self.answer = lost
        self.assertEqual(self.run_steps({"do": "goto", "url": "http://localhost/report"})["failed"][0]["error"], "The page is still loading.")
        self.assertLess(self.now, 11)

    def test_a_box_that_answers_late_is_waited_for_and_a_dead_one_no_longer_than_asked(self):
        def slow(**request):
            self.now += request["timeout"] / 1000 or .1
            self.assertLess(len(self.sent), 9, "never ends")
            return {"dispatched": True} if self.now >= 12 else {"waiting": "The box was pressed once, but it did not change.", "sent": True}
        self.answer = slow
        self.assertTrue(self.run_steps({"do": "check", "name": "Mail"}, timeout_ms=30000)["ok"])
        self.assertEqual([one.get("sent") for one in self.sent], [None, True, True])
        self.now, self.sent = 0, []
        self.assertIn("pressed once", self.run_steps({"do": "check", "name": "Mail"})["failed"][0]["error"])
        self.assertLess(self.now, 6)

    def test_a_control_that_went_away_during_the_press_is_mentioned(self):
        self.answer = lambda **request: {"dispatched": True, "gone": True}
        result = self.run_steps({"do": "click", "name": "Busan"})
        self.assertTrue(result["ok"])
        self.assertIn("Step 1: the control went away", result["notes"][0])

    def test_a_press_that_sent_or_clicked_nothing_is_mentioned(self):
        refused = 'Chrome did not send the form. "Amount": Please fill out this field.'
        self.answer = lambda **request: {"dispatched": True} | {"Order": {"unsent": refused}, "Save": {"off": True}}.get(request.get("name"), {})
        result = self.run_steps({"do": "click", "name": "Order"}, {"do": "press", "name": "Save", "key": "Enter"}, {"do": "click", "name": "Next"})
        self.assertTrue(result["ok"])
        self.assertEqual(result["notes"], ["Step 1: " + refused, "Step 2: the control was switched off while it was pressed, so it was not clicked. Check with expect what came of it."])

    def test_a_busy_local_program_is_asked_again(self):
        busy = {"error": "Browser busy. No action was sent."}
        replies = iter([busy, busy])
        self.answer = lambda **request: next(replies, {"dispatched": True})
        self.assertTrue(self.run_steps({"do": "click", "name": "A"})["ok"])
        self.assertLess(self.now, 1)
        self.answer = lambda **request: busy
        self.assertEqual(self.run_steps({"do": "click", "name": "A"})["failed"][0]["error"], busy["error"])
        self.assertLess(self.now, 30)

    def test_the_end_of_a_run_is_repeated_until_the_browser_has_heard_of_it(self):
        """Otherwise the page goes on answering its dialogs while a person works there."""
        lost, busy = {"error": "Outcome unknown. Inspect before any further action."}, {"error": "Browser busy. No action was sent."}
        replies = iter([lost, busy, lost, {"dispatched": True, "messages": ["Saved"]}])
        self.answer = lambda **request: next(replies) if request["do"] == "finish" else {"dispatched": True}
        result = self.run_steps({"do": "click", "name": "Share"})
        self.assertEqual((len(self.ended), result["messages"], "notes" in result), (4, ["Saved"], False))
        self.assertLess(self.now, 1)
        self.answer = lambda **request: lost if request["do"] == "finish" else {"dispatched": True}
        result = self.run_steps({"do": "click", "name": "Share"})
        self.assertEqual((result["ok"], result["notes"]), (True, ["The browser did not confirm the end of the run. The page may go on answering its dialogs for up to 15 seconds."]))
        self.assertLess(self.now, 30)

    def test_a_run_whose_tabs_are_all_gone_says_so_once(self):
        self.answer = lambda **request: {"dispatched": True} if request["do"] == "click" else {"error": HELP}
        result = self.run_steps({"do": "click", "name": "Next"}, {"do": "read"}, {"do": "read"}, keep_going=True)
        self.assertEqual([(one["step"], one["error"]) for one in result["failed"]], [(2, "No tab is approved, or Chrome is not running. The user has to click the JUNS Browser icon in the tab to work on.")])
        self.assertEqual((self.ended, "notes" in result), ([], False))

    def test_letting_go_never_waits_for_the_page(self):
        self.run_steps({"do": "click", "name": "A"})
        self.assertEqual([one["timeout"] for one in self.ended], [0])

    def test_an_answer_without_a_result_is_a_failure(self):
        self.answer = lambda **request: {}
        self.assertIn("Outcome unknown", self.run_steps({"do": "click", "name": "Send"})["failed"][0]["error"])

    def test_dialogs_and_errors_are_collected_and_the_page_is_released(self):
        def noisy(**request):
            if request["do"] == "finish":
                return {"dispatched": True, "dialogs": [], "errors": ["late"]}
            return {"dispatched": True, "dialogs": ["confirm: Delete it?"], "errors": []}
        self.answer = noisy
        result = self.run_steps({"do": "click", "name": "X"}, dialogs="accept", watch_errors=True)
        self.assertEqual((result["dialogs"], result["errors"]), (["confirm: Delete it?"], ["late"]))
        self.assertNotIn("notes", result)
        self.assertEqual([(one["dialogs"], one["errors"]) for one in self.sent + self.ended], [("accept", True)] * 2)

    def test_errors_that_nobody_could_hear_are_mentioned_once(self):
        for reply in ({"late": True}, {"earlier": {"late": True}}):
            self.answer = lambda **request: {"dispatched": True} | reply
            self.assertEqual(self.run_steps({"do": "reload"}, {"do": "expect", "text": "Orders"}, watch_errors=True)["notes"],
                             ["A page was loaded during the run, and its first errors may be missing. A reload shows them all on sites that the user always allows."])

    def test_dialogs_are_answered_with_no_unless_someone_decided(self):
        self.answer = lambda **request: {"dispatched": True, "dialogs": [f"{kind}: Delete it?"]} if request["do"] == "click" else {}
        for kind, notes in (("confirm", 1), ("prompt", 1), ("alert", 0)):
            result = self.run_steps({"do": "click", "name": "X"})
            self.assertEqual((self.sent[-1]["dialogs"], len(result.get("notes", []))), ("dismiss", notes))
        self.run_steps({"do": "click", "name": "X"}, dialogs="ask")
        self.assertNotIn("dialogs", self.sent[-1])

    def test_a_person_gets_the_time_of_the_step_to_answer_a_dialog_and_at_least_14_seconds(self):
        def page(**request):
            self.now += request["timeout"] / 1000 + 1
            return {"waiting": "A dialog is probably open.", "asks": True, "sent": True} if self.now < answered else {"dispatched": True}
        self.answer = page
        for answered, timeout, ok in ((13, 5000, True), (50, 60000, True), (99, 5000, False), (99, 60000, False)):
            self.now, self.sent, self.ended = 0, [], []
            result = self.run_steps({"do": "click", "name": "Delete"}, {"do": "wait", "ms": 1}, dialogs="ask", timeout_ms=timeout, keep_going=True)
            self.assertEqual((result["ok"], result["done"]), (ok, 2 if ok else 0), (answered, timeout))
            self.assertLess(self.now, max(timeout / 1000, 14) + 10)
            self.assertEqual((self.sent[0]["asks"], self.sent[1]["sent"], len(self.ended)), (True, True, 1))
        self.assertEqual((result["failed"], "notes" in result), ([{"step": 1, "do": "click", "error": "A dialog is probably open."}], False))
        self.sent.clear()
        self.run_steps({"do": "click", "name": "Delete"})
        self.assertNotIn("asks", self.sent[0])

    def test_what_happened_to_a_prompt_window_is_told(self):
        asks = "The page asked something and the answer was no. If the user agrees to it, repeat that step with dialogs set to accept."
        cases = [("prompt: Name", {}, asks + " A prompt window then gets the text in prompt_text."), ("confirm: Sure?", {}, asks),
                 ("prompt: Name", {"dialogs": "accept"}, "A prompt window got the text that was in it already, which may be none. To type another one, set prompt_text."),
                 ("prompt", {"dialogs": "accept"}, "A prompt window got the text that was in it already, which may be none. To type another one, set prompt_text."),
                 ("prompt: Name", {"dialogs": "accept", "prompt_text": "Invoices"}, None), ("prompt, answered with no because the page had just opened: Name", {"dialogs": "accept"}, None)]
        for said, options, note in cases:
            self.sent.clear()
            self.answer = lambda **request: {"dispatched": True} | ({"dialogs": [said]} if request["do"] == "click" else {})
            self.assertEqual(self.run_steps({"do": "click", "name": "New folder"}, **options).get("notes"), note and [note], (said, options))
            self.assertEqual([one.get("prompt") for one in [*self.sent, *self.ended[-1:]]], [options.get("prompt_text")] * 2)

    def test_a_page_that_stops_answering_after_the_last_step_is_mentioned(self):
        self.answer = lambda **request: {"error": "Only the user can close it.", "ended": True} if request["do"] == "finish" else {"dispatched": True}
        result = self.run_steps({"do": "wait", "ms": 200})
        self.assertEqual((result["ok"], result["notes"]), (True, ["Only the user can close it."]))

    def test_notices_are_collected_even_after_the_last_step(self):
        self.answer = lambda **request: {"dispatched": True, "messages": [request["do"]]}
        self.assertEqual(self.run_steps({"do": "click", "name": "Save"})["messages"], ["click", "finish"])

    def test_confirmation_is_sent_only_for_the_step_that_has_it(self):
        self.run_steps({"do": "click", "name": "Pay", "confirmed": True}, {"do": "click", "name": "Pay"})
        self.assertEqual([one.get("confirmed", False) for one in self.sent], [True, False])

    def test_a_step_that_names_more_than_it_checks_is_refused(self):
        for step, reason in [(dict(do="wait", ms=1, text="Saved"), "does not use text. Use expect"), (dict(do="wait", text="Saved"), "Use expect"),
                             (dict(do="click", name="A", value="b", key="x"), "does not use value, key"), (dict(do="goto", url="https://a.test", text="a"), "does not use text"),
                             (dict(do="read", name="A"), "does not use name"), (dict(do="read", text="A", nth=2), "nth of read needs css"), (dict(do="inspect", nth=2), "nth of inspect needs css"),
                             (dict(do="reload", name="A"), "does not use name"), (dict(do="scroll", within="1013", delta=100), "within needs"), (dict(do="click", within="1013"), "within needs"), (dict(do="read", within="1013"), "does not use within"),
                             (dict(do="fill", name="A", value="b", repeat=2), "does not use repeat"), (dict(do="scroll", css="#a", until="b"), "needs delta"),
                             (dict(do="expect", url="/x", text="a"), "one thing"), (dict(do="expect", gone="a", name="b"), "one thing"), (dict(do="expect", url="/x", gone="a"), "one thing"),
                             (dict(do="expect", name="A", state="checked", value=""), "one thing"), (dict(do="expect", css="tr", count=0, state="enabled"), "one thing")]:
            with self.subTest(step=step), self.assertRaisesRegex(ValidationError, reason):
                Step(**step)
        for step in [dict(do="click", css="button", text="Save", kind="button", nth=2, confirmed=True, timeout_ms=0), dict(do="expect", css="#total", text="10"), dict(do="expect", name="Status", text="Done"),
                     dict(do="expect", css="tr", text="Paid", count=0), dict(do="expect", text="Alerts", state="checked"), dict(do="scroll", css="#list", delta=200),
                     dict(do="click", name="Delete", within="1013"), dict(do="check", kind="checkbox", within="1013"), dict(do="expect", kind="checkbox", within="1013", state="checked"), dict(do="inspect", within="1013")]:
            Step(**step)

    def test_empty_words_count_as_not_given(self):
        step = Step(do="expect", text="Saved", name="", css=" ", kind="", url="", gone="\n", key="", state="", nth=None)
        self.assertEqual(step.model_dump(exclude_none=True, exclude_defaults=True), {"do": "expect", "text": "Saved"})
        Step(do="click", name="Save", value="", ms=0, delta=0)
        for step in (dict(do="expect", text=""), dict(do="expect", url=" "), dict(do="expect", gone=""), dict(do="click", name=""), dict(do="press", key="")):
            with self.subTest(step=step), self.assertRaisesRegex(ValidationError, "is missing|needs"):
                Step(**step)

    def test_incomplete_steps_are_refused_before_anything_runs(self):
        for step in [dict(do="click"), dict(do="fill", name="Email"), dict(do="press"), dict(do="goto"), dict(do="wait"), dict(do="scroll"),
                     dict(do="expect"), dict(do="expect", state="checked"), dict(do="expect", value="a"), dict(do="press", key="Enter+Control"), dict(do="press", key="Nope"),
                     dict(do="click", name="A", nth=0), dict(do="wait", ms=60001), dict(do="eval", value="1"), dict(do="click", name="A", script="1")]:
            with self.subTest(step=step), self.assertRaises(ValidationError):
                Step(**step)
        for step in [dict(do="fill", name="Email", value=""), dict(do="press", key="Control+Shift+k"), dict(do="press", key="+"),
                     dict(do="expect", name="Save", state="disabled"), dict(do="expect", css="tr", count=0), dict(do="expect", name="Email", value=""), dict(do="scroll", delta=-300)]:
            Step(**step)


if __name__ == "__main__":
    unittest.main()
