#!/usr/bin/env node
/**
 * Takes the Pebble app store's plugin list for the settings site, cut down to what the settings pages' plugin
 * editor reads.
 *
 *   node site/plugin-catalogue.ts <file>
 *
 * It pages through every plugin on the store and writes each one's store id, uuid, name, author, and the
 * sources it declares, with only the properties a panel can show. A page that does not read, or a store that
 * lists no plugin a panel can show, stops the run before anything is written, so a half list or an empty one
 * never replaces a whole one.
 *
 * Every field comes from the plugin's own `plugin` block, which the store serves as the author wrote it. The
 * store's JSON is not a published API, so everything is read as possibly missing and an app that does not
 * read is passed over.
 *
 * The cut has to match the one in pebble-app-framework's settings plugin, `src/plugins/settings/app/plugins/catalogue.ts`,
 * since the plugin editor cuts a pasted store link with that one and reads this file back through it. This repo cannot
 * import from that one, so `cataloguePlugin`, `SHOWN_SHAPES`, and `LIMITS` here are a copy of it. Both repos
 * check their cut against the same fixture, `site/plugin-catalogue.fixture.json` here and
 * `catalogue.fixture.json` beside the framework's cut, so a change to one cut goes into the other and into both fixtures.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The format's name, which the editor checks before it reads a file. */
export const CATALOGUE_FORMAT = 'pebble-plugin-catalogue';

/** The format's version. The editor turns away any other. */
export const CATALOGUE_VERSION = 1;

/** Where the store's JSON comes from. */
export const STORE_API = 'https://appstore-api.repebble.com/api/v1/';

/** The first page of every plugin on the store. Each page names the next. */
export const FIRST_PAGE = STORE_API + 'apps/collection/all/plugins?offset=0&limit=50';

/** The most pages the script reads, well past the three the store had at the end of 2026, so a page that names itself as next never loops for good. */
export const PAGES_MAX = 40;

/** The shapes a slot can show as one value, the same list the framework's pick list keeps. */
const SHOWN_SHAPES = ['shortText', 'longText', 'numericValue', 'timestamp', 'boolean'];

/** Caps on what one app can bring, so a listing with a runaway manifest cannot swell the file. */
const LIMITS = { name: 64, author: 64, sources: 32, items: 16, properties: 48, key: 32, permissions: 8 };

/** One source as the catalogue keeps it, in the shape the editor's pick list reads a plugin's declarations in. */
export interface CatalogueSource {
  category: string;
  items: string[];
  /** Each property a panel can show, with only its shapes a slot can show. */
  properties: Record<string, string[]>;
  /** Set when the source can answer with more than one instance. */
  supportsMultiple?: true;
  /** The names of the permissions a caller needs to read it, left out for none. */
  callerPermissions?: string[];
}

/** One plugin as the catalogue keeps it. */
export interface CataloguePlugin {
  /** Its store id, the 24 characters at the end of its listing's address. */
  id: string;
  /** The uuid the Pebble app lists it under, which a panel saves. */
  uuid: string;
  name: string;
  author: string;
  sources: CatalogueSource[];
}

/** The whole file. */
export interface PluginCatalogueFile {
  format: typeof CATALOGUE_FORMAT;
  version: typeof CATALOGUE_VERSION;
  /** When the list was taken, as YYYY-MM-DD. */
  taken: string;
  /** Every plugin serving something a panel can show, by name. */
  plugins: CataloguePlugin[];
}

/** The GET the script pages through the store with. */
export type FetchJson = (url: string) => Promise<unknown>;

/** Whether a value is a plain object, rather than a list, a null, or anything else. */
function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** A piece of text cut to a number of characters, or empty for anything that is not text. */
function textOf(value: unknown, limit: number): string {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

/** Whether a name can stand in a `category/item` source and a saved field: short, and with no slash. */
function isKey(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= LIMITS.key && !value.includes('/');
}

/** The names of the permissions a source asks for. The store lists each as a plain name, and a manifest can write one as an object with a name. */
function permissionsOf(value: unknown): string[] {
  const names: string[] = [];

  for (const entry of Array.isArray(value) ? value : []) {
    const name = typeof entry === 'string' ? entry : isObject(entry) ? entry.name : undefined;

    if (isKey(name) && !names.includes(name) && names.length < LIMITS.permissions) {
      names.push(name);
    }
  }

  return names;
}

/**
 * One declared source cut to what a panel can use, or null for one that serves nothing a panel can show. A
 * manifest spells the multiple flag `supportsMultiple` and the store's own copy `supports_multiple`, so both
 * are read.
 */
function sourceOf(value: unknown): CatalogueSource | null {
  if (!isObject(value) || !isKey(value.category) || !Array.isArray(value.items) || !isObject(value.properties)) {
    return null;
  }

  const items = value.items.filter(isKey).slice(0, LIMITS.items);
  const properties: Record<string, string[]> = {};

  for (const [key, shapes] of Object.entries(value.properties)) {
    const shown = Array.isArray(shapes) ? SHOWN_SHAPES.filter((shape) => shapes.includes(shape)) : [];

    if (isKey(key) && shown.length > 0 && Object.keys(properties).length < LIMITS.properties) {
      properties[key] = shown;
    }
  }

  if (items.length === 0 || Object.keys(properties).length === 0) {
    return null;
  }

  const source: CatalogueSource = { category: value.category, items, properties };
  const permissions = permissionsOf(value.callerPermissions ?? value.caller_permissions);

  if (value.supportsMultiple === true || value.supports_multiple === true) {
    source.supportsMultiple = true;
  }

  if (permissions.length > 0) {
    source.callerPermissions = permissions;
  }

  return source;
}

/** Whether text is a store id, 24 hex characters. */
function isStoreId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{24}$/.test(value);
}

