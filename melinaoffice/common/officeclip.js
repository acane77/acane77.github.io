/* Excel and PowerPoint put a picture of a copied selection on the clipboard next to the HTML.
   The HTML is what those programs paste into each other: a table, or the shapes (VML). The picture
   is only the selection when the HTML does not describe one. */
(function () {
  'use strict';
  const L = window.L;
  const OC = (L.officeclip = {});
  const NAMED = { black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF', yellow: '#FFFF00', gray: '#808080', grey: '#808080', silver: '#C0C0C0', maroon: '#800000', navy: '#000080', purple: '#800080', teal: '#008080', olive: '#808000', lime: '#00FF00', aqua: '#00FFFF', fuchsia: '#FF00FF', orange: '#FFA500', windowtext: '#000000', window: '#FFFFFF' };
  const SPT = { 1: 'rect', 2: 'roundRect', 3: 'ellipse', 4: 'diamond', 5: 'triangle', 6: 'rtTriangle', 7: 'parallelogram', 8: 'trapezoid', 9: 'hexagon', 10: 'octagon', 11: 'plus', 12: 'star5', 13: 'rightArrow', 15: 'homePlate', 16: 'cube', 20: 'line', 32: 'straightConnector1', 33: 'bentConnector2', 34: 'bentConnector3', 35: 'bentConnector4', 66: 'leftArrow', 67: 'downArrow', 68: 'upArrow', 73: 'chevron', 74: 'heart', 84: 'chevron', 96: 'smileyFace', 183: 'sun', 184: 'moon', 202: 'rect' };
  const TAG = { rect: 'rect', roundrect: 'roundRect', oval: 'ellipse', line: 'line' };

  function cssColor(v) {
    if (!v) return null;
    v = String(v).trim().toLowerCase().split(/\s+/)[0];
    if (!v || v === 'transparent' || v === 'none' || v === 'inherit' || v === 'auto') return null;
    let m = /^#([0-9a-f]{3})$/.exec(v);
    if (m) return '#' + m[1].split('').map((c) => c + c).join('').toUpperCase();
    m = /^#([0-9a-f]{6})/.exec(v);
    if (m) return '#' + m[1].toUpperCase();
    m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
    if (m) return '#' + [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('').toUpperCase();
    return NAMED[v] || null;
  }
  function len(v, bare) {
    if (v == null || v === '') return null;
    const m = /^(-?[\d.]+)\s*(pt|px|in|cm|mm|pc)?$/i.exec(String(v).trim());
    if (!m) return null;
    const n = parseFloat(m[1]);
    switch ((m[2] || bare || 'pt').toLowerCase()) {
      case 'pt': return n;
      case 'px': return n * 0.75;
      case 'in': return n * 72;
      case 'cm': return n * 28.3465;
      case 'mm': return n * 2.83465;
      case 'pc': return n * 12;
      default: return null;
    }
  }
  function declOf(s) {
    const out = {};
    for (const part of String(s).split(';')) {
      const i = part.indexOf(':');
      if (i < 0) continue;
      const k = part.slice(0, i).trim().toLowerCase();
      if (k) out[k] = part.slice(i + 1).trim().replace(/\s*!important$/i, '');
    }
    return out;
  }
  function specificity(sel) {
    const s = sel.toLowerCase();
    const a = (s.match(/#[\w-]+/g) || []).length;
    const b = (s.match(/\.[\w-]+/g) || []).length + (s.match(/\[[^\]]*\]/g) || []).length;
    const c = (s.replace(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[a-z-]+(\([^)]*\))?/g, ' ').match(/[a-z]+/g) || []).length;
    return a * 100 + b * 10 + c;
  }
  function rulesOf(dom) {
    const rules = [];
    let i = 0;
    for (const st of dom.querySelectorAll('style')) {
      const text = st.textContent.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--|-->/g, '');
      const re = /([^{}@]+)\{([^{}]*)\}/g;
      let m;
      while ((m = re.exec(text))) {
        for (const one of m[1].split(',')) {
          const sel = one.trim();
          if (!sel || /^@/.test(sel)) continue;
          rules.push({ sel, decl: declOf(m[2]), spec: specificity(sel), i: i++ });
        }
      }
    }
    return rules;
  }
  function styleOf(el, rules) {
    const hits = [];
    for (const r of rules) { try { if (el.matches(r.sel)) hits.push(r); } catch (e) { /* a selector this HTML engine does not match */ } }
    hits.sort((a, b) => a.spec - b.spec || a.i - b.i);
    const out = {};
    for (const h of hits) Object.assign(out, h.decl);
    const inline = el.getAttribute && el.getAttribute('style');
    if (inline) Object.assign(out, declOf(inline));
    return out;
  }
  function cellStyle(td, rules) {
    const base = {};
    const chain = [];
    let n = td.parentElement;
    while (n && n.tagName !== 'BODY' && n.tagName !== 'HTML') { chain.push(n); n = n.parentElement; }
    chain.reverse();
    for (const a of chain) {
      const st = styleOf(a, rules);
      for (const k of ['font-family', 'font-size', 'font-weight', 'font-style', 'color', 'text-align', 'text-decoration']) if (st[k]) base[k] = st[k];
    }
    return Object.assign(base, styleOf(td, rules));
  }
  function fontSize(v) {
    if (!v) return null;
    const kw = { 'xx-small': 8, 'x-small': 10, small: 10, medium: 12, large: 14, 'x-large': 18, 'xx-large': 24 };
    if (kw[v]) return kw[v];
    return len(v, 'pt');
  }
  function fontName(v) {
    if (!v) return '';
    const f = v.split(',')[0].replace(/["']/g, '').trim();
    return /^(inherit|initial|serif|sans-serif|monospace)$/i.test(f) ? '' : f;
  }
  function bold(v) { return v === 'bold' || v === 'bolder' || +v >= 600; }
  function alignOf(v) {
    const a = String(v || '').toLowerCase();
    if (a === 'center' || a === 'middle') return 'ctr';
    if (a === 'right' || a === 'end') return 'r';
    if (a === 'justify') return 'just';
    if (a === 'left' || a === 'start') return 'l';
    return '';
  }
  function borderSide(raw) {
    if (!raw) return null;
    const v = raw.trim();
    if (!v || /^(none|hidden|0|0px|0pt)$/i.test(v)) return null;
    const m = /(?:([\d.]+)(px|pt|in|cm|mm)?\s+)?(solid|dotted|dashed|double|groove|ridge|inset|outset)\s+(\S+)/i.exec(v);
    if (!m) return null;
    const dash = /dot/i.test(m[3]) && !/dash/i.test(m[3]) ? 'dot' : /dash/i.test(m[3]) ? 'dash' : 'solid';
    return { c: cssColor(m[4]) || '#000000', w: Math.max(0.25, m[1] ? len(m[1] + (m[2] || 'pt')) : 0.75), dash };
  }
  function bordersOf(st) {
    const out = { top: null, right: null, bottom: null, left: null };
    const put = (side, raw) => { if (raw == null) return; out[side] = borderSide(raw); };
    if (st.border) for (const s of ['top', 'right', 'bottom', 'left']) put(s, st.border);
    for (const s of ['top', 'right', 'bottom', 'left']) if (st['border-' + s]) put(s, st['border-' + s]);
    return out.top || out.right || out.bottom || out.left ? out : null;
  }
  function runsOf(td, st) {
    const base = {
      b: bold(st['font-weight']) || td.tagName === 'TH',
      i: /italic|oblique/i.test(st['font-style'] || ''),
      u: /underline/i.test(st['text-decoration'] || ''),
      color: cssColor(st.color) || '',
      font: fontName(st['font-family']),
      sz: fontSize(st['font-size']),
    };
    const runs = [];
    const add = (t, p) => {
      if (!t) return;
      const prev = runs[runs.length - 1];
      if (prev && prev.b === p.b && prev.i === p.i && prev.u === p.u && prev.color === p.color && prev.font === p.font && prev.sz === p.sz) prev.t += t;
      else runs.push(Object.assign({ t }, p));
    };
    const walk = (node, p) => {
      for (const ch of node.childNodes) {
        if (ch.nodeType === 3) { add(ch.data.replace(/\u00a0/g, ' ').replace(/[\t\r\n ]+/g, ' '), p); continue; }
        if (ch.nodeType !== 1 || ch.tagName === 'TABLE' || ch.tagName === 'STYLE' || ch.tagName === 'SCRIPT') continue;
        if (ch.tagName === 'BR') { add('\n', p); continue; }
        const st2 = declOf(ch.getAttribute('style') || '');
        const n = Object.assign({}, p);
        if (ch.tagName === 'B' || ch.tagName === 'STRONG' || bold(st2['font-weight'])) n.b = true;
        if (ch.tagName === 'I' || ch.tagName === 'EM' || /italic|oblique/i.test(st2['font-style'] || '')) n.i = true;
        if (ch.tagName === 'U' || /underline/i.test(st2['text-decoration'] || '')) n.u = true;
        const col = cssColor(st2.color || ch.getAttribute('color'));
        if (col) n.color = col;
        const face = fontName(st2['font-family'] || ch.getAttribute('face'));
        if (face) n.font = face;
        const sz = fontSize(st2['font-size']);
        if (sz) n.sz = sz;
        else if (ch.tagName === 'FONT' && ch.getAttribute('size')) { const k = +ch.getAttribute('size'); if (k >= 1 && k <= 7) n.sz = [0, 8, 10, 12, 14, 18, 24, 36][k]; }
        walk(ch, n);
      }
    };
    walk(td, base);
    let text = runs.map((r) => r.t).join('').replace(/^\s+|\s+$/g, '');
    if (runs.length) { runs[0].t = runs[0].t.replace(/^\s+/, ''); runs[runs.length - 1].t = runs[runs.length - 1].t.replace(/\s+$/, ''); }
    const kept = runs.filter((r) => r.t);
    return { text, runs: kept.length ? kept : [{ t: text, b: base.b, i: base.i, u: base.u, color: base.color, font: base.font, sz: base.sz }] };
  }
  function readCell(td, rules) {
    const st = cellStyle(td, rules);
    const content = runsOf(td, st);
    const fill = cssColor((st['background-color'] || st.background || td.getAttribute('bgcolor') || '').split(/\s+/)[0]);
    return {
      text: content.text, runs: content.runs,
      algn: alignOf(st['text-align'] || td.getAttribute('align')),
      fill: fill && fill !== '#FFFFFF' ? fill : '',
      borders: bordersOf(st),
      colspan: Math.max(1, parseInt(td.getAttribute('colspan') || '1', 10) || 1),
      rowspan: Math.max(1, parseInt(td.getAttribute('rowspan') || '1', 10) || 1),
      width: len(st.width, 'px') || len(td.getAttribute('width'), 'px'),
      hm: false, vm: false,
    };
  }
  function placeholder(flags) {
    return { text: '', runs: [{ t: '' }], algn: '', fill: '', borders: null, colspan: 1, rowspan: 1, width: null, hm: !!flags.hm, vm: !!flags.vm };
  }
  function tableGrid(table, rules) {
    const rowsEl = [...table.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr')];
    if (!rowsEl.length) return null;
    const occ = [];
    const rows = [];
    const colW = [];
    let nCols = 0;
    for (let ri = 0; ri < rowsEl.length; ri++) {
      occ[ri] = occ[ri] || [];
      const slots = [];
      let c = 0;
      const trSt = styleOf(rowsEl[ri], rules);
      for (const td of [...rowsEl[ri].children].filter((x) => x.tagName === 'TD' || x.tagName === 'TH')) {
        while (occ[ri][c]) { slots.push(placeholder(occ[ri][c])); c += 1; }
        const cell = readCell(td, rules);
        const cs = cell.colspan, rs = cell.rowspan;
        slots.push(cell);
        for (let b = 1; b < cs; b++) slots.push(placeholder({ hm: true }));
        if (cell.width && cs === 1) colW[c] = Math.max(colW[c] || 0, cell.width);
        for (let a = 1; a < rs; a++) for (let b = 0; b < cs; b++) {
          occ[ri + a] = occ[ri + a] || [];
          occ[ri + a][c + b] = { hm: b > 0, vm: b === 0 };
        }
        c += cs;
      }
      while (occ[ri][c]) { slots.push(placeholder(occ[ri][c])); c += 1; }
      nCols = Math.max(nCols, c);
      rows.push({ h: len(trSt.height, 'pt') || 0, cells: slots });
    }
    if (!nCols) return null;
    for (const row of rows) while (row.cells.length < nCols) row.cells.push(placeholder({ vm: true }));
    const cols = [];
    for (let i = 0; i < nCols; i++) cols.push(colW[i] || 0);
    return { cols, rows };
  }
  function score(grid) {
    let text = 0, n = 0;
    for (const row of grid.rows) for (const c of row.cells) if (!c.hm && !c.vm) { n++; if ((c.text || '').trim()) text++; }
    return text ? text * 1000 + n : 0;
  }
  OC.count = function (grid) {
    let n = 0;
    if (grid) for (const row of grid.rows) for (const c of row.cells) if (!c.hm && !c.vm) n++;
    return n;
  };
  /** the grid Excel or PowerPoint described, or null when the HTML has no such table */
  OC.grid = function (html) {
    if (!html || !/<table[\s>]/i.test(html)) return null;
    const dom = new DOMParser().parseFromString(html, 'text/html');
    const rules = rulesOf(dom);
    let best = null, bestScore = 0;
    for (const table of dom.querySelectorAll('table')) {
      const g = tableGrid(table, rules);
      const s = g && score(g);
      if (s > bestScore) { best = g; bestScore = s; }
    }
    return best;
  };
  /** tab-separated text, the plain form of a range, as the same grid */
  OC.tsv = function (text) {
    if (!text || !/\t/.test(text)) return null;
    const lines = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '').split('\n');
    const rows = lines.map((line) => line.split('\t').map((t) => ({ text: t, runs: [{ t, b: false, i: false, u: false, color: '', font: '', sz: null }], algn: '', fill: '', borders: null, colspan: 1, rowspan: 1, hm: false, vm: false })));
    const w = Math.max(0, ...rows.map((r) => r.length));
    if (w < 2 || rows.length < 1) return null;
    for (const r of rows) while (r.length < w) r.push({ text: '', runs: [{ t: '' }], algn: '', fill: '', borders: null, colspan: 1, rowspan: 1, hm: false, vm: false });
    return { cols: Array(w).fill(0), rows: rows.map((cells) => ({ h: 0, cells })) };
  };
  function vName(el) {
    const t = (el.localName || el.tagName || '').toLowerCase();
    const i = t.lastIndexOf(':');
    return i >= 0 ? t.slice(i + 1) : t;
  }
  function boxOf(style) {
    const st = declOf(style || '');
    const x = len(st.left, 'pt'), y = len(st.top, 'pt');
    const ml = len(st['margin-left'], 'pt'), mt = len(st['margin-top'], 'pt');
    const w = len(st.width, 'pt'), h = len(st.height, 'pt');
    if (!(w > 0) && !(h > 0)) return null;
    return { x: x != null ? x : ml || 0, y: y != null ? y : mt || 0, w: w || 72, h: h || 36, rot: parseFloat(st.rotation || st['mso-rotate']) || 0 };
  }
  function shapeText(el) {
    const tb = [...el.children].find((c) => vName(c) === 'textbox');
    if (!tb) return null;
    const b = !!tb.querySelector('b, strong'), i = !!tb.querySelector('i, em');
    const fontEl = tb.querySelector('font');
    let font = '', sz = null, color = '';
    if (fontEl) {
      font = fontName(fontEl.getAttribute('face'));
      const k = +fontEl.getAttribute('size');
      if (k >= 1 && k <= 7) sz = [0, 8, 10, 12, 14, 18, 24, 36][k];
      color = cssColor(fontEl.getAttribute('color')) || '';
    }
    const block = tb.querySelector('div, p, td');
    const algn = block ? alignOf(declOf(block.getAttribute('style') || '')['text-align'] || block.getAttribute('align')) : '';
    const text = tb.textContent.replace(/\u00a0/g, ' ').replace(/[ \t]*\n[ \t]*/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return text ? { text, b, i, font, sz, color, algn: algn || 'ctr' } : null;
  }
  /** shapes PowerPoint described in the clipboard's VML, in points */
  OC.shapes = function (html) {
    if (!html || !/<(v:)?(shape|rect|oval|roundrect|line|group)\b/i.test(html)) return [];
    const src = html.replace(/<!--\[if\s+gte\s+vml[^\]]*\]>/gi, '').replace(/<!\[endif\]-->/gi, '');
    const dom = new DOMParser().parseFromString(src, 'text/html');
    if (!dom.body) return [];
    const types = new Map();
    for (const el of dom.body.querySelectorAll('*')) if (vName(el) === 'shapetype' && el.getAttribute('id')) types.set(el.getAttribute('id'), el);
    const out = [];
    const walk = (el, tx) => {
      const name = vName(el);
      if (name === 'shapetype' || name === 'stroke' || name === 'fill' || name === 'imagedata' || name === 'textbox' || name === 'shadow') return;
      if (name === 'group') {
        const box = boxOf(el.getAttribute('style') || '') || { x: 0, y: 0, w: 100, h: 100 };
        const cs = (el.getAttribute('coordsize') || box.w + ',' + box.h).split(/[,\s]+/);
        const co = (el.getAttribute('coordorigin') || '0,0').split(/[,\s]+/);
        const cw = parseFloat(cs[0]) || box.w || 1, ch = parseFloat(cs[1]) || box.h || 1;
        const cox = parseFloat(co[0]) || 0, coy = parseFloat(co[1]) || 0;
        const sx = tx.sx * (box.w / cw), sy = tx.sy * (box.h / ch);
        const child = { ox: tx.ox + box.x * tx.sx - cox * sx, oy: tx.oy + box.y * tx.sy - coy * sy, sx, sy };
        for (const ch of el.children) walk(ch, child);
        return;
      }
      if (!/^(shape|rect|oval|roundrect|line)$/.test(name)) { for (const ch of el.children) walk(ch, tx); return; }
      const box = boxOf(el.getAttribute('style') || '');
      if (!box) return;
      const typeId = (el.getAttribute('type') || '').replace(/^#/, '');
      const ty = types.get(typeId);
      const spt = (el.getAttribute('o:spt') || el.getAttribute('spt') || (ty && (ty.getAttribute('o:spt') || ty.getAttribute('spt'))) || '').trim();
      const geom = TAG[name] || SPT[+spt] || 'rect';
      const filled = (el.getAttribute('filled') || '').toLowerCase();
      const stroked = (el.getAttribute('stroked') || '').toLowerCase();
      const fillcolor = cssColor(el.getAttribute('fillcolor'));
      const isText = spt === '202' || [...el.children].some((c) => vName(c) === 'textbox');
      let fill = null;
      if (filled === 'f' || filled === 'false') fill = { t: 'none' };
      else if (fillcolor) fill = { t: 'solid', c: fillcolor };
      else if (isText) fill = { t: 'none' };
      let line = null;
      if (stroked === 'f' || stroked === 'false') line = { t: 'none' };
      else if (el.getAttribute('strokecolor') || el.getAttribute('strokeweight')) line = { c: cssColor(el.getAttribute('strokecolor')) || '#000000', w: len(el.getAttribute('strokeweight'), 'pt') || 0.75, dash: 'solid' };
      const text = shapeText(el);
      out.push(Object.assign({
        geom, x: tx.ox + box.x * tx.sx, y: tx.oy + box.y * tx.sy, w: Math.max(geom === 'line' ? 0 : 4, box.w * tx.sx), h: Math.max(geom === 'line' ? 0 : 4, box.h * tx.sy), rot: box.rot,
        fill, line, textbox: isText,
      }, text || { text: '' }));
    };
    for (const ch of dom.body.children) walk(ch, { ox: 0, oy: 0, sx: 1, sy: 1 });
    return out.filter((s) => s.w > 0 || s.h > 0);
  };
  function htmlText(html) {
    if (!html) return false;
    const dom = new DOMParser().parseFromString(html, 'text/html');
    if (!dom.body) return false;
    const clone = dom.body.cloneNode(true);
    clone.querySelectorAll('img, style, script, meta, link, title').forEach((n) => n.remove());
    return !!(clone.textContent || '').replace(/\u00a0/g, ' ').trim();
  }
  /**
   * What to paste. kind is 'table' (a grid), 'cell' (one cell of text), 'shapes', 'picture',
   * 'html' (other formatted text) or 'text'. hasImage: the clipboard also holds the preview bitmap.
   */
  OC.classify = function (html, text, hasImage) {
    html = html || '';
    text = text || '';
    const grid = OC.grid(html);
    const n = OC.count(grid);
    if (grid && n > 1) return { kind: 'table', grid };
    const shapes = OC.shapes(html);
    if (shapes.length) return { kind: 'shapes', shapes };
    if (hasImage && !htmlText(html)) {
      const tsv = OC.tsv(text);
      if (tsv && OC.count(tsv) > 1) return { kind: 'table', grid: tsv };
      return { kind: 'picture' };
    }
    if (grid && n === 1) return { kind: 'cell', grid };
    if (html && htmlText(html)) return { kind: 'html' };
    if (text) return { kind: 'text', text };
    if (hasImage) return { kind: 'picture' };
    return { kind: 'empty' };
  };
})();
