# Portable Windows recorder

The Windows x64 build is the web monitor, local serial bridge and session recorder in one file. The legacy Tk and Streamlit applications are separate. The dashboard uses the workstation's default browser. No Node.js, Python, web server installation or internet connection is needed on the test machine.

## Run a bench test

Follow the [quick-start guide](Quick-start.txt). Use a trusted Windows 10 or 11 x64 workstation and a current browser. Check the USB to RS-232 adapter driver in Device Manager if needed. Use the instrument's specified null modem cable. Test under qualified supervision with no participant attached.

Run **ROBD2.exe** as a standard user. Windows may display a warning for an unsigned test build. Follow local software approval procedures. The app binds only to [127.0.0.1 on port 8765](http://127.0.0.1:8765/). No network firewall exception is required. If the dashboard does not open, choose **Open dashboard** in the launcher. If the port is busy, check for an existing launcher before trying again.

**Connection** lists installed serial adapters. Choose the correct port and **Connect**. **Diagnostics → Run check** takes a read-only snapshot of identity and status before recording. Confirm the flags and readings at the instrument. See [acquisition details and limitations](../docs/web-recorder.md).

Closing or refreshing a browser tab leaves device acquisition running. Choose **Stop & save**, review **Sessions** and disconnect before selecting **Exit** in the small launcher. An interrupted device session retains committed samples in the current account's `%USERPROFILE%\.robd2\sessions.sqlite3`. Protect that folder and exported files, which may contain sensitive data. Browser demo recordings and preferences remain at the dashboard origin. A separate Windows account or browser profile has its own storage.

## Verify a download

The ZIP includes the same standalone file, quick start, SHA-256 checksum and notices. The executable also serves the [notices](http://127.0.0.1:8765/NOTICES.txt) locally. Use PowerShell from the folder containing the executable to compare the SHA-256 digest with a trusted copy. A checksum detects accidental changes and does not authenticate the publisher.

```powershell
Get-FileHash .\ROBD2.exe -Algorithm SHA256
$test = Start-Process -FilePath .\ROBD2.exe -ArgumentList '--self-test' -Wait -PassThru
$test.ExitCode
```

A successful self-test returns zero. It starts the native UI invisibly, checks the packaged HTML, scripts, styles, fresh SQLite store and Windows port enumeration on a temporary loopback port, and exits. It never opens a COM port or the user's recordings. The optional `--no-browser` argument starts the normal launcher without opening a tab.

## Rebuild on a developer PC

Build on Windows x64 with standard CPython 3.14 including Tcl/Tk and Node.js 24 LTS. These tools are needed only on the build machine. From the repository root, run the following in PowerShell.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r windows\requirements.txt
.\.venv\Scripts\python.exe windows\build.py
```

The script installs the locked frontend dependencies, builds the dashboard and bundles it with the pinned Windows dependencies. It runs the portable self-test before writing `dist\ROBD2.exe.sha256` and `dist\ROBD2-Windows-x64.zip` alongside `dist\ROBD2.exe`. Pass `--prebuilt-frontend` only after a fresh frontend build with the dependencies still installed. The executable uses the wing mark from the dashboard and includes Windows preview version metadata. No signing certificate is assumed.

[PyInstaller's one-file mode](https://pyinstaller.org/en/stable/operating-mode.html) unpacks runtime libraries and static assets into a temporary directory for the lifetime of the launcher. The database stays in the user profile across restarts and upgrades. Run only one recorder per workstation. Retain the EXE and its checksum together when testing different builds.
