import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const HISCORE_MODES = {
  ironman: 'hiscore_oldschool_ironman',
  hardcore: 'hiscore_oldschool_hardcore_ironman',
  ultimate: 'hiscore_oldschool_ultimate',
  main: 'hiscore_oldschool',
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  // Proxy official Jagex Hiscores JSON so local dev avoids browser CORS blocks
  if (url.pathname === '/api/hiscores') {
    const player = (url.searchParams.get('player') || '').trim();
    const mode = HISCORE_MODES[url.searchParams.get('mode')] || HISCORE_MODES.ironman;
    if (!player) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing player parameter' }));
      return;
    }
    try {
      const upstream = `https://secure.runescape.com/m=${mode}/index_lite.json?player=${encodeURIComponent(player)}`;
      const upstreamRes = await fetch(upstream, {
        headers: { 'User-Agent': 'IronmanCompanionMVP/0.1' },
      });
      if (!upstreamRes.ok) {
        res.writeHead(upstreamRes.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Jagex Hiscores returned ${upstreamRes.status}` }));
        return;
      }
      const body = await upstreamRes.text();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(body);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: String(err.message || err) }));
    }
    return;
  }

  // Static files
  let relPath = url.pathname === '/' ? '/index.html' : url.pathname;
  const resolved = path.resolve(__dirname, '.' + relPath);
  if (!resolved.startsWith(__dirname)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Ironman Companion running at http://localhost:${PORT}`);
});
