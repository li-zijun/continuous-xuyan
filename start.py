import os
import socket
import sys
import threading
import urllib.request
import webbrowser
from pathlib import Path

os.umask(0o077)
os.chdir(Path(__file__).resolve().parent)
import uvicorn

from backend.server import create_app

port = int(os.environ.get("AR_PORT", "8765"))
host = "127.0.0.1"
url = f"http://{host}:{port}/"


def browse():
    if "--no-browser" not in sys.argv:
        webbrowser.open(url)


sock = socket.socket()
sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
try:
    sock.bind((host, port))
except OSError:
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(
            url, timeout=2
        ) as r:
            if b"auto-research-local" in r.read(5000):
                browse()
                sys.exit(0)
    except Exception:
        pass
    sys.exit("端口已被占用。可用 AR_PORT 指定另一个端口。")
app = create_app(port=port)
print("研序 · " + url + "   Ctrl+C 停止服务", flush=True)
threading.Timer(1.3, browse).start()
try:
    uvicorn.Server(
        uvicorn.Config(
            app,
            host=host,
            port=port,
            access_log=False,
            log_level="warning",
            timeout_graceful_shutdown=3,
            proxy_headers=False,
        )
    ).run(sockets=[sock])
except KeyboardInterrupt:
    print("工作台已关闭")
