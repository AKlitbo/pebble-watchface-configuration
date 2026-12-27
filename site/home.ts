/**
 * The settings site's home page, which links each face's settings page in the site and lists the faces
 * still to come.
 *
 * Each live face's folder holds a site.json beside its page, naming the face, its version, and its
 * watches, and the face's README banner. A face with no site.json in its folder gets a Settings Soon card,
 * with the banner build.ts copied into images/ when it could find one. A banner that is not there leaves
 * its card without a picture, and the hero goes without the editor picture the same way.
 */
import fs from 'node:fs';
import path from 'node:path';
import { FACES } from './faces.ts';
import type { Face } from './faces.ts';

/** The file each face's site build writes beside its page for the home page. */
export const SITE_FILE = 'site.json';

/** The face's README banner, which its site build copies beside its page. */
export const BANNER_FILE = 'banner.png';

/** Where the banners of the faces still to come sit in the site. */
export const SOON_IMAGES = 'images';

/**
 * The hero's picture of Gridlock's settings page, cropped to the hero's 9 by 4 box from a 1280 by 800
 * shot of the editor. It sits at the same path under site/ in the repo, and build.ts copies it in.
 * It is a picture of the editor, so it gets retaken when the editor's look changes.
 */
export const HERO_PICTURE = SOON_IMAGES + '/hero-editor.png';

/** What the home page shows for one face, as its site.json holds it. */
export interface SiteFace {
  /** The face's name as a wearer knows it, such as Gridlock. */
  name: string;
  /** The release the page was built from. */
  version: string;
  /** Each watch the face runs on, such as emery and gabbro. */
  platforms: string[];
}

/** One live face on the home page: its folder beside the page, what its site.json says, and whether its banner is there. */
export interface SiteEntry extends SiteFace {
  folder: string;
  banner: boolean;
}

/** A face still to come, and whether its banner was copied into the site. */
export interface SoonEntry {
  face: Face;
  banner: boolean;
}

/** The watch each platform is, as its Edit button names it. */
const MODELS: Record<string, string> = { emery: 'Pebble Time 2', gabbro: 'Pebble Round 2' };

/** The face list's entry for a folder, for its store link. */
function listed(folder: string): Face | undefined {
  return FACES.find((face) => face.folder === folder);
}

/**
 * Where a face still to come keeps its banner in the site.
 *
 * @param folder The face's folder.
 * @return The banner's path, relative to the site's root.
 */
export function soonBanner(folder: string): string {
  return SOON_IMAGES + '/' + folder + '.png';
}

/** Makes text safe to put in the page. */
function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A face's address in the site, relative to the home page, on one watch. The page with no watch named opens on emery. */
function faceHref(folder: string, platform?: string): string {
  return encodeURIComponent(folder) + '/' + (platform ? '?platform=' + encodeURIComponent(platform) : '');
}

/** The card's bar, with the face's name, the version a live face's editor is built from, and its status chip. */
function cardBar(name: string, live: boolean, version?: string): string {
  const shown = version ? `<span class="version">${escape(version)}</span>` : '';

  // the face is already on the store, so the chip names the settings as what is still to come
  return `<div class="card-bar${live ? '' : ' is-soon'}"><h3>${escape(name.toUpperCase())}</h3><span class="hatch"></span>${shown}<span class="chip">${live ? 'LIVE' : 'SETTINGS SOON'}</span></div>`;
}

/** The card's picture, or nothing when the banner is not there. A lazy one loads only as the page scrolls near it. */
function cardPicture(src: string | null, name: string, lazy: boolean): string {
  return src ? `<img class="card-pic" src="${escape(src)}" alt="${escape(name)} banner" width="720" height="320"${lazy ? ' loading="lazy"' : ''} decoding="async">` : '';
}

/** The link to a face's store page, worded the same on every card. */
function storeLink(store: string): string {
  return `<p class="card-meta"><a href="${escape(store)}" target="_blank" rel="noopener noreferrer">Get It on the Pebble Store</a></p>`;
}

