"""Bounded local requests sharing one Chrome native messaging stream."""
import json
from multiprocessing import AuthenticationError
import queue
import struct
import sys
import threading
import uuid

MAX_CLIENTS = 8
BUSY = b'{"error":"Browser busy. No action was sent."}'
UNKNOWN = {"error": "Outcome unknown. Inspect before any further action. Never repeat a submission."}


def serve_clients(accept, receive, send):
    """Read replies on the main thread so Chrome closing stdin stops the host."""
    waiting = {}
    pending_lock = threading.Lock()
    write_lock = threading.Lock()
    slots = threading.BoundedSemaphore(MAX_CLIENTS)
    # Older extensions lack per-tab exclusion. Do not overlap their operations.
    parallel = threading.Event()

    def handle(client):
        try:
            with client:
                request = json.loads(receive(client))
                if not isinstance(request, dict):
                    return
                key = uuid.uuid4().hex
                data = json.dumps({**request, "id": key}, allow_nan=False).encode()
                mailbox = queue.Queue(maxsize=1)
                with pending_lock:
                    busy = bool(waiting) and not parallel.is_set()
                    if not busy:
                        waiting[key] = mailbox
                if busy:
                    send(client, BUSY)
                    return
                try:
                    # Never block delivery of earlier replies while writing a new frame.
                    if not write_lock.acquire(timeout=1):
                        send(client, BUSY)
                        return
                    try:
                        sys.stdout.buffer.write(struct.pack("=I", len(data)) + data)
                        sys.stdout.buffer.flush()
                    finally:
                        write_lock.release()
                    try:
                        reply = mailbox.get(timeout=15)
                    except queue.Empty:
                        reply = UNKNOWN
                finally:
                    with pending_lock:
                        waiting.pop(key, None)
                send(client, json.dumps(reply).encode())
        except (ValueError, OSError, EOFError, RecursionError):
            # One broken caller must not revoke other clients' approved tabs.
            pass
        finally:
            slots.release()

    def listen():
        while True:
            try:
                client = accept()
            except (AuthenticationError, EOFError, ConnectionError):
                continue
            except OSError:
                return
            if not slots.acquire(blocking=False):
                # No delayed execution of a command that the client has abandoned.
                with client:
                    try:
                        send(client, BUSY)
                    except (OSError, EOFError):
                        pass
                continue
            threading.Thread(target=handle, args=(client,), daemon=True).start()

    threading.Thread(target=listen, daemon=True).start()
    source = sys.stdin.buffer
    while True:
        header = source.read(4)
        if len(header) != 4:
            return
        size, = struct.unpack("=I", header)
        if not 0 < size <= 1048576:
            return
        try:
            answer = json.loads(source.read(size))
        except (ValueError, RecursionError):
            return
        if not isinstance(answer, dict) or not isinstance(answer.get("id"), str) or "reply" not in answer:
            return
        with pending_lock:
            mailbox = waiting.pop(answer["id"], None)
            if mailbox is not None and answer.get("parallelTabs") is True:
                parallel.set()
        if mailbox is not None:
            mailbox.put_nowait(answer["reply"])
