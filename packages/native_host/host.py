"""Chrome Native Messaging host and local MCP client. One user-approved browser session."""
import json
import base64
import hashlib
import os
from pathlib import Path
import re
import socket
import struct
import sys
import uuid

from juns_platform import require_platform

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
                allowed_origins=[f"chrome-extension://{extension_id}/"])
    if sys.platform == "win32":
        from . import windows_hands
        return windows_hands.register(HOST, spec)
    root.mkdir(parents=True, exist_ok=True)
    if manifest.exists() and json.loads(manifest.read_text()) != spec:
        raise RuntimeError("Different registration already exists: " + str(manifest))
    if not manifest.exists():
        with manifest.open("x") as out:
            json.dump(spec, out, indent=2)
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
        server.listen(2)
        import select
        while True:
            ready, _, _ = select.select([server, sys.stdin.buffer], [], [])
            if sys.stdin.buffer in ready:
                return
            with server.accept()[0] as client:
                client.settimeout(5)
                try:
                    request = json.loads(client.makefile("rb").readline(16384))
                    key = uuid.uuid4().hex
                    data = json.dumps({**request, "id": key}).encode()
                    sys.stdout.buffer.write(struct.pack("=I", len(data)) + data)
                    sys.stdout.buffer.flush()
                    if not select.select([sys.stdin.buffer], [], [], 15)[0]:
                        return
                    header = sys.stdin.buffer.read(4)
                    if len(header) != 4:
                        return
                    size, = struct.unpack("=I", header)
                    if size > 1024 * 1024:
                        return
                    answer = json.loads(sys.stdin.buffer.read(size))
                    if answer["id"] != key:
                        return
                    client.sendall(json.dumps(answer["reply"]).encode() + b"\n")
                except (ValueError, OSError, KeyError):
                    return
