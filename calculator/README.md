# Firebird Calculator

[CX II handheld](https://jujharaujla.github.io/firebird-calculator/?view=handheld) · [Firebird for Mac keypad](https://jujharaujla.github.io/firebird-calculator/?view=firebird) · [Mac display import](https://jujharaujla.github.io/firebird-calculator/?view=mac) · [Terms](https://jujharaujla.github.io/firebird-calculator/terms.html) · [Privacy](https://jujharaujla.github.io/firebird-calculator/privacy.html) · [Source and licenses](https://jujharaujla.github.io/firebird-calculator/licenses.html)

Firebird runs a graphing calculator in your browser. It opens directly to a CX II-style handheld and works without an account, extension or TI files. Select the expand button for a larger display. A keyboard, mouse or touch screen works.

The built-in calculator boots an original ARM program inside the Firebird emulator. The browser draws its application screens. For a compatible TI operating system and `.tns` files, choose **Use my firmware** with your own authorized, matching images. The site includes no TI software, access keys or user documents. This independent project has no affiliation with or endorsement from Texas Instruments.

## Scratchpad in Firebird 4.0

Press **A**, then **Menu** or **F4**. Use a number or the arrows to choose from nine groups. Left returns to a parent menu. The wizards open on the LCD. In a template, **Tab** moves between fields. **Ctrl+=** opens comparisons.

| Try this | What to look for |
| --- | --- |
| **Menu → 3 → 2**, Enter, type `2x+y=1`, Tab, `x-y=0`, Enter | Two stacked equations and an exact solution of `{1/3,1/3}` in Auto. |
| **Menu → 7 → 1 → 1** | Choose rows and columns, then fill the matrix using the arrows. Try `det([[1,2][3,4]])` for −2. |
| `f1(x):=piecewise(-x,x<0,x^2,x≥0)` | **F2** opens its graph. **Ctrl+T** checks the values, including the join at zero. Use the two-piece template again in a row to add a piece. An empty final condition means otherwise. |
| `sum(seq(1/n,n,1,3))` | The list is `{1,1/2,1/3}` and the sum is `11/6`. The sequence leaves an existing n alone. |
| `binomPdf(5,0.5,2)` | The probability of exactly two successes is 0.3125. **Menu → 5 → 5** opens the distribution wizards. |
| **Menu → 6 → 1 → 1** | Run one-variable statistics on `{2,4,6,8}`, then tap a result to reuse it. |
| **Menu → 8 → 1** | In Finance Solver, enter `60` for N, `6` for I%, `12000` for PV, `0` for FV, and `12` for PpY and CpY. Choose END. Press Enter on Pmt. Esc returns to Calculate, where `round(tvm.pmt,2)` gives −231.99. |

The built-in calculator supports numeric systems with a unique solution, real matrices up to 10 × 10, lists of up to 100 values and polynomials of degree 10 or less. Branches are evaluated on demand in the ARM guest. Outside a function's domain, undefined samples produce gaps. All answers are subject to expression length and calculation limits. Complex arithmetic covers a subset of operations. Selecting a CAS faceplate leaves these features unchanged.

See the [CX II handheld guide](https://education.ti.com/-/media/TI-Nspire_CXII-HH_Guidebook_EN.pdf), [non-CAS command reference](https://education.ti.com/-/media/TI-Nspire_Reference_Guide_EN_GB.pdf) and [TI's linear systems walkthrough](https://education.ti.com/en/customer-support/knowledge-base/ti-nspire-family/product-usage/24770) for device workflows. This independent implementation covers a subset.

## Boot and sample programs

- **Boot options** on the calculator LCD opens the built-in calculator or switches between your authorized local setups. Choose **On startup** to resume the last one, choose a default, or ask every time the profile opens. Existing saves are kept in place. Extra setups have separate flash, session and recovery records.
- **OS versions** references 43 CX II, CX II CAS and CX II-T update files from the [TI-Planet archive](https://tiplanet.org/forum/archives_list.php?cat=OS+Nspire). The file picker checks your own file on-device. A fingerprint match identifies the archived copy. It does not establish authenticity or permission. Neither OS packages nor ROMs are bundled.
- **Ndless** selects setups you have labelled as already prepared. The filter follows the [Ndless release list](https://ndless.me/). The app cannot install or verify Ndless.
- **Help → Beam Grove** and **Number Hop** run in the original built-in ARM program. Esc returns to unfinished work. [Native sample source and controls](firmware/samples/README.md).
- **Scratchpad** now saves calculations and graphs into a document with **doc → A**. Use **doc → B** to clear Scratchpad. Type `nSolve(3x-7=5x-1,x)` for a numerical solution.

## Scratchpad layout checks

The [CX II guide, printed pages 19–22](https://education.ti.com/-/media/TI-Nspire_CXII-HH_Guidebook_EN.pdf#page=23) provides examples for these checks.

- Type `approx((2^8*12)/(42))` and press Enter. With ten significant digits the result is `73.14285714`. Press **Up**, then **Shift+Left** to select the stacked fraction. Press **Enter** twice to calculate just that part as `512/7`.
- Type `sqrt((9)/(16))` in Calculate. The square root extends across both fields. The result in Auto is `3/4`.
- Start a fresh Graph page with `x` and press **Ctrl+T**. The graph keeps the original window from −10 to 10 horizontally, with vertical labels ±6.65. The first five rows show x and f1(x) from zero through four.

These examples check selected workflows. The browser renders its own fonts, icons and screen elements. An exact match to a physical device has not been established.

## Graphs and storage

- **Vectors** accept row entry such as `dotP([1,-2,3],[-4,5,6])`, which gives 4. Following the [TI reference](https://education.ti.com/-/media/TI-Nspire_Reference_Guide_EN_GB.pdf#page=35), `crossP` takes two lists, two rows or two columns of length two or three. Try `crossP([1,2],[3,4])` for a row with entries 0, 0 and −2.
- **Graph Trace** accepts a typed x value, including expressions such as `1/2`. Use **Menu → 5 → 1**, press Enter to jump and Enter again to leave a point. Click a point to remove it. Type lower and upper bounds during graph analysis.
- **Ctrl+T** opens a linked function table. Switch focus with **Ctrl+Tab**. In the table, **Menu → 2 → 5** changes start, step and Auto/Ask modes.
- **Save options** stays visible when storage fails. A second tab can keep its own temporary Guest draft through reloads when session storage is available. Export before closing. After closing the other tab, choose **Save to Guest** to keep this work as new documents. For existing JSON backups choose **Settings → Storage → Import as copies**. **Restore** still replaces the current workspace.
- **[Calculator and Studio](https://jujharaujla.github.io/firebird-calculator/)** share one live handheld, its faceplate and a light toolbar. Use the size controls in the toolbar to zoom from 60% to 180%. Click the percentage to fit again. Each view remembers its own size. Choose **Studio → Keypad** for a second keyboard, or **Help → Open Firebird keypad** in the standalone browser view. A Studio screen capture needs explicit approval on the LCD.


## Use the handheld

Switch faceplates in **Home → Settings → Handheld Setup**. The Firebird for Mac option uses the [Firebird 1.6 Qt Quick keypad](https://github.com/nspire-emus/firebird/blob/v1.6/qml/Keypad.qml) rendered at four times its design size, including its pressed states and key coordinates. Both views use the same calculator and work on a phone. The links above set the view once. Changes in Handheld Setup persist in the current profile.

With your own firmware and the Firebird for Mac keypad, left-click to press a key. Right-click to hold it across other key presses and right-click again to release it. Opening a dialog, switching views or leaving the window releases held keys. A quick touchpad slide moves the pointer. Hold for 200 ms before sliding to drag. The built-in calculator and touchscreens keep tap-then-press modifiers.

- **A** opens Scratchpad Calculate. Try `1/2+1/3` for a stacked `5/6`. In Auto, integer arithmetic preserves supported rational results, including stored variables. A decimal input or **Ctrl+Enter** requests an approximation. **Home → 5 Settings → 2 Document Settings** changes calculation mode, angle units, exponent format and precision. From the Scratchpad column, move right before entering a number to use a Documents shortcut.
- **Ctrl+÷** inserts a fraction, **Ctrl+x²** a square root. Use the template key for more, then Tab or the arrows to move between fields. The expression `2(3+4)` gives 14. Enter `x:=5` and then `x+2` to reuse a variable. Up recalls an earlier expression.
- **Define** numeric functions with **Menu → 1 → 1** in Calculate. Try [TI’s example](https://education.ti.com/en/customer-support/knowledge-base/ti-nspire-family/product-usage/25130) `Define volumesphere(r)=4/3*pi*r^3` and then `volumesphere(3)`. You can also use `f(x):=x^2+1/3` and `g(a,b):=f(a)*b`. **var** or **F6** inserts saved names. **Menu → 1 → 2** recalls a definition and **Menu → 1 → 3** inserts DelVar. The names f1 through f99 link directly to Graphs. Definitions take up to six parameters and are shared within one problem. Recursive definitions and very long expansions are unsupported.
- **Sum**, **Product**, **Definite integral** and **Derivative** accept ordinary expressions. Start with the body and use Tab through the remaining fields. Try `sumSeq(n,n,3,7)` for 25, `prodSeq(n,n,1,5)` for 120, `nInt(sin(x),x,0,π)` for 2 in radians, or `nDerivative(x^3,x=3,2)` for 18. Numeric derivatives support orders 1 and 2. Use a finite interval for integrals. The evaluator bounds nested work and can reject discontinuous or slow calculations.
- **Up** selects an earlier expression. Press **Right** for its result and **Enter** to insert it. **Esc** restores an unfinished entry. Use Shift and the arrows to select part of an expression, then Ctrl+C, X or V on the handheld. **Menu → 1 → 5** clears this page’s history. **Ctrl+Z** immediately afterwards restores the entries.
- **B** opens Scratchpad Graph. Enter `x^2` and press Enter. **Ctrl+G** toggles the entry line, Tab starts the next function and **Ctrl+T** shows a table beside the graph. Use **Menu → 4 → 1** for the window, **5 → 1** from Menu for Trace or **6 → 1** for a zero. Set the two bounds with arrows and Enter or tap twice on the plot. For numerical bounds tap the small curve icon. Check results on continuous intervals. Sampling can miss narrow features.
- **Graphs → Menu → Graph Entry/Edit** has line and conic templates, parametric equations and polar curves. Try **Menu → 3 → 2 → 3 → 1**, then enter **1**, Tab, **2**, Tab, **3** for a circle centered at (1, 2) with radius 3. Drag numeric shapes to move them. Tap a curve to edit or delete it. Trace with Left and Right, change curves with Up and Down. Ctrl+T opens the coordinate table. The graph supports 12 equations plus 99 functions. Parametric and polar plots use 2 to 640 samples each.
- **Home → New** creates a draft with an application picker. The seven Home icons add pages to the current document. Use **Ctrl+S** to name a draft. **doc → 4** inserts a page, problem or application. **doc → 5 → 2** selects one of eight layouts. **Ctrl+Tab** changes panes, **Ctrl+Left/Right** changes pages and **Ctrl+Up** opens the Page Sorter. Variables are shared within one problem. A separate Scratchpad remains available.
- **doc → 5 → 7** groups the current page with the next one in the same problem. **doc → 5 → 8** separates the applications again. A group can hold four applications. The shortcuts are **Ctrl+4** and **Ctrl+6**. In Page Sorter use **Ctrl+Enter**, the arrows, then Enter to move a page or Escape to cancel. **Ctrl+C/X/V** copies, cuts and pastes pages between problems.
- **Home → Browse** or **Ctrl+Up** twice from a document opens My Documents. Use the arrow keys to highlight a row, Enter to open it, and Menu for New Folder, Rename, Move, Copy, Paste and Delete. Use **Ctrl+Z** to undo the last deletion while the browser is open. Folder names and documents are included in a workspace export. Use **doc → 1 → 5** for Save As.
- **Lists & Spreadsheet** has three columns with 30 rows each. Enter numbers, references such as `=2*A1` and ranges such as `=mean(A1:A5)`. Use `sum`, `mean`, `min`, `max` and `count` on ranges. Menu offers column statistics and a CSV export. The JSON workspace export preserves formulas.
- **Data & Statistics** works with columns from the same problem. Tap spreadsheet headers to name lists, insert Data & Statistics and tap each axis to choose its variable. Menu → Plot Type offers dot, box and histogram plots for one list or scatter and X-Y line plots for paired lists. Menu → Analyze offers mean, linear regression and residuals. Edit a spreadsheet cell and return to the plot to see the change. You can also enter a comma-separated list and press Enter to plot it.
- **Calculator → Catalog → LinRegMx** works with Wizards On. Enter X List `{1,2,3,4,5}` and Y List `{5,8,11,14,17}`. Choose f1 if free, then OK and Enter. The fitted line is `3*x+2`. Try `f1(6)`, `stat.m`, `stat.r2` or `stat.resid[1]`. Tap a coefficient or residual to insert it. LinRegBx uses the intercept-first convention. Both accept numeric frequencies and numeric category filters. The saved coefficients and results are snapshots. Run the regression again to update them after edits.
- **Geometry** follows the [Geometry application](https://education.ti.com/html/eguides/nspire/eg_nspire/en/content/eg_navessskills/pdf/tipsheetapps.pdf#page=26). Use **Menu → 5 → 2** and select three points. Pick **Menu → 6 → 2**, then the triangle, to show its area. **Menu → 7 → 5** places the midpoint of a segment or two points. Drag a vertex to update dependent objects and measures. Ctrl+Z undoes an edit. Tab cycles objects. Use Ctrl+Enter to grab a movable point, arrows to move it and Enter to release it. Type a number to use the measurement worksheet and press Esc to return to the drawing.
- Geometry includes the nine [Shapes](https://education.ti.com/html/webhelp/eg_tinspire/en/content/m_geometry/geo_creating_geometric_shapes.HTML), constructions, point transformations, trace, line and circle intersections, tangent lines to circles and measurements. Use a point on a line, segment, ray, vector or circle to drive a locus. Each page holds up to 100 points, 60 objects and four loci. Direct touch and the touchpad use logical screen pixels. The scale bar converts those pixels to diagram lengths. Some handheld tools and options are unavailable.
- **Notes** supports mixed text and [math boxes](https://education.ti.com/html/eguides/nspire/EG_Nspire/EN/content/m_notes/no_entering_math_expressions.HTML). Type text, press **Ctrl+M** or **Menu → 3 → 1**, enter `1/2+1/3` and press Enter. Ctrl+Enter gives a decimal. A selected text expression can become a box. Tap a box and use **Menu → 5** for display and angle settings. **Menu → 2** provides Q & A and Proof templates. Formatting applies to the page. Each page holds up to 24 boxes. Text export includes answers, even if you have hidden them in the template.
- Data Collection records manually entered values. The numeric Program Editor runs up to 100 lines of arithmetic, assignment and `Disp`. Widgets and native `.tns` files require a compatible OS.
- **F5** opens six Catalog tabs. Use a digit or the arrows to choose a tab, then a letter to jump to an entry. Tab and Enter expand syntax help or toggle Wizards On. Try the Conversion Assistant on tab 3, or enter `12_in->_ft` for one foot. Supported conversions use a single unit on each side.
- **Slide across the center of the touchpad** to move a pointer over the LCD. Tap the center or press Enter to select and Esc to hide the pointer. A stationary press still acts as Select. Use **Handheld Setup → Pointer speed** to change the sensitivity.
- Use **F1** for Home, **F2** for Scratchpad, **F3** for documents, **F4** for the current menu and **F5** for the catalog. Tap **ctrl** once to use a blue key label. Home Settings also offers Handheld Setup, profile access and storage.

The built-in engine uses finite-precision numerical arithmetic with bounded exact fractions. It does not provide symbolic CAS, a complete TI programming environment, sensor drivers or exam approval. The interface follows the handheld guide. Features vary from physical handhelds. Verify important answers.

## Local profiles and backups

Guest work saves automatically in this browser. Choose **Sign in → Create profile** for a separate profile protected by a passphrase. You can copy the guest workspace when creating one. Anyone using this browser can still see the guest copy. A user can optionally remember a profile on this device for up to 30 days. Signing out saves the current profile, removes its remembered key and reopens Guest. There is no server account, email recovery or cross-device synchronization.

Use **Settings → Storage & backups** to export a JSON workspace, restore it, clear preferences or delete the current data. Exports are unencrypted. Keep your backups private. Site addresses, ports and browser profiles can have separate storage. Removing browser data, private browsing, storage pressure or a lost passphrase can cause data loss. A second tab opens in temporary mode where Web Locks are available. If site storage is blocked, export before leaving.

After a successful first load and service worker installation over HTTPS or localhost, the static app can reopen offline. Offline availability depends on the browser keeping its cache. When a new version has finished downloading, choose **Update ready** on Home or in Help. Save & Restart preserves your workspace before opening it. The cache excludes calculator work, private files and the source archive. All assets, including fonts, load from the site itself.

## Use the original Mac drawings

If TI-Nspire and TI-Nspire Sans are already installed, compatible browsers can use them for expressions, menus and dialogs. The download includes fallback fonts. No TI font files are bundled or uploaded.

1. Open **[Mac software](https://jujharaujla.github.io/firebird-calculator/?view=mac)** or select it in the model menu. On phones, open **Home → Settings → Calculator & firmware**.
2. Choose your authorized TI-Nspire CX Premium Teacher Software 6.4.0.74 disk image (`.dmg`) or installer (`.pkg`). The file stays local. No installer or Java code runs. Only the recognized Mac build is supported.
3. Pick **CX II**, **CX II CAS** or **CX II-T**, then **Keypad & Catalog → Next**. Choose **Light**, **Original** or **Outline**. Review the permission notice and choose **Apply**. Enlarge the screen to switch to the Mac app’s separate keyboard drawing.
4. Change the theme in **Handheld Setup**. **Save artwork with this profile** remembers the drawings, style, icon and Catalog tables in this browser. Leave it off for a temporary preview. To delete the saved copy choose **Remove display artwork** in the model menu. JSON exports and the offline ZIP exclude personal resources.

If you already have the Mac app, **Installed files** can read `Contents/Java/docfw.jar` and optionally `Contents/Resources/res/res.zip` from the same installation. In Finder, right-click the app and choose Show Package Contents. The JAR alone supplies the keypad drawings. The ZIP adds icons and Catalog references.

For a compatible personal firmware setup choose **Original OS update** in the first panel. This reads the Mac package’s original `.tco2`, `.tcc2` or `.tct2` for your model and opens the usual update options. It does not start an installation. An update cannot replace a Boot1 ROM. The Mac UI option does not run TI’s native desktop engine, change calculation capabilities, or supply a TI OS. A CAS label identifies the selected drawing.

The read-only importer checks the installer header and selected archive hashes, then verifies the individual drawings, style, icons and references before display. It reads bounded ranges of the compressed installer in memory. Run `npm run check:mac -- /path/to/package.dmg` for a local check of all three models without starting the Mac software.

## Optional original display artwork

If you have permission to use the display resources in a CX II 6.4.0.74 update, open the model menu and choose **CX II OS update → Check file → Use display artwork**. Select the original skin with icons or keep the CX II shell and use the original icons. The artwork feature reads the local file without installing the OS, changing the numeric engine or adding CAS. The included drawing in these updates is labelled CX or CX CAS.

The app recognizes the specific system icon table and vector drawings from the three tested packages. It checks the resource digests before rendering, converts the selected native 16-bit icons with their transparency masks, and uses the drawing’s named key regions for the existing controls. Other versions can have different layouts. Only recognized artwork loads. No TI artwork is bundled.

**Include the original Catalog and syntax help** adds the update’s own English function names, descriptions, units and template icons. If you imported artwork before this option existed, reselect the update. Some commands are reference entries only. Opening them shows an explanation. Libraries and the full command set require compatible firmware.

With **Save artwork with this profile** enabled, the icon table, selected drawing and optional Catalog stay in that profile on this browser. Uncheck it for a temporary view, or choose **Remove display artwork** in the model menu to return to the built-in appearance. Workspace exports exclude these resources. Screenshots can contain your calculations and personal icons.

For a local inspection, import your authorized update in Ghidra as raw little-endian ARM data, skip analysis and add `scripts/ghidra` to the Script Manager paths. `UpdateInventory.java` labels the ZIP entries in the project. `VisualInventory.java` reports the recognized display regions, icon sizes and resource digests. `CatalogInventory.java` reports the native reference table counts. The scripts inspect package data without executing the OS. Keep your project, input files and logs private.

## Personal firmware

1. Open the model menu, or **Settings → Calculator & firmware** on a phone.
2. Choose **Boot options → Standard → Add setup**. Select a matching Boot1 ROM up to 512 KiB and a prepared 33 or 132 MiB flash image from a compatible Firebird setup you are authorized to use. A standalone OS update cannot boot the machine. Keep the original files.
3. Select **Start calculator** and wait for your OS to finish loading. Boot time varies. If you used the older port on this origin, the setup dialog can look for its previous images with your permission.
4. Open the folder button, choose **Import .tns**, select a compatible document up to 32 MiB and wait for completion. Open it from **My Documents** in the emulated OS.
5. Click the save indicator before leaving. It saves a session snapshot and any changed flash. The browser also periodically saves modified flash. **Export flash** makes a separate unencrypted backup of the emulated storage, including imported documents. A workspace export excludes these files. Keep the matching original Boot1 ROM.
6. **Cold boot** starts from saved flash without the previous RAM snapshot. Switching back to **Built-in calculator** leaves the saved personal setup available.

Compatibility depends on model, complete boot images, memory, OS and program requirements. Incomplete CX II boot ROMs may fail. A first frame or successful file check cannot guarantee a boot to the TI home screen. The public tests use original ARM test code and synthetic flash, covering the real LCD, keypad, snapshot and import controls without distributing a proprietary OS. Delivery of a document to a particular TI OS requires testing with that OS.

### Original CX II updates

Use **Calculator & firmware → CX II OS update** with an original `.tco2` (CX II), `.tcc2` (CX II CAS) or `.tct2` (CX II-T). The app checks the ZIP directory, sizes, CRCs, model and manifest locally. These are structural checks. Authenticity and acceptance are decisions for the calculator.

- With a matching running image, select **Send original update** when the calculator requests the file. The browser saves one recovery copy of the previous flash before transferring the unmodified package through Firebird’s emulated USB. Keep the tab open through installation. A transfer acknowledgement alone does not establish successful installation.
- To prepare flash from the update, choose **Prepare new flash**, add matching manufacturer data and optional diagnostics, and supply the complete Boot1 ROM on the next screen. Firebird uses the package’s original installer and secondary bootloader. The CX II flash file has 132 MiB including spare areas. Keep the unmodified source files separately.
- For a transport check in a development checkout, run `npm run check:update -- /path/to/update.tcc2`. It uses an original test receiver instead of a TI system, compares every received byte and does not install an OS. Never commit personal images or attach them to bug reports.

## Run locally

To use the [offline download](https://jujharaujla.github.io/firebird-calculator/firebird-offline.zip), extract the entire folder and open `index.html`. In a development checkout, `web/index.html` also starts directly from Finder. Local file storage varies by browser and location. Export your work before moving the folder. The hosted site, downloaded copy and localhost have separate saves.

In a checkout containing `web/runtime/`, use Node.js 20 or newer and GNU or BSD tar. No package installation is needed to run the prebuilt version.

```sh
npm start
```

Open [127.0.0.1:8765](http://127.0.0.1:8765/). The server binds to loopback. Set `FIREBIRD_PORT` to change the port. `npm run dev` serves the editable `web/` directory without building the release. Use a separate port or a clean browser profile for development to avoid an installed service worker from an earlier release. Run `npm run portable` after changes to refresh the Finder build.

## Rebuild from source

The [corresponding source archive](https://jujharaujla.github.io/firebird-calculator/firebird-source.tar.gz) omits generated binaries. Extract it and build them before running the app.

Install GNU Make, [Emscripten 4.0.7](https://github.com/emscripten-core/emsdk) and [Arm GNU Toolchain 14.2.Rel1](https://developer.arm.com/downloads/-/arm-gnu-toolchain-downloads) targeting `arm-none-eabi`. Activate the SDK, put the Arm compiler’s `bin` directory on your PATH, and run the following in the project directory. Emscripten may download its zlib port the first time.

```sh
npm ci --ignore-scripts
./build-wasm.sh
npm run release
npm test
node server.mjs --dist
```

`source/browser/Makefile` builds the Firebird ARM interpreter and bridge as a single-threaded WebAssembly module. `firmware/Makefile` assembles the boot vector and links the numeric parser and math library for ARM926EJ-S. The ARM program compiles expressions to a stack program, evaluates single calculations or sample batches, and idles between requests. `web/worker.js` runs each emulator off the UI thread. No Qt installation or cross-origin isolation is required. The original desktop and mobile sources in a full development checkout have their own build system.

To regenerate the optional Firebird faceplate, install `PyQt5==5.15.11` in a separate Python environment and run `python3 scripts/firebird-keypad.py` from this directory. The source archive includes the Qt Quick components and key images. Ordinary builds use the generated files in `web/assets`.

## Test and publish

```sh
npm ci --ignore-scripts
npx playwright install chromium firefox webkit
npm run verify
```

The Node suite boots the packaged ARM program in the shipped WebAssembly module. Browser tests cover boot, calculator and graph controls, browser-local storage, profile encryption, restart, offline mode, recovery, mobile layout and file handling. Set `PW_CHANNEL=chrome` to use installed Chrome. Set `FIREBIRD_TEST_URL` to the published directory URL including its trailing slash to run browser tests against a release. Tests use fresh isolated browser profiles.

`npm run build` prepares allowlisted website files under `dist/`. `npm run release` also uses the zip command to package the portable edition. The site serves both the offline zip and the source download. Serve that directory over HTTPS with `application/wasm` for the WebAssembly file. Preserve relative URLs and publish the corresponding source archive and notices alongside the binaries. The public distribution is at [firebird-calculator](https://github.com/jujharaujla/firebird-calculator). Never add real calculator images, passphrases or documents to a release or issue report.

## Licensing

This modified version of [Firebird](https://github.com/nspire-emus/firebird) derives from [fork revision 149a4e81303f](https://github.com/MumflrFumperdink/firebird-updated-fork/commit/149a4e81303fd1776509e241f747d5359bf201ed), including gif-h revision `8cb648fb02d3f18fb7f325cbe71bbb0a56a0bbe7`. Changes in December 2026 include the worker, browser-specific core changes, original calculator firmware and browser UI. Firebird and this port are distributed under [GNU GPL version 3](LICENSE) without warranty. Other included components retain their respective licenses. See [notices](web/licenses.html) and the files in `web/licenses/`.
