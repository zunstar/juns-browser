import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]


class StoreTest(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(TemporaryDirectory())
        subprocess.run([sys.executable, ROOT/'scripts/pack_store.py'], cwd=folder, check=True, stdout=subprocess.DEVNULL)
        self.zip = self.enterContext(ZipFile(next(Path(folder).glob('*.zip'))))

    def test_store_package(self):
        z = self.zip
        m = json.loads(z.read('manifest.json'))
        self.assertNotIn('key', m)
        self.assertIn('sidePanel', m['permissions'])
        self.assertEqual(m['side_panel']['default_path'], 'panel.html')
        for name in ('panel.html', 'panel.js', 'panel.css'):
            self.assertEqual(z.read(name), (ROOT/'packages/extension'/name).read_bytes())
        self.assertEqual(m['default_locale'], 'en')
        for lang in ('ko', 'en'):
            data = json.loads(z.read(f'_locales/{lang}/messages.json'))
            for field in (m['description'], m['action']['default_title']):
                self.assertTrue(data[field[6:-2]]['message'])
            self.assertLessEqual(len(data['extensionDescription']['message']),132)

    def test_every_file_the_extension_loads_is_packed(self):
        source = ROOT/'packages/extension'
        loaded = {name for file in [*source.glob('*.js'), *source.glob('*.html')]
                  for name in re.findall(r'''["'](?:\./)?([\w/-]+\.(?:js|css))["']''', file.read_text(encoding='utf-8'))}
        self.assertIn('page/elements.js', loaded)
        self.assertEqual(loaded - set(self.zip.namelist()), set())
