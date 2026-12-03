/* Run with:  node tests/experiment-ui-tests.js   (needs: npm install jsdom)
   Loads index.html in a simulated browser and clicks through Experiment Mode.
   (jsdom cannot do layout, key timing or real animation. The Playwright tests in browser-tests.js cover those.) */
var assert = require('assert');
var path = require('path');
var JSDOM = require('jsdom').JSDOM;

function load() {
  return JSDOM.fromFile(path.join(__dirname, '..', 'index.html'), { runScripts: 'dangerously', resources: 'usable' })
    .then(function (dom) {
      return new Promise(function (res) {
        var w = dom.window;
        function ready() { // jsdom has no <dialog>.showModal; add a stand-in so the reset flow can be tested
          var d = w.document.getElementById('reset-dialog');
          d.showModal = function () { this.setAttribute('open', ''); };
          d.close = function () { this.removeAttribute('open'); };
          var r = w.document.getElementById('remove-dialog');
          r.showModal = d.showModal; r.close = d.close;
          w.document.getElementById('choose-exp').click();   // the page now starts on the mode choice screen
          res(w);
        }
        if (w.document.readyState === 'complete') ready(); else w.addEventListener('load', ready);
      });
    });
}
var passed = 0;
function ids(w, col) { return Array.prototype.map.call(w.document.querySelectorAll('#' + col + ' .block-btn'), function (b) { return b.getAttribute('data-id'); }).join(','); }
function t(w, id) { return w.document.getElementById(id).textContent; }
function click(w, sel) { w.document.querySelector(sel).click(); }
function pick(w, id) { click(w, '.block-btn[data-id="' + id + '"]'); }
function sync(w) {
  var s = w.SwapUI.engine.getState();
  assert.strictEqual(ids(w, 'ram-column'), s.ram.map(function (p) { return p.id; }).join(','));
  assert.strictEqual(ids(w, 'storage-column'), s.storage.map(function (p) { return p.id; }).join(','));
  assert.strictEqual(t(w, 'stat-used'), s.used + ' MB');
  assert.strictEqual(t(w, 'stat-free'), s.free + ' MB');
  assert.strictEqual(t(w, 'stat-outs'), String(s.counters.swapOuts));
  assert.strictEqual(t(w, 'stat-ins'), String(s.counters.swapIns));
}
var tests = [];
function test(name, fn) { tests.push([name, fn]); }

