// node make-bundle.js <version>  -> bundle.json (кладётся в корень GitHub Pages)
const fs = require('fs');
const v = parseInt(process.argv[2], 10); if (!v) { console.error('usage: node make-bundle.js <version number>'); process.exit(1); }
const files = {}; for (const f of ['app.css', 'parser.js', 'seed.js', 'app.js']) files[f] = fs.readFileSync('www/' + f, 'utf8');
fs.writeFileSync('bundle.json', JSON.stringify({ v, files }));
console.log('bundle.json v' + v);
