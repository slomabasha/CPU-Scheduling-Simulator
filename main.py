import socket
import threading
import webbrowser
from server import create_server


def find_open_port(start_port=8000):
    for port in range(start_port, start_port + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if sock.connect_ex(("127.0.0.1", port)) != 0:
                return port
    return 0


def run_app():
    port = find_open_port(8000)
    srv = create_server("127.0.0.1", port)
    actual_port = srv.server_address[1]
    url = f"http://127.0.0.1:{actual_port}"
    print(f"CPU Scheduling Simulator running at {url}")
    print("Press Ctrl+C to stop the server.")
    threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        srv.server_close()


if __name__ == "__main__":
    run_app()
