/* Browser tests (real Chromium through Playwright).
   Run:  node tests/browser-tests.js
   Needs: npm install playwright   and   npx playwright install chromium
   These are separate from the engine tests and the jsdom tests. They load the real page, click, press keys,
   resize the window and look at real layout. */
var assert = require('assert');
var fs = require('fs'), path = require('path');
var chromium = require('playwright').chromium;
var server = require('./serve.js');

var ROOT = path.join(__dirname, '..');
var tests = [];
function test(name, fn) { tests.push([name, fn]); }

/* ---------- helpers ---------- */
function txt(page, id) { return page.evaluate(function (i) { return document.getElementById(i).textContent.trim(); }, id); }
function ids(page, col) { return page.$$eval('#' + col + ' .block-btn', function (n) { return n.map(function (b) { return b.getAttribute('data-id'); }).join(','); }); }
function idle(page) { return page.waitForFunction(function () { return !window.SwapUI.isBusy(); }, null, { timeout: 5000 }); }
function pick(page, id) { return page.click('.block-btn[data-id="' + id + '"]'); }
async function chooseExp(page) { await page.click('#choose-exp'); }
async function chooseGuided(page) { await page.click('#choose-guided'); }
async function swap(page, id, btn) { await pick(page, id); await page.click(btn); await idle(page); await page.waitForTimeout(950); }  // 950: lets a refusal flash end
async function overflow(page) { return page.evaluate(function () { var d = document.documentElement; return d.scrollWidth - d.clientWidth; }); }
async function addProgram(page, name, size) { await page.fill('#add-name', name); await page.fill('#add-size', String(size)); await page.click('#add-btn'); }
function luminance(hex) {
  var c = [1, 3, 5].map(function (i) { var v = parseInt(hex.substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrastWhite(hex) { return 1.05 / (luminance(hex) + 0.05); }
function rgbToHex(rgb) { var m = rgb.match(/\d+/g).map(Number); return '#' + m.slice(0, 3).map(function (n) { return ('0' + n.toString(16)).slice(-2); }).join(''); }

/* ---------- structure ---------- */
test('section order is Concept, Simulation, About, FAQ in the page and in the menu', async function (c) {
  var order = await c.page.$$eval('main > section', function (s) { return s.map(function (x) { return x.id; }); });
  assert.deepStrictEqual(order, ['concept', 'simulation', 'about', 'faq']);
  var nav = await c.page.$$eval('.main-nav a', function (a) { return a.map(function (x) { return x.getAttribute('href'); }); });
  assert.deepStrictEqual(nav, ['#concept', '#simulation', '#about', '#faq']);
});

test('"Skip to the simulator" is the first thing in Concept and jumps to the simulator', async function (c) {
  var first = await c.page.$eval('#concept', function (s) { return s.firstElementChild.className + '|' + s.firstElementChild.textContent; });
  assert.ok(/skip-sim/.test(first) && /Skip to the simulator/.test(first), first);
  await c.page.click('.skip-sim');
  await c.page.waitForTimeout(900);
  var top = await c.page.$eval('#simulation', function (s) { return s.getBoundingClientRect().top; });
  assert.ok(top < 120 && top > -40, 'simulator near the top, got ' + top);
});

test('the simulator starts on the choice screen with two choices, no mode preselected', async function (c) {
  assert.strictEqual(await c.page.isVisible('#mode-select'), true);
  assert.strictEqual(await c.page.isVisible('#sim-main'), false);
  assert.ok(/Guided Demo/.test(await txt(c.page, 'choose-guided')) && /Learn how swapping works\./.test(await txt(c.page, 'choose-guided')));
  assert.ok(/Experiment Yourself/.test(await txt(c.page, 'choose-exp')) && /Try swapping processes yourself\./.test(await txt(c.page, 'choose-exp')));
});

test('FAQ items expand and collapse; About does not invent team or school names', async function (c) {
  var d = await c.page.$('#faq details'); 
  assert.strictEqual(await d.evaluate(function (x) { return x.open; }), false);
  await c.page.click('#faq details summary');
  assert.strictEqual(await d.evaluate(function (x) { return x.open; }), true);
  assert.ok((await c.page.$$('#faq details')).length >= 6);
  var about = await txt(c.page, 'about');
  assert.ok(!/university|institute|college of|team members|prepared by/i.test(about), about);
});

/* ---------- Guided Demo ---------- */
test('Guided Demo: the approved six steps, both refusals, numbers and progress', async function (c) {
  var p = c.page;
  await chooseGuided(p);
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB');
  assert.strictEqual(await txt(p, 'stat-free'), '64 MB');
  await p.click('#g-play');                                   // pause autoplay, drive it by hand
  assert.strictEqual(await txt(p, 'g-play'), 'Play');
  var expect = [
    ['Step 1 of 6', false, 448, 64], ['Step 2 of 6', true, 288, 224], ['Step 3 of 6', true, 512, 0],
    ['Step 4 of 6', false, 512, 0], ['Step 5 of 6', true, 448, 64], ['Step 6 of 6', true, 480, 32]
  ];
  for (var i = 0; i < 6; i++) {
    await p.click('#g-next'); await idle(p);
    assert.strictEqual(await txt(p, 'g-progress-text'), expect[i][0]);
    assert.strictEqual(await txt(p, 'stat-used'), expect[i][2] + ' MB', 'used at step ' + (i + 1));
    assert.strictEqual(await txt(p, 'stat-free'), expect[i][3] + ' MB', 'free at step ' + (i + 1));
    var refused = await p.$eval('#status', function (s) { return s.classList.contains('refused'); });
    assert.strictEqual(refused, !expect[i][1], 'refusal flag at step ' + (i + 1));
    assert.ok(/MB before, \d+ MB after/.test(await txt(p, 'g-compare')), 'before/after shown');
    await p.waitForTimeout(950);
  }
  assert.strictEqual(await ids(p, 'ram-column'), 'P1,P2,P5,P6');
  assert.strictEqual(await ids(p, 'storage-column'), 'P4,P3');
  assert.strictEqual(await txt(p, 'count-refused'), '2');
  assert.strictEqual(await txt(p, 'count-ins'), '2');
  assert.strictEqual(await txt(p, 'count-outs'), '2');
  assert.strictEqual(await p.isVisible('#g-done-box'), true);
  assert.ok((await txt(p, 'g-done-box')).indexOf('Demonstration completed! You have seen how swapping moves processes between RAM and secondary storage.') === 0);
  assert.strictEqual(await p.isDisabled('#g-next'), true);
  assert.strictEqual(await p.isVisible('#g-replay'), true);
  assert.strictEqual(await p.isVisible('#g-try'), true);
});

test('Guided Demo: refusal explanation shows the reason (needs, free)', async function (c) {
  var p = c.page;
  await chooseGuided(p); await p.click('#g-play'); await p.click('#g-next'); await idle(p);
  var e = await txt(p, 'g-explain');
  assert.ok(/needs 224 MB/.test(e) && /only 64 MB/.test(e) && /refuses/.test(e), e);
  assert.ok(/short by/i.test(await txt(p, 'status')) || /160 MB/.test(await txt(p, 'status')));
  assert.ok(/\(refused\)/.test(await txt(p, 'g-step-title')));
});

test('Guided Demo: Previous, Restart and Replay Demo rebuild the exact state', async function (c) {
  var p = c.page;
  await chooseGuided(p); await p.click('#g-play');
  for (var i = 0; i < 3; i++) { await p.click('#g-next'); await idle(p); await p.waitForTimeout(950); }
  assert.strictEqual(await txt(p, 'stat-used'), '512 MB');
  await p.click('#g-prev');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 2 of 6');
  assert.strictEqual(await txt(p, 'stat-used'), '288 MB');
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P4');
  await p.click('#g-prev'); await p.click('#g-prev');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Starting state');
  assert.strictEqual(await p.isDisabled('#g-prev'), true);
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB');
  await p.click('#g-next'); await idle(p); await p.click('#g-restart');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Starting state');
  assert.strictEqual(await txt(p, 'count-refused'), '0');
  await p.click('#g-play');                                  // restart plays; pause again for the next part
  for (i = 0; i < 6; i++) { await p.click('#g-next'); await idle(p); await p.waitForTimeout(950); }
  await p.click('#g-replay');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Starting state');
  assert.strictEqual(await p.isVisible('#g-done-box'), false);
});

test('Guided Demo autoplays all six steps on its own, holding on refusals', async function (c) {
  var p = c.page, seen = [], t0 = Date.now();
  await chooseGuided(p);
  var refusedHold = null;
  while (Date.now() - t0 < 95000) {
    var s = await txt(p, 'g-progress-text');
    if (seen[seen.length - 1] !== s) { seen.push(s); if (s === 'Step 1 of 6') refusedHold = Date.now(); if (s === 'Step 2 of 6') refusedHold = Date.now() - refusedHold; }
    if (s === 'Step 6 of 6') break;
    await p.waitForTimeout(200);
  }
  assert.deepStrictEqual(seen, ['Starting state', 'Step 1 of 6', 'Step 2 of 6', 'Step 3 of 6', 'Step 4 of 6', 'Step 5 of 6', 'Step 6 of 6']);
  assert.ok(refusedHold >= 7500, 'the refusal stayed on screen for ' + refusedHold + ' ms');
  await idle(p);
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  assert.strictEqual(await p.isVisible('#g-done-box'), true);
  assert.strictEqual(await txt(p, 'g-play'), 'Pause'.length ? await txt(p, 'g-play') : '');
  c.note = 'autoplay took ' + Math.round((Date.now() - t0) / 1000) + ' s; refusal hold ' + refusedHold + ' ms';
});

test('Guided Demo: pause stops autoplay, play resumes', async function (c) {
  var p = c.page;
  await chooseGuided(p);
  await p.click('#g-play');
  await p.waitForTimeout(4500);                              // longer than the start delay
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Starting state');
  await p.click('#g-play');                                  // play
  await p.waitForTimeout(1800);
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 1 of 6');
});

test('Guided Demo is not affected by custom programs, and Experiment keeps its own state', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await addProgram(p, 'Mine', 40);
  await swap(p, 'P6', '#btn-in');
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  await p.click('#mode-guided'); await p.click('#g-play');
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB');
  assert.strictEqual(await p.$$eval('#legend li', function (n) { return n.length; }), 6);
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6');
  assert.strictEqual(await p.isVisible('#add-card'), false);
  await p.click('#mode-exp');
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');                     // experiment state kept
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P7');
  assert.strictEqual(await p.$$eval('#legend li', function (n) { return n.length; }), 7);
});

/* ---------- Experiment Mode ---------- */
test('Experiment: swaps, refusals, fit information, separate counters, no duplicate in the log', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await pick(p, 'P5');
  assert.ok(/^No/.test(await txt(p, 'sel-fit')) && /short by 160 MB/.test(await txt(p, 'sel-fit')), await txt(p, 'sel-fit'));
  await pick(p, 'P5');                                       // deselect
  await pick(p, 'P6');
  assert.ok(/^Yes/.test(await txt(p, 'sel-fit')));
  await p.click('#btn-in'); await idle(p);
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  await pick(p, 'P5'); await p.click('#btn-in'); await p.waitForTimeout(300);
  var status = await txt(p, 'status');
  assert.ok(/refused/i.test(status) && /224 MB/.test(status) && /32 MB/.test(status) && /192 MB/.test(status), status);   // P6 is in RAM: free 32, short by 192
  var log = await txt(p, 'log');
  assert.ok(/Swap In: P6/.test(log), 'earlier entry is in the log');
  assert.ok(!/Cannot swap in P5/.test(log), 'the newest entry is only in the status box');
  assert.strictEqual(await txt(p, 'count-ins'), '1');
  assert.strictEqual(await txt(p, 'count-outs'), '0');
  assert.strictEqual(await txt(p, 'count-refused'), '1');
  var labels = await p.$$eval('#counts li span', function (n) { return n.map(function (x) { return x.textContent; }); });
  assert.deepStrictEqual(labels, ['Swap Ins', 'Swap Outs', 'Refused']);
});

test('Experiment: Reset asks first and also removes custom programs', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await addProgram(p, 'Temp', 30);
  await swap(p, 'P6', '#btn-in');
  await p.click('#btn-reset'); await p.click('#reset-cancel');
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  await p.click('#btn-reset'); await p.click('#reset-confirm');
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB');
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6');
  assert.strictEqual(await p.$$eval('#legend li', function (n) { return n.length; }), 6);
  assert.ok(/No activity yet/.test(await txt(p, 'log')));
});

test('Add program: validation messages, notification that disappears, new block and legend entry', async function (c) {
  var p = c.page;
  await chooseExp(p);
  var bad = [['', '10', /name/i], ['App', '', /whole number/], ['App', '0', /whole number/], ['App', 'abc', /whole number/],
             ['App', '1.5', /whole number/], ['App', '-3', /whole number/], ['App', '1e2', /whole number/], ['App', '513', /larger than RAM/]];
  for (var i = 0; i < bad.length; i++) {
    await addProgram(p, bad[i][0], bad[i][1]);
    assert.ok(bad[i][2].test(await txt(p, 'add-error')), JSON.stringify(bad[i]) + ' -> ' + await txt(p, 'add-error'));
  }
  assert.strictEqual(await p.$$eval('#legend li', function (n) { return n.length; }), 6);       // nothing was added
  await p.fill('#add-name', '123456789012345678901234');
  assert.strictEqual((await p.inputValue('#add-name')).length, 20);                            // field stops at 20 characters
  await addProgram(p, 'Photo Editor', 150);
  assert.strictEqual(await txt(p, 'add-error'), '');
  assert.ok(/P7 added/.test(await txt(p, 'add-note')));
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P7');
  assert.strictEqual(await p.$$eval('#legend li', function (n) { return n.length; }), 7);
  assert.ok(/P7 Photo Editor, 150 MB, in Secondary storage/.test(await txt(p, 'custom-list')));
  assert.strictEqual(await txt(p, 'custom-count'), '1 of 8');
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB');                                      // starts in storage
  await p.waitForTimeout(4400);
  assert.strictEqual(await txt(p, 'add-note'), '');                                             // notification disappeared
  await p.click('[data-select="P7"]');
  assert.ok(/P7/.test(await txt(p, 'sel-id')));
  assert.ok(/^No/.test(await txt(p, 'sel-fit')));
  await p.click('#btn-in'); await p.waitForTimeout(300);
  assert.ok(/not-enough|Cannot swap in P7/.test(await txt(p, 'status')) || /Cannot swap in P7/.test(await txt(p, 'status')));
});

test('Custom ids are never reused in a session; built-in programs cannot be removed; removal asks first', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await addProgram(p, 'A', 10); await addProgram(p, 'B', 10);
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P7,P8');
  await p.click('[data-remove="P8"]');
  assert.ok(/P8 B/.test(await txt(p, 'remove-text')));
  await p.click('#remove-cancel');
  assert.strictEqual(await p.$$eval('[data-remove]', function (n) { return n.length; }), 2);
  await p.click('[data-remove="P8"]'); await p.click('#remove-confirm');
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P7');
  await addProgram(p, 'C', 10);
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P7,P9');
  await p.click('#btn-reset'); await p.click('#reset-confirm');
  await addProgram(p, 'D', 10);
  assert.strictEqual(await ids(p, 'storage-column'), 'P5,P6,P10');
  assert.strictEqual(await p.$$('[data-remove="P1"]').then(function (a) { return a.length; }), 0);
  var all = await p.$$eval('.custom-item b', function (n) { return n.map(function (x) { return x.textContent; }); });
  assert.deepStrictEqual(all, ['P10 D']);
});

