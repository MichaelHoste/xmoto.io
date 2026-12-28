// Writes the indexes of the levels of data/Levels:
//  - data/Levels/levels.json: the id of each level (<level id="...">) => its
//    file. The game uses it to open the level of an official replay (.rpl).
//  - data/Levels/levels_list.json: [number, name] of each level (file
//    l<number>.lvl), by number: the list of levels of index.html (filter by
//    name), with the world records of records/records.json. [number, name, 1]:
//    marked as crappy on xmoto.org.
//  - data/Levels/packs.json: { name, standard, ordered, levels: [number, ...] }
//    of each level pack of X-Moto (LevelsManager::makePacks). "Scripted levels"
//    and "Physics levels" come from the files (Level::isScripted, isPhysics), the
//    standard packs from xmoto.org (the files don't have them all). ordered: the
//    levels are in the order of the pack (else by number).
//
// The list of the levels of xmoto.org (packs, crappy levels): from X-Moto's cache
// by default, or from --list=<file or url>.
//
//   node test/replays/build_levels_index.js
//   node test/replays/build_levels_index.js --list=https://xmoto.org/levels.xml
const fs   = require('fs');
const os   = require('os');
const path = require('path');

const list_option = process.argv.find((arg) => arg.startsWith('--list='));
const web_list    = list_option ? list_option.slice('--list='.length) : path.join(os.homedir(), '.cache', 'xmoto', 'weblevels.xml');

const dir   = path.join(__dirname, '..', '..', 'data', 'Levels');
const index = {};
const list  = [];
const scripted = [];
const physics  = [];

// (the entities of XML in a name, ex. "Tom &amp; Jerry")
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (entities[e] ?? m));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.lvl')).sort()) {
  const bytes = fs.readFileSync(path.join(dir, file));
  let xml;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {        // UTF-16 (a few levels), little endian
    xml = bytes.toString('utf16le');
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) { // big endian
    xml = Buffer.from(bytes).swap16().toString('utf16le');
  } else {
    xml = bytes.toString('utf8');
    if (xml.includes('�')) xml = bytes.toString('latin1'); // (a few levels aren't in UTF-8)
  }

  const id = xml.match(/<level\s[^>]*id="([^"]*)"/);
  if (id && !index[id[1]]) index[id[1]] = file;

  const number = file.match(/^l(\d+)\.lvl$/);
  if (!number) continue;
  const name = xml.match(/<info\b[^>]*>[\s\S]*?<name>([\s\S]*?)<\/name>/);
  list.push([Number(number[1]), name ? decode(name[1]).replace(/\s+/g, ' ').trim() : '']);

  const elements = xml.replace(/<!--[\s\S]*?-->/g, '');
  if (/<script[\s>\/]/.test(elements)) scripted.push(Number(number[1]));
  if (/<position\s[^>]*physics="true"/.test(elements)) physics.push(Number(number[1]));
}
list.sort((a, b) => a[0] - b[0]);

// The levels of the list of xmoto.org that are here
function web_levels(xml) {
  const numbers = new Set(list.map((l) => l[0]));
  return (xml.match(/<level\s[^>]*>/g) || []).map((tag) => {
    const attr = (name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1] || '';
    return { number: Number((attr('url').match(/\/l(\d+)\.lvl$/) || [])[1]), pack: decode(attr('packname')),
             position: /^\d+$/.test(attr('packnum')) ? Number(attr('packnum')) : null, crappy: attr('crappy') === 'true' };
  }).filter((level) => numbers.has(level.number));
}

// The standard packs, by name like X-Moto, in the order of the pack if each level
// has its own position (packnum; X-Moto sorts them as texts: 10 before 2)
function standard_packs(web) {
  const packs = {};
  for (const level of web) if (level.pack) (packs[level.pack] ??= []).push(level);
  return Object.keys(packs).sort((a, b) => a.toUpperCase() < b.toUpperCase() ? -1 : 1)
               .map((name) => {
                 const levels  = packs[name];
                 const ordered = levels.every((l) => l.position !== null) && new Set(levels.map((l) => l.position)).size === levels.length;
                 levels.sort((a, b) => ordered ? a.position - b.position : a.number - b.number);
                 return { name, standard: true, ordered, levels: levels.map((l) => l.number) };
               });
}

async function main() {
  const xml = /^https?:/.test(web_list) ? await (await fetch(web_list)).text() : fs.readFileSync(web_list, 'utf8');
  const web = web_levels(xml);
  if (!web.length) throw new Error(`no level in ${web_list}`);
  const crappy = new Set(web.filter((l) => l.crappy).map((l) => l.number));
  for (const level of list) if (crappy.has(level[0])) level.push(1);

  const packs = [['Scripted levels', scripted], ['Physics levels', physics]].map(([name, levels]) =>
    ({ name, standard: false, ordered: false, levels: levels.sort((a, b) => a - b) })).concat(standard_packs(web));

  fs.writeFileSync(path.join(dir, 'levels.json'), JSON.stringify(index) + '\n');
  fs.writeFileSync(path.join(dir, 'levels_list.json'), '[\n' + list.map((l) => JSON.stringify(l)).join(',\n') + '\n]\n');
  fs.writeFileSync(path.join(dir, 'packs.json'), '[\n' + packs.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n');
  console.log(`${Object.keys(index).length} levels in data/Levels/levels.json, ${list.length} in data/Levels/levels_list.json (${crappy.size} crappy), ${packs.length} packs in data/Levels/packs.json`);
}

main().catch((e) => { console.error(e); process.exit(1); });
