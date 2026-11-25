# MindMagic

A simple, beautiful mind mapping tool with a unique twist: every card lives in **both** a mind map and a kanban board, and you can switch between the two views at any time.

- **Mind map view** — smooth angled connectors, pan & zoom, drag cards anywhere, drag a card onto another to make it a child, auto-fit to screen, collapse/expand branches.
- **Kanban view** — clean lanes with drag & drop, an **Inbox** lane for cards that aren't placed yet, editable lane titles.
- **Two-way sync** — a topic added in the mind map appears in the kanban Inbox (drag it into a lane to assign it). A card added in kanban appears in the mind map as a free topic (drag it onto a topic to branch it).
- **Autosave** — every change is saved automatically. Boards are plain JSON files.

## Quick start (local)

Requires [Node.js](https://nodejs.org) 18+. No dependencies to install.

```bash
node server.js
```

Open http://localhost:3000. That's it.

Options: set `PORT` and `DATA_DIR` environment variables if you like (defaults: `3000` and `./data`).

## Run with Docker Compose (local or Hetzner VM)

```bash
docker compose up -d --build
```

Serves on port 3000 with data persisted to `./data`.

Or without compose:

```bash
docker build -t mindmagic .
docker run -d -p 3000:3000 -v mindmagic-data:/app/data mindmagic
```

## Deploy on Coolify

1. Create a new project, then **New Resource → Docker Compose** (or **Dockerfile**) and point it at this repository.
2. Coolify builds the included `Dockerfile` automatically — no build pack config needed.
3. Set the **Port** to `3000` (Preview / Ports setting).
4. Add a **persistent storage volume**: mount `/app/data` in the container to a storage volume (Resource → Storage → Add). This is what keeps your boards between deploys.
5. Deploy. Coolify's health check uses the built-in `/api/health` endpoint.

For HTTPS/domain, enable the domain field in Coolify — it proxies a Let's Encrypt certificate automatically.

## Data & backups

Boards are stored as one JSON file each in `DATA_DIR` (default `./data`, or `/app/data` in the container). Back up the folder and you've backed up everything.

## Keyboard shortcuts (mind map)

| Key | Action |
| --- | --- |
| Double-click canvas | New topic |
| Double-click card | Edit text |
| Tab | Add child |
| Enter | Add sibling |
| Del / Backspace | Delete card (children move up) |
| E | Toggle epic on card |
| N | Notes, checklist & due date for card |
| F | Auto-fit map to screen |
| +/- / 0 | Zoom in / out / reset |
| Mouse wheel | Zoom at cursor |
| Drag background | Pan |
| Drag card onto card | Make child |
| Ctrl+K or / | Search all cards |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Esc | Deselect / cancel edit |

Hover the **?** button (top right) for the full shortcut & gesture cheat sheet.

## More features

- **Cards claim their space** — new children go below the last child on the side their branch grows (the central card balances left/right like MindManager). When a card is added, grows while you type, or a branch is expanded, the branches around it are stacked so nothing overlaps: neighbouring branches move down as a whole and never interleave, and free topics move out of the way. Cards only ever move down, and cards you drag stay exactly where you drop them.
- **Tidy** — the Tidy button in the mind map toolbar lays the whole map out neatly (branches keep their side and order, parents centred on their children). Ctrl+Z undoes it.
- **Notes, checklists & due dates** — every card has a details panel: open it with the notes button in the quick toolbar or `N` (mind map), or by clicking a card (kanban). Write notes, start a line with `[ ]` for a checklist item (Enter continues the list, tick items in the panel), set a due date (Today / Tomorrow / In a week shortcuts). Cards show a due chip (amber today, red overdue), checklist progress and a note icon (hover to preview). Changes save as you type; Esc closes; Ctrl+Z after closing undoes the whole edit. Search (Ctrl+K) also finds text in notes, and Word, Excel, Markdown and FreeMind exports include notes and due dates.
- **Undo / redo** for every structural change (cards, lanes, colors, moves)
- **Epics** — select a topic in the mind map and press `E` (or the flag button): it becomes an epic. In kanban it renders as a colored banner, all its subtask cards carry a clickable chip that jumps back to the epic, and each epic has a + button to add subtasks directly into its lane.
- **Search palette** — Ctrl+K, type, Enter: jumps to the card in the mind map and flash-highlights it
- **Colour schemes** — the palette button (top right) picks a scheme per board: Classic, Ocean, Forest, Sunset, Pastel, Vivid or Graphite. It recolours branches, cards, the accent and surfaces in both the mind map and kanban, works with light and dark mode, and carries into exports. Cards keep their original colour slot, so switching back restores the original look.
- **Card colors** — the droplet in the quick toolbar opens a palette; pick a color for the card and its branch (sub-branches with their own color keep it). Kanban bars and connectors recolor too, and it can be undone
- **Collapse all / expand all** — the double-chevron button
- **Duplicate / Export / Import** — the board menu has **Duplicate** and **Import**; **Export…** opens a dialog with a **Mind map / Kanban** switch (defaults to the view you are in). Every format is laid out for the chosen view:

  | Format | From mind map | From kanban |
  | --- | --- | --- |
  | **Word (.docx)** | MindManager-style: central card as title, main branches as Heading 1 clockwise from 12 o'clock, subtopics as Heading 2, 3 … top to bottom | Board name as title, lanes as Heading 1, cards as Heading 2 with their epic noted |
  | **PDF** | Printable vector map with connectors | Printable board with every lane |
  | **Excel (.xlsx)** | Numbered topic outline (1, 1.1, 1.1.1 …) with level, parent, epic, lane | Board grid (a column per lane), card list and lane totals |
  | **Draw.io (.drawio)** | Editable map with colors and angled connectors | Editable diagram with a swimlane per lane |
  | **FreeMind (.mm)** | Mind map, branches kept on their left/right side, collapses preserved | Board as a map: lanes branch into cards |
  | **Markdown (.md)** | Nested outline in map order | A section per lane with its cards |
  | **JSON (.json)** | Full board backup, re-importable — same in both views | ← same |

  PDF opens the print dialog — choose "Save as PDF". Kanban exports get a `-kanban` suffix in the file name.

In text fields: `Enter` saves, `Shift+Enter` for a new line.

## API

| Method | Route | Description |
| --- | --- | --- |
| GET | `/api/boards` | List boards |
| POST | `/api/boards` | Create board |
| GET | `/api/boards/:id` | Get board |
| PUT | `/api/boards/:id` | Save board |
| DELETE | `/api/boards/:id` | Delete board |
| GET | `/api/health` | Health check |
