/* Run with:  node tests/animation-ui-tests.js   (needs: npm install jsdom)
   jsdom cannot animate or measure layout, so these tests give it a stand-in animate() and fake positions,
   then check what the page asks for and that it stays consistent. */
var assert = require('assert');
var path = require('path');
var JSDOM = require('jsdom').JSDOM;

function load(reducedMotion) {
  return JSDOM.fromFile(path.join(__dirname, '..', 'index.html'), { runScripts: 'dangerously', resources: 'usable' })
    .then(function (dom) {
      return new Promise(function (res) {
        var w = dom.window;
        function ready() {
          var anims = [];
          w.Element.prototype.animate = function (kf, opt) { var a = { target: this, kf: kf, opt: opt, onfinish: null }; anims.push(a); return a; };
          w.matchMedia = function () { return { matches: !!reducedMotion }; };
          w.Element.prototype.getBoundingClientRect = function () {   // fake layout: stacked blocks, storage to the right
            if (this.classList.contains('block')) {
              var i = Array.prototype.indexOf.call(this.parentNode.children, this);
              return { left: this.parentNode.id === 'ram-column' ? 0 : 500, top: i * 100, width: 300, height: 50 };
            }
            return { left: 0, top: 0, width: 1000, height: 500 };
          };
          w.document.getElementById('choose-exp').click();   // the page now starts on the mode choice screen
          res({ w: w, anims: anims });
        }
        if (w.document.readyState === 'complete') ready(); else w.addEventListener('load', ready);
      });
    });
}
function $(w, id) { return w.document.getElementById(id); }
function pick(w, id) { w.document.querySelector('.block-btn[data-id="' + id + '"]').click(); }
var tests = [], passed = 0;
function test(name, reduced, fn) { tests.push([name, reduced, fn]); }

test('Swap Out: the block flies, controls lock, neighbours slide up, then everything unlocks', false, function (w, anims) {
  pick(w, 'P2'); $(w, 'btn-out').click();
  assert.strictEqual(w.document.querySelectorAll('.fly').length, 1);
  var fly = w.document.querySelector('.fly');                       // the copy must not be reachable by screen readers or keyboard
  assert.strictEqual(fly.getAttribute('aria-hidden'), 'true');
  assert.ok(fly.hasAttribute('inert'));
  assert.strictEqual(fly.querySelectorAll('[data-id]').length, 0);
  assert.strictEqual(blockEl(w, 'P2').style.visibility, 'hidden');
  assert.strictEqual($(w, 'btn-in').disabled, true);
  assert.strictEqual($(w, 'btn-reset').disabled, true);
  var main = anims.filter(function (a) { return a.opt.duration === 700; })[0];
  assert.ok(main, 'main slide');
  var gap = anims.filter(function (a) { return a.opt.duration === 500; });
  assert.ok(gap.length >= 2, 'neighbours slide');
  assert.ok(/translateY\(100px\)/.test(gap[0].kf[0].transform));
  pick(w, 'P1');                                                    // ignored while busy
  assert.strictEqual($(w, 'sel-id').textContent, 'P2');
  var state = w.SwapUI.engine.getState();
  assert.strictEqual(state.used, 352);                              // engine already updated
  main.onfinish();
  assert.strictEqual(w.document.querySelectorAll('.fly').length, 0);
  assert.strictEqual(blockEl(w, 'P2').style.visibility, '');
  assert.strictEqual($(w, 'btn-in').disabled, false);
  assert.strictEqual($(w, 'btn-reset').disabled, false);
});
test('Swap In: the block flies from storage into RAM', false, function (w, anims) {
  pick(w, 'P6'); $(w, 'btn-in').click();
  var main = anims.filter(function (a) { return a.opt.duration === 700; })[0];
  assert.ok(main);
  assert.strictEqual(main.kf[0].left, '500px');   // starts in storage
  assert.strictEqual(main.kf[1].left, '0px');     // ends in RAM
  main.onfinish();
  assert.strictEqual($(w, 'stat-used').textContent, '480 MB');
});
test('refused Swap In: sideways nudge and red outline, nothing moves', false, function (w, anims) {
  pick(w, 'P5'); $(w, 'btn-in').click();
  assert.strictEqual(w.document.querySelectorAll('.fly').length, 0);
  assert.ok(anims.some(function (a) { return /translateX/.test(a.kf[1].transform); }));
  assert.ok(w.document.querySelector('.block-btn[data-id="P5"]').classList.contains('refused'));
  assert.strictEqual($(w, 'stat-used').textContent, '448 MB');
  assert.strictEqual($(w, 'btn-in').disabled, false);   // not locked after a refusal
});
test('reduced motion: no flying copy, no sideways nudge, only a short fade', true, function (w, anims) {
  pick(w, 'P6'); $(w, 'btn-in').click();
  assert.strictEqual(w.document.querySelectorAll('.fly').length, 0);
  assert.strictEqual($(w, 'btn-reset').disabled, false);
  assert.ok(anims.length === 1 && anims[0].kf[0].opacity === 0);
  pick(w, 'P5'); $(w, 'btn-in').click();   // refusal
  assert.ok(!anims.some(function (a) { return a.kf[0].transform; }));
  assert.ok(w.document.querySelector('.block-btn[data-id="P5"]').classList.contains('refused'));
});
test('page and engine agree after an animated move finishes', false, function (w, anims) {
  pick(w, 'P4'); $(w, 'btn-out').click();
  anims.filter(function (a) { return a.opt.duration === 700; })[0].onfinish();
  var ram = Array.prototype.map.call(w.document.querySelectorAll('#ram-column .block-btn'), function (b) { return b.getAttribute('data-id'); }).join(',');
  assert.strictEqual(ram, 'P1,P2,P3');
  assert.strictEqual($(w, 'stat-free').textContent, '224 MB');
});
function blockEl(w, id) { return w.document.querySelector('.block-btn[data-id="' + id + '"]').parentNode; }

(function run(i) {
  if (i === tests.length) { console.log('\n' + passed + ' animation tests passed.'); return; }
  load(tests[i][1]).then(function (x) {
    var errors = [];
    x.w.addEventListener('error', function (e) { errors.push(e.message); });
    tests[i][2](x.w, x.anims);
    assert.deepStrictEqual(errors, [], 'page script errors');
    console.log('PASS  ' + tests[i][0]); passed++;
    x.w.close(); run(i + 1);
  }).catch(function (e) { console.error('FAIL  ' + tests[i][0] + '\n' + e.stack); process.exit(1); });
})(0);
