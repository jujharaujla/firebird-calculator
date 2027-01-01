#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! emcc --version 2>/dev/null | head -n 1 | grep -q '4\.0\.7'; then
  echo 'Activate Emscripten 4.0.7 before building.' >&2
  exit 2
fi
if ! arm-none-eabi-gcc -dumpfullversion | grep -q '^14\.2\.1$'; then
  echo 'Add Arm GNU Toolchain 14.2.Rel1 to PATH before building.' >&2
  exit 2
fi
make -C source/browser -j "${JOBS:-4}"
make -C firmware
chmod 644 web/runtime/firebird.wasm web/runtime/calculator.bin
