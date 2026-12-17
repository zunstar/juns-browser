import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile


class StoreTest(unittest.TestCase):
    def test_store_package(self):
        root = Path(__file__).resolve().parents[1]
        with TemporaryDirectory() as folder:
            subprocess.run([sys.executable, root/'scripts/pack_store.py'], cwd=folder, check=True)
            with ZipFile(next(Path(folder).glob('*.zip'))) as z:
                m = json.loads(z.read('manifest.json'))
                self.assertNotIn('key', m)
                self.assertIn('sidePanel', m['permissions'])
                self.assertEqual(m['side_panel']['default_path'], 'panel.html')
                for name in ('panel.html', 'panel.js', 'panel.css'):
                    self.assertEqual(z.read(name), (root/'packages/extension'/name).read_bytes())
                self.assertEqual(m['default_locale'], 'en')
                for lang in ('ko', 'en'):
                    data = json.loads(z.read(f'_locales/{lang}/messages.json'))
                    for field in (m['description'], m['action']['default_title']):
                        self.assertTrue(data[field[6:-2]]['message'])
                    self.assertLessEqual(len(data['extensionDescription']['message']),132)
