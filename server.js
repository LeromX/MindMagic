const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');

fs.mkdirSync(DATA_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json'
};

function uid(prefix) {
  return prefix + '_' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

function send(res, code, body, type) {
  res.writeHead(code, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function nullableNum(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const DEFAULT_COLUMNS = [
  { id: 'c_todo', title: 'To do' },
  { id: 'c_doing', title: 'In progress' },
  { id: 'c_done', title: 'Done' }
];

function normalizeBoard(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const b = {};
  b.id = typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 60) : uid('b');
  b.name = String(raw.name || 'Untitled map').slice(0, 120);
  b.view = raw.view === 'kanban' ? 'kanban' : 'mindmap';
  b.scheme = typeof raw.scheme === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.scheme) ? raw.scheme : 'classic';
  b.createdAt = num(raw.createdAt, Date.now());
  b.updatedAt = Date.now();
  const cols = Array.isArray(raw.columns) ? raw.columns : DEFAULT_COLUMNS;
  b.columns = cols.slice(0, 32).map((c) => ({
    id: String((c && c.id) || uid('c')).slice(0, 60),
    title: String((c && c.title) || 'Untitled lane').slice(0, 80)
  }));
  const colIds = new Set(b.columns.map((c) => c.id));
  const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
  b.nodes = nodes.slice(0, 5000).map((n) => {
    const node = {
      id: String((n && n.id) || uid('n')).slice(0, 60),
      text: String((n && n.text) || '').slice(0, 2000),
      parent: n && n.parent ? String(n.parent).slice(0, 60) : null,
      x: nodes.length ? nullableNum(n && n.x) : null,
      y: nullableNum(n && n.y),
      hue: clamp(num(n && n.hue, 220), 0, 360),
      collapsed: !!(n && n.collapsed),
      epic: !!(n && n.epic),
      column: n && n.column && colIds.has(String(n.column).slice(0, 60))
        ? String(n.column).slice(0, 60)
        : null,
      order: num(n && n.order, 0),
      note: n && typeof n.note === 'string' ? n.note.slice(0, 20000) : '',
      due: n && typeof n.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(n.due) ? n.due : null
    };
    return node;
  });
  const ids = new Set(b.nodes.map((n) => n.id));
  for (const n of b.nodes) {
    if (n.parent && !ids.has(n.parent)) n.parent = null;
  }
  return b;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function boardFile(id) {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return null;
  const fp = path.join(DATA_DIR, id + '.json');
  if (!fp.startsWith(DATA_DIR)) return null;
  return fp;
}

function writeBoard(board) {
  fs.writeFileSync(boardFile(board.id), JSON.stringify(board, null, 1));
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/api/health') {
    return send(res, 200, { ok: true, ts: Date.now() });
  }

  if (req.method === 'GET' && pathname === '/api/boards') {
    const files = fs.readdirSync(DATA_DIR).filter((f) => f.startsWith('b_') && f.endsWith('.json'));
    const list = [];
    for (const f of files) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
        list.push({ id: raw.id, name: raw.name || 'Untitled map', updatedAt: raw.updatedAt || 0 });
      } catch (_) {}
    }
    list.sort((a, b) => b.updatedAt - a.updatedAt);
    return send(res, 200, list);
  }

  if (req.method === 'POST' && pathname === '/api/boards') {
    let raw = {};
    try {
      const buf = await readBody(req, 5 * 1024 * 1024);
      raw = buf.length ? JSON.parse(buf.toString('utf8')) : {};
    } catch (e) {
      return send(res, 400, { error: 'Invalid JSON body' });
    }
    if (typeof raw.id !== 'string' || !raw.id) delete raw.id;
    const board = normalizeBoard(raw);
    if (!board) return send(res, 400, { error: 'Invalid board' });
    writeBoard(board);
    return send(res, 201, board);
  }

  const m = /^\/api\/boards\/([A-Za-z0-9_-]+)$/.exec(pathname);
  if (m) {
    const id = m[1];
    const file = boardFile(id);
    if (!file) return send(res, 400, { error: 'Bad board id' });

    if (req.method === 'GET') {
      try {
        const board = JSON.parse(fs.readFileSync(file, 'utf8'));
        return send(res, 200, board);
      } catch (_) {
        return send(res, 404, { error: 'Board not found' });
      }
    }

    if (req.method === 'PUT') {
      let raw;
      try {
        const buf = await readBody(req, 10 * 1024 * 1024);
        raw = JSON.parse(buf.toString('utf8'));
      } catch (_) {
        return send(res, 400, { error: 'Invalid JSON body' });
      }
      raw.id = id;
      const board = normalizeBoard(raw);
      if (!board) return send(res, 400, { error: 'Invalid board' });
      writeBoard(board);
      return send(res, 200, { ok: true, updatedAt: board.updatedAt });
    }

    if (req.method === 'DELETE') {
      try {
        fs.unlinkSync(file);
      } catch (_) {}
      return send(res, 200, { ok: true });
    }
  }

  return send(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, pathname) {
  let p;
  try {
    p = decodeURIComponent(pathname);
  } catch (_) {
    return send(res, 400, 'Bad request', 'text/plain');
  }
  if (p === '/') p = '/index.html';
  const fp = path.normalize(path.join(PUBLIC_DIR, p));
  if (!fp.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(fp, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    const type = MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://localhost');
  const pathname = u.pathname;
  try {
    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
    } else {
      serveStatic(req, res, pathname);
    }
  } catch (err) {
    send(res, 500, { error: 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`MindMagic is running  ->  http://localhost:${PORT}`);
  console.log(`Data folder: ${DATA_DIR}`);
});
