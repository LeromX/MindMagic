'use strict';

const EXPORT_BASE = () => (S.board.name || 'board').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'board';

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

function downloadText(text, filename, mime) {
  downloadBlob(new Blob([text], { type: mime || 'text/plain;charset=utf-8' }), filename);
}

function xmlEsc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\n/g, '&#10;');
}

function attrEsc(s) {
  return xmlEsc(s);
}

function hslToHex(h, s, l) {
  // Exports follow the board's colour scheme too.
  ({ h, s, l } = schemeColor(h, s, l));
  s /= 100;
  l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return '#' + f(0) + f(8) + f(4);
}

function wrapWords(text, maxChars) {
  const out = [];
  for (const para of String(text || ' ').split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (t.length > maxChars && line) {
        out.push(line);
        line = w;
      } else {
        line = t;
      }
    }
    out.push(line);
  }
  return out.length ? out : [' '];
}

const WIRE_STYLES = 'edgeStyle=orthogonalEdgeStyle;rounded=1;arcSize=10;strokeWidth=2;endArrow=none;';

function exportDrawio(view) {
  if (view === 'kanban') exportDrawioKanban();
  else exportDrawioMap();
}

function exportDrawioKanban() {
  const LANE_W = 260, CARD_W = 228, GAP = 10, HEAD = 34, X0 = 40, Y0 = 40;
  const cells = [];
  let i = 0;
  let laneNo = 0;
  for (const l of kanbanLanes()) {
    const laneId = 'lane_' + laneNo;
    const children = [];
    let y = HEAD + 12;
    for (const n of l.cards) {
      const ep = epicLabel(n);
      const lines = wrapWords(n.text || ' ', 30);
      const h = lines.length * 18 + 22 + (ep ? 16 : 0);
      const value = (ep ? `<font style="font-size:9px;color:${hslToHex(n.hue, 55, 40)}"><b>${xmlEsc(ep.toUpperCase())}</b></font><br>` : '') + xmlEsc(n.text || ' ').replace(/&#10;/g, '<br>');
      const fill = n.epic ? hslToHex(n.hue, 70, 93) : '#ffffff';
      const stroke = n.epic ? hslToHex(n.hue, 52, 52) : '#d9deea';
      children.push(
        `<mxCell id="card_${i++}" value="${attrEsc(value)}" style="rounded=1;whiteSpace=wrap;html=1;align=left;spacingLeft=10;spacingRight=8;fillColor=${fill};strokeColor=${stroke};arcSize=10;fontSize=12;fontColor=#1b2333;" vertex="1" parent="${laneId}"><mxGeometry x="${(LANE_W - CARD_W) / 2}" y="${y}" width="${CARD_W}" height="${h}" as="geometry"/></mxCell>`
      );
      y += h + GAP;
    }
    const laneH = Math.max(y + 6, 160);
    const head = hslToHex(l.id ? 220 : 20, 55, 55);
    cells.push(
      `<mxCell id="${laneId}" value="${attrEsc(`${l.title} (${l.cards.length})`)}" style="swimlane;startSize=${HEAD};rounded=1;arcSize=6;html=1;whiteSpace=wrap;fillColor=#eef1f8;swimlaneFillColor=#f4f6fb;strokeColor=#d9deea;fontStyle=1;fontSize=13;fontColor=#1b2333;swimlaneLine=0;" vertex="1" parent="1"><mxGeometry x="${X0 + laneNo * (LANE_W + 24)}" y="${Y0}" width="${LANE_W}" height="${laneH}" as="geometry"/></mxCell>`,
      `<mxCell id="${laneId}_bar" style="rounded=1;fillColor=${head};strokeColor=none;" vertex="1" parent="${laneId}"><mxGeometry x="12" y="${HEAD - 4}" width="${LANE_W - 24}" height="3" as="geometry"/></mxCell>`,
      ...children
    );
    laneNo++;
  }
  const xml = `<mxfile host="MindMagic" modified="${new Date().toISOString()}" agent="MindMagic"><diagram id="mm1" name="${attrEsc(S.board.name)} — kanban"><mxGraphModel dx="1200" dy="900" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="826" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
  downloadText(xml, EXPORT_BASE() + '-kanban.drawio', 'application/xml');
}

function exportDrawioMap() {
  const nodes = S.board.nodes;
  const dims = new Map();
  for (const n of nodes) {
    const lines = wrapWords(n.text, n.parent === null ? 20 : 16);
    const fs = n.parent === null ? 15 : 13;
    const maxLen = lines.reduce((m, l) => Math.max(m, l.length), 4);
    dims.set(n.id, {
      w: clamp(maxLen * fs * 0.58 + 36, n.parent === null ? 110 : 80, n.parent === null ? 280 : 240),
      h: lines.length * 19 + 22
    });
  }
  let minX = 0, minY = 0;
  for (const n of nodes) {
    if (n.x != null) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
    }
  }
  let maxX = minX + 800;
  for (const [id, d] of dims) {
    const n = node(id);
    if (n && n.x != null) maxX = Math.max(maxX, n.x + d.w);
  }
  let xp = maxX + 60;
  const cells = [];
  let ei = 0;
  let edgeId = 0;
  for (const n of nodes) {
    const d = dims.get(n.id);
    const isRoot = n.parent === null;
    let x, y;
    if (n.x != null) {
      x = Math.round(n.x - minX + 80);
      y = Math.round(n.y - minY + 80);
    } else {
      x = Math.round(xp);
      y = 80 + (ei % 8) * 90;
      ei++;
      if (ei % 8 === 0) xp += 240;
    }
    const fill = hslToHex(n.hue, 70, isRoot ? 94 : 92);
    const stroke = hslToHex(n.hue, 52, 52);
    cells.push(
      `<mxCell id="${attrEsc(n.id)}" value="${attrEsc(n.text || ' ')}" style="rounded=1;whiteSpace=wrap;html=1;fillColor=${fill};strokeColor=${stroke};strokeWidth=2;arcSize=14;fontSize=${isRoot ? 15 : 13};fontStyle=${n.epic || isRoot ? 1 : 0};fontColor=#1b2333;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${Math.round(d.w)}" height="${Math.round(d.h)}" as="geometry"/></mxCell>`
    );
    if (n.parent) {
      const stroke2 = hslToHex(n.hue, 52, 52);
      cells.push(
        `<mxCell id="edge_${edgeId++}" style="${WIRE_STYLES}strokeColor=${stroke2};" edge="1" parent="1" source="${attrEsc(n.parent)}" target="${attrEsc(n.id)}"><mxGeometry relative="1" as="geometry"/></mxCell>`
      );
    }
  }
  const xml = `<mxfile host="MindMagic" modified="${new Date().toISOString()}" agent="MindMagic"><diagram id="mm1" name="${attrEsc(S.board.name)}"><mxGraphModel dx="1200" dy="900" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="826" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`;
  downloadText(xml, EXPORT_BASE() + '.drawio', 'application/xml');
}

/* ---------- Shared sources: mind map outline & kanban lanes ---------- */

// MindManager order: central topic first, main topics clockwise from 12 o'clock,
// subtopics top to bottom, floating topics (other roots) last as extra main topics.
// Returns [{ level, node, side }]; level 0 is the central topic, side is set on level 1.
function mapOutline() {
  const byParent = new Map();
  for (const n of S.board.nodes) {
    const key = n.parent || null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(n);
  }
  const center = (n) => {
    const sz = S.sizes.get(n.id) || { w: 160, h: 44 };
    return { x: n.x + sz.w / 2, y: n.y + sz.h / 2 };
  };
  const placed = (n) => n.x != null && n.y != null;
  const subtreeSize = (id, seen = new Set()) => {
    if (seen.has(id)) return 0;
    seen.add(id);
    return (byParent.get(id) || []).reduce((s, k) => s + 1 + subtreeSize(k.id, seen), 0);
  };
  const roots = byParent.get(null) || [];
  if (!roots.length) return [];
  // The central card is the root with the largest branch (the first one wins ties).
  const central = roots.reduce((best, r) => (subtreeSize(r.id) > subtreeSize(best.id) ? r : best), roots[0]);
  const cc = placed(central) ? center(central) : null;

  const sortKids = (parent, kids, clockwise) => {
    const idx = new Map(kids.map((k, i) => [k.id, i]));
    const pc = placed(parent) ? center(parent) : null;
    const key = (k) => {
      if (!placed(k)) return Infinity;
      const c = center(k);
      if (!clockwise || !pc) return c.y;
      const a = Math.atan2(c.x - pc.x, -(c.y - pc.y)); // 0 = north, grows clockwise on screen
      return a < 0 ? a + 2 * Math.PI : a;
    };
    return [...kids].sort((a, b) => key(a) - key(b) || idx.get(a.id) - idx.get(b.id));
  };
  const sideOf = (n) => (cc && placed(n) && center(n).x < cc.x ? 'left' : 'right');

  const out = [{ level: 0, node: central }];
  const seen = new Set([central.id]);
  const walk = (parent, level) => {
    const kids = (byParent.get(parent.id) || []).filter((k) => !seen.has(k.id));
    for (const k of sortKids(parent, kids, level === 1)) {
      seen.add(k.id);
      out.push({ level, node: k, side: level === 1 ? sideOf(k) : undefined });
      walk(k, level + 1);
    }
  };
  walk(central, 1);
  for (const r of roots) {
    if (r === central || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ level: 1, node: r, side: sideOf(r) });
    walk(r, 2);
  }
  return out;
}

// Lanes as the kanban view shows them; the Inbox is left out when it is empty.
function kanbanLanes() {
  const lanes = [{ id: null, title: 'Inbox' }, ...S.board.columns].map((c) => ({ id: c.id, title: c.title, cards: cardsFor(c.id) }));
  return lanes.filter((l) => l.id !== null || l.cards.length);
}

function epicLabel(n) {
  if (n.epic) return 'Epic';
  const ep = topEpicOf(n);
  return ep ? 'Epic: ' + (ep.text || 'Epic') : '';
}

const oneLine = (s) => String(s || '').replace(/\s*\n\s*/g, ' ').trim();

// A card's due date and note as plain text lines; checklist lines become ☐ / ☑ items.
function noteLines(n) {
  const out = [];
  if (n.due) out.push('Due: ' + n.due);
  const note = String(n.note || '').replace(/\s+$/, '');
  if (note) {
    for (const line of note.split('\n')) {
      const m = /^\s*(?:[-*]\s*)?\[( |x|X)\]\s?(.*)$/.exec(line);
      out.push(m ? (m[1] === ' ' ? '☐ ' : '☑ ') + m[2] : line);
    }
  }
  return out;
}

/* ---------- FreeMind (.mm) ---------- */

function freemindXml(items) {
  // items: [{ level, text, side?, folded?, epic? }] in document order; level 0 is the single root.
  let xml = '';
  const open = [];
  items.forEach((it, i) => {
    const next = items[i + 1];
    const hasKids = !!next && next.level > it.level;
    const attrs = ` TEXT="${attrEsc(it.text || '')}"` + (it.epic ? ' STYLE="fork"' : '') + (it.side ? ` POSITION="${it.side}"` : '') + (it.folded && hasKids ? ' FOLDED="true"' : '');
    const note = it.note && it.note.length ? `<richcontent TYPE="NOTE"><html><head/><body>${it.note.map((l) => `<p>${xmlEsc(l) || '&#160;'}</p>`).join('')}</body></html></richcontent>` : '';
    if (hasKids) {
      xml += `<node${attrs}>${note}`;
      open.push(it.level);
    } else {
      xml += note ? `<node${attrs}>${note}</node>` : `<node${attrs}/>`;
    }
    const nl = next ? next.level : -1;
    while (open.length && open[open.length - 1] >= nl) {
      xml += '</node>';
      open.pop();
    }
  });
  return `<map version="1.0.1">${xml}</map>`;
}

function exportFreemind(view) {
  let items;
  if (view === 'kanban') {
    items = [{ level: 0, text: S.board.name }];
    for (const l of kanbanLanes()) {
      items.push({ level: 1, text: l.title, side: 'right' });
      for (const n of l.cards) items.push({ level: 2, text: n.text, epic: n.epic, note: noteLines(n) });
    }
  } else {
    items = mapOutline().map((it) => ({ level: it.level, text: it.node.text, side: it.side, folded: it.node.collapsed, epic: it.node.epic, note: noteLines(it.node) }));
  }
  downloadText(freemindXml(items), EXPORT_BASE() + (view === 'kanban' ? '-kanban' : '') + '.mm', 'application/xml');
}

/* ---------- Markdown (.md) ---------- */

// Checklist items stay Markdown task items; other note lines become quoted text.
function mdNoteLine(l) {
  if (l.startsWith('☐ ')) return '- [ ] ' + l.slice(2);
  if (l.startsWith('☑ ')) return '- [x] ' + l.slice(2);
  return '> ' + l;
}

function exportMarkdown(view) {
  const lines = [];
  if (view === 'kanban') {
    lines.push('# ' + S.board.name, '');
    for (const l of kanbanLanes()) {
      lines.push(`## ${l.title} (${l.cards.length})`, '');
      if (!l.cards.length) lines.push('_No cards_');
      for (const n of l.cards) {
        const ep = epicLabel(n);
        lines.push(`- ${oneLine(n.text) || '(empty)'}${ep ? `  _(${ep})_` : ''}`);
        for (const l of noteLines(n)) lines.push('  ' + mdNoteLine(l));
      }
      lines.push('');
    }
  } else {
    for (const it of mapOutline()) {
      const text = oneLine(it.node.text) || '(empty)';
      if (it.level === 0) lines.push('# ' + text, '');
      else lines.push(`${'  '.repeat(it.level - 1)}- ${text}${it.node.epic ? '  _(epic)_' : ''}`);
      const pad = it.level === 0 ? '' : '  '.repeat(it.level);
      for (const l of noteLines(it.node)) lines.push(pad + mdNoteLine(l));
      if (it.level === 0 && noteLines(it.node).length) lines.push('');
    }
    lines.push('');
  }
  downloadText(lines.join('\n'), EXPORT_BASE() + (view === 'kanban' ? '-kanban' : '') + '.md', 'text/markdown;charset=utf-8');
}

