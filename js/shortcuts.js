/* shortcuts.js: keyboard shortcuts. One listener for the whole page.
   Every shortcut also has an on-screen button, so the keyboard is never the only way. */
(function () {
  'use strict';

  function isTyping(t) {
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }
  function isInteractive(t) {   // Space must keep its normal job on buttons, links and summaries
    return !!t && !!t.closest && !!t.closest('button, a, summary, [role="button"]');
  }

  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented || e.repeat) return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;           // leave browser shortcuts alone
    if (isTyping(e.target)) return;                                          // typing in a field
    if (document.querySelector('dialog[open]')) return;                      // a modal is open
    if (document.documentElement.classList.contains('search-open')) return;  // search results are showing
    var key = e.key;

    if (window.Modes.current === 'exp') {
      if (Board.busy) return;                                                // a move is in progress
      if (key >= '1' && key <= '6') { Experiment.pressNumber(parseInt(key, 10)); }
      else if (key === 'o' || key === 'O') { Experiment.swapOut(); }
      else if (key === 'i' || key === 'I') { Experiment.swapIn(); }
    } else if (window.Modes.current === 'guided') {
      if (key === 'ArrowLeft') { Guided.prev(); }
      else if (key === 'ArrowRight') { Guided.next(); }
      else if ((key === ' ' || key === 'Spacebar') && !isInteractive(e.target)) {
        e.preventDefault();                                                  // stop the page from scrolling
        Guided.toggle();
      }
    }
  });

  // After a mouse click, let go of the button so Space does not press it a second time.
  document.addEventListener('click', function (e) {
    if (e.detail > 0 && e.target.closest) {
      var b = e.target.closest('.btn, .block-btn');
      if (b && typeof b.blur === 'function' && !b.closest('dialog')) { b.blur(); }
    }
  });
})();