/**
 * A face with a settings page on the site, with an Edit button naming each watch it runs on. The face's page
 * reads no watch named as emery, so only emery's button leaves it out, and a round only face still names gabbro.
 */
function liveCard(face: SiteEntry, lazy: boolean): string {
  const links = face.platforms.map((platform) => `<a class="btn btn-primary" href="${faceHref(face.folder, platform === 'emery' ? undefined : platform)}">Edit for ${escape(MODELS[platform] ?? platform)}</a>`);
  const store = listed(face.folder)?.store;

  return [
    '<article class="card">',
    cardBar(face.name, true, face.version),
    cardPicture(face.banner ? faceHref(face.folder) + BANNER_FILE : null, face.name, lazy),
    '<div class="card-body">',
    store ? storeLink(store) : '',
    `<div class="actions">${links.join('')}</div>`,
    '</div>',
    '</article>',
  ].join('\n');
}

/** A face still to come, with its store link and a word on when its settings arrive where a live card has its Edit buttons. */
function soonCard({ face, banner }: SoonEntry, lazy: boolean): string {
  return [
    '<article class="card">',
    cardBar(face.name, false),
    cardPicture(banner ? soonBanner(encodeURIComponent(face.folder)) : null, face.name, lazy),
    '<div class="card-body">',
    storeLink(face.store),
    '<p class="soon-note">Its settings move here in a later update.</p>',
    '</div>',
    '</article>',
  ].join('\n');
}

