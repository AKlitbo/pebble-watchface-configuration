#!/usr/bin/env node
/**
 * Serves the built site the way GitHub Pages does, under the repo's path, until the process is stopped.
 *
 *   node site/serve.ts [--out <folder>] [--port <port>]
 *
 * It serves dist/ by default at http://localhost:8080/pebble-watchface-configuration/. Only this computer
 * can open it, and from WSL the Windows browser still reaches it.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** The path GitHub Pages serves this repo's site from. */
const BASE = '/pebble-watchface-configuration/';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

/** Sends one file, or a 404 when it is not there. */
function serveFile(file: string, response: http.ServerResponse): void {
  if (!fs.existsSync(file)) {
    response.writeHead(404).end('not found');
    return;
  }

  response.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(response);
}

/** Whether a file sits inside the folder, so an address with .. in it never reads past the site. */
function inside(folder: string, file: string): boolean {
  const relative = path.relative(folder, file);

  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

/** Serves the folder until the process is stopped. */
function serve(out: string, port: number): void {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');

    if (!url.pathname.startsWith(BASE)) {
      response.writeHead(302, { location: BASE }).end();
      return;
    }

    let file: string;

    try {
      file = path.join(out, decodeURIComponent(url.pathname.slice(BASE.length)));
    } catch {
      response.writeHead(400).end('bad address');
      return;
    }

    if (!inside(out, file) || !fs.existsSync(file)) {
      response.writeHead(404).end('not found');
      return;
    }

    // Pages sends a folder without its slash to the folder with it, which the pages' relative links need
    if (fs.statSync(file).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        response.writeHead(301, { location: url.pathname + '/' + url.search }).end();
        return;
      }

      serveFile(path.join(file, 'index.html'), response);
      return;
    }

    serveFile(file, response);
  });

  server.listen(port, '127.0.0.1', () => console.log(`serving ${out} at http://localhost:${port}${BASE}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const valueOf = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const port = Number(valueOf('--port') ?? 8080);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('--port takes a port number from 1 to 65535');
  }

  serve(path.resolve(valueOf('--out') ?? path.join(import.meta.dirname, '..', 'dist')), port);
}
