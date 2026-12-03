/* Run with:  node tests/guided-ui-tests.js   (needs: npm install jsdom)  Step 7 and the mode switching of Step 8. */
var assert = require('assert');
var H = require('./helpers.js');
var script = require('../js/guided-script.js');
var T = H.text, click = H.click;

function reading(w) { return { used: T(w, 'stat-used'), free: T(w, 'stat-free') }; }
function check(w, k) {   // page shows the table row for step k, and the board matches its own engine
  var e = script.expected[k], s = w.Board.engine.getState();
  assert.strictEqual(T(w, 'stat-used'), e.used + ' MB', 'used at step ' + k);
  assert.strictEqual(T(w, 'stat-free'), e.free + ' MB', 'free at step ' + k);
  assert.strictEqual(s.used, e.used);
  assert.strictEqual(H.ids(w, 'ram-column'), s.ram.map(function (p) { return p.id; }).join(','));
  assert.strictEqual(H.ids(w, 'storage-column'), s.storage.map(function (p) { return p.id; }).join(','));
}
var tests = [];
function test(name, opts, fn) { tests.push({ name: name, opts: opts, fn: fn }); }

test('script is the approved six steps', {}, function () {
  assert.deepStrictEqual(script.steps.map(function (s) { return s.action + ' ' + s.id; }),
    ['swapIn P5', 'swapOut P4', 'swapIn P5', 'swapIn P6', 'swapOut P3', 'swapIn P6']);
  assert.deepStrictEqual(script.steps.map(function (s) { return s.refused; }), [true, false, false, true, false, false]);
});

test('entering Guided Demo starts at step 0, auto-plays, and stops at the first refusal', { mode: 'guided' }, function (w) {
  check(w, 0);
  assert.strictEqual(w.document.querySelectorAll('#g-progress li').length, 6);
  assert.strictEqual(w.document.querySelectorAll('#g-progress li.refused').length, 2);
  assert.ok(/Starting state/.test(T(w, 'g-title')));
  return H.wait(80).then(function () {
    var st = w.Guided.state();
    assert.strictEqual(st.pos, 1);
    assert.strictEqual(st.playing, false);          // paused on the refusal
    assert.strictEqual(st.timerPending, false);
    check(w, 1);
    assert.ok(/Step 1 of 6/.test(T(w, 'g-title')));
  });
});

test('every step matches the memory table exactly (using Next)', { mode: 'guided', startMs: 100000 }, function (w) {
  for (var k = 1; k <= 6; k++) {
    click(w, '#g-next');
    var r = w.Guided.state().results[k - 1];
    assert.strictEqual(r.ok, !script.steps[k - 1].refused, 'step ' + k + ' outcome');
    check(w, k);
    assert.ok(new RegExp('Step ' + k + ' of 6').test(T(w, 'g-title')));
    assert.ok(T(w, 'g-before').length > 5 && T(w, 'g-after').length > 5);
  }
  assert.strictEqual(w.Guided.state().completed, true);
});

test('refused steps explain the exact shortage', { mode: 'guided', startMs: 100000 }, function (w) {
  click(w, '#g-next');
  var t1 = T(w, 'g-text');
  assert.ok(/P5 Video Editor requires 224 MB, but only 64 MB is available/.test(t1), t1);
  assert.ok(/cannot bring this process into RAM yet/.test(t1) && /short by 160 MB/.test(t1) && /swap out another process first/.test(t1));
  click(w, '#g-next'); click(w, '#g-next');
  click(w, '#g-next');
  var t4 = T(w, 'g-text');
  assert.ok(/P6 Terminal requires 32 MB, but only 0 MB is available/.test(t4) && /short by 32 MB/.test(t4), t4);
  assert.ok(/refused/.test(T(w, 'g-title')));
  assert.strictEqual(T(w, 'g-after').indexOf('nothing moved') !== -1, true);
});

test('Previous and Restart restore the right state, and the demo is not corrupted by going back', { mode: 'guided', startMs: 100000 }, function (w) {
  for (var i = 0; i < 4; i++) click(w, '#g-next');
  click(w, '#g-prev'); check(w, 3);
  click(w, '#g-prev'); check(w, 2);
  click(w, '#g-next'); check(w, 3);               // forward again after going back
  click(w, '#g-next'); check(w, 4);
  click(w, '#g-prev'); click(w, '#g-prev'); click(w, '#g-prev'); click(w, '#g-prev'); check(w, 0);
  assert.strictEqual(w.document.getElementById('g-prev').disabled, true);
  for (i = 0; i < 6; i++) click(w, '#g-next');
  assert.strictEqual(w.document.getElementById('g-next').disabled, true);
  click(w, '#g-restart'); check(w, 0);
  assert.strictEqual(w.Guided.state().pos, 0);
  assert.strictEqual(w.Guided.state().completed, false);
  assert.strictEqual(w.Board.engine.getState().counters.swapIns, 0);
  assert.strictEqual(w.Board.engine.getHistory().length, 0);
});