/** The page's own look, the dark ground and orange header bar of the settings app, in system fonts so nothing loads from elsewhere. */
const STYLE = `
:root { color-scheme: dark; }
body { margin: 0; background: #0c0e11; color: #f4f6f9; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
  background-size: 22px 22px; }
p { text-wrap: pretty; }
a { color: #ffb98f; } a:hover { color: #ffd2b5; }
a:focus-visible { outline: 2px solid #f4f6f9; outline-offset: 2px; }
.mono { font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; }
.page { max-width: 1120px; margin: 0 auto; padding: 24px 24px 64px; display: flex; flex-direction: column; gap: 40px; }
.hatch { flex: 1; align-self: stretch; background: repeating-linear-gradient(135deg, #ff6a1f 0 3px, #0c0e11 3px 6px); }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 18px; font-weight: 600; font-size: 15px; text-decoration: none; box-sizing: border-box; }
.btn-primary { background: #ff6a1f; color: #140903; } .btn-primary:hover { background: #ff8442; color: #140903; }
.actions { display: flex; flex-wrap: wrap; gap: 10px; }
.topbar { display: flex; flex-wrap: wrap; background: #ff6a1f; }
.brand { display: flex; align-items: center; min-height: 44px; padding: 0 16px; font-size: 19px; color: #140903; letter-spacing: 1px; }
.topnav { display: flex; background: #15181d; }
.topnav a { display: flex; align-items: center; min-height: 44px; padding: 0 16px; color: #f4f6f9; text-decoration: none; font-weight: 600; font-size: 14px; }
.topnav a:hover { background: #262b34; }
.main { display: flex; flex-direction: column; gap: 40px; }
.hero { display: flex; flex-wrap: wrap; gap: 40px; align-items: center; }
.hero-text { flex: 1 1 440px; min-width: 0; display: flex; flex-direction: column; gap: 20px; }
.kicker { margin: 0; font-size: 15px; color: #ffb98f; letter-spacing: 2px; }
h1 { margin: 0; font-size: clamp(34px, 7vw, 48px); line-height: 1.05; font-weight: 700; letter-spacing: -0.5px; }
.lead { margin: 0; font-size: clamp(16px, 2.4vw, 18px); line-height: 1.55; color: #c9cfd9; max-width: 34em; }
.hero-pic { flex: 1 1 480px; min-width: 0; border: 1px solid #343a45; background: #15181d; }
.hero-bar { display: flex; height: 28px; background: #ff6a1f; }
.hero-bar span:first-child { padding: 0 10px; font-size: 14px; line-height: 28px; color: #140903; }
.hero-pic img, .card-pic { display: block; width: 100%; height: auto; aspect-ratio: 9 / 4; object-fit: cover; }
h2 { margin: 0; font-size: 28px; font-weight: 700; }
.section { display: flex; flex-direction: column; gap: 16px; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); gap: 20px; }
.card { display: flex; flex-direction: column; background: #15181d; border: 1px solid #343a45; }
.card-bar { display: flex; align-items: center; height: 36px; background: #ff6a1f; }
.card-bar h3 { margin: 0; padding: 0 12px; font: 400 18px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; color: #140903; letter-spacing: 1px; white-space: nowrap; }
.card-bar .version { margin-left: 10px; font-size: 14px; color: #140903; font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; }
.card-bar .chip { margin: 0 10px; padding: 3px 8px; font-weight: 600; font-size: 12px; letter-spacing: .5px; background: #0c0e11; color: #8fe0a6; }
.card-bar.is-soon { background: #262b34; } .card-bar.is-soon h3 { color: #f4f6f9; } .card-bar.is-soon .hatch { opacity: .25; } .card-bar.is-soon .chip { color: #ffb98f; }
.card-body { display: flex; flex-direction: column; gap: 12px; padding: 16px; min-width: 0; }
.card-meta { margin: 0; font-size: 14px; color: #b4bbc7; }
.card-meta a, .foot-links a { display: inline-flex; align-items: center; min-height: 44px; }
.soon-note { margin: 0; display: flex; align-items: center; min-height: 44px; color: #b4bbc7; font-size: 14px; }
.steps { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 20px; }
.step { background: #15181d; border: 1px solid #343a45; padding: 20px; display: flex; flex-direction: column; gap: 8px; }
.step-number { font-size: 28px; line-height: 1; color: #ff6a1f; }
.step h3 { margin: 0; font-size: 18px; }
.step p { margin: 0; color: #c9cfd9; line-height: 1.5; font-size: 15px; }
.privacy { margin: 0; font-size: 14px; color: #b4bbc7; }
.foot { display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; align-items: center; border-top: 1px solid #343a45; padding-top: 20px; font-size: 14px; color: #b4bbc7; }
.foot-links { display: flex; gap: 20px; flex-wrap: wrap; }
@media (max-width: 600px) {
  .page, .main { gap: 32px; } .page { padding: 16px 16px 48px; }
  .topbar .hatch { display: none; }
  .topnav { flex: 1 0 100%; } .topnav a { flex: 1; justify-content: center; padding: 0 8px; }
  .hero-pic { display: none; }
  .actions { display: grid; } .actions .btn { padding: 0 10px; }
  .card-bar h3 { padding: 0 10px; font-size: 14px; letter-spacing: 0; overflow: hidden; text-overflow: ellipsis; }
  .card-bar .hatch { min-width: 0; } .card-bar .chip { margin: 0 8px; padding: 3px 6px; white-space: nowrap; }
  .step { flex-direction: row; align-items: flex-start; gap: 14px; }
}
`;

/** The steps from building here to the watch, as the editor works. */
const STEPS = [
  { title: 'Build Here', text: 'Arrange panels, pick themes and colours, and set up all five layouts with a mouse and a big screen.' },
  { title: 'Export a Backup', text: 'The Backup card at the foot of the Settings page copies everything as one piece of text.' },
  { title: 'Import on Your Phone', text: "Open the face's settings in the Pebble app, go to Backup, and paste it into Import Settings. You pick what it replaces, and the watch updates as it saves." },
];

/**
 * The home page for the given faces. Every link to a face's page is relative, so the page works wherever the
 * site is served from, under a repo's Pages path or a local folder alike.
 *
 * @param faces The faces with a settings page here, in the order to show them.
 * @param soon The faces still to come, each with whether its banner was copied.
 * @param heroPicture Whether the editor picture was copied into the site for the hero.
 * @return The page's HTML.
 */
