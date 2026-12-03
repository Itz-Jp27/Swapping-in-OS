/* Run with:  node tests/shortcuts-ui-tests.js   (needs: npm install jsdom)  Step 6. */
var assert = require('assert');
var H = require('./helpers.js'), T = H.text, click = H.click, key = H.key, $ = H.$;
var tests = [];
function test(name, opts, fn) { tests.push({ name: name, opts: opts, fn: fn }); }
function sel(w) { return w.Board.selectedId; }

test('Experiment: 1 to 6 select, O swaps out, I swaps in', { mode: 'exp' }, function (w) {
  key(w, '5'); assert.strictEqual(sel(w), 'P5');
  key(w, 'i'); assert.ok($(w, 'status').classList.contains('refused'));           // 224 MB does not fit
  key(w, '6'); key(w, 'I'); assert.strictEqual(H.ids(w, 'ram-column'), 'P1,P2,P3,P4,P6');
  key(w, '4'); key(w, 'o'); assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P4');
  key(w, '5'); key(w, 'O');                                                         // P5 is in storage: Swap Out is off
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P4');
  ['7', '8', '9', '0', 'x'].forEach(function (k) { var before = sel(w); key(w, k); assert.strictEqual(sel(w), before); });
  assert.ok(/Swap Ins: 1   Swap Outs: 1   Refused: 1/.test(T(w, 'counts')));
});

test('shortcuts are ignored while typing in a field', { mode: 'exp' }, function (w) {
  var input = $(w, 'custom-name');
  ['1', 'o', 'i'].forEach(function (k) { key(w, k, {}, input); });
  assert.strictEqual(sel(w), null);
  var sizeInput = $(w, 'custom-size'); key(w, '2', {}, sizeInput); assert.strictEqual(sel(w), null);
  var search = $(w, 'site-search'); key(w, '3', {}, search); assert.strictEqual(sel(w), null);
});

test('shortcuts are ignored with Ctrl, Alt, Meta or Shift held, and when repeated', { mode: 'exp' }, function (w) {
  [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { shiftKey: true }].forEach(function (m) { key(w, '1', m); });
  assert.strictEqual(sel(w), null);
  key(w, '1', { repeat: true }); assert.strictEqual(sel(w), null);
  var e = key(w, '1', { ctrlKey: true }); assert.strictEqual(e.defaultPrevented, false);
});

test('shortcuts are ignored while a modal is open', { mode: 'exp' }, function (w) {
  click(w, '#btn-reset');
  key(w, '1'); assert.strictEqual(sel(w), null);
  click(w, '#reset-cancel');
  key(w, '1'); assert.strictEqual(sel(w), 'P1');
});

test('shortcuts are ignored while the search results are open', { mode: 'exp' }, function (w) {
  var s = $(w, 'site-search'); s.value = 'swap'; s.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(w.document.documentElement.classList.contains('search-open'));
  key(w, '1'); assert.strictEqual(sel(w), null);
  key(w, 'Escape', {}, s); assert.ok(!w.document.documentElement.classList.contains('search-open'));
  key(w, '1'); assert.strictEqual(sel(w), 'P1');
});

test('shortcuts are ignored while a move is in progress', { mode: 'exp', animate: true }, function (w, anims) {
  key(w, '2'); key(w, 'o');
  assert.strictEqual(w.Board.busy, true);
  key(w, '1'); assert.strictEqual(sel(w), 'P2');
  key(w, 'i'); assert.strictEqual(w.Board.engine.getState().counters.swapIns, 0);
  H.finishMoves(anims);
  key(w, 'i'); assert.strictEqual(w.Board.engine.getState().counters.swapIns, 1);
});

test('Guided Demo: arrows step, Space pauses and plays and never scrolls the page', { mode: 'guided', startMs: 100000 }, function (w) {
  key(w, 'ArrowRight'); assert.strictEqual(w.Guided.state().pos, 1);
  key(w, 'ArrowRight'); assert.strictEqual(w.Guided.state().pos, 2);
  key(w, 'ArrowLeft'); assert.strictEqual(w.Guided.state().pos, 1);
  var e = key(w, ' ');
  assert.strictEqual(e.defaultPrevented, true);       // stops the page scrolling
  assert.strictEqual(w.Guided.state().playing, true);
  key(w, ' '); assert.strictEqual(w.Guided.state().playing, false);
  var onButton = key(w, ' ', {}, $(w, 'g-next'));     // Space on a focused button keeps its normal job
  assert.strictEqual(onButton.defaultPrevented, false);
  var pos = w.Guided.state().pos;                      // Play ran step 2 straight away
  assert.strictEqual(pos, 2);
  key(w, 'ArrowLeft', {}, $(w, 'site-search')); assert.strictEqual(w.Guided.state().pos, pos);   // typing in search
  var snap = JSON.stringify(w.Board.engine.getState());
  key(w, '1'); key(w, 'o'); key(w, 'i');               // Experiment keys do nothing here
  assert.strictEqual(JSON.stringify(w.Board.engine.getState()), snap);
});

test('Space is not captured outside Guided Demo (the page can still scroll)', { mode: 'exp' }, function (w) {
  assert.strictEqual(key(w, ' ').defaultPrevented, false);
  click(w, '#change-mode');
  assert.strictEqual(key(w, ' ').defaultPrevented, false);
  key(w, '1'); key(w, 'ArrowRight');                  // no mode chosen: nothing happens
  assert.strictEqual(w.Modes.current, 'none');
});

test('shortcuts work after switching modes and back, with no duplicate handling', { mode: 'exp', startMs: 100000 }, function (w) {
  click(w, '#change-mode'); click(w, '#choose-guided'); key(w, 'ArrowRight'); assert.strictEqual(w.Guided.state().pos, 1);
  click(w, '#change-mode'); click(w, '#choose-exp');
  key(w, '1'); assert.strictEqual(sel(w), 'P1');
  key(w, 'o'); assert.strictEqual(w.Board.engine.getState().counters.swapOuts, 1);   // once, not twice
  click(w, '#change-mode'); click(w, '#choose-guided');
  key(w, 'ArrowRight'); assert.strictEqual(w.Guided.state().pos, 1);               // one step per key press
});

test('clicking a button with the mouse lets go of it, so Space does not press it again', { mode: 'guided', startMs: 100000 }, function (w) {
  var next = $(w, 'g-next'); next.focus();
  var ev = new w.MouseEvent('click', { bubbles: true, detail: 1 }); next.dispatchEvent(ev);
  assert.notStrictEqual(w.document.activeElement, next);
});

test('shortcut help and hints are shown', { mode: 'exp' }, function (w) {
  assert.ok(w.document.querySelector('.shortcuts summary'));
  assert.strictEqual($(w, 'shortcuts-exp').hidden, false);
  assert.strictEqual($(w, 'shortcuts-guided').hidden, true);
  assert.ok($(w, 'btn-out').querySelector('kbd').textContent === 'O' && $(w, 'btn-in').querySelector('kbd').textContent === 'I');
  assert.ok(/Previous/.test(T(w, 'g-prev')) && w.document.getElementById('g-prev').title);
  click(w, '#change-mode'); click(w, '#choose-guided');
  assert.strictEqual($(w, 'shortcuts-guided').hidden, false);
});

H.run('shortcut tests', tests);
