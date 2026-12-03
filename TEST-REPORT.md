# Test report, Steps 6 to 9

The four kinds of testing are kept apart on purpose. Each says what was actually run.

## 1. Engine tests (Node, no browser): RUN, 19 of 19 passed
Command: `node tests/engine-tests.js`

The 11 earlier tests still pass (initial state, both scenarios, the approved six-step sequence, refusals, reset, 5000 random operations). 8 new tests cover custom programs: input rules (empty or long names, 0, negative, decimals, NaN, text, more than 512 MB), the limit of 8, ids never reused after removal or Reset, custom programs swapping by the same rules, protection of P1 to P6, a second independent engine (the Guided Demo's), and 3000 random mixed operations.

## 2. jsdom tests (simulated browser): NOT RUN
Command: `npm install` then `npm run test:jsdom`

`jsdom` is not installed in the environment I worked in and there is no network access, so these two files could not be executed. I updated them to match the new page (mode choice screen, separate counters, status box and log, custom programs, flying copy is aria-hidden and inert). Treat them as unverified until you run them. The browser tests below cover the same behaviour in a real browser, so a failure here is more likely a test wording problem than a site problem.

## 3. Browser tests (Playwright, real Chromium 157): RUN, 38 of 38 passed (two full runs)
Command: `node tests/browser-tests.js`

* section order is Concept, Simulation, About, FAQ in the page and in the menu
* "Skip to the simulator" is the first thing in Concept and jumps to the simulator
* the simulator starts on the choice screen with two choices, no mode preselected
* FAQ items expand and collapse; About does not invent team or school names
* Guided Demo: the approved six steps, both refusals, numbers and progress
* Guided Demo: refusal explanation shows the reason (needs, free)
* Guided Demo: Previous, Restart and Replay Demo rebuild the exact state
* Guided Demo autoplays all six steps on its own, holding on refusals
* Guided Demo: pause stops autoplay, play resumes
* Guided Demo is not affected by custom programs, and Experiment keeps its own state
* Experiment: swaps, refusals, fit information, separate counters, no duplicate in the log
* Experiment: Reset asks first and also removes custom programs
* Add program: validation messages, notification that disappears, new block and legend entry
* Custom ids are never reused in a session; built-in programs cannot be removed; removal asks first
* at most 8 custom programs; Add is disabled until one is removed
* custom colours: 8 distinct muted colours, white text at least 4.5:1, legend matches blocks
* very small custom programs (1 MB) stay selectable and legible through the list
* the moving copy is aria-hidden and inert, has no id or focusable button; controls lock while it moves
* reduced motion: no flying copy in Experiment or Guided
* keys (Experiment): O and I work; ignored while typing, with Ctrl, during a move, and off screen
* keys (Guided): arrows and Space; Space on a focused button is left to the button; ignored in dialogs
* keys: no shortcut works on the choice screen
* only ONE keydown listener file exists and shortcuts are listed on the simulator
* Presentation mode enlarges the priority elements only
* Exhibition mode: only the simulator, exit button and Esc, works together with Presentation mode
* Exhibition mode fallback: works when the Fullscreen API does not exist (like iPhone Safari)
* Exhibition mode also leaves when the browser leaves full screen by itself
* dark theme works, is remembered, and the theme is the ONLY thing stored on the device
* no sideways scrolling at 360x740 (all modes, custom programs, Presentation, Exhibition)
* no sideways scrolling at 390x844 (all modes, custom programs, Presentation, Exhibition)
* no sideways scrolling at 768x1024 (all modes, custom programs, Presentation, Exhibition)
* no sideways scrolling at 1024x768 (all modes, custom programs, Presentation, Exhibition)
* no sideways scrolling at 1366x768 (all modes, custom programs, Presentation, Exhibition)
* no sideways scrolling at 1920x1080 (all modes, custom programs, Presentation, Exhibition)
* header buttons fit on a 360 px phone
* at 1366x768 the Guided Demo controls and explanation are on screen without scrolling inside the simulator
* 404 page on a GitHub Pages project address: styles and links use the repository folder
* site files: no em dashes, no emoji, no purple gradients, no localStorage besides theme

Notes from the runs:
* The full Guided Demo autoplay took about 40 seconds, and the first refusal stayed on screen for about 8.9 seconds.
* Headless Chromium did enter and leave real full screen. The no-Fullscreen-API case (iPhone Safari) was simulated by deleting the API, not tested on a phone.
* The 404 test serves the site under `/my-repo/` and maps the host `test.github.io` to this computer, so the GitHub Pages address pattern is imitated, not real.

## 4. Manual testing in your own browser: NOT DONE (yours)
Please check these. They are the things I cannot see from here.

1. Open the site on the exhibition display. Try Presentation mode and Exhibition mode together. Is the text readable from the back of the room?
2. Real full screen on the projector or TV: does Esc leave it, and does the Exit button work?
3. iPhone Safari (or any phone): Exhibition mode should hide the header and show the Exit button.
4. Guided Demo: let it autoplay once without touching it. Are the reading times right for your audience? (`js/guided.js`, top of file.)
5. Experiment Yourself: add a 1 MB program and a 512 MB program. Swap them. Add 8 programs, remove one, add another.
6. Keyboard: O and I after selecting a process; arrows and Space in the Guided Demo; typing in the name box must not trigger anything.
7. After publishing to GitHub Pages: open `https://YOUR-NAME.github.io/YOUR-REPO/not-a-page/deep/path`. The 404 page should be styled and its buttons should lead back to the site. Set `REPO_NAME` in `404.html` first.
8. Dark theme on the exhibition display. Is the contrast good enough?
