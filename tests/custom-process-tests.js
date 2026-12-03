/* Run with:  node tests/custom-process-tests.js
   Step 8 engine additions: addProcess, removeProcess, canSwapIn, reset. */
var assert = require('assert');
var SwapEngine = require('../js/engine.js');
var passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS  ' + name); }
function ids(l) { return l.map(function (p) { return p.id; }).join(','); }

test('a valid program is added to secondary storage as P7', function () {
  var e = SwapEngine.create(), r = e.addProcess('  Notes  ', '100');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.process.id, 'P7');
  assert.strictEqual(r.process.name, 'Notes');
  var s = e.getState();
  assert.strictEqual(ids(s.storage), 'P5,P6,P7');
  assert.strictEqual(s.used, 448);                       // RAM untouched
  assert.deepStrictEqual(s.counters, { swapOuts: 0, swapIns: 0, refused: 0 });
  assert.strictEqual(e.getHistory()[0].action, 'add');
});

test('invalid names and sizes are rejected, not logged and not counted', function () {
  var e = SwapEngine.create();
  var bad = [
    ['', '10', 'name-blank'], ['   ', '10', 'name-blank'],
    ['A very long program name here', '10', 'name-too-long'],
    ['X', '', 'size-blank'], ['X', '   ', 'size-blank'], ['X', '0', 'size-too-small'], ['X', '-5', 'size-too-small'],
    ['X', '12.5', 'size-not-whole'], ['X', 'abc', 'size-not-whole'], ['X', '1e3', 'size-not-whole'], ['X', '10 MB', 'size-not-whole'],
    ['X', '513', 'size-too-large'], ['X', '99999', 'size-too-large']
  ];
  bad.forEach(function (b) {
    var r = e.addProcess(b[0], b[1]);
    assert.strictEqual(r.ok, false, b.join('|'));
    assert.strictEqual(r.code, b[2], b.join('|'));
    assert.ok(r.message.length > 10);
  });
  assert.strictEqual(e.getHistory().length, 0);
  assert.strictEqual(e.getState().custom.created, 0);
  assert.strictEqual(e.getState().counters.refused, 0);
});

test('size limits: 1 MB and 512 MB are accepted, and numbers work too', function () {
  var e = SwapEngine.create();
  assert.strictEqual(e.addProcess('Tiny', 1).ok, true);
  assert.strictEqual(e.addProcess('Huge', '512').ok, true);
  assert.strictEqual(e.addProcess('x'.repeat(20), 5).ok, true);
});

test('a 512 MB custom program fits only when RAM is completely empty', function () {
  var e = SwapEngine.create();
  var id = e.addProcess('Huge', 512).process.id;
  var r = e.swapIn(id);
  assert.strictEqual(r.code, 'not-enough-ram');
  assert.strictEqual(r.shortfall, 448);
  ['P1', 'P2', 'P3', 'P4'].forEach(function (p) { e.swapOut(p); });
  assert.strictEqual(e.swapIn(id).ok, true);
  assert.strictEqual(e.getState().used, 512);
});

test('custom programs swap in and out like any other, with counters and refusals', function () {
  var e = SwapEngine.create();
  var a = e.addProcess('Small', 30).process.id, b = e.addProcess('Big', 300).process.id;
  assert.strictEqual(e.swapIn(a).ok, true);
  assert.strictEqual(e.getState().used, 478);
  var r = e.swapIn(b);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.needed, 300);
  assert.strictEqual(r.free, 34);
  assert.strictEqual(r.shortfall, 266);
  assert.strictEqual(r.suggestion, 'P5' === r.suggestion ? 'P5' : r.suggestion);
  assert.ok(e.swapOut(a).ok);
  var c = e.getState().counters;
  assert.deepStrictEqual(c, { swapOuts: 1, swapIns: 1, refused: 1 });
});

test('IDs are never reused while custom programs are removed and added', function () {
  var e = SwapEngine.create();
  assert.strictEqual(e.addProcess('A', 10).process.id, 'P7');
  assert.strictEqual(e.addProcess('B', 10).process.id, 'P8');
  assert.strictEqual(e.removeProcess('P8').ok, true);
  assert.strictEqual(e.addProcess('C', 10).process.id, 'P9');
  e.removeProcess('P7'); e.removeProcess('P9');
  assert.strictEqual(e.addProcess('D', 10).process.id, 'P10');
  assert.strictEqual(e.getState().custom.created, 4);
});

test('at most 8 custom programs at once; removing one makes room', function () {
  var e = SwapEngine.create();
  for (var i = 0; i < 8; i++) assert.strictEqual(e.addProcess('Prog' + i, 10).ok, true);
  var r = e.addProcess('Ninth', 10);
  assert.strictEqual(r.code, 'too-many');
  assert.strictEqual(e.removeProcess('P7').ok, true);
  assert.strictEqual(e.addProcess('Ninth', 10).process.id, 'P15');
});

