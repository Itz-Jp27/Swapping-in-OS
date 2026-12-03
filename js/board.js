/* board.js: draws one engine's state (RAM, storage, summary cards, legend) and animates moves.
   Both Guided Demo and Experiment Yourself use this same board; each gives it its own engine.
   The board never decides what is allowed. It asks the engine, then redraws from engine.getState(). */
(function () {
  'use strict';

  var Board = { engine: null, selectable: true, selectedId: null, busy: false, MOVE_MS: 700, GAP_MS: 500 };
  var changeFns = [], busyFns = [], idleQueue = [], token = 0;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function procClass(p) {
    if (p.custom) { return 'proc-custom-' + ((parseInt(p.id.slice(1), 10) - 7) % 8); }
    return 'proc-' + p.id;
  }

  /* ---- Small toast message (used by several parts of the site) ---- */
  var toastTimer = null;
  window.Toast = {
    show: function (message, ms) {
      var t = $('toast');
      if (!t) return;
      t.textContent = message;
      t.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { t.hidden = true; }, ms || 3500);
    }
  };

  /* ---- Drawing ---- */
  function makeBlock(p) {
    var li = el('li', 'block ' + procClass(p) + (p.id === Board.selectedId ? ' selected' : ''));
    li.style.setProperty('--mb', p.size);
    var b = el('button', 'block-btn');
    b.type = 'button';
    b.disabled = !Board.selectable;
    b.setAttribute('data-id', p.id);
    b.setAttribute('aria-pressed', p.id === Board.selectedId ? 'true' : 'false');
    b.setAttribute('aria-label', p.id + ' ' + p.name + ', ' + p.size + ' MB');   // full name for screen readers, even when the name is hidden on small screens
    var name = el('span', 'name', p.id);
    name.appendChild(el('span', 'pname', ' ' + p.name));
    b.appendChild(name);
    b.appendChild(el('span', 'size', p.size + ' MB'));
    li.appendChild(b);
    return li;
  }

  function drawMemory(s) {
    var ramCol = $('ram-column'), storageCol = $('storage-column');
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
    var keep = storageCol.scrollTop;
    storageCol.textContent = '';
    s.storage.forEach(function (p) { storageCol.appendChild(makeBlock(p)); });
    if (!s.storage.length) { storageCol.appendChild(el('li', 'storage-empty', 'No processes in storage. Swap one out from RAM.')); }
    storageCol.scrollTop = keep;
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
  }

  function drawLegend(s) {
    var legend = $('legend');
    legend.textContent = '';
    s.ram.concat(s.storage).sort(function (a, b) { return parseInt(a.id.slice(1), 10) - parseInt(b.id.slice(1), 10); }).forEach(function (p) {
      var li = el('li', procClass(p));
      li.appendChild(el('i'));
      li.appendChild(document.createTextNode(p.id + ' ' + p.name));
      legend.appendChild(li);
    });
  }

  Board.render = function () {
    var s = Board.engine.getState();
    if (Board.selectedId && !Board.engine.getProcess(Board.selectedId)) { Board.selectedId = null; }
    drawMemory(s); drawStats(s); drawLegend(s);
    changeFns.forEach(function (fn) { fn(); });
  };

  /* ---- Selection ---- */
  Board.select = function (id) { Board.selectedId = id; Board.render(); };
  Board.toggle = function (id) {
    if (!Board.selectable || Board.busy) return;
    Board.select(Board.selectedId === id ? null : id);
  };
  function onPick(e) {
    var b = e.target.closest('.block-btn');
    if (b) { Board.toggle(b.getAttribute('data-id')); }
  }

  /* ---- Events other code can listen to ---- */
  Board.onChange = function (fn) { changeFns.push(fn); };
  Board.onBusy = function (fn) { busyFns.push(fn); };
  Board.whenIdle = function (fn) { if (!Board.busy) { fn(); } else { idleQueue.push(fn); } };
  function setBusy(on) {
    Board.busy = on;
    busyFns.forEach(function (fn) { fn(); });
    if (!on) { var q = idleQueue; idleQueue = []; q.forEach(function (fn) { fn(); }); }
  }

  /* Gives the board a different engine (a mode was entered). Any running animation is cancelled. */
  Board.setEngine = function (engine, selectable) {
    token++;
    idleQueue = [];
    Array.prototype.forEach.call(document.querySelectorAll('.fly'), function (f) { f.remove(); });
    Board.engine = engine;
    Board.selectable = selectable !== false;
    Board.selectedId = null;
    Board.busy = false;
    Board.render();
    busyFns.forEach(function (fn) { fn(); });
  };

  /* ---- Movement ----
     Plan: measure every block, let the engine do the move, redraw, then animate from the old
     positions to the new ones. A copy of the moved block ("fly") travels above the columns,
     because the columns hide anything that leaves them. */
  function canAnimate() { return typeof Element.prototype.animate === 'function'; }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  Board.reducedMotion = reduced;
  function blockEl(id) { var b = document.querySelector('.block-btn[data-id="' + id + '"]'); return b ? b.parentNode : null; }

  function rects() {
    var map = {};
    Array.prototype.forEach.call(document.querySelectorAll('#ram-column .block, #storage-column .block'), function (li) {
      var r = li.getBoundingClientRect();
      map[li.querySelector('.block-btn').getAttribute('data-id')] = { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    return map;
  }

  // Scrolls the storage list (not the page) so a block is inside the visible area.
  function ensureVisible(li) {
    var col = li.parentNode;
    if (!col || col.id !== 'storage-column') return;
    var c = col.getBoundingClientRect(), r = li.getBoundingClientRect();
    if (r.bottom > c.bottom) { col.scrollTop += r.bottom - c.bottom + 8; }
    else if (r.top < c.top) { col.scrollTop -= c.top - r.top + 8; }
  }

  function animateMove(id, before) {
    if (!canAnimate()) return;
    var target = blockEl(id);
    if (!target) return;
    ensureVisible(target);
    var after = rects();
    if (!before[id] || !after[id]) return;
    if (reduced()) { target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); return; }

    var tk = token;
    var diagram = document.querySelector('.diagram'), d = diagram.getBoundingClientRect();
    var from = before[id], to = after[id];
    var intoStorage = target.parentNode.id === 'storage-column';
    function frame(r, radius) {
      return { left: (r.left - d.left) + 'px', top: (r.top - d.top) + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: radius };
    }
    var fly = target.cloneNode(true);
    fly.classList.add('fly');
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
        { duration: Board.GAP_MS, delay: 150, easing: 'ease', fill: 'backwards' });
    });

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      if (tk !== token) return;           // the mode changed while this was moving
      fly.remove();
      target.style.visibility = '';
      setBusy(false);
    }
    var anim = fly.animate([start, frame(to, intoStorage ? '8px' : '0px')],
      { duration: Board.MOVE_MS, easing: 'ease-in-out', fill: 'forwards' });
    anim.onfinish = finish;
    setTimeout(finish, Board.MOVE_MS + 500);   // safety net, for example if the tab was in the background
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

  // A newly added program fades in (and slides up a little unless reduced motion is on).
  Board.appear = function (id) {
    var li = blockEl(id);
    if (!li) return;
    ensureVisible(li);
    if (!canAnimate()) return;
    var kf = reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }];
    li.animate(kf, { duration: reduced() ? 150 : 300, easing: 'ease-out' });
  };

  /* Asks the engine to do a swap, redraws, animates. Returns the engine's result, or null if a move is in progress. */
  Board.perform = function (action, id) {
    if (Board.busy) return null;
    var before = rects();
    var r = Board.engine.perform(action, id);
    Board.render();
    if (r.ok) { animateMove(id, before); } else { refuseFlash(id); }
    return r;
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('ram-column').addEventListener('click', onPick);
    $('storage-column').addEventListener('click', onPick);
  });
  window.Board = Board;
})();
