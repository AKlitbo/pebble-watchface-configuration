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

/** The fonts the cards with a look of their own name their faces in, at the same path under site/ and in the site. */
export const FONTS = 'fonts';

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

/** The card's bar, with the face's name, then the version a live face's editor is built from or a chip on a face still to come. */
function cardBar(name: string, version?: string): string {
  // the face is already on the store, so the chip names the settings as what is still to come
  const end = version === undefined ? '<span class="chip">SETTINGS SOON</span>' : `<span class="version">${escape(version)}</span>`;

  return `<div class="card-bar${version === undefined ? ' is-soon' : ''}"><h3>${escape(name.toUpperCase())}</h3><span class="hatch"></span>${end}</div>`;
}

/** The card's classes, with the look of a face drawn in its own style. */
function cardClass(folder: string): string {
  const look = listed(folder)?.look;

  return look ? `card look-${look}` : 'card';
}

/** The card's picture, or nothing when the banner is not there. A lazy one loads only as the page scrolls near it. */
function cardPicture(src: string | null, name: string, lazy: boolean): string {
  return src ? `<img class="card-pic" src="${escape(src)}" alt="${escape(name)} banner" width="720" height="320"${lazy ? ' loading="lazy"' : ''} decoding="async">` : '';
}

/** The button to a face's store page, worded the same on every card. */
function storeLink(store: string): string {
  return `<a class="btn btn-store" href="${escape(store)}" target="_blank" rel="noopener noreferrer">Get It on the Pebble Store</a>`;
}

/** A small line drawing of a watch, round for gabbro and square for the rest. */
function watchIcon(platform: string): string {
  const body = platform === 'gabbro' ? '<circle cx="9" cy="10" r="6"/>' : '<rect x="3.5" y="4" width="11" height="12" rx="2"/>';

  return `<svg class="btn-icon" viewBox="0 0 18 20" aria-hidden="true">${body}<path d="M6 1.5h6M6 18.5h6"/></svg>`;
}

/** What an Edit button holds: the watch's drawing and its name. */
function editLabel(platform: string): string {
  return watchIcon(platform) + 'Edit for ' + escape(MODELS[platform] ?? platform);
}

/**
 * A face with a settings page on the site, with an Edit button naming each watch it runs on. The face's page
 * reads no watch named as emery, so only emery's button leaves it out, and a round only face still names gabbro.
 */
function liveCard(face: SiteEntry, lazy: boolean): string {
  const links = face.platforms.map((platform) => `<a class="btn btn-primary" href="${faceHref(face.folder, platform === 'emery' ? undefined : platform)}">${editLabel(platform)}</a>`);
  const store = listed(face.folder)?.store;

  return [
    `<article class="${cardClass(face.folder)}">`,
    cardBar(face.name, face.version),
    cardPicture(face.banner ? faceHref(face.folder) + BANNER_FILE : null, face.name, lazy),
    '<div class="card-body">',
    `<div class="actions">${links.join('')}</div>`,
    store ? storeLink(store) : '',
    '</div>',
    '</article>',
  ].join('\n');
}

/**
 * A face still to come, with its Edit buttons greyed out and its store button. There is no site.json to name
 * its watches, so they come from the face list. Each button is plain text with no link, since its page is not
 * on the site.
 */
function soonCard({ face, banner }: SoonEntry, lazy: boolean): string {
  const buttons = face.platforms.map((platform) => `<span class="btn btn-off">${editLabel(platform)}</span>`);

  return [
    `<article class="${cardClass(face.folder)}">`,
    cardBar(face.name),
    cardPicture(banner ? soonBanner(encodeURIComponent(face.folder)) : null, face.name, lazy),
    '<div class="card-body">',
    '<p class="soon-note">Edit in the Pebble app for now.</p>',
    `<div class="actions">${buttons.join('')}</div>`,
    storeLink(face.store),
    '</div>',
    '</article>',
  ].join('\n');
}

