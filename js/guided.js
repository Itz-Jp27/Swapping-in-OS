/* guided.js: the Guided Demo.
   It has its own engine, so nothing a visitor does in Experiment Mode (including custom programs) can change it.
   It always plays the same approved six steps, starting from the predefined state. */
(function () {
  'use strict';
  if (typeof SwapEngine === 'undefined' || !window.SwapUI) { return; }

  var UI = window.SwapUI;
  var engine = SwapEngine.create();

  // Reading time after each step, in milliseconds. A refused step stays longer so the reason can be read
  // before the solution appears. Set HOLD_ON_REFUSAL to true to make autoplay wait for Next after every refusal.
  var START_DELAY = 3000, DWELL_OK = 5500, DWELL_REFUSED = 8000, RESUME_DELAY = 800;
  var HOLD_ON_REFUSAL = false;

  function who(id) { var p = engine.getProcess(id); return id + ' ' + p.name; }
  function size(id) { return engine.getProcess(id).size; }

  // The approved sequence: both refusals are included. The numbers in the text come from the engine's result.
  var STEPS = [
    { action: 'swapIn', id: 'P5', title: 'Try to swap in P5 Video Editor',
      explain: function (r) {
        return 'P5 Video Editor needs ' + r.needed + ' MB, but only ' + r.free + ' MB of RAM is free. It does not fit, so the operating system refuses the Swap In and nothing moves. To make room, another process must leave RAM first.';
      } },
    { action: 'swapOut', id: 'P4', title: 'Swap out P4 Compiler',
      explain: function (r) {
        return 'The operating system moves P4 Compiler (' + size('P4') + ' MB) from RAM to secondary storage. Its memory is released, so free RAM grows from ' + r.before.free + ' MB to ' + r.after.free + ' MB.';
      } },
    { action: 'swapIn', id: 'P5', title: 'Swap in P5 Video Editor',
      explain: function (r) {
        return 'Now P5 Video Editor needs ' + size('P5') + ' MB and ' + r.before.free + ' MB are free, so it fits. It moves from secondary storage into RAM, which now holds ' + r.after.used + ' MB with ' + r.after.free + ' MB free.';
      } },
    { action: 'swapIn', id: 'P6', title: 'Try to swap in P6 Terminal',
      explain: function (r) {
        return 'P6 Terminal needs ' + r.needed + ' MB, but ' + (r.free === 0 ? 'RAM is full' : 'only ' + r.free + ' MB is free') + '. Even a small process is refused when there is no room, so the operating system must free space first.';
      } },
    { action: 'swapOut', id: 'P3', title: 'Swap out P3 Music Player',
      explain: function (r) {
        return 'The operating system moves P3 Music Player (' + size('P3') + ' MB) to secondary storage. Free RAM grows from ' + r.before.free + ' MB to ' + r.after.free + ' MB, which is enough for P6.';
      } },
    { action: 'swapIn', id: 'P6', title: 'Swap in P6 Terminal',
      explain: function (r) {
        return 'P6 Terminal needs ' + size('P6') + ' MB and ' + r.before.free + ' MB are free, so it fits. RAM now holds ' + r.after.used + ' MB with ' + r.after.free + ' MB free.';
      } }
  ];
  var TOTAL = STEPS.length;

  var done = 0;          // how many steps have been played
  var results = [];      // the engine's result for each played step
  var playing = false;
  var timer = null;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }

  /* ---- The panel ---- */
  function drawPanel() {
    var s = engine.getState(), last = done ? results[done - 1] : null;
    $('g-progress-text').textContent = done ? 'Step ' + done + ' of ' + TOTAL : 'Starting state';
    var bar = $('g-bar');
    bar.setAttribute('aria-valuenow', done);
    bar.setAttribute('aria-valuetext', done ? 'Step ' + done + ' of ' + TOTAL : 'Not started');
    bar.firstElementChild.style.width = (done / TOTAL * 100) + '%';

    var cmp = $('g-compare');
    cmp.textContent = '';
    if (!last) {
      $('g-step-title').textContent = 'Starting state';
      $('g-explain').textContent = 'RAM holds P1 to P4, using ' + s.used + ' MB of ' + s.ramCapacity + ' MB with ' + s.free + ' MB free. P5 Video Editor and P6 Terminal wait in secondary storage. The demo will try to bring them into RAM.';
    } else {
      $('g-step-title').textContent = STEPS[done - 1].title + (last.ok ? '' : ' (refused)');
      $('g-explain').textContent = STEPS[done - 1].explain(last);
      [['RAM used', last.before.used, last.after.used], ['Free RAM', last.before.free, last.after.free]].forEach(function (row) {
        var wrap = el('div');
        wrap.appendChild(el('dt', '', row[0]));
        wrap.appendChild(el('dd', '', row[1] + ' MB before, ' + row[2] + ' MB after'));
        cmp.appendChild(wrap);
      });
    }

    var list = $('g-steps');
    Array.prototype.forEach.call(list.children, function (li, i) {
      var played = i < done;
      li.className = (played ? 'played' : '') + (i === done - 1 ? ' current' : '') + (played && !results[i].ok ? ' refused' : '');
      if (i === done - 1) { li.setAttribute('aria-current', 'step'); } else { li.removeAttribute('aria-current'); }
      li.lastChild.textContent = played && !results[i].ok ? ' (refused)' : '';
    });

    $('g-done-box').hidden = done < TOTAL;
    drawButtons();
  }

  function drawButtons() {
    var busy = UI.isBusy();
    $('g-prev').disabled = busy || done === 0;
    $('g-next').disabled = busy || done >= TOTAL;
    $('g-restart').disabled = busy;
    var play = $('g-play');
    play.textContent = playing ? 'Pause' : 'Play';
    play.disabled = done >= TOTAL;
  }

  /* ---- Playing ---- */
  function schedule(delay) {
    clearTimer();
    if (!playing || done >= TOTAL) return;
    timer = setTimeout(function () { timer = null; next(); }, delay);
  }

  function afterStep() {
    if (done >= TOTAL) { playing = false; clearTimer(); drawPanel(); return; }
    drawButtons();
    var refused = !results[done - 1].ok;
    if (refused && HOLD_ON_REFUSAL) { playing = false; drawButtons(); return; }
    schedule(refused ? DWELL_REFUSED : DWELL_OK);
  }

  function next() {
    if (UI.mode !== 'guided' || UI.isBusy() || done >= TOTAL) return;
    clearTimer();
    var st = STEPS[done];
    // afterStep runs later, once `done` and `results` are updated below (the callback can fire at once with reduced motion)
    var r = UI.step(st.action, st.id, function () { setTimeout(afterStep, 0); });
    if (!r) return;
    results[done] = r;
    done++;
    drawPanel();
  }

  // Rebuild the state after n steps without animation (used by Previous, Restart and Enter).
  function replay(n) {
    clearTimer();
    engine.reset();
    results = [];
    for (var i = 0; i < n; i++) { results.push(engine.perform(STEPS[i].action, STEPS[i].id)); }
    done = n;
    UI.setMark(n ? STEPS[n - 1].id : null);
    UI.drawNow();
    drawPanel();
  }

  function prev() {
    if (UI.mode !== 'guided' || UI.isBusy() || done === 0) return;
    playing = false;                     // going back by hand stops autoplay
    replay(done - 1);
  }

  function togglePlay() {
    if (UI.mode !== 'guided' || done >= TOTAL) return;
    playing = !playing;
    if (playing) { if (!UI.isBusy()) schedule(RESUME_DELAY); } else { clearTimer(); }
    drawButtons();
  }

  function restart() {
    if (UI.mode !== 'guided' || UI.isBusy()) return;
    playing = true;
    replay(0);
    schedule(START_DELAY);
  }

  function enter() {
    UI.useEngine(engine, false);
    playing = true;
    replay(0);
    schedule(START_DELAY);
  }
  function leave() { playing = false; clearTimer(); }

  /* ---- Wiring ---- */
  (function buildList() {
    var list = $('g-steps');
    STEPS.forEach(function (st, i) {
      var li = el('li');
      li.appendChild(document.createTextNode(st.title));
      li.appendChild(document.createElement('span'));
      list.appendChild(li);
    });
  })();

  $('g-prev').addEventListener('click', prev);
  $('g-next').addEventListener('click', next);
  $('g-play').addEventListener('click', togglePlay);
  $('g-restart').addEventListener('click', restart);
  $('g-replay').addEventListener('click', restart);
  $('g-try').addEventListener('click', function () { UI.showMode('exp', true); });
  UI.subscribe(function () { if (UI.mode === 'guided') drawButtons(); });

  window.SwapGuided = {
    enter: enter, leave: leave, next: next, prev: prev, toggle: togglePlay, restart: restart,
    stepCount: TOTAL,
    getEngine: function () { return engine; },
    isPlaying: function () { return playing; }
  };
})();
