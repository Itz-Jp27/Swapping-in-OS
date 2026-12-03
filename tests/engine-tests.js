/* Run with:  node tests/engine-tests.js
   Checks the engine rules, the approved guided sequence, and 5000 random operations. */
var assert = require('assert');
var SwapEngine = require('../js/engine.js');

var passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS  ' + name); }
function ids(list) { return list.map(function (p) { return p.id; }).join(','); }

test('initial state is 448 MB used, 64 MB free', function () {
  var s = SwapEngine.create().getState();
  assert.strictEqual(s.ramCapacity, 512);
  assert.strictEqual(s.used, 448);
  assert.strictEqual(s.free, 64);
  assert.strictEqual(ids(s.ram), 'P1,P2,P3,P4');
  assert.strictEqual(ids(s.storage), 'P5,P6');
  assert.deepStrictEqual(s.counters, { swapOuts: 0, swapIns: 0, refused: 0 });
});

test('scenario 1: P6 (32 MB) swaps in immediately', function () {
  var e = SwapEngine.create();
  var r = e.swapIn('P6');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(e.getState().used, 480);
  assert.strictEqual(e.getState().free, 32);
  assert.strictEqual(e.getState().counters.swapIns, 1);
});

test('scenario 2: P5 is refused at first, then fits after P4 is swapped out', function () {
  var e = SwapEngine.create();
  var r = e.swapIn('P5');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'not-enough-ram');
  assert.strictEqual(r.needed, 224);
  assert.strictEqual(r.free, 64);
  assert.strictEqual(r.shortfall, 160);
  assert.strictEqual(r.suggestion, 'P4');
  assert.strictEqual(e.getState().used, 448);              // nothing moved
  assert.strictEqual(e.getState().counters.refused, 1);
  e.swapOut('P4');
  assert.strictEqual(e.getState().free, 224);
  assert.strictEqual(e.swapIn('P5').ok, true);
  assert.strictEqual(e.getState().used, 512);              // exact fit
  assert.strictEqual(e.getState().free, 0);
});

test('approved six-step guided sequence', function () {
  var e = SwapEngine.create();
  var steps = [
    ['swapIn',  'P5', false, 448, 64],
    ['swapOut', 'P4', true,  288, 224],
    ['swapIn',  'P5', true,  512, 0],
    ['swapIn',  'P6', false, 512, 0],
    ['swapOut', 'P3', true,  448, 64],
    ['swapIn',  'P6', true,  480, 32]
  ];
  steps.forEach(function (st, i) {
    var r = e.perform(st[0], st[1]);
    assert.strictEqual(r.ok, st[2], 'step ' + (i + 1) + ' ok');
    assert.strictEqual(r.after.used, st[3], 'step ' + (i + 1) + ' used');
    assert.strictEqual(r.after.free, st[4], 'step ' + (i + 1) + ' free');
  });
  var s = e.getState();
  assert.deepStrictEqual(s.counters, { swapOuts: 2, swapIns: 2, refused: 2 });
  assert.strictEqual(e.getHistory().length, 6);
  assert.strictEqual(ids(s.ram), 'P1,P2,P5,P6');
  assert.strictEqual(ids(s.storage), 'P4,P3');
});

test('step 4 refusal explains a 32 MB shortfall', function () {
  var e = SwapEngine.create();
  e.swapIn('P5'); e.swapOut('P4'); e.swapIn('P5');
  var r = e.swapIn('P6');
  assert.strictEqual(r.code, 'not-enough-ram');
  assert.strictEqual(r.shortfall, 32);
  assert.strictEqual(r.suggestion, 'P3');
});

test('if P6 goes in first, swapping out P4 alone is not enough for P5', function () {
  var e = SwapEngine.create();
  e.swapIn('P6'); e.swapOut('P4');
  var r = e.swapIn('P5');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.free, 192);
  assert.strictEqual(r.shortfall, 32);
});

test('invalid operations are refused and change nothing', function () {
  var e = SwapEngine.create();
  assert.strictEqual(e.swapOut('P5').code, 'already-in-storage');
  assert.strictEqual(e.swapIn('P1').code, 'already-in-ram');
  assert.strictEqual(e.swapIn('P9').code, 'unknown-process');
  assert.strictEqual(e.swapOut('P9').code, 'unknown-process');
  var s = e.getState();
  assert.strictEqual(s.used, 448);
  assert.deepStrictEqual(s.counters, { swapOuts: 0, swapIns: 0, refused: 4 });
});

