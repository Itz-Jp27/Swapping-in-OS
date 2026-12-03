/* Run with:  node tests/custom-ui-tests.js   (needs: npm install jsdom)  "Add your own program" in the page. */
var assert = require('assert');
var H = require('./helpers.js'), T = H.text, click = H.click, $ = H.$;
var tests = [];
function test(name, opts, fn) { tests.push({ name: name, opts: Object.assign({ mode: 'exp' }, opts), fn: fn }); }
function add(w, name, size) {
  $(w, 'custom-name').value = name; $(w, 'custom-size').value = size;
  $(w, 'custom-form').dispatchEvent(new w.Event('submit', { cancelable: true }));
}
function sync(w) {
  var s = w.Board.engine.getState();
  assert.strictEqual(H.ids(w, 'ram-column'), s.ram.map(function (p) { return p.id; }).join(','));
  assert.strictEqual(H.ids(w, 'storage-column'), s.storage.map(function (p) { return p.id; }).join(','));
  assert.strictEqual(T(w, 'stat-used'), s.used + ' MB');
}

test('validation messages are clear and nothing is added', {}, function (w) {
  var cases = [['', '10', /Enter a program name/], ['  ', '10', /Enter a program name/], ['ThisNameIsFarTooLongToUse', '10', /at most 20 characters/],
    ['X', '', /Enter a memory size/], ['X', '0', /at least 1 MB/], ['X', '-3', /at least 1 MB/], ['X', '12.5', /whole number/],
    ['X', 'abc', /whole number/], ['X', '513', /cannot be more than 512 MB/]];
  cases.forEach(function (c) {
    add(w, c[0], c[1]);
    assert.ok(c[2].test(T(w, 'custom-error')), c.join('|') + ' -> ' + T(w, 'custom-error'));
    assert.strictEqual($(w, 'custom-error').getAttribute('role'), 'alert');
    var bad = /^(Enter a program|ThisName)/.test(c[0] === '' || c[0] === '  ' ? 'Enter a program' : c[0]) ? 'custom-name' : 'custom-size';
    assert.strictEqual($(w, bad).getAttribute('aria-invalid'), 'true');
  });
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P6');
  assert.strictEqual(w.Board.engine.getHistory().length, 0);
  assert.ok(/512 MB, so a larger program could never fit/.test(T(w, 'custom-card')));
});

test('a valid program appears in storage, with a notice, stats and log entry', { animate: true }, function (w, anims) {
  add(w, 'Photo Editor', '100');
  assert.strictEqual(T(w, 'custom-error'), '');
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P6,P7');
  assert.strictEqual(T(w, 'stat-used'), '448 MB');
  assert.strictEqual($(w, 'custom-name').value, '');
  assert.ok(/Added P7 Photo Editor \(100 MB\)/.test(T(w, 'toast')) && $(w, 'toast').hidden === false);
  assert.ok(/Program added/.test(T(w, 'status')));
  assert.strictEqual(T(w, 'cs-created').indexOf('1 (1 of 8') === 0, true);
  assert.strictEqual(T(w, 'cs-storage'), '1');
  assert.strictEqual(T(w, 'cs-mb'), '100 MB');
  assert.ok(/#1/.test(T(w, 'log')) && /Added program/.test(T(w, 'log')) && /P7 Photo Editor/.test(T(w, 'log')));
  assert.ok(anims.some(function (a) { return a.kf[0].opacity === 0 && a.target.querySelector('[data-id="P7"]'); }), 'appear animation');
  assert.ok(/Swap Ins: 0   Swap Outs: 0   Refused: 0/.test(T(w, 'counts')));
});

test('reduced motion: the new program only fades in', { animate: true, reduced: true }, function (w, anims) {
  add(w, 'Notes', '20');
  var a = anims.filter(function (x) { return x.target.querySelector('[data-id="P7"]'); })[0];
  assert.ok(a && a.kf.length === 2 && a.kf[0].transform === undefined && a.opt.duration === 150);
});

test('custom programs swap like any other, with the same refusal explanation', {}, function (w) {
  add(w, 'Photo Editor', '100');
  H.pick(w, 'P7');
  assert.ok(/Does not fit yet/.test(T(w, 'sel-fit')) && /short by 36 MB/.test(T(w, 'sel-fit')));
  click(w, '#btn-in');
  assert.ok($(w, 'status').classList.contains('refused'));
  assert.ok(/needs 100 MB but only 64 MB/.test(T(w, 'status')) && /36 MB/.test(T(w, 'status')));
  H.pick(w, 'P3'); click(w, '#btn-out');            // frees 64 -> 128 free
  H.pick(w, 'P7'); assert.ok(/Fits now/.test(T(w, 'sel-fit')));
  click(w, '#btn-in');
  assert.strictEqual(H.ids(w, 'ram-column'), 'P1,P2,P4,P7');
  assert.strictEqual(T(w, 'stat-used'), '484 MB');
  assert.strictEqual(T(w, 'cs-storage'), '0');
  assert.ok(/Swap Ins: 1   Swap Outs: 1   Refused: 1/.test(T(w, 'counts')));
  assert.strictEqual(w.document.querySelectorAll('#log li').length, 4);
  sync(w);
});

test('at most 8 custom programs; the ninth is explained', {}, function (w) {
  for (var i = 1; i <= 8; i++) add(w, 'App' + i, '10');
  assert.strictEqual(w.document.querySelectorAll('#custom-list li').length, 8);
  add(w, 'Ninth', '10');
  assert.ok(/at most 8 custom programs/.test(T(w, 'custom-error')));
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P6,P7,P8,P9,P10,P11,P12,P13,P14');
});

test('storage is a scrolling area with no capacity or percentage', {}, function (w) {
  var fs = require('fs'), css = fs.readFileSync(__dirname + '/../css/simulator.css', 'utf8');
  assert.ok(/\.storage-column \{[^}]*max-height[^}]*overflow-y: auto/.test(css));
  assert.ok(!/capacity|%/.test(T(w, 'custom-stats').replace(/\d+ MB/g, '')));
  assert.strictEqual(w.document.querySelectorAll('#storage-column ~ .meter, .storage-column .meter').length, 0);
});

