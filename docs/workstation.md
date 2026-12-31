# ROBD2 research workstation

[Español](workstation-es.md) · [Windows quick start](../windows/Quick-start.txt) · [Technical notes](web-recorder.md)

The portable recorder runs on one trusted workstation. Keep the ROBD2 and its independent alarms in view. This preview is experimental. Use a supervised bench without a participant attached. The dashboard cannot start a program, set a gas flow, open a valve or calibrate the device.

**Before upgrading**, close the recorder and keep a protected copy of the entire `.robd2` folder. Export any drafts you need from the same browser. Version 4.1 adds event timing fields. When upgrading from 3.1 the first run also converts the old database to SQLCipher. A 3.1 executable cannot read the new database. Keep space for a temporary copy during conversion and up to five snapshots on the same disk.

## Audio guide

Select **Audio guide** in the launcher or the headphones in the dashboard. Press **?** outside a form field to open help for the current screen or dialog. The guide starts silently. Press **Space** on the focused play button to listen.

- Select **Play** or a numbered step. Spoken summaries highlight the corresponding written instruction. The text includes extra detail. Pause, seek, change speed or volume, or minimize the guide to follow along in the dashboard.
- Search by action, screen or abbreviation, such as **readback**, **LSL** or **SpO₂**. Press **Enter** to open the first result or use the up and down arrows to choose one. On a phone, use **Browse lessons**. **On this screen** returns to the starting topic.
- Choose **English (US)** or **Spanish (Colombia)** inside the guide without changing the dashboard. The next time you open it, the guide uses the app language. All 66 lessons include written steps in both languages. Training conditions, the maintenance schedule and recovery review offer English audio with Spanish text. These lessons are labeled before playback.
- Recordings are included with this build. You can listen offline without installing voices. The guide plays only its prerecorded summaries. It never speaks names, measurements or notes.

Keep the instrument and its alarms in view and audible. Stop narration if it distracts you. New instrument advisories or loss of fresh readings dismiss the guide. Starting a recording, opening a task window or hiding the tab pauses narration. Closing the guide leaves acquisition running.

![US English audio guide for creating a profile](audio-guide-en.png)

## Try the review tools in one minute

1. Launch **ROBD2.exe** or [start the local service](../frontend/README.md). The small window keeps the recorder running. Use the **English / Español** menu there or the globe at the top of the dashboard. On a small screen the menu shows **EN** or **ES**. A change is saved and shared across the launcher and local tabs. A standalone Vite demo saves it in the browser.
2. Open **Sessions → Explore replay**. This temporary ten-minute example never opens a serial port. The cursor starts at **04:44**. Select **Compare runs** to line up the task cue in A with B’s cue at **05:06**. The dashed trace moves 22 seconds earlier. Change either dropdown to select a different marker or the start of the run.
3. Jump to the missing oximeter data at **06:30**. The two channels remain blank until **06:54**. Drag a trace, use the time slider or press the arrow keys to move one sample. Space toggles playback outside interactive controls. Speeds range from 0.5× to 16×.
4. Add a review marker or try **Edit review**. The example resets on leaving the view. **Print report** uses the current language and lets you save a PDF.

![ROBD2 session replay with synthetic data](replay-en.png)

## Profile Studio

Choose **Programs → Explore example** on an empty slot. The temporary example stays separate from saved drafts and hardware. The amber line is a direct change in target. Select step 04, choose **Insert change**, and compare the proposed rate and total time before applying. Undo and redo your edits. Use **Compare** to try a single changed hold or an incomplete read. Changing between seconds and minutes should preserve the eight-minute duration.

![English Profile Studio displaying the temporary example](profile-studio-en.png)

1. **Design.** Choose a slot from 1 to 20. Name the draft using a serial alias of up to ten characters. Keep a longer title locally. Check the model and type against the panel. The older 6202 firmware may offer additional modes. The serial reply does not include program type.
2. **Edit.** Select a segment or its table row. HLD specifies a target and duration. CHG uses a target and a positive rate, with zero feet as the reference for a first change. **By duration** calculates the rate only if representable. Select **Add step** to insert after the selection. A cue moves with its step and stays on the workstation. Up to 98 steps precede the fixed END. Live program 99 means flight simulator tracking.
3. **Review.** Set the two display units independently. Confirm both global settings under Setup Altitude before using **Worksheet → Print worksheet**. Resolve precision flags. A direct target change can precede a slower gas response. The worksheet is a checklist for an authorized operator using an approved profile. The 6202-1 saves panel edits on exit.
4. **Version.** Choose **Save version** before revising. **Library** restores a copy to a chosen slot. Export a draft as JSON to move it to another browser. Imported profiles cannot supply device evidence. The library, including explicitly archived reads, lives in unencrypted browser storage. Deleting a version leaves saved sessions intact.

## Capture on the bench