test('Pause and Play: auto-play stops at each refusal and resumes on Play', { mode: 'guided' }, function (w) {
  return H.wait(60).then(function () {
    assert.strictEqual(w.Guided.state().pos, 1);
    click(w, '#g-play');                            // resume after the refusal
    return H.wait(120);
  }).then(function () {
    assert.strictEqual(w.Guided.state().pos, 4);     // ran steps 2 and 3, then stopped at the step 4 refusal
    assert.strictEqual(w.Guided.state().playing, false);
    check(w, 4);
    click(w, '#g-play');
    return H.wait(120);
  }).then(function () {
    assert.strictEqual(w.Guided.state().pos, 6);
    assert.strictEqual(w.Guided.state().completed, true);
    check(w, 6);
  });
});

test('Pause stops the clock, Play restarts it', { mode: 'guided', startMs: 100000, readMs: 40 }, function (w) {
  click(w, '#g-next'); click(w, '#g-next');         // step 2 done, paused
  click(w, '#g-play');                              // play: runs step 3 now
  assert.strictEqual(w.Guided.state().pos, 3);
  click(w, '#g-play');                              // pause before the next timer fires
  assert.strictEqual(w.Guided.state().playing, false);
  assert.strictEqual(w.Guided.state().timerPending, false);
  return H.wait(100).then(function () { assert.strictEqual(w.Guided.state().pos, 3); });
});

test('completion message, Replay and Try Experiment Yourself', { mode: 'guided', startMs: 100000 }, function (w) {
  assert.strictEqual(w.document.getElementById('g-done').hidden, true);
  for (var i = 0; i < 6; i++) click(w, '#g-next');
  var done = w.document.getElementById('g-done');
  assert.strictEqual(done.hidden, false);
  assert.ok(done.textContent.indexOf('Demonstration completed! You have seen how swapping moves processes between RAM and secondary storage.') !== -1);
  click(w, '#g-replay');
  assert.strictEqual(w.Guided.state().pos, 0);
  assert.strictEqual(w.document.getElementById('g-done').hidden, true);
  check(w, 0);
  for (i = 0; i < 6; i++) click(w, '#g-next');
  click(w, '#g-try-exp');
  assert.strictEqual(w.Modes.current, 'exp');
  assert.strictEqual(w.document.getElementById('experiment-panel').hidden, false);
  assert.strictEqual(w.document.getElementById('guided-panel').hidden, true);
});

test('Next and Previous do not advance while a move is still animating', { mode: 'guided', startMs: 100000, animate: true }, function (w, anims) {
  click(w, '#g-next');                              // step 1 refused, no movement
  click(w, '#g-next');                              // step 2 swap out: animation starts
  assert.strictEqual(w.Board.busy, true);
  assert.strictEqual(w.Guided.state().pos, 2);
  assert.strictEqual(w.document.getElementById('g-next').disabled, true);
  assert.strictEqual(w.document.getElementById('g-prev').disabled, true);
  w.Guided.next(); w.Guided.prev(); w.Guided.toggle();
  assert.strictEqual(w.Guided.state().pos, 2, 'ignored while busy');
  H.finishMoves(anims);
  assert.strictEqual(w.Board.busy, false);
  assert.strictEqual(w.document.getElementById('g-next').disabled, false);
  check(w, 2);
});

test('auto-play waits for a running move before scheduling the next step', { mode: 'guided', startMs: 100000, readMs: 30, animate: true }, function (w, anims) {
  click(w, '#g-next'); click(w, '#g-next');         // pos 2, animation running
  w.document.getElementById('g-play').click();      // Play while busy: should not jump ahead
  assert.strictEqual(w.Guided.state().pos, 2);
  assert.strictEqual(w.Guided.state().timerPending, false);
  H.finishMoves(anims);                             // move ends: now the timer is scheduled
  assert.strictEqual(w.Guided.state().timerPending, true);
  return H.wait(60).then(function () { assert.strictEqual(w.Guided.state().pos >= 3, true); });
});

test('Guided Demo cannot be touched by Experiment, and modes do not leak state', { mode: 'exp' }, function (w) {
  var exp = w.Experiment.engine;
  H.pick(w, 'P6'); click(w, '#btn-in');
  w.document.getElementById('custom-name').value = 'Mine'; w.document.getElementById('custom-size').value = '40';
  w.document.getElementById('custom-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
  H.pick(w, 'P1');
  var before = JSON.stringify(exp.getState());
  click(w, '#change-mode');
  assert.strictEqual(w.document.getElementById('mode-select').hidden, false);
  assert.strictEqual(w.document.getElementById('sim-app').hidden, true);
  w.Guided.config = { startMs: 100000, readMs: 5 };
  click(w, '#choose-guided');
  check(w, 0);                                      // fresh start, no custom program, no P6 in RAM
  assert.ok(!w.Board.engine.getProcess('P7'));
  click(w, '#g-next'); click(w, '#g-next');         // a partly finished demo
  click(w, '#change-mode');
  click(w, '#choose-exp');
  assert.strictEqual(JSON.stringify(exp.getState()), before, 'experiment state kept');
  assert.strictEqual(w.Board.selectedId, 'P1');
  assert.strictEqual(w.Board.engine, exp);
  assert.ok(/Swap Ins: 1/.test(T(w, 'counts')));
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P7');
  click(w, '#change-mode'); click(w, '#choose-guided');
  check(w, 0);                                      // guided always starts fresh
  assert.strictEqual(w.Guided.state().pos, 0);
});

H.run('guided and mode tests', tests);
