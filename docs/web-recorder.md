# Web recorder design and verification

## Acquisition

The previous web demo fabricated COM port names and sensor readings. The desktop serial code queues writes separately from reads, and the Streamlit service waits a fixed 200 ms before checking for a response. That approach cannot guarantee that an interactive query receives its own reply. The new web service owns its own port. The legacy Tk and Streamlit paths are unchanged.

The [ROBD2 remote communications specification](<ROBD2 (6202-1) - Remote Communications.md>) defines the 9600 baud 8N1 interface, ASCII framing and requirement to wait for one reply before issuing another command. The bridge uses [pySerial port enumeration](https://pyserial.readthedocs.io/en/latest/tools.html#serial-tools-list-ports) and [bounded reads and writes](https://pyserial.readthedocs.io/en/stable/pyserial_api.html). Only enumerated ports and allowlisted GET requests are accepted. The app does not accept arbitrary serial strings.

One worker polls every two seconds using a monotonic clock. The worker and interactive reads share one lock. A transaction has a one-second write timeout and a one-second read timeout. Replies longer than 256 bytes or without a complete CRLF terminator fail closed. A partial frame or link error ends the connection to avoid misattributing a late reply. Three consecutive invalid complete poll replies also end it. Errors never start the simulator. A sample older than five seconds is flagged as stale.

The browser requests new rows by connection ID and sequence number. A changed ID replaces the previous buffer. The serial schedule belongs to the service, so browser refresh rate, closed tabs and background tab throttling do not govern device capture.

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

## Recording and failure handling

One SQLite connection serializes access to the local database. Each accepted recorded sample commits before it is published as current. A recovered open session ends at its last committed sample. Session details page through 1,000 rows at a time. The browser assembles the full saved session for charting and export, so available browser memory limits very long reviews. The acquisition buffer has a separate limit of 901 samples, about 30 minutes.

For a single instrument at half a sample per second, short serialized transactions are sufficient. The service uses the default SQLite journal. [SQLite's concurrency notes](https://www.sqlite.org/wal.html) describe the multi-reader tradeoff of WAL and the constraints on network filesystems. Keep the database on local disk. No cloud database or background upload is required.

The browser and API share the same origin. API requests require a custom header, cross-site browser requests are rejected, and allowed hosts are limited to localhost and 127.0.0.1. These measures protect against unrelated browser origins. They do not prevent a local process from accessing the service.

## Display decisions

- The [W3C guidance for auto-updating content](https://www.w3.org/WAI/WCAG21/Understanding/pause-stop-hide.html) informed the display pause control. The recording status and current warnings stay visible during review.
- The [US Web Design System visualization guidance](https://designsystem.digital.gov/components/data-visualizations/) informed the underlying table, summaries, keyboard inspection and individually selectable signals.
- The [Grafana time series reference](https://grafana.com/docs/grafana/latest/visualizations/panels-visualizations/visualizations/time-series/) describes gaps and thresholds. A missing field, skipped sequence, backwards time or interval above 3.5 seconds breaks the trace. Data is neither smoothed nor interpolated in the monitor.
- Histogram bins span the observed range. A constant channel uses one bin. CV uses population standard deviation divided by the absolute mean and is undefined at zero mean.

## Calculation assumptions

Appendix H of the technical guide gives separate air and nitrogen flow rates at discrete altitudes between 0 and 34,000 feet. The planning tools linearly interpolate adjacent rows, multiply by the constant-altitude duration and convert liters to m³. Recovery oxygen flow and duration are separate inputs. Capacity is the minimum whole-session count over the gases actually used. The estimates do not include startup, losses or transitions. Reference ventilation is interpolated tidal volume times respiratory rate. Actual consumption requires measurement.

The physiology tab applies the [simplified alveolar gas equation](https://www.openanesthesia.org/keywords/gas-equations/) to room air, using the selected PaCO₂, water vapor pressure of 47 mmHg and respiratory quotient of 0.8. It assumes a 5 mmHg alveolar to arterial gradient and uses [Severinghaus equation 1](https://pubmed.ncbi.nlm.nih.gov/35496/) for a standard dissociation curve. Nonpositive model pressures have no derived saturation. Fixed PaCO₂ does not model the ventilatory response to altitude. The old heuristic heart-rate projection was removed. These estimates never replace instrument readings or change any hardware setting.

## Before use with a physical unit

Tests use the manual examples, fake replies and a POSIX virtual serial link. Physical hardware, adapter behavior and firmware variants remain unverified. On a supervised bench with no participant connected, a qualified operator should compare all fields against the instrument and its mode, verify pressure units and ADC channel assignment for the installed revision, check probe loss and cable interruption, and compare a saved export with the original serial log. Retain the instrument's independent alarms and standard operating procedures.
