/* ═══════════════════════════════════════════════════════════
   MindMagic exporters — pure functions, no DOM.
   Loaded before app.js. Provides:
   · radialLayout          — mindmap tree laid out radially,
                             first branch at 1 o'clock, clockwise
   · mindmapDrawCommands   — abstract draw commands for a map
   · zipBuild / crc32      — minimal ZIP writer (stored entries)
   · docxFromBlocks        — Word .docx generator
   · xlsxFromSheets        — Excel .xlsx generator
   · pdfFromPages          — PDF generator (vector)
   · pdfWrap / pdfWidth    — text measurement helpers
   ═══════════════════════════════════════════════════════════ */
'use strict';

/* ───────────────────────── text helpers ───────────────────────── */
const XEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Map a few typographic chars into WinAnsi-safe text, drop emoji etc. */
const PDF_CHAR_MAP = { '\u2014': '-', '\u2013': '-', '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u2026': '...', '\u2192': '->', '\u21D4': '<->', '\u2022': '-', '\u00A0': ' ' };
function pdfSanitize(s) {
  let out = '';
  for (const ch of String(s ?? '')) {
    if (PDF_CHAR_MAP[ch]) { out += PDF_CHAR_MAP[ch]; continue; }
    const c = ch.codePointAt(0);
    if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) out += ch; // keep printable ASCII + Latin-1 (WinAnsi-safe range)
  }
  return out;
}
function pdfEsc(s) {
  return pdfSanitize(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]+/g, ' ');
}

