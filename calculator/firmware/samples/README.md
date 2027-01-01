# Firebird puzzles

Two original games for a 320 × 240 colour LCD. Open Help in the built-in
[Firebird Calculator](https://jujharaujla.github.io/firebird-calculator/).
They work offline, without an
account, firmware download or external service.

* **Beam Grove** — Point the beam at the star. Select a mirror with the arrows
  and flip it with Enter. In the browser you can also tap a mirror.
* **Number Hop** — Reach the bottom-right tile with exactly the target sum.
  Go right or down. Go left or up to undo one move. In the browser you can
  also tap an adjacent destination or the previous tile.
* Press Enter for the next level, R to retry or Esc to exit. Each game has
  eight levels. Progress lasts until you quit the game.

## Optional handheld builds

These are experimental applications for an existing, compatible colour
handheld running Ndless. Only use software you are authorized to run and
follow school and exam rules. Save your documents first. The games have
been tested in a CPU harness with simulated I/O. Physical hardware, device
drivers and OS compatibility have not been verified. The browser doesn't
transfer these files to your device.

With a working [Ndless SDK](https://github.com/ndless-nspire/Ndless/tree/37d61aa22762171ffc9b0abf2565f13d09aec70f/ndless-sdk)
on PATH and GNU Make, run `make OUT=out` here to generate both .tns files.
The reference build uses the SDK at that revision and Arm GNU Toolchain
14.2.Rel1. Both applications share the same board, rules, font and RGB565
renderer in games.c. Only handheld.c uses the SDK.

## Optional build verification

From the Firebird Calculator source root, rebuild the calculator firmware
and run `make -C firmware/samples`. Install unicorn 2.1.4 and pyelftools 0.33
in a separate Python environment, then run `python3 firmware/samples/verify.py`.
This checks the exact linked payloads inside our two release packages against
the Firebird ARM ROM. The test runs each application's main loop in a second
ARM926 emulator with LCD, clock and key stubs, compares every pixel against
Firebird, and checks startup, repeated keys and exit. The Node game tests
also play every level. No TI software or device is required.

## Credits

The original files in this directory are MIT licensed. The program included
in Firebird Calculator is part of the GPL release. Separate native .tns
packages also link SDK and toolchain runtime code under their own terms.
See the source, notices and licenses in the downloadable archive.