function exportJson() {
  downloadText(JSON.stringify(S.board, null, 2), EXPORT_BASE() + '.json', 'application/json');
}

function exportPdf(view) {
  if (view === 'kanban') printHtml(kanbanPrintHtml());
  else printHtml(mapPrintHtml());
}

function printHtml(html) {
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0;';
  document.body.appendChild(f);
  const d = f.contentWindow.document;
  d.open();
  d.write(html);
  d.close();
  setTimeout(() => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch (_) {}
    setTimeout(() => f.remove(), 1500);
  }, 350);
}

function mapPrintHtml() {
  const vis = S.board.nodes.filter((n) => n.x != null);
  const sizes = new Map();
  for (const n of vis) {
    if (S.sizes.has(n.id)) sizes.set(n.id, S.sizes.get(n.id));
    else {
      const lines = wrapWords(n.text, n.parent === null ? 22 : 16);
      sizes.set(n.id, { w: clamp(lines.reduce((m, l) => Math.max(m, l.length), 5) * 8 + 36, 80, 250), h: lines.length * 20 + 24 });
    }
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of vis) {
    const d = sizes.get(n.id);
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + d.w);
    maxY = Math.max(maxY, n.y + d.h);
  }
  if (!vis.length) {
    minX = 0; minY = 0; maxX = 400; maxY = 200;
  }
  const pad = 40;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  let wires = '';
  for (const n of vis) {
    if (!n.parent) continue;
    const p = node(n.parent);
    if (!p || !sizes.has(p.id)) continue;
    const ps = sizes.get(p.id), cs = sizes.get(n.id);
    const sy = p.y + ps.h / 2, ey = n.y + cs.h / 2;
    let sx, ex;
    if (n.x + cs.w / 2 >= p.x + ps.w / 2) { sx = p.x + ps.w; ex = n.x; }
    else { sx = p.x; ex = n.x + cs.w; }
    let d;
    if (Math.abs(ey - sy) < 1) {
      d = `M${sx} ${sy}L${ex} ${ey}`;
    } else if (Math.abs(ex - sx) < 14) {
      const mx = (sx + ex) / 2;
      d = `M${sx} ${sy}C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`;
    } else {
      const midX = (sx + ex) / 2;
      d = roundedPath([[sx, sy], [midX, sy], [midX, ey], [ex, ey]], 15);
    }
    wires += `<path d="${d}" stroke="${hslToHex(n.hue, 55, 60)}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  }
  let cards = '';
  for (const n of vis) {
    const d = sizes.get(n.id);
    const lines = wrapWords(n.text || ' ', n.parent === null ? 22 : 16);
    const fs = n.parent === null ? 15 : 13;
    const fill = n.parent === null || n.epic ? hslToHex(n.hue, 70, 93) : '#ffffff';
    const stroke = n.epic ? hslToHex(n.hue, 52, 52) : '#e3e7f0';
    const lh = 19;
    const ty = n.y + (d.h - lines.length * lh) / 2 + fs + 3;
    let tspans = '';
    lines.forEach((l, i) => {
      tspans += `<tspan x="${n.x + 17}" y="${ty + i * lh}">${xmlEsc(l)}</tspan>`;
    });
    cards += `<g transform="translate(0,0)"><rect x="${n.x}" y="${n.y}" width="${d.w}" height="${d.h}" rx="14" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/><line x1="${n.x + 6}" y1="${n.y + 10}" x2="${n.x + 6}" y2="${n.y + d.h - 10}" stroke="${hslToHex(n.hue, 65, 55)}" stroke-width="3" stroke-linecap="round"/><text font-size="${fs}" font-family="Segoe UI, Arial, sans-serif" fill="#1b2333" font-weight="${n.parent === null || n.epic ? 600 : 400}">${tspans}</text>${n.epic ? `<text x="${n.x + 17}" y="${n.y - 4}" font-size="9" font-weight="700" letter-spacing="1.5" fill="${hslToHex(n.hue, 55, 45)}" font-family="Segoe UI, Arial, sans-serif">EPIC</text>` : ''}</g>`;
  }
  const title = xmlEsc(S.board.name);
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:A4 landscape;margin:10mm}body{margin:0;font-family:Segoe UI,Arial,sans-serif;color:#1b2333}.head{display:flex;justify-content:space-between;align-items:baseline;padding:0 2mm 4mm}h1{font-size:18px;margin:0}.date{font-size:11px;color:#6d7690}svg{width:100%;height:auto}</style></head><body><div class="head"><h1>${title}</h1><span class="date">${today} — MindMagic</span></div><svg viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" xmlns="http://www.w3.org/2000/svg">${wires}${cards}</svg></body></html>`;
}