/* Helvetica / Helvetica-Bold glyph widths (units per 1000) */
const HW_REG = (() => {
  const w = { 32: 278, 33: 278, 34: 355, 35: 556, 36: 556, 37: 889, 38: 667, 39: 191, 40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278, 58: 278, 59: 278, 60: 584, 61: 584, 62: 584, 63: 556, 64: 1015, 65: 667, 66: 667, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778, 72: 722, 73: 278, 74: 500, 75: 667, 76: 556, 77: 833, 78: 722, 79: 778, 80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944, 88: 667, 89: 667, 90: 611, 91: 278, 92: 278, 93: 278, 94: 469, 95: 556, 96: 333, 97: 556, 98: 556, 99: 500, 100: 556, 101: 556, 102: 278, 103: 556, 104: 556, 105: 222, 106: 222, 107: 500, 108: 222, 109: 833, 110: 556, 111: 556, 112: 556, 113: 556, 114: 333, 115: 500, 116: 278, 117: 556, 118: 500, 119: 722, 120: 500, 121: 500, 122: 500, 123: 334, 124: 260, 125: 334, 126: 584 };
  for (let d = 48; d <= 57; d++) w[d] = 556;
  return w;
})();
const HW_BOLD = (() => {
  const w = { 32: 278, 33: 333, 34: 555, 35: 556, 36: 556, 37: 889, 38: 722, 39: 238, 40: 333, 41: 333, 42: 389, 43: 584, 44: 278, 45: 333, 46: 278, 47: 278, 58: 333, 59: 333, 60: 584, 61: 584, 62: 584, 63: 611, 64: 975, 65: 722, 66: 722, 67: 722, 68: 722, 69: 667, 70: 611, 71: 778, 72: 722, 73: 278, 74: 556, 75: 722, 76: 611, 77: 833, 78: 722, 79: 778, 80: 667, 81: 778, 82: 722, 83: 667, 84: 611, 85: 722, 86: 667, 87: 944, 88: 667, 89: 667, 90: 611, 91: 333, 92: 278, 93: 333, 94: 584, 95: 556, 96: 333, 97: 556, 98: 611, 99: 556, 100: 611, 101: 556, 102: 333, 103: 611, 104: 611, 105: 278, 106: 278, 107: 556, 108: 278, 109: 889, 110: 611, 111: 611, 112: 611, 113: 611, 114: 389, 115: 556, 116: 333, 117: 611, 118: 556, 119: 778, 120: 556, 121: 556, 122: 500, 123: 389, 124: 280, 125: 389, 126: 584 };
  for (let d = 48; d <= 57; d++) w[d] = 556;
  return w;
})();
function pdfWidth(str, size, bold) {
  const t = bold ? HW_BOLD : HW_REG;
  let w = 0;
  for (const ch of String(sanitizeForMeasure(str))) { const g = t[ch.codePointAt(0)]; w += g !== undefined ? g : 500; }
  return (w / 1000) * size;
}
function sanitizeForMeasure(s) {
  let out = '';
  for (const ch of String(s ?? '')) { const c = ch.codePointAt(0); if ((c >= 32 && c <= 126) || (c >= 160 && c <= 255)) out += ch; }
  return out;
}
/* Word-wrap a string to fit maxW points; returns array of lines */
function pdfWrap(str, maxW, size, bold) {
  const words = String(str ?? '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let cur = '';
  for (let word of words) {
    while (pdfWidth(word, size, bold) > maxW && word.length > 1) { // hard-break very long words
      let cut = 1;
      while (cut < word.length && pdfWidth(word.slice(0, cut + 1), size, bold) <= maxW) cut++;
      if (cur) { lines.push(cur); cur = ''; }
      lines.push(word.slice(0, cut));
      word = word.slice(cut);
    }
    const test = cur ? cur + ' ' + word : word;
    if (pdfWidth(test, size, bold) <= maxW) cur = test;
    else { if (cur) lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/* ───────────────────────── radial layout ─────────────────────────
   Root at center; children radiate clockwise. The first branch sits
   at 1 o'clock (-60° in screen coords where +angle = clockwise).
   Deeper branches fan out around their parent's angle.            */
const RADIAL_START = -Math.PI / 3; // 1 o'clock
function radialLayout(nodes, rootId) {
  const pos = {};       // id → {x, y, depth, angle}
  const childOrder = {}; // id → [childIds] in radial (clockwise) order
  const kidsOf = (id) => Object.values(nodes)
    .filter((n) => n.parentId === id)
    .sort((a, b) => ((a.mind?.y ?? 0) - (b.mind?.y ?? 0)) || a.title.localeCompare(b.title));
  const place = (n, angle, depth, spread) => {
    pos[n.id] = { x: Math.cos(angle) * depth * 380, y: Math.sin(angle) * depth * 270, depth, angle };
    const kids = kidsOf(n.id);
    childOrder[n.id] = kids.map((k) => k.id);
    if (!kids.length) return;
    if (depth === 0) {
      // full circle, first child exactly at 1 o'clock, clockwise
      kids.forEach((k, i) => place(k, RADIAL_START + (i * 2 * Math.PI) / kids.length, 1, Math.PI * 2));
    } else {
      const W = Math.min(2.4, Math.max(0.7, kids.length * 0.7)); // fan width in radians
      const step = kids.length > 1 ? W / (kids.length - 1) : 0;
      kids.forEach((k, i) => place(k, angle + (i - (kids.length - 1) / 2) * step, depth + 1, W));
    }
  };
  const root = nodes[rootId];
  if (root) place(root, RADIAL_START, 0, Math.PI * 2);
  return { pos, childOrder };
}

/* ───────────────────────── mindmap draw commands ─────────────────────────
   Abstract, renderer-agnostic drawing commands for one root's radial
   mindmap. Consumed by the canvas painter (PNG/Word) and the PDF page
   builder. Coordinates are world-space, y grows downward.            */
function mindmapDrawCommands(m, rootId) {
  const lay = radialLayout(m.nodes, rootId);
  const NW = 210;                       // node width
  const LH = 18, PAD = 12, BAR = 5;    // line height, padding, color bar
  const colName = (id) => (m.columns || []).find((c) => c.id === id)?.name || '';
  const today = new Date(); today.setHours(0, 0, 0, 0);

  // heuristic wrap (no DOM): ~7px per char at 13px font
  const wrapHeur = (text, maxChars, maxLines) => {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (let word of words) {
      const test = cur ? cur + ' ' + word : word;
      if (test.length <= maxChars) cur = test;
      else { if (cur) lines.push(cur); cur = word; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      kept[maxLines - 1] = kept[maxLines - 1].slice(0, maxChars - 1) + '…';
      return kept;
    }
    return lines.length ? lines : [''];
  };

  const metaOf = (n) => {
    const parts = [];
    if (n.priority) parts.push((n.priority === 'high' ? '🔴 ' : n.priority === 'medium' ? '🟡 ' : '🟢 ') + n.priority);
    if (n.due) {
      const d = new Date(n.due + 'T00:00:00');
      parts.push('📅 ' + n.due + (d < today ? ' ⚠' : ''));
    }
    (n.tags || []).slice(0, 3).forEach((t) => parts.push('#' + t));
    const cn = n.kanban ? colName(n.kanban.col) : '';
    if (cn) parts.push('📋 ' + cn);
    return parts.join(' · ');
  };

  // measure boxes
  const boxes = {};
  for (const id in lay.pos) {
    const n = m.nodes[id];
    if (!n) continue;
    const lines = wrapHeur(n.title, 24, 2);
    const meta = metaOf(n);
    boxes[id] = { lines, meta, h: PAD + lines.length * LH + (meta ? 15 : 0) + PAD - 4 };
  }

  // bbox
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const id in lay.pos) {
    const p = lay.pos[id], b = boxes[id];
    if (!b) continue;
    minX = Math.min(minX, p.x - NW / 2); maxX = Math.max(maxX, p.x + NW / 2);
    minY = Math.min(minY, p.y - b.h / 2); maxY = Math.max(maxY, p.y + b.h / 2);
  }
  if (minX === Infinity) return null;
  const pad = 80;
  minX -= pad; minY -= pad; maxX += pad; maxY += pad;
  const w = maxX - minX, h = maxY - minY;
  const ox = -minX, oy = -minY; // shift so everything is positive

  const cmds = [];
  const anchor = (a, toward) => { // point on box a's edge toward center of box 'toward'
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const tx = toward.x + toward.w / 2, ty = toward.y + toward.h / 2;
    const dx = tx - cx, dy = ty - cy;
    if (!dx && !dy) return [cx, cy];
    const s = Math.min((a.w / 2 + 8) / Math.abs(dx || 1e-6), (a.h / 2 + 8) / Math.abs(dy || 1e-6));
    return [cx + dx * s, cy + dy * s];
  };
  const boxOf = (id) => {
    const p = lay.pos[id], b = boxes[id];
    return { x: p.x + ox - NW / 2, y: p.y + oy - b.h / 2, w: NW, h: b.h };
  };

  // 1) cross-links (dashed)
  const seen = new Set();
  for (const id in lay.pos) {
    const n = m.nodes[id];
    if (!n || !(n.links || []).length) continue;
    for (const lid of n.links) {
      if (!lay.pos[lid] || !m.nodes[lid]) continue;
      const key = [id, lid].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const [x1, y1] = anchor(boxOf(id), boxOf(lid));
      const [x2, y2] = anchor(boxOf(lid), boxOf(id));
      cmds.push({ op: 'line', x1, y1, x2, y2, color: '#06b6d4', width: 1.8, dash: [6, 5] });
    }
  }

  // 2) parent → child curves
  for (const id in lay.pos) {
    const n = m.nodes[id];
    if (!n || !lay.pos[n.parentId] || !m.nodes[n.parentId]) continue;
    const pb = boxOf(n.parentId), cb = boxOf(id);
    const [x1, y1] = anchor(pb, cb);
    const [x2, y2] = anchor(cb, pb);
    const mx = (x1 + x2) / 2;
    cmds.push({ op: 'curve', x1, y1, cx1: mx, cy1: y1, cx2: mx, cy2: y2, x2, y2, color: n.color || '#8b5cf6', width: 2.2 });
  }

  // 3) nodes
  for (const id in lay.pos) {
    const n = m.nodes[id];
    if (!n) continue;
    const p = lay.pos[id], b = boxes[id];
    const isRoot = depth0(rootId, id, m);
    const bx = p.x + ox - NW / 2, by = p.y + oy - b.h / 2;
    if (isRoot) {
      cmds.push({ op: 'roundrect', x: bx, y: by, w: NW, h: b.h, r: 12, fill: n.color || '#8b5cf6', stroke: 'rgba(0,0,0,0.25)', sw: 1 });
    } else {
      cmds.push({ op: 'roundrect', x: bx, y: by, w: NW, h: b.h, r: 10, fill: '#ffffff', stroke: n.color || '#8b5cf6', sw: 1.6 });
      cmds.push({ op: 'roundrect', x: bx, y: by, w: NW, h: BAR + 4, r: 4, fill: n.color || '#8b5cf6' });
    }
    let ty = by + (isRoot ? 10 : PAD);
    for (const line of b.lines) {
      cmds.push({ op: 'text', x: bx + NW / 2, y: ty, str: line, size: isRoot ? 14 : 13, bold: true, align: 'center', color: isRoot ? '#ffffff' : '#1e293b' });
      ty += LH;
    }
    if (b.meta) {
      cmds.push({ op: 'text', x: bx + NW / 2, y: ty + 1, str: b.meta, size: 10, align: 'center', color: isRoot ? 'rgba(255,255,255,0.92)' : '#64748b' });
    }
  }

  return { cmds, w, h, ox, oy, boxes, pos: lay.pos, childOrder: lay.childOrder };
}
function depth0(rootId, id, m) { return id === rootId; }

/* ───────────────────────── ZIP writer (stored) ───────────────────────── */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return t;
})();
function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipBuild(files) { // [{name, data: string|Uint8Array}]
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true);
    lh.setUint16(26, nameBytes.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), nameBytes, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, nameBytes.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true);
    ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
    ch.setUint32(38, 0, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  let cdSize = 0;
  for (const c of central) cdSize += c.length;
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true); eocd.setUint16(4, 0, true); eocd.setUint16(6, 0, true);
  eocd.setUint16(8, files.length, true); eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, cdSize, true); eocd.setUint32(16, offset, true); eocd.setUint16(20, 0, true);
  return new Blob([...chunks, ...central, new Uint8Array(eocd.buffer)]);
}

