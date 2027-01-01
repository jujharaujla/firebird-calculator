"""Optional hardware build check. Test our own two uncompressed Zehn
builds, with an isolated ARM CPU and stub LCD, timer and buttons. No OS,
Boot1, USB access, Ndless installation or handheld is required.
"""
from pathlib import Path
import json
import subprocess
from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from unicorn.arm_const import (
    UC_ARM_REG_SP, UC_ARM_REG_PC, UC_ARM_REG_LR, UC_ARM_REG_R0, UC_ARM_REG_R1,
    UC_CPU_ARM_926,
)

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / ".build" / "samples"
END = 0xF0000
SIZE = 320 * 240 * 2
CASES = {"BeamGrove": [5, 5, 1, 5, 4, 5, 7],
         "NumberHop": [1, 2, 3, 2, 4, 7, 2, 1, 2, 1, 1, 1, 2]}


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def play(name, keys):
    # Require the exact payload from our local build and use its symbols.
    with (BUILD / (name + ".elf")).open("rb") as f:
        elf = ELFFile(f)
        linked, = [s for s in elf.iter_segments() if s["p_type"] == "PT_LOAD"]
        require(linked["p_vaddr"] == 0 and linked["p_memsz"] < END, "Unexpected link map")
        funcs = {s.name: s["st_value"] for s in elf.get_section_by_name(".symtab").iter_symbols()}
        data = linked.data()
    tns = (BUILD / (name + ".tns")).read_bytes()
    require(tns.startswith(b"Zehn\x01\x00\x00\x00") and tns.count(data) == 1, "Package mismatch")
    begin = tns.index(data)
    cpu = Uc(UC_ARCH_ARM, UC_MODE_ARM)
    cpu.ctl_set_cpu_model(UC_CPU_ARM_926)
    cpu.mem_map(0, 0x100000)
    cpu.mem_write(0, tns[begin:begin + len(data)])
    cpu.reg_write(UC_ARM_REG_SP, 0x100000)
    cpu.reg_write(UC_ARM_REG_LR, END)
    buttons = [0] + [b for k in keys for b in (k, k, 0)]
    frames, modes = [], []

    def sdk(uc, address, size, fn):
        arg = uc.reg_read(UC_ARM_REG_R0)
        result = 0
        if fn == "lcd_blit":
            require(arg == funcs["game_screen"] and uc.reg_read(UC_ARM_REG_R1) == 0, "Wrong LCD")
            frames.append(bytes(uc.mem_read(arg, SIZE)))
        elif fn == "lcd_init":
            modes.append(arg)
            result = 1
        elif fn == "isKeyPressed":     # Esc in main, when the trace ends
            result = int(not buttons)
        elif fn == "button":
            result = buttons.pop(0)
        elif fn == "msleep":
            require(arg == 25, "Unexpected clock interval")
        uc.reg_write(UC_ARM_REG_R0, result)
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    for fn in ("lcd_init", "lcd_blit", "button", "isKeyPressed", "msleep"):
        cpu.hook_add(UC_HOOK_CODE, sdk, fn, funcs[fn], funcs[fn])
    cpu.emu_start(funcs["main"], END, timeout=15000000, count=40000000)
    require(cpu.reg_read(UC_ARM_REG_PC) == END and cpu.reg_read(UC_ARM_REG_R0) == 0, "Exit")
    require(modes == [0, 0xffffffff] and len(frames) == len(keys) + 1, "Screen lifecycle")
    return frames


def browser(title, keys):
    # Firebird runs our ROM on its own ARM926 CPU. Undo 565 to RGBA expansion.
    return subprocess.check_output(["node", "--input-type=module", "-e", """
import {readFile} from 'node:fs/promises';
import {boot} from './web/engine.js';
const {game}=await boot({rom:await readFile('web/runtime/calculator.bin')});
for (const k of JSON.parse(process.argv[2])) {
  const {rgba:a}=game(Number(process.argv[1]),k),out=Buffer.alloc(a.length/2);
  for(let i=0;i<a.length;i+=4)
    out.writeUInt16LE(((a[i]>>3)<<11)|((a[i+1]>>2)<<5)|(a[i+2]>>3),i/2);
  process.stdout.write(out);
}
""", str(title), json.dumps([8, *keys])], cwd=ROOT)


if __name__ == "__main__":
    for i, (name, keys) in enumerate(CASES.items(), 1):
        frames = play(name, keys)
        expected = browser(i, keys)
        require(len(expected) == SIZE * len(frames), "Missing frame")
        for j, image in enumerate(frames):
            require(image == expected[j * SIZE:(j + 1) * SIZE], f"{name} frame {j} differs")
        print(f"{name} · {len(frames)} frames identical · {len(frames)*SIZE//2:,} pixels")
