# Swapping in an Operating System (exhibition website)

A static website (HTML, CSS and JavaScript only). No build step, no backend.

## Run it on your computer
1. Unzip the project.
2. Double-click `index.html`. It opens in your browser.

If your browser blocks something when opening the file directly, run a tiny local server instead:
`python3 -m http.server 8000` inside the project folder, then open http://localhost:8000

## Run the automated tests (optional)
Needs Node.js. In the project folder: `npm install jsdom`, then run each file in `tests/`, for example
`node tests/engine-tests.js`, `node tests/custom-process-tests.js`, `node tests/experiment-ui-tests.js`,
`node tests/animation-ui-tests.js`, `node tests/guided-ui-tests.js`, `node tests/shortcuts-ui-tests.js`,
`node tests/custom-ui-tests.js`, `node tests/site-tests.js`.

## Put it on GitHub Pages
Create a public repository, upload everything in this folder (not the folder itself), then Settings, Pages,
Deploy from a branch, `main`, `/ (root)`.

## Changelog, steps 6 to 9
- Step 6: keyboard shortcuts (1 to 6, O, I; Left, Right, Space), shortcut help panel, key hints on buttons, tooltips, disabled-button explanations, visible focus.
- Step 7: Guided Demo (the approved six steps), progress strip, before and after readings, Previous, Pause or Play, Next, Restart, completion message, Replay.
- Step 8: mode chooser and Change mode; Add Your Own Program (P7 onward), removal with confirmation, custom statistics; engine gained addProcess, removeProcess and canSwapIn.
- Step 9: Concept section with diagram and analogy, new section order, About, seven FAQ items, search, mobile menu, Exhibition mode, print styles, loading screen, 404 page.
