"""Build and smoke-test one portable Windows x64 recorder. Run from the repo root."""

import argparse
import hashlib
import json
import os
import re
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
                (WINDOWS / "notices.txt").read_text(encoding="utf-8"),
                (WINDOWS / "SQLCipher-LICENSE.txt").read_text(encoding="utf-8")]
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
    requirements = [WINDOWS / "requirements.txt", ROOT / "requirements-web.txt"]
    for requirement in (line.strip() for path in requirements for line in path.read_text().splitlines()):
        if "==" not in requirement:
            continue
        dist = distribution(requirement.split("==")[0])
        sections.append(f"{dist.name} {dist.version}")
        for file in dist.files or []:
            if (file.name.lower().startswith(("license", "copying", "notice", "liblsl-license"))
                    and ".dist-info/" in str(file)):
                sections.append(file.read_text(encoding="utf-8"))
    modules = FRONTEND / "node_modules"
    dependencies = json.loads((FRONTEND / "package.json").read_text(encoding="utf-8"))["dependencies"]
    for name in sorted(set(dependencies) | {"scheduler", "@babel/runtime", "use-sync-external-store", "void-elements"}):
        module = modules / name
        version = json.loads((module / "package.json").read_text(encoding="utf-8"))["version"]
        license_file = next(p for p in module.iterdir() if p.stem.upper() in {"LICENSE", "LICENCE"})
        sections.extend([f"{name} {version}", license_file.read_text(encoding="utf-8")])
    return "\n\n".join(sections)


def runtime_binaries():
    """Use the installed x64 VS redistributable for the native LSL dependency."""
    # Python ships vcruntime, but not necessarily msvcp. A plain Windows
    # installation may not have either, even if the CI machine has both.
    roots = []
    if os.getenv("VCToolsRedistDir"):
        roots.append(Path(os.environ["VCToolsRedistDir"]))
    for var in ("ProgramFiles", "ProgramFiles(x86)"):
        if os.getenv(var):
            base = Path(os.environ[var]) / "Microsoft Visual Studio"
            roots.extend(sorted(base.glob("*/*/VC/Redist/MSVC/14.*"), reverse=True))
    names = ["msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"]
    for root in roots:
        for folder in root.glob("x64/Microsoft.VC*.CRT"):
            if all((folder / name).is_file() for name in names):
                return [arg for name in names for arg in ("--add-binary", f"{folder / name}:.")]
    raise SystemExit("Install the Visual Studio x64 MSVC redistributable files or set VCToolsRedistDir.")


def sign(exe: Path, thumbprint: str):
    """Sign using a publisher certificate already in the builder's personal store."""
    if not re.fullmatch("[0-9a-fA-F]{40}", thumbprint):
        raise SystemExit("Supply the 40 hex digit certificate thumbprint.")
    tool = shutil.which("signtool.exe")
    if not tool:
        raise SystemExit("Signing requested but the Windows SDK SignTool is unavailable.")
    # /sha1 identifies the certificate. Both the file digest and timestamp use SHA-256.
    subprocess.run([tool, "sign", "/sha1", thumbprint, "/fd", "SHA256", "/tr",
                    "https://timestamp.digicert.com", "/td", "SHA256", exe], check=True)
    subprocess.run([tool, "verify", "/pa", "/all", "/tw", exe], check=True)


def verify_narration(bundle):
    """Compare every recording in the EXE with its source, including locale paths."""
    sources = FRONTEND / "public" / "guide"
    expected = {path.relative_to(sources).as_posix(): path for path in sources.rglob("*.mp3")}
    prefix = "frontend/dist/guide/"
    packaged = {key[len(prefix):]: member for member in bundle.toc
                if (key := member.replace("\\", "/")).startswith(prefix)}
    if not expected or expected.keys() != packaged.keys():
        raise SystemExit("The packaged audio guide does not match the source files.")
    for name, path in expected.items():
        if bundle.extract(packaged[name]) != path.read_bytes():
            raise SystemExit(f"Damaged narration in Windows bundle: {name}")


def build():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prebuilt-frontend", action="store_true")
    parser.add_argument("--sign-thumbprint", help="Sign with the Windows user store and verify before packaging")
    args = parser.parse_args()
    if sysconfig.get_platform() != "win-amd64" or sys.version_info[:2] != (3, 14):
        raise SystemExit("Use Windows x64 CPython 3.14 with Tcl/Tk.")
    os.chdir(ROOT)
    if not args.prebuilt_frontend:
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
        "--collect-binaries", "pylsl", *runtime_binaries(),
        "--exclude-module", "serial.tools.list_ports_osx", "--exclude-module", "setuptools",
        ROOT / "robd2_web" / "desktop.py",
    ], check=True)
    exe = OUTPUT / "ROBD2.exe"
    from PyInstaller.archive.readers import CArchiveReader
    bundle = CArchiveReader(str(exe))
    verify_narration(bundle)
    contents = {Path(member).name.lower() for member in bundle.toc}
    required = {"lsl.dll", "msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll"}
    if required - contents:
        raise SystemExit("Missing portable libraries: " + ", ".join(sorted(required - contents)))
    if args.sign_thumbprint is not None:
        sign(exe, args.sign_thumbprint)
    # Use a different working directory. The bundle must find its own assets.
    subprocess.run([exe, "--self-test"], cwd=OUTPUT, check=True, timeout=120)
    checksum = OUTPUT / "ROBD2.exe.sha256"
    checksum.write_text(f"{hashlib.sha256(exe.read_bytes()).hexdigest()}  {exe.name}\n", encoding="ascii")
    archive = OUTPUT / "ROBD2-Windows-x64.zip"
    with ZipFile(archive, "w", ZIP_DEFLATED) as bundle:
        for path in (exe, checksum, WINDOWS / "Quick-start.txt", WINDOWS / "Inicio-rapido.txt", licenses):
            bundle.write(path, path.name)
    (OUTPUT / (archive.name + ".sha256")).write_text(
        f"{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n", encoding="ascii")
    print("Passed portable smoke test.", exe, checksum.read_text(), archive, sep="\n")


if __name__ == "__main__":
    build()