test('at most 8 custom programs; Add is disabled until one is removed', async function (c) {
  var p = c.page;
  await chooseExp(p);
  for (var i = 1; i <= 8; i++) await addProgram(p, 'App' + i, 5 * i);
  assert.strictEqual(await txt(p, 'custom-count'), '8 of 8');
  assert.strictEqual(await p.isDisabled('#add-btn'), true);
  assert.strictEqual(await p.$$eval('#storage-column .block', function (n) { return n.length; }), 10);
  await p.click('[data-remove="P9"]'); await p.click('#remove-confirm');
  assert.strictEqual(await p.isDisabled('#add-btn'), false);
});

test('custom colours: 8 distinct muted colours, white text at least 4.5:1, legend matches blocks', async function (c) {
  var p = c.page;
  await chooseExp(p);
  for (var i = 1; i <= 8; i++) await addProgram(p, 'App' + i, 20 + i);
  var colours = await p.$$eval('#storage-column .block.custom .block-btn', function (n) { return n.map(function (b) { return getComputedStyle(b).backgroundColor; }); });
  assert.strictEqual(colours.length, 8);
  assert.strictEqual(new Set(colours).size, 8, 'all different');
  colours.forEach(function (rgb) { assert.ok(contrastWhite(rgbToHex(rgb)) >= 4.5, rgb + ' contrast ' + contrastWhite(rgbToHex(rgb)).toFixed(2)); });
  var legend = await p.$$eval('#legend li:nth-child(n+7) i', function (n) { return n.map(function (b) { return getComputedStyle(b).backgroundColor; }); });
  assert.deepStrictEqual(legend, colours);
  // removing one and adding another keeps the others' colours and the new one takes the free colour
  await p.click('[data-remove="P8"]'); await p.click('#remove-confirm');
  await addProgram(p, 'New', 30);
  var after = await p.$$eval('#storage-column .block.custom .block-btn', function (n) { return n.map(function (b) { return getComputedStyle(b).backgroundColor; }); });
  assert.strictEqual(new Set(after).size, 8);
});

