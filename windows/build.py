"""Build and smoke-test one portable Windows x64 recorder. Run from the repo root."""

import hashlib
import json
import os
import shutil
import subprocess
import sys
import sysconfig
from importlib.metadata import distribution
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

WINDOWS = Path(__file__).resolve().parent
ROOT = WINDOWS.parent
FRONTEND = ROOT / "frontend"
OUTPUT = ROOT / "dist"
WORK = ROOT / "build" / "windows"


def notices():
    sections = [(ROOT / "LICENSE").read_text(encoding="utf-8"),
                (WINDOWS / "notices.txt").read_text(encoding="utf-8")]
    runtime = Path(sys.base_prefix)
    sections.extend([f"Python {sys.version}", (runtime / "LICENSE.txt").read_text(encoding="utf-8")])
    for package in sorted((runtime / "tcl").glob("lib*.zip")):
        with ZipFile(package) as archive:
            for name in archive.namelist():
                if name.endswith("/license.terms"):
                    sections.extend([package.stem, archive.read(name).decode()])
    for path in sorted((runtime / "tcl").glob("*/license.terms")):
        sections.extend([path.parent.name, path.read_text(encoding="utf-8")])

    # Include the licenses carried in the pinned wheels. pySerial and the
    # JS parser omit a license file in their packages, see notices.txt.
    for requirement in (WINDOWS / "requirements.txt").read_text().splitlines():
        if "==" not in requirement:
            continue
        dist = distribution(requirement.split("==")[0])
        sections.append(f"{dist.name} {dist.version}")
        for file in dist.files or []:
            if file.name.lower().startswith(("license", "copying", "notice")) and ".dist-info/" in str(file):
                sections.append(file.read_text(encoding="utf-8"))
    modules = FRONTEND / "node_modules"
    dependencies = json.loads((FRONTEND / "package.json").read_text(encoding="utf-8"))["dependencies"]
    for name in sorted(set(dependencies) | {"scheduler", "@babel/runtime", "use-sync-external-store", "void-elements"}):
        module = modules / name
        version = json.loads((module / "package.json").read_text(encoding="utf-8"))["version"]
        license_file = next(p for p in module.iterdir() if p.stem.upper() in {"LICENSE", "LICENCE"})
        sections.extend([f"{name} {version}", license_file.read_text(encoding="utf-8")])
    return "\n\n".join(sections)


def build():
    if sysconfig.get_platform() != "win-amd64" or sys.version_info[:2] != (3, 14):
        raise SystemExit("Use Windows x64 CPython 3.14 with Tcl/Tk.")
    os.chdir(ROOT)
    if "--prebuilt-frontend" not in sys.argv:
        npm = shutil.which("npm.cmd")
        if not npm:
            raise SystemExit("Install Node.js 24 on the build machine.")
        for command in (["ci"], ["run", "build"]):
            subprocess.run([npm, *command], cwd=FRONTEND, check=True)
    assets = FRONTEND / "dist"
    if not (assets / "index.html").is_file():
        raise SystemExit("Missing frontend build")
    WORK.mkdir(parents=True, exist_ok=True)
    licenses = WORK / "NOTICES.txt"
    licenses.write_text(notices(), encoding="utf-8")
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--clean", "--noconfirm", "--noupx",
        "--windowed", "--onefile", "--name", "ROBD2",
        "--specpath", WORK, "--workpath", WORK, "--distpath", OUTPUT,
        "--paths", ROOT, "--icon", WINDOWS / "ROBD2.ico", "--version-file", WINDOWS / "version.txt",
        "--add-data", f"{assets}:frontend/dist", "--add-data", f"{licenses}:frontend/dist",
        "--exclude-module", "serial.tools.list_ports_osx", "--exclude-module", "setuptools",
        ROOT / "robd2_web" / "desktop.py",
    ], check=True)
    exe = OUTPUT / "ROBD2.exe"
    # Use a different working directory. The bundle must find its own assets.
    subprocess.run([exe, "--self-test"], cwd=OUTPUT, check=True, timeout=120)
    checksum = OUTPUT / "ROBD2.exe.sha256"
    checksum.write_text(f"{hashlib.sha256(exe.read_bytes()).hexdigest()}  {exe.name}\n", encoding="ascii")
    archive = OUTPUT / "ROBD2-Windows-x64.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
        for path in (exe, checksum, WINDOWS / "Quick-start.txt", licenses):
            bundle.write(path, path.name)
    print("Passed portable smoke test.", exe, checksum.read_text(), archive, sep="\n")


if __name__ == "__main__":
    build()
