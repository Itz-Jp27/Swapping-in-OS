/* experiment.js: Experiment Yourself. Selection, Swap In/Out buttons, status, activity log,
   reset, and "Add your own program". It owns ONE engine that lives as long as the page,
   so the experiment is still there when the visitor switches modes and comes back. */
(function () {
  'use strict';
  var engine = SwapEngine.create();
  var Experiment = { active: false, engine: engine };
  var lastResult = null, storedSelection = null, pendingRemove = null;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  var ACTION = { swapOut: 'Swap Out', swapIn: 'Swap In', add: 'Added program', remove: 'Removed program' };

  function drawSelection() {
    var p = Board.selectedId ? engine.getProcess(Board.selectedId) : null, s = engine.getState();
    $('sel-info').hidden = !p;
    $('sel-help').hidden = !!p;
    var hint = 'Select a process first. Swap Out works on processes in RAM, Swap In on processes in secondary storage.';
    if (p) {
      var inRam = p.location === 'ram', fit;
      if (inRam) {
        fit = 'Swapping out frees ' + p.size + ' MB, so free RAM would become ' + (s.free + p.size) + ' MB.';
        hint = 'Swap In is off because this process is already in RAM.';
      } else {
        var c = engine.canSwapIn(p.id);
        fit = c.ok ? 'Fits now: it needs ' + c.needed + ' MB and ' + c.free + ' MB is free.'
          : 'Does not fit yet: it needs ' + c.needed + ' MB but only ' + c.free + ' MB is free (short by ' + c.shortfall + ' MB).';
        hint = 'Swap Out is off because this process is already in secondary storage.';
      }
      $('sel-id').textContent = p.id;
      $('sel-name').textContent = p.name;
      $('sel-size').textContent = p.size + ' MB';
      $('sel-loc').textContent = inRam ? 'RAM' : 'Secondary storage';
      $('sel-op').textContent = inRam ? 'Swap Out' : 'Swap In';
      $('sel-fit').textContent = fit;
    }
    $('btn-out').disabled = Board.busy || !(p && p.location === 'ram');
    $('btn-in').disabled = Board.busy || !(p && p.location === 'storage');
    $('action-hint').textContent = Board.busy ? 'Please wait for the move to finish.' : hint;
    $('btn-reset').disabled = Board.busy;
  }

  function drawStatus() {
    var box = $('status'), r = lastResult;
    box.textContent = '';
    box.className = 'status' + (r ? (r.ok ? ' ok' : ' refused') : '');
    if (!r) { box.appendChild(el('p', 'status-title', 'Ready')); box.appendChild(el('p', '', 'Select a process to begin.')); return; }
    var title = r.action === 'add' ? 'Program added' : r.action === 'remove' ? 'Program removed'
      : (ACTION[r.action] + (r.ok ? ' complete' : ' refused'));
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

  function drawLog() {
    var log = $('log'), h = engine.getHistory();
    log.textContent = '';
    if (!h.length) { log.appendChild(el('li', 'log-empty', 'No activity yet.')); return; }
    h.slice().reverse().forEach(function (r) {
      var li = el('li'), head = el('div', 'log-head');
      var outcome = r.ok ? (r.action === 'add' ? 'Added' : r.action === 'remove' ? 'Removed' : 'Done') : 'Refused';
      head.appendChild(el('span', 'num', '#' + r.number));
      head.appendChild(el('span', 'act', ACTION[r.action]));
      head.appendChild(el('span', 'who', r.processId + (r.processName ? ' ' + r.processName : '')));
      head.appendChild(el('span', 'tag ' + (r.ok ? 'ok' : 'refused'), outcome));
      li.appendChild(head);
      li.appendChild(el('p', 'log-msg', r.message));
      log.appendChild(li);
    });
  }

  function drawCustom() {
    var s = engine.getState();
    $('cs-created').textContent = s.custom.created + ' (' + s.custom.active + ' of ' + SwapEngine.LIMITS.maxCustom + ' in use)';
    $('cs-storage').textContent = s.custom.inStorage;
    $('cs-mb').textContent = s.custom.storageMb + ' MB';
    var list = $('custom-list');
    list.textContent = '';
    s.ram.concat(s.storage).filter(function (p) { return p.custom; }).forEach(function (p) {
      var where = engine.getProcess(p.id).location === 'ram' ? 'in RAM' : 'in secondary storage';
      var li = el('li');
      li.appendChild(el('span', '', p.id + ' ' + p.name + ', ' + p.size + ' MB, ' + where));
      var b = el('button', 'btn', 'Remove');
      b.type = 'button';
      b.disabled = Board.busy;
      b.setAttribute('data-remove', p.id);
      b.setAttribute('aria-label', 'Remove ' + p.id + ' ' + p.name);
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function refresh() {
    var s = engine.getState();
    $('counts').textContent = 'Swap Ins: ' + s.counters.swapIns + '   Swap Outs: ' + s.counters.swapOuts + '   Refused: ' + s.counters.refused;
    drawSelection(); drawStatus(); drawLog(); drawCustom();
  }

  /* ---- Actions ---- */
  function operate(action) {
    var id = Board.selectedId, p = id && engine.getProcess(id);
    if (Board.busy || !p) return;
    if ((action === 'swapOut') !== (p.location === 'ram')) return;     // wrong location: the button is off too
    lastResult = Board.perform(action, id);
    refresh();
  }

  function ask(dialog, onYes, fallbackText) {
    dialog.onYes = onYes;
    if (typeof dialog.showModal === 'function') { dialog.showModal(); }
    else if (window.confirm(fallbackText)) { onYes(); }
  }

  function clearForm() {
    $('custom-name').value = ''; $('custom-size').value = '';
    $('custom-error').textContent = '';
    $('custom-name').removeAttribute('aria-invalid'); $('custom-size').removeAttribute('aria-invalid');
  }

  function submitCustom(e) {
    e.preventDefault();
    var nameEl = $('custom-name'), sizeEl = $('custom-size');
    nameEl.removeAttribute('aria-invalid'); sizeEl.removeAttribute('aria-invalid');
    var r = engine.addProcess(nameEl.value, sizeEl.value);
    if (!r.ok) {
      $('custom-error').textContent = r.message;
      var field = /^name/.test(r.code) ? nameEl : sizeEl;
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      return;
    }
    clearForm();
    lastResult = r;
    Board.render();
    Board.appear(r.process.id);
    refresh();
    window.Toast.show('Added ' + r.process.id + ' ' + r.process.name + ' (' + r.process.size + ' MB) to secondary storage.');
  }

  /* ---- Entering and leaving the mode ---- */
  Experiment.enter = function () {
    Experiment.active = true;
    Board.setEngine(engine, true);
    if (storedSelection && engine.getProcess(storedSelection)) { Board.select(storedSelection); }
    refresh();
  };
  Experiment.leave = function () { storedSelection = Board.selectedId; Experiment.active = false; };

  /* ---- Used by the keyboard shortcuts ---- */
  Experiment.pressNumber = function (n) { var id = 'P' + n; if (!Board.busy && engine.getProcess(id)) { Board.toggle(id); } };
  Experiment.swapOut = function () { operate('swapOut'); };
  Experiment.swapIn = function () { operate('swapIn'); };

  document.addEventListener('DOMContentLoaded', function () {
    Board.onChange(function () { if (Experiment.active) { refresh(); } });
    Board.onBusy(function () { if (Experiment.active) { refresh(); } });
    $('btn-out').addEventListener('click', Experiment.swapOut);
    $('btn-in').addEventListener('click', Experiment.swapIn);
    $('custom-form').addEventListener('submit', submitCustom);

    var resetDlg = $('reset-dialog'), removeDlg = $('remove-dialog');
    $('btn-reset').addEventListener('click', function () {
      ask(resetDlg, function () { engine.reset(); lastResult = null; storedSelection = null; clearForm(); Board.select(null); refresh(); },
        'Reset the simulation? Everything returns to its starting state.');
    });
    $('reset-cancel').addEventListener('click', function () { resetDlg.close(); });
    $('reset-confirm').addEventListener('click', function () { resetDlg.close(); resetDlg.onYes(); });

    $('custom-list').addEventListener('click', function (e) {
      var b = e.target.closest('[data-remove]');
      if (!b || Board.busy) return;
      var id = b.getAttribute('data-remove'), p = engine.getProcess(id);
      if (!p) return;
      $('remove-text').textContent = 'Remove ' + p.id + ' ' + p.name + ' (' + p.size + ' MB)? It will be deleted from the experiment. This is not a Swap Out.' +
        (p.location === 'ram' ? ' It is in RAM now, so its ' + p.size + ' MB will become free.' : '');
      ask(removeDlg, function () {
        var r = engine.removeProcess(id);
        lastResult = r;
        Board.render();       // clears the selection if it was the removed program
        refresh();
      }, 'Remove ' + p.id + ' ' + p.name + ' from the experiment?');
    });
    $('remove-cancel').addEventListener('click', function () { removeDlg.close(); });
    $('remove-confirm').addEventListener('click', function () { removeDlg.close(); removeDlg.onYes(); });
  });
  window.Experiment = Experiment;
})();