- Select **Connection**, choose the correct port and connect. Use the specified RS-232C null modem cable and a compatible driver. Check that the indicated port and readings correspond to the instrument.
- Select **Diagnostics → Run check**. Compare the identity, firmware and flags with the instrument. Review the six channel counts and timing over up to 30 recent readings. **Verify storage** checks integrity and rolls back a temporary test write. Save the validation JSON if needed. The observations cannot certify the device for use.
- In **Programs → Compare** read one slot with recording stopped and the device idle. Before confirming any mapping, check a known stored reference, model, firmware, panel mode and global units. Record the HLD and CHG units for both the panel and serial reply. Confirm only the settings you observed. Missing or partial evidence remains unverified. **Archive readback** retains the original replies with the reference, date and normalized copy. **Copy to draft** leaves the original read untouched.
- In **Live monitor → Start recording**, use a coded name. Optionally add the study, subject code and tags. Recording includes the latest fresh ROBD2 reading and continues if you close the browser tab. **Stop & save** finishes it. Disconnect in **Connection** and exit the launcher when done.
- Optionally choose **Profile at start** and include the idle readback from the current connection. **Training conditions** records the procedure revision, task, workload, baseline, verifier code and panel confirmation. Enter absolute station pressure with its source and local measurement time, or leave it blank. No altitude correction is applied. A mismatch does not prevent capture. A later review attachment cannot overwrite the original snapshot.
- **Calibration** can log the current reference observations in **Maintenance**. Choose the equipment identifier, date, activity, notes and optional next review date. **Maintenance** lists due items and exports the filtered history as CSV. These are operator records only.

## Instructor and guided debrief

The instructor sees six separate readings. Confirm PILOT TEST and the probe at the instrument before interpreting oximeter readings. **Open display** opens a hidden second window with optional readings. Pulse and SpO₂ require a separate choice. It hides stale data and closes on leaving Instructor.

During recording on **Instructor**, outside form fields and dialogs, keys **1–4** mark a task cue, response, observation or equipment check. **5** marks a spontaneous report, **6** an instructor prompt, **7** a prompted report, **8** an action start, **9** verified completion and **0** recovery review. Separate controls mark the baseline, probe problems and manual overrides. A planned cue does not create an event. Timing begins at the recorded cue and cannot establish physiological onset.

**Task-only display** is separate. Test it with a synthetic recording. Choose baseline or follow-up, move the window, then press **Begin task** there. Match each arrow using the keyboard or the corresponding button. An interrupted run is discarded. Each complete set contains twelve trials. Results show correct answers, omissions and median correct reaction time. Use the same input and conditions. Display timing, learning and workload may change the results. This is an experimental exercise without fitness or clearance criteria.

Open **Sessions → Guided debrief** directly from a row. Capture the learner’s account and symptom sequence before revealing the timeline. Add observed errors, alternatives and a practice goal. Record recovery and qualified follow-up separately. Returning readings cannot establish cognitive recovery. Save the review and examine the traces and **Event timing**. Select at least two rows with the same study, coded subject and source for **Training history**. Open each date to inspect the conditions and discrepancies.

## Synchronize other sources

**Lab Streaming Layer (LSL)** is off by default. With permission on a trusted lab network, expand **Lab streams** at the start of a device recording. Consent, scan, select up to four sources, and start within two minutes. Check the receiving counts and any warnings during acquisition. Lost inlets do not switch to another source. A missing auxiliary signal does not stop the serial recorder. No ROBD2 stream is broadcast. A scan and a manual or opted-in GitHub update check are separate network features.

For numeric streams choose **Raw stream only** or explicitly map one end-tidal CO₂, respiratory rate or absolute station pressure channel per stream. Check the channel number, label, units and clock. Incompatible channels stay raw. Format checks cannot establish sensor accuracy. The replay overlay shows the original data.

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
| Event timing CSV | Recorded event, keypress, receipt, linked sample and timing quality. Missing fields in earlier files stay blank. |
| Training history CSV | Relative days, source, interval and task summaries, pressure, elevation and review flags. No names, codes or free text. |
| Research JSON | Select rows in Sessions. The default includes study codes, tags, relative times and quality fields. It omits session names, device identity, absolute recording timestamps, raw replies, notes and marker text. Full mode includes these plus selected plans, archived session evidence, training conditions, individual task trials and guided debrief entries. Both can contain identifying details. |
| Device exports → XDF | Telemetry, events, auxiliary streams and their clock corrections for external analysis. All streams use explicit timestamps. |
| Device exports → Serial trace | The recorded command strings and response bytes, including partial and failed replies. Use **Sessions → Open trace** to run the parser offline. **Diagnostics → Read buffer** snapshots the most recent 500 exchanges for the current link. |

Protect every download. Exports, demo recordings, browser preferences and program drafts are unencrypted. Do not enter personal information. Codes, user text, device replies, identifiers, timestamps and machine-readable schemas remain intact across language changes.

## Backups and recovery

The device database is in `%USERPROFILE%\.robd2` on Windows or `~/.robd2` on other systems. Keep the complete directory, including `sessions.sqlite3.key` and `sessions.sqlite3.backups`. Windows ties the key to the original user profile with DPAPI. On other systems the key is a file with owner-only permissions. Protect the account and use disk encryption. Local applications running as the same user can access data. An encrypted snapshot alone cannot recover a lost key.

- **Data & settings → Back up now** creates a verified local snapshot. The recorder also schedules snapshots after sessions end, review edits, annotations and new maintenance entries. It retains the latest five. This does not protect against disk failure. Maintain protected independent backups under your retention policy.
- Stop recording and disconnect before **Recover**. This brings back missing sessions and maintenance entries, including deleted ones. Existing records are left unchanged. Deleting a recording does not erase exports, browser copies or previous snapshots.
- If the store cannot open, follow [offline recovery](../windows/README.md#offline-recovery). Keep the old database and original account intact.
- **Check for updates** contacts the public GitHub releases API. Startup checks require an explicit choice. Updates are installed manually.
