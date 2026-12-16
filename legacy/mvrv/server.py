from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os, pathlib
os.chdir(pathlib.Path(__file__).resolve().parent)
import subprocess, sys, threading, time

def refresh():
    while True:
        subprocess.run([sys.executable, 'refresh.py'])
        time.sleep(3600)

class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        if path == '/btc.json':
            return '../../output/mvrv/btc.json'
        return super().translate_path(path)

    def do_GET(self):
        if self.path not in ('/', '/index.html', '/app.js','/style.css','/model.js','/btc.json'):
            return self.send_error(404)
        super().do_GET()
    do_HEAD=do_GET

if __name__ == '__main__':
    threading.Thread(target=refresh,daemon=True).start()
    ThreadingHTTPServer(('127.0.0.1',8000),Handler).serve_forever()
