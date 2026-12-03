/* engine.js: the memory rules of the simulation.
   It knows nothing about the web page. It only keeps track of which process is where,
   how much RAM is used, and whether an operation is allowed.
   The Guided Demo and Experiment Mode will both call these same functions. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; } // Node (for tests)
  else { root.SwapEngine = api; }                                              // browser
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The approved data. Sizes are in MB.
  var DEFAULT_CONFIG = {
    ramCapacity: 512,
    processes: [
      { id: 'P1', name: 'Browser',      size: 128, location: 'ram' },
      { id: 'P2', name: 'Code Editor',  size: 96,  location: 'ram' },
      { id: 'P3', name: 'Music Player', size: 64,  location: 'ram' },
      { id: 'P4', name: 'Compiler',     size: 160, location: 'ram' },
      { id: 'P5', name: 'Video Editor', size: 224, location: 'storage' },
      { id: 'P6', name: 'Terminal',     size: 32,  location: 'storage' }
    ]
  };

  // Limits for programs the visitor adds (Experiment Mode).
  var LIMITS = { maxCustom: 8, nameMax: 20 };

  function isPositiveInt(n) { return typeof n === 'number' && n > 0 && n % 1 === 0; }

  // Stops a typo in the data from silently breaking the simulation.
  function validate(config) {
    if (!isPositiveInt(config.ramCapacity)) throw new Error('ramCapacity must be a positive whole number.');
    var seen = {}, inRam = 0;
    config.processes.forEach(function (p) {
      if (seen[p.id]) throw new Error('Duplicate process id: ' + p.id);
      seen[p.id] = true;
      if (!isPositiveInt(p.size)) throw new Error(p.id + ': size must be a positive whole number.');
      if (p.size > config.ramCapacity) throw new Error(p.id + ' is larger than RAM and could never be swapped in.');
      if (p.location !== 'ram' && p.location !== 'storage') throw new Error(p.id + ': location must be "ram" or "storage".');
      if (p.location === 'ram') inRam += p.size;
    });
    if (inRam > config.ramCapacity) throw new Error('The processes that start in RAM do not fit in RAM.');
  }

  function create(config) {
    config = config || DEFAULT_CONFIG;
    validate(config);

    var capacity = config.ramCapacity;
    var info = {};                 // id -> { id, name, size, custom }. Rebuilt by reset().
    var ramIds, storageIds;        // ids in the order they sit in each place
    var history, counters;
    var customIds = [];            // ids of programs added by the visitor, still present

    // Next number for a custom program. It only ever goes up, and reset() does not touch it,
    // so an id is never reused during the same page session.
    var nextCustomNumber = 1;
    config.processes.forEach(function (p) {
      var m = /^P(\d+)$/.exec(p.id);
      if (m && Number(m[1]) >= nextCustomNumber) nextCustomNumber = Number(m[1]) + 1;
    });

    function reset() {
      info = {}; ramIds = []; storageIds = []; history = []; customIds = [];   // custom programs are dropped here
      counters = { swapOuts: 0, swapIns: 0, refused: 0 };
      config.processes.forEach(function (p) {
        info[p.id] = { id: p.id, name: p.name, size: p.size };
        (p.location === 'ram' ? ramIds : storageIds).push(p.id);
      });
    }

    function used() {
      return ramIds.reduce(function (sum, id) { return sum + info[id].size; }, 0);
    }
    function usage() { var u = used(); return { used: u, free: capacity - u }; }
    function label(id) { return id + ' ' + info[id].name; }
    function copy(p) { return { id: p.id, name: p.name, size: p.size, custom: !!p.custom }; }

    // Smallest single RAM process that would free enough room, or null.
    function suggestSwapOut(shortfall) {
      var best = null;
      ramIds.forEach(function (id) {
        if (info[id].size >= shortfall && (best === null || info[id].size < info[best].size)) best = id;
      });
      return best;
    }

    // Records an attempt (allowed or refused) in the history and returns a copy of it.
    function record(entry) {
      entry.number = history.length + 1;
      history.push(entry);
      return JSON.parse(JSON.stringify(entry));
    }

    function refuse(action, id, code, message, before, extra) {
      counters.refused++;
      var entry = { ok: false, action: action, processId: id, code: code, message: message, before: before, after: before };
      for (var k in extra) entry[k] = extra[k];
      return record(entry);
    }

    function swapOut(id) {
      var before = usage();
      if (!info[id]) return refuse('swapOut', id, 'unknown-process', 'There is no process called ' + id + '.', before);
      if (ramIds.indexOf(id) === -1) {
        return refuse('swapOut', id, 'already-in-storage', label(id) + ' is already in secondary storage, so it cannot be swapped out.', before);
      }
      ramIds.splice(ramIds.indexOf(id), 1);
      storageIds.push(id);
      counters.swapOuts++;
      var after = usage();
      return record({
        ok: true, action: 'swapOut', processId: id, code: 'ok', before: before, after: after,
        message: 'Swap Out: ' + label(id) + ' (' + info[id].size + ' MB) moved from RAM to secondary storage. Free RAM is now ' + after.free + ' MB.'
      });
    }

    function swapIn(id) {
      var before = usage();
      if (!info[id]) return refuse('swapIn', id, 'unknown-process', 'There is no process called ' + id + '.', before);
      if (ramIds.indexOf(id) !== -1) {
        return refuse('swapIn', id, 'already-in-ram', label(id) + ' is already in RAM, so it cannot be swapped in.', before);
      }
      var size = info[id].size;
      if (size > before.free) {
        var shortfall = size - before.free;
        var helper = suggestSwapOut(shortfall);
        var hint = helper
          ? ' Swapping out ' + label(helper) + ' (' + info[helper].size + ' MB) would free enough space.'
          : ' Swap out more than one process to free enough space.';
        return refuse('swapIn', id, 'not-enough-ram',
          'Cannot swap in ' + label(id) + ': it needs ' + size + ' MB but only ' + before.free + ' MB of RAM is free.' + hint,
          before, { needed: size, free: before.free, shortfall: shortfall, suggestion: helper });
      }
      storageIds.splice(storageIds.indexOf(id), 1);
      ramIds.push(id);
      counters.swapIns++;
      var after = usage();
      return record({
        ok: true, action: 'swapIn', processId: id, code: 'ok', before: before, after: after,
        message: 'Swap In: ' + label(id) + ' (' + size + ' MB) moved from secondary storage into RAM. Free RAM is now ' + after.free + ' MB.'
      });
    }

    // ---- Custom programs (Experiment Mode only) ----
    // Problems with the input are returned but not written to the history: the form shows them next to the field.
    function addProcess(name, size) {
      function bad(code, message) { return { ok: false, code: code, message: message }; }
      var clean = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : '';
      if (!clean) return bad('invalid-name', 'Enter a program name.');
      if (Array.from(clean).length > LIMITS.nameMax) return bad('name-too-long', 'The name can have at most ' + LIMITS.nameMax + ' characters.');
      if (typeof size !== 'number' || size % 1 !== 0 || size < 1) return bad('invalid-size', 'Enter the size as a whole number from 1 to ' + capacity + ' MB.');
      if (size > capacity) return bad('too-large', 'A program larger than RAM (' + capacity + ' MB) could never be swapped in. Enter a size from 1 to ' + capacity + ' MB.');
      if (customIds.length >= LIMITS.maxCustom) return bad('too-many', 'You already have ' + LIMITS.maxCustom + ' custom programs. Remove one to add another.');
      var id = 'P' + (nextCustomNumber++);
      info[id] = { id: id, name: clean, size: size, custom: true };
      storageIds.push(id);
      customIds.push(id);
      var u = usage();
      return record({
        ok: true, action: 'add', processId: id, code: 'ok', before: u, after: u,
        message: 'Added ' + id + ' ' + clean + ' (' + size + ' MB) to secondary storage.'
      });
    }

    function removeProcess(id) {
      var before = usage();
      if (!info[id]) return { ok: false, code: 'unknown-process', message: 'There is no process called ' + id + '.' };
      if (!info[id].custom) return { ok: false, code: 'not-removable', message: id + ' is a built-in process and cannot be removed.' };
      var where = ramIds.indexOf(id) !== -1 ? 'RAM' : 'secondary storage';
      var text = label(id) + ' (' + info[id].size + ' MB)';
      if (where === 'RAM') ramIds.splice(ramIds.indexOf(id), 1); else storageIds.splice(storageIds.indexOf(id), 1);
      customIds.splice(customIds.indexOf(id), 1);
      delete info[id];
      var after = usage();
      return record({
        ok: true, action: 'remove', processId: id, code: 'ok', before: before, after: after,
        message: 'Removed ' + text + ' from ' + where + '.' + (where === 'RAM' ? ' Free RAM is now ' + after.free + ' MB.' : '')
      });
    }

    reset();

    return {
      addProcess: addProcess,
      removeProcess: removeProcess,
      limits: { maxCustom: LIMITS.maxCustom, nameMax: LIMITS.nameMax },
      swapOut: swapOut,
      swapIn: swapIn,
      perform: function (action, id) { return action === 'swapOut' ? swapOut(id) : swapIn(id); },
      reset: reset,
      getProcess: function (id) {
        if (!info[id]) return null;
        var p = copy(info[id]);
        p.location = ramIds.indexOf(id) !== -1 ? 'ram' : 'storage';
        return p;
      },
      getState: function () {   // always a copy, so the page cannot change the engine by accident
        var u = usage();
        return {
          ramCapacity: capacity, used: u.used, free: u.free,
          ram: ramIds.map(function (id) { return copy(info[id]); }),
          storage: storageIds.map(function (id) { return copy(info[id]); }),
          customCount: customIds.length,
          counters: { swapOuts: counters.swapOuts, swapIns: counters.swapIns, refused: counters.refused }
        };
      },
      getHistory: function () { return JSON.parse(JSON.stringify(history)); }
    };
  }

  return { create: create, DEFAULT_CONFIG: DEFAULT_CONFIG, LIMITS: LIMITS };
});
