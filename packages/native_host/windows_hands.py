"""Windows-only Chrome host registration and per-user named pipe."""
import json
import msvcrt
from multiprocessing.connection import Listener
import os
from pathlib import Path
import secrets
import sys
import winreg
from .bridge import serve_clients
from .registration import write_manifest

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
        write_manifest(manifest, spec)
        winreg.SetValueEx(entry, "", 0, winreg.REG_SZ, str(manifest))
    print(manifest)


def serve():
    STATE.mkdir(parents=True, exist_ok=True)
    for stream in (sys.stdin, sys.stdout):
        msvcrt.setmode(stream.fileno(), os.O_BINARY)

    def receive(client):
        if not client.poll(5):
            raise TimeoutError
        return client.recv_bytes(16384)

    with (STATE / "lock").open("a+b") as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        address = PREFIX + secrets.token_hex(16)
        secret = secrets.token_bytes(32)
        with Listener(address, family="AF_PIPE", authkey=secret) as listener:
            tmp = SESSION.with_suffix(".tmp")
            tmp.write_text(json.dumps([address, secret.hex()]), encoding="ascii")
            tmp.replace(SESSION)
            serve_clients(listener.accept, receive, lambda client, data: client.send_bytes(data))
