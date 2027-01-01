"""Update the calculator subtree from a reviewed local Firebird release.

This never reads user folders, clones the upstream checkout or fetches a ROM.
Only published source members, the built-in runtime and test fixtures qualify.
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import subprocess
import tarfile

repo = Path(__file__).resolve().parents[1]
target = repo / 'calculator'
pin = repo / 'calculator-release.json'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('build', type=Path, help='Firebird project containing a completed npm run release')
args = parser.parse_args()
build = args.build.resolve()
archive = build / 'dist/firebird-source.tar.gz'
files = {}
digest = lambda data: hashlib.sha256(data).hexdigest()


def include(name, data, mode=0o644):
    if not re.fullmatch(r'[A-Za-z0-9._/+ -]+', name) or any(part in ('', '.', '..', '.git') for part in name.split('/')):
        raise ValueError('Unexpected path ' + name)
    if name in files or len(data) > 4194304:
        raise ValueError('Unexpected size or duplicate ' + name)
    if re.search(rb'/Use' rb'rs/|PRIVATE ' rb'KEY-----|gh[pousr]_[A-Za-z0-9]{30,}', data):
        raise ValueError('Review possible personal data in ' + name)
    files[name] = data, mode


with tarfile.open(archive, 'r:gz') as release:
    for item in release:
        if not item.isfile() or not 0 <= item.size <= 4194304 or len(files) >= 900:
            raise ValueError('Invalid source archive member ' + item.name)
        if re.search(r'\.(?:tcc2?|tco2?|tct2?|tns|zip|bin|rom|img|dmg|pkg|jar|wasm|key|pem|exe|app)$', item.name, re.I):
            raise ValueError('Unexpected binary in source archive ' + item.name)
        data = release.extractfile(item).read()
        local = build / item.name
        if local.is_symlink() or not local.is_file() or local.read_bytes() != data:
            raise ValueError('Rebuild before synchronizing ' + item.name)
        include(item.name, data, 0o755 if item.mode & 0o111 or item.name == 'build-wasm.sh' else 0o644)

# These binaries are generated from the included open-source code. The
# native OS updates, Boot1, personal saves and package importer are inputs
# supplied separately by the person using the app and are never collected.
runtime = ('web/runtime/firebird.wasm', 'web/runtime/firebird.js', 'web/runtime/calculator.bin',
           'tests/fixtures/receiver.bin', 'tests/fixtures/touchpad.bin')
for name in runtime:
    compiled = build / name
    if not compiled.is_file() or compiled.is_symlink():
        raise ValueError('Missing built-in artifact ' + name)
    data = compiled.read_bytes()
    if name.startswith('web/runtime/') and data != (build / 'dist' / name[4:]).read_bytes():
        raise ValueError('Runtime mismatch ' + name)
    include(name, data)
for name in ('LICENSE', 'scripts/build.mjs', 'scripts/portable.mjs', 'firmware/calculator.c',
             'source/browser/bridge.cpp', 'web/index.html', 'tests/fixtures/display.S', 'tests/fixtures/receiver.c'):
    if name not in files:
        raise ValueError('Missing corresponding source ' + name)
if target.is_symlink() or pin.is_symlink():
    raise ValueError('Unexpected symbolic link')
status = subprocess.check_output(['git', 'status', '--porcelain', '--', 'calculator', pin.name], cwd=repo)
if status:
    raise ValueError('Commit or move local calculator edits before updating.')
existing = set(subprocess.check_output(['git', 'ls-files', '-z', '--', 'calculator'], cwd=repo)
               .decode().rstrip('\0').split('\0')) - {''}
for name in files:
    path = target / name
    if path.is_symlink() or any(p.is_symlink() for p in path.parents if p != repo and repo in p.parents):
        raise ValueError('Unexpected symbolic link in ' + name)
    if path.exists() and 'calculator/' + name not in existing:
        raise ValueError('Move untracked file ' + name + ' before updating.')
for name, (data, mode) in files.items():
    path = target / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    path.chmod(mode)
# Only retire files in the reviewed subtree that git already knows about.
for old in sorted(existing - {'calculator/' + name for name in files}):
    (repo / old).unlink()
release = {
    'name': 'Firebird Calculator',
    'version': json.loads(files['package.json'][0])['version'],
    'source': 'https://jujharaujla.github.io/firebird-calculator/firebird-source.tar.gz',
    'archiveSha256': digest(archive.read_bytes()),
    'files': {name: digest(files[name][0]) for name in sorted(files)},
}
pin.write_text(json.dumps(release, indent=2) + '\n')
print('Synchronized', len(files), 'files from', release['name'], release['version'])