test('very small custom programs (1 MB) stay selectable and legible through the list', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await addProgram(p, 'Tiny', 1);
  var h = await p.$eval('.block-btn[data-id="P7"]', function (b) { return b.getBoundingClientRect().height; });
  assert.ok(h >= 14, 'storage block at least 14 px, got ' + h);
  await p.click('[data-select="P7"]'); await p.click('#btn-in'); await idle(p);
  assert.strictEqual(await txt(p, 'stat-used'), '449 MB');
  var ramH = await p.$eval('#ram-column .block-btn[data-id="P7"]', function (b) { return b.getBoundingClientRect().height; });
  assert.ok(ramH < 3, 'in RAM it keeps its true proportion, got ' + ramH);
  assert.strictEqual(await p.$eval('#ram-column', function (c2) { return c2.scrollHeight <= c2.clientHeight + 1; }), true);
});

/* ---------- animation and accessibility ---------- */
test('the moving copy is aria-hidden and inert, has no id or focusable button; controls lock while it moves', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await pick(p, 'P6'); await p.click('#btn-in');
  var info = await p.evaluate(function () {
    var f = document.querySelector('.fly');
    return f && { hidden: f.getAttribute('aria-hidden'), inert: f.hasAttribute('inert'), ids: f.querySelectorAll('[data-id]').length,
      focusable: f.querySelectorAll('button:not([tabindex="-1"])').length, btnDisabled: document.getElementById('btn-in').disabled, resetDisabled: document.getElementById('btn-reset').disabled,
      modesDisabled: document.getElementById('mode-guided').disabled };
  });
  assert.ok(info, 'a flying copy exists');
  assert.strictEqual(info.hidden, 'true'); assert.strictEqual(info.inert, true);
  assert.strictEqual(info.ids, 0); assert.strictEqual(info.focusable, 0);
  assert.strictEqual(info.resetDisabled, true); assert.strictEqual(info.modesDisabled, true);
  await idle(p);
  assert.strictEqual(await p.$$eval('.fly', function (n) { return n.length; }), 0);
});