function kanbanPrintHtml() {
  const lanes = [{ id: null, title: 'Inbox' }, ...S.board.columns];
  const cols = lanes.map((c) => {
    const cards = cardsFor(c.id);
    const items = cards.map((n) => {
      const epic = topEpicOf ? topEpicOf(n) : null;
      const chip = epic ? `<span class="chip" style="background:${hslToHex(epic.hue, 65, 88)};border-color:${hslToHex(epic.hue, 50, 70)}">${xmlEsc((epic.text || 'Epic').slice(0, 30))}</span>` : '';
      const etag = n.epic ? '<span class="etag">EPIC</span>' : '';
      return `<li>${etag}${chip}${xmlEsc(n.text || '(empty)').replace(/\n/g, '<br>')}</li>`;
    }).join('');
    const hue = c.id ? 220 : 20;
    return `<div class="lane"><div class="lh"><span class="hdot" style="background:${hslToHex(hue, 55, 55)}"></span>${xmlEsc(c.title)} <span class="cnt">${cards.length}</span></div><ul>${items}</ul></div>`;
  }).join('');
  const title = xmlEsc(S.board.name);
  const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title} — kanban</title><style>@page{size:A4 landscape;margin:10mm}body{margin:0;font-family:Segoe UI,Arial,sans-serif;color:#1b2333}.head{display:flex;justify-content:space-between;align-items:baseline;padding:0 2mm 4mm}h1{font-size:18px;margin:0}.date{font-size:11px;color:#6d7690}.cols{display:flex;gap:12px;flex-wrap:wrap}.lane{flex:1 1 30%;min-width:220px;background:#f4f6fb;border:1px solid #e3e7f0;border-radius:12px;padding:10px;break-inside:avoid;page-break-inside:avoid}.lh{font-weight:700;font-size:13px;margin-bottom:8px}.cnt{font-weight:500;font-size:11px;color:#6d7690}.hdot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}ul{list-style:none;margin:0;padding:0}li{background:#fff;border:1px solid #e3e7f0;border-radius:8px;padding:7px 10px;margin-bottom:7px;font-size:12px;line-height:1.45;white-space:pre-wrap}.chip{display:inline-block;font-size:9px;font-weight:700;border:1px solid;border-radius:10px;padding:0 6px;margin-right:6px}.etag{font-size:9px;font-weight:800;color:#5b5bd6;margin-right:6px;letter-spacing:1px}</style></head><body><div class="head"><h1>${title} — kanban</h1><span class="date">${today} — MindMagic</span></div><div class="cols">${cols}</div></body></html>`;
}

