# Firebird · Calculator and Studio

[Open Calculator](https://jujharaujla.github.io/firebird-calculator/) · [Open Studio](https://jujharaujla.github.io/firebird-calculator/#studio) · [Keypad](https://jujharaujla.github.io/firebird-calculator/#controller) · [Progress and limitations](https://jujharaujla.github.io/firebird-calculator/status.html)

**4.0.4** opens to Calculator. Choose **Studio** to show the same work on a larger display, present a lesson or compare two screen captures. Use **−** and **+** to change size from 60% to 180%. Click the percentage to fit the window. The two views share a light workspace and your choice of faceplate. Each view remembers its size on this browser.

## Try the calculator

- Press **A** at Home, type `1/2+1/3` and press **Enter**. Auto mode displays a stacked fraction. Try **Ctrl+Enter** for a decimal.
- In Scratchpad, define `cub(x):=x^3` and evaluate `cub(4)`. Use **Up** and **Shift+Left** to select part of a previous expression.
- For graphing, press **B** at Home. Enter `x^2` and try **Ctrl+T** to open the function table. **Ctrl+Tab** changes focus.
- For a document, choose **Home → New** and select an application. Try **Ctrl+I** to insert a page.
- Open **Studio → Keypad** to drive the calculator in the browser or detach its keypad. Physical USB tools are experimental.

Work is stored in this browser. Start as Guest or create a local profile under **Sign in**. Export a backup before clearing site data or changing devices. **Settings → Storage → Import as copies** adds documents to the current workspace. Keep unencrypted backups private.

## Use offline

The [complete workspace](https://jujharaujla.github.io/firebird-calculator/firebird-workspace.zip) includes Calculator, Studio, source, tests and a loopback server. Extract it, open the Firebird folder in a terminal and run `node start.mjs` with Node.js 20 or newer. For [Calculator only](https://jujharaujla.github.io/firebird-calculator/firebird-offline.zip), extract the archive and open its `index.html` directly. Storage is separate between the hosted app and offline copies.

## Project scope

Firebird runs an original ARM calculator program on a modified open-source [Firebird emulator](https://github.com/nspire-emus/firebird). The interface follows TI-Nspire CX II workflows. It covers a subset of the handheld's behavior. There is no bundled TI firmware, ROM, Mac application or activation data. This independent project is unaffiliated with Texas Instruments and the upstream Firebird team.

The [source branch](https://github.com/jujharaujla/firebird-calculator/tree/source) contains the editable workspace, the calculator core and browser tests. The main branch serves the website. The [workspace archive](https://jujharaujla.github.io/firebird-calculator/firebird-workspace.zip) contains the source for both views and the 100 controller scenarios. The [corresponding calculator source](https://jujharaujla.github.io/firebird-calculator/firebird-source.tar.gz) includes the modified emulator, browser bridge, ARM program and rebuild instructions. Firebird is distributed under [GPLv3](./LICENSE) without warranty. Third-party components retain their own licenses.

[About and terms](https://jujharaujla.github.io/firebird-calculator/about.html) · [Calculator terms](https://jujharaujla.github.io/firebird-calculator/terms.html) · [Privacy and cookies](https://jujharaujla.github.io/firebird-calculator/privacy.html) · [Source and licenses](https://jujharaujla.github.io/firebird-calculator/licenses.html)

Include the browser, model and shortest reproducible key sequence in a [public issue](https://github.com/jujharaujla/firebird-calculator/issues). Never post personal information, passphrases, firmware or private documents. Use [private reporting](https://github.com/jujharaujla/firebird-calculator/security/advisories/new) for security concerns.
