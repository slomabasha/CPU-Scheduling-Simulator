"""
Local HTTP Server & JSON API
============================
Serves the minimalist static frontend and exposes local JSON API endpoints
connecting the browser UI to the Python scheduling engine (zero external deps).

Endpoints:
  POST /api/simulate  — Run selected algorithm + compare all 4 on the same input
  GET  /api/convoy    — Run the FCFS Convoy Effect lecture demo (avg WT 17 vs 3)
  POST /api/aging     — Run the Starvation & Aging demo (without vs with aging)
  GET  /api/tests     — Run all lecture test cases and verify against expected values
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from scheduler import ALGORITHMS, compare_all
from test_cases import run_convoy_demo, run_lecture_tests, run_starvation_aging_demo


STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
}


class SchedulerAPIHandler(BaseHTTPRequestHandler):
    def log_message(self, format_str, *args):
        # Silence per-request console noise
        return

    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        path = self.path.split("?")[0]

        if path == "/api/convoy":
            self._send_json(run_convoy_demo())
            return

        if path == "/api/tests":
            self._send_json(run_lecture_tests())
            return

        if path == "/api/aging":
            self._send_json(run_starvation_aging_demo(aging_interval=2))
            return

        rel = "index.html" if path == "/" else path.lstrip("/")
        safe_path = os.path.normpath(os.path.join(STATIC_DIR, rel))

        if not safe_path.startswith(STATIC_DIR) or not os.path.isfile(safe_path):
            self.send_error(404, "Not Found")
            return

        ext = os.path.splitext(safe_path)[1].lower()
        ctype = CONTENT_TYPES.get(ext, "application/octet-stream")
        with open(safe_path, "rb") as fh:
            data = fh.read()

        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        path = self.path.split("?")[0]
        try:
            data = self._read_json()

            if path == "/api/simulate":
                algo = data.get("algorithm", "FCFS")
                if algo not in ALGORITHMS:
                    raise ValueError(f"Unsupported algorithm: {algo}")

                aging = bool(data.get("aging", False))
                aging_interval = max(1, int(data.get("aging_interval", 2)))

                raw_procs = data.get("processes", [])
                if not raw_procs:
                    raise ValueError("Please add at least one process.")

                processes = []
                seen_pids = set()
                for p in raw_procs:
                    pid = str(p.get("pid", "")).strip()
                    arrival = int(p.get("arrival", 0))
                    burst = int(p.get("burst", 1))
                    priority = int(p.get("priority", 1))

                    if not pid:
                        raise ValueError("Process ID cannot be empty.")
                    if pid in seen_pids:
                        raise ValueError(f"Duplicate process ID: {pid}")
                    if arrival < 0:
                        raise ValueError(f"Arrival time for {pid} must be >= 0.")
                    if burst <= 0:
                        raise ValueError(f"Burst time for {pid} must be > 0.")
                    if priority <= 0:
                        raise ValueError(f"Priority for {pid} must be >= 1.")

                    seen_pids.add(pid)
                    processes.append({
                        "pid": pid,
                        "arrival": arrival,
                        "burst": burst,
                        "priority": priority,
                    })

                all_results = compare_all(processes, aging=aging, aging_interval=aging_interval)
                selected = all_results[algo]

                comparison = {
                    name: {
                        "avg_wt": res["avg_wt"],
                        "avg_tat": res["avg_tat"],
                        "avg_rt": res["avg_rt"],
                        "context_switches": res["context_switches"],
                        "cpu_utilization": res["cpu_utilization"],
                        "throughput": res["throughput"],
                        "total_time": res["total_time"],
                    }
                    for name, res in all_results.items()
                }

                self._send_json({
                    "algorithm": algo,
                    "aging": aging,
                    "aging_interval": aging_interval,
                    "selected": selected,
                    "comparison": comparison,
                })
                return

            if path == "/api/aging":
                interval = max(1, int(data.get("aging_interval", 2)))
                self._send_json(run_starvation_aging_demo(aging_interval=interval))
                return

            self._send_json({"error": "Endpoint not found"}, status=404)
        except Exception as exc:
            self._send_json({"error": str(exc)}, status=400)


def create_server(host="127.0.0.1", port=8000):
    return ThreadingHTTPServer((host, port), SchedulerAPIHandler)
