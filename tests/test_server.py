"""Tools of the MCP server against a scripted extension."""
import asyncio
import base64
import json
import re
import unittest
from unittest.mock import patch

with patch("juns_platform.require_platform"):
    from packages.mcp import run, server
from packages.mcp.run import Step
from packages.protocol.client import HELP


class Tools(unittest.TestCase):
    def setUp(self):
        self.sent = []
        self.directory = {"tabs": [], "api": 2}
        self.replies = {}
        self.enterContext(patch.object(run, "request_async", self.request))

    async def request(self, scope, op, **params):
        self.sent.append((op, params))
        await asyncio.sleep(0)
        return self.directory if op == "tabs" else self.replies.get(op, {"dispatched": True})

    def call(self, tool, *args, **params):
        return asyncio.run(getattr(server, "browser_" + tool)(*args, **params))

    def test_right_after_the_first_approval_the_connection_gets_a_moment(self):
        waited = []
        async def sleep(seconds):
            waited.append(seconds)
            if len(waited) == 2:
                self.directory = {"tabs": [{"tab": 1}], "api": 2}
        with patch.object(server.asyncio, "sleep", sleep):
            self.directory = self.replies["read"] = {"error": HELP}
            self.assertEqual(self.call("tabs")["tabs"], [{"tab": 1}])
            waited.extend([0] * 9)
            self.directory = {"error": HELP}
            for reply in (self.call("tabs"), self.call("run", [Step(do="reload")], tab=1), self.call("read", 1)):
                self.assertRegex(reply["error"], "^No tab is approved")

    def test_without_an_approved_tab_every_tool_says_what_is_missing(self):
        """The extension and this server are running, so there is nothing to start."""
        async def sleep(seconds):
            pass
        self.directory = dict.fromkeys(("error",), HELP)
        self.replies = dict.fromkeys(("inspect", "read", "capture", "click", "fill", "scroll", "act", "open", "group", "close"), self.directory)
        with patch.object(server.asyncio, "sleep", sleep):
            for tool, *args in (["tabs"], ["inspect", 1], ["read", 1], ["capture", 1], ["click", 1, "s", 0], ["fill", 1, "s", 0, "a"], ["scroll", 1, 100],
                                ["new_tab", "https://a.test", 1], ["group", [1], "Orders"], ["close", [1]]):
                self.assertRegex(self.call(tool, *args)["error"], "^No tab is approved", tool)

    def test_only_what_reads_is_asked_again_while_the_local_program_is_busy(self):
        busy, waited = {"error": "Browser busy. No action was sent."}, []

        async def sleep(seconds):
            waited.append(seconds)
            if len(waited) == 2:
                self.directory, self.replies = {"tabs": [{"tab": 1}], "api": 2}, {}

        def fill():
            waited.clear()
            self.directory, self.replies = busy, dict.fromkeys(("inspect", "read", "capture", "click", "fill"), busy)
        with patch.object(run, "sleep", sleep):
            for tool, *args in (["tabs"], ["inspect", 1], ["read", 1], ["capture", 1]):
                fill()
                self.assertNotIn("error", self.call(tool, *args), tool)
            fill()
            self.assertTrue(self.call("run", [Step(do="reload")], tab=1)["ok"])
            for tool, *args in (["click", 1, "s", 0], ["fill", 1, "s", 0, "a"]):
                fill()
                self.assertEqual((self.call(tool, *args), waited), (busy, []), tool)

    def test_inspection_keeps_what_an_agent_needs(self):
        item = dict(index=3, kind="button", name="Save", x=1, y=2, width=3, height=4, secure=False,
                    disabled=False, focused=False, offscreen=False)
        box = item | dict(kind="input:checkbox", checked=False, disabled=True)
        self.replies["inspect"] = {"snapshot": "s", "truncated": False, "items": [item, box]}
        self.assertEqual(self.call("inspect", 1)["items"], [
            {"index": 3, "kind": "button", "name": "Save"},
            {"index": 3, "kind": "input:checkbox", "name": "Save", "disabled": True, "checked": False}])

    def test_an_older_extension_is_named_as_the_reason(self):
        self.directory = {"tabs": []}
        steps = [Step(do="click", name="Save")]
        for op in ("read", "capture", "close"):
            self.replies[op] = {"error": "Check tab approval"}
        for reply in (self.call("read", 1), self.call("capture", 1), self.call("close", [1]), self.call("run", steps, tab=1)):
            self.assertIn("0.4.0", reply["error"])
        self.directory["api"] = 2
        self.assertEqual(self.call("read", 1)["error"], "Check tab approval")

    def test_a_group_runs_together_and_reports_each_tab(self):
        rows = [dict(tab=tab, group=dict(id=group)) for tab, group in ((1, 5), (2, 5), (3, 6))] + [dict(tab=4)]
        self.directory["tabs"] = rows
        self.replies["act"] = {"dispatched": True}
        result = self.call("run", [Step(do="click", name="Save"), Step(do="reload")], group=5)
        self.assertEqual((result["ok"], list(result["tabs"])), (True, ["1", "2"]))
        order = [params["tab"] for op, params in self.sent if op == "act"]
        self.assertEqual(sorted(order[:2]), [1, 2])
        for group in (7, 8):
            self.directory["tabs"] = [dict(tab=tab, group=dict(id=8)) for tab in range(7)]
            self.assertIn("1 to 6", self.call("run", [Step(do="reload")], group=group)["error"])

    def test_a_run_needs_exactly_one_target(self):
        for target in ({}, {"tab": 1, "group": 2}, {"group": 2, "show": True}):
            with self.assertRaises(ValueError):
                self.call("run", [Step(do="reload")], **target)
        self.assertEqual(self.sent, [])

    def test_a_text_for_prompt_windows_goes_only_with_a_yes(self):
        self.directory["tabs"] = [dict(tab=1)]
        self.call("run", [Step(do="click", name="New folder")], tab=1, dialogs="accept", prompt_text="Invoices")
        self.assertEqual([params.get("prompt") for op, params in self.sent if op == "act"], ["Invoices"] * 2)
        for dialogs in ("dismiss", "ask"):
            with self.assertRaisesRegex(ValueError, "prompt_text needs dialogs"):
                self.call("run", [Step(do="reload")], tab=1, dialogs=dialogs, prompt_text="Invoices")
        # Some clients fill in every parameter.
        given = {"steps": [{"do": "reload"}], "tab": 1, "dialogs": "dismiss", "prompt_text": ""}
        self.assertNotIn("rror", str(asyncio.run(server.app.call_tool("browser_run", given))))

    def test_only_chosen_group_changes_are_sent(self):
        self.call("group", [1, 2], title="Orders")
        self.call("group", [1], group=5, collapsed=False)
        self.call("group", [1], remove=True)
        self.assertEqual([one for one in self.sent if one[0] == "group"], [
            ("group", {"tabs": [1, 2], "title": "Orders"}),
            ("group", {"tabs": [1], "group": 5, "collapsed": False}),
            ("group", {"tabs": [1], "remove": True})])
        for wrong in ({}, {"color": "red"}, {"title": " "}, {"title": "x" * 61}):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                self.call("group", [1], **wrong)

    def test_an_older_extension_never_does_something_else_than_was_asked(self):
        self.directory = {"tabs": []}
        for tool, args, options in [("group", [[1]], {"title": "Orders", "group": 5}), ("group", [[1]], {"title": "Orders", "color": "red"}), ("inspect", [1], {"find": "Save"}),
                                    ("inspect", [1], {"whole_page": True}), ("new_tab", ["https://a.test"], {}), ("new_tab", ["https://a.test", 1], {"group": 5}),
                                    ("new_tab", ["http://localhost:3000", 1], {})]:
            self.assertIn("0.4.0", self.call(tool, *args, **options)["error"])
        self.assertEqual([op for op, _ in self.sent], ["tabs"] * 7)
        self.assertTrue(self.call("new_tab", "https://a.test", 1)["dispatched"])
        self.assertTrue(self.call("group", [1], title="Orders")["dispatched"])

    def test_only_a_control_that_an_older_extension_cannot_press_is_blamed_on_it(self):
        self.directory = {"tabs": []}
        for error, blamed in (("Unsupported control", True), ("Stale snapshot. Inspect again.", False)):
            self.replies["click"] = {"error": error}
            self.assertEqual("0.4.0" in self.call("click", 1, "s", 0)["error"], blamed)

    def test_scrolling_is_the_same_step_as_in_a_run_and_says_how_far_it_went(self):
        self.replies["act"] = {"dispatched": True, "scrolled": 800}
        self.assertEqual(self.call("scroll", 1, 900), {"dispatched": True, "scrolled": 800})
        self.assertEqual(self.sent[-1], ("act", {"tab": 1, "do": "scroll", "delta": 900}))
        self.replies["act"] = {"waiting": "The page is still loading."}
        self.assertEqual(self.call("scroll", 1, 900), {"error": "The page is still loading."})
        # An older extension knows no steps, but it can scroll the page.
        self.directory = {"tabs": []}
        self.assertTrue(self.call("scroll", 1, -900)["dispatched"])
        self.assertEqual(self.sent[-1], ("scroll", {"tab": 1, "delta": -900}))
        with self.assertRaises(ValueError):
            self.call("scroll", 1, 2001)

    def test_a_click_says_whether_the_user_agreed(self):
        self.call("click", 1, "s", 0)
        self.call("click", 1, "s", 0, confirmed=True)
        self.assertEqual([params["confirmed"] for _, params in self.sent], [False, True])

    def test_a_picture_is_returned_as_an_image(self):
        self.replies["capture"] = {"image": base64.b64encode(b"jpeg").decode()}
        self.assertEqual(self.call("capture", 1).data, b"jpeg")

    def test_the_example_in_the_description_works_and_no_failure_reads_like_its_proof(self):
        text = next(tool.description for tool in asyncio.run(server.app.list_tools()) if tool.name == "browser_run")
        steps = [Step(**one) for one in json.loads(re.search(r"Example: (\[.*\])", text)[1])]
        proof = next(step.text for step in steps if step.do == "expect").lower()
        for failure in ("Your changes could not be saved.", "Profile not saved", "Unsaved changes", "The profile could not be saved", "Failed to save the profile"):
            self.assertNotIn(proof, failure.lower())

    def test_every_tool_says_whether_it_changes_the_page(self):
        tools = asyncio.run(server.app.list_tools())
        reading = {tool.name for tool in tools if tool.annotations and tool.annotations.readOnlyHint}
        self.assertEqual(reading, {"browser_tabs", "browser_inspect", "browser_read", "browser_capture"})


if __name__ == "__main__":
    unittest.main()
