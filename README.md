# Pebble Watchface Configuration

This repo powers the settings site and Pebble app store plugin catalogue for my Pebble watchfaces ([pebble-watchfaces](https://github.com/AKlitbo/pebble-watchfaces) and [pebble-watchface-lcars](https://github.com/AKlitbo/pebble-watchface-lcars)), and maybe translations later.

## The Settings Site

[aklitbo.github.io/pebble-watchface-configuration](https://aklitbo.github.io/pebble-watchface-configuration/) runs each face's settings page in your browser (at `/gridlock/`, etc.). Build a layout on a big screen, export a backup, and import it in the Pebble app. Settings stay in your browser, with no uploads or analytics. The only outside requests are Open-Meteo place searches, and a single store lookup when you paste a store link.

Gridlock and Sidereel go live with their 3.0.0 releases. LCARS Stardate, Sketchbook Horizon, and Runtime show a **Settings Soon** card until I move them to the new settings app.

## How It Builds and Publishes

[site.yml](.github/workflows/site.yml) runs every Monday, manually from Actions, and on `face-released` dispatches when I publish a face release. Each run:

1. Builds each `live` face in [site/faces.ts](site/faces.ts) from its latest `<face>-v<version>` release tag (`paf sync --locked`, then `settings:site`). Releases from before the settings app get a **Settings Soon** card.
2. Fetches the Pebble app store plugin catalogue into `plugins.json` with [site/plugin-catalogue.ts](site/plugin-catalogue.ts).
3. Builds the home page from [site/home.ts](site/home.ts) with the pictures in [site/images](site/images) and the card fonts in [site/fonts](site/fonts).
4. Publishes `dist/` to GitHub Pages once at least one face is live.

If a face build or the store fetch fails, the run fails and the live site stays unchanged.

For face releases to trigger an immediate rebuild, I store a fine-grained token (Contents read and write on this repo only) as `CONFIGURATION_DISPATCH_TOKEN` in each face repo's Actions secrets. Without it, new releases wait for Monday. GitHub turns off scheduled workflows in a public repo after 60 days without commits, so re-enable it from the Actions tab if that happens.

## Building Locally

I run builds from WSL since each face builds with its own repo's tools:

```sh
npm ci
npm run build -- --local pebble-watchfaces=../pebble-watchfaces   # local checkout (run paf sync there first)
npm run serve                                                     # serve dist/ at http://localhost:8080/pebble-watchface-configuration/
```

Omit `--local` to build from release tags, or run `node site/plugin-catalogue.ts <file>` to fetch the plugin catalogue on its own. Checks match [ci.yml](.github/workflows/ci.yml): `npm test`, `npm run lint`, `npm run typecheck`, and `npm run format:check`.

## Licence

**Source Code:** © 2026 Andrew Klitbo (Null Syntax). I release it under the [GNU Affero General Public License v3.0 or later](LICENSE). Each face's settings page on the site is built from that face's own repository, under its own licence. The card fonts keep their own licences, listed in [NOTICES](NOTICES.md).
