/**
 * Finds the release a face's page is built from: the newest published release whose tag is
 * <folder>-v<major>.<minor>.<patch>.
 *
 * It reads the repo's releases rather than its tags, so a tag the face's release workflow turned away
 * never reaches the site. Drafts and pre-releases are passed over for the same reason.
 */

/** The parts of a GitHub release this reads. */
export interface Release {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
}

/** GitHub hands back at most 100 releases a page. */
const PAGE_SIZE = 100;

/** Ten pages is a thousand releases, far more than a face repo holds, and stops a runaway loop. */
export const PAGES_MAX = 10;

/** Escapes a face's folder for use inside a pattern. */
function escapeForPattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The newest published release tag for a face, compared by number, so 3.10.0 is newer than 3.9.0.
 *
 * @param releases Every release of the face's repo.
 * @param folder The face's folder, which its tags start with.
 * @return The tag, or null when the face has no published release.
 */
export function latestReleaseTag(releases: Release[], folder: string): string | null {
  const pattern = new RegExp('^' + escapeForPattern(folder) + '-v(\\d+)\\.(\\d+)\\.(\\d+)$');
  let best: { tag: string; version: number[] } | null = null;

  for (const release of releases) {
    const match = pattern.exec(release.tag_name);

    if (!match || release.draft || release.prerelease) {
      continue;
    }

    const version = match.slice(1).map(Number);

    if (best === null || newer(version, best.version)) {
      best = { tag: release.tag_name, version };
    }
  }

  return best?.tag ?? null;
}

/** Whether one version is newer than another, part by part. */
function newer(version: number[], than: number[]): boolean {
  for (let index = 0; index < version.length; index++) {
    if (version[index] !== than[index]) {
      return version[index] > than[index];
    }
  }

  return false;
}

/**
 * Reads every release of a repo from the GitHub API, a page at a time.
 *
 * A token is optional. Without one GitHub allows 60 calls an hour from one address, which is plenty for
 * a local build. A page that does not read, or a tenth full page with more still to come, stops the build
 * rather than building from a partial list.
 *
 * @param github The repo, as owner/name.
 * @param token A GitHub token, or undefined.
 * @param request The fetch to call, so a spec can pass its own.
 * @return Every release the API lists.
 */
export async function readReleases(github: string, token: string | undefined, request: typeof fetch = fetch): Promise<Release[]> {
  const releases: Release[] = [];
  const headers: Record<string, string> = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };

  if (token) {
    headers.authorization = 'Bearer ' + token;
  }

  for (let page = 1; ; page++) {
    if (page > PAGES_MAX) {
      throw new Error(`${github} still had more releases after ${PAGES_MAX} pages`);
    }

    const answer = await request(`https://api.github.com/repos/${github}/releases?per_page=${PAGE_SIZE}&page=${page}`, { headers });

    if (!answer.ok) {
      throw new Error(`GitHub answered ${answer.status} for ${github}'s releases`);
    }

    const batch: unknown = await answer.json();

    if (!Array.isArray(batch)) {
      throw new Error(`a page of ${github}'s releases did not read as a list`);
    }

    releases.push(...(batch as Release[]));

    if (batch.length < PAGE_SIZE) {
      return releases;
    }
  }
}
