/* modes.js: the mode chooser, and switching between Guided Demo and Experiment Yourself.
   Guided Demo always starts fresh (it builds a new engine). Experiment keeps its engine. */
(function () {
  'use strict';
  var Modes = { current: 'none' };
  function $(id) { return document.getElementById(id); }

  function show(mode) {
    var chooser = mode === 'none';
    $('mode-select').hidden = !chooser;
    $('sim-app').hidden = chooser;
    $('guided-panel').hidden = mode !== 'guided';
    $('experiment-panel').hidden = mode !== 'exp';
    $('shortcuts-guided').hidden = mode !== 'guided';
    $('shortcuts-exp').hidden = mode !== 'exp';
    $('mode-label').textContent = mode === 'guided' ? 'Guided Demo' : mode === 'exp' ? 'Experiment Yourself' : '';
  }

  function leaveCurrent() {
    if (Modes.current === 'guided') { Guided.leave(); }
    if (Modes.current === 'exp') { Experiment.leave(); }
  }

  Modes.start = function (mode) {
    if (mode === Modes.current) return;
    leaveCurrent();
    Modes.current = mode;
    show(mode);
    if (mode === 'guided') { Guided.enter(); } else { Experiment.enter(); }
    var label = document.querySelector('.mode-bar p');
    label.setAttribute('tabindex', '-1');
    label.focus({ preventScroll: true });
    var app = $('sim-app');
    if (typeof app.scrollIntoView === 'function') { app.scrollIntoView({ behavior: Board.reducedMotion() ? 'auto' : 'smooth', block: 'start' }); }
  };

  Modes.chooser = function () {
    leaveCurrent();
    Modes.current = 'none';
    show('none');
    $('mode-heading').focus({ preventScroll: true });
  };

  document.addEventListener('DOMContentLoaded', function () {
    $('choose-guided').addEventListener('click', function () { Modes.start('guided'); });
    $('choose-exp').addEventListener('click', function () { Modes.start('exp'); });
    $('change-mode').addEventListener('click', Modes.chooser);
    $('g-try-exp').addEventListener('click', function () { Modes.start('exp'); });
    show('none');
  });
  window.Modes = Modes;
})();