export function homeHtml(faces: SiteEntry[], soon: SoonEntry[] = [], heroPicture = false): string {
  const hero = heroPicture
    ? `<div class="hero-pic"><div class="hero-bar"><span class="mono">GRIDLOCK SETTINGS</span><span class="hatch"></span></div><img src="${HERO_PICTURE}" alt="Gridlock's settings page in a browser, with the watch's panel grid on the left and the Add Panels picker on the right" width="1116" height="496" decoding="async"></div>`
    : '';
  // the first card is in the first screen at every width, so its banner loads straight away
  // the rest wait until the page scrolls near them
  const cards = [...faces.map((face, index) => liveCard(face, index > 0)), ...soon.map((entry, index) => soonCard(entry, faces.length + index > 0))];

  return [
    '<!DOCTYPE html>',
    '<html lang="en-CA">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>Pebble Watchfaces Settings</title>',
    '<meta name="description" content="Set up a Pebble watchface in your browser, then take it to your watch with a backup.">',
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    '<div class="page">',
    '<header class="topbar">',
    '<div class="brand mono">PEBBLE WATCHFACES</div>',
    '<div class="hatch"></div>',
    '<nav class="topnav" aria-label="Site"><a href="#faces">Faces</a><a href="#how">How It Works</a><a href="https://github.com/AKlitbo/pebble-watchface-configuration" target="_blank" rel="noopener noreferrer">GitHub</a></nav>',
    '</header>',
    '<main class="main">',
    '<section class="hero">',
    '<div class="hero-text">',
    '<p class="kicker mono">SETTINGS ON A BIG SCREEN</p>',
    '<h1>Set up your watchface in the browser.</h1>',
    '<p class="lead">The same settings page the Pebble app opens, with room to work. Build your layouts and colours here, then take them to your watch with a backup.</p>',
    '</div>',
    hero,
    '</section>',
    '<section id="faces" class="section">',
    '<h2>Faces</h2>',
    '<div class="cards">',
    ...cards,
    '</div>',
    '</section>',
    '<section id="how" class="section">',
    '<h2>How It Works</h2>',
    '<ol class="steps">',
    ...STEPS.map((step, index) => `<li class="step"><span class="step-number mono" aria-hidden="true">${index + 1}</span><div><h3>${escape(step.title)}</h3><p>${escape(step.text)}</p></div></li>`),
    '</ol>',
    '<p class="privacy">Your settings stay in this browser and nothing is uploaded. A place search sends what you type to Open-Meteo, as the phone does, and a pasted store link is looked up on the Pebble app store.</p>',
    '</section>',
    '</main>',
    '<footer class="foot mono">',
    `<span>Built from each face's latest release</span>`,
    '<span class="foot-links"><a href="https://aklitbo.github.io/pebble-app-framework/" target="_blank" rel="noopener noreferrer">Framework Docs</a><a href="https://github.com/AKlitbo/pebble-watchfaces/issues" target="_blank" rel="noopener noreferrer">Report a Problem</a></span>',
    '</footer>',
    '</div>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** A face's site.json, or null when the folder has none or it does not read as one. */
function readFace(dir: string): SiteFace | null {
  try {
    const face = JSON.parse(fs.readFileSync(path.join(dir, SITE_FILE), 'utf8'));
    const fine = typeof face.name === 'string' && typeof face.version === 'string' && Array.isArray(face.platforms) && face.platforms.every((platform: unknown) => typeof platform === 'string');

    return fine ? face : null;
  } catch {
    return null;
  }
}

/**
 * Writes index.html into the site, with a card for every face in the face list. A face whose folder holds
 * a site.json is live, and the rest are still to come.
 *
 * @param out The site folder.
 * @return The faces listed as live.
 */
export function writeHome(out: string): SiteEntry[] {
  const live: SiteEntry[] = [];
  const soon: SoonEntry[] = [];

  for (const face of FACES) {
    const site = readFace(path.join(out, face.folder));

    if (site) {
      live.push({ folder: face.folder, name: site.name, version: site.version, platforms: site.platforms, banner: fs.existsSync(path.join(out, face.folder, BANNER_FILE)) });
    } else {
      soon.push({ face, banner: fs.existsSync(path.join(out, soonBanner(face.folder))) });
    }
  }

  fs.writeFileSync(path.join(out, 'index.html'), homeHtml(live, soon, fs.existsSync(path.join(out, HERO_PICTURE))));

  return live;
}