test('initial page matches the approved start', function (w) {
  assert.strictEqual(t(w, 'stat-used'), '448 MB');
  assert.strictEqual(t(w, 'stat-free'), '64 MB');
  assert.strictEqual(ids(w, 'ram-column'), 'P1,P2,P3,P4');
  assert.strictEqual(ids(w, 'storage-column'), 'P5,P6');
  assert.strictEqual(w.document.querySelectorAll('#legend li').length, 6);
  assert.strictEqual(w.document.getElementById('btn-out').disabled, true);
  assert.strictEqual(w.document.getElementById('btn-in').disabled, true);
});
test('selecting a storage process shows its details and enables only Swap In', function (w) {
  pick(w, 'P6');
  assert.strictEqual(t(w, 'sel-id'), 'P6');
  assert.strictEqual(t(w, 'sel-name'), 'Terminal');
  assert.strictEqual(t(w, 'sel-size'), '32 MB');
  assert.strictEqual(t(w, 'sel-loc'), 'Secondary storage');
  assert.strictEqual(t(w, 'sel-op'), 'Swap In');
  assert.ok(w.document.querySelector('.block-btn[data-id="P6"]').parentNode.classList.contains('selected'));
  assert.strictEqual(w.document.getElementById('btn-in').disabled, false);
  assert.strictEqual(w.document.getElementById('btn-out').disabled, true);
});
test('selecting a RAM process enables only Swap Out; clicking again deselects', function (w) {
  pick(w, 'P1');
  assert.strictEqual(t(w, 'sel-op'), 'Swap Out');
  assert.strictEqual(w.document.getElementById('btn-out').disabled, false);
  assert.strictEqual(w.document.getElementById('btn-in').disabled, true);
  pick(w, 'P1');
  assert.strictEqual(w.document.getElementById('sel-info').hidden, true);
});
test('Swap In P6 works immediately', function (w) {
  pick(w, 'P6'); click(w, '#btn-in');
  assert.strictEqual(ids(w, 'ram-column'), 'P1,P2,P3,P4,P6');
  assert.strictEqual(t(w, 'stat-used'), '480 MB');
  assert.strictEqual(t(w, 'stat-free'), '32 MB');
  assert.strictEqual(t(w, 'stat-ins'), '1');
  assert.strictEqual(t(w, 'sel-loc'), 'RAM');
  sync(w);
});
test('Swap In P5 is refused with needed, free, shortfall and a suggestion', function (w) {
  pick(w, 'P5'); click(w, '#btn-in');
  assert.ok(w.document.getElementById('status').classList.contains('refused'));
  var txt = t(w, 'status');
  assert.ok(/224 MB/.test(txt) && /64 MB/.test(txt) && /160 MB/.test(txt), txt);
  assert.ok(/P4 Compiler/.test(txt), 'suggestion');
  assert.strictEqual(ids(w, 'storage-column'), 'P5,P6');
  assert.strictEqual(t(w, 'count-refused'), '1');
  assert.ok(/No earlier activity/.test(t(w, 'log')));   // the newest entry is in the status box only
  sync(w);
});
test('Swap Out P4 then Swap In P5 fills RAM exactly', function (w) {
  pick(w, 'P4'); click(w, '#btn-out');
  assert.strictEqual(t(w, 'stat-free'), '224 MB');
  pick(w, 'P5'); click(w, '#btn-in');
  assert.strictEqual(t(w, 'stat-used'), '512 MB');
  assert.strictEqual(w.document.querySelectorAll('#ram-column .free').length, 0);
  assert.ok(w.document.getElementById('status').classList.contains('ok'));
  sync(w);
});
test('storage column shows only storage processes and an empty message', function (w) {
  pick(w, 'P4'); click(w, '#btn-out');   // free 224
  pick(w, 'P5'); click(w, '#btn-in');
  pick(w, 'P3'); click(w, '#btn-out');   // free 64
  pick(w, 'P6'); click(w, '#btn-in');
  pick(w, 'P4'); click(w, '#btn-in');    // refused: needs 160, free 32
  assert.strictEqual(ids(w, 'storage-column'), 'P4,P3');
  sync(w);
});
test('Reset asks first, then restores everything', function (w) {
  pick(w, 'P6'); click(w, '#btn-in'); pick(w, 'P5'); click(w, '#btn-in');
  click(w, '#btn-reset');
  assert.ok(w.document.getElementById('reset-dialog').hasAttribute('open'));
  click(w, '#reset-cancel');
  assert.strictEqual(t(w, 'stat-ins'), '1');                 // cancel changes nothing
  click(w, '#btn-reset'); click(w, '#reset-confirm');
  assert.strictEqual(t(w, 'stat-used'), '448 MB');
  assert.strictEqual(t(w, 'stat-ins'), '0');
  assert.strictEqual(t(w, 'count-refused'), '0');
  assert.ok(/No activity yet/.test(t(w, 'log')));
  assert.strictEqual(w.document.getElementById('sel-info').hidden, true);
  assert.strictEqual(ids(w, 'ram-column'), 'P1,P2,P3,P4');
  sync(w);
});
test('mode tabs switch panels; the Guided Demo hides Experiment-only parts', function (w) {
  var d = w.document;
  assert.strictEqual(d.getElementById('selection').hidden, false);
  assert.strictEqual(d.getElementById('add-card').hidden, false);
  click(w, '#mode-guided');
  assert.strictEqual(d.getElementById('guided-card').hidden, false);
  assert.strictEqual(d.getElementById('selection').hidden, true);
  assert.strictEqual(d.getElementById('add-card').hidden, true);
  assert.strictEqual(d.getElementById('btn-reset').hidden, true);
  assert.strictEqual(t(w, 'stat-used'), '448 MB');
  click(w, '#g-play');                                   // stop autoplay timers
  click(w, '#mode-exp');
  assert.strictEqual(d.getElementById('selection').hidden, false);
  assert.strictEqual(d.getElementById('guided-card').hidden, true);
});
test('adding and removing a custom program updates blocks, legend and list', function (w) {
  var d = w.document;
  d.getElementById('add-name').value = 'My App'; d.getElementById('add-size').value = '100';
  click(w, '#add-btn');
  assert.strictEqual(ids(w, 'storage-column'), 'P5,P6,P7');
  assert.strictEqual(d.querySelectorAll('#legend li').length, 7);
  assert.strictEqual(d.querySelectorAll('#custom-list li').length, 1);
  d.getElementById('add-size').value = '0'; click(w, '#add-btn');
  assert.ok(/whole number/.test(t(w, 'add-error')));
  click(w, '[data-remove="P7"]'); click(w, '#remove-confirm');
  assert.strictEqual(ids(w, 'storage-column'), 'P5,P6');
  assert.strictEqual(d.querySelectorAll('#legend li').length, 6);
  d.getElementById('add-name').value = 'Again'; d.getElementById('add-size').value = '10'; click(w, '#add-btn');
  assert.strictEqual(ids(w, 'storage-column'), 'P5,P6,P8');     // P7 is never reused
});
test('400 random clicks keep page and engine in sync', function (w) {
  var seed = 7;
  function rand(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
  var names = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'];
  for (var i = 0; i < 400; i++) {
    pick(w, names[rand(6)]);
    var b = rand(2) ? '#btn-in' : '#btn-out';
    if (!w.document.querySelector(b).disabled) click(w, b);
    sync(w);
    assert.ok(w.SwapUI.engine.getState().used <= 512);
  }
});

(function run(i) {
  if (i === tests.length) { console.log('\n' + passed + ' UI tests passed.'); return; }
  load().then(function (w) {
    var errors = [];
    w.addEventListener('error', function (e) { errors.push(e.message); });
    tests[i][1](w);
    assert.deepStrictEqual(errors, [], 'page script errors');
    console.log('PASS  ' + tests[i][0]); passed++;
    w.close(); run(i + 1);
  }).catch(function (e) { console.error('FAIL  ' + tests[i][0] + '\n' + e.stack); process.exit(1); });
})(0);
