/* Shared by the browser-simulation tests. Loads index.html in jsdom (a simulated browser). */
var path = require('path');
var JSDOM = require('jsdom').JSDOM;

exports.load = function (opts) {
  opts = opts || {};
  return JSDOM.fromFile(path.join(__dirname, '..', 'index.html'), { runScripts: 'dangerously', resources: 'usable' })
    .then(function (dom) {
      return new Promise(function (res) {
        var w = dom.window;
        function ready() {
          Array.prototype.forEach.call(w.document.querySelectorAll('dialog'), function (d) {   // jsdom has no showModal
            d.showModal = function () { this.setAttribute('open', ''); };
            d.close = function () { this.removeAttribute('open'); };
          });
          var anims = [];
          if (opts.animate) {
            w.Element.prototype.animate = function (kf, o) { var a = { target: this, kf: kf, opt: o, onfinish: null }; anims.push(a); return a; };
            w.Element.prototype.getBoundingClientRect = function () {   // fake layout: stacked blocks, storage to the right
              if (this.classList.contains('block')) {
                var i = Array.prototype.indexOf.call(this.parentNode.children, this);
                return { left: this.parentNode.id === 'ram-column' ? 0 : 500, top: i * 100, width: 300, height: 50 };
              }
              return { left: 0, top: 0, width: 1000, height: 500 };
            };
          }
          w.matchMedia = function () { return { matches: !!opts.reduced }; };
          w.Guided.config = { startMs: opts.startMs || 5, readMs: opts.readMs || 5 };
          if (opts.mode) { w.document.getElementById(opts.mode === 'guided' ? 'choose-guided' : 'choose-exp').click(); }
          res({ w: w, anims: anims });
        }
        if (w.document.readyState === 'complete') { ready(); } else { w.addEventListener('load', ready); }
      });
    });
};
exports.wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
exports.$ = function (w, id) { return w.document.getElementById(id); };
exports.text = function (w, id) { return w.document.getElementById(id).textContent; };
exports.click = function (w, sel) { w.document.querySelector(sel).click(); };
exports.pick = function (w, id) { w.document.querySelector('.block-btn[data-id="' + id + '"]').click(); };
exports.ids = function (w, col) { return Array.prototype.map.call(w.document.querySelectorAll('#' + col + ' .block-btn'), function (b) { return b.getAttribute('data-id'); }).join(','); };
exports.key = function (w, key, init, target) {
  var e = new w.KeyboardEvent('keydown', Object.assign({ key: key, bubbles: true, cancelable: true }, init || {}));
  (target || w.document.body).dispatchEvent(e);
  return e;
};
exports.finishMoves = function (anims) { anims.forEach(function (a) { if (a.onfinish && a.opt.duration === 700) { var f = a.onfinish; a.onfinish = null; f(); } }); };

// Runs async tests one after another, each with a fresh page.
exports.run = function (title, tests) {
  var passed = 0;
  (function next(i) {
    if (i === tests.length) { console.log('\n' + passed + ' ' + title + ' passed.'); return; }
    var t = tests[i];
    exports.load(t.opts).then(function (x) {
      var errors = [];
      x.w.addEventListener('error', function (e) { errors.push(e.message); });
      return Promise.resolve(t.fn(x.w, x.anims)).then(function () {
        if (errors.length) { throw new Error('page script errors: ' + errors.join('; ')); }
        console.log('PASS  ' + t.name); passed++; x.w.close(); next(i + 1);
      });
    }).catch(function (e) { console.error('FAIL  ' + t.name + '\n' + e.stack); process.exit(1); });
  })(0);
};
