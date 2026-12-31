"""Native launcher for the self-contained Windows build."""

import json
import locale
import re
import sys
import threading
import time
import tkinter as tk
import webbrowser
from contextlib import contextmanager
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from tkinter import messagebox, ttk

import sqlcipher3 as sql

from robd2_web.server import HOST, PORT, local_server
from robd2_web.vault import PLAIN, VaultError

URL = f"http://{HOST}:{PORT}/"
SPANISH = (locale.getlocale()[0] or "").lower().startswith(("es", "spanish"))


def tr(en: str, es: str) -> str:
    return es if SPANISH else en


@contextmanager
def running(path=None, port=PORT, *, recover=None):
    with local_server(path, port, quiet=True, recover=recover) as (server, sock):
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
    """Exercise packaged assets, native libraries and storage without opening a COM port."""
    from pylsl import library_version

    if library_version() <= 0:
        raise RuntimeError("Missing LSL runtime")
    window = tk.Tk()
    window.withdraw()
    selector = language_menu(window, lambda _: None)
    selector.current(1)
    window.update()
    if selector.get() != "Español":
        raise RuntimeError("Missing language selector")
    window.destroy()
    with TemporaryDirectory() as directory:
        path = Path(directory) / "test.db"
        _check_recorder(path)
        if path.read_bytes().startswith(PLAIN):
            raise RuntimeError("Unencrypted recorder")
        # Re-open with the saved key, exercising both sides of DPAPI on Windows.
        with running(path, 0) as (recorder, _, _):
            if recorder.language != "es" or not recorder.store.check()["integrity"]:
                raise RuntimeError("Cannot reopen encrypted recorder")


def _check_recorder(path):
    with running(path, 0) as (recorder, port, _):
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
        scripts = []
        for fragment in html.split('"/assets/')[1:]:
            asset = "/assets/" + fragment.split('"')[0]
            data = get(asset)
            if asset.endswith(".js"):
                scripts.append(data.decode())
        # A successful landing page alone cannot verify split dashboard
        # modules. Fetch each lazy import from the frozen payload as well.
        lazy = set(re.findall(r"(?:assets/|\./)([\w-]+\.js)", "\n".join(scripts)))
        for chunk in lazy:
            get("/assets/" + chunk)
        for name in ("Programs-", "Logging-", "GuidePanel-"):
            if not any(chunk.startswith(name) for chunk in lazy):
                raise RuntimeError(f"Missing dashboard module {name}")
        for locale in ("en-US", "es-CO"):
            for lesson in ("launcher", "monitor", "design", "replay"):
                data = get(f"/guide/{locale}/{lesson}.mp3")
                if len(data) < 10000 or not data.startswith((b"ID3", b"\xff")):
                    raise RuntimeError(f"Missing narration for {locale} {lesson}")
        if (json.loads(get("/api/state"))["port"] is not None
                or json.loads(get("/api/sessions")) != []
                or not isinstance(json.loads(get("/api/ports?details=true")), list)):
            raise RuntimeError("Invalid initial recorder state")
        recorder.set_language("es")
        recorder.store.vault.backup()
        if not json.loads(get("/api/storage"))["backups"]:
            raise RuntimeError("Backup verification failed")


def language_menu(parent, choose):
    widget = ttk.Combobox(parent, values=("English", "Español"), width=12,
                          state="readonly", font=("Segoe UI", 10))
    widget.bind("<<ComboboxSelected>>", lambda _e: choose(("en", "es")[widget.current()]))
    return widget