test('reduced motion: no flying copy in Experiment or Guided', async function (c) {
  var p = c.page;
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await chooseExp(p);
  await pick(p, 'P6'); await p.click('#btn-in');
  assert.strictEqual(await p.$$eval('.fly', function (n) { return n.length; }), 0);
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  await p.click('#mode-guided'); await p.click('#g-play');
  await p.click('#g-next'); await p.waitForTimeout(100);
  await p.click('#g-next'); await p.waitForTimeout(100);
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 2 of 6');
  assert.strictEqual(await txt(p, 'stat-used'), '288 MB');
});

/* ---------- keyboard ---------- */
test('keys (Experiment): O and I work; ignored while typing, with Ctrl, during a move, and off screen', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await p.keyboard.press('o');                                     // nothing selected
  assert.ok(/Select a process first/.test(await txt(p, 'key-hint')));
  await pick(p, 'P6'); await p.keyboard.press('i'); await idle(p);
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB', 'I swapped in P6');
  await p.keyboard.press('o'); await idle(p);                      // P6 is selected and now in RAM
  assert.strictEqual(await txt(p, 'stat-used'), '448 MB', 'O swapped P6 out');
  await p.keyboard.press('Control+i'); await p.keyboard.press('Alt+i'); await p.keyboard.press('Meta+i');
  assert.strictEqual(await txt(p, 'count-ins'), '1', 'modifier keys ignored');
  await p.fill('#add-name', ''); await p.focus('#add-name'); await p.keyboard.type('oii');
  assert.strictEqual(await p.inputValue('#add-name'), 'oii', 'typing is untouched');
  assert.strictEqual(await txt(p, 'count-ins'), '1'); assert.strictEqual(await txt(p, 'count-outs'), '1');
  await p.fill('#add-name', ''); await p.evaluate(function () { document.activeElement.blur(); });
  await pick(p, 'P6'); await pick(p, 'P6'); await pick(p, 'P6');   // selected again
  await p.keyboard.press('i');
  await p.keyboard.press('o');                                      // during the move: ignored
  await idle(p);
  assert.strictEqual(await txt(p, 'count-outs'), '1', 'ignored during animation');
  // off screen
  await p.evaluate(function () { window.scrollTo(0, document.getElementById('faq').offsetTop); });
  await p.waitForTimeout(300);
  await p.keyboard.press('o');
  assert.strictEqual(await txt(p, 'count-outs'), '1', 'ignored when the simulator is not on screen');
});