test('reset restores the start and clears history and counters', function () {
  var e = SwapEngine.create();
  e.swapOut('P1'); e.swapIn('P6'); e.swapIn('P5');
  e.reset();
  var s = e.getState();
  assert.strictEqual(s.used, 448);
  assert.strictEqual(ids(s.ram), 'P1,P2,P3,P4');
  assert.strictEqual(ids(s.storage), 'P5,P6');
  assert.deepStrictEqual(s.counters, { swapOuts: 0, swapIns: 0, refused: 0 });
  assert.strictEqual(e.getHistory().length, 0);
});

test('returned data is a copy', function () {
  var e = SwapEngine.create();
  var s = e.getState();
  s.ram.pop(); s.used = 0;
  assert.strictEqual(e.getState().used, 448);
  assert.strictEqual(e.getState().ram.length, 4);
});

test('bad configuration is rejected', function () {
  assert.throws(function () {
    SwapEngine.create({ ramCapacity: 100, processes: [{ id: 'A', name: 'A', size: 150, location: 'ram' }] });
  });
  assert.throws(function () {
    SwapEngine.create({ ramCapacity: 100, processes: [
      { id: 'A', name: 'A', size: 60, location: 'ram' }, { id: 'A', name: 'B', size: 10, location: 'ram' }] });
  });
});

test('5000 random operations never break the memory rules', function () {
  var e = SwapEngine.create();
  var seed = 12345;
  function rand(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
  var names = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], size = { P1: 128, P2: 96, P3: 64, P4: 160, P5: 224, P6: 32 };
  var okOut = 0, okIn = 0;
  for (var i = 0; i < 5000; i++) {
    var act = rand(2) ? 'swapIn' : 'swapOut', id = names[rand(6)];
    var r = e.perform(act, id);
    if (r.ok) { if (act === 'swapOut') okOut++; else okIn++; }
    var s = e.getState(), sum = 0;
    s.ram.forEach(function (p) { sum += size[p.id]; });
    assert.strictEqual(s.used, sum);
    assert.ok(s.used >= 0 && s.used <= 512);
    assert.strictEqual(s.free, 512 - s.used);
    assert.strictEqual(s.ram.length + s.storage.length, 6);
    assert.strictEqual(new Set(ids(s.ram).split(',').concat(ids(s.storage).split(',')).filter(Boolean)).size, 6);
  }
  var c = e.getState().counters;
  assert.strictEqual(c.swapOuts, okOut);
  assert.strictEqual(c.swapIns, okIn);
  assert.strictEqual(e.getHistory().length, 5000);
});

/* ---- Step 6 to 9: custom programs ---- */
test('custom program: starts in storage as P7, counts toward nothing in RAM', function () {
  var e = SwapEngine.create();
  var r = e.addProcess('  My   App ', 100);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.processId, 'P7');
  var s = e.getState();
  assert.strictEqual(ids(s.storage), 'P5,P6,P7');
  assert.strictEqual(s.storage[2].name, 'My App');            // spaces tidied
  assert.strictEqual(s.storage[2].custom, true);
  assert.strictEqual(s.used, 448);
  assert.strictEqual(s.customCount, 1);
});

test('custom program input rules', function () {
  var e = SwapEngine.create();
  var cases = [
    ['', 10, 'invalid-name'], ['   ', 10, 'invalid-name'], [null, 10, 'invalid-name'],
    ['x', 0, 'invalid-size'], ['x', -5, 'invalid-size'], ['x', 1.5, 'invalid-size'], ['x', NaN, 'invalid-size'],
    ['x', '10', 'invalid-size'], ['x', Infinity, 'invalid-size'],
    ['x', 513, 'too-large'], ['123456789012345678901', 10, 'name-too-long']
  ];
  cases.forEach(function (c) { assert.strictEqual(e.addProcess(c[0], c[1]).code, c[2], JSON.stringify(c)); });
  assert.strictEqual(e.addProcess('12345678901234567890', 1).ok, true);      // exactly 20 characters, 1 MB
  assert.strictEqual(e.addProcess('Big', 512).ok, true);                      // exactly RAM size
  assert.strictEqual(e.getHistory().length, 2);                               // rejected input is not logged
});

