"""Only upgrade an exact match for the previous single-origin manifest."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory

STORE_ID = 'ndbdgfepjnnaklagomokafoedhnpffcj'


def write_manifest(path, spec):
    if path.is_symlink():
        raise RuntimeError(f'Unexpected host link: {path}')
    data = json.dumps(spec, indent=2)
    if not path.exists():
        with path.open('x', encoding='utf-8') as file:
            file.write(data)
        return
    current = json.loads(path.read_text(encoding='utf-8'))
    if current == spec:
        return
    if current != dict(spec, allowed_origins=spec['allowed_origins'][:1]):
        raise RuntimeError(f'Different host registration: {path}')
    with TemporaryDirectory(dir=path.parent) as folder:
        replacement = Path(folder) / path.name
        replacement.write_text(data, encoding='utf-8')
        replacement.replace(path)
