/**
 * Specs for taking the store's plugin list into the settings site.
 *
 * The cut has to match the editor's copy in pebble-watchfaces, or a plugin lists one way on the site and
 * another when the wearer pastes its store link, so both are held to the same fixture. The paging has to stop
 * on anything odd before it writes, since a half list written over a whole one hides plugins until the next
 * run, and a foreign next link must never be followed. The specs stub fetch and never reach the store.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cataloguePlugin, catalogueOf, FIRST_PAGE, PAGES_MAX, readStore, STORE_API, takeCatalogue } from './plugin-catalogue.ts';

const ID = '68dea5734be9cb0009429595';
const UUID = '61ae3254-ce00-49db-aad8-23143f649b90';
const SECOND_PAGE = STORE_API + 'apps/collection/all/plugins?offset=50&limit=50';
/** 2026-12-26 at noon UTC, so the date reads the same in any timezone. */
const NOW_MS = Date.UTC(2026, 11, 26, 12, 0);

const SENSOR = { category: 'home', items: ['sensor'], properties: { value: ['numericValue'] } };

/** A store app as the API serves it. */
function app(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { id: ID, uuid: UUID, title: 'Home Assistant WS', author: 'skylord123', plugin: { manifest: { sources: [SENSOR] } }, ...overrides };
}

describe('cataloguePlugin', () => {
  /**
   * The plugin editor in pebble-app-framework's settings plugin cuts a pasted store link with its own copy of this
   * cut, in `src/plugins/settings/app/plugins/catalogue.ts`, which checks itself against the same fixture. A cut
   * that drifts from it lists a plugin here that the paste cuts another way.
   */
  test('cuts the shared fixture listings the way the editor does', () => {
    const fixture = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'plugin-catalogue.fixture.json'), 'utf8'));

    const result = fixture.listings.map(cataloguePlugin);

    expect(result).toEqual(fixture.cut);
  });
});

describe('catalogueOf', () => {
  /** The list is read top to bottom, so it goes by name whatever order the store pages in. */
  test('lists the plugins by name and keeps the first of a uuid', () => {
    const other = '77e6eeb3-340a-46f8-ba39-5e2000b6fce3';
    const apps = [app({ title: 'Weather' }), app({ id: 'aabbca2fe4f441deb2b5ace7', uuid: other, title: 'Air' }), app({ title: 'Copy' })];

    const result = catalogueOf(apps, '2026-12-26').plugins.map((plugin) => plugin.name);

    expect(result).toEqual(['Air', 'Weather']);
  });
});

describe('readStore', () => {
  /** Each page names the next, and the last page ends the list. */
  test('follows each page to the next', async () => {
    const pages: Record<string, unknown> = {
      [FIRST_PAGE]: { data: [1, 2], links: { nextPage: SECOND_PAGE } },
      [SECOND_PAGE]: { data: [3], links: { nextPage: null } },
    };

    const result = await readStore(async (url) => pages[url]);

    expect(result).toEqual([1, 2, 3]);
  });

  /** A page that does not read stops the run, so a half list is never written over a whole one. */
  test('stops on a page that does not read', async () => {
    const result = readStore(async () => ({ error: 'busy' }));

    await expect(result).rejects.toThrow('did not read');
  });

  /** A next link off the store's API is never followed, so a changed answer cannot send the script elsewhere. */
  test('stops on a next page off the store', async () => {
    const result = readStore(async () => ({ data: [], links: { nextPage: 'https://example.com/plugins' } }));

    await expect(result).rejects.toThrow('not one of its own');
  });

  /** A page that names itself as next would page for good, so the run stops at the cap and writes nothing. */
  test('stops after the most pages it reads', async () => {
    const get = vi.fn(async () => ({ data: [], links: { nextPage: FIRST_PAGE } }));

    const result = readStore(get);

    await expect(result).rejects.toThrow(`after ${PAGES_MAX} pages`);
    expect(get).toHaveBeenCalledTimes(PAGES_MAX);
  });
});

describe('takeCatalogue', () => {
  let dir: string;
  let file: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugin-catalogue-'));
    file = path.join(dir, 'plugins.json');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  /** The settings pages read the file at open, so it has to carry the format, the date, and the cut plugins. */
  test('writes the cut list dated the day it was taken', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: [app(), app({ id: 'aabbca2fe4f441deb2b5ace7', uuid: 'not-a-uuid' })], links: { nextPage: null } })));

    await takeCatalogue(file, NOW_MS);

    const written = JSON.parse(fs.readFileSync(file, 'utf8'));

    expect(written).toEqual({
      format: 'pebble-plugin-catalogue',
      version: 1,
      taken: '2026-12-26',
      plugins: [{ id: ID, uuid: UUID, name: 'Home Assistant WS', author: 'skylord123', sources: [SENSOR] }],
    });
  });

  /** A store that answers an error partway through leaves the last list in place rather than half of it. */
  test('leaves the file as it was when a page fails', async () => {
    fs.writeFileSync(file, 'the last list');
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === FIRST_PAGE ? Response.json({ data: [app()], links: { nextPage: SECOND_PAGE } }) : new Response('busy', { status: 503 }))));

    const result = takeCatalogue(file, NOW_MS);

    await expect(result).rejects.toThrow('answered 503');
    expect(fs.readFileSync(file, 'utf8')).toBe('the last list');
  });

  /** A store that lists nothing a panel can show would publish a site with no plugins, so nothing is written. */
  test('writes nothing when no plugin makes the cut', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: [app({ uuid: 'not-a-uuid' })], links: { nextPage: null } })));

    const result = takeCatalogue(file, NOW_MS);

    await expect(result).rejects.toThrow('no plugin');
    expect(fs.existsSync(file)).toBe(false);
  });
});
