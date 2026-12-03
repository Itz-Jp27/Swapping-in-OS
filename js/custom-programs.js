/* custom-programs.js: "Add your own program" (Experiment Mode only).
   The rules (size, name, limit, ids) live in engine.js. This file only reads the form and shows messages. */
(function () {
  'use strict';
  if (!window.SwapUI) { return; }

  var UI = window.SwapUI, engine = UI.experimentEngine;
  var NOTE_MS = 4000;
  var noteTimer = null, pendingRemove = null;

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  function note(text) {
    var n = $('add-note');
    n.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(function () { n.textContent = ''; }, NOTE_MS);
  }
  function error(text) { $('add-error').textContent = text; }

  /* ---- Adding ---- */
  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (UI.isBusy()) return;
    error('');
    var nameInput = $('add-name'), sizeInput = $('add-size');
    var raw = sizeInput.value.trim();
    // Only plain digits count: this rejects "1e2", "1.5", "-3" and "0x10" before the engine sees them.
    var size = /^\d{1,9}$/.test(raw) ? Number(raw) : NaN;
    var r = engine.addProcess(nameInput.value, size);
    if (!r.ok) {
      error(r.message);
      (r.code === 'invalid-name' || r.code === 'name-too-long' ? nameInput : sizeInput).focus();
      return;
    }
    nameInput.value = ''; sizeInput.value = '';
    nameInput.focus();
    UI.render();
    note(r.processId + ' added. It is waiting in secondary storage.');
  });
  // Typing again clears the old error.
  ['add-name', 'add-size'].forEach(function (id) { $(id).addEventListener('input', function () { error(''); }); });

  /* ---- The list of custom programs ---- */
  function drawList() {
    var s = engine.getState(), max = engine.limits.maxCustom;
    var all = s.ram.map(function (p) { p.where = 'RAM'; return p; })
      .concat(s.storage.map(function (p) { p.where = 'Secondary storage'; return p; }))
      .filter(function (p) { return p.custom; })
      .sort(function (a, b) { return Number(a.id.slice(1)) - Number(b.id.slice(1)); });
    var total = all.reduce(function (n, p) { return n + p.size; }, 0);

    $('custom-count').textContent = all.length + ' of ' + max;
    $('custom-stats').textContent = all.length ? 'Together they need ' + total + ' MB.' : 'None yet. Add one above.';
    var full = all.length >= max;
    $('add-btn').disabled = full || UI.isBusy();
    if (full) { $('add-btn').setAttribute('title', 'Remove a custom program to add another.'); } else { $('add-btn').removeAttribute('title'); }

    var list = $('custom-list');
    list.textContent = '';
    all.forEach(function (p) {
      var li = el('li', 'custom-item');
      var sw = el('i', 'swatch'); sw.style.background = UI.colorOf(p.id); li.appendChild(sw);
      var txt = el('span', 'custom-text');
      txt.appendChild(el('b', '', p.id + ' ' + p.name));
      txt.appendChild(document.createTextNode(', ' + p.size + ' MB, in ' + p.where));
      li.appendChild(txt);
      var sel = el('button', 'btn btn-small', 'Select');
      sel.type = 'button'; sel.setAttribute('data-select', p.id);
      sel.setAttribute('aria-label', 'Select ' + p.id + ' ' + p.name);
      var rem = el('button', 'btn btn-small', 'Remove');
      rem.type = 'button'; rem.setAttribute('data-remove', p.id);
      rem.setAttribute('aria-label', 'Remove ' + p.id + ' ' + p.name);
      rem.disabled = UI.isBusy(); sel.disabled = UI.isBusy();
      li.appendChild(sel); li.appendChild(rem);
      list.appendChild(li);
    });
  }
  UI.subscribe(function () { if (UI.mode === 'exp') drawList(); });

  $('custom-list').addEventListener('click', function (e) {
    var s = e.target.closest('[data-select]'), r = e.target.closest('[data-remove]');
    if (s) {
      var id = s.getAttribute('data-select');
      if (UI.selectedId() !== id) UI.select(id);       // "Select" never toggles the choice off
      return;
    }
    if (r && !UI.isBusy()) {
      var p = engine.getProcess(r.getAttribute('data-remove'));
      if (!p) return;
      pendingRemove = p.id;
      $('remove-text').textContent = p.id + ' ' + p.name + ' (' + p.size + ' MB) will be removed from the simulation. The ID ' + p.id + ' will not be used again.';
      var d = $('remove-dialog');
      if (typeof d.showModal === 'function') { d.showModal(); }
      else if (window.confirm('Remove ' + p.id + ' ' + p.name + '?')) { doRemove(); }
    }
  });

  function doRemove() {
    if (!pendingRemove) return;
    var r = engine.removeProcess(pendingRemove);
    pendingRemove = null;
    UI.render();
    if (r.ok) note(r.processId + ' removed.');
  }
  $('remove-cancel').addEventListener('click', function () { pendingRemove = null; $('remove-dialog').close(); });
  $('remove-confirm').addEventListener('click', function () { $('remove-dialog').close(); doRemove(); });
})();
