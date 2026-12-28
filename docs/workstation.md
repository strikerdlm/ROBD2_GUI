# ROBD2 research workstation

[Español](workstation-es.md) · [Windows quick start](../windows/Quick-start.txt) · [Technical notes](web-recorder.md)

The portable recorder runs on one trusted workstation. Keep the ROBD2 and its independent alarms in view. This preview is experimental. Use a supervised bench without a participant attached. The dashboard cannot start a program, set a gas flow, open a valve or calibrate the device.

**Before upgrading from 3.1**, close the recorder and keep a protected copy of the entire `.robd2` folder. The first run converts the old database to SQLCipher. A 3.1 executable cannot read the new database. Keep space for a temporary copy during conversion and up to five snapshots on the same disk.

## Try the review tools in one minute

1. Launch **ROBD2.exe** or [start the local service](../frontend/README.md). The small window keeps the recorder running. Use the **English / Español** menu there or the globe at the top of the dashboard. On a small screen the menu shows **EN** or **ES**. A change is saved and shared across the launcher and local tabs. A standalone Vite demo saves it in the browser.
2. Open **Sessions → Explore replay**. This temporary ten-minute example never opens a serial port. The cursor starts at **04:44**. Select **Compare runs** to line up the task cue in A with B’s cue at **05:06**. The dashed trace moves 22 seconds earlier. Change either dropdown to select a different marker or the start of the run.
3. Jump to the missing oximeter data at **06:30**. The two channels remain blank until **06:54**. Drag a trace, use the time slider or press the arrow keys to move one sample. Space toggles playback outside interactive controls. Speeds range from 0.5× to 16×.
4. Add a review marker or try **Edit review**. The example resets on leaving the view. **Print report** uses the current language and lets you save a PDF.

![ROBD2 session replay with synthetic data](replay-en.png)

## Capture on the bench

- Select **Connection**, choose the correct port and connect. Use the specified RS-232C null modem cable and a compatible driver. Check that the indicated port and readings correspond to the instrument.
- Select **Diagnostics → Run check**. Compare the identity, firmware and flags with the instrument. Review the six channel counts and timing over up to 30 recent readings. **Verify storage** checks integrity and rolls back a temporary test write. Save the validation JSON if needed. The observations cannot certify the device for use.
- **Programs** keeps local drafts. Set the time units before adding the first step. Confirm the firmware units on the panel before selecting **Read program**. The instrument must be idle and recording stopped. Name and step differences are shown without an upload. A profile starts at zero feet and uses the entered hold times and change rates. Check the assumed starting altitude.
- In **Live monitor → Start recording**, use a coded name. Optionally add the study, subject code and tags. Recording includes the latest fresh ROBD2 reading and continues if you close the browser tab. **Stop & save** finishes it. Disconnect in **Connection** and exit the launcher when done.
- **Instructor** maps 1 to 4 to the task cue, response, observation and equipment check during recording. Shortcuts are local to that page and ignore form fields. **Open display** opens a hidden second window. Move it to the external screen before sharing. It excludes names, notes and markers. Pulse and SpO₂ require a separate choice. The window hides stale data and closes when leaving Instructor.
- **Calibration** can log the current reference observations in **Maintenance**. Choose the equipment identifier, date, activity, notes and optional next review date. **Maintenance** lists due items and exports the filtered history as CSV. These are operator records only.

## Synchronize other sources

**Lab Streaming Layer (LSL)** is off by default. With permission on a trusted lab network, expand **Lab streams** at the start of a device recording. Consent, scan, select up to four sources, and start within two minutes. Check the receiving counts and any warnings during acquisition. Lost inlets do not switch to another source. A missing auxiliary signal does not stop the serial recorder. No ROBD2 stream is broadcast. A scan and a manual or opted-in GitHub update check are separate network features.

**Sync sources** in a saved recording can display an LSL channel, a local video with permission, or a flight log. A positive offset delays the source. A video starting 30 seconds after recording has offset 30. Match a shared event and check alignment at both ends. The adjustment is a constant shift. It cannot repair clock drift. The two-second serial cadence limits timing resolution. Playback files and offsets are temporary and must be selected again after leaving the session.

Flight logs use UTF-8 CSV with strictly increasing seconds since the start of the log. Use a decimal point. Leave missing altitudes empty. Event text is optional.

```csv
time_s,altitude_ft,event
0,0,Start
2,120,
4,255,Cue
```

## Review and export

Search by name, study, subject code, tag or port. Completed and interrupted sessions are separate filters. Only recordings of the same source type can be compared. **Add marker** in replay attaches an annotation to the last available sample at or before the cursor. It leaves the raw reading intact. **Edit review** can save an editable factual summary and a copy of a local draft. Align its start in seconds to compare with recorded altitude. Review notes are stored in the language in which they were saved.

| Output | What it includes |
| --- | --- |
| CSV | Sample sequence, UTC, elapsed time, device clock, signals, markers and accepted raw replies. Phase and timing-break tables have separate exports. |
| Report / PDF | Selected session only, six summaries, annotated altitude, acquisition quality, phases, markers, saved notes and auxiliary stream counts. |
| Research JSON | Select rows in Sessions. The default includes study codes, tags, relative times and quality fields. It omits session names, device identity, absolute recording timestamps, raw replies, notes and marker text. The optional full mode includes these. Both can contain identifying details. |
| Device exports → XDF | Telemetry, events, auxiliary streams and their clock corrections for external analysis. All streams use explicit timestamps. |
| Device exports → Serial trace | The recorded command strings and response bytes, including partial and failed replies. Use **Sessions → Open trace** to run the parser offline. **Diagnostics → Read buffer** snapshots the most recent 500 exchanges for the current link. |

Protect every download. Exports, demo recordings, browser preferences and program drafts are unencrypted. Do not enter personal information. Codes, user text, device replies, identifiers, timestamps and machine-readable schemas remain intact across language changes.

## Backups and recovery

The device database is in `%USERPROFILE%\.robd2` on Windows or `~/.robd2` on other systems. Keep the complete directory, including `sessions.sqlite3.key` and `sessions.sqlite3.backups`. Windows ties the key to the original user profile with DPAPI. On other systems the key is a file with owner-only permissions. Protect the account and use disk encryption. Local applications running as the same user can access data. An encrypted snapshot alone cannot recover a lost key.

- **Data & settings → Back up now** creates a verified local snapshot. The recorder also schedules snapshots after sessions end, review edits, annotations and new maintenance entries. It retains the latest five. This does not protect against disk failure. Maintain protected independent backups under your retention policy.
- Stop recording and disconnect before **Recover**. This brings back missing sessions and maintenance entries, including deleted ones. Existing records are left unchanged. Deleting a recording does not erase exports, browser copies or previous snapshots.
- If the store cannot open, follow [offline recovery](../windows/README.md#offline-recovery). Keep the old database and original account intact.
- **Check for updates** contacts the public GitHub releases API. Startup checks require an explicit choice. Updates are installed manually.
