"""Native launcher for the self-contained Windows build."""

import json
import locale
import sys
import threading
import time
import tkinter as tk
import webbrowser
from contextlib import contextmanager
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from tkinter import messagebox

from robd2_web.server import HOST, PORT, local_server

URL = f"http://{HOST}:{PORT}/"
SPANISH = (locale.getlocale()[0] or "").lower().startswith(("es", "spanish"))


def tr(en: str, es: str) -> str:
    return es if SPANISH else en


@contextmanager
def running(path=None, port=PORT):
    with local_server(path, port, quiet=True) as (server, sock):
        worker = threading.Thread(target=server.run, kwargs={"sockets": [sock]})
        worker.start()
        try:
            deadline = time.monotonic() + 40
            while not server.started:
                if not worker.is_alive() or time.monotonic() >= deadline:
                    raise RuntimeError(tr(
                        "Could not start the recorder. Check access to your .robd2 folder.",
                        "No se inició el grabador. Revisa el acceso a tu carpeta .robd2.",
                    ))
                worker.join(0.05)
            yield server.config.app.state.recorder, sock.getsockname()[1], worker
        finally:
            server.should_exit = True
            worker.join()


def self_test():
    """Exercise the packaged UI, HTTP stack, port enumeration and fresh SQLite DB."""
    window = tk.Tk()
    window.withdraw()
    window.update()
    window.destroy()
    with TemporaryDirectory() as directory, running(Path(directory) / "test.db", 0) as (_, port, _):
        def get(route):
            conn = HTTPConnection(HOST, port, timeout=10)
            try:
                conn.request("GET", route, headers={"X-ROBD2": "1"})
                response = conn.getresponse()
                data = response.read()
                if response.status != 200 or not data:
                    raise RuntimeError(f"Failed to load {route}")
                return data
            finally:
                conn.close()

        html = get("/").decode()
        if "data-bridge" not in html or "/assets/" not in html:
            raise RuntimeError("Missing device dashboard")
        for fragment in html.split('"/assets/')[1:]:
            get("/assets/" + fragment.split('"')[0])
        if (json.loads(get("/api/state"))["port"] is not None
                or json.loads(get("/api/sessions")) != []
                or not isinstance(json.loads(get("/api/ports?details=true")), list)):
            raise RuntimeError("Invalid initial recorder state")


def launch(root, recorder, worker, *, auto_open):
    root.title("ROBD2 · " + tr("Local recorder", "Grabador local"))
    root.resizable(False, False)
    root.configure(bg="#ffffff")
    if getattr(sys, "frozen", False):
        root.iconbitmap(default=sys.executable)
    body = tk.Frame(root, bg="white", padx=26, pady=22)
    body.pack(fill="both", expand=True)

    def label(text, size=10, color="#455673", bold=False):
        item = tk.Label(body, text=text, bg="white", fg=color, anchor="w", justify="left",
                        font=("Segoe UI", size, "bold" if bold else "normal"))
        item.pack(fill="x", pady=2)
        return item

    label("ROBD2    /    " + tr("LOCAL RECORDER", "GRABADOR LOCAL"), 10, "#245de9", True)
    status = label("", 16, "#15243f", True)
    label(URL)
    label(tr("Keep this window open to record.\nClosing the browser leaves the recorder running.",
             "Mantén esta ventana abierta para grabar.\nCerrar el navegador no detiene el grabador."))
    buttons = tk.Frame(body, bg="white")
    buttons.pack(fill="x", pady=(16, 0))

    def open_dashboard():
        if not webbrowser.open(URL):
            messagebox.showinfo("ROBD2", tr("Open this address in your browser",
                                            "Abre esta dirección en tu navegador") + "\n\n" + URL)

    def close():
        if recorder.recording and not messagebox.askyesno("ROBD2", tr(
                "Recording is active. Use Stop & save in the dashboard to finish.\n\n"
                "Exit now and mark the recording interrupted?",
                "Hay una grabación activa. Usa Parar y guardar en el monitor para finalizar.\n\n"
                "¿Salir ahora y marcar la grabación como interrumpida?"), default="no"):
            return
        root.destroy()

    def refresh():
        if not worker.is_alive():
            messagebox.showerror("ROBD2", tr("The recorder stopped.", "El grabador se detuvo."))
            root.destroy()
            return
        # Never block the window on serial I/O.
        if recorder.lock.acquire(blocking=False):
            try:
                if recorder.recording:
                    text = tr("Recording", "Grabando") + "  ·  " + recorder.port.port
                elif recorder.port:
                    text = tr("Connected", "Conectado") + "  ·  " + recorder.port.port
                else:
                    text = tr("Recorder running", "Grabador en ejecución")
                status.configure(text=text, fg="#b32b49" if recorder.recording else "#15243f")
            finally:
                recorder.lock.release()
        root.after(500, refresh)

    style = dict(font=("Segoe UI", 10, "bold"), relief="flat", padx=15, pady=7, cursor="hand2")
    tk.Button(buttons, text=tr("Open dashboard", "Abrir monitor"), command=open_dashboard,
              bg="#245de9", fg="white", activebackground="#194cc5", activeforeground="white",
              **style).pack(side="left")
    tk.Button(buttons, text=tr("Exit", "Salir"), command=close, bg="#eef2f8",
              fg="#25354e", **style).pack(side="right", padx=(18, 0))
    root.protocol("WM_DELETE_WINDOW", close)
    refresh()
    root.deiconify()
    if auto_open:
        root.after(100, open_dashboard)
    root.mainloop()


def main():
    if "--self-test" in sys.argv:
        self_test()
        return 0
    root = tk.Tk()
    root.withdraw()
    try:
        with running() as (recorder, _, worker):
            launch(root, recorder, worker, auto_open="--no-browser" not in sys.argv)
    except (OSError, RuntimeError) as exc:
        explanation = tr(
            "Could not open the local recorder. Check for another ROBD2 window or a program using port 8765.",
            "No se pudo abrir el grabador. Comprueba si hay otra ventana de ROBD2 o un programa en el puerto 8765.",
        )
        messagebox.showerror("ROBD2", f"{explanation}\n\n{exc}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
