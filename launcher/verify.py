"""Test the separately compiled launcher against an isolated console and a conflicting port."""

import os
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

root = Path(__file__).resolve().parents[1]
app = Path(sys.argv[1]).resolve() / "Contents/MacOS/Yanxu"
assert app.parents[2].name == "ResearchCheck.app"


def run(port, home, expect):
    result = subprocess.run(
        [app],
        cwd="/",
        timeout=45,
        capture_output=True,
        text=True,
        env={
            **os.environ,
            "TEST_PORT": str(port),
            "TEST_HOME": str(home),
            "PATH": "/usr/bin:/bin",
        },
    )
    assert result.returncode == 0 and expect in result.stdout, (
        result.returncode,
        result.stdout,
        result.stderr[:350],
    )
    print(result.stdout.strip(), flush=True)


def listening(port):
    with socket.socket() as client:
        client.settimeout(0.5)
        return client.connect_ex(("127.0.0.1", port)) == 0


class Conflict(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(302)
        self.send_header("Location", "http://127.0.0.1:8765/")
        self.end_headers()

    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory(dir=app.parents[3]) as d:
    home = Path(d)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    run(port, home, "ownsServer=true")
    assert (home / "console.sqlite").exists()
    assert not listening(port), "Owned server still running"
    print("PASS cold start and cleanup", flush=True)
    server = subprocess.Popen(
        ["/bin/bash", str(root / "start.sh"), "--no-browser"],
        env={**os.environ, "AR_PORT": str(port), "AR_HOME": d},
        stdout=subprocess.DEVNULL,
    )
    try:
        for _ in range(100):
            if listening(port):
                break
            time.sleep(0.1)
        assert listening(port)
        for _ in range(2):
            run(port, home, "ownsServer=false")
        assert server.poll() is None and listening(port)
        print(
            "PASS repeated launch reuses existing service and leaves it running",
            flush=True,
        )
    finally:
        server.terminate()
        server.wait(timeout=12)
    with ThreadingHTTPServer(("127.0.0.1", 0), Conflict) as other:
        thread = threading.Thread(target=other.serve_forever, daemon=True)
        thread.start()
        try:
            run(other.server_port, home, "已被其他服务占用")
            assert listening(other.server_port)
            print("PASS wrong service and redirect refused", flush=True)
        finally:
            other.shutdown()
