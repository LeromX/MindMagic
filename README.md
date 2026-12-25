# 🧠 MindMagic

A beautiful **mindmap ⇄ kanban** planner where every node lives in *both* worlds.
Sketch ideas as a mindmap, then flip to kanban and start executing — nodes keep their
identity, and positions carry over between the two views.

**Repo:** [github.com/LeromX/MindMagic](https://github.com/LeromX/MindMagic) · **Run locally:** click the 📦 *Run locally* button in the app sidebar to download a ready-to-run zip.

Zero dependencies. No build step. No account. Your data stays in your browser
(localStorage), in a **workspace file you own** (Ctrl+S), or as JSON — plus
one-click exports to **Word, Excel, PDF, PNG & Markdown**.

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
  - **drag a tray card straight onto a node** → it becomes a *child* of that node (instant connect)
  - no kanban column → drag it into a column to assign a slot
  - drop a card back into the *Unassigned* tray to clear its slot

### 🖱 Pan & select
- **Right-drag** pans the canvas (one finger on touch); a plain right-click still opens the menu.
- **Left-drag on the background** draws a box that selects nodes. Drag one of them to move them all,
  or press `Del` to delete them.

### 🌿 Rewire by dragging
- **Pull apart** — drag a node away from its parent; the line reddens, then snaps. Release to detach.
- **Pull close** — stop (or release) next to another node to connect as its child. If several are in
  reach, the one nearest the pointer wins. Nothing connects while you are moving.
- **Place it** — once connected, keep dragging to put it where you want it; the connection holds until
  you pull the two apart again.
- **Switch parent directly** — drag an attached node onto another node and stop or release there.
- **Groups** — selected nodes detach and connect together; connections inside the group are kept.
- Sub-nodes travel along when a branch is detached or reconnected.
- Hold **Shift** to move a node any distance without changing connections; **Esc** cancels the drag.

### 🔗 Quick connect
- **Drag the 🔗 handle** from any node onto any other node — they get a dashed
  cross-link (link twice to unlink). Works between nodes that were never related.
- **Drop tray cards onto nodes** to parent them instantly (perfect for cards born in kanban).
- Right-click a node while another is selected → *Link with / Unlink from* that node.
- Manage or remove links right in the node editor.

### 💾 Save & load your work
- **Autosave** to localStorage on every change.
- **Ctrl+S** — bind a workspace *file* (Chrome/Edge) and MindMagic keeps saving to it
  automatically; the handle is remembered between visits. Firefox/Safari fall back
  to downloading `mindmagic-workspace.json`.
- **Ctrl+O** — open a workspace file (replaces the current maps, undoable with Ctrl+Z).
- **⋯ → Export map / Export everything** as JSON, **⬆ Import** to merge maps back in.

### 📤 Export anywhere
| Format | What you get |
|---|---|
| **Word (.docx)** | Your mindmap rendered as an image — first branch at **1 o'clock, moving clockwise** — plus the full tree as **headlines & sub-headlines** (root = H1, children = H2, …), notes, metadata and a board section. |
| **PDF** | Same radial mindmap as a vector page per root + a paginated headline outline + board listing. |
| **Excel (.xlsx)** | Three sheets: *Mindmap outline* (tree), *Tasks* (every card with column/priority/due/tags), *Columns*. |
| **PNG** | The radial mindmap as a crisp 2× image. |
| **Markdown** | `#`-heading tree with metadata, notes as quotes, board as task lists. |

### Productivity
- ↩️ **Undo / redo** (Ctrl+Z / Ctrl+Y) across every change
- 📋 **Copy & paste nodes** (Ctrl+C / Ctrl+V), paste into the mindmap or kanban
- ＋ **Bulk add** — paste a whole list of titles, each line becomes a node (right-click canvas → *Add multiple nodes…*, or Ctrl+Enter)
- 🔍 Live search with match highlighting — **press Enter to jump** between matches (centers the camera / scrolls the card)
- 🔀 **Quick filters** — overdue, high priority, due today/this week, has notes, unplaced
- 🏷 Tags, 🔴🟡🟢 priorities, 📅 due dates with overdue highlighting, 📝 notes
- 🎨 Per-node colors
- 🌳 Collapse/expand branches, **collapse/expand all** (right-click canvas), add-child shortcut on every node
- ⧉ Duplicate nodes & maps, rich right-click context menus (also on the canvas background)
- 📊 Progress bar (cards in done-columns ÷ total)
- 🌗 Dark & light themes
- ⌨️ Full keyboard shortcuts (press `?` in the app)

### Keyboard shortcuts
| Key | Action |
|---|---|
| `N` | New node (mindmap) / new card (kanban) |
| `V` | Switch mindmap ⇄ kanban |
| `/` | Focus search · `Enter` jump to next match (`Shift+Enter` = back) |
| `+` `−` `0` | Zoom in / out / reset |
| `F` | Fit mindmap to screen |
| `L` | Auto-arrange mindmap |
| `Del` | Delete selected node(s) |
| `Ctrl+S` | Save to your workspace file (or Save as…) |
| `Ctrl+O` | Open a workspace file |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+C` / `Ctrl+V` | Copy / paste selected node |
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

> **Note on data:** each browser stores its maps in its own localStorage. For a
> portable, autosaving setup press **Ctrl+S** once to bind a workspace file
> (Chrome/Edge); use **⋯ → Export everything** / **⬆ Import** to move data
> between machines or browsers.

---

## 📁 Project layout
```
index.html    app shell (sidebar, topbar, both views, modals)
styles.css    all styling — themes, animations, glassmorphism
app.js        state, rendering, drag & drop, links, shortcuts (~2000 lines, no deps)
exporters.js  pure export engines — radial layout, ZIP, DOCX, XLSX, PDF (no deps)
server.js     optional zero-dependency static file server
Dockerfile    optional container
```

## 🧠 Data model (for tinkerers)
```jsonc
// a node — the heart of the app
{
  "id": "x8f2…",
  "title": "Build API",
  "notes": "…", "color": "#3b82f6",
  "parentId": "root-id",          // mindmap hierarchy
  "links": ["other-node-id"],     // optional cross-links (dashed edges)
  "mind":  { "x": 720, "y": 290 }, // mindmap position — null ⇒ tray
  "kanban": { "col": "col-id", "order": 0 }, // kanban slot — null ⇒ tray
  "priority": "high", "due": "2026-12-20", "tags": ["backend"],
  "collapsed": false
}
```

## 🧪 Export internals (for tinkerers)
`exporters.js` is dependency-free and DOM-free (except the canvas painter in
`app.js`): a minimal ZIP writer (stored entries + CRC-32), WordprocessingML,
SpreadsheetML and a raw PDF writer. Mindmap exports use a radial layout where
the first branch sits at **1 o'clock (−60°)** and branches proceed **clockwise**;
in Word/PDF the tree is mirrored as headings/sub-headlines by depth.

MIT licensed. Enjoy your maps! 🗺️