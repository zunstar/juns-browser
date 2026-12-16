from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest
from packages.native_host.registration import STORE_ID, write_manifest

class RegistrationTests(unittest.TestCase):
    def test_upgrade_and_conflict(self):
        with TemporaryDirectory() as folder:
            path = Path(folder)/'host.json'
            old = dict(path='/test/host', allowed_origins=['chrome-extension://gejihbpbjfdmnfidnamkphcmcjebadeh/'])
            new = dict(old, allowed_origins=old['allowed_origins']+[f'chrome-extension://{STORE_ID}/'])
            path.write_text(json.dumps(old))
            write_manifest(path,new)
            write_manifest(path,new)
            self.assertEqual(json.loads(path.read_text()),new)
            self.assertEqual(STORE_ID,'ndbdgfepjnnaklagomokafoedhnpffcj')
            for other in [dict(old,path='/another'),dict(old,allowed_origins=['*'])]:
                path.write_text(json.dumps(other))
                with self.assertRaises(RuntimeError):
                    write_manifest(path,new)
                self.assertEqual(json.loads(path.read_text()),other)
