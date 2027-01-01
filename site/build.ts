#!/usr/bin/env node
/**
 * Builds the settings site: each live face's settings page in a folder of its own, the plugin
 * catalogue, and the home page, as one folder of static files for GitHub Pages.
 *
 *   node site/build.ts [faces|catalogue|home] [--repo <name>] [--out <folder>] [--work <folder>] [--local <name>=<folder>]
 *
 * With no command it runs all three over every repo in faces.ts. The workflow runs each on its own, so a
 * repo can sit behind a switch of its own.
 *
 * faces builds each live face of --repo, or of every repo, from its latest published release. It clones
 * the face's repo at the release tag into --work, fills the face's unit with paf sync --locked, runs the
 * unit's settings:site script for that face, and copies the face's folder into the site. A release whose
 * unit has no settings:site script came before the site, so the face is left for a Settings Soon card.
 * --local pebble-watchfaces=<folder> builds from that working copy as it stands instead, with no clone
 * and no sync, for trying a release before it is tagged. It needs the unit already synced.
 *
 * catalogue takes the Pebble app store's plugin list into plugins.json at the site's root, through
 * plugin-catalogue.ts, and fails when the store does, so a run never ships a half list or none.
 *
 * home writes index.html over the faces in the site. The banner of a face still to come is copied from
 * --local's working copy where one is named, or fetched from its repo's default branch.
 *
 * The site lands in dist/ by default, which a full build empties first. Each face's build runs that repo's own tools, so it runs where they
 * do, in WSL or on the workflow's Linux runner.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { FACES, REPOS } from './faces.ts';
import type { Face, RepoName } from './faces.ts';
import { BANNER_FILE, FONTS, HERO_PICTURE, SITE_FILE, soonBanner, writeHome } from './home.ts';
import { takeCatalogue } from './plugin-catalogue.ts';
import { latestReleaseTag, readReleases } from './releases.ts';
import type { Release } from './releases.ts';

/** The file at the site's root the settings pages read the plugin catalogue from. */
export const CATALOGUE_FILE = 'plugins.json';

/** Working copies named with --local, by repo. */
type LocalRepos = Partial<Record<RepoName, string>>;

/** Runs a command and stops the build when it fails, so a face that does not build never ships half made. */
function run(command: string, args: string[], cwd: string): void {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit' });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}`);
  }
}

/** Whether a unit's package.json has the per-face site build. */
function hasSiteBuild(unit: string): boolean {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(unit, 'package.json'), 'utf8'));

    return typeof manifest.scripts?.['settings:site'] === 'string';
  } catch {
    return false;
  }
}

/**
 * Builds one face's folder into the site from its repo's working copy.
 *
 * The face builds into a folder of its own first and only its face folder is copied over, so whatever
 * else an older release's build writes beside it, such as a home page of its own, never reaches the site.
 *
 * @param face The face.
 * @param source The repo's working copy.
 * @param sync Whether to fill the unit with paf sync first, which a fresh clone needs.
 * @param out The site folder.
 * @param work The folder for the face's own build.
 * @return Whether the face's folder landed in the site.
 */
function buildFace(face: Face, source: string, sync: boolean, out: string, work: string): boolean {
  const unit = path.join(source, face.unit);

  if (!hasSiteBuild(unit)) {
    console.log(`${face.name} at ${source} has no settings site build, so it stays coming soon`);
    return false;
  }

  if (sync) {
    run('paf', ['sync', '--locked', face.folder], unit);
  }

  const built = path.join(work, face.folder + '-site');

  // the face's build skips a face still on Clay before it makes the folder, so it is made here first
  fs.rmSync(built, { recursive: true, force: true });
  fs.mkdirSync(built, { recursive: true });
  run('npm', ['run', 'settings:site', '--', face.folder, '--out', built], unit);

  if (!fs.existsSync(path.join(built, face.folder, SITE_FILE))) {
    console.log(`${face.name}'s build wrote no settings page, so it stays coming soon`);
    return false;
  }

  fs.rmSync(path.join(out, face.folder), { recursive: true, force: true });
  fs.cpSync(path.join(built, face.folder), path.join(out, face.folder), { recursive: true });

  return true;
}