/* ───────────────────────── DOCX ─────────────────────────
   blocks: {t:'title',text} | {t:'h',level,text} | {t:'p',text,color?,size?,italic?,bold?,align?}
           {t:'image',rid,cx,cy,name} | {t:'space'} | {t:'pagebreak'}
   images: [{rId, name ('image1.png'), bytes:Uint8Array}]       */
function docxFromBlocks(blocks, images = []) {
  const P = [];
  let imgId = 1;
  for (const b of blocks) {
    if (b.t === 'title') {
      P.push(`<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">${XEsc(b.text)}</w:t></w:r></w:p>`);
    } else if (b.t === 'h') {
      const lvl = Math.min(9, Math.max(1, b.level | 0));
      P.push(`<w:p><w:pPr><w:pStyle w:val="Heading${lvl}"/></w:pPr><w:r><w:t xml:space="preserve">${XEsc(b.text)}</w:t></w:r></w:p>`);
    } else if (b.t === 'p') {
      const rpr = [];
      if (b.bold) rpr.push('<w:b/>');
      if (b.italic) rpr.push('<w:i/>');
      if (b.color) rpr.push(`<w:color w:val="${b.color}"/>`);
      if (b.size) rpr.push(`<w:sz w:val="${b.size}"/>`);
      const jc = b.align ? `<w:jc w:val="${b.align}"/>` : '';
      P.push(`<w:p><w:pPr>${jc}${rpr.length ? `<w:rPr>${rpr.join('')}</w:rPr>` : ''}</w:pPr><w:r>${rpr.length ? `<w:rPr>${rpr.join('')}</w:rPr>` : ''}<w:t xml:space="preserve">${XEsc(b.text)}</w:t></w:r></w:p>`);
    } else if (b.t === 'space') {
      P.push('<w:p/>');
    } else if (b.t === 'pagebreak') {
      P.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    } else if (b.t === 'image') {
      const id = imgId++;
      P.push(`<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing>` +
        `<wp:inline distT="0" distB="0" distL="0" distR="0">` +
        `<wp:extent cx="${b.cx}" cy="${b.cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/>` +
        `<wp:docPr id="${id}" name="${XEsc(b.name || 'Mindmap')}"/>` +
        `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
        `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
        `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
        `<pic:nvPicPr><pic:cNvPr id="${id}" name="${XEsc(b.name || 'Mindmap')}"/><pic:cNvPicPr/></pic:nvPicPr>` +
        `<pic:blipFill><a:blip r:embed="${b.rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
        `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${b.cx}" cy="${b.cy}"/></a:xfrm>` +
        `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
        `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    }
  }

  const NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    `<w:document xmlns:w="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ` +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">' +
    `<w:body>${P.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>` +
    '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="720" w:footer="720" w:gutter="0"/>' +
    '</w:sectPr></w:body></w:document>';

  const HEADING_DEFS = [
    [1, 34, '6D28D9', 0], [2, 29, '7C3AED', 1], [3, 26, '4F46E5', 1], [4, 24, '0891B2', 1],
    [5, 22, '0E7490', 1], [6, 22, '155E75', 1], [7, 22, '334155', 1], [8, 22, '334155', 1], [9, 22, '334155', 1],
  ];
  const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    `<w:styles xmlns:w="${NS}">` +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/>' +
    '<w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="44"/><w:color w:val="1E1B4B"/></w:rPr></w:style>' +
    HEADING_DEFS.map(([lvl, sz, color]) =>
      `<w:style w:type="paragraph" w:styleId="Heading${lvl}"><w:name w:val="heading ${lvl}"/><w:basedOn w:val="Normal"/><w:qFormat/>` +
      `<w:pPr><w:keepNext/><w:outlineLvl w:val="${lvl - 1}"/><w:spacing w:before="${lvl === 1 ? 360 : 240}" w:after="100"/></w:pPr>` +
      `<w:rPr><w:b/>${lvl > 3 ? '<w:i/>' : ''}<w:sz w:val="${sz}"/><w:color w:val="${color}"/></w:rPr></w:style>`).join('') +
    '</w:styles>';

  const relsImages = images.map((im, i) =>
    `<Relationship Id="${im.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${XEsc(im.name)}"/>`).join('');
  const docRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    relsImages + '</Relationships>';

  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    (images.length ? '<Default Extension="png" ContentType="image/png"/>' : '') +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '</Types>';

  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>';

  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/document.xml', data: documentXml },
    { name: 'word/styles.xml', data: stylesXml },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    ...images.map((im) => ({ name: `word/media/${im.name}`, data: im.bytes })),
  ];
  return zipBuild(files);
}

