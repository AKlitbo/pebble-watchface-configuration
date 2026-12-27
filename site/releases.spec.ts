/**
 * Specs for finding the release a face's page is built from.
 *
 * The site promises each page matches what wearers have installed. A wrong pick here puts a release
 * candidate, a draft, or another face's release on the site, or keeps an older page after a release, and
 * nothing else would notice.
 */
import { describe, expect, test } from 'vitest';
import { PAGES_MAX, latestReleaseTag, readReleases } from './releases.ts';
import type { Release } from './releases.ts';

/** A published release with the given tag. */
function published(tag: string): Release {
  return { tag_name: tag, draft: false, prerelease: false };
}

describe('latestReleaseTag', () => {
  /** Sorting tags as text puts 3.9.0 after 3.10.0, so the site would hold a page one release behind. */
  test('compares versions by number', () => {
    const result = latestReleaseTag([published('gridlock-v3.9.0'), published('gridlock-v3.10.0'), published('gridlock-v2.11.4')], 'gridlock');

    expect(result).toBe('gridlock-v3.10.0');
  });

  /** A draft or a pre-release is not what wearers have, and a candidate tag never makes a published release. */
  test('passes over drafts, pre-releases, and candidate tags', () => {
    const releases = [
      published('gridlock-v3.0.0'),
      { tag_name: 'gridlock-v3.1.0', draft: true, prerelease: false },
      { tag_name: 'gridlock-v3.2.0', draft: false, prerelease: true },
      published('gridlock-v3.3.0-rc.1'),
    ];

    const result = latestReleaseTag(releases, 'gridlock');

    expect(result).toBe('gridlock-v3.0.0');
  });

  /** Every face in a repo shares its release list, so a face whose name starts another's must not take its releases. */
  test('takes only the face whose folder the tag names', () => {
    const result = latestReleaseTag([published('sketchbook-horizon-v1.2.1'), published('sketchbook-v9.0.0')], 'sketchbook');

    expect(result).toBe('sketchbook-v9.0.0');
  });

  /** A face with no release yet is skipped rather than built from some other tag. */
  test('gives null when the face has no published release', () => {
    const result = latestReleaseTag([published('sidereel-v3.0.0')], 'gridlock');

    expect(result).toBeNull();
  });
});

describe('readReleases', () => {
  /** A repo past 100 releases spreads them over pages, and the newest of a face can sit on any of them. */
  test('reads every page until a short one', async () => {
    const pages = [Array.from({ length: 100 }, (_, index) => published('old-v1.0.' + index)), [published('gridlock-v3.0.0')]];
    const asked: string[] = [];
    const request = (async (url: string) => {
      asked.push(url);

      return new Response(JSON.stringify(pages[asked.length - 1]), { status: 200 });
    }) as typeof fetch;

    const result = await readReleases('owner/repo', undefined, request);

    expect([result.length, asked.length]).toEqual([101, 2]);
  });

  /** A rate limited or failed page would leave a partial list, and a partial list can pick an older release. */
  test('stops on a page GitHub refuses', async () => {
    const request = (async () => new Response('limit', { status: 403 })) as typeof fetch;

    const result = readReleases('owner/repo', undefined, request);

    await expect(result).rejects.toThrow('GitHub answered 403');
  });

  /** An error body in place of the list would read as no releases, and the face would drop to Settings Soon. */
  test('stops on a page that is not a list', async () => {
    const request = (async () => new Response(JSON.stringify({ message: 'Moved Permanently' }), { status: 200 })) as typeof fetch;

    const result = readReleases('owner/repo', undefined, request);

    await expect(result).rejects.toThrow('did not read as a list');
  });

  /** Stopping at the cap with a full page would build from part of the list, which can miss a face's newest release. */
  test('stops when the last page it reads is still full', async () => {
    const full = Array.from({ length: 100 }, (_, index) => published('old-v1.0.' + index));
    let asked = 0;
    const request = (async () => {
      asked += 1;

      return new Response(JSON.stringify(full), { status: 200 });
    }) as typeof fetch;

    const result = readReleases('owner/repo', undefined, request);

    await expect(result).rejects.toThrow('still had more releases');
    expect(asked).toBe(PAGES_MAX);
  });
});
