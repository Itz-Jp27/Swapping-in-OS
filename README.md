# Swapping in an Operating System (exhibition site)

Plain HTML, CSS and JavaScript. No build step, no backend. Works on GitHub Pages.

## Run it on your computer

Option A: open `index.html` in a browser. Everything works, except the 404 page (only a web server shows it).

Option B (closer to GitHub Pages): in this folder run

    node tests/serve.js 8080

then open http://localhost:8080 . Node.js is the only thing you need for this.

## Run the tests

    npm install              (once: installs jsdom and playwright, only used by the tests)
    npx playwright install chromium     (once)

    npm run test:engine      memory rules only, no browser (fast)
    npm run test:jsdom       simulated browser pages
    npm run test:browser     real Chromium: clicks, keys, resizing, 404 page (takes about 3 minutes, one test plays the whole 40 second demo)

## Files

    index.html            the page (Concept, Simulation, About, FAQ)
    404.html              GitHub Pages "not found" page (see the REPO_NAME line inside)
    favicon.svg
    css/base.css          colours, fonts, basic elements
    css/layout.css        header, sections, footer
    css/simulator.css     simulator, Guided Demo, custom programs, Presentation and Exhibition mode
    js/engine.js          the memory rules (no page code). Used by both modes, one engine each
    js/simulator.js       drawing, Experiment Mode, animation, mode switching
    js/guided.js          Guided Demo (own engine, fixed six steps)
    js/custom-programs.js "Add your own program" form and list
    js/display.js         Presentation mode and Exhibition mode
    js/keys.js            the single keyboard listener
    js/site.js            theme toggle, scroll progress, menu highlight
    tests/                engine, jsdom and browser tests

## Settings you may want to change

* `js/guided.js` top: `START_DELAY`, `DWELL_OK`, `DWELL_REFUSED` (reading time after each step in milliseconds) and `HOLD_ON_REFUSAL` (true = autoplay waits for you after each refused step).
* `404.html` top: `REPO_NAME`. Put your repository name there (for example `'os-swapping'`).
* Footer date in `index.html`: change it each time you publish.