def launch(root, recorder, worker, *, auto_open):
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

    top = tk.Frame(body, bg="white")
    top.pack(fill="x", pady=(0, 7))
    brand = tk.Label(top, bg="white", fg="#245de9", font=("Segoe UI", 10, "bold"))
    brand.pack(side="left")

    def choose(language):
        try:
            recorder.set_language(language)
        except sql.Error:
            messagebox.showerror("ROBD2", tr("Could not save the language.", "No se pudo guardar el idioma."))
        translate()

    selector = language_menu(top, choose)
    selector.pack(side="right", padx=(22, 0))
    status = label("", 16, "#15243f", True)
    label(URL)
    instructions = label("")
    buttons = tk.Frame(body, bg="white")
    buttons.pack(fill="x", pady=(16, 0))

    def open_dashboard(guide=False):
        address = URL + ("?guide=launcher" if guide else "")
        if not webbrowser.open(address):
            messagebox.showinfo("ROBD2", tr("Open this address in your browser",
                                            "Abre esta dirección en tu navegador") + "\n\n" + address)

    def close():
        if recorder.recording and not messagebox.askyesno("ROBD2", tr(
                "Recording is active. Use Stop & save in the dashboard to finish.\n\n"
                "Exit now and mark the recording interrupted?",
                "Hay una grabación activa. Usa Parar y guardar en el monitor para finalizar.\n\n"
                "¿Salir ahora y marcar la grabación como interrumpida?"), default="no"):
            return
        root.destroy()

    def translate():
        global SPANISH
        if recorder.language:
            SPANISH = recorder.language == "es"
        selector.current(int(SPANISH))
        root.title("ROBD2 · " + tr("Local recorder", "Grabador local"))
        brand.configure(text="ROBD2    /    " + tr("LOCAL RECORDER", "GRABADOR LOCAL"))
        instructions.configure(text=tr(
            "Keep this window open to record.\nClosing the browser leaves the recorder running.",
            "Mantén esta ventana abierta para grabar.\nCerrar el navegador no detiene el grabador.",
        ))
        open_button.configure(text=tr("Open dashboard", "Abrir monitor"))
        guide_button.configure(text=tr("Audio guide", "Guía de audio"))
        exit_button.configure(text=tr("Exit", "Salir"))

    def refresh():
        if not worker.is_alive():
            messagebox.showerror("ROBD2", tr("The recorder stopped.", "El grabador se detuvo."))
            root.destroy()
            return
        # Never block the window on serial I/O.
        if recorder.lock.acquire(blocking=False):
            try:
                if recorder.language and (recorder.language == "es") != SPANISH:
                    translate()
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
    open_button = tk.Button(buttons, command=open_dashboard, bg="#245de9", fg="white",
                            activebackground="#194cc5", activeforeground="white", **style)
    open_button.pack(side="left")
    guide_button = tk.Button(buttons, command=lambda: open_dashboard(guide=True),
                             bg="#eef2f8", fg="#25354e", **style)
    guide_button.pack(side="left", padx=(8, 0))
    exit_button = tk.Button(buttons, command=close, bg="#eef2f8", fg="#25354e", **style)
    exit_button.pack(side="right", padx=(18, 0))
    translate()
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
        recover = None
        if "--recover" in sys.argv:
            args = sys.argv[sys.argv.index("--recover") + 1:]
            if not args or not args[0].isascii() or not args[0].isdecimal() or len(args[0]) != 19:
                raise VaultError(tr("Use --recover and the 19-digit snapshot ID.",
                                    "Usa --recover y el identificador de 19 dígitos de la copia."))
            recover = args[0]
            if not messagebox.askyesno("ROBD2", tr(
                    "Replace the entire local database with this snapshot? The old file will be kept separately.",
                    "¿Reemplazar toda la base de datos con esta copia? El archivo anterior se conservará por separado.",
                    ) + "\n\n" + recover, default="no"):
                root.destroy()
                return 0
        with running(recover=recover) as (recorder, _, worker):
            launch(root, recorder, worker, auto_open="--no-browser" not in sys.argv)
    except (VaultError, sql.Error, OSError, RuntimeError) as exc:
        explanation = tr(
            "Check port 8765, your Windows profile, and the .robd2 folder. Preserve the database and key.",
            "Revisa el puerto 8765, tu perfil de Windows y la carpeta .robd2. Conserva la base de datos y la clave.",
        )
        messagebox.showerror("ROBD2", f"{explanation}\n\n{exc}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
