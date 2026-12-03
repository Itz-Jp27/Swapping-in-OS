/* guided.js: the Guided Demo. It plays GuidedScript on its OWN engine instance, using the shared Board.
   State is just "pos" (how many steps are done). Going back rebuilds a fresh engine and replays the steps,
   so the memory values can never drift. */
(function () {
  'use strict';
  var script = window.GuidedScript;
  var Guided = { active: false, config: { startMs: 2000, readMs: 4500 } };
  var engine, pos = 0, results = [], playing = false, completed = false, timer = null;

  function $(id) { return document.getElementById(id); }
  function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
  function reading(u) { return 'RAM used ' + u.used + ' MB, free ' + u.free + ' MB'; }

  // Beginner-friendly words for one finished step.
  function describe(i, r) {
    var st = script[i], p = engine.getProcess(st.id), name = p.id + ' ' + p.name;
    var what = st.action === 'swapIn' ? 'Swap In' : 'Swap Out', b = r.before, a = r.after, text;
    if (!r.ok) {
      text = name + ' requires ' + r.needed + ' MB, but only ' + r.free + ' MB is available. The operating system cannot bring this process into RAM yet. It is short by ' +
        r.shortfall + ' MB, so we need to swap out another process first. The demonstration waits here so you can read this. Press Next or Play to continue.';
    } else if (st.action === 'swapOut') {
      text = name + ' needs ' + p.size + ' MB and is in RAM. The operating system moves the whole process from RAM to secondary storage. RAM used goes from ' +
        b.used + ' MB to ' + a.used + ' MB, and free RAM grows from ' + b.free + ' MB to ' + a.free + ' MB.';
    } else {
      text = name + ' needs ' + p.size + ' MB and RAM has ' + b.free + ' MB free, so it fits. The operating system moves the whole process from secondary storage into RAM. RAM used goes from ' +
        b.used + ' MB to ' + a.used + ' MB, and free RAM falls from ' + b.free + ' MB to ' + a.free + ' MB.';
    }
    return {
      title: 'Step ' + (i + 1) + ' of ' + script.length + ': ' + (r.ok ? what + ' ' + name : 'Try to ' + what + ' ' + name + ' (refused)'),
      lead: st.lead, text: text, before: reading(b), after: r.ok ? reading(a) : reading(a) + ' (nothing moved)'
    };
  }

  function drawPanel() {
    var list = $('g-progress');
    list.textContent = '';
    script.forEach(function (st, i) {
      var refused = i < results.length ? !results[i].ok : st.refused;
      var li = document.createElement('li');
      li.className = (i < pos ? 'done ' : '') + (i + 1 === pos ? 'current ' : '') + (refused ? 'refused' : '');
      li.appendChild(document.createTextNode(String(i + 1)));
      if (refused) { var h = document.createElement('span'); h.className = 'visually-hidden'; h.textContent = ' (refused attempt)'; li.appendChild(h); }
      if (i + 1 === pos) { li.setAttribute('aria-current', 'step'); }
      list.appendChild(li);
    });

    var s = engine.getState();
    if (pos === 0) {
      $('g-title').textContent = 'Starting state (step 0 of ' + script.length + ')';
      $('g-lead').textContent = 'The demonstration begins here.';
      $('g-text').textContent = 'RAM holds P1 to P4 and uses ' + s.used + ' MB of its ' + s.ramCapacity + ' MB, so ' + s.free + ' MB is free. P5 and P6 are waiting in secondary storage.';
      $('g-before').textContent = 'Now: ' + reading(s);
      $('g-after').textContent = 'Step 1 will show what happens next.';
    } else {
      var d = describe(pos - 1, results[pos - 1]);
      $('g-title').textContent = d.title; $('g-lead').textContent = d.lead; $('g-text').textContent = d.text;
      $('g-before').textContent = d.before; $('g-after').textContent = d.after;
    }
    $('g-prev').disabled = pos === 0 || Board.busy;
    $('g-next').disabled = pos >= script.length || Board.busy;
    $('g-restart').disabled = Board.busy;
    $('g-play').innerHTML = completed ? 'Replay <kbd>Space</kbd>' : (playing ? 'Pause <kbd>Space</kbd>' : 'Play <kbd>Space</kbd>');
    $('g-done').hidden = !completed;
  }

  // Rebuilds the engine and replays the first k steps without animation.
  function goTo(k) {
    clearTimer();
    playing = false;
    engine = SwapEngine.create();
    results = [];
    for (var i = 0; i < k; i++) { results.push(engine.perform(script[i].action, script[i].id)); }
    pos = k;
    completed = k >= script.length;
    Board.setEngine(engine, false);
    if (k > 0) { Board.select(script[k - 1].id); }
    drawPanel();
  }

  // Runs the next step through the shared Board (animated).
  function advance() {
    timer = null;
    if (!Guided.active || Board.busy || pos >= script.length) return;
    var st = script[pos];
    Board.select(st.id);
    var r = Board.perform(st.action, st.id);
    results.push(r);
    pos++;
    if (!r.ok) { playing = false; }          // a refusal stops the demo until the learner continues
    drawPanel();
    Board.whenIdle(function () {              // never advance while a move is still sliding
      if (!Guided.active) return;
      completed = pos >= script.length;
      if (completed) { playing = false; }
      drawPanel();
      if (playing && !completed) { timer = setTimeout(advance, Guided.config.readMs); }
    });
  }

  Guided.enter = function () {
    Guided.active = true;
    goTo(0);
    playing = true;
    timer = setTimeout(advance, Guided.config.startMs);
    drawPanel();
  };
  Guided.leave = function () { Guided.active = false; playing = false; clearTimer(); };
  Guided.next = function () { if (!Guided.active || Board.busy || pos >= script.length) return; playing = false; clearTimer(); advance(); };
  Guided.prev = function () { if (!Guided.active || Board.busy || pos === 0) return; goTo(pos - 1); };
  Guided.restart = function () { if (!Guided.active || Board.busy) return; goTo(0); };
  Guided.replay = function () { if (!Guided.active || Board.busy) return; goTo(0); playing = true; timer = setTimeout(advance, 600); drawPanel(); };
  Guided.toggle = function () {
    if (!Guided.active) return;
    if (completed) { Guided.replay(); return; }
    if (playing) { playing = false; clearTimer(); }
    else { playing = true; clearTimer(); if (!Board.busy) { advance(); } }
    drawPanel();
  };
  Guided.state = function () { return { pos: pos, playing: playing, completed: completed, results: results.slice(), timerPending: !!timer }; };

  document.addEventListener('DOMContentLoaded', function () {
    $('g-prev').addEventListener('click', Guided.prev);
    $('g-next').addEventListener('click', Guided.next);
    $('g-play').addEventListener('click', Guided.toggle);
    $('g-restart').addEventListener('click', Guided.restart);
    $('g-replay').addEventListener('click', Guided.replay);
    Board.onBusy(function () { if (Guided.active && engine) { drawPanel(); } });
  });
  window.Guided = Guided;
})();