/**
 * Builds each live face of one repo into the site, from its latest release or from a working copy.
 *
 * @param repo The repo.
 * @param out The site folder.
 * @param work The folder for clones and each face's own build.
 * @param local The repo's working copy, or undefined to build from release tags.
 */
export async function buildFaces(repo: RepoName, out: string, work: string, local: string | undefined): Promise<void> {
  const faces = FACES.filter((face) => face.repo === repo && face.live);
  let releases: Release[] = [];

  if (faces.length === 0) {
    return;
  }

  if (local === undefined) {
    releases = await readReleases(REPOS[repo], process.env.GITHUB_TOKEN);
  }

  for (const face of faces) {
    if (local !== undefined) {
      console.log(`building ${face.name} from the working copy at ${local}`);
      buildFace(face, local, false, out, work);
      continue;
    }

    const tag = latestReleaseTag(releases, face.folder);

    if (tag === null) {
      console.log(`${face.name} has no published release yet, so it stays coming soon`);
      continue;
    }

    const source = path.join(work, face.folder);

    console.log(`building ${face.name} from ${tag}`);
    fs.rmSync(source, { recursive: true, force: true });
    run('git', ['-c', 'advice.detachedHead=false', 'clone', '--quiet', '--depth', '1', '--branch', tag, `https://github.com/${REPOS[repo]}.git`, source], work);
    buildFace(face, source, true, out, work);
  }
}

/**
 * Takes the plugin catalogue the settings pages list plugins from, from the store into the site's root. A store
 * that fails throws before anything is written, which fails the build.
 *
 * @param out The site folder.
 */
export async function writeCatalogue(out: string): Promise<void> {
  await takeCatalogue(path.join(out, CATALOGUE_FILE), Date.now());
}

/** Copies or fetches the banner faces.ts names for a face to where its card reads it, and says so when it cannot. */
async function copyBanner(face: Face, to: string, local: string | undefined): Promise<void> {
  fs.mkdirSync(path.dirname(to), { recursive: true });

  if (local !== undefined) {
    const from = path.join(local, face.banner);

    if (fs.existsSync(from)) {
      fs.copyFileSync(from, to);
    } else {
      console.warn(`${face.name}'s banner is not at ${from}, so its card has no picture`);
    }

    return;
  }

  const url = `https://raw.githubusercontent.com/${REPOS[face.repo]}/HEAD/${face.banner}`;

  try {
    const answer = await fetch(url);

    if (!answer.ok) {
      throw new Error(`answered ${answer.status}`);
    }

    fs.writeFileSync(to, Buffer.from(await answer.arrayBuffer()));
  } catch (error) {
    console.warn(`${face.name}'s banner did not download from ${url} (${error instanceof Error ? error.message : String(error)}), so its card has no picture`);
  }
}

