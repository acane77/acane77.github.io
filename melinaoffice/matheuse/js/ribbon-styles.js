/* Matheuse — Styles menus and the Home ribbon gallery. Workbook styles and rules use the sheet's theme. */
(function () {
  'use strict';
  const L = window.L, { h, ui, model: M, ops: O, formula: F, layout: LY, dlg: D, cellStyle: CS, tstyle: TS } = L;
  const N = L.N;
  const S = L.ribbonStyles = {};
  const G = () => L.grid;
  const sheet = () => G().sheet();
  const book = () => G().wb;
  const warn = (text) => ui.msg(text, { icon: 'warn' });
  const invalid = (text) => { warn(text); return false; };
  const refresh = () => { G().paint(); G().syncObjects(); ui.refresh(); };
  const area = (r) => ({ r1: r.r1, c1: r.c1, r2: r.r2, c2: r.c2 });
  const ranges = () => G().ranges().map(area);
  const finishEdit = () => !L.editor.active || L.editor.commit();
  const permitted = () => finishEdit() && !G().guardProtect('formatCells');
  let fieldId = 0;
  const input = (value) => h('input', { id: 'ms-field-' + ++fieldId, type: 'text', value, translate: 'no' });
  const option = (id, label) => [id, label];
  const action = (label, run, icon) => ({ label, icon, run });
  const ok = (onClick) => ({ label: 'OK', primary: true, onClick });
  const cancel = { label: 'Cancel' };

  function paintSample(wb, sample, value) {
    const f = value?.font, fill = value?.fill, border = value?.border;
    if (f?.color) sample.style.color = M.colorHex(wb, f.color);
    if (f?.b) sample.style.fontWeight = 'bold';
    if (f?.i) sample.style.fontStyle = 'italic';
    if (fill?.fg || fill?.bg) sample.style.background = M.colorHex(wb, fill.fg || fill.bg);
    for (const [k, side] of [['t', 'Top'], ['r', 'Right'], ['b', 'Bottom'], ['l', 'Left']]) {
      const line = border?.[k];
      if (!line || line.style === 'none') continue;
      const width = line.style === 'double' ? 3 : /medium|thick/.test(line.style) ? 2 : 1;
      sample.style['border' + side] = width + 'px ' + (width === 3 ? 'double' : 'solid') + ' ' + M.colorHex(wb, line.color, '#000000');
    }
    return sample;
  }

  function tile(label, body, run, raw = false) {
    const b = h('button', { type: 'button', class: 'ms-tile', title: raw ? label : L.t(label), 'aria-label': raw ? label : L.t(label), translate: raw ? 'no' : null }, body);
    b.addEventListener('click', run);
    return b;
  }
  const tableSample = (wb, name, draft = false) => {
    const sample = h('span', { class: 'ms-table-preview', 'aria-hidden': 'true' });
    const ref = { r1: 0, c1: 0, r2: 4, c2: 4 }, style = { name, rowStripes: true };
    for (let r = 0; r <= ref.r2; r++) for (let c = 0; c <= ref.c2; c++) {
      sample.append(paintSample(wb, h('span'), TS.sample(wb, style, ref, r, c, true, false, draft)));
    }
    return sample;
  };

  function createTable(styleName) {
    if (!finishEdit()) return;
    const sh = sheet(), wb = sh.wb, sel = G().sel();
    const selected = area(G().range());
    const one = selected.r1 === selected.r2 && selected.c1 === selected.c2;
    const t = wb.tableAt(sh, sel.r, sel.c);
    if (G().ranges().length !== 1) return warn(N('Select a rectangular range of cells for the table.'));
    if (t && M.rangeContains(t.ref, selected.r1, selected.c1) && M.rangeContains(t.ref, selected.r2, selected.c2)) {
      if (permitted()) { O.setTableStyle(t, styleName); refresh(); }
      return;
    }
    if (sh.protection) return warn(N('A table cannot be created on a protected sheet.'));
    const initial = one ? O.currentRegion(sh, sel.r, sel.c) : selected;
    let ref = F.absRangeName(initial), headers = O.guessHeader(sh, initial), checkedByUser = false;
    const dialog = (picking) => {
      if (G().wb !== wb || sheet() !== sh) return;
      const range = input(ref);
      const choose = ui.button(picking ? N('Use Selection') : N('Select range'), () => {
        if (picking) { win.buttons[0].click(); return; }
        ref = range.value;
        win.close();
        dialog(true);
      });
      const check = ui.check('&My table has headers', headers, (value) => { headers = value; checkedByUser = true; });
      const update = () => {
        if (!picking || G().wb !== wb || sheet() !== sh || G().ranges().length !== 1) return;
        range.value = F.absRangeName(G().range());
        if (!checkedByUser) check.input.checked = headers = O.guessHeader(sh, G().range());
      };
      const off = picking ? L.bus.on('selection', update) : null;
      const win = ui.dialog({
        title: 'Create Table', width: 380, modeless: picking, focus: range,
        body: h('div', { class: 'col' }, ui.field('Where is the data for your table?', h('span', { class: 'ms-range' }, range, choose)), check),
        onClose: () => off?.(),
        buttons: [ok(() => {
          if (G().wb !== wb || sheet() !== sh) {
            warn(N('Return to the worksheet where you started creating the table.'));
            return false;
          }
          const parsed = D.parseRef(range.value, false, true);
          if (!parsed || parsed.sheet !== sh) return invalid(N('Enter one cell range on the current worksheet.'));
          if (picking) { ref = range.value; win.close(); dialog(false); return false; }
          try {
            const table = O.createTable(sh, area(parsed), headers, styleName);
            G().selectRange(table.ref, { r: table.ref.r1 + 1, c: table.ref.c1 });
            refresh();
          } catch (e) { warn(e.message); return false; }
        }), cancel],
      });
      range.addEventListener('change', () => {
        const parsed = D.parseRef(range.value, false, true);
        if (!checkedByUser && parsed?.sheet === sh) check.input.checked = headers = O.guessHeader(sh, parsed);
      });
    };
    dialog(false);
  }

  const tableGroups = [
    ['Light', N('Light|table styles'), 21], ['Medium', N('Medium|table styles'), 28], ['Dark', N('Dark|table styles'), 11],
  ];
  function tableStyleItems() {
    const wb = book();
    if (!wb) return [];
    const groups = [];
    const custom = wb.tableStyles?.custom.filter((t) => t.table);
    if (custom?.length) groups.push([N('Custom'), custom.map((t) => t.name), true]);
    let start = 0;
    for (const [, label, count] of tableGroups) { groups.push([label, TS.NAMES.slice(start, start + count)]); start += count; }
    return [
      ...groups.flatMap(([label, names, raw]) => [
        { heading: label },
        { custom: (close) => h('div', { class: 'ms-gallery ms-table-gallery' }, ...names.map((name) => {
          const match = /^TableStyle(Light|Medium|Dark)(\d+)$/.exec(name);
          const title = raw ? name : L.t('Table Style {0} {1}', L.t(tableGroups.find(([kind]) => kind === match[1])[1]), match[2]);
          return tile(title, tableSample(wb, name), () => { close(); createTable(name); }, true);
        })) },
      ]),
      '-', action(N('New Table Style...'), newTableStyle, 'table'),
    ];
  }
  S.tableGallery = { items: tableStyleItems, cls: 'cs-pop ms-styles-menu', onOpen: (menu) => ui.galleryKeys(menu, '.ms-gallery', '.ms-tile') };
  S.tableMenu = (rect) => ui.openMenu(S.tableGallery.items, rect, S.tableGallery);

  const tableElements = [
    ['wholeTable', N('Whole Table')], ['headerRow', N('Header Row')], ['totalRow', N('Total Row')],
    ['firstRowStripe', N('First Row Stripe')], ['secondRowStripe', N('Second Row Stripe')],
    ['firstColumnStripe', N('First Column Stripe')], ['secondColumnStripe', N('Second Column Stripe')],
    ['firstColumn', N('First Column')], ['lastColumn', N('Last Column')],
    ['firstHeaderCell', N('First Header Cell')], ['lastHeaderCell', N('Last Header Cell')],
    ['firstTotalCell', N('First Total Cell')], ['lastTotalCell', N('Last Total Cell')],
  ];
  function newTableStyle() {
    if (!finishEdit()) return;
    const wb = book(), old = wb.tableStyles;
    const known = (n) => TS.NAMES.some((t) => t.toLowerCase() === n.toLowerCase()) || old?.custom.some((t) => t.name.toLowerCase() === n.toLowerCase());
    let n = 1;
    while (known('Table Style ' + n)) n++;
    const name = input('Table Style ' + n), preview = h('div', { class: 'ms-editor-preview' });
    let element = 'wholeTable';
    const pieces = new Map();
    const definitions = () => [...pieces].map(([type, dxf], i) => ({ type, dxf: i, size: 1 }));
    const draw = () => {
      const draft = { theme: wb.theme, dxfs: [...pieces.values()], tableStyles: { custom: [{ name: 'draft', elements: definitions() }] } };
      preview.replaceChildren(tableSample(draft, 'draft', true));
    };
    const select = ui.select(tableElements, element, (v) => { element = v; });
    let defaultStyle = false;
    draw();
    ui.dialog({
      title: 'New Table Style', width: 390,
      body: h('div', { class: 'col' }, ui.field('&Name:', name), ui.field('Table &Element:', select), ui.group('Preview', preview),
        h('div', { class: 'row' }, ui.button('&Format...', () => D.cfFormat(pieces.get(element), (value) => { if (Object.keys(value).length) pieces.set(element, value); else pieces.delete(element); draw(); })),
          ui.button('&Clear', () => { pieces.delete(element); draw(); })),
        ui.check('Set as default table style for this document', false, (v) => { defaultStyle = v; })),
      buttons: [ok(() => {
        const value = name.value.trim();
        if (!value || value.length > 255 || known(value)) return invalid(N('Enter a unique style name of no more than 255 characters.'));
        if (!pieces.size) return invalid(N('Format at least one table element.'));
        O.tx(wb, N('New Table Style'), () => {
          const beforeDxfs = wb.dxfs, dxfs = beforeDxfs.concat([...pieces.values()]);
          const elements = definitions().map((e) => ({ ...e, dxf: e.dxf + beforeDxfs.length }));
          const next = { ...old, def: defaultStyle ? value : old?.def, custom: [...(old?.custom || []), { name: value, pivot: false, table: true, elements }] };
          const set = (styles, differentials) => { wb.tableStyles = styles; wb.dxfs = differentials; TS.reset(); };
          set(next, dxfs);
          wb.undo.op(() => set(old, beforeDxfs), () => set(next, dxfs));
        });
        refresh();
      }), cancel],
    });
  }

  function cellTile(wb, def, close) {
    const label = def.label || def.name;
    const sample = paintSample(wb, h('span', { class: 'ms-cell-preview', text: def.label || (def.builtinId == null ? label : L.t(label)), translate: 'no' }), def.value);
    if (def.value.font?.sz) sample.style.fontSize = Math.max(11, Math.min(19, def.value.font.sz + 1)) + 'px';
    const control = tile(def.builtinId == null || def.label ? label : L.t(label), sample, () => {
      close?.();
      if (!permitted()) return;
      CS.apply(sheet(), ranges(), CS.resolve(book(), def));
      refresh();
      G().focus();
    }, true);
    control.dataset.cellStyle = def.name;
    return control;
  }
  function markActiveStyle(container) {
    const sh = sheet(), { r, c } = G().sel();
    const name = LY.styleOf(sh, r, c, sh.get(r, c)).xs || sh.wb.cellStyles.find((style) => style.builtinId === 0)?.name || 'Normal';
    for (const control of container.querySelectorAll('[data-cell-style]')) {
      control.setAttribute('aria-pressed', String(control.dataset.cellStyle === name));
    }
  }

  function cellStyleItems() {
    const wb = book();
    if (!wb) return [];
    const groups = CS.groups();
    const custom = wb.cellStyles.filter((c) => c.builtinId == null && !c.hidden);
    if (custom.length) groups.unshift([N('Custom'), custom]);
    return [
      ...groups.flatMap(([label, styles]) => [
        { heading: label },
        { custom: (close) => h('div', { class: 'ms-gallery ms-cell-gallery' }, ...styles.map((def) => cellTile(wb, CS.resolve(wb, def), close))) },
      ]),
      '-', action(N('New Cell Style...'), newCellStyle, 'stylesPane'), action(N('Merge Styles...'), mergeStyles, 'stylesPane'),
    ];
  }
  S.cellGallery = { items: cellStyleItems, cls: 'cs-pop ms-styles-menu', onOpen: (menu) => {
    ui.galleryKeys(menu, '.ms-gallery', '.ms-tile');
    markActiveStyle(menu);
  } };
  S.cellMenu = (rect) => ui.openMenu(S.cellGallery.items, rect, S.cellGallery);

  S.cellStrip = () => {
    const tiles = h('div', { class: 'ms-cell-strip-tiles' });
    const controls = h('div', { class: 'ms-cell-strip-controls' });
    const strip = h('div', { class: 'ms-cell-strip', 'aria-label': 'Cell Styles' }, tiles, controls);
    let page = 0, current, definitions, theme;
    const pageButton = (label, text, run) => h('button', { type: 'button', 'aria-label': label, title: label, onclick: run }, text);
    const up = pageButton(N('Previous styles'), '▴', () => { page--; draw(); });
    const down = pageButton(N('Next styles'), '▾', () => { page++; draw(); });
    const more = pageButton(N('Cell Styles'), '⌄', () => S.cellMenu(strip.getBoundingClientRect()));
    more.setAttribute('aria-haspopup', 'menu');
    controls.append(up, down, more);
    function draw() {
      const wb = book();
      if (!wb) return;
      if (current !== wb) page = 0;
      current = wb;
      definitions = wb.cellStyles;
      theme = wb.theme;
      const all = CS.groups().flatMap(([, entries]) => entries).concat(wb.cellStyles.filter((c) => c.builtinId == null && !c.hidden));
      page = Math.max(0, Math.min(page, Math.ceil(all.length / 4) - 1));
      tiles.replaceChildren(...all.slice(page * 4, page * 4 + 4).map((def) => cellTile(wb, CS.resolve(wb, def))));
      markActiveStyle(tiles);
      up.disabled = page === 0;
      down.disabled = (page + 1) * 4 >= all.length;
    }
    L.bus.on('selection', () => { if (strip.isConnected && current === book() && current) markActiveStyle(tiles); });
    L.bus.on('ui-refresh', () => {
      const wb = book();
      if (current !== wb || definitions !== wb?.cellStyles || theme !== wb?.theme) draw();
      else if (wb && strip.isConnected) markActiveStyle(tiles);
    });
    draw();
    return strip;
  };

  function newCellStyle() {
    if (!finishEdit()) return;
    const wb = book(), sh = sheet(), { r, c } = G().sel();
    let n = 1;
    const presets = CS.groups().flatMap(([, entries]) => entries);
    const used = (name) => [...presets, ...wb.cellStyles].some((x) => x.name.toLowerCase() === name.toLowerCase());
    while (used('Style ' + n)) n++;
    const name = input('Style ' + n);
    const base = { ...LY.styleOf(sh, r, c, sh.get(r, c)) };
    delete base.xs;
    let value = base;
    const includes = new Set(CS.parts);
    const group = h('div', { class: 'col ms-includes' });
    const horizontal = {
      general: N('General'), left: N('Left (Indent)'), center: N('Center'), right: N('Right (Indent)'),
      fill: N('Fill'), justify: N('Justify'), centerContinuous: N('Center Across Selection'), distributed: N('Distributed (Indent)'),
    };
    const vertical = { top: N('Top'), center: N('Center'), bottom: N('Bottom'), justify: N('Justify'), distributed: N('Distributed') };
    const draw = () => {
      const f = value.font || {}, a = value.align || {};
      const alignment = !a.h && !a.v ? L.t('General, Bottom Aligned')
        : L.t('{0}, {1} aligned', L.t(horizontal[a.h] || horizontal.general), L.t(vertical[a.v] || vertical.bottom));
      const number = value.nf && value.nf !== 'General' ? value.nf : L.t('General');
      const descriptions = [
        ['nf', L.t('Number: {0}', number)],
        ['align', L.t('Alignment: {0}', alignment)],
        ['font', L.t('Font: {0}', LY.fontName(wb, f) + ' ' + (f.sz || 10))],
        ['border', L.t('Border: {0}', value.border ? L.t('Borders') : L.t('No Borders'))],
        ['fill', L.t('Fill: {0}', value.fill ? L.t('Shaded') : L.t('No Shading'))],
        ['prot', L.t('Protection: {0}', value.prot?.locked === false ? L.t('Unlocked') : L.t('Locked'))],
      ];
      group.replaceChildren(...descriptions.map(([key, label]) => ui.check(label.replaceAll('&', '&&'), includes.has(key), (v) => { if (v) includes.add(key); else includes.delete(key); })));
    };
    draw();
    ui.dialog({ title: 'Style', width: 400,
      body: h('div', { class: 'col' }, ui.field('&Style name:', name),
        h('div', { class: 'ms-style-format' }, ui.button('&Format...', () => D.formatCells(0, { style: value, apply: (style) => { value = style; draw(); } }))),
        ui.group('Style Includes (By Example)', group)),
      buttons: [ok(() => {
        const entry = name.value.trim();
        if (!entry || entry.length > 255 || used(entry)) return invalid(N('Enter a unique style name of no more than 255 characters.'));
        O.tx(wb, N('New Cell Style'), () => CS.save(wb, { name: entry, value, includes: [...includes] }));
        refresh();
      }), cancel],
    });
  }

  function mergeStyles() {
    if (!finishEdit()) return;
    const wb = book(), sources = L.app.books.filter((b) => b.wb !== wb);
    if (!sources.length) return warn(N('Open another workbook to merge its cell styles.'));
    const select = h('select', { translate: 'no' }, ...sources.map((b, i) => h('option', { value: String(i), text: b.name })));
    ui.dialog({ title: 'Merge Styles', width: 350, body: ui.field('&Merge styles from:', select),
      buttons: [ok(() => {
        const source = sources[Number(select.value)].wb;
        const styles = source.cellStyles.filter((c) => !c.hidden && c.builtinId !== 0);
        if (!styles.length) return invalid(N('The selected workbook has no cell styles to merge.'));
        const sameName = (def) => wb.cellStyles.some((c) => c.name.toLowerCase() === def.name.toLowerCase());
        const merge = (replace) => {
          O.tx(wb, N('Merge Styles'), () => {
            for (const def of styles) if (replace || !sameName(def)) CS.save(wb, { ...def, value: source.styles.get(def.style) });
          });
          refresh();
        };
        if (styles.some(sameName)) ui.msg('Replace existing cell styles with the same name?', { buttons: [N('&Replace'), N('&Keep Existing'), 'Cancel'] }).then((choice) => {
          if (choice === 0 || choice === 1) merge(choice === 0);
        });
        else merge(false);
      }), cancel],
    });
  }

  const comparisons = [
    ['greaterThan', N('Greater Than...')], ['lessThan', N('Less Than...')], ['between', N('Between...')],
    ['equal', N('Equal To...')], ['containsText', N('Text that Contains...')],
    ['timePeriod', N('A Date Occurring...')], ['duplicateValues', N('Duplicate Values...')],
  ];
  const ranked = [
    ['top', N('Top 10 Items...')], ['topPercent', N('Top 10%...')], ['bottom', N('Bottom 10 Items...')],
    ['bottomPercent', N('Bottom 10%...')], ['above', N('Above Average...')], ['below', N('Below Average...')],
  ];
  const dates = [
    ['yesterday', N('Yesterday')], ['today', N('Today')], ['tomorrow', N('Tomorrow')], ['last7Days', N('In the last 7 days')],
    ['lastWeek', N('Last week')], ['thisWeek', N('This week')], ['nextWeek', N('Next week')],
    ['lastMonth', N('Last month')], ['thisMonth', N('This month')], ['nextMonth', N('Next month')],
  ];
  const palettes = [
    [N('Light Red Fill with Dark Red Text'), '#FFC7CE', '#9C0006'],
    [N('Yellow Fill with Dark Yellow Text'), '#FFEB9C', '#9C6500'],
    [N('Green Fill with Dark Green Text'), '#C6EFCE', '#006100'],
    [N('Light Red Fill'), '#FFC7CE'], [N('Red Text'), null, '#9C0006'],
    [N('Red Border'), null, null, '#9C0006'],
  ];
  const barColors = [[N('Blue'), '#638EC6'], [N('Green'), '#63C384'], [N('Red'), '#F8696B'],
    [N('Orange'), '#FFB628'], [N('Light Blue'), '#33B4E4'], [N('Purple'), '#9A71BB']];
  const scaleColors = {
    green: [N('Green'), '#63BE7B'], yellow: [N('Yellow'), '#FFEB84'], red: [N('Red'), '#F8696B'],
    white: [N('White'), '#FFFFFF'], blue: [N('Blue'), '#5A8AC6'],
  };
  const scaleSpecs = [
    ['green', 'yellow', 'red'], ['red', 'yellow', 'green'], ['green', 'white', 'red'], ['red', 'white', 'green'],
    ['blue', 'white', 'red'], ['red', 'white', 'blue'], ['white', 'red'], ['red', 'white'],
    ['green', 'white'], ['white', 'green'], ['green', 'yellow'], ['yellow', 'green'],
  ];
  const iconGroups = [
    [N('Directional'), [['3Arrows', N('3 Arrows (Colored)')], ['3ArrowsGray', N('3 Arrows (Gray)')], ['3Triangles', N('3 Triangles')], ['4Arrows', N('4 Arrows (Colored)')], ['4ArrowsGray', N('4 Arrows (Gray)')], ['5Arrows', N('5 Arrows (Colored)')], ['5ArrowsGray', N('5 Arrows (Gray)')]]],
    [N('Shapes'), [['3TrafficLights1', N('3 Traffic Lights (Unrimmed)')], ['3TrafficLights2', N('3 Traffic Lights (Rimmed)')], ['3Signs', N('3 Signs')], ['4TrafficLights', N('4 Traffic Lights')], ['4RedToBlack', N('4 Red to Black')]]],
    [N('Indicators'), [['3Flags', N('3 Flags')], ['3Symbols', N('3 Symbols (Circled)')], ['3Symbols2', N('3 Symbols (Uncircled)')]]],
    [N('Ratings'), [['3Stars', N('3 Stars')], ['4Rating', N('4 Ratings')], ['5Rating', N('5 Ratings')], ['5Quarters', N('5 Quarters')], ['5Boxes', N('5 Boxes')]]],
  ];
  const iconChoices = iconGroups.flatMap(([, entries]) => entries);
  const iconCounts = (set) => Number(set[0]);
  const byKey = new Map([...comparisons, ...ranked,
    ['notBetween', N('Not Between')], ['notEqual', N('Not Equal To')], ['greaterThanOrEqual', N('Greater Than or Equal To')],
    ['lessThanOrEqual', N('Less Than or Equal To')], ['notContainsText', N('Text that Does Not Contain')],
    ['beginsWith', N('Text that Begins With')], ['endsWith', N('Text that Ends With')], ['containsBlanks', N('Blanks')],
    ['notContainsBlanks', N('No Blanks')], ['containsErrors', N('Errors')], ['notContainsErrors', N('No Errors')],
    ['expression', N('Use a formula')], ['dataBar', N('Data Bar')], ['colorScale', N('Color Scale')], ['iconSet', N('Icon Set')],
  ]);
  const dxfPreset = (i) => {
    const [, fill, text, border] = palettes[i];
    const value = {};
    if (fill) value.fill = { pattern: 'solid', fg: M.rgb(fill) };
    if (text) value.font = { color: M.rgb(text) };
    if (border) value.border = Object.fromEntries(['t', 'b', 'l', 'r'].map((k) => [k, { style: 'thin', color: M.rgb(border) }]));
    return value;
  };
  const makeBar = (i, gradient) => ({ type: 'dataBar', bar: {
    cfvo: [{ type: 'min' }, { type: 'max' }], color: M.rgb(barColors[i][1]), minLength: 0, maxLength: 100, gradient,
  } });
  const scaleTitle = (colors) => {
    const labels = colors.map((k) => L.t(scaleColors[k][0]));
    return labels.length === 3 ? L.t('{0} - {1} - {2} Color Scale', labels[0], labels[1], labels[2]) : L.t('{0} - {1} Color Scale', labels[0], labels[1]);
  };
  const makeScale = (names) => {
    const cfvo = [{ type: 'min' }];
    if (names.length === 3) cfvo.push({ type: 'percentile', val: 50 });
    cfvo.push({ type: 'max' });
    return { type: 'colorScale', scale: { cfvo, colors: names.slice().reverse().map((key) => M.rgb(scaleColors[key][1])) } };
  };
  const makeIcons = (set) => {
    const n = iconCounts(set);
    return { type: 'iconSet', icons: { set, cfvo: Array.from({ length: n }, (_, i) => ({ type: 'percent', val: Math.round(i * 100 / n) })) } };
  };

  function differential(wb, value) {
    if (!value) return undefined;
    const key = JSON.stringify(value);
    const found = wb.dxfs.findIndex((dxf) => JSON.stringify(dxf) === key);
    if (found >= 0) return found;
    const old = wb.dxfs, next = old.concat([value]);
    wb.dxfs = next;
    wb.undo.op(() => { wb.dxfs = old; }, () => { wb.dxfs = next; });
    return old.length;
  }
  function addRule(sh, target, rule, format) {
    O.tx(sh.wb, N('Conditional Formatting'), () => {
      const priority = sh.cf.reduce((max, block) => block.rules.reduce((n, r) => Math.max(n, r.priority || 0), max), 0) + 1;
      const next = { ...rule, priority };
      if (format) next.dxf = differential(sh.wb, format);
      O.setCF(sh, sh.cf.concat({ ranges: target, rules: [next] }));
    });
    refresh();
  }

  const viewType = (r) => {
    if (r.type === 'cellIs') return r.op;
    if (r.type === 'uniqueValues') return 'duplicateValues';
    if (r.type === 'top10') return r.bottom ? (r.percent ? 'bottomPercent' : 'bottom') : (r.percent ? 'topPercent' : 'top');
    if (r.type === 'aboveAverage') return r.below ? 'below' : 'above';
    return r.type;
  };
  const quote = (str) => '"' + str.replaceAll('"', '""') + '"';
  function formulaInput(s, requiredFormula) {
    const value = s.trim();
    if (!value) throw new Error(N('Enter a value or a formula.'));
    if (requiredFormula || value.startsWith('=')) {
      const code = value.replace(/^=/, '');
      try {
        F.parse(code);
        return F.toStore(code);
      } catch (_) {
        throw new Error(N('The formula contains an error.'));
      }
    }
    return isFinite(Number(value)) ? String(Number(value)) : quote(value);
  }
  function dateFormula(period, cell) {
    const x = 'INT(' + cell + ')', t = 'TODAY()';
    const start = t + '-WEEKDAY(' + t + ')+1';
    const month = (i) => 'DATE(YEAR(' + t + '),MONTH(' + t + ')' + (i > 0 ? '+1' : i < 0 ? '-1' : '') + ',1)';
    const monthIndex = period === 'lastMonth' ? -1 : period === 'nextMonth' ? 1 : 0;
    const week = period === 'lastWeek' ? -7 : period === 'nextWeek' ? 7 : 0;
    const offset = (n) => n > 0 ? '+' + n : n < 0 ? String(n) : '';
    let condition;
    if (period.endsWith('Month')) {
      const a = month(monthIndex);
      condition = 'AND(' + x + '>=' + a + ',' + x + '<DATE(YEAR(' + a + '),MONTH(' + a + ')+1,1))';
    } else if (period.endsWith('Week')) condition = 'AND(' + x + '>=' + start + offset(week) + ',' + x + '<' + start + offset(week + 7) + ')';
    else if (period === 'last7Days') condition = 'AND(' + x + '<=' + t + ',' + x + '>' + t + '-7)';
    else condition = x + '=' + t + offset(period === 'yesterday' ? -1 : period === 'tomorrow' ? 1 : 0);
    return 'AND(ISNUMBER(' + cell + '),' + condition + ')';
  }

  function ruleDialog(type, target, onSave, existing, suggested, pendingFormat) {
    const sh = sheet(), wb = book();
    const first = target[0], anchor = F.cellName(first.r1, first.c1);
    const old = existing || {};
    const initial = type || viewType(old) || suggested?.type;
    const choices = [...byKey];
    const view = choices.some(([key]) => key === initial) ? initial : 'greaterThan';
    let kind = view, dxf = pendingFormat || (old.dxf != null ? wb.dxfs[old.dxf] : dxfPreset(0));
    const body = h('div', { class: 'col' }), fields = h('div', { class: 'col ms-rule-fields' });
    const general = !type;
    let read, format, formatPreview;
    if (general) body.append(ui.field('Rule type:', ui.select(choices, kind, (v) => { kind = v; draw(); })));
    body.append(fields);
    const updateFormat = () => {
      const example = h('span', { translate: 'no' }, document.createTextNode('AaBbCc'));
      formatPreview.replaceChildren(paintSample(wb, example, dxf));
    };
    function draw() {
      fields.replaceChildren();
      const matching = kind === viewType(old), src = matching ? old : {};
      const written = (f) => {
        if (f == null) return '';
        if (kind === 'expression') return '=' + F.display(f);
        if (f.startsWith('"')) return f.slice(1, -1).replaceAll('""', '"');
        return isFinite(Number(f)) ? f : '=' + F.display(f);
      };
      const addInput = (label, value) => { const el = input(value); fields.append(ui.field(label, el)); return el; };
      const addSelect = (label, opts, chosen, change) => { const el = ui.select(opts, chosen, change); fields.append(ui.field(label, el)); return el; };
      format = !['dataBar', 'colorScale', 'iconSet'].includes(kind);
      if (kind === 'dataBar') {
        const data = src.bar || suggested?.bar;
        let color = data?.color || M.rgb(barColors[0][1]);
        const style = addSelect(N('Fill:'), [['1', N('Gradient Fill')], ['0', N('Solid Fill')]], data?.gradient === false ? '0' : '1');
        fields.append(ui.field('Color:', ui.colorButton(M.colorHex(wb, color), { mode: 'fill', grid: true, onChange: (hex) => { if (hex && hex !== 'auto') color = M.rgb(hex); } })));
        read = () => ({ type: kind, bar: { ...makeBar(0, true).bar, ...data, color, gradient: style.value === '1' } });
      } else if (kind === 'colorScale') {
        const preset = suggested?.scale;
        const opts = scaleSpecs.map((colors, i) => option(String(i), scaleTitle(colors)));
        if (src.scale || preset) opts.unshift(option('current', N('Current Color Scale')));
        const list = addSelect(N('Color Scale:'), opts, src.scale || preset ? 'current' : '0');
        read = () => list.value === 'current' ? { type: kind, scale: src.scale || preset } : makeScale(scaleSpecs[Number(list.value)]);
      } else if (kind === 'iconSet') {
        const icons = src.icons || suggested?.icons;
        const select = addSelect(N('Icon Set:'), iconChoices, icons?.set || '3TrafficLights1');
        const reverse = ui.check('Reverse Icon Order', !!icons?.reverse);
        const only = ui.check('Show Icon Only', icons?.showValue === false);
        fields.append(reverse, only);
        read = () => ({ type: kind, icons: { ...(icons?.set === select.value ? icons : makeIcons(select.value).icons), reverse: reverse.input.checked, showValue: !only.input.checked } });
      } else if (kind === 'duplicateValues') {
        const select = addSelect(N('Format cells that contain:'), [['duplicateValues', N('Duplicate')], ['uniqueValues', N('Unique')]], src.type || 'duplicateValues');
        read = () => ({ type: select.value });
      } else if (kind === 'timePeriod') {
        const select = addSelect(N('Format cells that contain:'), dates, src.period || 'today');
        read = () => ({ type: kind, period: select.value, f: [dateFormula(select.value, anchor)] });
      } else if (/^(containsText|notContainsText|beginsWith|endsWith)$/.test(kind)) {
        const term = addInput(N('Text:'), src.text || '');
        read = () => {
          const value = term.value;
          if (!value) throw new Error(N('Enter the text to match.'));
          const escaped = quote(value.replace(/[~*?]/g, '~$&'));
          const search = 'ISERROR(SEARCH(' + escaped + ',' + anchor + '))';
          const side = (method) => method + '(' + anchor + ',LEN(' + quote(value) + '))=' + quote(value);
          const f = kind === 'beginsWith' ? side('LEFT') : kind === 'endsWith' ? side('RIGHT') : kind === 'notContainsText' ? search : 'NOT(' + search + ')';
          return { type: kind, op: kind, text: value, f: [f] };
        };
      } else if (/Blanks$|Errors$/.test(kind)) {
        const blank = kind.endsWith('Blanks');
        const positive = blank ? 'LEN(TRIM(' + anchor + '))=0' : 'ISERROR(' + anchor + ')';
        read = () => ({ type: kind, f: [kind.startsWith('not') ? 'NOT(' + positive + ')' : positive] });
      } else if (/^(top|bottom)/.test(kind)) {
        const percent = kind.endsWith('Percent'), rank = addInput(percent ? N('Percent:') : N('Items:'), String(src.rank || 10));
        read = () => {
          const n = Number(rank.value);
          if (!Number.isInteger(n) || n < 1 || n > (percent ? 100 : 1000)) throw new Error(N('Enter a valid rank.'));
          return { type: 'top10', bottom: kind.startsWith('bottom'), percent, rank: n };
        };
      } else if (kind === 'above' || kind === 'below') read = () => ({ type: 'aboveAverage', below: kind === 'below' });
      else {
        const two = kind === 'between' || kind === 'notBetween';
        const a = addInput(kind === 'expression' ? N('Formula:') : two ? N('Minimum:') : N('Value:'), written(src.f?.[0]));
        const b = two ? addInput(N('Maximum:'), written(src.f?.[1])) : null;
        read = () => {
          const f = [formulaInput(a.value, kind === 'expression')];
          if (b) f.push(formulaInput(b.value, false));
          return kind === 'expression' ? { type: kind, f } : { type: 'cellIs', op: kind, f };
        };
      }
      if (format) {
        const preset = addSelect(N('Format with:'), [...palettes.map(([label], i) => [String(i), label]), ['custom', N('Custom Format...')]], existing ? 'custom' : '0', (i) => {
          if (i === 'custom') D.cfFormat(dxf, (v) => { dxf = v; updateFormat(); });
          else { dxf = dxfPreset(Number(i)); updateFormat(); }
        });
        formatPreview = h('div', { class: 'ms-format-preview' });
        fields.append(h('div', { class: 'row' }, formatPreview, ui.button('&Format...', () => D.cfFormat(dxf, (v) => { dxf = v; preset.value = 'custom'; updateFormat(); }))));
        updateFormat();
      }
    }
    draw();
    const stop = general ? ui.check('Stop If True', !!old.stop) : null;
    if (stop) body.append(stop);
    ui.dialog({ title: existing ? N('Edit Formatting Rule') : type ? byKey.get(type) : N('New Formatting Rule'), width: 435, body,
      buttons: [ok(() => {
        try {
          const edited = read();
          const next = edited.type === old.type ? { ...old, ...edited } : edited;
          next.stop = stop?.input.checked || undefined;
          onSave(next, format ? dxf : null, sh);
        } catch (e) { warn(e.message); return false; }
      }), cancel],
    });
  }

  function manageRules() {
    const sh = sheet(), target = ranges();
    let rows = sh.cf.flatMap((block) => block.rules.map((rule) => ({ block, rule, ranges: block.ranges, original: rule })));
    rows.sort((a, b) => (a.rule.priority || 0) - (b.rule.priority || 0));
    let scope = 'selection', active = null, dirty = false;
    const list = h('div', { class: 'ms-rule-list' });
    const draw = () => {
      const visible = rows.filter((row) => scope === 'sheet' || row.ranges.some((r) => target.some((x) => M.rangesOverlap(x, r))));
      if (!visible.includes(active)) active = visible[0];
      list.replaceChildren(...visible.map((row) => {
        const button = h('button', { type: 'button', class: 'ms-rule-row', 'aria-pressed': String(row === active),
          onclick: () => { active = row; for (const el of list.children) el.setAttribute('aria-pressed', String(el === button)); } },
        h('span', { text: byKey.get(viewType(row.rule)) || row.rule.type }),
        h('span', { text: row.ranges.map((r) => F.absRangeName(r)).join(', '), translate: 'no' }));
        return button;
      }));
      if (!visible.length) list.append(h('div', { class: 'hint', text: 'No rules in this scope.' }));
    };
    const add = () => ruleDialog(null, target, (rule, dxf) => {
      active = { block: null, rule, ranges: target, dxf }; rows.unshift(active); dirty = true; draw();
    });
    const edit = () => {
      if (!active) return;
      const row = active;
      if (!byKey.has(viewType(row.rule))) return warn(N('This rule type cannot be edited here.'));
      ruleDialog(null, row.ranges, (rule, dxf) => { row.rule = rule; row.dxf = dxf; dirty = true; draw(); }, row.rule, null, row.dxf);
    };
    const editRange = () => {
      if (!active) return;
      const row = active, ref = input(row.ranges.map((r) => F.absRangeName(r)).join(', '));
      ui.dialog({ title: 'Applies to', body: ui.field('Range:', ref), buttons: [ok(() => {
        const parsed = ref.value.split(',').map((value) => D.parseRef(value, false, true));
        if (!parsed.length || parsed.some((r) => r?.sheet !== sh)) return invalid(N('Enter a valid range on the current worksheet.'));
        row.ranges = parsed.map(area); dirty = true; draw();
      }), cancel] });
    };
    const move = (step) => {
      const i = rows.indexOf(active), j = i + step;
      if (i < 0 || j < 0 || j >= rows.length) return;
      [rows[i], rows[j]] = [rows[j], rows[i]]; dirty = true; draw();
    };
    draw();
    ui.dialog({ title: 'Conditional Formatting Rules Manager', width: 610,
      body: h('div', { class: 'col' },
        ui.field('Show formatting rules for:', ui.select([['selection', N('Current Selection')], ['sheet', N('This Worksheet')]], scope, (v) => { scope = v; draw(); })),
        h('div', { class: 'row ms-rule-tools' }, ui.button('&New Rule...', add), ui.button('&Edit Rule...', edit), ui.button('&Applies to...', editRange),
          ui.button('&Delete Rule', () => { if (!active) return; rows = rows.filter((r) => r !== active); dirty = true; draw(); }),
          ui.button('Move Up', () => move(-1)), ui.button('Move Down', () => move(1))),
        list),
      buttons: [ok(() => {
        if (!dirty) return;
        O.tx(sh.wb, N('Conditional Formatting'), () => {
          const blocks = [];
          for (const [i, row] of rows.entries()) {
            const rule = { ...row.rule, priority: i + 1 };
            if ('dxf' in row) rule.dxf = differential(sh.wb, row.dxf);
            const last = blocks.at(-1);
            if (last && last.source === row.block && row.block && last.ranges === row.ranges) last.rules.push(rule);
            else blocks.push({ ...row.block, source: row.block, ranges: row.ranges, rules: [rule] });
          }
          O.setCF(sh, blocks.map(({ source, ...block }) => block));
        });
        refresh();
      }), cancel],
    });
  }

  const cfAction = (label, run, icon) => action(label, () => { if (permitted()) run(); }, icon);
  const quickRule = ([type, label]) => cfAction(label, () => {
    const sh = sheet(), target = ranges();
    ruleDialog(type, target, (r, dxf) => addRule(sh, target, r, dxf));
  }, 'condFormat');
  const moreRules = (preset) => cfAction(N('More Rules...'), () => {
    const sh = sheet(), target = ranges();
    ruleDialog(null, target, (r, dxf) => addRule(sh, target, r, dxf), null, preset);
  });
  const visual = (label, rule, sample) => ({
    label, raw: true, html: sample, run: () => { if (permitted()) addRule(sheet(), ranges(), rule); },
  });
  const swatch = (color, end = color) => '<span class="ms-rule-swatch" style="background:linear-gradient(90deg,' + color + ',' + end + ')"></span>';
  function bars() {
    return [true, false].flatMap((gradient) => [{ heading: gradient ? N('Gradient Fill') : N('Solid Fill') }, ...barColors.map(([label, color], i) =>
      visual(L.t(label), makeBar(i, gradient), swatch(color, gradient ? '#FFFFFF' : color)))]).concat('-', moreRules(makeBar(0, true)));
  }
  function scales() {
    return scaleSpecs.map((colors) => {
      const palette = colors.map((k) => scaleColors[k][1]);
      return visual(scaleTitle(colors), makeScale(colors), swatch(palette[0], palette.slice(1).join(',')));
    }).concat('-', moreRules(makeScale(scaleSpecs[0])));
  }
  function iconSample(set) {
    const canvas = h('canvas', { width: 16, height: 16 });
    L.render.drawIcon(canvas.getContext('2d'), set, iconCounts(set) - 1, 1, 1, 14);
    return '<img width="16" height="16" alt="" src="' + canvas.toDataURL() + '">';
  }
  function iconSets() {
    return iconGroups.flatMap(([label, sets]) => [{ heading: label }, ...sets.map(([set, name]) => visual(L.t(name), makeIcons(set), iconSample(set)))])
      .concat('-', moreRules(makeIcons('3TrafficLights1')));
  }
  S.conditionalItems = () => [
    { label: 'Highlight Cells Rules', icon: 'condFormat', sub: [...comparisons.map(quickRule), '-', moreRules()] },
    { label: 'Top/Bottom Rules', icon: 'sortDesc', sub: [...ranked.map(quickRule), '-', moreRules({ type: 'top' })] },
    '-',
    { label: 'Data Bars', icon: 'chart', sub: bars },
    { label: 'Color Scales', icon: 'fillColor', sub: scales },
    { label: 'Icon Sets', icon: 'condFormat', sub: iconSets },
    '-',
    cfAction(N('New Rule...'), () => { const sh = sheet(), target = ranges(); ruleDialog(null, target, (r, dxf) => addRule(sh, target, r, dxf)); }, 'condFormat'),
    { label: 'Clear Rules', icon: 'eraser', sub: [
      cfAction(N('Clear Rules from Selected Cells'), () => { const sh = sheet(); O.tx(sh.wb, N('Conditional Formatting'), () => O.clearConditionalRanges(sh, ranges())); refresh(); }),
      cfAction(N('Clear Rules from Entire Sheet'), () => { const sh = sheet(); O.tx(sh.wb, N('Conditional Formatting'), () => O.setCF(sh, [])); refresh(); }),
    ] },
    cfAction(N('Manage Rules...'), manageRules, 'condFormat'),
  ];
  S.conditionalMenu = (rect) => ui.openMenu(S.conditionalItems, rect);
})();
