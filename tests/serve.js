/* Tiny static server used by the browser tests (and handy for running the site locally).
   Run:  node tests/serve.js [port]   then open http://localhost:8080 */
var http = require('http'), fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..');
var TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
function start(port, prefix) {
  prefix = prefix || '';       // e.g. '/my-repo' to imitate a GitHub Pages project site
  return new Promise(function (resolve) {
    var server = http.createServer(function (req, res) {
      var url = decodeURIComponent(req.url.split('?')[0]);
      if (prefix) { if (url.indexOf(prefix + '/') !== 0 && url !== prefix) return notFound(res); url = url.slice(prefix.length) || '/'; }
      if (url.slice(-1) === '/') url += 'index.html';
      var file = path.join(ROOT, url);
      if (file.indexOf(ROOT) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return notFound(res);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    function notFound(res) {     // like GitHub Pages: answer a missing address with 404.html
      var f = path.join(ROOT, '404.html');
      res.writeHead(404, { 'Content-Type': 'text/html' }); fs.createReadStream(f).pipe(res);
    }
    server.listen(port, function () { resolve(server); });
  });
}
module.exports = { start: start };
if (require.main === module) { start(Number(process.argv[2]) || 8080).then(function (s) { console.log('Serving on http://localhost:' + s.address().port); }); }
