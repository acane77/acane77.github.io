/* Matheuse — workbook table styles and named cell styles, with theme-based presets and gallery samples. */
(function (root) {
  'use strict';
  const L = root.L;
  const M = L.model;
  const TS = (L.tstyle = {});
  const solid = (hex) => ({ pattern: 'solid', fg: M.rgb(hex) });
  const line = (hex, style) => ({ style: style || 'thin', color: M.rgb(hex) });
  const tint = (hex, t) => M.applyTint(hex, t);
  const cache = new Map();
  /** theme colour for accent index k (0 = the dark text colour) */
  function accent(wb, k) {
    const th = (wb && wb.theme && wb.theme.colors) || M.DEFAULT_THEME.colors;
    return k === 0 ? th[1] || '#000000' : th[3 + k] || M.DEFAULT_THEME.colors[3 + k];
  }
  /** built-in style spec by name */
  function builtin(wb, name) {
    const m = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(name);
    if (!m) return null;
    const kind = m[1], n = +m[2];
    const k = (n - 1) % 7;
    const a = accent(wb, k);
    const grayish = k === 0;
    const pale = grayish ? '#D9D9D9' : tint(a, 0.8), pale2 = grayish ? '#BFBFBF' : tint(a, 0.6), mid = grayish ? '#808080' : tint(a, 0.4);
    const W = '#FFFFFF';
    if (kind === 'Light') {
      if (n <= 7) return { whole: { border: { t: line(a), b: line(a) } }, header: { font: { b: true, color: grayish ? undefined : M.rgb(tint(a, -0.25)) }, border: { b: line(a) } }, total: { font: { b: true }, border: { t: line(a) } }, band1: { fill: solid(pale), font: { color: grayish ? undefined : M.rgb(tint(a, -0.25)) } }, band2: { font: { color: grayish ? undefined : M.rgb(tint(a, -0.25)) } }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
      if (n <= 14) return { whole: { border: { t: line(a), b: line(a), l: line(a), r: line(a) } }, header: { fill: solid(a), font: { b: true, color: M.rgb(W) } }, total: { font: { b: true }, border: { t: line(a, 'double') } }, band1: { border: { t: line(a), b: line(a) } }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
      return { whole: { border: { t: line(a), b: line(a), l: line(a), r: line(a) } }, inner: line(a), header: { font: { b: true }, border: { b: line(a, 'medium') } }, total: { font: { b: true }, border: { t: line(a, 'double') } }, band1: { fill: solid(pale) }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
    }
    if (kind === 'Medium') {
      if (n <= 7) return { whole: { border: { t: line(mid), b: line(mid), l: line(mid), r: line(mid) } }, innerH: line(mid), header: { fill: solid(a), font: { b: true, color: M.rgb(W) } }, total: { font: { b: true }, border: { t: line(a, 'double') } }, band1: { fill: solid(pale) }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
      if (n <= 14) return { whole: { fill: solid(pale), border: { innerH: true } }, innerH: line(W), innerV: line(W), header: { fill: solid(a), font: { b: true, color: M.rgb(W) }, border: { b: line(W, 'medium') } }, total: { fill: solid(a), font: { b: true, color: M.rgb(W) }, border: { t: line(W, 'medium') } }, band1: { fill: solid(pale2) }, firstCol: { fill: solid(a), font: { b: true, color: M.rgb(W) } }, lastCol: { fill: solid(a), font: { b: true, color: M.rgb(W) } } };
      if (n <= 21) return { whole: { border: { t: line('#000000', 'medium'), b: line('#000000', 'medium') } }, header: { fill: solid(a), font: { b: true, color: M.rgb(W) }, border: { b: line('#000000', 'medium') } }, total: { font: { b: true }, border: { t: line('#000000', 'double') } }, band1: { fill: solid(pale2) }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
      return { whole: { fill: solid(pale), border: { t: line(mid), b: line(mid), l: line(mid), r: line(mid) } }, inner: line(mid), header: { font: { b: true } }, total: { font: { b: true }, border: { t: line(a, 'double') } }, band1: { fill: solid(pale2) }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
    }
    /* Dark */
    if (n <= 7) { const dark = grayish ? '#404040' : tint(a, -0.25); return { whole: { fill: solid(a), font: { color: M.rgb(W) } }, header: { fill: solid('#000000'), font: { b: true, color: M.rgb(W) }, border: { b: line(W, 'medium') } }, total: { fill: solid(tint(a, -0.5)), font: { b: true, color: M.rgb(W) }, border: { t: line(W, 'double') } }, band1: { fill: solid(dark) }, firstCol: { fill: solid(dark), font: { b: true, color: M.rgb(W) } }, lastCol: { fill: solid(dark), font: { b: true, color: M.rgb(W) } } }; }
    const pairs = [[accent(wb, 0), accent(wb, 1)], [accent(wb, 1), accent(wb, 2)], [accent(wb, 3), accent(wb, 4)], [accent(wb, 5), accent(wb, 6)]];
    const [p1, p2] = pairs[(n - 8) % 4];
    return { whole: { fill: solid(tint(p2, 0.8)) }, header: { fill: solid(p1), font: { b: true, color: M.rgb(W) } }, total: { fill: solid(tint(p2, 0.8)), font: { b: true }, border: { t: line('#000000', 'double') } }, band1: { fill: solid(tint(p2, 0.6)) }, firstCol: { font: { b: true } }, lastCol: { font: { b: true } } };
  }
  /** custom table style from the workbook's tableStyles (dxf-based) */
  function custom(wb, name) {
    const ts = wb.tableStyles && wb.tableStyles.custom && wb.tableStyles.custom.find((t) => t.name === name);
    if (!ts) return null;
    const map = { wholeTable: 'whole', headerRow: 'header', totalRow: 'total', firstRowStripe: 'band1', secondRowStripe: 'band2', firstColumn: 'firstCol', lastColumn: 'lastCol', firstColumnStripe: 'colBand1', secondColumnStripe: 'colBand2',
      firstHeaderCell: 'firstHeader', lastHeaderCell: 'lastHeader', firstTotalCell: 'firstTotal', lastTotalCell: 'lastTotal' };
    const spec = {};
    for (const e of ts.elements) {
      const key = map[e.type];
      if (!key || e.dxf < 0) continue;
      const d = wb.dxfs[e.dxf];
      if (!d) continue;
      const part = {};
      if (d.fill && (d.fill.fg || d.fill.bg)) part.fill = { pattern: 'solid', fg: d.fill.fg || d.fill.bg };
      if (d.font) part.font = d.font;
      if (d.border) { part.border = {}; for (const k of ['t', 'b', 'l', 'r']) if (d.border[k]) part.border[k] = d.border[k]; if (key === 'whole') { if (d.border.h) spec.innerH = d.border.h; if (d.border.v) spec.innerV = d.border.v; } }
      spec[key] = part;
      if (/^(colBand|band)/.test(key)) spec[key + 'Size'] = e.size || 1;
    }
    return spec;
  }
  function specFor(wb, name) {
    const k = wb.id + '|' + name;
    if (cache.has(k)) return cache.get(k);
    const s = custom(wb, name) || builtin(wb, name);
    cache.set(k, s);
    return s;
  }
  TS.reset = () => cache.clear();
  const firstStripe = (offset, a = 1, b = 1) => offset % (a + b) < a;
  const merge = (out, part) => {
    if (!part) return;
    if (part.fill) out.fill = part.fill;
    if (part.font) out.font = Object.assign({}, out.font || {}, part.font);
    if (part.border) { out.border = Object.assign({}, out.border || {}); for (const k of ['t', 'b', 'l', 'r']) if (part.border[k]) out.border[k] = part.border[k]; }
  };
  TS.at = function (sh, r, c) {
    const wb = sh.wb;
    if (!wb.tables.length) return null;
    const t = wb.tableAt(sh, r, c);
    if (!t || !t.style || !t.style.name) return null;
    return TS.sample(wb, t.style, t.ref, r, c, t.header !== false, t.totals);
  };
  TS.sample = function (wb, style, ref, r, c, hasHead = true, totals = false, draft = false) {
    const spec = draft ? custom(wb, style.name) : specFor(wb, style.name);
    if (!spec) return null;
    const header = hasHead && r === ref.r1;
    const total = !!totals && r === ref.r2;
    const out = {};
    /* whole-table outline and inner lines */
    if (spec.whole) {
      const w = spec.whole;
      if (w.fill) out.fill = w.fill;
      if (w.font) out.font = Object.assign({}, w.font);
      const b = {};
      if (w.border) { if (r === ref.r1 && w.border.t) b.t = w.border.t; if (r === ref.r2 && w.border.b) b.b = w.border.b; if (c === ref.c1 && w.border.l) b.l = w.border.l; if (c === ref.c2 && w.border.r) b.r = w.border.r; }
      const ih = spec.innerH || spec.inner, iv = spec.innerV || spec.inner;
      if (ih && r < ref.r2) b.b = b.b || ih;
      if (ih && r > ref.r1) b.t = b.t || ih;
      if (iv && c < ref.c2) b.r = b.r || iv;
      if (iv && c > ref.c1) b.l = b.l || iv;
      if (Object.keys(b).length) out.border = b;
    }
    if (!header && !total) {
      const st = style;
      const di = r - ref.r1 - (hasHead ? 1 : 0);
      if (st.rowStripes) merge(out, firstStripe(di, spec.band1Size, spec.band2Size) ? spec.band1 : spec.band2);
      if (st.colStripes) merge(out, firstStripe(c - ref.c1, spec.colBand1Size, spec.colBand2Size) ? spec.colBand1 : spec.colBand2);
      if (st.first && c === ref.c1) merge(out, spec.firstCol);
      if (st.last && c === ref.c2) merge(out, spec.lastCol);
    }
    if (header) {
      merge(out, spec.header);
      if (c === ref.c1) merge(out, spec.firstHeader);
      if (c === ref.c2) merge(out, spec.lastHeader);
    }
    if (total) {
      merge(out, spec.total);
      if (c === ref.c1) merge(out, spec.firstTotal);
      if (c === ref.c2) merge(out, spec.lastTotal);
    }
    return out.fill || out.font || out.border ? out : null;
  };
  TS.NAMES = [].concat(Array.from({ length: 21 }, (_, i) => 'TableStyleLight' + (i + 1)), Array.from({ length: 28 }, (_, i) => 'TableStyleMedium' + (i + 1)), Array.from({ length: 11 }, (_, i) => 'TableStyleDark' + (i + 1)));

  const CS = L.cellStyle = {};
  CS.parts = Object.keys(M.STYLE_APPLY);
  const entry = (id, name, props, includes) => ({ builtinId: id, name, props, includes });
  const rgb = M.rgb;
  const theme = (index, tint) => ({ theme: index, tint });
  const fill = (color) => ({ pattern: 'solid', fg: color });
  const fontFill = (color, background) => ({ font: { color: rgb(color) }, fill: fill(rgb(background)) });
  const cellAccent = (index, amount) => {
    const n = index + 1, id = 29 + 4 * index + (amount ? amount / 20 : 0);
    const label = amount === 20 ? L.t('20% - Accent{0}', n) : amount === 40 ? L.t('40% - Accent{0}', n) : amount === 60 ? L.t('60% - Accent{0}', n) : L.t('Accent{0}', n);
    const name = (amount ? amount + '% - ' : '') + 'Accent' + n;
    return { ...entry(id, name, { font: { color: theme(amount ? 1 : 0) }, fill: fill(theme(4 + index, amount ? 1 - amount / 100 : undefined)) }, ['font', 'fill']), label };
  };
  const number = (id, name, nf) => entry(id, name, { nf }, ['nf']);
  const head = (id, name, size, weight, rule) => entry(id, name,
    { font: { scheme: 'major', sz: size, b: weight, color: theme(3) }, border: rule ? { b: { style: rule, color: theme(4) } } : null }, rule ? ['font', 'border'] : ['font']);
  const fixed = (id, name, props) => entry(id, name, props, Object.keys(props));
  const edge = { style: 'thin', color: rgb('#7F7F7F') };
  const box = { t: edge, l: edge, r: edge, b: edge };
  CS.groups = () => [
    [L.N('Good, Bad and Neutral'), [
      entry(0, L.N('Normal')), fixed(27, L.N('Bad'), fontFill('#9C0006', '#FFC7CE')), fixed(26, L.N('Good'), fontFill('#006100', '#C6EFCE')),
      fixed(28, L.N('Neutral'), fontFill('#9C6500', '#FFEB9C'))]],
    [L.N('Data and Model'), [
      fixed(22, L.N('Calculation'), { ...fontFill('#FA7D00', '#F2F2F2'), font: { color: rgb('#FA7D00'), b: true }, border: box }),
      fixed(23, L.N('Check Cell'), { font: { color: theme(0), b: true }, fill: fill(rgb('#A5A5A5')), border: box }),
      fixed(53, L.N('Explanatory Text'), { font: { i: true, color: rgb('#7F7F7F') } }),
      fixed(20, L.N('Input'), { ...fontFill('#3F3F76', '#FFCC99'), border: box }),
      fixed(24, L.N('Linked Cell'), { font: { color: rgb('#FA7D00') }, border: { b: { style: 'double', color: rgb('#FA7D00') } } }),
      fixed(10, L.N('Note'), { fill: fill(rgb('#FFFFCC')), border: box }),
      fixed(21, L.N('Output'), { font: { b: true, color: rgb('#3F3F3F') }, fill: fill(rgb('#F2F2F2')), border: box }),
      fixed(11, L.N('Warning Text'), { font: { color: rgb('#FF0000') } })]],
    [L.N('Titles and Headings'), [
      head(16, L.N('Heading 1'), 15, true, 'medium'), head(17, L.N('Heading 2'), 13, true, 'thin'),
      head(18, L.N('Heading 3'), 11, true, 'thin'), head(19, L.N('Heading 4'), 11, true),
      head(15, L.N('Title'), 18, false),
      fixed(25, L.N('Total'), { font: { b: true }, border: { t: { style: 'thin', color: theme(4) }, b: { style: 'double', color: theme(4) } } })]],
    [L.N('Themed Cell Styles'), [20, 40, 60, 0].flatMap((amount) => Array.from({ length: 6 }, (_, i) => cellAccent(i, amount)))],
    [L.N('Number Format'), [
      number(3, L.N('Comma'), L.numfmt.BUILTIN[43]), number(6, L.N('Comma [0]'), L.numfmt.BUILTIN[41]),
      number(4, L.N('Currency'), L.numfmt.BUILTIN[44]), number(7, L.N('Currency [0]'), L.numfmt.BUILTIN[42]), number(5, L.N('Percent'), '0%')]],
  ];
  CS.resolve = (wb, preset) => {
    const exact = wb.cellStyles.find((c) => c.builtinId === preset.builtinId && preset.builtinId != null)
      || wb.cellStyles.find((c) => c.name.toLowerCase() === preset.name.toLowerCase());
    const label = preset.label || (preset.builtinId != null ? L.t(preset.name) : undefined);
    if (exact) return { ...preset, ...exact, label, value: wb.styles.get(exact.style), stored: true };
    return { ...preset, label, value: M.mergeStyle(wb.styles.get(0), preset.props || {}) };
  };
  CS.save = (wb, def) => {
    const old = wb.cellStyles, same = (x) => x.name.toLowerCase() === def.name.toLowerCase();
    const prior = old.find(same);
    const record = { ...prior, name: prior?.name || def.name, style: wb.styles.add(def.value), includes: def.includes, builtinId: def.builtinId ?? prior?.builtinId };
    wb.cellStyles = old.filter((x) => !same(x)).concat(record);
    const list = wb.cellStyles;
    wb.undo.op(() => { wb.cellStyles = old; }, () => { wb.cellStyles = list; });
    return record;
  };
  CS.apply = (sh, ranges, def) => {
    const wb = sh.wb;
    L.ops.tx(wb, L.N('Cell Styles'), () => {
      if (!def.stored && def.builtinId !== 0) CS.save(wb, def);
      L.ops.format(sh, ranges, (base) => {
        const next = { ...base };
        for (const k of def.includes || CS.parts) next[k] = def.value[k];
        if (def.builtinId === 0) delete next.xs;
        else next.xs = def.name;
        return wb.styles.add(next);
      });
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
