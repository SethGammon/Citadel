#!/usr/bin/env node

'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const args = process.argv.slice(2);
if (args.includes('--background')) {
  const childArgs = args.filter((arg) => arg !== '--background');
  const child = spawn(process.execPath, [__filename, ...childArgs], {
    cwd: process.cwd(), detached: true, stdio: 'ignore', windowsHide: true,
  });
  process.stdout.write(`${child.pid}\n`);
  child.unref();
  process.exit(0);
}
function value(flag, fallback) {
  const index = args.indexOf(flag);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
}

const root = fs.realpathSync(path.resolve(value('--root', 'docs')));
const port = Number(value('--port', '4191'));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new TypeError('Invalid preview port');
const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.webm': 'video/webm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

function insideRoot(filename) {
  const relative = path.relative(root, filename);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function fileInRoot(relative) {
  const filename = path.resolve(root, relative);
  if (!insideRoot(filename)) return null;
  const stat = fs.lstatSync(filename, { throwIfNoEntry: false });
  if (!stat?.isFile()) return null;
  const real = fs.realpathSync(filename);
  return insideRoot(real) ? real : null;
}

const server = http.createServer((request, response) => {
  let target;
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/Citadel') {
      response.writeHead(302, { location: '/Citadel/' + url.search }).end();
      return;
    }
    const relative = decodeURIComponent(url.pathname).replace(/^\/(?:Citadel\/)?/, '');
    target = fileInRoot(relative || 'index.html');
  } catch {
    response.writeHead(400).end('bad request');
    return;
  }
  const file = target || fileInRoot('404.html');
  if (!file) { response.writeHead(404).end('not found'); return; }
  response.writeHead(target ? 200 : 404, {
    'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  fs.createReadStream(file).on('error', () => response.destroy()).pipe(response);
});

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`Citadel site preview: http://127.0.0.1:${port}\n`);
});