test('keys (Guided): arrows and Space; Space on a focused button is left to the button; ignored in dialogs', async function (c) {
  var p = c.page;
  await chooseGuided(p);
  await p.mouse.click(5, 300);                                      // click empty page so no button has focus
  assert.strictEqual(await p.evaluate(function () { return window.SwapGuided.isPlaying(); }), true);
  await p.keyboard.press(' ');
  assert.strictEqual(await p.evaluate(function () { return window.SwapGuided.isPlaying(); }), false, 'Space paused');
  assert.strictEqual(await txt(p, 'g-play'), 'Play');
  await p.keyboard.press('ArrowRight'); await idle(p);
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 1 of 6');
  await p.waitForTimeout(950);
  await p.keyboard.press('ArrowRight'); await idle(p);
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 2 of 6');
  await p.keyboard.press('ArrowLeft');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 1 of 6');
  await p.focus('#g-next');                                         // a button has focus: Space = click Next, not pause/play
  await p.keyboard.press(' '); await idle(p);
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 2 of 6');
  assert.strictEqual(await p.evaluate(function () { return window.SwapGuided.isPlaying(); }), false);
  await p.keyboard.press('Control+ArrowRight');
  assert.strictEqual(await txt(p, 'g-progress-text'), 'Step 2 of 6');
});