/* ---------- XLSX (zero-dependency zip of SpreadsheetML parts) ---------- */

let CRC_TABLE = null;

function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[i] = c >>> 0;
    }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function makeZip(files) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = (((now.getFullYear() - 1980) & 127) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks = [];
  const central = [];
  let offset = 0;
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, content] of files) {
    const nameBytes = enc.encode(name);
    const data = typeof content === 'string' ? enc.encode(content) : content;
    const crc = crc32(data);
    const local = [
      ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(dosTime), ...u16(dosDate),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0)
    ];
    chunks.push(Uint8Array.from(local), nameBytes, data);
    central.push([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(dosTime), ...u16(dosDate),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nameBytes.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0), ...u32(offset)
    ]);
    central.push(nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const eocd = [
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length),
    ...u32(centralSize), ...u32(offset), ...u16(0)
  ];
  const total = offset + centralSize + eocd.length;
  const outBuf = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks.concat(central, [Uint8Array.from(eocd)])) {
    outBuf.set(c, pos);
    pos += c.length;
  }
  return outBuf;
}

function sheetXml(rows) {
  const colName = (i) => {
    let s = '';
    i++;
    while (i > 0) {
      const m = (i - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      i = Math.floor((i - 1) / 26);
    }
    return s;
  };
  let body = '';
  rows.forEach((row, r) => {
    body += `<row r="${r + 1}">`;
    row.forEach((cell, c) => {
      const ref = `${colName(c)}${r + 1}`;
      if (typeof cell === 'number' && Number.isFinite(cell)) {
        body += `<c r="${ref}"><v>${cell}</v></c>`;
      } else if (cell !== null && cell !== undefined && cell !== '') {
        body += `<c r="${ref}" t="inlineStr" s="${r === 0 ? 1 : 0}"><is><t xml:space="preserve">${xmlEsc(String(cell))}</t></is></c>`;
      }
    });
    body += '</row>';
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function laneTitleOf(n) {
  if (!n.column) return 'Inbox';
  const c = S.board.columns.find((x) => x.id === n.column);
  return c ? c.title : 'Inbox';
}

function xlsxBytes(sheets) {
  // sheets: [{ name, rows }]; the first row of each sheet is bold.
  const ct = sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const wbSheets = sheets.map((s, i) => `<sheet name="${attrEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  const rels = sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${ct}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${wbSheets}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.rows)])
  ];
  return makeZip(files);
}

function exportXlsx(view) {
  let sheets;
  if (view === 'kanban') {
    const lanes = kanbanLanes();
    // "Board": one column per lane, cards stacked underneath, like the kanban view.
    const board = [lanes.map((l) => l.title)];
    const depth = lanes.reduce((m, l) => Math.max(m, l.cards.length), 0);
    for (let r = 0; r < depth; r++) board.push(lanes.map((l) => (l.cards[r] ? l.cards[r].text || '' : '')));
    const cards = [['Lane', 'Position', 'Card', 'Epic', 'Parent topic', 'Due', 'Notes']];
    for (const l of lanes) {
      l.cards.forEach((n, i) => cards.push([l.title, i + 1, n.text || '', epicLabel(n).replace(/^Epic: /, '') || '', n.parent ? (node(n.parent) || { text: '' }).text : '', n.due || '', n.note || '']));
    }
    const totals = [['Lane', 'Cards'], ...lanes.map((l) => [l.title, l.cards.length])];
    sheets = [{ name: 'Board', rows: board }, { name: 'Cards', rows: cards }, { name: 'Lanes', rows: totals }];
  } else {
    // Numbered outline in MindManager order: 1, 1.1, 1.1.1 …
    const rows = [['Outline', 'Topic', 'Level', 'Parent topic', 'Epic', 'Lane', 'Due', 'Notes']];
    const counters = [];
    for (const it of mapOutline()) {
      let num = '';
      if (it.level > 0) {
        counters.length = it.level;
        counters[it.level - 1] = (counters[it.level - 1] || 0) + 1;
        num = counters.join('.');
      }
      const n = it.node;
      rows.push([num, '   '.repeat(Math.max(0, it.level - 1)) + (n.text || ''), it.level, n.parent ? (node(n.parent) || { text: '' }).text : '', n.epic ? 'YES' : epicLabel(n).replace(/^Epic: /, ''), laneTitleOf(n), n.due || '', n.note || '']);
    }
    sheets = [{ name: 'Mind map', rows }];
  }
  downloadBlob(new Blob([xlsxBytes(sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), EXPORT_BASE() + (view === 'kanban' ? '-kanban' : '') + '.xlsx');
}

/* ---------- Word (.docx) — MindManager-style outline ---------- */

// Mind map: central topic -> Title, main topics -> Heading 1 (clockwise from 12 o'clock),
// subtopics -> Heading 2..9 top to bottom, as MindManager exports them.
// Kanban: board name -> Title, lanes -> Heading 1, cards -> Heading 2 with their epic noted below.
function docxParagraphs(view) {
  const out = [];
  if (view === 'kanban') {
    out.push({ style: 'Title', text: S.board.name });
    for (const l of kanbanLanes()) {
      out.push({ style: 'Heading1', text: l.title });
      if (!l.cards.length) out.push({ style: 'Normal', text: 'No cards' });
      for (const n of l.cards) {
        out.push({ style: 'Heading2', text: n.text || ' ' });
        const ep = epicLabel(n);
        if (ep) out.push({ style: 'Normal', text: ep });
        for (const l of noteLines(n)) out.push({ style: 'Normal', text: l });
      }
    }
  } else {
    for (const it of mapOutline()) {
      out.push({ style: it.level === 0 ? 'Title' : 'Heading' + Math.min(it.level, 9), text: it.node.text || ' ' });
      for (const l of noteLines(it.node)) out.push({ style: 'Normal', text: l });
    }
  }
  return out;
}

function docxParagraph(style, text) {
  const parts = String(text || '').split('\n');
  const runs = parts.map((p, i) => (i ? '<w:br/>' : '') + `<w:t xml:space="preserve">${xmlEsc(p).replace(/&#10;/g, '')}</w:t>`).join('');
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r>${runs}</w:r></w:p>`;
}

function exportDocx(view) {
  const body = docxParagraphs(view).map((p) => docxParagraph(p.style, p.text)).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const sizes = [32, 26, 24, 22, 22, 22, 22, 22, 22]; // half-points for Heading 1..9
  let headingStyles = '';
  for (let i = 1; i <= 9; i++) {
    headingStyles += `<w:style w:type="paragraph" w:styleId="Heading${i}"><w:name w:val="heading ${i}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${i === 1 ? 360 : 200}" w:after="80"/><w:outlineLvl w:val="${i - 1}"/></w:pPr><w:rPr>${i <= 3 ? '<w:b/>' : ''}${i >= 4 ? '<w:i/>' : ''}<w:color w:val="${i === 1 ? '2F5496' : '1F3763'}"/><w:sz w:val="${sizes[i - 1]}"/></w:rPr></w:style>`;
  }
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="10"/><w:qFormat/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:sz w:val="56"/><w:color w:val="1B2333"/></w:rPr></w:style>${headingStyles}</w:styles>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/document.xml', doc],
    ['word/styles.xml', styles]
  ];
  const bytes = makeZip(files);
  downloadBlob(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), EXPORT_BASE() + (view === 'kanban' ? '-kanban' : '') + '.docx');
}

/* ---------- Export dialog ---------- */

// Every format is available for both views; the dialog's view switch decides the layout.
const EXPORT_FORMATS = [
  { kind: 'docx', name: 'Word', ext: '.docx', mindmap: 'Central card as title, branches clockwise as headings', kanban: 'Lanes as headings, cards as subheadings' },
  { kind: 'pdf', name: 'PDF', ext: 'print', mindmap: 'Printable vector map with connectors', kanban: 'Printable board with every lane' },
  { kind: 'xlsx', name: 'Excel', ext: '.xlsx', mindmap: 'Numbered topic outline (1, 1.1, 1.1.1 …)', kanban: 'Board grid, card list and lane totals' },
  { kind: 'drawio', name: 'Draw.io', ext: '.drawio', mindmap: 'Editable diagram of the map and connectors', kanban: 'Editable diagram with a swimlane per lane' },
  { kind: 'mm', name: 'FreeMind', ext: '.mm', mindmap: 'Mind map with branches kept left / right', kanban: 'Board as a map: lanes branch into cards' },
  { kind: 'md', name: 'Markdown', ext: '.md', mindmap: 'Nested outline in map order', kanban: 'A section per lane with its cards' },
  { kind: 'json', name: 'JSON backup', ext: '.json', mindmap: 'Full board backup, re-importable (same in both views)', kanban: 'Full board backup, re-importable (same in both views)' }
];

function renderExportDialog() {
  const view = S.exportView;
  for (const b of els.exportOverlay.querySelectorAll('#exportView .segbtn')) b.classList.toggle('active', b.dataset.view === view);
  const grid = els.exportOverlay.querySelector('#exportGrid');
  grid.innerHTML = '';
  for (const f of EXPORT_FORMATS) {
    const b = document.createElement('button');
    b.className = 'exp-item';
    b.dataset.kind = f.kind;
    const t = document.createElement('b');
    t.textContent = f.name;
    const ext = document.createElement('em');
    ext.textContent = f.ext;
    t.appendChild(ext);
    const d = document.createElement('span');
    d.textContent = f[view];
    b.append(t, d);
    grid.appendChild(b);
  }
}

function openExportDialog() {
  S.exportView = S.board && S.board.view === 'kanban' ? 'kanban' : 'mindmap';
  renderExportDialog();
  els.exportOverlay.hidden = false;
}

function closeExportDialog() {
  els.exportOverlay.hidden = true;
}

function doExport(kind, view) {
  closeExportDialog();
  switch (kind) {
    case 'docx': exportDocx(view); break;
    case 'pdf': exportPdf(view); break;
    case 'xlsx': exportXlsx(view); break;
    case 'drawio': exportDrawio(view); break;
    case 'mm': exportFreemind(view); break;
    case 'md': exportMarkdown(view); break;
    case 'json': exportJson(); break;
  }
}

function bindExportDialog() {
  els.exportOverlay.addEventListener('pointerdown', (e) => {
    if (e.target === els.exportOverlay) closeExportDialog();
  });
  els.exportOverlay.querySelector('#exportView').addEventListener('click', (e) => {
    const b = e.target.closest('.segbtn');
    if (!b) return;
    S.exportView = b.dataset.view;
    renderExportDialog();
  });
  els.exportOverlay.querySelector('#exportGrid').addEventListener('click', (e) => {
    const b = e.target.closest('.exp-item');
    if (b) doExport(b.dataset.kind, S.exportView);
  });
  els.exportClose.addEventListener('click', closeExportDialog);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.exportOverlay.hidden) closeExportDialog();
  });
}