/* ───────────────────────── XLSX ─────────────────────────
   sheets: [{name, rows: [[cell,…],…], widths?: [w,…]}]     */
function xlsxFromSheets(sheets) {
  const colLetter = (i) => { let s = ''; i++; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = (i - r - 1) / 26; } return s; };
  const sheetXml = (rows, widths) => {
    const cols = widths && widths.length
      ? '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>'
      : '';
    const data = rows.map((row, ri) =>
      `<row r="${ri + 1}">` + row.map((cell, ci) => {
        if (cell === null || cell === undefined || cell === '') return '';
        const style = ri === 0 ? ' s="1"' : '';
        return `<c r="${colLetter(ci)}${ri + 1}" t="inlineStr"${style}><is><t xml:space="preserve">${XEsc(cell)}</t></is></c>`;
      }).join('') + '</row>').join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (cols ? cols + '' : '') + `<sheetData>${data}</sheetData></worksheet>`;
  };
  const safeName = (n) => String(n).replace(/[:\\/?*[\]]/g, ' ').slice(0, 31) || 'Sheet';
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    `<workbook xmlns="${NS}" xmlns:r="${RNS}"><sheets>` +
    sheets.map((s, i) => `<sheet name="${XEsc(safeName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
    '</sheets></workbook>';

  const wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${RNS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
    `<Relationship Id="rId${sheets.length + 1}" Type="${RNS}/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    `<styleSheet xmlns="${NS}"><fonts count="2">` +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FF6D28D9"/><name val="Calibri"/></font>' +
    '</fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  const overrides = sheets.map((s, i) =>
    `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');
  const contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    overrides + '</Types>';

  const rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const files = [
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
    { name: 'xl/styles.xml', data: styles },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s.rows, s.widths) })),
  ];
  return zipBuild(files);
}

/* ───────────────────────── PDF ─────────────────────────
   pages: [{w, h, cmds}] with cmds (y measured from TOP):
   {op:'text', x, y, str, size?, bold?, italic?, color?, align?}
   {op:'line', x1,y1,x2,y2, color?, width?, dash?}
   {op:'curve', x1,y1,cx1,cy1,cx2,cy2,x2,y2, color?, width?, dash?}
   {op:'roundrect', x,y,w,h, r?, fill?, stroke?, sw?}
   meta: {title}                                        */
const PDF_COLOR = {
  '#1e293b': [0.12, 0.16, 0.23], '#64748b': [0.39, 0.45, 0.55], '#ffffff': [1, 1, 1],
  '#8b5cf6': [0.545, 0.361, 0.965], '#3b82f6': [0.231, 0.510, 0.965], '#06b6d4': [0.024, 0.714, 0.831],
  '#10b981': [0.063, 0.725, 0.506], '#f59e0b': [0.961, 0.620, 0.043], '#ef4444': [0.937, 0.267, 0.267],
  '#ec4899': [0.925, 0.282, 0.600], '#94a3b8': [0.580, 0.639, 0.722], '#0891b2': [0.031, 0.569, 0.698],
};
function pdfColor(c) {
  if (Array.isArray(c)) return c;
  const key = String(c || '').toLowerCase();
  if (PDF_COLOR[key]) return PDF_COLOR[key];
  const m = /^#([0-9a-f]{6})$/i.exec(key);
  if (m) return [parseInt(m[1].slice(0, 2), 16) / 255, parseInt(m[1].slice(2, 4), 16) / 255, parseInt(m[1].slice(4, 6), 16) / 255];
  return [0.12, 0.16, 0.23];
}
const r2 = (v) => Math.round(v * 100) / 100;

function pdfFromPages(pages, meta = {}) {
  const chunks = [];
  let len = 0;
  const push = (s) => { chunks.push(s); len += s.length; };
  const offsets = [];
  const obj = (n, s) => { offsets[n] = len; push(`${n} 0 obj\n${s}\nendobj\n`); };

  push('%PDF-1.4\n');
  const pageIds = pages.map((_, i) => 7 + i * 2);
  const n = 7 + pages.length * 2;

  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${pageIds.map((i) => i + ' 0 R').join(' ')}] /Count ${pages.length} >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');
  const d = new Date();
  const stamp = `D:${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}${String(d.getSeconds()).padStart(2, '0')}`;
  obj(6, `<< /Title (${pdfEsc(meta.title || 'MindMagic')}) /Producer (MindMagic) /CreationDate (${stamp}) >>`);

  pages.forEach((pg, i) => {
    const pid = pageIds[i], cid = pid + 1;
    const H = pg.h;
    const ops = [];
    for (const cmd of pg.cmds) {
      if (cmd.op === 'text') {
        const size = cmd.size || 10;
        const font = cmd.bold ? 'F2' : cmd.italic ? 'F3' : 'F1';
        const col = pdfColor(cmd.color);
        let x = cmd.x;
        if (cmd.align === 'center') x -= pdfWidth(cmd.str, size, cmd.bold) / 2;
        const y = H - cmd.y - size * 0.82; // baseline (y given from top)
        ops.push(`BT ${r2(col[0])} ${r2(col[1])} ${r2(col[2])} rg /${font} ${size} Tf 1 0 0 1 ${r2(x)} ${r2(y)} Tm (${pdfEsc(cmd.str)}) Tj ET`);
      } else if (cmd.op === 'line' || cmd.op === 'curve') {
        const col = pdfColor(cmd.color);
        const w = cmd.width || 1;
        const dash = cmd.dash ? `[${cmd.dash.join(' ')}] 0 d` : '[] 0 d';
        ops.push(`${r2(col[0])} ${r2(col[1])} ${r2(col[2])} RG ${w} w ${dash} ${r2(cmd.x1)} ${r2(H - cmd.y1)} m`);
        if (cmd.op === 'curve') ops.push(`${r2(cmd.cx1)} ${r2(H - cmd.cy1)} ${r2(cmd.cx2)} ${r2(H - cmd.cy2)} ${r2(cmd.x2)} ${r2(H - cmd.y2)} c`);
        else ops.push(`${r2(cmd.x2)} ${r2(H - cmd.y2)} l`);
        ops.push('S [] 0 d');
      } else if (cmd.op === 'roundrect') {
        const x = cmd.x, y = H - cmd.y - cmd.h, w = cmd.w, h = cmd.h;
        const r = Math.min(cmd.r ?? 8, w / 2, h / 2);
        const k = 0.5523 * r;
        const p = [];
        p.push(`${r2(x + r)} ${r2(y)} m`);
        p.push(`${r2(x + w - r)} ${r2(y)} l ${r2(x + w - r + k)} ${r2(y)} ${r2(x + w)} ${r2(y + r - k)} ${r2(x + w)} ${r2(y + r)} c`);
        p.push(`${r2(x + w)} ${r2(y + h - r)} l ${r2(x + w)} ${r2(y + h - r + k)} ${r2(x + w - r + k)} ${r2(y + h)} ${r2(x + w - r)} ${r2(y + h)} c`);
        p.push(`${r2(x + r)} ${r2(y + h)} l ${r2(x + r - k)} ${r2(y + h)} ${r2(x)} ${r2(y + h - r + k)} ${r2(x)} ${r2(y + h - r)} c`);
        p.push(`${r2(x)} ${r2(y + r)} l ${r2(x)} ${r2(y + r - k)} ${r2(x + r - k)} ${r2(y)} ${r2(x + r)} ${r2(y)} c`);
        p.push('h');
        if (cmd.fill) { const c = pdfColor(cmd.fill); ops.push(`${c.map(r2).join(' ')} rg`); }
        if (cmd.stroke) { const c = pdfColor(cmd.stroke); ops.push(`${c.map(r2).join(' ')} RG ${(cmd.sw ?? 1)} w`); }
        ops.push(...p, cmd.fill && cmd.stroke ? 'B' : cmd.fill ? 'f' : 'S');
      }
    }
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pg.w} ${pg.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${cid} 0 R >>`);
    const stream = ops.join('\n');
    offsets[cid] = len;
    push(`${cid} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`);
  });

  const xrefPos = len;
  let xref = `xref\n0 ${n}\n0000000000 65535 f \n`;
  for (let i = 1; i < n; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(xref);
  push(`trailer\n<< /Size ${n} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const bytes = new Uint8Array(len);
  let off = 0;
  for (const c of chunks) { for (let i = 0; i < c.length; i++) bytes[off++] = c.charCodeAt(i) & 0xff; }
  return new Blob([bytes], { type: 'application/pdf' });
}

/* Fit a set of draw commands (world bbox w×h) onto a PDF page, centered. */
function pdfDiagramPage(draw, pageW, pageH, title) {
  const pad = 36, titleH = 30;
  const s = Math.min((pageW - pad * 2) / draw.w, (pageH - pad * 2 - titleH) / draw.h, 1.5);
  const ox = (pageW - draw.w * s) / 2;
  const oy = pad + titleH + (pageH - pad * 2 - titleH - draw.h * s) / 2;
  const T = (v) => v * s;
  const cmds = [];
  if (title) cmds.push({ op: 'text', x: pageW / 2, y: 26, str: pdfSanitize(title), size: 13, bold: true, align: 'center', color: '#1e293b' });
  for (const cmd of draw.cmds) {
    const c = { ...cmd };
    if (cmd.op === 'text') { c.x = ox + T(cmd.x); c.y = oy + T(cmd.y); c.size = Math.max(4, cmd.size * s); }
    else if (cmd.op === 'line' || cmd.op === 'curve') {
      c.x1 = ox + T(cmd.x1); c.y1 = oy + T(cmd.y1); c.x2 = ox + T(cmd.x2); c.y2 = oy + T(cmd.y2);
      if (cmd.op === 'curve') { c.cx1 = ox + T(cmd.cx1); c.cy1 = oy + T(cmd.cy1); c.cx2 = ox + T(cmd.cx2); c.cy2 = oy + T(cmd.cy2); }
      c.width = (cmd.width || 1) * Math.max(0.6, s);
    } else if (cmd.op === 'roundrect') {
      c.x = ox + T(cmd.x); c.y = oy + T(cmd.y); c.w = T(cmd.w); c.h = T(cmd.h); c.r = T(cmd.r ?? 8);
      if (c.fill === 'rgba(0,0,0,0.25)') c.fill = '#e2e8f0';
      if (cmd.stroke === 'rgba(0,0,0,0.25)') c.stroke = '#e2e8f0';
      c.sw = (cmd.sw ?? 1) * Math.max(0.6, s);
    }
    cmds.push(c);
  }
  return { w: pageW, h: pageH, cmds };
}