import os
import sys
import json
import signal
import subprocess
import webbrowser
from http.server import SimpleHTTPRequestHandler
from socketserver import ThreadingTCPServer
from pathlib import Path

PORT = 8000
if getattr(sys, 'frozen', False):
    GUI_DIR = os.path.join(sys._MEIPASS, "gui")
else:
    GUI_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gui")

def get_global_env_path():
    p = Path.home() / ".graphify" / ".env"
    p.parent.mkdir(parents=True, exist_ok=True)
    return p

# Load .env file at startup
def load_dotenv():
    env_path = get_global_env_path()
    if env_path.exists():
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if not line or line.startswith("#"):
                        continue
                    if "=" in line:
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip("'\"")
                        os.environ[k] = v
        except Exception:
            pass

def save_to_dotenv(key, value):
    env_path = get_global_env_path()
    lines = []
    if env_path.exists():
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                lines = f.readlines()
        except Exception:
            pass
            
    key_exists = False
    value_changed = False
    for i, line in enumerate(lines):
        stripped = line.strip()
        if stripped.startswith(f"{key}="):
            key_exists = True
            current_val = stripped.split("=", 1)[1].strip().strip("'\"")
            if current_val == value:
                pass
            else:
                lines[i] = f"{key}={value}\n"
                value_changed = True
            break
            
    if not key_exists:
        lines.append(f"{key}={value}\n")
        value_changed = True
        
    if value_changed:
        try:
            with open(env_path, "w", encoding="utf-8") as f:
                f.writelines(lines)
        except Exception:
            pass
            
    return key_exists, value_changed

# Run initial dotenv load
load_dotenv()

# Global process tracking
current_process = None
current_process_pid = None

class GUIRequestHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress default request logging for cleaner output
        pass

    def translate_path(self, path):
        path_only = path.split('?')[0]
        if path_only.startswith("/api/"):
            return ""
        if path_only == "/":
            return os.path.join(GUI_DIR, "index.html")
        rel_path = path_only.lstrip("/")
        return os.path.join(GUI_DIR, rel_path)

    def send_json(self, data, status=200):
        body = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        global current_process
        path_only = self.path.split('?')[0]

        if path_only == "/api/get_env":
            keys = [
                "GEMINI_API_KEY", "GOOGLE_API_KEY", "MOONSHOT_API_KEY", 
                "ANTHROPIC_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", 
                "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_REGION",
                "OLLAMA_API_KEY"
            ]
            result = {}
            for k in keys:
                val = os.environ.get(k, "")
                result[k] = {
                    "has_key": bool(val),
                    "masked": val[:4] + "..." + val[-4:] if len(val) > 8 else ("Set" if val else "Unset")
                }
            self.send_json(result)
            return

        if path_only == "/api/status":
            is_running = current_process is not None and current_process.poll() is None
            self.send_json({"running": is_running, "pid": current_process_pid})
            return

        super().do_GET()

    def do_POST(self):
        global current_process, current_process_pid
        path_only = self.path.split('?')[0]

        # ── /api/run ──────────────────────────────────────────────
        if path_only == "/api/run":
            # Reject if already running
            if current_process is not None and current_process.poll() is None:
                self.send_json({"error": "process already running"}, 409)
                return

            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            params = json.loads(body)
            args = params.get('args', [])
            env_vars = params.get('env', {})
            cwd_param = params.get('cwd', None)

            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.send_header('Cache-Control', 'no-cache')
            self.send_header('Connection', 'keep-alive')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()

            current_env = os.environ.copy()
            for k, v in env_vars.items():
                if v:
                    current_env[k] = v
            current_env['PAGER'] = 'cat'
            current_env['PYTHONUNBUFFERED'] = '1'

            python_exe = sys.executable
            if getattr(sys, 'frozen', False):
                full_cmd = [python_exe, "cli"] + args
            else:
                full_cmd = [python_exe, "-m", "graphify"] + args

            cwd_dir = None
            if cwd_param:
                resolved_cwd = os.path.abspath(cwd_param)
                if os.path.exists(resolved_cwd):
                    cwd_dir = resolved_cwd

            def sse(msg):
                line = f"data: {json.dumps(msg)}\n\n"
                self.wfile.write(line.encode('utf-8'))
                self.wfile.flush()

            exec_msg = f"[Executing: python -m graphify {' '.join(args)}]"
            if cwd_dir:
                exec_msg += f" in {cwd_param}"
            sse(exec_msg)

            try:
                current_process = subprocess.Popen(
                    full_cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    env=current_env,
                    bufsize=1,
                    cwd=cwd_dir
                )
                current_process_pid = current_process.pid
                sse(f"[PID: {current_process_pid} — กด Cancel เพื่อหยุดได้ทุกเมื่อ]")

                while True:
                    line = current_process.stdout.readline()
                    if not line:
                        break
                    sse(line)

            except BrokenPipeError:
                # Client disconnected (cancel from browser side)
                if current_process and current_process.poll() is None:
                    current_process.terminate()
            except Exception as e:
                sse(f"Error reading output: {e}")
            finally:
                if current_process:
                    try:
                        current_process.stdout.close()
                    except Exception:
                        pass
                    return_code = current_process.wait()
                    sse(f"[Process finished with code {return_code}]")
                current_process = None
                current_process_pid = None
                self.close_connection = True
            return

        # ── /api/kill ─────────────────────────────────────────────
        if path_only == "/api/kill":
            if current_process is not None and current_process.poll() is None:
                try:
                    # Windows: use taskkill to kill process tree
                    subprocess.call(
                        ["taskkill", "/F", "/T", "/PID", str(current_process.pid)],
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL
                    )
                except Exception:
                    current_process.terminate()
                current_process = None
                current_process_pid = None
                self.send_json({"status": "killed"})
            else:
                self.send_json({"status": "no_process"})
            return

        # ── /api/set_env ──────────────────────────────────────────
        if path_only == "/api/set_env":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            params = json.loads(body)
            
            key = params.get("key")
            value = params.get("value")
            
            if not key or not value:
                self.send_json({"error": "missing key or value"}, 400)
                return
                
            os.environ[key] = value
            if key == "GEMINI_API_KEY":
                os.environ["GOOGLE_API_KEY"] = value
                save_to_dotenv("GOOGLE_API_KEY", value)
                
            key_exists, value_changed = save_to_dotenv(key, value)
            
            if key_exists and not value_changed:
                self.send_json({"status": "duplicate", "message": f"คีย์ {key} นี้มีอยู่แล้วใน .env และค่าตรงกัน"})
            else:
                self.send_json({"status": "ok", "message": f"บันทึกคีย์ {key} ลงไฟล์ .env สำเร็จ"})
            return

        # ── /api/open_graph ───────────────────────────────────────
        if path_only == "/api/open_graph":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            params = json.loads(body)
            project_path = params.get('project_path', '.')
            html_path = os.path.join(project_path, "graphify-out", "graph.html")
            if os.path.exists(html_path):
                abs_html_path = os.path.abspath(html_path)
                webbrowser.open(f"file:///{abs_html_path.replace(os.sep, '/')}")
                self.send_json({"status": "ok"})
            else:
                self.send_json({"status": "error", "message": "graph.html not found"})
            return

        # ── /api/open_callflow ────────────────────────────────────
        if path_only == "/api/open_callflow":
            content_length = int(self.headers.get('Content-Length', 0))
            body = self.rfile.read(content_length).decode('utf-8')
            params = json.loads(body)
            project_path = params.get('project_path', '.')
            
            # Find any file ending with '-callflow.html' in the graphify-out folder
            out_dir = os.path.join(project_path, "graphify-out")
            found_file = None
            if os.path.exists(out_dir):
                try:
                    for f in os.listdir(out_dir):
                        if f.endswith("-callflow.html"):
                            found_file = os.path.join(out_dir, f)
                            break
                except Exception:
                    pass
            
            if found_file and os.path.exists(found_file):
                abs_html_path = os.path.abspath(found_file)
                webbrowser.open(f"file:///{abs_html_path.replace(os.sep, '/')}")
                self.send_json({"status": "ok"})
            else:
                self.send_json({"status": "error", "message": "Callflow HTML not found"})
            return

        self.send_response(404)
        self.end_headers()
        self.wfile.write(b"Not Found")


def run():
    os.makedirs(GUI_DIR, exist_ok=True)
    with ThreadingTCPServer(('', PORT), GUIRequestHandler) as httpd:
        httpd.daemon_threads = True
        print(f"Graphify GUI Dashboard → http://localhost:{PORT}")
        webbrowser.open(f"http://localhost:{PORT}")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down...")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "cli":
        sys.argv.pop(1)
        from graphify.__main__ import main as cli_main
        cli_main()
    else:
        run()
