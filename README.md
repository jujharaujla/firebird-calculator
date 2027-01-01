# Firebird · Calculator and Studio

[Calculator](https://jujharaujla.github.io/firebird-calculator/) · [Studio](https://jujharaujla.github.io/firebird-calculator/#studio) · [What works](https://jujharaujla.github.io/firebird-calculator/status.html) · [Terms and privacy](https://jujharaujla.github.io/firebird-calculator/about.html)

Firebird opens directly to a graphing calculator. Switch to Studio to enlarge the same screen, pin images and present a lesson. The calculator starts with an original ARM program. It works as Guest, with optional sign-in to local profiles. There is no cloud account.

## Try it

Use **−** and **+** to resize. Calculator and Studio share a light toolbar and workspace. Choose a faceplate in **Home → Settings → Handheld Setup**. Both views keep your choice. Each view remembers its own size from 60% to 180%. On a large screen, drag the slider for finer adjustments. Click the percentage to fit the calculator to the window again. An enlarged calculator can scroll while the toolbar stays in reach.

1. Press **A** at Home. Enter `1/2+1/3`. Auto mode displays a stacked fraction.
2. Open **Studio**, choose **Pin screen** and confirm on the LCD. Plot a function, pin a second screen and choose **Compare**.
3. **Studio → Keypad** opens the [browser controller](https://jujharaujla.github.io/firebird-calculator/#controller). Use **Pop out** to control the browser calculator in a separate window. The physical [USB tools](https://jujharaujla.github.io/firebird-calculator/#usb) are optional and experimental.
4. **Calculator** returns to the same session. Use **Save** or export a backup before clearing your browser’s storage.

If the keypad asks you to finish a dialog, confirm or cancel it on the calculator screen. The controller keeps your unsent formula and clears the warning when you close the dialog. This also applies to a pop-out keypad.

### Local calculator options

Choose **Calculator → Model → Boot options** to choose between your authorized saved setups or the built-in calculator. The version catalog contains file metadata. It cannot install an OS or Ndless. The calculator includes two optional original ARM puzzles accessible through Help. Their [native builds and source](https://jujharaujla.github.io/firebird-calculator/firebird-samples.zip) are experimental.

With personal firmware and the [Firebird for Mac keypad](https://jujharaujla.github.io/firebird-calculator/?view=firebird), right-click a key to hold it and right-click again to release it. Hold the touchpad briefly before sliding to drag. Touchscreens and the built-in calculator let you tap **Ctrl** or **Shift** before the next key.

### Studio

Use **Load PNG** to add a local LCD capture (4:3, 320 to 3840 pixels wide, 8 MiB maximum). Choose two screen labels, then open **Compare**. Drag the **Wipe** divider to check alignment. **Difference** marks changed pixels in amber after scaling both captures to 320 × 240. Color depth and antialiasing affect this number. A pixel count alone cannot prove parity.

## Scope

The [published build](https://github.com/jujharaujla/firebird-calculator) includes Calculator and Studio. The simulator's built-in ARM program and browser UI implement a subset of handheld behavior. The [progress report](./status.html) lists tested workflows and remaining differences. Studio is an independent application. Neither project distributes TI’s desktop software, ROM, operating system, activation data or installer artwork.

The USB picker filters TI-Nspire product IDs using [n-link](https://github.com/lights0123/n-link) and [libnspire-rs](https://github.com/lights0123/libnspire-rs) as references. The connection check opens and closes the chosen device without sending any keys. After choosing a CX II, **Start CX II session** selects configuration 1, restarts the USB connection and exchanges NNSE and NavNet packets. The calculator must be running its normal OS. Device information, screen capture and individual keys have been tested with simulated devices. Physical testing is pending. Disconnect before opening [TI’s CX II Connect](https://nspireconnect.ti.com/nsc/) for transfers.

On the browser keypad, **ABC** reveals the remaining letters, exponent and symbol keys. On the handheld panel, **Letters and more math keys** expands the individual controls for letters, powers, trigonometry and related symbols. Key behavior can vary by handheld.

**Capture LCD** reads a 320 × 240 RGB565 image. You can save a PNG or pin it to Studio. Manual keys are off by default and turn off when you leave the tab. When enabled, each deliberate tap sends one key, with a pause between presses. The panel rejects an overlapping press and never automatically repeats a key event. Check the physical screen before confirming anything. **Refresh LCD after each tap** adds a screenshot request after each key. Disconnect clears the unpinned image.

The client uses the [protocol documented by MattFor](https://github.com/MattFor/nspire-driver/blob/a909701d76f0012313a8f609a84ad7df7a89f189/docs/protocol.md) and [published key codes](https://github.com/MattFor/nspire-driver/blob/a909701d76f0012313a8f609a84ad7df7a89f189/crates/nspire-link/src/keys.rs). See [NOTICE.txt](./NOTICE.txt). The app has no arbitrary USB command console, installation or file-management routines.

## Offline

[Download the offline kit](https://jujharaujla.github.io/firebird-calculator/firebird-workspace.zip) for a computer with Node.js 20 or newer. Extract the entire folder, run `node start.mjs` in it and open the local URL it prints. The loopback server and both sites work without installing dependencies. With the same browser, profile, hostname and port, you can come back to your saved documents. Saves are separate from the hosted site. For just the calculator, [download the standalone ZIP](https://jujharaujla.github.io/firebird-calculator/firebird-offline.zip) and open the extracted index.html.

Run `npm run kit` in a Git checkout after installing the development dependencies below. Packaging also requires Python 3.10 or newer, tar and zip. The script verifies both service-worker manifests, packages the source and license notices and writes `kit/firebird-workspace.zip` separately from the site. Publish the generated `site/` directory to include both views, the handheld and the download links.

## Development

### Run from a single checkout

Install Node.js 20 or later. Everything needed for a first run ships in the repository, including the compiled WebAssembly emulator and the original built-in calculator program. No npm dependencies, account, license file or other repository are required for this step.

```sh
git clone --single-branch --branch source https://github.com/jujharaujla/firebird-calculator.git firebird-workspace
cd firebird-workspace
npm start
```

Open [Firebird on localhost](http://127.0.0.1:8791/firebird-calculator/). The server listens on loopback only. Set `FIREBIRD_PORT` to change the port. Edit the two views at the root or the calculator in [calculator/web](./calculator/web), then reload. Restart after adding a new file. Use a separate port when testing release builds so a development tab cannot pick up an older service worker.

### Test and package

```sh
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run verify
```

`npm run verify` builds both sites using tar, runs both Node.js suites and exercises Firebird in three browser engines. `npm run verify:all` also creates the offline kit and exercises the calculator's full browser suite. `npm run start:release` serves the built sites. No development dependencies ship with the apps.

The [calculator source](./calculator/) includes upstream Firebird, the browser bridge, our ARM firmware, rebuild instructions and test fixtures. `npm run check:calculator` compares the checkout against the file digests in [calculator-release.json](./calculator-release.json). Use that optional check before edits or after a release sync. Maintainers can refresh a clean calculator subtree with `python3 scripts/sync-calculator.py /path/to/reviewed-release` after running `npm run release` in the source project. A local `FIREBIRD_ROOT` override points the launcher at an already-built sibling site for integration testing.

To add an independent simulated CX II with Rust and Cargo installed, run the following locally. The development helper wraps the in-memory nspire-sim implementation. It tests CX II, CAS, T and T CAS profiles through the browser client's transport. The browser integration uses only loopback origins. The Rust helper and simulator stay out of the website.

```sh
npm run test:sim
FIREBIRD_SIM=1 npm run test:e2e -- tests/paired-device.spec.js
```

### Controller testing

After `npm run build`, run `npm run test:swarm` for 100 isolated controller sessions in each browser. Use `npm run test:swarm -- --project=chromium` for one engine. The tests press the actual browser keypad or send a formula with its visible form. When the keypad yields to an LCD dialog, they choose options on screen. They never connect to a USB device.

The reports in `test-results/controller-reports` record the expected behavior, input, observed LCD state and any assertion error. Set `SWARM_REPORT_DIR` to change that path and `SWARM_SCREENS=1` to include passing LCD images. These are regression tests. The [handheld guide](https://education.ti.com/-/media/TI-Nspire_CXII-HH_Guidebook_EN.pdf) documents the workflows used for comparison. Physical-device verification is pending.

To test against an already deployed site, set `FIREBIRD_URL` to the complete HTTPS or localhost URL including the final slash. Set `PW_CHANNEL=chrome` to use installed Chrome. The tests use simulated USB devices and fresh browser profiles. Never include personal files in a fixture.

`npm run kit` verifies the two release manifests and assembles `site/` for publishing at `/firebird-calculator/`. The calculator lives at `/firebird-calculator/handheld/` on the same origin. Keep both source directories off the web server. Each worker caches its own versioned static assets. Visit both once online before using offline. Clearing site data can erase saved work.

## Connection and privacy

- A same-origin, path-checked parent or an explicitly opened keypad gets a dedicated MessagePort. There is no device server, pairing database or cloud account. The app never accepts shell commands, code or arbitrary URLs.
- The calculator checks keys and commands. A detached keypad can insert math and send keys. Dialogs block input. A Studio screen requires an explicit confirmation on the LCD. The pin gallery and recent keypad labels are in tab memory only.
- Same-origin checks are a convenience boundary. Only serve trusted projects on a shared origin. Browser storage can be visible to other applications on it. Use a dedicated browser profile for shared devices, export important work, and keep backups private.
- [Report issues](https://github.com/jujharaujla/firebird-calculator/issues) with your browser, mode and shortest reproducible key sequence. Omit identifiers, classroom records, private backups, ROMs and licensed content.

## License and credits

Firebird is available under the [GNU GPL v3](./LICENSE). [Firebird](https://github.com/nspire-emus/firebird) has its own [licenses and source](https://jujharaujla.github.io/firebird-calculator/licenses.html). Thanks to the upstream calculator and USB communities. This independent project has no affiliation with or endorsement from Texas Instruments, Firebird, TI-Planet or Ndless.
