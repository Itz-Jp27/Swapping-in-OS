/* keys.js: all keyboard shortcuts, in ONE listener.
   Experiment Mode:  O = Swap Out, I = Swap In (for the selected process)
   Guided Demo:      Left = previous, Right = next, Space = pause or play
   Any mode:         Escape leaves Exhibition mode
   A key is ignored when: a modifier key is held, the visitor is typing in a field, a dialog is open,
   a block is moving, or the simulator is not what the visitor is looking at. */
(function () {
  'use strict';

  function isTyping(t) {
    if (!t || !t.tagName) return false;
    var n = t.tagName;
    return n === 'INPUT' || n === 'TEXTAREA' || n === 'SELECT' || !!t.isContentEditable;
  }
  // Space and Enter already "press" these, so Space must not also pause the demo.
  function isPressable(t) {
    return !!(t && t.closest && t.closest('button, a[href], summary, [role="button"], [role="link"]'));
  }

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.isComposing) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;                   // leave browser shortcuts alone
    if (document.querySelector('dialog[open]')) return;                // Escape and Tab belong to the dialog
    var key = e.key, D = window.SwapDisplay, UI = window.SwapUI;

    if (key === 'Escape') {
      if (D && D.isExhibition()) { e.preventDefault(); D.setExhibition(false); }
      return;
    }
    if (e.repeat || isTyping(e.target)) return;
    if (!UI || !UI.isActive() || UI.isBusy()) return;

    if (UI.mode === 'guided' && window.SwapGuided) {
      if (key === 'ArrowRight') { e.preventDefault(); window.SwapGuided.next(); }
      else if (key === 'ArrowLeft') { e.preventDefault(); window.SwapGuided.prev(); }
      else if ((key === ' ' || key === 'Spacebar') && !isPressable(e.target)) { e.preventDefault(); window.SwapGuided.toggle(); }
    } else if (UI.mode === 'exp') {
      var k = key.length === 1 ? key.toLowerCase() : '';
      if (k !== 'o' && k !== 'i') return;
      var action = k === 'o' ? 'swapOut' : 'swapIn';
      var button = document.getElementById(k === 'o' ? 'btn-out' : 'btn-in');
      e.preventDefault();
      if (button.disabled) {
        UI.hint(UI.selectedId()
          ? (k === 'o' ? 'That process is already in secondary storage. Press I to swap it in.' : 'That process is already in RAM. Press O to swap it out.')
          : 'Select a process first, then press ' + k.toUpperCase() + '.');
        return;
      }
      UI.operate(action);
    }
  });
})();
