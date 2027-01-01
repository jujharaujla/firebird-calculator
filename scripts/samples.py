"""Build and test the two optional native game downloads with the Ndless SDK.

Run with the SDK tools and Arm toolchain on PATH, Unicorn and pyelftools
installed and the original SDK git checkout given as the first argument.
The second (optional) argument is the calculator source root.
"""
import hashlib
from pathlib import Path
import re
import subprocess
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
rev = "37d61aa22762171ffc9b0abf2565f13d09aec70f"
if len(sys.argv) not in (2, 3):
    raise SystemExit("Usage: python3 scripts/samples.py path/to/Ndless [path/to/calculator]")
sdk = Path(sys.argv[1]).resolve()
calc = Path(sys.argv[2]).resolve() if len(sys.argv) == 3 else root / "calculator"
src = calc / "firmware/samples"
out = root / "firebird-samples.zip"
files = {}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=sdk)


def add(path, data):
    if path in files or ".." in path.split("/") or not re.fullmatch(r"[\w./-]+", path):
        raise ValueError("Review path " + path)
    if re.search(rb"/Use" rb"rs/|PRIVATE " rb"KEY-----|gh[pousr]_[A-Za-z0-9]{30,}", data):
        raise ValueError("Unexpected private content in " + path)
    files[path] = data


if git("rev-parse", "HEAD").decode().strip() != rev:
    raise ValueError("Use the recorded SDK revision")
if Path(subprocess.check_output(["nspire-tools", "path"]).decode().strip()).resolve() != sdk / "ndless-sdk":
    raise ValueError("PATH does not select the requested SDK")
subprocess.run(["make", "-B"], check=True, cwd=src)
subprocess.run([sys.executable, "verify.py"], check=True, cwd=src)
for name in ("BeamGrove", "NumberHop"):
    add(name + ".tns", (calc / (".build/samples/" + name + ".tns")).read_bytes())
for file in ("games.c", "games.h", "handheld.c", "Makefile", "LICENSE.txt", "README.md", "verify.py"):
    add("source/" + file, (src / file).read_bytes())
for name in ("gcc-runtime", "gpl-3.0", "newlib", "libgloss"):
    add("licenses/" + name + ".txt", (calc / ("web/licenses/" + name + ".txt")).read_bytes())

# Unmodified source of the linked SDK runtime objects and their headers.
# Exclude unrelated libraries, OS installers, prebuilt programs and samples.
parts = ["Mozilla-Public-License-v1.1.html"]
for folder in ("include", "system", "libsyscalls"):
    for file in git("ls-files", "ndless-sdk/" + folder).decode().splitlines():
        if len(Path(file).parts) == 3 and not Path(file).name.startswith("."):
            parts.append(file)
for file in ("Makefile", "about.txt", "isKeyPressed.c", "sleep.c", "touchpad.c", "lcd_blit.cpp",
             "_is_touchpad.c", "hwtype.c", "idle.c"):
    parts.append("ndless-sdk/libndls/" + file)
for path in parts:
    if (sdk / path).is_symlink() or not re.fullmatch(
        r"(Mozilla-Public-License-v1.1.html|ndless-sdk/(libndls|libsyscalls|include|system)/"
        r"(Makefile|ldscript|[\w.-]+\.(?:h|c|S|cpp|php|txt)))", path
    ):
        raise ValueError("Unexpected SDK file " + path)
    data = git("show", rev + ":" + path)
    if (sdk / path).read_bytes() != data:
        raise ValueError("Modified SDK file " + path)
    add("sdk/" + path, data)

add("READ-ME.txt", f"""Firebird games for an existing Ndless environment

Beam Grove and Number Hop are original logic games. Read source/README.md
for controls, compatibility, build instructions and test limitations. The
web versions run immediately without firmware or extra software.
https://jujharaujla.github.io/firebird-calculator/

The games are independent of Texas Instruments and the Ndless project.
The games do not install Ndless. This package contains no TI firmware,
ROMs or OS updates. Device compatibility has not been physically tested.

Source and notices

Our MIT-licensed game code is in source/ alongside its license. The SDK
runtime portions of these executables are available in source form in
sdk/ under the Mozilla Public License version 1.1, with per-file notices
and exceptions as indicated there. See sdk/Mozilla-Public-License-v1.1.html.
The library code is unmodified. Thanks to the Ndless developers, including
Olivier Armand and Fabian Vogt. Find the upstream SDK and build tools at
https://github.com/ndless-nspire/Ndless/tree/{rev}/ndless-sdk

Arm GNU Toolchain runtime notices and licenses are in licenses/.
There is no warranty. Back up your work. Use only as authorized.
""".encode())
add("SHA256SUMS.txt", "".join(f"{hashlib.sha256(data).hexdigest()}  {path}\n"
                             for path, data in sorted(files.items())).encode())
with zipfile.ZipFile(out.with_suffix(".tmp"), "w") as archive:
    for path, data in sorted(files.items()):
        info = zipfile.ZipInfo("Firebird-Games/" + path, date_time=(2026, 1, 1, 0, 0, 0))
        info.external_attr = 0o100644 << 16
        archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
out.with_suffix(".tmp").replace(out)
print(f"{out.name} · {len(files)} files · {out.stat().st_size:,} bytes")
