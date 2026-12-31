# Portable Windows recorder

The Windows x64 build is the web monitor, local serial bridge and session recorder in one file. The legacy Tk and Streamlit applications are separate. The dashboard uses the workstation's default browser. No Node.js, Python, web server installation or internet connection is needed on the test machine.

[Download the 4.1 preview](https://github.com/strikerdlm/ROBD2_GUI/releases/tag/v4.1.0-preview.1) · [Windows x64 ZIP](https://github.com/strikerdlm/ROBD2_GUI/releases/download/v4.1.0-preview.1/ROBD2-Windows-x64.zip) · [Standalone EXE](https://github.com/strikerdlm/ROBD2_GUI/releases/download/v4.1.0-preview.1/ROBD2.exe)

The linked 4.1 preview predates the [offline audio guide](../docs/workstation.md#audio-guide). In a current source build, select **Audio guide** in the launcher or the headphones in the dashboard. Narration is built into the executable. No voice installation or download is needed.

## Run a bench test

Follow the [quick-start guide](Quick-start.txt) or [Inicio rápido](Inicio-rapido.txt). Use a trusted Windows 10 or 11 x64 workstation and a current browser. Check the USB to RS-232 adapter driver in Device Manager if needed. Use the instrument's specified null modem cable. Test under qualified supervision with no participant attached.

**Before upgrading**, close every recorder, export the local drafts you need and make a protected copy of the entire `%USERPROFILE%\.robd2` directory. Version 4.1 adds event timing fields and can recover snapshots made by 4.0. When upgrading from 3.1, the first normal launch verifies and converts the old store to SQLCipher. It needs enough local disk space to hold the original and a temporary copy, then up to five snapshots. A 3.1 executable cannot open the converted store.

Run **ROBD2.exe** as a standard user. Windows may display a warning for an unsigned test build. Follow local software approval procedures. The app binds only to [127.0.0.1 on port 8765](http://127.0.0.1:8765/). No network firewall exception is required. If the dashboard does not open, choose **Open dashboard** in the launcher. If the port is busy, check for an existing launcher before trying again.

**Connection** lists installed serial adapters. Choose the correct port and **Connect**. **Diagnostics → Run check** takes a read-only snapshot of identity and status before recording. Confirm the flags and readings at the instrument. See [acquisition details and limitations](../docs/web-recorder.md).

Select **English** or **Español** in either window. This preference follows the Windows user. Demo recordings, program drafts, archived reads and display settings are browser-local. Try **Programs → Explore example** or **Programas → Explorar ejemplo** before connecting. The [English guide](../docs/workstation.md) and [guía en español](../docs/workstation-es.md) cover instructor tools, replay, exports, maintenance and optional network inputs.

Closing or refreshing a browser tab leaves device acquisition running. Choose **Stop & save**, review **Sessions** and disconnect before selecting **Exit** in the small launcher. An interrupted device session retains committed samples in the current account's `%USERPROFILE%\.robd2\sessions.sqlite3`. Keep `sessions.sqlite3.key` with the folder and retain the Windows user profile that protected it. Protect downloaded files separately. Ordinary recording works offline. Only optional LSL discovery and update checks need network access.

## Offline recovery

Prefer **Data & settings → Recover** to merge missing records after disconnecting. If startup fails because the database is damaged, close the recorder, make a protected copy of the entire folder and sign in with the original Windows account. From the directory containing the executable, use PowerShell to inspect the available encrypted snapshots.

```powershell
Get-ChildItem -LiteralPath "$env:USERPROFILE\.robd2\sessions.sqlite3.backups" -Filter '*.db' |
    Sort-Object LastWriteTime -Descending |
    Select-Object BaseName, LastWriteTime, Length
$snapshot = Read-Host 'Enter the 19-digit BaseName of the snapshot to restore'
.\ROBD2.exe --recover $snapshot
```

Confirm only if the selected snapshot should replace the entire local store. Recovery reserves port 8765, verifies the encrypted snapshot and a temporary restore copy, and keeps the replaced file as `sessions.sqlite3.previous-*`. The full restore may omit newer records. Review the restored sessions and keep the protected originals. The source launch command also accepts `python -m robd2_web --recover SNAPSHOT_ID` and performs replacement without an interactive prompt. Neither method can recover a lost encryption key or Windows profile.

## Verify a download

The ZIP includes the same standalone file, English and Spanish quick starts, the EXE checksum and notices. The executable also serves the [notices](http://127.0.0.1:8765/NOTICES.txt) locally. Use PowerShell from the folder containing the executable to compare the SHA-256 digest with a trusted copy. A checksum detects accidental changes and does not authenticate the publisher.

```powershell
Get-FileHash .\ROBD2.exe -Algorithm SHA256
Get-AuthenticodeSignature .\ROBD2.exe
$test = Start-Process -FilePath .\ROBD2.exe -ArgumentList '--self-test' -Wait -PassThru
$test.ExitCode
```

A successful self-test returns zero. It loads Tk and the language selector, packaged web assets including the Profile Studio, session and audio guide modules and sample recordings in both languages, port enumeration, the native LSL library, an encrypted temporary database, a verified backup and a reopen using the saved DPAPI key. It never scans the lab network, opens a COM port or uses the workstation's recordings. The optional `--no-browser` argument starts the normal launcher without opening a tab.

## Rebuild on a developer PC

Every build compares each recording inside the EXE against the original MP3 in `frontend/public/guide` before signing or packaging.

Build on Windows x64 with standard CPython 3.14 including Tcl/Tk, Node.js 24 LTS and the Visual Studio C++ x64 redistributable files. These tools are needed only on the build machine. The build searches Visual Studio installs and `VCToolsRedistDir` for the release CRT folder. Follow Microsoft's [redistribution terms](https://learn.microsoft.com/en-us/visualstudio/releases/2026/redistribution) for the installed version. From the repository root, run the following in PowerShell.

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r windows\requirements.txt
.\.venv\Scripts\python.exe windows\build.py
```

The script installs the locked frontend dependencies, builds the dashboard and bundles it with the pinned Windows dependencies. It checks the embedded DLLs and runs the portable self-test before packaging `dist\ROBD2.exe`, `dist\ROBD2-Windows-x64.zip` and their SHA-256 files. Pass `--prebuilt-frontend` only after a fresh frontend build with the dependencies still installed. The PR workflow runs the extracted EXE again with only Windows system directories on PATH. It uploads an unsigned review artifact for 14 days.

### Optional publisher signing

For a signed build use an authorized code-signing certificate with a private key in the current builder's Windows certificate store. Add the Windows SDK [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) to PATH. Never put the key or a certificate password in this repository.

```powershell
Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Select-Object Subject, Thumbprint
$thumbprint = Read-Host 'Enter the publisher certificate thumbprint'
.\.venv\Scripts\python.exe windows\build.py --sign-thumbprint $thumbprint
```

The SHA-1 thumbprint identifies the certificate. The signature and RFC 3161 timestamp use SHA-256. The timestamp request requires network access. The build verifies the Authenticode signature and timestamp before running the smoke test and writing checksums. A requested signing or verification failure stops packaging. Pull requests never receive a signing credential.

[PyInstaller's one-file mode](https://pyinstaller.org/en/stable/operating-mode.html) unpacks runtime libraries and static assets into a temporary directory for the lifetime of the launcher. The database stays in the user profile across restarts and upgrades. Run only one recorder per workstation. Retain the EXE and its checksum together when testing different builds.
