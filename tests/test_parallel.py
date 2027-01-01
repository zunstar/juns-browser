"""Native host with isolated local clients and a simulated Chrome stdio peer."""
from pathlib import Path
import json
import os
import select
import socket
import subprocess
import sys
import tempfile
import time
import unittest


@unittest.skipUnless(sys.platform == 'darwin', 'Unix session on macOS')
class HostSession(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        tmp = tempfile.TemporaryDirectory(dir='/tmp')
        self.addCleanup(tmp.cleanup)
        self.sock = Path(tmp.name)/'.juns-browser/hands.sock'
        self.host = subprocess.Popen([sys.executable, '-c',
            # Platform support is tested separately. Hosted runners vary by OS release.
            'from unittest.mock import patch; '
            'patch("juns_platform.require_platform").start(); '
            'from packages.native_host.host import serve; serve()'], cwd=root,
            env=dict(os.environ, HOME=tmp.name), bufsize=0,
            stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.addCleanup(self.shutdown)
        for _ in range(100):
            if self.sock.is_socket():
                return
            if self.host.poll() is not None:
                break
            time.sleep(.03)
        self.fail('host did not start')

    def shutdown(self):
        self.host.stdin.close()
        try:
            self.host.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.host.kill()
            self.host.wait()
            self.fail('host remained alive after Chrome disconnected')
        finally:
            self.host.stdout.close()

    def connect(self, tab=None, pause=0, **more):
        client = socket.socket(socket.AF_UNIX)
        self.addCleanup(client.close)
        client.settimeout(3)
        client.connect(str(self.sock))
        time.sleep(pause)
        if tab is not None:
            client.sendall(json.dumps(dict(protocol=1, scope='browser', op='inspect', tab=tab) | more).encode()+b'\n')
        return client

    def frame(self):
        self.assertTrue(select.select([self.host.stdout],[],[],2)[0], 'blocked by previous client')
        header = self.host.stdout.read(4)
        self.assertEqual(len(header), 4, 'host disconnected')
        return json.loads(self.host.stdout.read(int.from_bytes(header, sys.byteorder)))

    def reply(self, msg, parallel=False):
        data = json.dumps(dict(id=msg['id'], reply={'tab':msg['tab']}, parallelTabs=parallel)).encode()
        self.host.stdin.write(len(data).to_bytes(4, sys.byteorder)+data)

    def enable_parallel(self):
        first = self.connect(77)
        self.reply(self.frame(), parallel=True)
        self.assertEqual(json.loads(first.recv(4096)), {'tab':77})

    def test_legacy_extension_receives_only_one_action_at_a_time(self):
        first = self.connect(1)
        msg = self.frame()
        second = self.connect(2)
        self.assertIn("busy", json.loads(second.recv(4096))["error"])
        self.reply(msg)
        self.assertEqual(json.loads(first.recv(4096)), {'tab':1})

    def test_two_clients_receive_their_own_replies_in_reverse_order(self):
        self.enable_parallel()
        first = self.connect(1)
        msg = self.frame()
        second = self.connect(2)
        other = self.frame()
        self.reply(other)
        self.assertEqual(json.loads(second.recv(4096)), {'tab':2})
        self.reply(msg)
        self.assertEqual(json.loads(first.recv(4096)), {'tab':1})

    def test_disconnected_or_invalid_local_client_does_not_end_session(self):
        self.connect().close()
        for data in (b'[]\n', b'{invalid}\n', b'{"op":"click"}'):
            bad = self.connect()
            bad.sendall(data)
            bad.close()
        old = self.connect(7)
        msg = self.frame()
        old.close()
        self.reply(msg)
        self.reply(msg)  # stale replies cannot satisfy a new request
        next_client = self.connect(8)
        self.reply(self.frame())
        self.assertEqual(json.loads(next_client.recv(4096)), {'tab':8})

    def take_every_place(self):
        from packages.native_host.bridge import MAX_CLIENTS
        self.enable_parallel()
        return [(self.connect(tab), self.frame()) for tab in range(1, MAX_CLIENTS + 1)]

    def test_capacity_limit_rejects_without_delayed_dispatch(self):
        live = self.take_every_place()
        extra = self.connect(99)
        self.assertIn('busy', json.loads(extra.recv(4096))['error'])
        for client, msg in reversed(live):
            self.reply(msg)
            self.assertEqual(json.loads(client.recv(4096)), {'tab':msg['tab']})
        self.assertFalse(select.select([self.host.stdout], [], [], .1)[0])
        self.assertIsNotNone(self.connect(9) and self.frame(), 'a place was not given back')

    def test_a_client_that_is_turned_away_can_finish_writing_and_hears_why(self):
        self.take_every_place()
        silent = self.connect()
        for pause in (0, .2):
            self.assertIn('busy', json.loads(self.connect(99, pause).recv(4096))['error'])
        silent.close()

    def test_the_end_of_a_run_gets_through_when_every_place_is_taken(self):
        self.take_every_place()
        last = self.connect(3, op='act', do='finish')
        msg = self.frame()
        self.assertEqual((msg['do'], msg['tab']), ('finish', 3))
        self.reply(msg)
        self.assertEqual(json.loads(last.recv(4096)), {'tab':3})
        self.assertIn('busy', json.loads(self.connect(99).recv(4096))['error'], 'it gave back a place that it never had')

    def test_a_crowd_of_silent_clients_is_limited(self):
        from packages.native_host.bridge import MAX_CLIENTS
        self.enable_parallel()
        crowd = [self.connect() for _ in range(5 * MAX_CLIENTS)]
        self.assertIn('busy', json.loads(crowd[-1].recv(4096))['error'])
        for one in crowd:
            one.close()
        time.sleep(.2)
        client = self.connect(7)
        self.reply(self.frame())
        self.assertEqual(json.loads(client.recv(4096)), {'tab':7})
