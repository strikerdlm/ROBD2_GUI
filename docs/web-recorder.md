# Web recorder design and verification

## Acquisition

The previous web demo fabricated COM port names and sensor readings. The desktop serial code queues writes separately from reads, and the Streamlit service waits a fixed 200 ms before checking for a response. That approach cannot guarantee that an interactive query receives its own reply. The new web service owns its own port. The legacy Tk and Streamlit paths are unchanged.

The [ROBD2 remote communications specification](<ROBD2 (6202-1) - Remote Communications.md>) defines the 9600 baud 8N1 interface, ASCII framing and requirement to wait for one reply before issuing another command. The bridge uses [pySerial port enumeration](https://pyserial.readthedocs.io/en/latest/tools.html#serial-tools-list-ports) and [bounded reads and writes](https://pyserial.readthedocs.io/en/stable/pyserial_api.html). Only enumerated ports and allowlisted reads are accepted. The generic query endpoint accepts listed GET commands. A separate endpoint constructs the two bounded PROG read forms. No endpoint accepts arbitrary serial strings.

One worker polls every two seconds using a monotonic clock. The worker and interactive reads share one lock. A transaction has a one-second write timeout and a one-second read timeout. Replies longer than 256 bytes or without a complete CRLF terminator fail closed. A partial frame or link error ends the connection to avoid misattributing a late reply. Three consecutive invalid complete poll replies also end it. Errors never start the simulator. A sample older than five seconds is flagged as stale.

The browser requests new rows by connection ID and sequence number. A changed ID replaces the previous buffer. The serial schedule belongs to the service, so browser refresh rate, closed tabs and background tab throttling do not govern device capture.

## Serial adapters and bench checks

The optional `details=true` query on `GET /api/ports` adds the operating system description and USB vendor/product IDs when available. [pySerial documents how that metadata varies between drivers](https://pyserial.readthedocs.io/en/stable/tools.html#serial.tools.list_ports.ListPortInfo). These fields identify an adapter. Only the operator can confirm the attached instrument. Enumerating ports performs no serial probes. A fresh list containing multiple ports requires a selection.

The [Environics programming guide, pp. 22–23](https://www.environics.com/wp-content/uploads/2020/07/robd2-programming-and-technical-guide-rev-5.pdf) agrees with the [6202-1 communication specification](<ROBD2 (6202-1) - Remote Communications.md>) on the two status bits. Their polarities differ.

| Request | Reply `0` | Reply `1` |
| --- | --- | --- |
| `GET STATUS` | Instrument reports ready | Instrument reports not ready |
| `GET O2 STATUS` | 100% O₂ source pressure low | 100% O₂ source pressure OK |

The bench check reads `GET INFO` and both flags sequentially with the same serial lock. The identity string stays intact because the specification does not prescribe field separators. A complete device error is reported for its own query. A partial reply stops the sequence and releases the link. Unknown flags remain unknown. Round-trip time is measured at the workstation. This snapshot does not continuously monitor the flags or establish safety for use. Follow the [manufacturer's operator guide](https://www.environics.com/wp-content/uploads/2021/04/ROBD2-Users-Guide-Rev8.pdf) for the particular unit.

The batch check is unavailable while recording to avoid delaying scheduled reads. It creates no telemetry rows. The most recent check on this connection is included in subsequent device session metadata. It may contain an instrument serial number. The optional validation sequence adds measurements from up to 30 recent samples and an integrity check with a rolled-back test write. These observations are available for JSON export.

The communication specification places `GET MASKFLOW` and `GET O2FAILFLOW` under configuration commands. The recorder allows these two queries only with a fresh idle reading. It blocks them during a program or flight simulator tracking.

Program readback constructs `PROG n NAME ?` and `PROG n s ?` from strict integers. Slots are 1–20, steps 1–98 and the final END is implicit. Each read checks the connection token, recording state and current idle sample. The poller can run between reads. The operator confirms time units according to the [programming addendum](<ROBD2 (6202-1) - Programming Addendum.md>) and instrument panel. A local profile starts from zero feet and uses the absolute change in feet divided by the rate, or the specified hold duration. A timing overlay is an exploratory comparison only.

## Sample contract

The [technical guide, Rev 8](<ROBD2 - Programming and Technical Guide - Rev 8.md>) and the remote communications examples define the field order. The CSV also contains source, session name, sequence, acquisition UTC, relative seconds, marker timestamps and labels, and the original reply without its terminator. Spreadsheet formula prefixes in text are escaped. The raw field is preserved for accepted samples even when a channel is unavailable.

| Device field | Web / CSV interpretation |
| --- | --- |
| Clock | Preserve the unzoned instrument clock. Accept the guide's hyphenated time and the examples' colon form. |
| Program | 1–20, 99 for flight simulator tracking, 0 for idle |
| Current and final altitude | Feet, unavailable when idle |
| O₂ concentration | Percent in the breathing loop |
| Breathing loop pressure | Inches of water, with signed values preserved |
| Elapsed and remaining | Step seconds, unavailable when idle |
| SpO₂ and pulse | Percent and beats/minute. Missing or zero readings and values outside the sensor ranges become blank. |

The interface does not clip readings to a preferred physiological range. For example, a reported 49% is retained. The display flags SpO₂ below 90%, pulse outside 40–120 bpm and altitude at or above 25,000 ft. These are inherited display conventions, not validated medical alarm limits. Confirm the operating mode at the instrument. A numeric oximeter field alone does not prove probe quality or Pilot Test mode.

## Profile Studio and training review

See [device constraints, unit interpretation and timing](profile-studio.md) for the readback model, event timing rules, optional LSL mappings, research sources and limitations. The recorder stores an immutable start snapshot separately from editable debrief fields. New marker timing fields are nullable so an older backup can be recovered without fabricating timing data.

## Recording and failure handling

The main SQLCipher connection serializes writes to the local database. Each accepted recorded sample and its serial response commit together before publication. Failed replies retain their available bytes separately. A recovered open session ends at its last committed sample. Session details page through 1,000 rows at a time. The browser assembles the full saved session for charting and export, so available browser memory limits very long reviews. The acquisition buffer holds 901 samples, about 30 minutes. The trace buffer holds 500 exchanges. A serial trace JSON import accepts up to 50,000 frames and 24 MiB. It processes the captured responses with an in-memory serial substitute and the same command allowlist and parsers.

For a single instrument at half a sample per second, short serialized transactions are sufficient. The service uses the default SQLite journal. [SQLite's concurrency notes](https://www.sqlite.org/wal.html) describe the multi-reader tradeoff of WAL and the constraints on network filesystems. Keep the database on local disk. No cloud database or background upload is required.

The browser and API share the same origin. API requests require a custom header, cross-site browser requests are rejected, and allowed hosts are limited to localhost and 127.0.0.1. These measures protect against unrelated browser origins. They do not prevent a local process from accessing the service.

## Storage and synchronization

The local store uses the [SQLCipher API](https://www.zetetic.net/sqlcipher/sqlcipher-api/) and a random 256-bit key. [Windows DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) protects the key for the user. Other systems enforce owner-only permissions. A plain legacy database is exported to an encrypted sibling, checked for integrity and row counts and replaced only after successful verification. Conversion cannot erase copies already present in OS backups or guarantee physical erasure of old disk blocks. Protect the full disk.

The [online backup API](https://sqlite.org/backup.html) copies the live store on a separate connection. A worker coalesces pending requests, verifies cipher integrity, database integrity and foreign keys before rotating five snapshots. A failed snapshot leaves the recording intact and raises a dashboard warning. Recovery in the UI merges only missing IDs with the instrument disconnected. The [offline procedure](../windows/README.md#offline-recovery) requires exclusive use of the service port before replacing a damaged store. Retain the profile and key.

LSL inputs use [local clock correction](https://labstreaminglayer.readthedocs.io/info/time_synchronization.html). Each inlet measures the difference between the local monotonic LSL clock and workstation UTC at startup and refreshes the remote-to-local correction approximately every five seconds. The estimated UTC time is the remote timestamp plus correction plus that initial clock difference. Retain both the remote timestamp and correction for analysis. No drift fitting, hardware synchronization or resampling is performed. A repeated or reversed ROBD2 acquisition time disables cross-source alignment. Replay preserves sample order using a flagged two-second placeholder in those intervals.

Discovery is opt-in, lasts 1.25 seconds and considers at most 64 results. An opaque selection expires after 120 seconds. Up to four inputs are accepted, each with up to 64 numeric or four text channels, at most 2,048 Hz and at most 32,768 values per second per input. Rates of zero represent irregular events. Each inlet reads chunks of up to 128 samples into a shared bounded queue of 256 chunks. A local overflow increments a drop counter. Network losses outside the recorder cannot be counted reliably. The channel preview accepts 300,000 rows. Use XDF for longer captures. Test sustained rates with your sources and disk before relying on the data.

The [XDF 1.0 format](https://github.com/sccn/xdf/wiki/Specifications) export uses explicit UTC epoch seconds with corrections already applied. Nominal rates are zero to preserve irregular intervals and gaps. The original nominal rate is in the stream description. Telemetry uses doubles with NaN for missing values. Events carry label and kind. Every LSL input has a companion timing stream. The server streams pages and holds a deletion guard for the request. Browser download and review capacity still depend on local resources. The test suite reopens the results with [pyxdf](https://github.com/xdf-modules/pyxdf).

## Display decisions

- Following [measurement guidance on gaps and missing values](https://www.ics-schneider.de/luecken-in-zeitreihen-behandeln-fehlenden-messwert-nullwert-und-interpolierten-wert-sauber-unterscheiden?lang=en), the timing review counts breaks between adjacent accepted samples separately from missing channel values. Each pair is counted once, prioritizing non-increasing UTC, a sequence jump, then intervals longer than 3.5 seconds. The cutoff is the existing chart convention for a nominal two-second poll. It cannot identify the cause or number of missed device readings. The longest interval is the largest positive difference. Oximeter pairs count rows with both channels populated. They do not indicate probe quality.
- Saved-session reports use a [print media stylesheet](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Media_queries/Printing) and the local browser's print dialog. Six independently scaled traces use sample order, preserving breaks without interpolating. Only the selected recording is printed, regardless of any concurrently displayed live session.
- The [W3C guidance for auto-updating content](https://www.w3.org/WAI/WCAG21/Understanding/pause-stop-hide.html) informed the display pause control. The recording status and current warnings stay visible during review.
- The [US Web Design System visualization guidance](https://designsystem.digital.gov/components/data-visualizations/) informed the underlying table, summaries, keyboard inspection and individually selectable signals.
- The [Grafana time series reference](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/visualizations/time-series/) describes gaps and thresholds. A missing field, skipped sequence, non-increasing time or interval above 3.5 seconds breaks the trace. Data is neither smoothed nor interpolated in the monitor.
- Histogram bins span the observed range. A constant channel uses one bin. CV uses population standard deviation divided by the absolute mean and is undefined at zero mean.

## Calculation assumptions

Appendix H of the technical guide gives separate air and nitrogen flow rates at discrete altitudes between 0 and 34,000 feet. The planning tools linearly interpolate adjacent rows, multiply by the constant-altitude duration and convert liters to m³. Recovery oxygen flow and duration are separate inputs. Capacity is the minimum whole-session count over the gases actually used. The estimates do not include startup, losses or transitions. Reference ventilation is interpolated tidal volume times respiratory rate. Actual consumption requires measurement.

The physiology tab applies the [simplified alveolar gas equation](https://www.openanesthesia.org/keywords/gas-equations/) to room air, using the selected PaCO₂, water vapor pressure of 47 mmHg and respiratory quotient of 0.8. It assumes a 5 mmHg alveolar to arterial gradient and uses [Severinghaus equation 1](https://pubmed.ncbi.nlm.nih.gov/35496/) for a standard dissociation curve. Nonpositive model pressures have no derived saturation. Fixed PaCO₂ does not model the ventilatory response to altitude. The old heuristic heart-rate projection was removed. These estimates never replace instrument readings or change any hardware setting.

## Before use with a physical unit

Tests use the manual examples, fake replies and a POSIX virtual serial link. Physical hardware, adapter behavior and firmware variants remain unverified. On a supervised bench with no participant connected, a qualified operator should compare all fields against the instrument and its mode, verify pressure units and ADC channel assignment for the installed revision, check probe loss and cable interruption, and compare a saved export with the original serial log. Retain the instrument's independent alarms and standard operating procedures.
