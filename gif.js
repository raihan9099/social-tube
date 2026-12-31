/*
 * gif.js  -  GIF library for the AudioTube messenger
 * Put this file in the project root (next to server.js).
 * Serves your own stickers from the ./gifs folder, including ALL sub-folders.
 *
 *   gifs/lol.webp                  -> pack "My GIFs"
 *   gifs/Funny/wow.gif             -> pack "Funny"
 *   gifs/Funny/Cats/jump.gif       -> pack "Funny / Cats"
 *   gifs/Funny/Cats/Baby/aww.png   -> pack "Funny / Cats / Baby"
 *
 * Make sure server.js serves the folder:
 *   app.use('/gifs', express.static(path.join(__dirname, 'gifs')));
 */
const fs = require('fs');
const path = require('path');

// ---- 2) your own links (optional) ----
// Example: { name: 'party', url: 'https://example.com/party.gif', pack: 'Links', tags: ['party'] }
const EXTRA = [];

// ---- 1) your files in ./gifs ----
const DIR = path.join(__dirname, 'gifs');
const FILE_RE = /\.(gif|webp|png|apng)$/i;
const pretty = (f) => f.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
const enc = (parts) => parts.map(encodeURIComponent).join('/');

function scanLocal() {
  const out = [];

  // folders = path of the current folder inside ./gifs, e.g. ['Funny', 'Cats']
  const walk = (folders) => {
    let entries;
    try {
      entries = fs.readdirSync(path.join(DIR, ...folders), { withFileTypes: true });
    } catch (e) {
      return; // missing or unreadable folder: skip it, keep the others
    }
    entries = entries
      .filter((e) => !e.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name));

    // files of this folder first
    entries.filter((e) => e.isFile() && FILE_RE.test(e.name)).forEach((e) => {
      out.push({
        name: pretty(e.name),
        url: '/gifs/' + enc([...folders, e.name]),
        pack: folders.length ? folders.join(' / ') : 'My GIFs',
        tags: [...folders], // folder names work as search tags
      });
    });

    // then go inside every sub-folder
    entries.filter((e) => e.isDirectory()).forEach((d) => walk([...folders, d.name]));
  };

  walk([]);
  return out;
}

module.exports = function () {
  const list = scanLocal();
  EXTRA.forEach((g) => list.push(Object.assign({ pack: 'My GIFs', tags: [] }, g)));
  return list;
};