/* simulator.js: draws an engine's state and runs Experiment Mode.
   Rule of thumb: the page asks an engine to do things, then redraws from engine.getState().
   Two engines exist: this file owns the Experiment one, guided.js owns the Guided Demo one.
   Both are drawn by the same code below, and other scripts talk to it through window.SwapUI. */
(function () {
  'use strict';
  if (typeof SwapEngine === 'undefined') { return; }

  var expEngine = SwapEngine.create();
  var engine = expEngine;       // the engine being drawn right now
  var mode = null;              // null (choice screen), 'guided' or 'exp'
  var interactive = true;       // true in Experiment Mode: blocks can be selected
  var selectedId = null;        // Experiment Mode: the picked process
  var markId = null;            // Guided Demo: the process the current step is about
  var busy = false;             // true while a block is sliding
  var listeners = [];
  var MOVE_MS = 700, GAP_MS = 500, REFUSE_MS = 900;

  // Muted colours for programs the visitor adds. P1 to P6 have their own colours in base.css.
  // White text on each has a contrast of at least 4.5:1 (checked in the browser tests).
  var CUSTOM_COLORS = ['#2f7d46', '#8c3a63', '#28738f', '#b3541e', '#6b4f7a', '#7d6a14', '#8a4f4f', '#3d6b6b'];
  var slots = {};               // custom process id -> index in CUSTOM_COLORS

  function $(id) { return document.getElementById(id); }
  var ramCol = $('ram-column'), storageCol = $('storage-column');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function idNumber(id) { return Number(String(id).replace(/\D/g, '')) || 0; }
  function byId(a, b) { return idNumber(a.id) - idNumber(b.id); }
  function colorOf(id) { return CUSTOM_COLORS[(slots[id] || 0) % CUSTOM_COLORS.length]; }

  // Each visitor-added program gets the lowest colour slot that no other active custom program uses,
  // so the (at most 8) active ones always look different.
  function assignColors(s) {
    var present = s.ram.concat(s.storage).filter(function (p) { return p.custom; }).sort(byId);
    var live = {};
    present.forEach(function (p) { live[p.id] = true; });
    Object.keys(slots).forEach(function (id) { if (!live[id]) delete slots[id]; });
    present.forEach(function (p) {
      if (slots[p.id] !== undefined) return;
      var taken = {};
      Object.keys(slots).forEach(function (id) { taken[slots[id]] = true; });
      var i = 0;
      while (taken[i] && i < CUSTOM_COLORS.length) i++;
      slots[p.id] = i % CUSTOM_COLORS.length;
    });
  }

  function notify() { listeners.forEach(function (fn) { fn(); }); }

  /* ---- Drawing ---- */
  function makeBlock(p) {
    var hi = interactive ? selectedId : markId;
    var small = p.size <= 17 ? ' tiny' : (p.size <= 24 ? ' small' : '');
    var li = el('li', 'block' + (p.custom ? ' custom' : ' proc-' + p.id) + small + (p.id === hi ? ' selected' : ''));
    li.style.setProperty('--mb', p.size);
    if (p.custom) li.style.setProperty('--c', colorOf(p.id));
    var b;
    if (interactive) {
      b = el('button', 'block-btn');
      b.type = 'button';
      b.setAttribute('aria-pressed', p.id === selectedId ? 'true' : 'false');
      b.setAttribute('aria-label', p.id + ' ' + p.name + ', ' + p.size + ' MB');
    } else {
      b = el('div', 'block-btn');      // Guided Demo: blocks are shown, not clickable
    }
    b.setAttribute('data-id', p.id);
    b.setAttribute('title', p.id + ' ' + p.name + ', ' + p.size + ' MB');
    b.appendChild(el('span', 'name', p.id + ' ' + p.name));
    b.appendChild(el('span', 'size', p.size + ' MB'));
    li.appendChild(b);
    return li;
  }

  function drawMemory(s) {
    ramCol.style.setProperty('--mb', s.ramCapacity);
    ramCol.textContent = '';
    s.ram.forEach(function (p) { ramCol.appendChild(makeBlock(p)); });
    if (s.free > 0) {
      var f = el('li', 'free');
      f.style.setProperty('--mb', s.free);
      f.setAttribute('aria-label', 'Free RAM, ' + s.free + ' MB');
      f.appendChild(el('span', '', 'Free ' + s.free + ' MB'));
      ramCol.appendChild(f);
    }
    storageCol.textContent = '';
    s.storage.forEach(function (p) { storageCol.appendChild(makeBlock(p)); });
    if (!s.storage.length) { storageCol.appendChild(el('li', 'storage-empty', 'No processes in storage. Swap one out from RAM.')); }
  }

  function drawStats(s) {
    $('stat-used').textContent = s.used + ' MB';
    $('stat-used-sub').textContent = 'of ' + s.ramCapacity + ' MB';
    $('stat-free').textContent = s.free + ' MB';
    $('stat-outs').textContent = s.counters.swapOuts;
    $('stat-ins').textContent = s.counters.swapIns;
    $('ram-cap').textContent = s.ramCapacity + ' MB';
    $('meter-fill').style.width = (s.used / s.ramCapacity * 100) + '%';
    $('free-fill').style.width = (s.free / s.ramCapacity * 100) + '%';
    $('count-ins').textContent = s.counters.swapIns;
    $('count-outs').textContent = s.counters.swapOuts;
    $('count-refused').textContent = s.counters.refused;
  }

  function drawSelection(s) {
    s = s || engine.getState();
    var p = (interactive && selectedId) ? engine.getProcess(selectedId) : null;
    $('sel-info').hidden = !p;
    $('sel-help').hidden = !!p;
    if (p) {
      var inRam = p.location === 'ram';
      $('sel-id').textContent = p.id;
      $('sel-name').textContent = p.name;
      $('sel-size').textContent = p.size + ' MB';
      $('sel-loc').textContent = inRam ? 'RAM' : 'Secondary storage';
      $('sel-op').textContent = inRam ? 'Swap Out' : 'Swap In';
      var fit;
      if (inRam) { fit = 'Already in RAM'; }
      else if (p.size <= s.free) { fit = 'Yes (needs ' + p.size + ' MB, ' + s.free + ' MB free)'; }
      else { fit = 'No (needs ' + p.size + ' MB, only ' + s.free + ' MB free, short by ' + (p.size - s.free) + ' MB)'; }
      $('sel-fit').textContent = fit;
    }
    $('btn-out').disabled = !interactive || busy || !(p && p.location === 'ram');
    $('btn-in').disabled = !interactive || busy || !(p && p.location === 'storage');
  }

  var ACTION_NAME = { swapOut: 'Swap Out', swapIn: 'Swap In' };

  // The status box shows the newest history entry; the log below it shows the entries before that.
  function drawStatus(h) {
    var box = $('status'), r = h.length ? h[h.length - 1] : null;
    box.textContent = '';
    box.className = 'status' + (r ? (r.ok ? ' ok' : ' refused') : '');
    if (!r) {
      box.appendChild(el('p', 'status-title', 'Ready'));
      box.appendChild(el('p', '', mode === 'guided' ? 'The demo is at its starting state.' : 'Select a process to begin.'));
      return;
    }
    var title;
    if (r.action === 'add') title = 'Program added';
    else if (r.action === 'remove') title = 'Program removed';
    else title = ACTION_NAME[r.action] + (r.ok ? ' complete' : ' refused');
    box.appendChild(el('p', 'status-title', title));
    box.appendChild(el('p', '', r.message));
    if (r.code === 'not-enough-ram') {
      var fig = el('p', 'figures');
      [['Needs', r.needed], ['Free', r.free], ['Short by', r.shortfall]].forEach(function (x) {
        var span = el('span', '', x[0] + ' ');
        span.appendChild(el('b', '', x[1] + ' MB'));
        fig.appendChild(span);
      });
      box.appendChild(fig);
    }
  }

  var TAG = { swapOut: 'Done', swapIn: 'Done', add: 'Added', remove: 'Removed' };

  function drawLog(h) {
    var log = $('log');
    log.textContent = '';
    if (h.length === 0) { log.appendChild(el('li', 'log-empty', 'No activity yet.')); return; }
    if (h.length === 1) { log.appendChild(el('li', 'log-empty', 'No earlier activity.')); return; }
    h.slice(0, -1).reverse().forEach(function (r) {
      var li = el('li');
      li.appendChild(el('span', 'tag ' + (r.ok ? 'ok' : 'refused'), '#' + r.number + ' ' + (r.ok ? TAG[r.action] : 'Refused') + ': '));
      li.appendChild(document.createTextNode(r.message));
      log.appendChild(li);
    });
  }

  // Rebuilt on every draw, so custom programs appear and disappear together with their blocks.
  function drawLegend(s) {
    var legend = $('legend');
    legend.textContent = '';
    s.ram.concat(s.storage).sort(byId).forEach(function (p) {
      var li = el('li', p.custom ? '' : 'proc-' + p.id);
      if (p.custom) li.style.setProperty('--c', colorOf(p.id));
      li.appendChild(el('i'));
      li.appendChild(document.createTextNode(p.id + ' ' + p.name));
      legend.appendChild(li);
    });
  }

  function render() {
    if (interactive && selectedId && !engine.getProcess(selectedId)) { selectedId = null; }   // it was removed
    var s = engine.getState(), h = engine.getHistory();
    if (engine === expEngine) { assignColors(s); }
    drawMemory(s); drawStats(s); drawSelection(s); drawStatus(h); drawLog(h); drawLegend(s);
    notify();
  }

  /* ---- Selecting (Experiment Mode) ---- */
  function select(id) {
    if (!interactive || busy) return;
    selectedId = (selectedId === id) ? null : id;     // choosing it again deselects
    render();
  }
  function onPick(e) {
    var b = e.target.closest('.block-btn');
    if (!b || !interactive || busy) return;
    select(b.getAttribute('data-id'));
  }
  ramCol.addEventListener('click', onPick);
  storageCol.addEventListener('click', onPick);

  /* ---- Movement ----
     Plan: measure every block, let the engine do the move, redraw, then animate from the old
     positions to the new ones. A copy of the moved block ("fly") travels above the columns,
     because the columns hide anything that leaves them. */
  function canAnimate() { return typeof Element.prototype.animate === 'function'; }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function blockEl(id) { var b = document.querySelector('.block-btn[data-id="' + id + '"]'); return b ? b.parentNode : null; }

  function rects() {
    var map = {};
    Array.prototype.forEach.call(document.querySelectorAll('#ram-column .block, #storage-column .block'), function (li) {
      var r = li.getBoundingClientRect();
      map[li.querySelector('.block-btn').getAttribute('data-id')] = { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    return map;
  }

  function setBusy(on) {
    busy = on;
    $('btn-reset').disabled = on;
    drawSelection();
    notify();
  }

  function animateMove(id, before, done) {
    function finishNow() { if (done) done(); }
    if (!canAnimate()) { finishNow(); return; }
    var target = blockEl(id), after = rects();
    if (!target || !before[id] || !after[id]) { finishNow(); return; }
    if (reduced()) { target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); finishNow(); return; }

    var diagram = document.querySelector('.diagram'), d = diagram.getBoundingClientRect();
    var from = before[id], to = after[id];
    var intoStorage = target.parentNode.id === 'storage-column';
    function frame(r, radius) {
      return { left: (r.left - d.left) + 'px', top: (r.top - d.top) + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: radius };
    }
    var fly = target.cloneNode(true);
    fly.classList.add('fly');
    // The copy is only a picture. Screen readers and keyboard users must not meet a second button.
    fly.setAttribute('aria-hidden', 'true');
    fly.setAttribute('inert', '');
    Array.prototype.forEach.call(fly.querySelectorAll('[data-id]'), function (n) {
      n.removeAttribute('data-id'); n.removeAttribute('aria-label'); n.removeAttribute('title'); n.setAttribute('tabindex', '-1');
    });
    var start = frame(from, intoStorage ? '0px' : '8px');
    for (var k in start) { fly.style[k] = start[k]; }
    diagram.appendChild(fly);
    target.style.visibility = 'hidden';
    setBusy(true);

    // The other blocks slide to close the gap.
    Object.keys(after).forEach(function (other) {
      if (other === id || !before[other]) return;
      var dy = before[other].top - after[other].top;
      if (Math.abs(dy) < 1) return;
      blockEl(other).animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }],
        { duration: GAP_MS, delay: 150, easing: 'ease', fill: 'backwards' });
    });

    var finished = false;
    function finish() {
      if (finished) return;
      finished = true;
      fly.remove();
      target.style.visibility = '';
      setBusy(false);
      finishNow();
    }
    var anim = fly.animate([start, frame(to, intoStorage ? '8px' : '0px')],
      { duration: MOVE_MS, easing: 'ease-in-out', fill: 'forwards' });
    anim.onfinish = finish;
    setTimeout(finish, MOVE_MS + 500);   // safety net, for example if the tab was in the background
  }

  // One short sideways nudge and a red outline.
  function refuseFlash(id) {
    var li = blockEl(id), b = li && li.querySelector('.block-btn');
    if (!b) return;
    b.classList.add('refused');
    setTimeout(function () { b.classList.remove('refused'); }, REFUSE_MS);
    if (canAnimate() && !reduced()) {
      b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' },
        { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-in-out' });
    }
  }

  // One swap attempt on the engine being drawn. Used by Experiment Mode and by the Guided Demo.
  // Returns the engine's result at once; done(result) is called when the movement (or refusal flash) is over.
  function step(action, id, done) {
    if (busy) return null;
    var before = rects();
    var result = engine.perform(action, id);
    if (!interactive) { markId = id; }
    render();
    if (result.ok) { animateMove(id, before, function () { if (done) done(result); }); }
    else { refuseFlash(id); if (done) setTimeout(function () { done(result); }, REFUSE_MS); }
    return result;
  }

  function operate(action) {
    if (!interactive || !selectedId || busy) return null;
    return step(action, selectedId);
  }
  $('btn-out').addEventListener('click', function () { operate('swapOut'); });
  $('btn-in').addEventListener('click', function () { operate('swapIn'); });

  /* ---- Reset (Experiment Mode) ---- */
  var dialog = $('reset-dialog');
  function doReset() { expEngine.reset(); selectedId = null; render(); }
  $('btn-reset').addEventListener('click', function () {
    if (typeof dialog.showModal === 'function') { dialog.showModal(); }
    else if (window.confirm('Reset the simulation? Everything returns to its starting state and custom programs are removed.')) { doReset(); }
  });
  $('reset-cancel').addEventListener('click', function () { dialog.close(); });
  $('reset-confirm').addEventListener('click', function () { dialog.close(); doReset(); });

  /* ---- Modes ---- */
  function applyModeParts() {
    Array.prototype.forEach.call(document.querySelectorAll('#sim [data-only]'), function (n) {
      n.hidden = n.getAttribute('data-only') !== mode;
    });
    $('status').setAttribute('aria-live', mode === 'guided' ? 'off' : 'polite');   // the demo panel announces itself
  }

  // Called by guided.js: draw this engine, read-only.
  function useEngine(e, isInteractive) {
    engine = e; interactive = isInteractive; markId = null;
  }

  function showMode(m, focusToggle) {
    if (busy || (m !== 'guided' && m !== 'exp')) return;
    var leaving = mode;
    if (leaving === m) return;
    if (leaving === 'guided' && window.SwapGuided) { window.SwapGuided.leave(); }
    mode = m;
    $('sim').setAttribute('data-mode', m);
    $('mode-select').hidden = true;
    $('sim-main').hidden = false;
    $('mode-guided').setAttribute('aria-pressed', m === 'guided' ? 'true' : 'false');
    $('mode-exp').setAttribute('aria-pressed', m === 'exp' ? 'true' : 'false');
    applyModeParts();
    if (m === 'exp') { useEngine(expEngine, true); render(); }
    else if (window.SwapGuided) { window.SwapGuided.enter(); }    // Guided Demo always starts from its own predefined state
    if (focusToggle) { $(m === 'guided' ? 'mode-guided' : 'mode-exp').focus(); }
    notify();
  }
  $('choose-guided').addEventListener('click', function () { showMode('guided', true); });
  $('choose-exp').addEventListener('click', function () { showMode('exp', true); });
  $('mode-guided').addEventListener('click', function () { showMode('guided'); });
  $('mode-exp').addEventListener('click', function () { showMode('exp'); });

  // Mode buttons are locked while a block moves.
  listeners.push(function () {
    $('mode-guided').disabled = busy; $('mode-exp').disabled = busy;
    $('choose-guided').disabled = busy; $('choose-exp').disabled = busy;
  });

  /* ---- Is the simulator on screen? (used by keys.js) ----
     True while at least a quarter of the memory diagram is visible. Scroll down to the FAQ and it turns false,
     so the page keeps its normal keyboard behaviour there. Measured at the moment a key is pressed. */
  function simulatorOnScreen() {
    var r = document.querySelector('.diagram').getBoundingClientRect();
    if (r.height <= 0) return false;
    var visible = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    return visible >= r.height * 0.25;
  }

  var hintTimer = null;
  function hint(text) {
    var h = $('key-hint');
    h.textContent = text;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { h.textContent = ''; }, 3500);
  }

  function renderIfActive() { if (mode) render(); }

  window.SwapUI = {
    get engine() { return engine; },
    get mode() { return mode; },
    experimentEngine: expEngine,
    render: renderIfActive,
    select: select,
    selectedId: function () { return selectedId; },
    operate: operate,
    step: step,
    isBusy: function () { return busy; },
    isActive: function () {
      return !!mode && (document.documentElement.hasAttribute('data-exhibition') || simulatorOnScreen());
    },
    subscribe: function (fn) { listeners.push(fn); },
    useEngine: useEngine,
    setMark: function (id) { markId = id; },
    drawNow: function () { render(); },
    showMode: showMode,
    hint: hint,
    colorOf: colorOf
  };
})();
