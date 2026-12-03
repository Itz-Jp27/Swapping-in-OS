/* site.js: page-wide features: theme, scroll progress, menu, search, exhibition mode, loader, printing.
   Wrapped in a function so its variables do not leak into other scripts. */
(function () {
  'use strict';

  var root = document.documentElement;
  function $(id) { return document.getElementById(id); }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---- Theme toggle ---- */
  var toggle = $('theme-toggle');
  function currentTheme() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function updateToggle() {   // the button names the theme you would switch TO
    var dark = currentTheme() === 'dark';
    toggle.textContent = dark ? 'Light theme' : 'Dark theme';
    toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
  }
  toggle.addEventListener('click', function () {
    var next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    updateToggle();
  });
  updateToggle();

  /* ---- Scroll progress bar ---- */
  var bar = document.querySelector('#scroll-progress span'), waiting = false;
  function updateProgress() {
    var scrollable = root.scrollHeight - window.innerHeight;
    var ratio = scrollable > 0 ? window.scrollY / scrollable : 0;
    bar.style.transform = 'scaleX(' + Math.min(Math.max(ratio, 0), 1) + ')';
    waiting = false;
  }
  window.addEventListener('scroll', function () {
    if (!waiting) { waiting = true; requestAnimationFrame(updateProgress); }
  }, { passive: true });
  window.addEventListener('resize', updateProgress);
  updateProgress();

  /* ---- Highlight the menu link of the section being read ---- */
  var links = document.querySelectorAll('.main-nav a'), sections = [];
  links.forEach(function (a) { var s = document.querySelector(a.getAttribute('href')); if (s) sections.push(s); });
  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) {
          if (a.getAttribute('href') === '#' + entry.target.id) { a.setAttribute('aria-current', 'true'); }
          else { a.removeAttribute('aria-current'); }
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    sections.forEach(function (s) { observer.observe(s); });
  }

  /* ---- Mobile menu ---- */
  var header = $('site-header'), menuBtn = $('menu-btn');
  function setMenu(open) {
    header.classList.toggle('nav-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  menuBtn.addEventListener('click', function () { setMenu(!header.classList.contains('nav-open')); });
  links.forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  window.addEventListener('resize', function () { if (window.innerWidth > 960) { setMenu(false); } });

  /* ---- Search ----
     Every searchable block in the HTML has a data-search title. The search looks through their text. */
  var input = $('site-search'), resultsEl = $('search-results'), entries = [];
  Array.prototype.forEach.call(document.querySelectorAll('[data-search]'), function (node) {
    var sec = node.closest('section');
    entries.push({
      node: node, title: node.getAttribute('data-search'), section: sec ? sec.getAttribute('data-label') : '',
      text: (node.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase()
    });
  });

  function closeResults() { resultsEl.hidden = true; resultsEl.textContent = ''; root.classList.remove('search-open'); }

  function go(entry) {
    closeResults();
    setMenu(false);
    var n = entry.node;
    if (n.tagName === 'DETAILS') { n.open = true; }
    if (typeof n.scrollIntoView === 'function') { n.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' }); }
    n.classList.add('search-hit');
    setTimeout(function () { n.classList.remove('search-hit'); }, 2500);
    var target = n.tagName === 'DETAILS' ? n.querySelector('summary') : n;
    if (target) { if (!target.hasAttribute('tabindex') && target.tagName !== 'SUMMARY') { target.setAttribute('tabindex', '-1'); } target.focus({ preventScroll: true }); }
  }

  function runSearch() {
    var words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    resultsEl.textContent = '';
    if (!words.length) { closeResults(); return; }
    var hits = entries.filter(function (en) { return words.every(function (w) { return (en.title.toLowerCase() + ' ' + en.text).indexOf(w) !== -1; }); });
    hits.sort(function (a, b) {   // title matches first
      var ta = words.every(function (w) { return a.title.toLowerCase().indexOf(w) !== -1; }) ? 0 : 1;
      var tb = words.every(function (w) { return b.title.toLowerCase().indexOf(w) !== -1; }) ? 0 : 1;
      return ta - tb;
    });
    resultsEl.hidden = false;
    root.classList.add('search-open');
    if (!hits.length) { var none = document.createElement('li'); none.className = 'search-empty'; none.textContent = 'No results. Try a different word.'; resultsEl.appendChild(none); return; }
    hits.slice(0, 6).forEach(function (en) {
      var li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.textContent = en.title;
      s.className = 'sr-section'; s.textContent = en.section;
      b.appendChild(s);
      b.addEventListener('click', function () { go(en); });
      li.appendChild(b); resultsEl.appendChild(li);
    });
  }
  input.addEventListener('input', runSearch);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeResults(); }
    else if (e.key === 'ArrowDown') { var f = resultsEl.querySelector('button'); if (f) { e.preventDefault(); f.focus(); } }
    else if (e.key === 'Enter') { var first = resultsEl.querySelector('button'); if (first) { e.preventDefault(); first.click(); } }
  });
  resultsEl.addEventListener('keydown', function (e) {
    var btns = Array.prototype.slice.call(resultsEl.querySelectorAll('button')), i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' && i < btns.length - 1) { e.preventDefault(); btns[i + 1].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i > 0) { btns[i - 1].focus(); } else { input.focus(); } }
    else if (e.key === 'Escape') { closeResults(); input.focus(); }
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.search')) { closeResults(); } });

  /* ---- Exhibition mode (full screen with a graceful fallback) ---- */
  var exhibitBtn = $('exhibit-btn'), exitBtn = $('exhibit-exit');
  function setExhibition(on) {
    root.classList.toggle('exhibition', on);
    exhibitBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    exitBtn.hidden = !on;
    if (on) { window.scrollTo(0, 0); setMenu(false); }
  }
  exhibitBtn.addEventListener('click', function () {
    if (root.classList.contains('exhibition')) { exitExhibition(); return; }
    setExhibition(true);
    if (typeof root.requestFullscreen === 'function') {
      var p = root.requestFullscreen();
      if (p && typeof p.catch === 'function') { p.catch(function () { window.Toast.show('Full screen was blocked by the browser, so the large layout is shown instead.'); }); }
    } else {
      window.Toast.show('Full screen is not available in this browser, so the large layout is shown instead.');
    }
  });
  function exitExhibition() {
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') { document.exitFullscreen(); }
    setExhibition(false);
  }
  exitBtn.addEventListener('click', exitExhibition);
  document.addEventListener('fullscreenchange', function () {      // the visitor left full screen with Esc
    if (!document.fullscreenElement && root.classList.contains('exhibition')) { setExhibition(false); }
  });
  document.addEventListener('keydown', function (e) {              // Esc also leaves the large layout when full screen is unavailable
    if (e.key === 'Escape' && root.classList.contains('exhibition') && !document.fullscreenElement && !document.querySelector('dialog[open]')) { setExhibition(false); }
  });

  /* ---- Printing: open every FAQ answer, then put them back ---- */
  var openedForPrint = [];
  window.addEventListener('beforeprint', function () {
    openedForPrint = [];
    Array.prototype.forEach.call(document.querySelectorAll('details'), function (d) { if (!d.open) { d.open = true; openedForPrint.push(d); } });
  });
  window.addEventListener('afterprint', function () { openedForPrint.forEach(function (d) { d.open = false; }); openedForPrint = []; });

  /* ---- Loading screen: shown only while the page loads, and never longer than needed ---- */
  var loader = $('loader'), shownAt = Date.now();
  function hideLoader() {
    if (!loader) return;
    if (reduced()) { loader.remove(); return; }
    loader.classList.add('done');
    setTimeout(function () { loader.remove(); }, 400);
  }
  function whenLoaded() { setTimeout(hideLoader, Math.max(0, 500 - (Date.now() - shownAt))); }
  if (document.readyState === 'complete') { whenLoaded(); } else { window.addEventListener('load', whenLoaded); }
})();
