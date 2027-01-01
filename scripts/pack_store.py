"""Build a Chrome Web Store ZIP without changing the unpacked extension ID."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED

source = Path(__file__).resolve().parents[1] / 'packages/extension'
manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
del manifest['key']
target = Path.cwd() / f"juns-browser-chrome-{manifest['version']}.zip"
files = {'LICENSE', 'manifest.json', 'panel.html', 'panel.css', *(path.relative_to(source).as_posix() for path in (*source.glob('*.js'), *source.glob('page/*.js'))),
         *manifest['icons'].values(), *manifest['action']['default_icon'].values()}
locales = {'_locales/en/messages.json', '_locales/ko/messages.json'}
files.update(locales)
with TemporaryDirectory(dir=target.parent) as work:
    temp = Path(work) / target.name
    with ZipFile(temp, 'w', ZIP_DEFLATED) as archive:
        for name in sorted(files):
            if (name not in locales and name.removeprefix('page/') != Path(name).name) or (source / name).resolve() != source / name:
                raise ValueError(name)
            if name == 'manifest.json':
                archive.writestr(name, json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
            else:
                archive.write(source / name, name)
    with ZipFile(temp) as archive:
        if archive.testzip() or 'key' in json.loads(archive.read('manifest.json')):
            raise ValueError('Invalid store archive')
    temp.replace(target)
print(target)
