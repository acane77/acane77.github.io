/* References commands, source editor and the Citations task pane. */
(function () {
  'use strict';
  const L = window.L, { D, O, ed: E, fields: F, ui, bibliography: C, bibliographyData: N, h } = L;
  const G = L.gbt7714;
  const doc = () => D.doc;
  const store = 'ecrivaine.citationSources';
  const bibliographyTitle = L.N('Bibliography'), worksTitle = L.N('Works Cited');
  const master = () => L.store.get(store, []);
  const titleOf = source => source.fields.Title || source.fields.ShortTitle || source.tag;
  const sourceName = source => {
    const role = Object.keys(source.fields).find(k => k.startsWith('role:') && (source.fields[k]?.corporate || source.fields[k]?.names?.length));
    const author = role && source.fields[role];
    return author?.corporate || author?.names?.[0]?.last || '';
  };
  const rowLabel = source => source.placeholder ? source.tag : [sourceName(source), titleOf(source), source.fields.Year].filter(Boolean).join(' · ');
  const action = (label, run) => ui.button(label, run);
  const input = (value, label, opts) => h('input', { type: 'text', value: value || '', 'aria-label': label, ...opts });
  const checkbox = (text, checked) => {
    const box = h('input', { type: 'checkbox', checked });
    return { input: box, label: h('label', { class: 'citation-check' }, box, h('span', { text })) };
  };
  const labeled = (name, control) => h('label', { class: 'citation-input' }, h('span', { text: name }), control);
  const canEdit = () => !!doc() && !!E.sel && !E.readOnly;
  const preferredId = () => C.state(doc()).style;
  const allTitles = [bibliographyTitle, worksTitle];
  const announce = text => L.app.status(text);
  const control = (type, name, story, tag) => {
    const ns = L.opc.NS.w;
    const mark = tag ? '<w:tag w:val="' + L.opc.esc(tag) + '"/>' : '';
    const xml = '<w:sdt xmlns:w="' + ns + '"><w:sdtPr><w:id w:val="' + D.nid() + '"/>' + mark + '<w:' + type +
      '/></w:sdtPr><w:sdtContent>\u0002content\u0002</w:sdtContent></w:sdt>';
    return { key: D.nid(), name: tag || name, type, shell: L.opc.fragment(L.opc.parse(xml), { part: story.kind === 'main' ? 'word/document.xml' : '' }) };
  };

  C.refresh = current => {
    const bibliography = C.formatContext(current);
    for (const field of C.fields(current)) {
      if (current._idxDirty) D.reindex(current);
      F.updateField(field, { bibliography });
    }
  };
  function setStyle(id) {
    if (!canEdit() || !C.style(id) || id === preferredId()) return;
    E.edit(L.N('Change Citation Style'), () => {
      C.change(doc()).style = id;
      C.refresh(doc());
    });
  }

  C.stylePicker = kind => {
    const button = ui.tbDrop(L.N('Citation style'), kind === 'ribbon' ? 'stylesPane' : null, at => {
      const id = preferredId();
      const menu = ui.openMenu(N.styles.map(s => ({
        label: L.t(s.label) + '\n' + L.t(s.edition), raw: true, checked: () => s.id === id, run: () => setStyle(s.id),
      })), at, { cls: 'citation-styles', selectFirst: true });
      menu.querySelectorAll('.m-lbl').forEach((item, i) => {
        const s = N.styles[i];
        item.replaceChildren(h('span', { text: s.label }), h('small', { text: s.edition }));
      });
    }, L.N('Citation style'));
    button.classList.add('citation-style');
    button.setAttribute('aria-haspopup', 'menu');
    const label = button.querySelector('.tb-lbl');
    const sync = () => {
      const state = doc() && C.state(doc());
      label.textContent = state ? styleName() : L.t('APA');
      button.disabled = !canEdit();
    };
    sync();
    if (kind === 'ribbon') button.citationSync = sync;
    return button;
  };
  function syncStylePickers() {
    for (const button of document.querySelectorAll('.citation-style')) button.citationSync?.();
  }
  if (typeof document !== 'undefined') {
    L.bus.on('ui-refresh', syncStylePickers);
    L.bus.on('doc-changed', syncStylePickers);
    L.bus.on('doc-loaded', syncStylePickers);
  }

  const givenNames = n => [n.first, n.middle].filter(Boolean).join(' ');
  const nameText = data => (data?.names || []).map(n => [n.last, givenNames(n)].filter(Boolean).join(', ')).join('; ');
  function nameData(text) {
    return text.split(';').map(s => s.trim()).filter(Boolean).map(token => {
      const comma = token.indexOf(',');
      if (comma >= 0) return { last: token.slice(0, comma).trim(), first: token.slice(comma + 1).trim(), middle: '' };
      const parts = token.split(/\s+/);
      return { last: parts.pop(), first: parts.join(' '), middle: '' };
    });
  }
  async function editNames(names) {
    const data = L.clone(names || []), list = h('div', { class: 'citation-name-list' });
    function draw(focus) {
      list.replaceChildren(...data.map((name, index) => {
        const cols = [['last', L.N('Last name')], ['first', L.N('First name')], ['middle', L.N('Middle name')]];
        const fields = cols.map(([key, label]) => {
          const el = input(name[key], label);
          el.addEventListener('input', () => { name[key] = el.value; });
          return labeled(label, el);
        });
        return h('div', { class: 'citation-name-row' }, fields,
          action(L.N('Move Up'), () => {
            if (!index) return;
            [data[index - 1], data[index]] = [data[index], data[index - 1]];
            draw(index - 1);
          }), action(L.N('Move Down'), () => {
            if (index + 1 >= data.length) return;
            [data[index], data[index + 1]] = [data[index + 1], data[index]];
            draw(index + 1);
          }), action(L.N('Delete'), () => { data.splice(index, 1); draw(Math.min(index, data.length - 1)); }));
      }));
      if (focus != null) list.children[focus]?.querySelector('input')?.focus();
    }
    if (!data.length) data.push({});
    draw();
    const result = await ui.dialog({ title: L.N('Edit Names'), width: 640,
      body: h('div', { class: 'col' }, list, action(L.N('Add Name'), () => { data.push({}); draw(data.length - 1); })),
      buttons: [{ label: 'OK', primary: true }, { label: 'Cancel' }],
    }).done;
    if (result !== 0) return null;
    return data.map(n => ({ last: (n.last || '').trim(), first: (n.first || '').trim(), middle: (n.middle || '').trim() }))
      .filter(n => n.last || n.first || n.middle);
  }

  const styleName = () => {
    const style = C.style(preferredId());
    return G.supports(style?.id) ? L.t('{0} ({1})', L.t(style.label), L.t(style.edition))
      : style ? L.t(style.label) : C.state(doc()).styleName || L.t('Custom');
  };
  async function sourceDialog(original, extra = []) {
    const current = doc(), data = L.clone(original || C.makeSource(current));
    if (data.placeholder && !N.sources[data.type] && !Object.hasOwn(G.extraTypes, data.type)) data.type = 'Book';
    if (!original && extra.some(s => C.sameTag(s.tag, data.tag))) {
      let counter = 2;
      do { data.tag = 'Placeholder' + counter++; }
      while (C.source(current, data.tag) || extra.some(s => C.sameTag(s.tag, data.tag)));
    }
    const gbStyle = G.supports(preferredId());
    const types = Object.entries(N.sources).map(([key, val]) => [key, val.label]);
    if (gbStyle) types.push(...Object.entries(G.extraTypes));
    else if (Object.hasOwn(G.extraTypes, data.type)) types.push([data.type, G.extraTypes[data.type]]);
    const sourceType = ui.select(types, types.some(([id]) => id === data.type) ? data.type : 'Misc');
    const languageOptions = [[ '', L.N('Default') ]];
    const names = new Intl.DisplayNames([document.documentElement.lang === 'qps' ? 'en' : document.documentElement.lang || 'en'], { type: 'language' });
    for (const [id, locale] of C.languages) languageOptions.push([String(id), names.of(locale)]);
    if (data.lcid && data.lcid !== '0' && !languageOptions.some(([id]) => id === data.lcid)) languageOptions.push([data.lcid, data.lcid]);
    const language = ui.select(languageOptions, data.lcid === '0' ? '' : data.lcid);
    const tag = input(data.tag, L.N('Tag name'));
    const all = checkbox(L.N('Show all bibliography fields'), false);
    const rows = h('div', { class: 'citation-source-fields' });
    const sample = h('div', { class: 'citation-example', 'aria-live': 'polite' });
    const message = h('div', { class: 'citation-message', role: 'alert' });
    const frame = h('fieldset', { class: 'citation-fields' }, h('legend', { text: L.t('Bibliography Fields for {0}', styleName()), translate: 'no' }), rows);
    const sampleRole = L.N('Example: Surname, Given name');
    const hints = {
      Year: L.N('Example: 2024'), Month: L.N('Example: October'), Day: L.N('Example: 14'),
      Pages: L.N('Example: 25–48'), URL: L.N('Example: https://example.org/'),
      StandardNumber: L.N('Example: ISBN or ISSN'),
    };

    function draw() {
      const type = N.sources[data.type] || N.sources.Misc, index = N.styles.findIndex(s => s.id === preferredId());
      const isExtra = Object.hasOwn(G.extraTypes, data.type);
      const shown = gbStyle || isExtra
        ? G.form(data.type, isExtra ? null : type, all.input.checked)
        : all.input.checked ? type.fields : type.defaults[Math.max(0, index)].map(i => type.fields[i]);
      rows.replaceChildren(...shown.map(([key, label, corp]) => {
        const role = key.startsWith('role:');
        const old = data.fields[key];
        const field = input(role ? nameText(old) : old, label);
        if (key === 'URL') field.inputMode = 'url';
        field.addEventListener('focus', () => { sample.textContent = role ? L.t(sampleRole) : hints[key] ? L.t(hints[key]) : ''; });
        if (!role) {
          field.addEventListener('input', () => { data.fields[key] = field.value.trim(); });
          return labeled(label, field);
        }
        let people = old?.names || [];
        const corporate = checkbox(key === 'role:Author' ? L.N('Corporate Author') : L.N('Organization'), !!old?.corporate);
        const organization = input(old?.corporate, L.N('Organization name'));
        const edit = action(L.N('Edit...'), async () => {
          const result = await editNames(people);
          if (!result) return;
          people = result;
          field.value = nameText({ names: people });
          change();
        });
        const change = () => {
          field.disabled = edit.disabled = corporate.input.checked;
          organization.disabled = !corporate.input.checked;
          data.fields[key] = { names: corporate.input.checked ? [] : people, corporate: corporate.input.checked ? organization.value.trim() : '' };
        };
        field.addEventListener('input', () => { people = nameData(field.value); change(); });
        corporate.input.addEventListener('change', change);
        organization.addEventListener('input', change);
        field.disabled = edit.disabled = corporate.input.checked;
        organization.disabled = !corporate.input.checked;
        return h('div', { class: 'citation-person' },
          h('div', { class: 'citation-person-top' }, labeled(label, field), edit),
          corp ? h('div', { class: 'citation-org' }, corporate.label, organization) : null);
      }));
    }

    sourceType.addEventListener('change', () => { data.type = sourceType.value; sample.textContent = ''; draw(); });
    all.input.addEventListener('change', draw);
    draw();
    const result = await ui.dialog({
      title: original && !original.placeholder ? L.N('Edit Source') : L.N('Create Source'),
      width: 610, focus: rows.querySelector('input'),
      body: h('div', { class: 'citation-source col' },
        h('div', { class: 'citation-top' }, labeled(L.N('Type of Source'), sourceType), labeled(L.N('Language'), language)),
        frame, sample, all.label, labeled(L.N('Tag name'), tag), message),
      buttons: [{ label: 'OK', primary: true, onClick: () => {
        const chosen = tag.value.trim();
        const conflict = C.state(current).sources.some(s => s !== original && (!original?.guid || s.guid !== original.guid) && C.sameTag(s.tag, chosen))
          || extra.some(s => s !== original && (!original?.guid || s.guid !== original.guid) && C.sameTag(s.tag, chosen));
        if (!chosen || conflict) {
          message.textContent = L.t(chosen ? L.N('A source with this tag name already exists.') : L.N('Enter a tag name for the source.'));
          tag.focus();
          return false;
        }
        data.tag = chosen;
        data.lcid = language.value || '0';
        data.placeholder = false;
      } }, { label: 'Cancel' }],
    }).done;
    return result === 0 && current === doc() ? data : null;
  }

  function masterSave(record) {
    if (record.placeholder) return;
    const items = master(), index = items.findIndex(s => s.guid && s.guid === record.guid);
    if (index >= 0) items[index] = record;
    else items.push(record);
    L.store.set(store, items);
  }
  function saveSource(source, old, insert) {
    if (!canEdit()) return;
    const current = doc();
    const ok = E.edit(L.N('Save Citation Source'), () => {
      const list = C.change(current).sources;
      if (old) {
        const index = list.indexOf(old);
        if (index < 0) return;
        list[index] = source;
        if (old.tag !== source.tag) C.rename(current, old.tag, source.tag);
      } else list.push(source);
      if (insert) return insertField(source);
      C.refresh(current);
    });
    if (ok && (insert || old)) masterSave(source);
  }

  function insertField(source) {
    let pos = E.deleteSelection();
    const story = D.storyOf(doc(), pos.p), fid = D.newFid();
    const existing = F.at(pos);
    if (existing && D.fieldType(existing.it.instr) === 'CITATION') {
      const end = O.findField(story, existing.fid).end;
      if (end) pos = D.pos(end.p, end.o + D.ilen(end.it));
    }
    const p = D.touch(pos.p), rPr = O.inheritRPr(pos);
    delete rPr.ins;
    delete rPr.del;
    if (O.tracking()) rPr.ins = O.revStamp();
    const start = D.item('fb', { fid, instr: C.instruction([{ tag: source.tag, switches: [{ sw: '\\l', arg: +source.lcid ? source.lcid : '1033' }] }]) }, rPr);
    const fieldControl = control('citation', 'Citation', story);
    let offset = D.insertIndex(p, pos.o);
    if (p.runs[offset]?.t === 'sdte') {
      const controls = L.preserve.controls(doc(), false).records;
      while (p.runs[offset]?.t === 'sdte' && controls.get(p.runs[offset].key)?.control.type === 'citation') offset++;
    }
    p.runs.splice(offset, 0, D.item('sdts', { control: fieldControl }), start, D.item('fs', { fid }, rPr),
      D.text(source.tag, rPr), D.item('fe', { fid }, rPr), D.item('sdte', { key: fieldControl.key }));
    D.touchKey(doc(), 'keep');
    (doc().keep ||= {}).controls = true;
    C.refresh(doc());
    const marker = O.findField(story, fid).end;
    return marker ? D.pos(marker.p, marker.o + D.ilen(marker.it)) : D.pos(p, pos.o + source.tag.length);
  }

  C.createAndInsert = async () => {
    if (!canEdit()) return;
    const selection = E.sel;
    const data = await sourceDialog();
    if (!data) return;
    E.sel = selection;
    saveSource(data, null, true);
  };
  C.insertCitation = function (tag) {
    const source = C.source(doc(), tag);
    if (!source || !canEdit()) return;
    E.edit(L.N('Insert Citation'), () => {
      return insertField(source);
    });
    E.refocus();
  };
  C.insertPlaceholder = function () {
    if (!canEdit()) return;
    const current = doc(), data = C.makeSource(current), selection = E.sel;
    const box = input(data.tag, L.N('Tag name'));
    const message = h('div', { role: 'alert' });
    ui.dialog({ title: L.N('Placeholder Name'), body: h('div', { class: 'col' }, labeled(L.N('Tag name'), box), message),
      buttons: [{ label: 'OK', primary: true, onClick: () => {
        const tag = box.value.trim();
        if (!tag || C.source(current, tag)) {
          message.textContent = L.t(L.N('Enter an unused tag name.'));
          return false;
        }
        E.sel = selection;
        saveSource({ ...data, tag, placeholder: true }, null, true);
      } }, { label: 'Cancel' }],
    });
  };

  async function editSource(tag) {
    const source = C.source(doc(), tag);
    if (!source || !canEdit()) return;
    const data = await sourceDialog(source);
    if (data) saveSource(data, source, false);
  }

  function setSwitch(cite, key, value) {
    const name = '\\' + key;
    const index = cite.switches.findIndex(s => s.sw?.toLowerCase() === name);
    if (value === '' || value === false) { if (index >= 0) cite.switches.splice(index, 1); return; }
    const token = value === true ? { sw: name } : { sw: name, arg: value };
    if (index >= 0) cite.switches[index] = token;
    else cite.switches.push(token);
  }

  function editCitation(field) {
    if (!canEdit() || field.it.lock) return;
    const cites = C.citation(field.it.instr);
    if (!cites?.length) return;
    const rows = cites.map(cite => {
      const pages = input(cite.switches.find(s => s.sw?.toLowerCase() === '\\p')?.arg, L.N('Pages'));
      const checks = [['n', L.N('Author')], ['y', L.N('Year')], ['t', L.N('Title')]].map(([key, name]) =>
        [key, checkbox(name, cite.switches.some(s => s.sw?.toLowerCase() === '\\' + key))]);
      const el = h('fieldset', { class: 'citation-fields' }, h('legend', { text: titleOf(C.source(doc(), cite.tag) || { fields: {}, tag: cite.tag }), translate: 'no' }),
        labeled(L.N('Pages'), pages), h('fieldset', { class: 'citation-suppress' }, h('legend', { text: L.N('Suppress') }), checks.map(([, box]) => box.label)));
      return { el, apply() {
        setSwitch(cite, 'p', pages.value.trim());
        for (const [key, box] of checks) setSwitch(cite, key, box.input.checked);
      } };
    });
    ui.dialog({ title: L.N('Edit Citation'), body: h('div', { class: 'col' }, rows.map(r => r.el)),
      buttons: [{ label: 'OK', primary: true, onClick: () => {
        rows.forEach(row => row.apply());
        F.setInstr(field, C.instruction(cites));
      } }, { label: 'Cancel' }],
    });
  }

  C.contextMenu = field => {
    const type = D.fieldType(field.it.instr), update = { label: L.N('Update Citations and Bibliography'),
      enabled: canEdit, run: () => F.updateAll(['CITATION', 'BIBLIOGRAPHY']) };
    if (type === 'BIBLIOGRAPHY') return [update, '-'];
    if (type !== 'CITATION') return [];
    const cites = C.citation(field.it.instr) || [];
    const sources = cites.map(c => ({ label: rowLabel(C.source(doc(), c.tag) || { tag: c.tag, placeholder: true }), raw: true, run: () => editSource(c.tag) }));
    return [{ label: L.N('Edit Citation...'), enabled: canEdit, run: () => editCitation(field) },
      sources.length === 1 ? { label: L.N('Edit Source...'), enabled: canEdit, run: sources[0].run }
        : { label: L.N('Edit Source...'), enabled: canEdit, sub: sources },
      { label: L.N('Convert Citation to Static Text'), cmd: 'unlinkField' }, update, '-'];
  };
  C.atHeading = pos => {
    if (!pos) return null;
    const key = pos.p.pPr.sdts?.find(c => c.type === 'bibliography')?.key;
    if (!key) return null;
    const field = [...C.fields(doc())].find(f => f.story === D.storyOf(doc(), pos.p) && D.fieldType(f.it.instr) === 'BIBLIOGRAPHY'
      && f.story.paras.indexOf(f.p) === f.story.paras.indexOf(pos.p) + 1);
    return field || null;
  };

  C.insertBibliography = title => {
    if (!canEdit()) return;
    E.edit(title, () => {
      let pos = E.deleteSelection();
      if (pos.o > 0) pos = O.splitPara(pos);
      if (D.plen(pos.p)) O.splitPara(pos);
      const story = D.storyOf(doc(), pos.p), heading = D.touch(pos.p);
      heading.pPr.style = D.useStyle(doc(), 'Heading1');
      heading.runs = [D.text(L.t(title))];
      pos = O.splitPara(D.pos(heading, D.plen(heading)));
      const fieldParagraph = D.touch(pos.p);
      const fid = D.newFid(), instr = ' BIBLIOGRAPHY ';
      const trailing = O.splitPara(D.pos(fieldParagraph, 0)).p;
      const after = O.splitPara(D.pos(trailing, 0)).p;
      fieldParagraph.runs = [D.item('fb', { fid, instr }), D.item('fs', { fid }), D.item('fe', { fid })];
      const bibliographyControl = control('bibliography', title, story, title === worksTitle ? C.worksCitedTag : null);
      L.preserve.markControl([heading, trailing], 'pPr', bibliographyControl);
      D.touchKey(doc(), 'keep');
      (doc().keep ||= {}).controls = true;
      D.reindex(doc());
      F.updateField({ p: fieldParagraph, it: fieldParagraph.runs[0], story, fid });
      return D.pos(after, 0);
    });
  };
  C.gallery = at => {
    const examples = [
      { tag: 'Mar21', type: 'Book', fields: { 'role:Author': { names: [{ last: 'Martin', first: 'Elena' }] }, Title: 'Drawing the Coast', City: 'Boston', Publisher: 'Harbor Press', Year: '2021' } },
      { tag: 'Pat23', type: 'Book', fields: { 'role:Author': { names: [{ last: 'Patel', first: 'Nina' }] }, Title: 'Reading Historic Maps', City: 'London', Publisher: 'Atlas Press', Year: '2023' } },
    ];
    const preview = C.bibliographyEntries({ bibliography: { style: C.style(preferredId()) ? preferredId() : 'apa', sources: examples }, main: { blocks: [] } }) || [];
    const menu = ui.openMenu([{ heading: L.N('Built-In') }, ...allTitles.map(title =>
      ({ cmd: title === bibliographyTitle ? 'citationBibliography' : undefined, label: title, enabled: canEdit, run: () => C.insertBibliography(title) }))],
    at, { cls: 'citation-gallery', selectFirst: true });
    menu?.querySelectorAll('.m-lbl').forEach((cell, i) => {
      const heading = allTitles[i];
      cell.replaceChildren(h('div', { class: 'citation-gallery-label', text: heading }),
        h('div', { class: 'citation-paper' }, h('strong', { text: heading }),
          preview.map(parts => h('p', { translate: 'no' }, parts.map(p => h(p.italic ? 'em' : 'span', { text: p.text }))))));
    });
  };

  function removeCurrent(source) {
    if (!canEdit()) return;
    if (C.used(doc()).has(source.tag.toLowerCase())) {
      announce(L.N('Remove the citations for this source before deleting it.'));
      return;
    }
    E.edit(L.N('Delete Source'), () => {
      const state = C.change(doc());
      state.sources = state.sources.filter(s => s !== source);
      C.refresh(doc());
    });
  }

  function sourceManager() {
    if (!doc()) return;
    const current = doc();
    const search = input('', L.N('Search sources'), { type: 'search' });
    const sort = ui.select([['author', L.N('Author')], ['title', L.N('Title')], ['year', L.N('Year')], ['tag', L.N('Tag name')]], 'author');
    const left = h('select', { size: '9', 'aria-label': L.N('Master List') }), right = h('select', { size: '9', 'aria-label': L.N('Current List') });
    const preview = h('div', { class: 'citation-example', translate: 'no' });
    let active = right, library = master(), currentRows = [], libraryRows = [];
    const pick = () => active === right ? currentRows[right.selectedIndex] : libraryRows[left.selectedIndex];
    const sorted = sources => {
      const key = s => sort.value === 'author' ? sourceName(s) : sort.value === 'title' ? titleOf(s) : sort.value === 'year' ? s.fields.Year || '' : s.tag;
      const needle = search.value.trim().toLocaleLowerCase();
      return sources.filter(s => (rowLabel(s) + ' ' + s.tag).toLocaleLowerCase().includes(needle)).sort((a, b) => key(a).localeCompare(key(b)));
    };
    function showPreview() {
      const source = pick();
      preview.textContent = source ? rowLabel(source) : '';
    }
    function draw() {
      const used = C.used(current);
      libraryRows = sorted(library);
      currentRows = sorted(C.state(current).sources);
      const populate = (node, rows, mark) => {
        const previous = node.value;
        node.replaceChildren(...rows.map(s => h('option', { value: s.tag, translate: 'no', text:
          (mark && s.placeholder ? '? ' : mark && used.has(s.tag.toLowerCase()) ? '✓ ' : '') + rowLabel(s) })));
        node.value = previous;
      };
      populate(left, libraryRows, false); populate(right, currentRows, true);
      showPreview();
    }
    function reload() { library = master(); draw(); }
    for (const el of [left, right]) {
      el.addEventListener('focus', () => { active = el; showPreview(); });
      el.addEventListener('change', showPreview);
    }
    search.addEventListener('input', draw);
    sort.addEventListener('change', draw);
    const copy = action(L.N('Copy'), () => {
      const source = pick();
      if (!source || source.placeholder) return;
      if (active === left && canEdit()) {
        E.edit(L.N('Copy Citation Source'), () => {
          C.paste(current, [], [source]);
          C.refresh(current);
        });
      } else masterSave(source);
      reload();
    });
    const edit = action(L.N('Edit...'), async () => {
      const source = pick();
      if (!source) return;
      const inDocument = active === right;
      if (inDocument && !canEdit()) return;
      const edited = await sourceDialog(source, inDocument ? [] : library);
      if (!edited) return;
      if (inDocument) saveSource(edited, source, false);
      else masterSave(edited);
      reload();
    });
    const create = action(L.N('New...'), async () => {
      const source = await sourceDialog(null, library);
      if (!source) return;
      if (canEdit()) saveSource(source, null, false);
      masterSave(source);
      reload();
    });
    const del = action(L.N('Delete'), () => {
      const source = pick();
      if (!source) return;
      if (active === right) removeCurrent(source);
      else L.store.set(store, library.filter(s => s !== source));
      reload();
    });
    draw();
    ui.dialog({ title: L.N('Citation Source Manager'), width: 680, body: h('div', { class: 'col' },
      h('div', { class: 'citation-top' }, labeled(L.N('Search'), search), labeled(L.N('Sort by'), sort)),
      h('div', { class: 'citation-manager' }, labeled(L.N('Master List'), left),
        h('div', { class: 'citation-actions col' }, copy, create, edit, del), labeled(L.N('Current List'), right)),
      preview), buttons: [{ label: L.N('Close'), primary: true }],
    });
  }

  L.panes.task.register({
    id: 'citations', title: L.N('Citations'),
    render(body) {
      const list = h('select', { size: '12', 'aria-label': L.N('Citations'), class: 'citation-list' });
      const add = action(L.N('Add Citation'), () => C.createAndInsert());
      const remove = action(L.N('Delete Citation'), () => {
        const source = C.source(doc(), list.value);
        if (source) removeCurrent(source);
      });
      const settings = ui.tbDrop(L.N('Options'), null, rect => ui.openMenu([
        { label: L.N('Edit Source...'), disabled: !list.value || !canEdit(), run: () => editSource(list.value) },
        { label: L.N('Add New Placeholder...'), enabled: canEdit, run: C.insertPlaceholder },
        { label: L.N('Citation Source Manager...'), run: sourceManager },
      ], rect, { selectFirst: true }));
      const style = C.stylePicker('pane');
      const fill = () => {
        const chosen = list.value;
        list.replaceChildren(...C.state(doc()).sources.map(source => h('option', { value: source.tag, text: rowLabel(source), translate: 'no' })));
        list.value = chosen;
        remove.disabled = !list.value || !canEdit();
        add.disabled = !canEdit();
        style.disabled = !canEdit();
        style.querySelector('.tb-lbl').textContent = styleName();
      };
      list.addEventListener('change', () => { remove.disabled = !list.value || !canEdit(); });
      list.addEventListener('dblclick', () => { if (list.value) C.insertCitation(list.value); });
      list.addEventListener('keydown', e => { if (e.key === 'Enter' && list.value) { e.preventDefault(); C.insertCitation(list.value); } });
      list.addEventListener('contextmenu', e => { e.preventDefault(); settings.click(); });
      body.append(h('div', { class: 'citation-pane col' },
        h('div', { class: 'citation-top' }, h('span', { text: L.N('Citation style:') }), style),
        h('div', { text: L.N('Double-click to insert:') }), list, h('div', { class: 'citation-actions' }, add, remove, settings)));
      body.citationsRefresh = fill;
      fill();
    },
    refresh(body, reason) { if (reason !== 'sel') body.citationsRefresh?.(); },
  });
})();
