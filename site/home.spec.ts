/**
 * Specs for the settings site's home page.
 *
 * GitHub Pages serves the site under the repo's path, so a link starting at the root of the domain opens
 * nothing. Each face is built from its own release into one folder, so the page has to list what the
 * folder holds, give a face whose build did not land a Settings Soon card rather than a dead link, and
 * never draw a picture that is not there.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { FACES } from './faces.ts';
import { HERO_PICTURE, homeHtml, writeHome } from './home.ts';
import type { SiteEntry } from './home.ts';

let out: string;

beforeEach(() => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-home-'));
});

afterEach(() => {
  fs.rmSync(out, { recursive: true, force: true });
});

/** Puts a face's folder in the site with the site.json its build writes. */
function addFace(folder: string, name: string, platforms: string[]): void {
  fs.mkdirSync(path.join(out, folder));
  fs.writeFileSync(path.join(out, folder, 'site.json'), JSON.stringify({ name, version: '3.0.0', platforms }));
}

/** Every link the page holds that stays on the site. */
function siteLinks(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1]).filter((href) => !href.startsWith('https://') && !href.startsWith('#'));
}

/** Every picture the page shows. */
function pictures(html: string): string[] {
  return [...html.matchAll(/<img [^>]*src="([^"]*)"/g)].map((match) => match[1]);
}

/** Each picture the page loads only as it scrolls near. */
function lazyPictures(html: string): string[] {
  return [...html.matchAll(/<img [^>]*src="([^"]*)"[^>]*loading="lazy"/g)].map((match) => match[1]);
}

/** Where each link with the given words goes. */
function linksNamed(html: string, words: string): string[] {
  return [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].filter((match) => match[2] === words).map((match) => match[1]);
}