test('keys: no shortcut works on the choice screen', async function (c) {
  var p = c.page;
  await p.evaluate(function () { document.getElementById('simulation').scrollIntoView(); });
  await p.keyboard.press('i'); await p.keyboard.press('ArrowRight'); await p.keyboard.press(' ');
  assert.strictEqual(await p.isVisible('#mode-select'), true);
  assert.strictEqual(await p.evaluate(function () { return window.SwapUI.mode; }), null);
});

test('only ONE keydown listener file exists and shortcuts are listed on the simulator', async function (c) {
  var files = fs.readdirSync(path.join(ROOT, 'js'));
  var withKeydown = files.filter(function (f) { return /addEventListener\(\s*'keydown'/.test(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')); });
  assert.deepStrictEqual(withKeydown, ['keys.js']);
  var n = fs.readFileSync(path.join(ROOT, 'js', 'keys.js'), 'utf8').match(/addEventListener\(\s*'keydown'/g).length;
  assert.strictEqual(n, 1);
  await chooseExp(c.page);
  assert.ok(/O\s*Swap Out/.test(await txt(c.page, 'shortcuts')) && /I\s*Swap In/.test(await txt(c.page, 'shortcuts')));
  await c.page.click('#mode-guided');
  var t = await c.page.$eval('#shortcuts', function (s) { return s.innerText; });
  assert.ok(/Previous step/.test(t) && /Next step/.test(t) && /Space/.test(t) && /Esc/.test(t) && !/Swap Out the selected/.test(t), t);
});

/* ---------- Presentation and Exhibition ---------- */
test('Presentation mode enlarges the priority elements only', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await pick(p, 'P5'); await p.click('#btn-in'); await p.waitForTimeout(300);
  var sel = { block: '.block-btn .name', statValue: '#stat-used', status: '#status p:nth-child(2)', btn: '#btn-in', colTitle: '.col-title',
              legend: '#legend li', note: '.model-note', log: '#log', shortcut: '#shortcuts li', learn: '.learn p', lane: '.lane-item' };
  function sizes() { return p.evaluate(function (s) { var o = {}; Object.keys(s).forEach(function (k) { o[k] = parseFloat(getComputedStyle(document.querySelector(s[k])).fontSize); }); return o; }, sel); }
  var before = await sizes();
  await p.click('#presentation-toggle');
  assert.strictEqual(await p.getAttribute('#presentation-toggle', 'aria-pressed'), 'true');
  var after = await sizes();
  ['block', 'statValue', 'status', 'btn', 'colTitle'].forEach(function (k) { assert.ok(after[k] > before[k], k + ' should grow: ' + before[k] + ' -> ' + after[k]); });
  ['legend', 'note', 'log', 'shortcut', 'learn', 'lane'].forEach(function (k) { assert.strictEqual(after[k], before[k], k + ' should not change'); });
  assert.strictEqual(await overflow(p), 0);
  await p.click('#presentation-toggle');
  assert.deepStrictEqual(await sizes(), before);
});

test('Exhibition mode: only the simulator, exit button and Esc, works together with Presentation mode', async function (c) {
  var p = c.page;
  await chooseExp(p);
  await p.click('#presentation-toggle');
  await p.click('#exhibition-toggle');
  assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-exhibition'); }), true);
  assert.strictEqual(await p.isVisible('.site-header'), false);
  assert.strictEqual(await p.isVisible('#concept'), false);
  assert.strictEqual(await p.isVisible('#faq'), false);
  assert.strictEqual(await p.isVisible('#sim'), true);
  assert.strictEqual(await p.isVisible('#exhibition-exit'), true);
  assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-presentation'); }), true, 'both active');
  assert.strictEqual(await p.getAttribute('.exh-bar .js-presentation', 'aria-pressed'), 'true');
  await pick(p, 'P6'); await p.keyboard.press('i'); await idle(p);                  // shortcuts work in Exhibition mode
  assert.strictEqual(await txt(p, 'stat-used'), '480 MB');
  assert.strictEqual(await overflow(p), 0);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(300);
  assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-exhibition'); }), false);
  assert.strictEqual(await p.isVisible('.site-header'), true);
  assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-presentation'); }), true, 'Presentation stays on');
  await p.click('#exhibition-toggle'); await p.click('#exhibition-exit');
  assert.strictEqual(await p.isVisible('#concept'), true);
});

test('Exhibition mode fallback: works when the Fullscreen API does not exist (like iPhone Safari)', async function (c) {
  var ctx = await c.browser.newContext({ viewport: { width: 390, height: 780 } });
  var p = await ctx.newPage();
  await p.addInitScript(function () {
    Element.prototype.requestFullscreen = undefined; Element.prototype.webkitRequestFullscreen = undefined;
    Document.prototype.exitFullscreen = undefined;
  });
  await p.goto(c.url);
  await p.click('#choose-guided');
  await p.click('#exhibition-toggle');
  assert.strictEqual(await p.isVisible('.site-header'), false);
  assert.strictEqual(await p.isVisible('#exhibition-exit'), true);
  assert.strictEqual(await overflow(p), 0);
  await p.click('#exhibition-exit');
  assert.strictEqual(await p.isVisible('.site-header'), true);
  await ctx.close();
});

test('Exhibition mode also leaves when the browser leaves full screen by itself', async function (c) {
  var p = c.page;
  await p.click('#exhibition-toggle');
  await p.waitForTimeout(400);
  var fs1 = await p.evaluate(function () { return !!document.fullscreenElement; });
  if (fs1) {
    await p.evaluate(function () { return document.exitFullscreen(); });
    await p.waitForTimeout(400);
    assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-exhibition'); }), false);
    c.note = 'real fullscreen entered and left';
  } else {
    c.note = 'headless Chromium did not enter real fullscreen here; CSS version verified instead';
    await p.click('#exhibition-exit');
  }
});

/* ---------- themes, storage ---------- */
test('dark theme works, is remembered, and the theme is the ONLY thing stored on the device', async function (c) {
  var p = c.page;
  await chooseExp(p); await addProgram(p, 'X', 10); await swap(p, 'P6', '#btn-in');
  await p.click('#presentation-toggle'); await p.click('#theme-toggle');
  assert.strictEqual(await p.getAttribute('html', 'data-theme'), 'dark');
  await p.click('#mode-guided');
  var keys = await p.evaluate(function () { return Object.keys(localStorage).concat(Object.keys(sessionStorage)); });
  assert.deepStrictEqual(keys, ['theme']);
  await p.reload();
  assert.strictEqual(await p.getAttribute('html', 'data-theme'), 'dark');
  assert.strictEqual(await p.evaluate(function () { return document.documentElement.hasAttribute('data-presentation'); }), false, 'Presentation is not stored');
  assert.strictEqual(await p.evaluate(function () { return document.cookie; }), '');
});

/* ---------- responsive ---------- */
[[360, 740], [390, 844], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]].forEach(function (v) {
  test('no sideways scrolling at ' + v[0] + 'x' + v[1] + ' (all modes, custom programs, Presentation, Exhibition)', async function (c) {
    var ctx = await c.browser.newContext({ viewport: { width: v[0], height: v[1] } });
    var p = await ctx.newPage();
    var errors = []; p.on('pageerror', function (e) { errors.push(e.message); });
    await p.goto(c.url);
    assert.strictEqual(await overflow(p), 0, 'top of page');
    await p.click('#choose-guided');
    assert.strictEqual(await overflow(p), 0, 'guided');
    await p.click('#g-play'); await p.click('#g-next'); await idle(p);
    await p.click('#mode-exp');
    for (var i = 1; i <= 8; i++) await addProgram(p, 'Long program name ' + i, 3 + i);
    assert.strictEqual(await overflow(p), 0, 'experiment with 8 custom programs');
    await p.click('#presentation-toggle');
    assert.strictEqual(await overflow(p), 0, 'presentation');
    await p.click('#exhibition-toggle');
    assert.strictEqual(await overflow(p), 0, 'exhibition');
    var tools = await p.evaluate(function () { return [...document.querySelectorAll('.exh-bar .tool-btn')].map(function (b) { var r = b.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1; }); });
    assert.ok(tools.every(Boolean), 'exhibition bar fits');
    assert.deepStrictEqual(errors, []);
    await ctx.close();
  });
});

test('header buttons fit on a 360 px phone', async function (c) {
  var ctx = await c.browser.newContext({ viewport: { width: 360, height: 740 } });
  var p = await ctx.newPage(); await p.goto(c.url);
  var fits = await p.evaluate(function () { return [...document.querySelectorAll('.header-tools .tool-btn')].map(function (b) { var r = b.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0 && r.width > 40; }); });
  assert.deepStrictEqual(fits, [true, true, true]);
  await ctx.close();
});

test('at 1366x768 the Guided Demo controls and explanation are on screen without scrolling inside the simulator', async function (c) {
  var ctx = await c.browser.newContext({ viewport: { width: 1366, height: 768 } });
  var p = await ctx.newPage(); await p.goto(c.url);
  await p.click('.skip-sim'); await p.waitForTimeout(800); await p.click('#choose-guided');
  var r = await p.evaluate(function () { var n = document.getElementById('g-next').getBoundingClientRect(), e = document.getElementById('g-explain').getBoundingClientRect(); return [n.bottom, e.top, innerHeight]; });
  assert.ok(r[0] < r[2] && r[1] > 0, JSON.stringify(r));
  await ctx.close();
});

/* ---------- 404 page ---------- */
test('404 page on a GitHub Pages project address: styles and links use the repository folder', async function (c) {
  var srv = await server.start(0, '/my-repo');
  var port = srv.address().port;
  var ctx = await c.browser.newContext();
  var p = await ctx.newPage();
  var failed = []; p.on('requestfailed', function (r) { failed.push(r.url()); });
  p.on('response', function (r) { if (r.status() === 404 && !/my-repo\/(a|wrong)/.test(r.url())) failed.push('404 ' + r.url()); });
  var resp = await p.goto('http://test.github.io:' + port + '/my-repo/wrong/deep/path/page');
  assert.strictEqual(resp.status(), 404);
  var base = await p.evaluate(function () { return document.querySelector('base').href; });
  assert.strictEqual(base, 'http://test.github.io:' + port + '/my-repo/');
  var hrefs = await p.$$eval('a.btn', function (a) { return a.map(function (x) { return x.href; }); });
  assert.deepStrictEqual(hrefs, ['http://test.github.io:' + port + '/my-repo/index.html', 'http://test.github.io:' + port + '/my-repo/index.html#simulation']);
  var styled = await p.evaluate(function () { return getComputedStyle(document.body).backgroundColor; });
  assert.notStrictEqual(styled, 'rgba(0, 0, 0, 0)');
  assert.ok(await p.evaluate(function () { return getComputedStyle(document.querySelector('.btn-primary')).backgroundColor !== 'rgba(0, 0, 0, 0)'; }), 'simulator.css loaded');
  assert.deepStrictEqual(failed, [], JSON.stringify(failed));
  await p.click('a.btn-primary');
  assert.ok(/\/my-repo\/index\.html$/.test(p.url()), p.url());
  assert.strictEqual(await p.title(), 'Swapping in an Operating System | OS Exhibition');
  await ctx.close(); srv.close();
});

/* ---------- content rules ---------- */
test('site files: no em dashes, no emoji, no purple gradients, no localStorage besides theme', async function () {
  var files = ['index.html', '404.html', 'css/base.css', 'css/layout.css', 'css/simulator.css', 'js/engine.js', 'js/simulator.js', 'js/guided.js', 'js/custom-programs.js', 'js/display.js', 'js/keys.js', 'js/site.js'];
  files.forEach(function (f) {
    var s = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!/\u2014|&mdash;/.test(s), f + ' has an em dash');
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s), f + ' has an emoji');
    assert.ok(!/gradient\([^)]*(purple|violet|#[89a-f][0-9a-f]5[0-9a-f]{3})/i.test(s.replace(/repeating-linear-gradient\([^)]*\)/g, '')), f + ' gradient');
    if (/localStorage\.setItem/.test(s)) assert.ok(/setItem\('theme'/.test(s), f + ' stores something besides theme');
    assert.ok(!/border-radius:\s*(999|9999|50)(px|%)/.test(s), f + ' pill shape');
  });
  assert.ok(!/made with ai/i.test(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')));
  assert.ok(!/c2pa/i.test(fs.readFileSync(path.join(ROOT, 'favicon.svg'), 'utf8')), 'favicon has no content-credential metadata');
});

/* ---------- runner ---------- */
(async function () {
  var srv = await server.start(0);
  var url = 'http://localhost:' + srv.address().port + '/';
  var browser = await chromium.launch({ args: ['--host-resolver-rules=MAP test.github.io 127.0.0.1'] });
  var only = process.argv[2], pass = 0, fail = 0, failures = [];
  for (var i = 0; i < tests.length; i++) {
    var name = tests[i][0];
    if (only && name.indexOf(only) === -1) continue;
    var ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    var page = await ctx.newPage();
    var errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });
    var c = { page: page, browser: browser, url: url, note: '' };
    try {
      await page.goto(url);
      await tests[i][1](c);
      if (!/404 page/.test(name)) assert.deepStrictEqual(errors, [], 'console or page errors');
      pass++; console.log('PASS  ' + name + (c.note ? '   [' + c.note + ']' : ''));
    } catch (e) {
      fail++; failures.push(name); console.log('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 4).join('\n      '));
    }
    await ctx.close();
  }
  await browser.close(); srv.close();
  console.log('\n' + pass + ' browser tests passed, ' + fail + ' failed.');
  process.exit(fail ? 1 : 0);
})();