/** Whether text is a uuid. */
function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Cuts one plugin down to what the catalogue keeps: a store app as the store's API serves it, or an entry of a
 * catalogue file read back in. Either way each part is checked, since both come from outside.
 *
 * @param value The store app, or a catalogue entry.
 * @return The plugin, or null for one with no good id or uuid, or nothing a panel can show.
 */
export function cataloguePlugin(value: unknown): CataloguePlugin | null {
  if (!isObject(value) || !isStoreId(value.id) || !isUuid(value.uuid)) {
    return null;
  }

  // a store app keeps its sources in its plugin block, as the author wrote them under manifest, and a
  // catalogue entry keeps them at its top
  const block = isObject(value.plugin) ? value.plugin : null;
  const declared = block ? (isObject(block.manifest) && Array.isArray(block.manifest.sources) ? block.manifest.sources : block.sources) : value.sources;
  const sources = (Array.isArray(declared) ? declared : [])
    .map(sourceOf)
    .filter((source): source is CatalogueSource => source !== null)
    .slice(0, LIMITS.sources);
  const name = textOf(value.title ?? value.name, LIMITS.name);

  if (sources.length === 0 || name === '') {
    return null;
  }

  return { id: value.id, uuid: value.uuid.toLowerCase(), name, author: textOf(value.author, LIMITS.author), sources };
}

/**
 * The catalogue for a list of store apps: each plugin cut down, the first of any uuid kept, by name.
 *
 * @param apps The store apps, as the store's pages list them.
 * @param taken When the list was taken, as YYYY-MM-DD.
 * @return The catalogue.
 */
export function catalogueOf(apps: readonly unknown[], taken: string): PluginCatalogueFile {
  const plugins: CataloguePlugin[] = [];

  for (const app of apps) {
    const plugin = cataloguePlugin(app);

    if (plugin && !plugins.some((each) => each.uuid === plugin.uuid)) {
      plugins.push(plugin);
    }
  }

  plugins.sort((one, other) => one.name.localeCompare(other.name, 'en', { sensitivity: 'base' }));

  return { format: CATALOGUE_FORMAT, version: CATALOGUE_VERSION, taken, plugins };
}

/**
 * Reads every plugin on the store, page by page, following each page's link to the next. A page that does not
 * read, a next link off the store's API, or more pages than `PAGES_MAX` throws, so nothing is written from half
 * a list.
 *
 * @param get The GET, which hands back each page's JSON.
 * @return Every app the pages list.
 */
export async function readStore(get: FetchJson): Promise<unknown[]> {
  const apps: unknown[] = [];
  let next: unknown = FIRST_PAGE;

  for (let page = 0; next; page++) {
    if (page >= PAGES_MAX) {
      throw new Error(`the store still named a next page after ${PAGES_MAX} pages: ${String(next)}`);
    }

    if (typeof next !== 'string' || !next.startsWith(STORE_API)) {
      throw new Error('the store named a next page that is not one of its own: ' + String(next));
    }

    const answer = await get(next);

    if (!isObject(answer) || !Array.isArray(answer.data)) {
      throw new Error('a page of the store did not read as a list of apps: ' + next);
    }

    apps.push(...answer.data);
    next = isObject(answer.links) ? answer.links.nextPage : null;
  }

  return apps;
}

/** Fetches one page's JSON, throwing on any answer that is not a 200. */
async function fetchJson(url: string): Promise<unknown> {
  const answer = await fetch(url, { headers: { accept: 'application/json' } });

  if (!answer.ok) {
    throw new Error('the store answered ' + answer.status + ' for ' + url);
  }

  return answer.json();
}

/**
 * Takes the catalogue from the store and writes it to a file. It writes only once every page has read and at
 * least one plugin made the cut, so a file already there is left as it was when the store fails.
 *
 * @param file The file to write.
 * @param nowMs The time to date the list with.
 * @return The catalogue written.
 */
export async function takeCatalogue(file: string, nowMs: number): Promise<PluginCatalogueFile> {
  const catalogue = catalogueOf(await readStore(fetchJson), new Date(nowMs).toISOString().slice(0, 10));

  if (catalogue.plugins.length === 0) {
    throw new Error('the store listed no plugin a panel can show, so nothing was written');
  }

  const text = JSON.stringify(catalogue) + '\n';

  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log(`wrote ${catalogue.plugins.length} plugins to ${file}, ${(text.length / 1024).toFixed(0)} KB`);

  return catalogue;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const file = process.argv[2];

  if (!file) {
    console.error('usage: plugin-catalogue.ts <file>');
    process.exitCode = 1;
  } else {
    takeCatalogue(path.resolve(file), Date.now()).catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
  }
}
