/* display.js: two display settings that work together.
   Presentation mode: larger text for the most important things (CSS does the sizing).
   Exhibition mode: only the simulator, full screen. It uses the browser's full screen when that exists
   and falls back to a plain CSS version when it does not (for example iPhone Safari). */
(function () {
  'use strict';

  var root = document.documentElement;
  var presButtons = document.querySelectorAll('.js-presentation');
  var exhToggle = document.getElementById('exhibition-toggle');
  var exhExit = document.getElementById('exhibition-exit');

  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsRequest() {
    var fn = root.requestFullscreen || root.webkitRequestFullscreen;
    if (!fn) return;
    try { var p = fn.call(root); if (p && p.catch) p.catch(function () {}); } catch (e) {}   // refused? the CSS version still works
  }
  function fsExit() {
    var fn = document.exitFullscreen || document.webkitExitFullscreen;
    if (!fn || !fsElement()) return;
    try { var p = fn.call(document); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }

  function isPresentation() { return root.hasAttribute('data-presentation'); }
  function isExhibition() { return root.hasAttribute('data-exhibition'); }

  function setPresentation(on) {
    if (on) root.setAttribute('data-presentation', ''); else root.removeAttribute('data-presentation');
    Array.prototype.forEach.call(presButtons, function (b) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    if (window.SwapUI) window.SwapUI.render();
  }

  function setExhibition(on) {
    if (on === isExhibition()) return;
    if (on) {
      root.setAttribute('data-exhibition', '');
      exhToggle.setAttribute('aria-pressed', 'true');
      fsRequest();
      var sim = document.getElementById('simulation');
      if (sim && sim.scrollIntoView) sim.scrollIntoView();
      exhExit.focus();                                  // the header is hidden, so give focus to the exit button
    } else {
      root.removeAttribute('data-exhibition');
      exhToggle.setAttribute('aria-pressed', 'false');
      fsExit();
      exhToggle.focus();
    }
  }

  Array.prototype.forEach.call(presButtons, function (b) {
    b.addEventListener('click', function () { setPresentation(!isPresentation()); });
  });
  exhToggle.addEventListener('click', function () { setExhibition(!isExhibition()); });
  exhExit.addEventListener('click', function () { setExhibition(false); });

  // The visitor left full screen with the browser's own Esc: leave Exhibition mode too.
  function onFsChange() { if (!fsElement() && isExhibition()) setExhibition(false); }
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  window.SwapDisplay = {
    isPresentation: isPresentation, isExhibition: isExhibition,
    setPresentation: setPresentation, setExhibition: setExhibition
  };
})();
