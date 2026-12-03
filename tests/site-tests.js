/* Run with:  node tests/site-tests.js   (needs: npm install jsdom)  Step 9 and the extras: structure, content, search, menu, exhibition mode, loader, printing. */
var assert = require('assert'), fs = require('fs'), path = require('path');
var H = require('./helpers.js'), T = H.text, click = H.click, $ = H.$;
var root = path.join(__dirname, '..');
function read(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }
var tests = [];
function test(name, opts, fn) { tests.push({ name: name, opts: opts || {}, fn: fn }); }
function typeSearch(w, q) { var s = $(w, 'site-search'); s.value = q; s.dispatchEvent(new w.Event('input', { bubbles: true })); }

/* ---------- static checks on the files ---------- */
test('sections are in the requested order and navigation matches', {}, function (w) {
  var ids = Array.prototype.map.call(w.document.querySelectorAll('main > section'), function (s) { return s.id; });
  assert.deepStrictEqual(ids, ['concept', 'simulation', 'about', 'faq']);
  var links = Array.prototype.map.call(w.document.querySelectorAll('.main-nav a'), function (a) { return a.getAttribute('href'); });
  assert.deepStrictEqual(links, ['#concept', '#simulation', '#about', '#faq']);
  var skip = w.document.querySelector('#concept .skip-sim');
  assert.ok(skip && skip.getAttribute('href') === '#simulation' && /Skip to the simulator/.test(skip.textContent));
  assert.ok(w.document.querySelector('.skip-link').getAttribute('href') === '#main');
});

test('every id is unique, every in-page link and local file reference exists', {}, function () {
  ['index.html', '404.html'].forEach(function (f) {
    var html = read(f), seen = {};
    (html.match(/\sid="([^"]+)"/g) || []).forEach(function (m) { var id = m.slice(5, -1); assert.ok(!seen[id], f + ' duplicate id ' + id); seen[id] = 1; });
    (html.match(/(?:href|src)="([^"]+)"/g) || []).forEach(function (m) {
      var u = m.replace(/^(href|src)="/, '').slice(0, -1);
      if (u[0] === '#') { assert.ok(seen[u.slice(1)] || u === '#top', f + ' broken anchor ' + u); }
      else if (!/^(https?:|\/)/.test(u)) { assert.ok(fs.existsSync(path.join(root, u)), f + ' missing file ' + u); }
    });
  });
});

test('no external resources, no em dashes, no emoji, no "Made with AI" tag', {}, function () {
  var files = ['index.html', '404.html', 'favicon.svg'].concat(fs.readdirSync(path.join(root, 'css')).map(function (f) { return 'css/' + f; }),
    fs.readdirSync(path.join(root, 'js')).map(function (f) { return 'js/' + f; }));
  files.forEach(function (f) {
    var s = read(f);
    assert.ok(s.indexOf('\u2014') === -1, f + ' contains an em dash');
    assert.ok(!/\p{Extended_Pictographic}/u.test(s), f + ' contains an emoji');
    assert.ok(!/made with ai/i.test(s), f + ' mentions Made with AI');
    if (f !== 'favicon.svg') { assert.ok(!/(?:src|href)="https?:|url\(\s*['"]?https?:|@import/.test(s), f + ' loads an external resource'); }
  });
  assert.ok(!/purple|violet|rounded-full|border-radius:\s*(999|9999)/i.test(read('css/simulator.css') + read('css/content.css') + read('css/layout.css')));
});

