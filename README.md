# ROBD2 Diagnostic Interface

A modern, intuitive graphical user interface for the ROBD2 device, designed for aerospace physiology training and research.

**Portable workstation preview** · [English guide](docs/workstation.md) · [Guía en español](docs/workstation-es.md) · [Windows x64](windows/README.md)

**Windows x64 preview 4.1** · [Standalone executable](https://github.com/strikerdlm/ROBD2_GUI/releases/download/v4.1.0-preview.1/ROBD2.exe) · [ZIP with both quick-start guides](https://github.com/strikerdlm/ROBD2_GUI/releases/download/v4.1.0-preview.1/ROBD2-Windows-x64.zip) · [Release and checksums](https://github.com/strikerdlm/ROBD2_GUI/releases/tag/v4.1.0-preview.1)

Choose **English** or **Español** in the launcher or dashboard. Open **Programs → Explore example** to try the bilingual Profile Studio without hardware. Select a segment, preview a change, or compare two sets of units. For a simulated debrief, open **Sessions → Explore replay**. The portable workstation only reads the instrument. Use this unsigned preview on a supervised bench without a participant.

![Profile Studio with a synthetic program and a highlighted jump](docs/profile-studio-en.png)

## ⚠️ Important Notice

This software is **EXPERIMENTAL** and should only be used in controlled environments under the supervision of trained medical professionals or experts in ROBD devices for aerospace physiology training. This software is not intended for clinical use or any other settings without proper medical supervision.

## About

The ROBD2 Diagnostic Interface is a comprehensive tool for monitoring, calibrating, and analyzing data from ROBD2 devices. It provides real-time visualization of critical parameters, advanced gas calculations, data logging capabilities, and diagnostic tools for aerospace physiology training.

### Author
**Diego Malpica MD**
- Aerospace Medicine
- Aerospace Physiology Instructor
- Aerospace Scientific Department
- Aerospace Medicine Directorate
- Colombian Aerospace Force

Initial work - [strikerdlm](https://github.com/strikerdlm)

## Portable workstation

**New in source builds** · Select the headphones or press **?** for the [offline audio guide](docs/workstation.md#audio-guide) or [guía de audio](docs/workstation-es.md#guía-de-audio). The guide includes 66 US English and 63 Colombian Spanish recordings. Three lessons offer English audio with Spanish text. The linked 4.1 preview predates the guide.

- Edit and version profiles, compare against idle readback, print a front-panel worksheet and freeze a revision with a recording.
- Review individual signals, press and receipt timestamps, optional research tasks, guided debrief notes and repeat-session context. Instructor cues stay local.
- See the [technical notes](docs/web-recorder.md) for the read-only command set, data limits, storage and tests.

## Legacy applications

The following desktop features and dependencies describe the separate legacy interfaces. The portable workstation performs read-only checks and records calibration observations.

### Core Functionality
- Real-time data visualization with customizable time scales and auto-scaling
- Advanced gas calculations with altitude compensation
- Comprehensive data logging and export capabilities
- Multi-step device calibration with validation
- Performance monitoring and analysis tools
- Interactive diagnostic command interface

### User Interface
- Modern, intuitive tabbed interface
- Professional results display with color-coded messages
- Customizable layout with resizable panels
- Dark mode support for reduced eye strain
- Mouse wheel scrolling support for all scrollable windows

### Training Support
- Pre-flight, during training, and post-training checklists
- Support for both English and Spanish training scripts
- Real-time script viewer with progress tracking
- Integrated training session management
- Automatic data validation and range checking

### Data Management
- CSV data export with timestamps and metadata
- Automatic backup of session data
- Data filtering and validation
- Session summary reports
- Historical data analysis tools

## Python GUI Requirements

### Software Requirements
- Python 3.8 or higher
- Windows 10 or higher

### Required Python Packages
```
pyserial>=3.5
rich>=13.0.0
matplotlib>=3.7.0
numpy>=1.24.0
```

## Web monitor and session recorder

![ROBD2 live monitor with synthetic data](docs/web-monitor.webp)

The web monitor reads the ROBD2 over RS-232 from a local Python service. The workstation adds marker-aligned comparisons, instructor shortcuts, an optional second display, a serial trace emulator, program readback, service history and local encrypted recording. With permission, capture Lab Streaming Layer inputs for XDF export or align a local video and flight log during review. The legacy Python GUIs remain separate.

### Test on Windows without installing Python or Node.js

If you have the portable package, extract it and double-click **ROBD2.exe** on Windows 10 or 11 x64. The launcher opens the local dashboard in your default browser. Leave it running while recording. See the [Windows quick start, verification and build steps](windows/README.md).

**Before upgrading**, close the previous version and keep a protected copy of `%USERPROFILE%\.robd2`. Export any local draft you want to preserve. The first launch after 3.1 converts the database to SQLCipher. Version 4.1 adds event timing fields. Retain the original Windows profile and key file. A 3.1 executable cannot read the encrypted store.

On a supervised bench with no participant attached, choose **Connection**, select the ROBD2 serial port and click **Connect**. Open **Diagnostics → Run check** for an identity and status snapshot. Confirm the readings on the instrument. Saved sessions include a timing review, printable report and CSV export.

### Run the web recorder from source

Use Python 3.12 and Node.js 24 LTS. From the repository root in an activated virtual environment, run

```sh
python -m pip install -r requirements-web.txt
cd frontend
npm ci
npm run build
cd ..
python -m robd2_web
```

Open [the workstation](http://127.0.0.1:8765/), select **Connection** and choose the instrument's serial port. The service binds to loopback only. Use **Start recording** to capture data and **Stop & save** to finish. Review and export the complete recording under **Sessions**.

### Explore the simulator

```sh
cd frontend
npm ci
npm run dev
```

Open [the simulator](http://localhost:3000/). This standalone preview uses synthetic readings and browser storage. It has no access to serial devices.

See the [web setup and operating guide](frontend/README.md) and the [protocol, calculation assumptions and verification limits](docs/web-recorder.md). The existing Python desktop instructions follow.

## Python GUI Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/strikerdlm/ROBD2_GUI.git
   cd ROBD2_GUI
   ```

2. Install required packages:
   ```bash
   pip install -r requirements.txt
   ```

3. Run the application:
   ```bash
   python robd2_gui.py
   ```

## Python GUI Quick Start Guide

1. Connect your ROBD2 device to a USB port
2. Launch the application
3. In the Connection tab:
   - Select the appropriate COM port
   - Choose your device ID
   - Click "Connect"
4. Use the Dashboard tab for real-time monitoring
5. Use the Calibration tab for device setup
6. Export data using the Export button when monitoring is complete

## Python GUI Data Validation

The software implements comprehensive data validation:
- SpO2: 50-100%
- O2 Concentration: 0-100%
- Pulse Rate: 20-220 bpm
- Altitude: 0-35,000 ft
- Temperature: 15-35°C

## License

Copyright © 2024 Diego Malpica MD. All rights reserved.

This software is proprietary and confidential. Unauthorized copying, modification, distribution, or use of this software is strictly prohibited.

## Disclaimer

This software is provided "as is" without any warranties, express or implied. The authors and developers are not responsible for any damages or injuries that may occur from the use of this software.

## Support

For technical support, bug reports, or feature requests, please contact:
- Email: dlmalpicah@unal.edu.co
- GitHub Issues: [ROBD2_GUI Issues](https://github.com/strikerdlm/ROBD2_GUI/issues)

## Acknowledgments

- Aerospace physiology research community
- ROBD2 device development team
- Beta testers and contributors
- Colombian Aerospace Force