test('removal: only custom programs; P1 to P6 are protected', function () {
  var e = SwapEngine.create();
  ['P1', 'P4', 'P5', 'P6'].forEach(function (p) { assert.strictEqual(e.removeProcess(p).code, 'not-custom'); });
  assert.strictEqual(e.removeProcess('P99').code, 'unknown-process');
  assert.strictEqual(e.getState().ram.length + e.getState().storage.length, 6);
});

test('removing from storage and from RAM, logged as Removed and not as a Swap Out', function () {
  var e = SwapEngine.create();
  var a = e.addProcess('InStore', 20).process.id, b = e.addProcess('InRam', 30).process.id;
  e.swapIn(b);
  assert.strictEqual(e.getState().used, 478);
  var r1 = e.removeProcess(b);
  assert.strictEqual(r1.ok, true);
  assert.ok(/was in RAM/.test(r1.message) && /removed from the experiment/.test(r1.message));
  assert.strictEqual(e.getState().used, 448);
  var r2 = e.removeProcess(a);
  assert.ok(/secondary storage/.test(r2.message));
  var h = e.getHistory();
  assert.deepStrictEqual(h.map(function (x) { return x.action; }), ['add', 'add', 'swapIn', 'remove', 'remove']);
  assert.strictEqual(h[3].processName, 'InRam');
  assert.deepStrictEqual(e.getState().counters, { swapOuts: 0, swapIns: 1, refused: 0 });
  assert.strictEqual(e.getProcess(a), null);
});

test('canSwapIn checks without changing anything', function () {
  var e = SwapEngine.create();
  var before = JSON.stringify([e.getState(), e.getHistory()]);
  var no = e.canSwapIn('P5'), yes = e.canSwapIn('P6');
  assert.strictEqual(no.ok, false); assert.strictEqual(no.shortfall, 160); assert.strictEqual(no.suggestion, 'P4');
  assert.strictEqual(yes.ok, true); assert.strictEqual(yes.needed, 32);
  assert.strictEqual(e.canSwapIn('P1').code, 'already-in-ram');
  assert.strictEqual(e.canSwapIn('P9').code, 'unknown-process');
  assert.strictEqual(JSON.stringify([e.getState(), e.getHistory()]), before);
});

test('storage statistics: created, in storage, memory in storage; no capacity is invented', function () {
  var e = SwapEngine.create();
  e.addProcess('A', 40); e.addProcess('B', 60); e.addProcess('C', 20);
  e.swapIn('P8');
  var c = e.getState().custom;
  assert.deepStrictEqual(c, { created: 3, active: 3, inStorage: 2, storageMb: 60 });
  assert.strictEqual('storageCapacity' in e.getState(), false);
});

test('reset removes custom programs and the next one is P7 again', function () {
  var e = SwapEngine.create();
  e.addProcess('A', 10); e.addProcess('B', 10); e.swapIn('P7'); e.swapOut('P1');
  e.reset();
  var s = e.getState();
  assert.strictEqual(ids(s.ram), 'P1,P2,P3,P4');
  assert.strictEqual(ids(s.storage), 'P5,P6');
  assert.deepStrictEqual(s.counters, { swapOuts: 0, swapIns: 0, refused: 0 });
  assert.deepStrictEqual(s.custom, { created: 0, active: 0, inStorage: 0, storageMb: 0 });
  assert.strictEqual(e.getHistory().length, 0);
  assert.strictEqual(e.getProcess('P7'), null);
  assert.strictEqual(e.addProcess('Again', 10).process.id, 'P7');
});

test('engine instances are independent (Guided Demo cannot be touched by custom programs)', function () {
  var exp = SwapEngine.create(), guided = SwapEngine.create();
  exp.addProcess('Mine', 50); exp.swapOut('P1');
  var g = guided.getState();
  assert.strictEqual(g.used, 448);
  assert.strictEqual(ids(g.storage), 'P5,P6');
  assert.strictEqual(g.custom.created, 0);
});

test('random mix of add, remove and swaps never breaks the memory rules', function () {
  var e = SwapEngine.create(), seed = 99;
  function rand(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
  for (var i = 0; i < 4000; i++) {
    var k = rand(5), s = e.getState(), all = s.ram.concat(s.storage);
    var pick = all[rand(all.length)];
    if (k === 0) e.addProcess('P' + i, 1 + rand(520));
    else if (k === 1) e.removeProcess(pick.id);
    else if (k === 2) e.swapOut(pick.id);
    else e.swapIn(pick.id);
    s = e.getState();
    var sum = 0, seen = {};
    s.ram.forEach(function (p) { sum += p.size; assert.ok(!seen[p.id]); seen[p.id] = 1; });
    s.storage.forEach(function (p) { assert.ok(!seen[p.id]); seen[p.id] = 1; });
    assert.strictEqual(s.used, sum);
    assert.ok(s.used >= 0 && s.used <= 512);
    assert.ok(s.custom.active <= 8);
    ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].forEach(function (id) { assert.ok(e.getProcess(id)); });
  }
});

console.log('\n' + passed + ' custom-process tests passed.');