/** The page's own look, the dark ground and orange header bar of the settings app, in system fonts. The fonts of the cards with a look of their own sit in the site, so nothing loads from elsewhere. */
const STYLE = `
:root { color-scheme: dark; }
body { margin: 0; background: #0c0e11; color: #f4f6f9; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  background-image: linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px);
  background-size: 22px 22px; }
p { text-wrap: pretty; }
a { color: #ffb98f; } a:hover { color: #ffd2b5; }
a:focus-visible { outline: 2px solid #f4f6f9; outline-offset: 2px; }
.mono { font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; }
.page { max-width: 1120px; margin: 0 auto; padding: 24px 24px 64px; display: flex; flex-direction: column; gap: 32px; }
.hatch { flex: 1; align-self: stretch; background: repeating-linear-gradient(135deg, #ff6a1f 0 3px, #0c0e11 3px 6px); }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 18px; font-weight: 600; font-size: 15px; text-decoration: none; box-sizing: border-box; }
.btn-primary { background: #ff6a1f; color: #140903; } .btn-primary:hover { background: #ff8442; color: #140903; }
.btn-icon { flex: none; width: 18px; height: 20px; margin-right: 8px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.btn-store { border: 2px solid #ff6a1f; color: #ffb98f; } .btn-store:hover { background: #ff6a1f; color: #140903; }
.soon-note { margin: 0; text-align: center; font-size: 15px; color: #c3cad5; }
.btn-off { background: #262b34; color: #9aa2af; cursor: not-allowed; }
.actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 10px; } .card-body .btn { padding: 0 8px; }
.topbar { display: flex; flex-wrap: wrap; background: #ff6a1f; }
.brand { display: flex; align-items: center; min-height: 44px; padding: 0 16px; font-size: 19px; color: #140903; letter-spacing: 1px; }
.topnav { display: flex; background: #15181d; }
.topnav a { display: flex; align-items: center; min-height: 44px; padding: 0 16px; color: #f4f6f9; text-decoration: none; font-weight: 600; font-size: 14px; }
.topnav a:hover { background: #262b34; }
.main { display: flex; flex-direction: column; gap: 56px; }
.hero { display: flex; flex-wrap: wrap; gap: 32px; align-items: center; }
.hero-text { flex: 1 1 380px; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
h1 { margin: 0; font-size: clamp(34px, 4.6vw, 48px); line-height: 1.05; font-weight: 700; letter-spacing: -0.5px; }
.lead { margin: 0; font-size: clamp(16px, 2.4vw, 18px); line-height: 1.55; color: #c9cfd9; max-width: 34em; }
.hero-pic { flex: 1 1 430px; min-width: 0; border: 1px solid #343a45; background: #15181d; }
.hero-bar { display: flex; height: 28px; background: #ff6a1f; }
.hero-bar span:first-child { padding: 0 10px; font-size: 14px; line-height: 28px; color: #140903; }
.hero-pic img, .card-pic { display: block; width: 100%; height: auto; aspect-ratio: 9 / 4; object-fit: cover; }
h2 { margin: 0; font-size: 28px; font-weight: 700; }
.section { display: flex; flex-direction: column; gap: 16px; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr)); gap: 20px; }
.card { display: flex; flex-direction: column; background: #15181d; border: 1px solid #343a45; }
.card-bar { display: flex; align-items: center; height: 36px; background: #ff6a1f; }
.card-bar h3 { margin: 0; padding: 0 12px; font: 400 18px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; color: #140903; letter-spacing: 1px; white-space: nowrap; }
.card-bar .version { padding: 0 12px; font-size: 14px; color: #140903; font-family: ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; }
.card-bar .chip { margin: 0 10px; padding: 3px 8px; font-weight: 600; font-size: 12px; letter-spacing: .5px; background: #0c0e11; color: #ffb98f; }
.card-bar.is-soon { background: #262b34; } .card-bar.is-soon h3 { color: #f4f6f9; } .card-bar.is-soon .hatch { opacity: .25; }
.card-body { flex: 1; display: flex; flex-direction: column; justify-content: flex-end; gap: 10px; padding: 16px; min-width: 0; }
.foot-links a { display: inline-flex; align-items: center; min-height: 44px; }
@font-face { font-family: "Antonio"; src: url("${FONTS}/antonio/Antonio.ttf"); font-weight: 600; font-display: swap; }
@font-face { font-family: "Patrick Hand"; src: url("${FONTS}/patrick-hand/PatrickHand-Regular.ttf"); font-display: swap; }
@font-face { font-family: "Teko"; src: url("${FONTS}/teko/Teko-SemiBold.ttf"); font-weight: 600; font-display: swap; }
/* a strip of film with holes down both sides, and the name in the face's red hour pointer beside a scale of minutes */
.look-reel { padding: 0 22px; border-color: #2a2730; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Crect x='6' y='5' width='10' height='12' rx='2' fill='%23d9d4c7'/%3E%3C/svg%3E") left top / 22px 22px repeat-y, url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Crect x='6' y='5' width='10' height='12' rx='2' fill='%23d9d4c7'/%3E%3C/svg%3E") right top / 22px 22px repeat-y, #0a0a0d; }
.look-reel .card-bar, .look-reel .card-bar.is-soon { gap: 10px; background: none; }
.look-reel .card-bar h3, .look-reel .card-bar.is-soon h3 { padding: 3px 22px 0 10px; font: 600 25px/25px "Teko", "Arial Narrow", sans-serif; letter-spacing: .5px; background: #ff4b55; color: #0a0a0d; clip-path: polygon(0 0, calc(100% - 13px) 0, 100% 50%, calc(100% - 13px) 100%, 0 100%); }
.look-reel .card-bar .hatch, .look-reel .card-bar.is-soon .hatch { opacity: 1; background: repeating-linear-gradient(90deg, #ffc447 0 2px, transparent 2px 50px) left bottom / 100% 16px no-repeat, repeating-linear-gradient(90deg, #6d6878 0 2px, transparent 2px 10px) left bottom / 100% 9px no-repeat; }
.look-reel .card-bar .version, .look-reel .card-bar .chip { margin: 0; padding: 3px 0 0; font: 600 21px/1 "Teko", "Arial Narrow", sans-serif; background: none; color: #ffc447; }
.look-reel .card-body { padding: 16px 0; }
.look-reel .btn-store { border-color: #ffc447; color: #ffc447; } .look-reel .btn-store:hover { background: #ffc447; color: #0a0a0d; }
.look-reel .btn-primary { background: #ff4b55; color: #0a0a0d; } .look-reel .btn-primary:hover { background: #ff7078; }
/* the LCARS banner's left rail is 109 of its 720 px wide, so the body carries it on at the same share and turns it along the foot */
.look-lcars { --rail: 15.14%; background: none; border: 0; }
.look-lcars .card-bar, .look-lcars .card-bar.is-soon { gap: 6px; height: 30px; margin-bottom: 6px; background: none; }
.look-lcars .card-bar::before { content: ""; width: 24px; align-self: stretch; background: #ff8800; border-radius: 15px 0 0 15px; }
.look-lcars .card-bar h3, .look-lcars .card-bar.is-soon h3 { padding: 0 4px; font: 600 25px/28px "Antonio", "Arial Narrow", sans-serif; letter-spacing: .5px; color: #ff8800; }
.look-lcars .card-bar .hatch, .look-lcars .card-bar.is-soon .hatch { opacity: 1; background: linear-gradient(90deg, #cc4444 0 58%, #000 58% calc(58% + 6px), #8899ff calc(58% + 6px)); }
.look-lcars .card-bar .chip, .look-lcars .card-bar.is-soon .chip, .look-lcars .card-bar .version { margin: 0; padding: 0 16px 0 12px; font: 600 15px/30px "Antonio", "Arial Narrow", sans-serif; letter-spacing: .5px; background: #cc99ff; color: #000; border-radius: 0 15px 15px 0; }
/* the banner has a black corner outside its curve, 104 px on the 720 by 320 picture, so the picture is clipped to the curve */
.look-lcars .card-pic { border-radius: 14.45% 0 0 0 / 32.5% 0 0 0; }
.look-lcars .card-body { position: relative; isolation: isolate; padding: 16px 16px 30px calc(var(--rail) + 20px); }
.look-lcars .card-body::before { content: ""; position: absolute; inset: 0; z-index: -2; border-radius: 0 0 0 56px; background: linear-gradient(90deg, #cc4444 0 52%, #000 52% calc(52% + 6px), #cc99ff calc(52% + 6px) 86%, #000 86% calc(86% + 6px), #ff9966 calc(86% + 6px)); }
.look-lcars .card-body::after { content: ""; position: absolute; inset: 0 0 14px var(--rail); z-index: -1; border-radius: 0 0 0 28px; background: #000; }
.look-lcars .btn { border-radius: 22px; }
.look-lcars .btn-store { background: #cc99ff; color: #000; border: 0; } .look-lcars .btn-store:hover { background: #e0c2ff; color: #000; }
.look-lcars .btn-off { background: #33333d; color: #a9a9b8; }
.look-lcars .btn-primary { background: #ff8800; color: #000; } .look-lcars .btn-primary:hover { background: #ffb340; }
/* the paper matches the top of the Sketchbook banner and the foot matches its sky, so the picture sits on the same sheet */
.look-sketchbook { overflow: hidden; background: #faf6ea; border: 2px solid #2b2a28; border-radius: 255px 14px 225px 14px / 14px 225px 14px 255px; }
.look-sketchbook .card-bar, .look-sketchbook .card-bar.is-soon { height: 40px; padding: 0 6px; background: none; }
.look-sketchbook .card-bar h3, .look-sketchbook .card-bar.is-soon h3 { font: 400 25px/1 "Patrick Hand", "Segoe Print", cursive; letter-spacing: .5px; color: #2b2a28; }
.look-sketchbook .card-bar .hatch, .look-sketchbook .card-bar.is-soon .hatch { opacity: 1; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='10'%3E%3Cpath d='M0 5C8 1 14 1 22 5S38 9 46 5 58 2 64 5' fill='none' stroke='%232b2a28' stroke-width='1.6'/%3E%3C/svg%3E") left center repeat-x; }
.look-sketchbook .card-bar .chip, .look-sketchbook .card-bar.is-soon .chip, .look-sketchbook .card-bar .version { margin: 0 10px; padding: 1px 10px; font: 400 16px/1.4 "Patrick Hand", "Segoe Print", cursive; background: #ffd75e; color: #2b2a28; border: 1.5px solid #2b2a28; border-radius: 40px 8px 36px 8px / 8px 36px 8px 40px; }
.look-sketchbook .card-body { background: linear-gradient(#dde8ef, #c6d9e5); }
.look-sketchbook .soon-note { font: 400 18px/1.4 "Patrick Hand", "Segoe Print", cursive; color: #2b2a28; }
.look-sketchbook .btn { font: 400 18px/1.4 "Patrick Hand", "Segoe Print", cursive; border: 2px solid #2b2a28; border-radius: 120px 10px 110px 10px / 10px 110px 10px 120px; }
.look-sketchbook .btn-store { background: #faf6ea; color: #2b2a28; } .look-sketchbook .btn-store:hover { background: #fff; color: #2b2a28; }
.look-sketchbook .btn-off { background: #ccd5da; color: #596066; border-color: #8d979d; }
.look-sketchbook a:focus-visible { outline-color: #2b2a28; }
.look-sketchbook .btn-primary { background: #ffd75e; color: #2b2a28; } .look-sketchbook .btn-primary:hover { background: #ffe38c; color: #2b2a28; }
/* a window on a 95 desktop, with the banner's grey taskbar carried on down the body */
.look-desktop { --raised: inset 1px 1px #fff, inset -1px -1px #000, inset -2px -2px #555; padding: 4px; background: #aaa; border: 0; box-shadow: var(--raised); }
.look-desktop .card-bar, .look-desktop .card-bar.is-soon { height: 32px; background: #0000aa; }
.look-desktop .card-bar h3, .look-desktop .card-bar.is-soon h3 { padding: 0 8px; font-weight: 700; color: #fff; }
.look-desktop .card-bar .hatch, .look-desktop .card-bar.is-soon .hatch { background: none; }
.look-desktop .card-bar .chip, .look-desktop .card-bar.is-soon .chip, .look-desktop .card-bar .version { margin: 0 4px; padding: 3px 8px; font: 600 12px/18px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace; background: #aaa; color: #000; box-shadow: var(--raised); }
.look-desktop .soon-note { color: #000; }
.look-desktop .btn { background: #aaa; color: #000; border: 0; box-shadow: var(--raised); } .look-desktop a.btn:hover { background: #c4c4c4; color: #000; }
.look-desktop .btn-off { color: #333; box-shadow: inset 0 0 0 1px #555; }
.look-desktop .btn-primary { background: #0000aa; color: #fff; } .look-desktop a.btn-primary:hover { background: #0055ff; color: #fff; }
.look-desktop a:focus-visible { outline-color: #000; outline-offset: -6px; } .look-desktop a.btn-primary:focus-visible { outline-color: #fff; }
.steps { margin: 0; padding: 0; list-style: none; border-bottom: 1px solid #343a45; }
.step { display: grid; grid-template-columns: 32px 220px minmax(0, 1fr); align-items: baseline; padding: 16px 0; border-top: 1px solid #343a45; }
.step-number { font-size: 18px; color: #ff6a1f; }
.step h3 { margin: 0; font-size: 17px; }
.step p { margin: 0; color: #c9cfd9; max-width: 42em; }
.privacy { margin: 0; font-size: 15px; color: #b4bbc7; max-width: 50em; }
.foot { display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; align-items: center; border-top: 1px solid #343a45; padding-top: 20px; font-size: 14px; color: #b4bbc7; }
.foot-links { display: flex; gap: 20px; flex-wrap: wrap; }
/* the LCARS card is the first too narrow for two buttons side by side, so every card stacks them at its width */
@media (max-width: 1140px) { .actions { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 600px) {
  .page { gap: 24px; padding: 16px 16px 48px; } .main { gap: 40px; }
  .topbar .hatch { display: none; }
  .topnav { flex: 1 0 100%; } .topnav a { flex: 1 1 auto; justify-content: center; padding: 0 8px; white-space: nowrap; }
  .hero-pic { display: none; }
  .look-reel { padding: 0 18px; background-size: 18px 18px, 18px 18px, auto; }
  .card-bar h3 { padding: 0 10px; font-size: 14px; letter-spacing: 0; overflow: hidden; text-overflow: ellipsis; }
  .card-bar .hatch { min-width: 0; } .card-bar .chip { margin: 0 8px; padding: 3px 6px; white-space: nowrap; }
  .look-lcars .card-bar h3, .look-lcars .card-bar.is-soon h3, .look-sketchbook .card-bar h3, .look-sketchbook .card-bar.is-soon h3 { font-size: clamp(16px, 5vw, 20px); }
  .look-sketchbook .card-bar h3, .look-sketchbook .card-bar.is-soon h3 { padding: 0 6px; } .look-sketchbook .card-bar .chip, .look-sketchbook .card-bar.is-soon .chip { margin: 0 2px; padding: 1px 6px; font-size: 14px; }
  .step { grid-template-columns: 32px minmax(0, 1fr); row-gap: 4px; } .step p { grid-column: 2; }
}
`;

