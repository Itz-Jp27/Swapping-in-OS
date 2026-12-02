/* simulator.js: draws the engine's state and handles Experiment Mode.
   Rule of thumb: the page asks the engine to do things, then redraws from engine.getState(). */
(function () {
  'use strict';
  if (typeof SwapEngine === 'undefined') { return; }

  var engine = SwapEngine.create();
  var selectedId = null;
  var lastResult = null;
  var busy = false;            // true while a block is sliding
  var MOVE_MS = 700, GAP_MS = 500;

  function $(id) { return document.getElementById(id); }
  var ramCol = $('ram-column'), storageCol = $('storage-column');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function makeBlock(p) {
    var li = el('li', 'block proc-' + p.id + (p.id === selectedId ? ' selected' : ''));
    li.style.setProperty('--mb', p.size);
    var b = el('button', 'block-btn');
    b.type = 'button';
    b.setAttribute('data-id', p.id);
    b.setAttribute('aria-pressed', p.id === selectedId ? 'true' : 'false');
    b.appendChild(el('span', 'name', p.id + ' ' + p.name));
    b.appendChild(el('span', 'size', p.size + ' MB'));
    li.appendChild(b);
    return li;
  }

  function drawMemory(s) {
    var total = s.ram.concat(s.storage).reduce(function (n, p) { return n + p.size; }, 0);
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
    return total;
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
    $('counts').textContent = 'Swap Ins: ' + s.counters.swapIns + '   Swap Outs: ' + s.counters.swapOuts + '   Refused: ' + s.counters.refused;
  }

  function drawSelection() {
    var p = selectedId ? engine.getProcess(selectedId) : null;
    $('sel-info').hidden = !p;
    $('sel-help').hidden = !!p;
    if (p) {
      var inRam = p.location === 'ram';
      $('sel-id').textContent = p.id;
      $('sel-name').textContent = p.name;
      $('sel-size').textContent = p.size + ' MB';
      $('sel-loc').textContent = inRam ? 'RAM' : 'Secondary storage';
      $('sel-op').textContent = inRam ? 'Swap Out' : 'Swap In';
    }
    $('btn-out').disabled = busy || !(p && p.location === 'ram');
    $('btn-in').disabled = busy || !(p && p.location === 'storage');
  }

  function drawStatus() {
    var box = $('status'), r = lastResult;
    box.textContent = '';
    box.className = 'status' + (r ? (r.ok ? ' ok' : ' refused') : '');
    if (!r) {
      box.appendChild(el('p', 'status-title', 'Ready'));
      box.appendChild(el('p', '', 'Select a process to begin.'));
      return;
    }
    var name = r.action === 'swapOut' ? 'Swap Out' : 'Swap In';
    box.appendChild(el('p', 'status-title', r.ok ? name + ' complete' : name + ' refused'));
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

  function drawLog() {
    var log = $('log'), h = engine.getHistory();
    log.textContent = '';
    if (!h.length) { log.appendChild(el('li', 'log-empty', 'No activity yet.')); return; }
    h.slice().reverse().forEach(function (r) {
      var li = el('li');
      li.appendChild(el('span', 'tag ' + (r.ok ? 'ok' : 'refused'), '#' + r.number + ' ' + (r.ok ? 'Done' : 'Refused') + ': '));
      li.appendChild(document.createTextNode(r.message));
      log.appendChild(li);
    });
  }

  function render() {
    var s = engine.getState();
    drawMemory(s); drawStats(s); drawSelection(); drawStatus(); drawLog();
  }

  /* ---- Legend (built once) ---- */
  (function () {
    var s = engine.getState(), legend = $('legend');
    s.ram.concat(s.storage).sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (p) {
      var li = el('li', 'proc-' + p.id);
      li.appendChild(el('i'));
      li.appendChild(document.createTextNode(p.id + ' ' + p.name));
      legend.appendChild(li);
    });
  })();

  /* ---- Events ---- */
  function onPick(e) {
    var b = e.target.closest('.block-btn');
    if (!b || busy) return;
    var id = b.getAttribute('data-id');
    selectedId = (selectedId === id) ? null : id;   // clicking again deselects
    render();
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
  }

  function animateMove(id, before) {
    if (!canAnimate()) return;
    var target = blockEl(id), after = rects();
    if (!target || !before[id] || !after[id]) return;
    if (reduced()) { target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); return; }

    var diagram = document.querySelector('.diagram'), d = diagram.getBoundingClientRect();
    var from = before[id], to = after[id];
    var intoStorage = target.parentNode.id === 'storage-column';
    function frame(r, radius) {
      return { left: (r.left - d.left) + 'px', top: (r.top - d.top) + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: radius };
    }
    var fly = target.cloneNode(true);
    fly.classList.add('fly');
    fly.removeAttribute('aria-hidden');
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

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      fly.remove();
      target.style.visibility = '';
      setBusy(false);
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
    setTimeout(function () { b.classList.remove('refused'); }, 900);
    if (canAnimate() && !reduced()) {
      b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' },
        { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-in-out' });
    }
  }

  function operate(action) {
    if (!selectedId || busy) return;
    var id = selectedId, before = rects();
    lastResult = engine.perform(action, id);
    render();
    if (lastResult.ok) { animateMove(id, before); } else { refuseFlash(id); }
  }
  $('btn-out').addEventListener('click', function () { operate('swapOut'); });
  $('btn-in').addEventListener('click', function () { operate('swapIn'); });

  var dialog = $('reset-dialog');
  function doReset() { engine.reset(); selectedId = null; lastResult = null; render(); }
  $('btn-reset').addEventListener('click', function () {
    if (typeof dialog.showModal === 'function') { dialog.showModal(); }
    else if (window.confirm('Reset the simulation? Everything returns to its starting state.')) { doReset(); }
  });
  $('reset-cancel').addEventListener('click', function () { dialog.close(); });
  $('reset-confirm').addEventListener('click', function () { dialog.close(); doReset(); });

  /* ---- Mode switch. Guided Demo arrives in step 7. ---- */
  function setMode(guided) {
    $('mode-guided').setAttribute('aria-pressed', guided ? 'true' : 'false');
    $('mode-exp').setAttribute('aria-pressed', guided ? 'false' : 'true');
    $('guided-notice').hidden = !guided;
    $('experiment').hidden = guided;
  }
  $('mode-guided').addEventListener('click', function () { setMode(true); });
  $('mode-exp').addEventListener('click', function () { setMode(false); });

  render();
  window.SwapUI = { engine: engine, render: render };
})();
