"""Chrome Native Messaging host and local MCP client. One user-approved browser session."""
import json
import base64
import hashlib
import os
from pathlib import Path
import re
import socket
import sys

from juns_platform import require_platform
from .bridge import serve_clients
from .registration import STORE_ID, write_manifest

require_platform()
HOME = Path.home()
STATE = HOME / ".juns-browser"
SOCKET = str(STATE / "hands.sock")
HOST = "juns.browser.hands"


ROOT = Path(__file__).resolve().parents[2]


def chrome_id():
    manifest = json.loads((ROOT / "packages/extension/manifest.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256(base64.b64decode(manifest["key"], validate=True)).hexdigest()
    return "".join(chr(97 + int(c, 16)) for c in digest[:32])


def register():
    extension_id = chrome_id()
    if not re.fullmatch("[a-p]{32}", extension_id):
        raise ValueError("Copy the 32-letter ID of JUNS Browser from chrome://extensions")
    if sys.platform not in ("darwin", "win32"):
        raise RuntimeError("Host setup currently supports macOS and Windows Chrome")
    root = HOME / "Library/Application Support/Google/Chrome/NativeMessagingHosts"
    manifest = root / (HOST + ".json")
    spec = dict(name=HOST, description="JUNS Browser", type="stdio",
                path=str(Path(__file__).resolve().with_name("hands-host")),
                allowed_origins=[f"chrome-extension://{value}/" for value in (extension_id, STORE_ID)])
    if sys.platform == "win32":
        from . import windows_hands
        return windows_hands.register(HOST, spec)
    root.mkdir(parents=True, exist_ok=True)
    write_manifest(manifest, spec)
    print(manifest)


def serve():
    if sys.platform == "win32":
        from . import windows_hands
        return windows_hands.serve()
    import fcntl
    os.umask(0o077)
    STATE.mkdir(mode=0o700, exist_ok=True)
    if STATE.is_symlink() or STATE.stat().st_uid != os.getuid() or STATE.stat().st_mode & 0o077:
        raise RuntimeError("Expected private ~/.juns-browser directory")
    with (STATE/"lock").open("a") as lock, socket.socket(socket.AF_UNIX) as server:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        Path(SOCKET).unlink(missing_ok=True)
        server.bind(SOCKET)
        # Callers that come together wait here. One that finds no room would hear that Chrome is not running.
        server.listen(128)

        def receive(client):
            client.settimeout(5)
            with client.makefile("rb") as stream:
                line = stream.readline(16384)
            if not line.endswith(b"\n"):
                raise ValueError("Incomplete or oversized request")
            return line

        serve_clients(lambda: server.accept()[0], receive,
                      lambda client, data: client.sendall(data + b"\n"))
