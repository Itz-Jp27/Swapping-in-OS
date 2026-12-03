/* site.js: page-wide features (theme, scroll progress, active menu link).
   Wrapped in a function so its variables do not leak into other scripts. */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ---- Theme toggle ---- */
  var toggles = document.querySelectorAll('.js-theme');   // one in the header, one in the Exhibition bar

  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  // The button names the theme you would switch TO.
  function updateToggle() {
    var dark = currentTheme() === 'dark';
    Array.prototype.forEach.call(toggles, function (toggle) {
      toggle.textContent = dark ? 'Light theme' : 'Dark theme';
      toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
  }

  Array.prototype.forEach.call(toggles, function (toggle) {
    toggle.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {} // storage can be blocked
      updateToggle();
    });
  });
  updateToggle();

  /* ---- Scroll progress bar ---- */
  var bar = document.querySelector('#scroll-progress span');
  var waiting = false;

  function updateProgress() {
    var scrollable = root.scrollHeight - window.innerHeight;
    var ratio = scrollable > 0 ? window.scrollY / scrollable : 0;
    bar.style.transform = 'scaleX(' + Math.min(Math.max(ratio, 0), 1) + ')';
    waiting = false;
  }

  window.addEventListener('scroll', function () {
    if (!waiting) {              // at most one update per screen refresh
      waiting = true;
      requestAnimationFrame(updateProgress);
    }
  }, { passive: true });
  window.addEventListener('resize', updateProgress);
  updateProgress();

  /* ---- Highlight the menu link of the section being read ---- */
  var links = document.querySelectorAll('.main-nav a');
  var sections = [];
  links.forEach(function (a) {
    var s = document.querySelector(a.getAttribute('href'));
    if (s) sections.push(s);
  });

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) {
          if (a.getAttribute('href') === '#' + entry.target.id) {
            a.setAttribute('aria-current', 'true');
          } else {
            a.removeAttribute('aria-current');
          }
        });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    sections.forEach(function (s) { observer.observe(s); });
  }
})();
