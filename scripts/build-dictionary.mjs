#!/usr/bin/env node
/*
 * Génère packs/_dictionary.yaml (mode Apprendre) à partir de :
 *  - fr   : Lexique 3.83 (New, Pallier et al., www.lexique.org), CC BY-SA 4.0
 *           + scripts/dictionary/fr-base.txt (mots du prototype, toujours inclus) ;
 *  - en   : FrequencyWords 2018 (H. Dave, OpenSubtitles), CC BY-SA 4.0,
 *           filtré par dwyl/english-words (Unlicense) pour écarter noms propres et fragments ;
 *  - tech : scripts/dictionary/tech.txt (liste maintenue à la main).
 * scripts/dictionary/blocklist.txt retire interjections, fragments et grossièretés.
 *
 * Usage : npm run dictionary [-- --fr 4000 --en 2000]
 * Les sources sont téléchargées une fois dans .cache/dictionary/.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringify } from 'yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(ROOT, '.cache', 'dictionary');
const LISTS = path.join(ROOT, 'scripts', 'dictionary');
const OUT = path.join(ROOT, 'packs', '_dictionary.yaml');

const SOURCES = {
  lexique: 'https://www.lexique.org/databases/Lexique383/Lexique383.tsv',
  en: 'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt',
  englishWords: 'https://raw.githubusercontent.com/dwyl/english-words/master/words.txt',
};

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const FR_COUNT = arg('fr', 4000);
const EN_COUNT = arg('en', 2000);

/** Lettres que le mode Apprendre sait débloquer (voir ACCENTS dans src/engine/learn.ts). */
const FR_WORD = /^[a-zéèàçùüöäß]{2,12}$/;
const EN_WORD = /^[a-z]{2,12}$/;

async function source(name) {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, name + path.extname(new URL(SOURCES[name]).pathname));
  if (!fs.existsSync(file)) {
    process.stdout.write(`Téléchargement de ${SOURCES[name]}… `);
    const res = await fetch(SOURCES[name]);
    if (!res.ok) throw new Error(`${SOURCES[name]} : HTTP ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    console.log('ok');
  }
  return fs.readFileSync(file, 'utf8');
}

const words = (file) =>
  fs
    .readFileSync(path.join(LISTS, file), 'utf8')
    .split('\n')
    .filter((l) => !l.startsWith('#'))
    .flatMap((l) => l.split(/\s+/))
    .filter(Boolean);

const blocked = new Set(words('blocklist.txt'));

/** Français : fréquence moyenne livres + films, tous homographes confondus. */
function french(tsv) {
  const [header, ...rows] = tsv.split('\n');
  const col = Object.fromEntries(header.split('\t').map((h, i) => [h, i]));
  const freq = new Map();
  for (const r of rows) {
    const c = r.split('\t');
    const w = c[col.ortho];
    if (!w || !FR_WORD.test(w) || blocked.has(w) || c[col.cgram] === 'ONO') continue;
    const f = (Number(c[col.freqfilms2]) + Number(c[col.freqlivres])) / 2;
    freq.set(w, (freq.get(w) ?? 0) + f);
  }
  const ranked = [...freq].sort((a, b) => b[1] - a[1]).map(([w]) => w);
  const base = words('fr-base.txt');
  const out = new Set(ranked.slice(0, FR_COUNT));
  for (const w of base) out.add(w);
  return [...out];
}

/** Anglais courant : rang de fréquence des sous-titres, mots du lexique en minuscules seulement. */
function english(freqText, lexicon, exclude) {
  const lower = new Set(lexicon.split('\n').map((l) => l.trim()).filter((w) => EN_WORD.test(w)));
  const out = [];
  for (const line of freqText.split('\n')) {
    const w = line.split(' ')[0];
    if (!EN_WORD.test(w) || !lower.has(w) || blocked.has(w) || exclude.has(w)) continue;
    out.push(w);
    if (out.length >= EN_COUNT) break;
  }
  return out;
}

const tech = [...new Set(words('tech.txt'))].filter((w) => !blocked.has(w));
const bad = tech.filter((w) => !/^\p{Ll}+$/u.test(w));
if (bad.length) throw new Error('tech.txt : mots invalides : ' + bad.join(', '));

const fr = french(await source('lexique'));
const en = english(await source('en'), await source('englishWords'), new Set(tech));

const header = `# Dictionnaire du mode Apprendre. FICHIER GÉNÉRÉ : ne pas modifier à la main.
# Régénérer avec : npm run dictionary   (listes éditables dans scripts/dictionary/)
#
# Un mot est proposé dès que toutes ses lettres sont débloquées (minuscules uniquement,
# les capitales sont ajoutées au tirage ; mots accentués seulement avec l'option accents).
#
# Sources et licences :
#  - fr : Lexique 3.83, B. New, C. Pallier et al., www.lexique.org (CC BY-SA 4.0),
#         ${FR_COUNT} mots les plus fréquents (livres + films) + mots du prototype ;
#  - en : FrequencyWords 2018, H. Dave, d'après OpenSubtitles (CC BY-SA 4.0),
#         ${EN_COUNT} mots les plus fréquents, filtrés par dwyl/english-words (Unlicense) ;
#  - tech : liste TypeOps (scripts/dictionary/tech.txt).
# Ce fichier, dérivé de sources CC BY-SA 4.0, est distribué sous la même licence.
`;
fs.writeFileSync(OUT, header + stringify({ fr, en, tech }, { lineWidth: 0 }));
console.log(`packs/_dictionary.yaml : fr ${fr.length}, en ${en.length}, tech ${tech.length}`);