test('custom program: at most 8 active', function () {
  var e = SwapEngine.create();
  for (var i = 0; i < 8; i++) assert.strictEqual(e.addProcess('A' + i, 10).ok, true);
  var r = e.addProcess('Nine', 10);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'too-many');
  e.removeProcess('P8');
  assert.strictEqual(e.addProcess('Nine', 10).processId, 'P15');
});

test('custom ids are never reused, not after removal and not after reset', function () {
  var e = SwapEngine.create();
  assert.strictEqual(e.addProcess('A', 10).processId, 'P7');
  assert.strictEqual(e.addProcess('B', 10).processId, 'P8');
  e.removeProcess('P8');
  assert.strictEqual(e.addProcess('C', 10).processId, 'P9');
  e.reset();
  assert.strictEqual(e.getState().customCount, 0);
  assert.strictEqual(e.getProcess('P7'), null);
  assert.strictEqual(ids(e.getState().storage), 'P5,P6');
  assert.strictEqual(e.addProcess('D', 10).processId, 'P10');
});

test('custom programs swap with the same rules as built-in ones', function () {
  var e = SwapEngine.create();
  e.addProcess('Small', 64); e.addProcess('Large', 300);
  assert.strictEqual(e.swapIn('P7').ok, true);                                // 64 MB fits in 64 MB free
  assert.strictEqual(e.getState().free, 0);
  var r = e.swapIn('P8');
  assert.strictEqual(r.code, 'not-enough-ram');
  assert.strictEqual(r.needed, 300);
  assert.strictEqual(r.suggestion, null);                                      // no single process frees 300 MB
  e.swapOut('P7'); e.swapOut('P4'); e.swapOut('P1');                           // free 64+160+128 = 352
  assert.strictEqual(e.swapIn('P8').ok, true);
  assert.strictEqual(e.getState().used, 512 - 352 + 300);
});

test('removing: built-in processes are protected, custom ones leave RAM or storage', function () {
  var e = SwapEngine.create();
  assert.strictEqual(e.removeProcess('P1').code, 'not-removable');
  assert.strictEqual(e.removeProcess('P99').code, 'unknown-process');
  e.addProcess('Tmp', 60); e.swapIn('P7');
  assert.strictEqual(e.getState().used, 508);
  var r = e.removeProcess('P7');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(e.getState().used, 448);
  assert.strictEqual(e.getProcess('P7'), null);
  assert.strictEqual(e.getState().customCount, 0);
});

test('a second engine is independent (the Guided Demo uses its own)', function () {
  var exp = SwapEngine.create(), guided = SwapEngine.create();
  exp.addProcess('Mine', 50);
  assert.strictEqual(guided.getState().customCount, 0);
  assert.strictEqual(ids(guided.getState().storage), 'P5,P6');
  assert.strictEqual(guided.addProcess('Other', 20).processId, 'P7');          // own counter
});

test('random mix of add, remove and swaps keeps memory rules', function () {
  var e = SwapEngine.create(), seed = 99;
  function rand(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
  var seen = {};
  for (var i = 0; i < 3000; i++) {
    var k = rand(10), s = e.getState(), all = s.ram.concat(s.storage);
    if (k === 0) { var r = e.addProcess('n' + i, 1 + rand(512)); if (r.ok) { assert.ok(!seen[r.processId], 'id reused'); seen[r.processId] = 1; } }
    else if (k === 1) { var c = all.filter(function (p) { return p.custom; }); if (c.length) e.removeProcess(c[rand(c.length)].id); }
    else if (k === 2 && rand(40) === 0) e.reset();
    else e.perform(rand(2) ? 'swapIn' : 'swapOut', all[rand(all.length)].id);
    var t = e.getState(), sum = 0;
    t.ram.forEach(function (p) { sum += p.size; });
    assert.strictEqual(t.used, sum);
    assert.ok(t.used <= 512 && t.customCount <= 8);
  }
});

console.log('\n' + passed + ' tests passed.');
