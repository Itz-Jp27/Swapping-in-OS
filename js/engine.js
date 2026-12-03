/* engine.js: the memory rules of the simulation.
   It knows nothing about the web page. It only keeps track of which process is where,
   how much RAM is used, and whether an operation is allowed.
   Every part of the site (Experiment Mode, Guided Demo) calls these same functions.
   Step 8 added: addProcess, removeProcess, canSwapIn. The swap rules themselves are unchanged. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; } // Node (for tests)
  else { root.SwapEngine = api; }                                              // browser
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LIMITS = { maxCustom: 8, maxName: 20 };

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
    var info;                      // id -> { id, name, size, custom }
    var ramIds, storageIds;        // ids in the order they sit in each place
    var history, counters;
    var firstCustomId, nextId, activeCustom;

    function reset() {
      info = {}; ramIds = []; storageIds = []; history = [];
      counters = { swapOuts: 0, swapIns: 0, refused: 0 };
      var top = 0;
      config.processes.forEach(function (p) {
        info[p.id] = { id: p.id, name: p.name, size: p.size, custom: false };
        (p.location === 'ram' ? ramIds : storageIds).push(p.id);
        var m = /^P(\d+)$/.exec(p.id);
        if (m) top = Math.max(top, parseInt(m[1], 10));
      });
      firstCustomId = nextId = (top || config.processes.length) + 1;   // P7 after every reset
      activeCustom = 0;
    }

    function used() {
      return ramIds.reduce(function (sum, id) { return sum + info[id].size; }, 0);
    }
    function usage() { var u = used(); return { used: u, free: capacity - u }; }
    function label(id) { return id + ' ' + info[id].name; }
    function copy(p) { return { id: p.id, name: p.name, size: p.size, custom: !!p.custom }; }
    function clone(x) { return JSON.parse(JSON.stringify(x)); }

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
      if (entry.processName === undefined && info[entry.processId]) entry.processName = info[entry.processId].name;
      history.push(entry);
      return clone(entry);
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

    // Checks a Swap In without changing anything. swapIn() and canSwapIn() both use it.
    function checkSwapIn(id) {
      var before = usage();
      if (!info[id]) return { ok: false, code: 'unknown-process', message: 'There is no process called ' + id + '.', before: before };
      if (ramIds.indexOf(id) !== -1) {
        return { ok: false, code: 'already-in-ram', message: label(id) + ' is already in RAM, so it cannot be swapped in.', before: before };
      }
      var size = info[id].size;
      if (size > before.free) {
        var shortfall = size - before.free;
        var helper = suggestSwapOut(shortfall);
        var hint = helper
          ? ' Swapping out ' + label(helper) + ' (' + info[helper].size + ' MB) would free enough space.'
          : ' Swap out more than one process to free enough space.';
        return { ok: false, code: 'not-enough-ram', before: before, needed: size, free: before.free, shortfall: shortfall, suggestion: helper,
          message: 'Cannot swap in ' + label(id) + ': it needs ' + size + ' MB but only ' + before.free + ' MB of RAM is free.' + hint };
      }
      return { ok: true, code: 'ok', before: before, needed: size, free: before.free };
    }

    function swapIn(id) {
      var c = checkSwapIn(id);
      if (!c.ok) {
        var extra = {};
        ['needed', 'free', 'shortfall', 'suggestion'].forEach(function (k) { if (c[k] !== undefined) extra[k] = c[k]; });
        return refuse('swapIn', id, c.code, c.message, c.before, extra);
      }
      storageIds.splice(storageIds.indexOf(id), 1);
      ramIds.push(id);
      counters.swapIns++;
      var after = usage();
      return record({
        ok: true, action: 'swapIn', processId: id, code: 'ok', before: c.before, after: after,
        message: 'Swap In: ' + label(id) + ' (' + info[id].size + ' MB) moved from secondary storage into RAM. Free RAM is now ' + after.free + ' MB.'
      });
    }

    /* ---- Custom programs (Step 8) ----
       Bad input returns { ok:false, code, message } and is NOT logged or counted, because nothing happened. */
    function fail(code, message) { return { ok: false, code: code, message: message }; }

    function addProcess(name, size) {
      var n = typeof name === 'string' ? name.trim() : '';
      if (!n) return fail('name-blank', 'Enter a program name.');
      if (n.length > LIMITS.maxName) return fail('name-too-long', 'The program name can have at most ' + LIMITS.maxName + ' characters.');
      var raw = String(size === undefined || size === null ? '' : size).trim();
      if (!raw) return fail('size-blank', 'Enter a memory size in MB.');
      if (/^-\d+$/.test(raw)) return fail('size-too-small', 'Memory size must be at least 1 MB.');
      if (!/^\d+$/.test(raw)) return fail('size-not-whole', 'Memory size must be a whole number of MB, for example 100.');
      var mb = parseInt(raw, 10);
      if (mb < 1) return fail('size-too-small', 'Memory size must be at least 1 MB.');
      if (mb > capacity) {
        return fail('size-too-large', 'Memory size cannot be more than ' + capacity + ' MB. RAM holds ' + capacity + ' MB, so a larger program could never fit.');
      }
      if (activeCustom >= LIMITS.maxCustom) {
        return fail('too-many', 'You can have at most ' + LIMITS.maxCustom + ' custom programs at once. Remove one first.');
      }
      var id = 'P' + nextId++;
      info[id] = { id: id, name: n, size: mb, custom: true };
      storageIds.push(id);
      activeCustom++;
      var u = usage();
      var entry = record({
        ok: true, action: 'add', processId: id, code: 'ok', before: u, after: u,
        message: 'Added: ' + label(id) + ' (' + mb + ' MB) is now waiting in secondary storage.'
      });
      entry.process = copy(info[id]);
      return entry;
    }

    function removeProcess(id) {
      if (!info[id]) return fail('unknown-process', 'There is no process called ' + id + '.');
      if (!info[id].custom) return fail('not-custom', label(id) + ' is one of the original programs and cannot be removed.');
      var before = usage(), name = label(id), size = info[id].size;
      var inRam = ramIds.indexOf(id) !== -1;
      (inRam ? ramIds : storageIds).splice((inRam ? ramIds : storageIds).indexOf(id), 1);
      activeCustom--;
      var processName = info[id].name;
      delete info[id];
      var after = usage();
      return record({
        ok: true, action: 'remove', processId: id, processName: processName, code: 'ok', before: before, after: after,
        message: inRam
          ? 'Removed: ' + name + ' (' + size + ' MB) was in RAM. It has been removed from the experiment, so free RAM is now ' + after.free + ' MB.'
          : 'Removed: ' + name + ' (' + size + ' MB) was in secondary storage. It has been removed from the experiment.'
      });
    }

    reset();

    return {
      swapOut: swapOut,
      swapIn: swapIn,
      canSwapIn: function (id) { return clone(checkSwapIn(id)); },
      addProcess: addProcess,
      removeProcess: removeProcess,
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
        var inStorage = storageIds.filter(function (id) { return info[id].custom; });
        return {
          ramCapacity: capacity, used: u.used, free: u.free,
          ram: ramIds.map(function (id) { return copy(info[id]); }),
          storage: storageIds.map(function (id) { return copy(info[id]); }),
          counters: { swapOuts: counters.swapOuts, swapIns: counters.swapIns, refused: counters.refused },
          custom: {
            created: nextId - firstCustomId,
            active: activeCustom,
            inStorage: inStorage.length,
            storageMb: inStorage.reduce(function (n, id) { return n + info[id].size; }, 0)
          }
        };
      },
      getHistory: function () { return clone(history); }
    };
  }

  return { create: create, DEFAULT_CONFIG: DEFAULT_CONFIG, LIMITS: LIMITS };
});
