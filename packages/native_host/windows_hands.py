"""Windows-only Chrome host registration and per-user named pipe."""
import json
import msvcrt
from multiprocessing.connection import Client, Listener
import os
from pathlib import Path
import queue
import secrets
import sys
import threading
import winreg

STATE = Path(os.environ["LOCALAPPDATA"]) / "JUNSBrowser"
SESSION = STATE / "session.json"
PREFIX = r"\\.\pipe\juns-browser-"


def register(host, spec):
    STATE.mkdir(parents=True, exist_ok=True)
    manifest = STATE / (host + ".json")
    exe = Path(sys.executable).with_name("juns-browser-hands.exe")
    if not exe.is_file():
        raise RuntimeError("Run juns-browser doctor first")
    spec["path"] = str(exe)
    key = "Software\\Google\\Chrome\\NativeMessagingHosts\\" + host
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as entry:
        try:
            old = winreg.QueryValueEx(entry, "")[0]
        except FileNotFoundError:
            old = None
        if old and old != str(manifest):
            raise RuntimeError("Different Chrome host already registered")
        if manifest.exists() and json.loads(manifest.read_text(encoding="utf-8")) != spec:
            raise RuntimeError("Different registration: " + str(manifest))
        manifest.write_text(json.dumps(spec), encoding="utf-8")
        winreg.SetValueEx(entry, "", 0, winreg.REG_SZ, str(manifest))
    print(manifest)


def serve():
    STATE.mkdir(parents=True, exist_ok=True)
    for stream in (sys.stdin, sys.stdout):
        msvcrt.setmode(stream.fileno(), os.O_BINARY)
    # A blocking pipe accept must not keep the host alive after Chrome exits.
    replies = queue.Queue(maxsize=1)

    def reader():
        import struct
        try:
            while True:
                size, = struct.unpack("<I", sys.stdin.buffer.read(4))
                if size > 1048576:
                    return
                replies.put(json.loads(sys.stdin.buffer.read(size)), timeout=1)
        finally:
            os._exit(0)

    with (STATE / "lock").open("a+b") as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        address = PREFIX + secrets.token_hex(16)
        secret = secrets.token_bytes(32)
        with Listener(address, family="AF_PIPE", authkey=secret) as listener:
            tmp = SESSION.with_suffix(".tmp")
            tmp.write_text(json.dumps([address, secret.hex()]), encoding="ascii")
            tmp.replace(SESSION)
            threading.Thread(target=reader, daemon=True).start()
            while True:
                with listener.accept() as client:
                    if not client.poll(5):
                        continue
                    request = json.loads(client.recv_bytes(16384))
                    key = secrets.token_hex(16)
                    data = json.dumps({**request, "id": key}).encode()
                    sys.stdout.buffer.write(len(data).to_bytes(4, "little") + data)
                    sys.stdout.buffer.flush()
                    answer = replies.get(timeout=15)
                    if answer["id"] != key:
                        return
                    client.send_bytes(json.dumps(answer["reply"]).encode())