/** The steps from building here to the watch, as the editor works. */
const STEPS = [
  { title: 'Edit the Face Here', text: 'Pick a face above and set up its panels, colours, and all five layouts. The page saves as you go.' },
  { title: 'Export a Backup', text: 'On the Settings tab, scroll down to Backup and choose Export All Settings. It gives you one block of text to copy.' },
  { title: 'Import It on Your Phone', text: "Send yourself the text. Then open the face's settings in the Pebble app, go to Backup, and paste it into Import Settings. You choose which parts to replace." },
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
    '<title>Pebble Watchface Settings</title>',
    '<meta name="description" content="Edit Pebble watchface settings in your browser, then import them in the Pebble app with a backup.">',
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    '<div class="page">',
    '<header class="topbar">',
    '<div class="brand mono">PEBBLE WATCHFACES</div>',
    '<div class="hatch"></div>',
    '<nav class="topnav" aria-label="Site"><a href="#faces">Faces</a><a href="#how">Move It to Your Watch</a><a href="https://github.com/AKlitbo/pebble-watchface-configuration" target="_blank" rel="noopener noreferrer">GitHub</a></nav>',
    '</header>',
    '<main class="main">',
    '<section class="hero">',
    '<div class="hero-text">',
    '<h1>Edit your watchface settings in a browser</h1>',
    "<p class=\"lead\">Customize the layouts, panels, and settings of your Pebble watchfaces. When you're done, export your settings and import them into the Pebble app.</p>",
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
    '<h2>Move It to Your Watch</h2>',
    '<ol class="steps">',
    ...STEPS.map((step, index) => `<li class="step"><span class="step-number mono" aria-hidden="true">${index + 1}</span><h3>${escape(step.title)}</h3><p>${escape(step.text)}</p></li>`),
    '</ol>',
    '<p class="privacy">Your settings stay in this browser. If you search for a place, the search goes to Open-Meteo, the same as on your phone. If you paste a store link, the page looks it up on the Pebble app store.</p>',
    '</section>',
    '</main>',
    '<footer class="foot mono">',
    `<span>Built from each face's latest release</span>`,
    '<span class="foot-links"><a href="https://aklitbo.github.io/pebble-app-framework/" target="_blank" rel="noopener noreferrer">Framework Docs</a><a href="https://github.com/AKlitbo/pebble-watchfaces/issues/new/choose" target="_blank" rel="noopener noreferrer">Report a Problem</a></span>',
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
