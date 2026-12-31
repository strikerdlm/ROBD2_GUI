# ROBD2 web monitor

A local React and TypeScript workstation for the Environics ROBD2. Choose a device through the Python bridge or explore the dashboard in a browser with synthetic data. Both modes include English and Spanish, light and dark themes, interactive charts, session review and CSV export.

[English workstation guide](../docs/workstation.md) · [Guía en español](../docs/workstation-es.md)

![Desktop dashboard with simulated sensor traces and an altitude display](../docs/web-monitor.webp)

**Experimental software for supervised aerospace physiology training.** Keep the instrument and its alarms in view. This interface has not been validated for clinical use or for controlling breathing gas.

## Connect a device

On Windows x64, the [portable recorder](../windows/README.md) starts with a double-click and includes the necessary runtime. Skip the source setup below and go directly to the connection steps.

Use a trusted workstation with Python 3.12 and Node.js 24 LTS. The following commands start in the repository root. The web environment is independent of the legacy Windows dependencies.

```sh
python -m venv .venv
# Windows PowerShell
.venv\Scripts\Activate.ps1
# On macOS or Linux, use this instead
# source .venv/bin/activate

python -m pip install -r requirements-web.txt
cd frontend
npm ci
npm run build
cd ..
python -m robd2_web
```