test('404 page is self-contained and links home', {}, function () {
  var s = read('404.html');
  assert.ok(/Error 404/.test(s) && /could not be found/.test(s) && /id="home"/.test(s));
  assert.ok(!/href="css\/|src="js\//.test(s), 'must not rely on relative files');
  assert.ok(/github\\?\.io/.test(s));
});

test('print stylesheet is attached for print and hides interactive parts', {}, function (w) {
  var link = w.document.querySelector('link[href="css/print.css"]');
  assert.ok(link && link.getAttribute('media') === 'print');
  var css = read('css/print.css');
  ['.site-header', '#simulation .panel', 'break-inside: avoid', '#fff'].forEach(function (x) { assert.ok(css.indexOf(x) !== -1, x); });
});

/* ---------- content ---------- */
test('Concept section teaches whole-process swapping, not paging, with diagram and analogy', {}, function (w) {
  var c = T(w, 'concept');
  ['What is swapping?', 'Why is swapping needed?', 'Swap Out', 'Swap In', 'not paging', 'secondary storage', 'RAM has a limited capacity',
    'real-world analogy', 'Where the analogy stops'].forEach(function (x) { assert.ok(c.indexOf(x) !== -1, x); });
  var svg = w.document.querySelector('#concept svg.concept-svg');
  assert.strictEqual(svg.getAttribute('role'), 'img');
  assert.ok(svg.querySelector('title') && svg.querySelector('desc'));
  assert.ok(/Swap Out/.test(svg.textContent) && /Swap In/.test(svg.textContent) && /P5 Video Editor/.test(svg.textContent));
  assert.ok(!/page frame|frame number/i.test(svg.textContent));
});

test('Simulation intro explains both modes and the teaching model', {}, function (w) {
  var s = T(w, 'simulation');
  assert.ok(/Guided Demo/.test(s) && /Experiment Yourself/.test(s) && /simplified teaching model/.test(s) && /contiguous free memory/.test(s));
  assert.strictEqual($(w, 'mode-select').hidden, false);
  assert.strictEqual($(w, 'sim-app').hidden, true);
  assert.ok(/For beginners/.test(T(w, 'mode-select')) && /add your own programs/.test(T(w, 'mode-select')));
});

test('About has only facts we were given, and no invented team or school details', {}, function (w) {
  var a = T(w, 'about');
  ['Swapping Simulation', 'Operating Systems', 'HTML, CSS and JavaScript', 'Learning objectives'].forEach(function (x) { assert.ok(a.indexOf(x) !== -1, x); });
  assert.ok(!/team|college|university|institute|student/i.test(a));
});

test('FAQ has the seven questions as expandable items', {}, function (w) {
  var qs = Array.prototype.map.call(w.document.querySelectorAll('#faq details summary'), function (s) { return s.textContent; });
  assert.deepStrictEqual(qs, ['What is swapping?', 'What is the difference between Swap In and Swap Out?',
    "Why can't a process enter RAM when there is insufficient memory?", 'Does swapping move the entire process or individual pages?',
    'Is secondary storage the same as RAM?', 'What happens when RAM becomes full?', 'Does this simulator represent every detail of a real operating system?']);
  var d = w.document.querySelector('#faq details');
  assert.strictEqual(d.open, false);
});

/* ---------- behaviour ---------- */
test('search finds FAQ and concept content, opens the answer and highlights it', {}, function (w) {
  typeSearch(w, 'paging');
  var btns = w.document.querySelectorAll('#search-results button');
  assert.ok(btns.length >= 2);
  var titles = Array.prototype.map.call(btns, function (b) { return b.firstChild.textContent; });
  assert.ok(titles.indexOf('Does swapping move the entire process or individual pages?') !== -1);
  assert.ok(Array.prototype.some.call(btns, function (b) { return /FAQ/.test(b.textContent); }));
  Array.prototype.filter.call(btns, function (b) { return /individual pages/.test(b.textContent); })[0].click();
  var d = w.document.querySelectorAll('#faq details')[3];
  assert.strictEqual(d.open, true);
  assert.ok(d.classList.contains('search-hit'));
  assert.strictEqual($(w, 'search-results').hidden, true);
  assert.ok(!w.document.documentElement.classList.contains('search-open'));
});

test('search: Enter opens the first result, no-match message, Escape closes', {}, function (w) {
  typeSearch(w, 'insufficient');
  var s = $(w, 'site-search');
  s.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  assert.strictEqual(w.document.querySelectorAll('#faq details')[2].open, true);
  typeSearch(w, 'zzzzqq');
  assert.ok(/No results/.test(T(w, 'search-results')));
  s.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.strictEqual($(w, 'search-results').hidden, true);
  typeSearch(w, 'guided demo');
  assert.ok(/Simulation/.test(T(w, 'search-results')));
  typeSearch(w, '');
  assert.strictEqual($(w, 'search-results').hidden, true);
});

test('mobile menu opens, closes on a link, and reports its state', {}, function (w) {
  var hdr = $(w, 'site-header'), btn = $(w, 'menu-btn');
  assert.strictEqual(btn.getAttribute('aria-expanded'), 'false');
  btn.click();
  assert.ok(hdr.classList.contains('nav-open')); assert.strictEqual(btn.getAttribute('aria-expanded'), 'true');
  w.document.querySelector('.main-nav a[href="#faq"]').click();
  assert.ok(!hdr.classList.contains('nav-open')); assert.strictEqual(btn.getAttribute('aria-expanded'), 'false');
});

test('theme toggle switches and labels itself', {}, function (w) {
  var b = $(w, 'theme-toggle'), r = w.document.documentElement;
  assert.strictEqual(r.getAttribute('data-theme'), 'light'); assert.strictEqual(b.textContent, 'Dark theme');
  b.click(); assert.strictEqual(r.getAttribute('data-theme'), 'dark'); assert.strictEqual(b.textContent, 'Light theme');
  b.click(); assert.strictEqual(r.getAttribute('data-theme'), 'light');
});

test('exhibition mode without the Fullscreen API falls back to the large layout, and Esc leaves it', {}, function (w) {
  var r = w.document.documentElement;
  click(w, '#exhibit-btn');
  assert.ok(r.classList.contains('exhibition'));
  assert.strictEqual($(w, 'exhibit-exit').hidden, false);
  assert.ok(/Full screen is not available/.test(T(w, 'toast')));
  assert.strictEqual($(w, 'exhibit-btn').getAttribute('aria-pressed'), 'true');
  H.key(w, 'Escape');
  assert.ok(!r.classList.contains('exhibition'));
  assert.strictEqual($(w, 'exhibit-exit').hidden, true);
  click(w, '#exhibit-btn'); click(w, '#exhibit-exit');                       // the Exit button works too
  assert.ok(!r.classList.contains('exhibition'));
});

test('exhibition mode with Fullscreen API: enters, and leaving full screen leaves the mode', {}, function (w) {
  var r = w.document.documentElement, asked = 0;
  r.requestFullscreen = function () { asked++; Object.defineProperty(w.document, 'fullscreenElement', { value: r, configurable: true }); return Promise.resolve(); };
  w.document.exitFullscreen = function () { Object.defineProperty(w.document, 'fullscreenElement', { value: null, configurable: true }); return Promise.resolve(); };
  click(w, '#exhibit-btn');
  assert.strictEqual(asked, 1); assert.ok(r.classList.contains('exhibition'));
  Object.defineProperty(w.document, 'fullscreenElement', { value: null, configurable: true });   // visitor pressed Esc in full screen
  w.document.dispatchEvent(new w.Event('fullscreenchange'));
  assert.ok(!r.classList.contains('exhibition'));
});

test('exhibition mode when the browser refuses full screen shows a notice but never traps', {}, function (w) {
  var r = w.document.documentElement;
  r.requestFullscreen = function () { return Promise.reject(new Error('denied')); };
  click(w, '#exhibit-btn');
  return H.wait(20).then(function () {
    assert.ok(/blocked by the browser/.test(T(w, 'toast')));
    assert.ok(r.classList.contains('exhibition') && $(w, 'exhibit-exit').hidden === false);
    click(w, '#exhibit-exit'); assert.ok(!r.classList.contains('exhibition'));
  });
});

test('exhibition mode keeps the simulator working', { mode: 'exp' }, function (w) {
  click(w, '#exhibit-btn');
  H.pick(w, 'P6'); click(w, '#btn-in');
  assert.strictEqual(T(w, 'stat-used'), '480 MB');
  var css = read('css/content.css');
  assert.ok(/html\.exhibition \.sim \{ --scale: 1\.05px; \}/.test(css) && /html\.exhibition \{ font-size: 125%; \}/.test(css));
});

test('printing opens every FAQ answer and restores them afterwards', {}, function (w) {
  var all = function () { return Array.prototype.map.call(w.document.querySelectorAll('#faq details'), function (d) { return d.open; }); };
  var shortcuts = w.document.querySelector('.shortcuts');
  w.document.querySelector('#faq details').open = true;
  w.dispatchEvent(new w.Event('beforeprint'));
  assert.ok(all().every(Boolean) && shortcuts.open);
  w.dispatchEvent(new w.Event('afterprint'));
  var after = all();
  assert.strictEqual(after[0], true);                       // the one the visitor opened stays open
  assert.ok(after.slice(1).every(function (o) { return !o; }));
  assert.strictEqual(shortcuts.open, false);
});

test('loading screen disappears once the page is ready', {}, function (w) {
  assert.ok($(w, 'loader'));
  return H.wait(1200).then(function () { assert.strictEqual($(w, 'loader'), null); });
});

test('loading screen is skipped quickly with reduced motion', { reduced: true }, function (w) {
  return H.wait(800).then(function () { assert.strictEqual($(w, 'loader'), null); });
});

H.run('site tests', tests);
