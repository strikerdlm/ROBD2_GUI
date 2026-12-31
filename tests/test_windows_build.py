"""Cross-platform policy checks for the standalone build; CI runs the real EXE."""

import json
import subprocess
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

import pytest

from robd2_web import __version__

# The separate legacy desktop app owns the top-level windows.py module.
spec = spec_from_file_location("portable_build", Path(__file__).parents[1] / "windows" / "build.py")
build = module_from_spec(spec)
spec.loader.exec_module(build)


def test_version_and_licenses():
    assert json.loads((build.FRONTEND / "package.json").read_text())["version"] == __version__
    assert (build.WINDOWS / "version.txt").read_text().count(f'"{__version__}"') == 2
    assert "ZETETIC LLC" in (build.WINDOWS / "SQLCipher-LICENSE.txt").read_text()
    for name in ("Quick-start.txt", "Inicio-rapido.txt"):
        guide = (build.WINDOWS / name).read_text(encoding="utf-8")
        assert "sessions.sqlite3.key" in guide and "ROBD2.exe" in guide


def test_signing_fails_closed_and_verifies_timestamp(monkeypatch):
    exe = Path("ROBD2.exe")
    thumbprint = "ab" * 20
    calls = []
    monkeypatch.setattr(build.shutil, "which", lambda _: None)
    with pytest.raises(SystemExit, match="unavailable"):
        build.sign(exe, thumbprint)
    monkeypatch.setattr(build.shutil, "which", lambda _: "signtool.exe")
    with pytest.raises(SystemExit, match="thumbprint"):
        build.sign(exe, "bad")
    monkeypatch.setattr(build.subprocess, "run", lambda args, check: calls.append((args, check)))
    build.sign(exe, thumbprint)
    assert calls[0][0][1:6] == ["sign", "/sha1", thumbprint, "/fd", "SHA256"]
    assert calls[0][0][-3:] == ["/td", "SHA256", exe]
    assert calls[1][0][1:] == ["verify", "/pa", "/all", "/tw", exe]
    assert all(check for _, check in calls)

    def fail(args, **kwargs):
        if "verify" in args:
            raise subprocess.CalledProcessError(1, args)
    monkeypatch.setattr(build.subprocess, "run", fail)
    with pytest.raises(subprocess.CalledProcessError):
        build.sign(exe, thumbprint)


def test_msvc_files_are_required_for_clean_pc(monkeypatch, tmp_path):
    for name in ("ProgramFiles", "ProgramFiles(x86)"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("VCToolsRedistDir", str(tmp_path))
    folder = tmp_path / "x64" / "Microsoft.VC143.CRT"
    folder.mkdir(parents=True)
    for name in ["msvcp140.dll", "vcruntime140.dll"]:
        (folder / name).touch()
    with pytest.raises(SystemExit, match="MSVC"):
        build.runtime_binaries()
    (folder / "vcruntime140_1.dll").touch()
    assert build.runtime_binaries().count("--add-binary") == 3


def test_packaged_narration_matches_source_in_both_languages(monkeypatch, tmp_path):
    monkeypatch.setattr(build, "FRONTEND", tmp_path)
    for locale in ("en-US", "es-CO"):
        path = tmp_path / "public" / "guide" / locale / "monitor.mp3"
        path.parent.mkdir(parents=True)
        path.write_bytes(locale.encode())

    class Archive:
        toc = {r"frontend\dist\guide\en-US\monitor.mp3": b"en-US", "unrelated": b""}

        def extract(self, member):
            return self.toc[member]

    archive = Archive()
    with pytest.raises(SystemExit, match="does not match"):
        build.verify_narration(archive)
    archive.toc["frontend/dist/guide/es-CO/monitor.mp3"] = b"en-US"
    with pytest.raises(SystemExit, match="Damaged narration"):
        build.verify_narration(archive)
    archive.toc["frontend/dist/guide/es-CO/monitor.mp3"] = b"es-CO"
    build.verify_narration(archive)
