// Packs the whole game into one file, ../play-marble-run.html, that is easy to download and share.
// The game itself never needs this. After changing the game, run: node marble-run/make-one-file.js
'use strict';
const fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function pack() {
  return read('index.html')
    .replace('<!DOCTYPE html>', () => '<!DOCTYPE html>\n<!-- Made from the marble-run folder by make-one-file.js. Change the files there, not this one. -->')
    .replace(/<link rel="stylesheet" href="([^"]+)">/g, (all, f) => '<style>\n' + read(f) + '</style>')
    .replace(/<script src="([^"]+)"><\/script>/g, (all, f) => '<script>\n' + read(f) + '</script>');
}
module.exports = pack;
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, '..', 'play-marble-run.html'), pack());
  console.log('Made play-marble-run.html');
}
