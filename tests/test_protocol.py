"""Exercise the Windows client without touching a real profile or pipe."""
import json
from unittest import TestCase
from unittest.mock import patch
from packages.protocol import client


class WindowsReplies(TestCase):
    def setUp(self):
        self.enterContext(patch.dict('os.environ', LOCALAPPDATA='unused'))
        self.enterContext(patch('pathlib.Path.read_text', return_value=json.dumps(
            [r'\\.\pipe\juns-browser-' + 'a'*32, '00'*32])))
        self.connect = self.enterContext(patch('multiprocessing.connection.Client'))

    def test_connection_failure_precedes_dispatch(self):
        self.connect.side_effect = OSError
        self.assertEqual(client._windows(b'{}'), {'error': client.HELP})

    def test_no_retry_after_timeout_or_lost_pipe(self):
        pipe = self.connect.return_value.__enter__.return_value
        for failure in [None, EOFError, OSError]:
            with self.subTest(failure=failure):
                pipe.reset_mock()
                pipe.poll.return_value = False
                pipe.poll.side_effect = failure
                self.assertIn('Outcome unknown', client._windows(b'{}')['error'])
                pipe.send_bytes.assert_called_once_with(b'{}')
