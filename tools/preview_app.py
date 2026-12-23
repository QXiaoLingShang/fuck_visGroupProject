"""仅在本机预览 app/。每次刷新读取当前文件，不生成或修改交付件。"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"


class PreviewServer(ThreadingHTTPServer):
    # 工作台在首屏同时请求多个本地脚本，允许多个标签页并发刷新。
    request_queue_size = 128


class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # 浏览器可能仍有旧预览服务器留下的条件请求。
        for header in ("If-Modified-Since", "If-None-Match"):
            if header in self.headers:
                del self.headers[header]
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(PreviewHandler, directory=str(APP))
    with PreviewServer(("127.0.0.1", 8852), handler) as server:
        print("JobAtlas  http://127.0.0.1:8852/  按 Ctrl+C 退出", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