1. Open [the local dashboard](http://127.0.0.1:8765/) on the same computer. Leave the launcher or Python process running.
2. Attach the ROBD2 RS-232C port using the null modem connection specified by the manufacturer. Close other software using the same port.
3. Open **Connection**, select the enumerated port and choose **Connect**. Refresh the list after plugging in an adapter. The service checks the first complete `GET RUN ALL` response before displaying readings.
4. Under **Diagnostics**, choose **Run check** before recording. Verify the identity, mode, status flags and readings at the instrument. A dash indicates unavailable data. Pulse and SpO₂ require Pilot Test mode and an attached probe. Altitude and step times require a running program.
5. Choose **Start recording** and enter an anonymous session name. The first row is the latest fresh reading. **Add marker** associates an observation with the most recent acquired sample. The marker also stores the actual click time.
6. Choose **Stop & save**. Open **Sessions** and select the recording to review the complete traces, markers and statistics or to export a CSV. Disconnect from **Connection** when finished.

If the cable is unplugged, the monitor flags the last reading and ends the recording as interrupted. Check the instrument, then reconnect explicitly. Starting another recording creates a separate session.

## Explore without hardware

From the repository root, run the commands below and visit [the Vite preview](http://localhost:3000/).

```sh
cd frontend
npm ci
npm run dev
```

The standalone frontend displays **Demo mode** with ten minutes of generated history and new synthetic readings every two seconds. You can also choose **Start demo** in the local Python app. A demo recording starts with the latest point and excludes earlier example history. Choose **Stop & save** before closing the tab. Demo recordings use IndexedDB at the current browser origin. Changing browser, host or port changes the available demo history.

**Sessions → Explore replay** opens two temporary ten-minute sessions. Select **Compare runs** to line up the two task cues. Choose **Sync sources** to load a local video or simulator CSV. The top bar switches languages immediately and updates the printout. A serial trace requires the local Python service because it uses the production parser without a serial connection.

## Work with readings

- **Live monitor** shows SpO₂, pulse, breathing gas O₂, breathing loop pressure and simulated altitude. Select a metric or the altitude panel to change the trend pair. Toggle a legend item to hide one signal. Use the arrow keys while focused on the plot to inspect readings.
- **Pause view** freezes the displayed readings. The device worker continues acquiring data, alerts use current samples, and the recording controls remain available. Pick a smaller time window and drag the time slider to review earlier data. **Resume** returns to the latest reading.
- **Export CSV** on the monitor exports the displayed buffer, up to 901 readings. **View all** freezes a paginated snapshot with all fields. Export from a saved session for a full recording, including markers. UTC acquisition times and unzoned device times are separate.
- **Analytics** summarizes the current buffer. Saved sessions include the same analysis over the entire recording. Missing readings are excluded from the per-channel denominator. **Review timing breaks** shows the first ten flagged intervals. **Export breaks** downloads the complete list with UTC timestamps and sequence numbers.
- **Print report** in a saved session opens the browser print dialog. Choose a printer or save a PDF. It includes all six signals, source, timing, markers and completion status, regardless of chart zoom. Printed reports and exports may contain sensitive data.
- **Bench check** takes a one-time snapshot of the device identity, readiness and O₂ supply flag. **Export check** saves the results, raw replies and round-trip times as JSON. This may include the instrument serial number. The simulator labels its check as demo data and omits measured timings.
- **Diagnostics** sends only allowlisted status queries. The calibration page records paired concentration and ADC 12 observations for export. Only the physical instrument performs calibration. Demo reference readings are fixed examples.
- **Programs** opens [Profile Studio](../docs/workstation.md#profile-studio) with 20 local draft slots, 98 editable steps per slot and a fixed final END. Choose **Explore example** on an empty slot, or confirm the panel and serial units before comparing an idle instrument. All hardware commands are reads.
- In **Start recording** choose an optional profile snapshot, readback and training conditions. Use **Instructor** for time-stamped events and the separate task window. Open **Guided debrief** directly from the session list to start with recall. Select sessions with the same source, study and subject code for **Training history**.
- **Gas calculators** provides an educational room-air model and reference gas budget, cylinder capacity and cost estimates. See the [calculation assumptions](../docs/web-recorder.md#calculation-assumptions).

## Local data and privacy

Device recordings are written to `~/.robd2/sessions.sqlite3` in the account running Python. They continue when the tab is closed. Reopen the same address to stop an active recording. Software shutdown or a connection fault leaves previously committed samples available as an interrupted recording. The device buffer in memory is separate from saved sessions.

Use coded labels and follow local retention procedures. The SQLCipher database and local snapshots use a per-installation key. On Windows the original user profile and `sessions.sqlite3.key` are required. Other platforms use an owner-only key file. Read the [upgrade and recovery guidance](../docs/workstation.md#backups-and-recovery) before first launch. Browser storage and downloads are unencrypted. **Delete** removes the saved session and its related rows after confirmation. It does not remove existing downloads, backups or the live buffer.

Run one service per workstation, on loopback only. All local tabs connected to the service share its device and recording. It has no multi-user authentication. Keep it off shared networks and do not expose it using a reverse proxy.

## Offline audio guide

Press **?** outside inputs, or use the headphones in a page or dialog. See the [English guide](../docs/workstation.md#audio-guide) and [Spanish guide](../docs/workstation-es.md#guía-de-audio) for playback, coverage and limitations. The guide is loaded on demand. The standalone workstation includes the same static recordings.

The lesson IDs and bilingual written steps live in `src/guide/catalog.ts`. Each available locale has a prerecorded spoken summary in `public/guide/<locale>/<id>.mp3`. The files use mono MPEG-1 Layer III at 32 kHz with a Xing seek table. The entries in `src/guide/tracks.ts` are the starts of steps two and three and total duration, all in seconds. Check edits by seeking directly to each step in both languages. A missing Spanish translation of the audio needs an explicit test exception and an English recording. Keep recordings free of session names, readings, device replies and other user data.

## Development and tests

```sh
# From the repository root, in the activated virtual environment
python -m pip install -r requirements-web-test.txt
python -m playwright install chromium
cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
cd ..
python -m pytest -q
```

The browser tests load the built frontend, so rebuild after source changes. They skip when the build or Playwright is absent. Select a system Chromium executable with `CHROMIUM_PATH`. The video test uses FFmpeg to generate a blank clip. The POSIX pseudo-terminal check skips on Windows. On headless Linux use `xvfb-run -a python -m pytest -q` for the native Tk checks. The optional `python -m tests.lsl_loopback` sends a synthetic marker to a machine-only LSL inlet. Tests use temporary storage and do not communicate with real equipment.

See [implementation notes and verification limits](../docs/web-recorder.md) for wiring assumptions, field semantics and bench checks.
