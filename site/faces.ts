/**
 * The faces the settings site lists, the repo each one lives in, and how its latest release is found.
 *
 * A live face is built from its latest published release, tagged <folder>-v<version>, such as
 * gridlock-v3.0.0. A face that is not live yet gets a Settings Soon card with its README banner, read from
 * its repo's default branch. The home page lists the live faces first, then the faces still to come, each
 * in this order.
 */

/** Each repo the site pulls faces from, by the name the workflow passes to --repo. */
export const REPOS = {
  'pebble-watchfaces': 'AKlitbo/pebble-watchfaces',
  'pebble-watchface-lcars': 'AKlitbo/pebble-watchface-lcars',
} as const;

/** A repo's name, as REPOS keys it. */
export type RepoName = keyof typeof REPOS;

/** A card drawn in its face's own style. A face with no look gets the settings app's orange bar. */
export type Look = 'reel' | 'lcars' | 'sketchbook' | 'desktop';

/** One face on the site. */
export interface Face {
  /** The face's folder in the site, which is also the start of its release tags. */
  folder: string;
  /** The face's name as a wearer knows it, for a card whose face is not built. */
  name: string;
  repo: RepoName;
  /** The paf unit in the repo the face builds from, relative to the repo, where its site build runs. */
  unit: string;
  /** Whether the build makes its settings page. A face that is not live gets a Settings Soon card. */
  live: boolean;
  /** Each watch the face runs on, for a Settings Soon card. A live face's build names its own. */
  platforms: string[];
  /** Its README banner, relative to its repo, for a Settings Soon card, and for a live face whose build copies none. */
  banner: string;
  /** Its Pebble app store page. */
  store: string;
  /** The style its card is drawn in, live or still to come. */
  look?: Look;
}

export const FACES: Face[] = [
  {
    folder: 'gridlock',
    name: 'Gridlock',
    repo: 'pebble-watchfaces',
    unit: 'libs/panel-kit',
    live: true,
    platforms: ['emery', 'gabbro'],
    banner: '.github/images/gridlock/banner.png',
    store: 'https://apps.repebble.com/gridlock_cf60ff6cf2fa45868e4e8a6f',
  },
  {
    folder: 'sidereel',
    name: 'Sidereel',
    repo: 'pebble-watchfaces',
    unit: 'libs/panel-kit',
    live: true,
    platforms: ['emery', 'gabbro'],
    banner: '.github/images/sidereel/banner.png',
    store: 'https://apps.repebble.com/sidereel_f7ab7761bf5e47b98c717f68',
    look: 'reel',
  },
  {
    folder: 'lcars-stardate',
    name: 'LCARS Stardate',
    repo: 'pebble-watchface-lcars',
    unit: '.',
    live: true,
    platforms: ['emery', 'gabbro'],
    banner: '.github/images/lcars-stardate/banner.png',
    store: 'https://apps.repebble.com/lcars-stardate_69139dc57a004424b6109c20',
    look: 'lcars',
  },
  {
    folder: 'sketchbook-horizon',
    name: 'Sketchbook Horizon',
    repo: 'pebble-watchfaces',
    unit: 'watchfaces/sketchbook-horizon',
    live: true,
    platforms: ['emery', 'gabbro'],
    banner: '.github/images/sketchbook-horizon/banner-emery.png',
    store: 'https://apps.repebble.com/sketchbook-horizon_36830cf6f39645b9a91d5e12',
    look: 'sketchbook',
  },
  {
    folder: 'runtime',
    name: 'Runtime',
    repo: 'pebble-watchfaces',
    unit: 'watchfaces/runtime',
    live: true,
    platforms: ['emery'],
    banner: '.github/images/runtime/banner.png',
    store: 'https://apps.repebble.com/runtime_620f8b6abe64458caa59fdef',
    look: 'desktop',
  },
];