/** The name in each card's bar, in the order the page shows them. */
function cardNames(html: string): string[] {
  return [...html.matchAll(/<div class="card-bar[^"]*"><h3>([^<]*)<\/h3>/g)].map((match) => match[1]);
}

const GRIDLOCK: SiteEntry = { folder: 'gridlock', name: 'Gridlock', version: '3.0.0', platforms: ['emery', 'gabbro'], banner: true };
const SIDEREEL: SiteEntry = { folder: 'sidereel', name: 'Sidereel', version: '3.0.0', platforms: ['emery'], banner: true };

describe('homeHtml', () => {
  /** A link from the domain's root would open the wrong page under the repo's Pages path. */
  test('links each watch of a face relative to the page', () => {
    const result = siteLinks(homeHtml([GRIDLOCK]));

    expect(new Set(result)).toEqual(new Set(['gridlock/', 'gridlock/?platform=gabbro']));
  });

  /** A face that only runs on one watch has no round page to offer. */
  test('gives a one watch face no round link', () => {
    const result = siteLinks(homeHtml([{ ...GRIDLOCK, platforms: ['emery'] }]));

    expect(new Set(result)).toEqual(new Set(['gridlock/']));
  });

  /** The face's page reads no watch named as emery, so a round only face linked bare would open on the square watch. */
  test('names gabbro on a round only face', () => {
    const result = siteLinks(homeHtml([{ ...GRIDLOCK, platforms: ['gabbro'] }]));

    expect(result).toEqual(['gridlock/?platform=gabbro']);
  });

  /** Runtime only runs on the Pebble Time 2, so a round button on its card would promise a watch it does not support. */
  test('names only the watches a face still to come runs on', () => {
    const runtime = FACES.filter((face) => face.folder === 'runtime').map((face) => ({ face, banner: false }));
    const html = homeHtml([], runtime);

    const result = ['Edit for Pebble Time 2', 'Edit for Pebble Round 2'].map((label) => html.includes(label));

    expect(result).toEqual([true, false]);
  });

  /** The page lists only what is on the site, so it never draws a picture that 404s. */
  test('leaves out the picture of a face whose banner is not there', () => {
    const result = pictures(homeHtml([{ ...GRIDLOCK, banner: false }]));

    expect(result).toEqual([]);
  });

  /** The first card is in the first screen at every width, so a lazy banner there arrives late, and an eager one further down loads before anyone scrolls. */
  test('loads every card banner but the first only as the page scrolls near it', () => {
    const soon = [{ face: FACES[3], banner: true }];

    const result = lazyPictures(homeHtml([GRIDLOCK, SIDEREEL], soon));

    expect(result).toEqual(['sidereel/banner.png', 'images/sketchbook-horizon.png']);
  });

  /** GitHub shows the site's own code, and a problem with the site or a face is reported on the faces repo, so each link has to land in the right one. */
  test('sends GitHub to this repo and Report a Problem to the faces repo', () => {
    const html = homeHtml([GRIDLOCK]);

    const result = [linksNamed(html, 'GitHub'), linksNamed(html, 'Report a Problem')];

    expect(result).toEqual([['https://github.com/AKlitbo/pebble-watchface-configuration'], ['https://github.com/AKlitbo/pebble-watchfaces/issues/new/choose']]);
  });

  /** A live card and a Settings Soon card link the same kind of store page, so a second name would read as somewhere else. */
  test('names the store link the same on a live card and a settings soon card', () => {
    const soon = [{ face: FACES[2], banner: false }];

    const result = linksNamed(homeHtml([GRIDLOCK], soon), 'Get It on the Pebble Store');

    expect(result).toEqual([FACES[0].store, FACES[2].store]);
  });
});

describe('card looks', () => {
  /** A face keeps its own style when its settings arrive, so going live must not drop its card back to the orange bar. */
  test('draws a face in its own look both live and still to come', () => {
    const lcars = FACES[2];
    const live = homeHtml([{ ...GRIDLOCK, folder: lcars.folder }]);
    const soon = homeHtml([], [{ face: lcars, banner: false }]);

    const result = [live, soon].map((html) => html.includes('<article class="card look-lcars">'));

    expect(result).toEqual([true, true]);
  });

  /** build.ts copies site/fonts as it stands, so a font named at the wrong path 404s and the card falls back to a system font. */
  test('names only fonts that sit in the repo', () => {
    const fonts = [...homeHtml([]).matchAll(/url\("(fonts\/[^"]*)"\)/g)].map((match) => match[1]);

    const result = fonts.map((font) => fs.existsSync(path.join(import.meta.dirname, font)));

    expect(result).toEqual([true, true, true]);
  });
});

describe('writeHome', () => {
  /** A face whose latest release came before the site has no page, so it gets a Settings Soon card and no dead link. */
  test('shows a listed face with no site.json as settings soon', () => {
    addFace('sidereel', 'Sidereel', ['emery']);

    const live = writeHome(out).map((face) => face.folder);
    const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');

    expect([live, siteLinks(html)]).toEqual([['sidereel'], ['sidereel/']]);
  });

  /** The face list decides what the page shows and in what order, so a stray folder in the site never gets a card. */
  test('lists the live faces in the face list order and leaves off a folder it does not name', () => {
    addFace('sidereel', 'Sidereel', ['emery']);
    addFace('gridlock', 'Gridlock', ['emery']);
    addFace('leftover', 'Leftover', ['emery']);

    writeHome(out);
    const result = cardNames(fs.readFileSync(path.join(out, 'index.html'), 'utf8'));

    expect(result).toEqual(['GRIDLOCK', 'SIDEREEL', 'LCARS STARDATE', 'SKETCHBOOK HORIZON', 'RUNTIME']);
  });

  /** A face still to come sits after every live face, even one listed before it, so the faces to edit come first. */
  test('puts a live face before a face still to come that the list names first', () => {
    addFace('sidereel', 'Sidereel', ['emery']);

    writeHome(out);
    const result = cardNames(fs.readFileSync(path.join(out, 'index.html'), 'utf8'));

    expect(result).toEqual(['SIDEREEL', 'GRIDLOCK', 'LCARS STARDATE', 'SKETCHBOOK HORIZON', 'RUNTIME']);
  });

  /** A face still to come shows the banner build.ts copied in, and none when the copy failed. */
  test('shows a settings soon banner only when it was copied into the site', () => {
    fs.mkdirSync(path.join(out, 'images'));
    fs.writeFileSync(path.join(out, 'images', 'sketchbook-horizon.png'), 'png');

    writeHome(out);
    const result = pictures(fs.readFileSync(path.join(out, 'index.html'), 'utf8'));

    expect(result).toEqual(['images/sketchbook-horizon.png']);
  });

  /**
   * build.ts copies the hero's picture of the editor in, and the page shows it once it is there. The test
   * above, with no picture copied, pins that the hero leaves it out rather than draw a picture that 404s.
   */
  test('shows the editor picture in the hero once it is in the site', () => {
    fs.mkdirSync(path.join(out, 'images'));
    fs.writeFileSync(path.join(out, HERO_PICTURE), 'png');

    writeHome(out);
    const result = pictures(fs.readFileSync(path.join(out, 'index.html'), 'utf8'));

    expect(result).toEqual([HERO_PICTURE]);
  });
});
