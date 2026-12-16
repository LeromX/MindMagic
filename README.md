# 🧠 MindMagic

A beautiful **mindmap ⇄ kanban** planner where every node lives in *both* worlds.
Sketch ideas as a mindmap, then flip to kanban and start executing — nodes keep their
identity, and positions carry over between the two views.

Zero dependencies. No build step. No account. Your data stays in your browser
(localStorage), with JSON export/import for backups and sharing.

![views](https://img.shields.io/badge/views-mindmap%20%2B%20kanban-8b5cf6)
![deps](https://img.shields.io/badge/dependencies-0-10b981)

---

## ✨ Features

### Dual view, one graph
- **Mindmap view** — free-form canvas with pan, zoom (wheel / buttons), bezier connections,
  branch collapsing, and an ✨ auto-arrange tree layout.
- **Kanban view** — columns you can add, rename, delete, and mark as *done-columns*
  (they drive the progress bar).
- **Shared nodes** — a node created in the mindmap carries over to kanban and vice-versa.
  Cards show a `⇄ synced / partial` badge telling you whether the item has a position
  in *both* views.
- **Position trays** — anything missing a position lands in a side tray:
  - no mindmap position → drag it from the tray onto the canvas to assign `(x, y)`
  - no kanban column → drag it into a column to assign a slot
  - drop a card back into the *Unassigned* tray to clear its slot

### Productivity
- 🔍 Live search with match highlighting (matches ancestors too)
- 🏷 Tags, 🔴🟡🟢 priorities, 📅 due dates with overdue highlighting, 📝 notes
- 🎨 Per-node colors
- 🌳 Collapse/expand branches, add-child shortcut on every node
- ⧉ Duplicate nodes & maps, rich right-click context menus
- 📊 Progress bar (cards in done-columns ÷ total)
- 💾 Autosave to localStorage, export a single map or everything, JSON import
- 🌗 Dark & light themes
- ⌨️ Full keyboard shortcuts (press `?` in the app)

### Keyboard shortcuts
| Key | Action |
|---|---|
| `N` | New node (mindmap) / new card (kanban) |
| `V` | Switch mindmap ⇄ kanban |
| `/` | Focus search · `Esc` clear/close |
| `+` `−` `0` | Zoom in / out / reset |
| `F` | Fit mindmap to screen |
| `L` | Auto-arrange mindmap |
| `Del` | Delete selected node |
| `?` | Help |

---

## 🚀 Run it locally (3 options)

### 1. Just open the file (simplest)
Everything is static — double-click `index.html` or drag it into a browser. Done.

### 2. Node server (recommended for daily use)
```bash
node server.js          # → http://localhost:3000
PORT=8080 node server.js
```
or, if you have npm:
```bash
npm start
```
No `npm install` needed — the server has zero dependencies.

### 3. Docker
```bash
docker build -t mindmagic .
docker run -d -p 3000:3000 mindmagic
```

## 🌐 Host it on a server
Because it's a static app, anywhere that serves files works:

- **Any static host** — upload the folder to nginx, Caddy, GitHub Pages, Netlify,
  Vercel, Cloudflare Pages…
- **Quick LAN share** — `node server.js` binds `0.0.0.0`, so anyone on your network
  can open `http://<your-ip>:3000`.
- **Behind auth** — put it behind nginx basic-auth / your SSO proxy for team use.

> **Note on data:** each browser stores its maps in its own localStorage. Use
> **⋯ → Export everything** to back up or move data between machines, and
> **⋯ → Import** to restore.

---

## 📁 Project layout
```
index.html   app shell (sidebar, topbar, both views, modals)
styles.css   all styling — themes, animations, glassmorphism
app.js       state, rendering, drag & drop, shortcuts (~1100 lines, no deps)
server.js    optional zero-dependency static file server
Dockerfile   optional container
```

## 🧠 Data model (for tinkerers)
```jsonc
// a node — the heart of the app
{
  "id": "x8f2…",
  "title": "Build API",
  "notes": "…", "color": "#3b82f6",
  "parentId": "root-id",          // mindmap hierarchy
  "mind":  { "x": 720, "y": 290 }, // mindmap position — null ⇒ tray
  "kanban": { "col": "col-id", "order": 0 }, // kanban slot — null ⇒ tray
  "priority": "high", "due": "2026-12-20", "tags": ["backend"],
  "collapsed": false
}
```

MIT licensed. Enjoy your maps! 🗺️