test('removal: confirmation, Removed log entry, not a Swap Out, selection cleared', {}, function (w) {
  add(w, 'Temp', '30');
  assert.strictEqual(w.document.querySelectorAll('#custom-list [data-remove]').length, 1);
  assert.strictEqual(w.document.querySelectorAll('#custom-list [data-remove="P1"]').length, 0);   // originals cannot be removed
  H.pick(w, 'P7'); click(w, '#btn-in');
  assert.strictEqual(T(w, 'stat-used'), '478 MB');
  click(w, '[data-remove="P7"]');
  assert.ok(w.document.getElementById('remove-dialog').hasAttribute('open'));
  assert.ok(/P7 Temp \(30 MB\)/.test(T(w, 'remove-text')) && /not a Swap Out/.test(T(w, 'remove-text')) && /in RAM now/.test(T(w, 'remove-text')));
  click(w, '#remove-cancel');
  assert.strictEqual(H.ids(w, 'ram-column').indexOf('P7') !== -1, true);       // cancel keeps it
  click(w, '[data-remove="P7"]'); click(w, '#remove-confirm');
  assert.strictEqual(H.ids(w, 'ram-column'), 'P1,P2,P3,P4');
  assert.strictEqual(T(w, 'stat-used'), '448 MB');
  assert.strictEqual($(w, 'sel-info').hidden, true);                           // selection cleared
  assert.ok(/Program removed/.test(T(w, 'status')) && /removed from the experiment/.test(T(w, 'status')));
  assert.ok(/Removed program/.test(T(w, 'log')));
  assert.ok(/Swap Ins: 1   Swap Outs: 0   Refused: 0/.test(T(w, 'counts')));
  assert.strictEqual(T(w, 'cs-storage'), '0');
  sync(w);
});

test('Reset deletes custom programs and the next one is P7 again', {}, function (w) {
  add(w, 'A', '10'); add(w, 'B', '10');
  click(w, '#btn-reset'); click(w, '#reset-confirm');
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P6');
  assert.strictEqual(w.document.querySelectorAll('#custom-list li').length, 0);
  assert.strictEqual(T(w, 'cs-created').indexOf('0 (0 of 8') === 0, true);
  add(w, 'Again', '10');
  assert.strictEqual(H.ids(w, 'storage-column'), 'P5,P6,P7');
});

test('memory-fit hint, disabled-button explanation and readable log', {}, function (w) {
  assert.ok(/Select a process first/.test(T(w, 'action-hint')));
  H.pick(w, 'P5');
  assert.ok(/Does not fit yet: it needs 224 MB but only 64 MB is free \(short by 160 MB\)/.test(T(w, 'sel-fit')));
  assert.ok(/Swap Out is off because/.test(T(w, 'action-hint')));
  H.pick(w, 'P6'); assert.ok(/Fits now: it needs 32 MB and 64 MB is free/.test(T(w, 'sel-fit')));
  H.pick(w, 'P1'); assert.ok(/frees 128 MB, so free RAM would become 192 MB/.test(T(w, 'sel-fit')));
  H.pick(w, 'P5'); click(w, '#btn-in');
  var li = w.document.querySelector('#log li');
  assert.ok(li.querySelector('.num') && li.querySelector('.act') && li.querySelector('.who') && li.querySelector('.tag'));
  assert.strictEqual(li.querySelector('.tag').textContent, 'Refused');      // the outcome is a word, not only a colour
  assert.strictEqual(li.querySelector('.act').textContent, 'Swap In');
});

H.run('custom program page tests', tests);