/** Copies the hero's picture of the editor in from site/, where it sits at the same path as in the site. */
function copyHeroPicture(out: string): void {
  const from = path.join(import.meta.dirname, HERO_PICTURE);
  const to = path.join(out, HERO_PICTURE);

  if (!fs.existsSync(from)) {
    console.warn(`the editor picture is not at ${from}, so the hero has no picture`);
    return;
  }

  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** Copies the cards' fonts in from site/, each with its licence beside it. */
function copyFonts(out: string): void {
  fs.cpSync(path.join(import.meta.dirname, FONTS), path.join(out, FONTS), { recursive: true });
}

/**
 * Copies in the hero's picture, the cards' fonts, and the banners, then writes the home page.
 *
 * A face still to come gets the banner faces.ts names. A live face's own build copies its README banner when the face
 * keeps one at the usual name, and the one faces.ts names fills in when it keeps another, such as a banner per watch.
 *
 * @param out The site folder.
 * @param local The working copies named with --local.
 */
export async function buildHome(out: string, local: LocalRepos): Promise<void> {
  copyHeroPicture(out);
  copyFonts(out);

  for (const face of FACES) {
    if (!fs.existsSync(path.join(out, face.folder, SITE_FILE))) {
      await copyBanner(face, path.join(out, soonBanner(face.folder)), local[face.repo]);
    } else if (!fs.existsSync(path.join(out, face.folder, BANNER_FILE))) {
      await copyBanner(face, path.join(out, face.folder, BANNER_FILE), local[face.repo]);
    }
  }

  const live = writeHome(out);

  console.log(`wrote the home page with ${live.length === 0 ? 'no live faces' : live.map((face) => face.name).join(', ')}`);
}

/** The command line's shape, which a refusal repeats. */
const USAGE = 'usage: build.ts [faces|catalogue|home] [--repo <name>] [--out <folder>] [--work <folder>] [--local <name>=<folder>]';

/** The flags build.ts takes, each with a value after it. */
const FLAGS = ['--repo', '--out', '--work', '--local'];

/** Refuses an unknown flag, a stray word, and a flag with no value after it, so a typo never builds somewhere else. */
function checkArgs(args: string[]): void {
  for (let index = args[0] && !args[0].startsWith('--') ? 1 : 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];

    if (!FLAGS.includes(flag)) {
      throw new Error(`build.ts takes no ${flag}. ${USAGE}`);
    }

    if (value === undefined || value.startsWith('--')) {
      throw new Error(`${flag} needs a value after it. ${USAGE}`);
    }
  }
}

/** Reads each --local <name>=<folder>, refusing a repo faces.ts does not name. A folder can hold a = of its own. */
function readLocal(args: string[]): LocalRepos {
  const local: LocalRepos = {};

  args.forEach((arg, index) => {
    if (arg !== '--local') {
      return;
    }

    const pair = args[index + 1] ?? '';
    const at = pair.indexOf('=');
    const name = at < 0 ? pair : pair.slice(0, at);
    const folder = at < 0 ? '' : pair.slice(at + 1);

    if (!(name in REPOS) || !folder) {
      throw new Error(`--local takes <repo>=<folder>, with the repo one of ${Object.keys(REPOS).join(', ')}`);
    }

    local[name as RepoName] = path.resolve(folder);
  });

  return local;
}

/** The size of the site on disk, and how many files it holds. */
function folderSize(dir: string): { bytes: number; files: number } {
  let bytes = 0;
  let files = 0;

  for (const entry of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) {
      bytes += fs.statSync(path.join(entry.parentPath, entry.name)).size;
      files += 1;
    }
  }

  return { bytes, files };
}

/** Runs the command line. */
async function main(args: string[]): Promise<void> {
  checkArgs(args);

  const valueOf = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const command = args[0] && !args[0].startsWith('--') ? args[0] : 'all';
  const root = path.dirname(import.meta.dirname);
  const dist = path.join(root, 'dist');
  const out = path.resolve(valueOf('--out') ?? dist);
  const work = path.resolve(valueOf('--work') ?? path.join(os.tmpdir(), 'pebble-watchface-configuration'));
  const repo = valueOf('--repo');
  const local = readLocal(args);

  if (!['all', 'faces', 'catalogue', 'home'].includes(command) || (repo !== undefined && !(repo in REPOS))) {
    throw new Error(USAGE);
  }

  // a full build into dist starts it afresh, so a face left from an earlier build never shows as live
  // any other folder is left as it is, since it could be anything
  if (command === 'all' && out === dist) {
    fs.rmSync(dist, { recursive: true, force: true });
  }

  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(work, { recursive: true });

  if (command === 'all' || command === 'faces') {
    for (const name of repo ? [repo as RepoName] : (Object.keys(REPOS) as RepoName[])) {
      await buildFaces(name, out, work, local[name]);
    }
  }

  if (command === 'all' || command === 'catalogue') {
    await writeCatalogue(out);
  }

  if (command === 'all' || command === 'home') {
    await buildHome(out, local);

    const { bytes, files } = folderSize(out);

    console.log(`the site in ${out} holds ${files} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
