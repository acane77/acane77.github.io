/* Document sources, Word fields and the OOXML bibliography data store. */
(function () {
  'use strict';
  const L = window.L, D = L.D, K = L.opc, N = L.bibliographyData;
  const C = (L.bibliography = { worksCitedTag: 'Melina Office Works Cited' });
  const NS = 'http://schemas.openxmlformats.org/officeDocument/2006/bibliography';
  const EXT = 'https://acane.net/melinaoffice/bibliography';
  const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';
  const DS = 'http://schemas.openxmlformats.org/officeDocument/2006/customXml';
  const RT = name => K.NS.rel + '/' + name;
  const ns = el => [NS, 'http://purl.oclc.org/ooxml/officeDocument/bibliography'].includes(el?.namespaceURI);
  const children = el => Array.from(el?.children || []).filter(ns);
  const child = (el, key) => children(el).find(node => node.localName === key);
  const value = (el, key) => child(el, key)?.textContent || '';

  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const guid = () => '{' + crypto.randomUUID().toUpperCase() + '}';
  const startXML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

  C.state = doc => doc.bibliography || { style: 'apa', sources: [] };
  C.style = id => N.styles.find(s => s.id === id);
  C.source = (doc, tag) => C.state(doc).sources.find(s => C.sameTag(s.tag, tag));
  C.sameTag = (a, b) => a?.toLowerCase() === b?.toLowerCase();
  C.change = doc => {
    D.touchKey(doc, 'bibliography');
    return doc.bibliography || (doc.bibliography = C.state(doc));
  };

  function readSource(el) {
    const out = { tag: value(el, 'Tag'), type: value(el, 'SourceType'), guid: value(el, 'Guid'), lcid: value(el, 'LCID'),
      placeholder: /^(true|1)$/i.test(value(el, 'Placeholder')), refOrder: +value(el, 'RefOrder') || 0, fields: {} };
    for (const node of children(el)) {
      const key = node.localName;
      if (key === 'Author') {
        for (const role of children(node)) {
          const names = children(child(role, 'NameList')).filter(person => person.localName === 'Person')
            .map(person => ({ last: value(person, 'Last'), first: value(person, 'First'), middle: value(person, 'Middle') }));
          out.fields['role:' + role.localName] = { corporate: value(role, 'Corporate'), names };
        }
      } else if (!['Tag', 'SourceType', 'Guid', 'LCID', 'Placeholder', 'RefOrder'].includes(key) && !node.children.length) out.fields[key] = node.textContent;
    }
    const metadata = Array.from(el.children).find(node => node.namespaceURI === EXT && node.localName === 'Metadata');
    if (metadata) {
      out.type = metadata.getAttribute('type') || out.type;
      for (const field of metadata.children) if (field.namespaceURI === EXT && L.gbt7714.extraFields.has(field.localName))
        out.fields[field.localName] = field.textContent;
    }
    if (!out.type && !Object.keys(out.fields).length) out.placeholder = true;
    return out;
  }

  C.readSources = root => children(root).filter(el => el.localName === 'Source').map(el => ({ ...readSource(el), xml: K.raw(el) }));
  C.adopt = doc => {
    const pkg = doc.pkg;
    if (!pkg) return;
    for (const rel of pkg.rels(pkg.main)) {
      if (rel.external || K.relationshipType(rel.type) !== RT('customXml')) continue;
      let root;
      try { root = pkg.xml(rel.part); } catch (err) { continue; }
      if (!ns(root) || root.localName !== 'Sources') continue;
      const selected = root.getAttribute('SelectedStyle') || '';
      const file = selected.split(/[\\/]/).at(-1).toLowerCase();
      const name = root.getAttribute('StyleName') || '';
      const style = N.styles.find(s => s.file.toLowerCase() === file)
        || (!file || file === 'apa.xsl' || file === 'mla.xsl'
          ? N.styles.find(s => s.label === name || s.id + '.xsl' === file) : null);
      doc.bibliography = { style: style?.id || 'custom', sources: C.readSources(root), styleName: name || file };
      const props = pkg.rels(rel.part).find(r => !r.external && K.relationshipType(r.type) === RT('customXmlProps'));
      doc.keep.bibliography = { item: rel.part, props: props?.part, style: doc.bibliography.style, state: JSON.stringify(doc.bibliography) };
      return;
    }
  };
  C.ownsRel = (doc, rel) => !!doc.keep?.bibliography && rel.part === doc.keep.bibliography.item;

  function element(parent, tag) {
    return new L.xmlTree.El(parent.prefix ? parent.prefix + ':' + tag : tag, parent);
  }

  function set(parent, key, text) {
    let el = child(parent, key);
    if (text === '' || text == null) { el?.remove(); return; }
    if (!el) { el = element(parent, key); parent.appendChild(el); }
    el.textContent = text;
  }

  function writeRole(source, key, data) {
    let author = child(source, 'Author'), role = child(author, key);
    if (!data || (!data.corporate && !data.names?.length)) { role?.remove(); if (author && !author.children.length) author.remove(); return; }
    if (!author) { author = element(source, 'Author'); source.appendChild(author); }
    if (!role) { role = element(author, key); author.appendChild(role); }
    if (data.corporate) {
      child(role, 'NameList')?.remove();
      set(role, 'Corporate', data.corporate);
      return;
    }
    child(role, 'Corporate')?.remove();
    let names = child(role, 'NameList');
    if (!names) { names = element(role, 'NameList'); role.appendChild(names); }
    const old = children(names).filter(el => el.localName === 'Person');
    data.names.forEach((name, index) => {
      const person = old[index] || element(names, 'Person');
      set(person, 'Last', name.last);
      set(person, 'First', name.first);
      set(person, 'Middle', name.middle);
      if (!old[index]) names.appendChild(person);
    });
    for (const el of old.slice(data.names.length)) el.remove();
  }

  function sourceNode(root, source) {
    let el;
    if (source.xml) {
      try { el = K.parse(source.xml); } catch (err) { /* A clipboard record can also be generated from its fields. */ }
    }
    if (!ns(el) || el.localName !== 'Source') el = element(root, 'Source');
    const previous = readSource(el);
    const customType = Object.hasOwn(L.gbt7714.extraTypes, source.type) ? source.type : '';
    const head = { Tag: source.tag, SourceType: source.placeholder ? '' : customType ? 'Misc' : source.type, Guid: source.guid, LCID: source.lcid || '0' };
    for (const [tag, text] of Object.entries(head)) if ((text || '') !== value(el, tag)) set(el, tag, text);
    if (!source.placeholder) child(el, 'Placeholder')?.remove();
    const keys = new Set([...Object.keys(previous.fields), ...Object.keys(source.fields)]);
    for (const key of keys) {
      const data = source.fields[key];
      if (equal(data, previous.fields[key])) continue;
      if (L.gbt7714.extraFields.has(key)) { child(el, key)?.remove(); continue; }
      if (key.startsWith('role:')) writeRole(el, key.slice(5), data);
      else if (/^[A-Za-z][A-Za-z0-9]*$/.test(key)) set(el, key, data);
    }
    const extra = Object.entries(source.fields).filter(([key, data]) => L.gbt7714.extraFields.has(key) && data);
    const metadata = Array.from(el.children).find(node => node.namespaceURI === EXT && node.localName === 'Metadata');
    if (customType || extra.length) {
      if (!metadata || customType !== (metadata.getAttribute('type') || '') || extra.some(([key, data]) => !equal(data, previous.fields[key])) ||
          metadata.children.length !== extra.length) {
        function namespacePrefix(preferred, uri) {
          const existing = Array.from(el.attributes).find(attr => attr.prefix === 'xmlns' && attr.value === uri);
          if (existing) return existing.localName;
          let prefix = preferred, i = 1;
          while (el.lookupNamespaceURI(prefix) && el.lookupNamespaceURI(prefix) !== uri) prefix = preferred + i++;
          el.setAttribute('xmlns:' + prefix, uri);
          return prefix;
        }
        const mc = namespacePrefix('mc', MC), prefix = namespacePrefix('mobib', EXT);
        const ignorable = mc + ':Ignorable';
        const prefixes = (el.getAttribute(ignorable) || '').split(/\s+/).filter(Boolean);
        if (!prefixes.includes(prefix)) el.setAttribute(ignorable, [...prefixes, prefix].join(' '));
        const updated = new L.xmlTree.El(prefix + ':Metadata', el);
        if (customType) updated.setAttribute('type', customType);
        for (const [key, data] of extra) {
          const field = new L.xmlTree.El(prefix + ':' + key, updated);
          field.textContent = data;
          updated.appendChild(field);
        }
        if (metadata) metadata.replaceWith(updated);
        else el.appendChild(updated);
      }
    } else metadata?.remove();
    return el;
  }

  C.write = (doc, pack) => {
    const state = doc.bibliography, kept = doc.keep?.bibliography;
    if (!state) return;
    const writer = pack.writer, owner = pack.part('word/document.xml');
    const original = kept && doc.pkg.rels(doc.pkg.main).find(r => r.part === kept.item);
    if (original && kept.state === JSON.stringify(state)) {
      writer.keepRel(owner, { source: doc.pkg.id, owner: doc.pkg.main, ...original });
      return;
    }
    const root = original ? K.parse(doc.pkg.text(kept.item)) : K.parse('<b:Sources xmlns:b="' + NS + '"/>');
    const style = C.style(state.style);
    if (style && (!original || state.style !== kept.style)) {
      root.setAttribute('SelectedStyle', '\\\\' + style.file);
      root.setAttribute('StyleName', style.label);
    }
    const old = children(root).filter(node => node.localName === 'Source');
    const nodes = state.sources.map(source => sourceNode(root, source));
    old.forEach((node, index) => index < nodes.length ? node.replaceWith(nodes[index]) : node.remove());
    for (const node of nodes.slice(old.length)) root.appendChild(node);
    const item = original ? writer.claim(kept.item, 'regenerated', kept.item) : writer.name('customXml', 'item', 'xml');
    writer.put(item, original ? K.partXML(doc.pkg.text(kept.item), K.serialize(root)) : startXML + K.serialize(root), 'application/xml');
    writer.rels(owner).add(RT('customXml'), K.relative(owner, item), false, original?.id);
    if (original) writer.carryRels(doc.pkg, kept.item, item);
    if (!kept?.props) {
      const props = writer.name('customXml', 'itemProps', 'xml');
      writer.put(props, startXML + '<ds:datastoreItem xmlns:ds="' + DS + '" ds:itemID="' + guid() +
        '"><ds:schemaRefs><ds:schemaRef ds:uri="' + NS + '"/></ds:schemaRefs></ds:datastoreItem>',
      'application/vnd.openxmlformats-officedocument.customXmlProperties+xml');
      writer.rels(item).add(RT('customXmlProps'), K.relative(item, props));
    }
  };

  C.tag = (doc, seed, except) => {
    const base = (seed || 'Placeholder').normalize('NFC').replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 23) || 'Source';
    let tag = base, num = 1;
    if (base === 'Placeholder') tag += num++;
    while (C.state(doc).sources.some(s => s !== except && C.sameTag(s.tag, tag))) tag = base + num++;
    return tag;
  };
  C.makeSource = (doc, fields = {}) => ({ tag: C.tag(doc), type: 'Book', guid: guid(), lcid: '0', placeholder: false, fields });

  const quote = value => /^[\p{L}\p{N}_-]+$/u.test(value) ? value : '"' + value.replace(/[\\"]/g, '\\$&') + '"';
  C.citation = instr => {
    const [kind, first, ...rest] = L.fields.tokens(instr);
    if (kind?.v?.toUpperCase() !== 'CITATION' || !first?.v) return null;
    const cites = [{ tag: first.v, switches: [] }];
    for (let index = 0; index < rest.length; index++) {
      const token = rest[index], key = token.sw?.slice(1).toLowerCase();
      const next = rest[index + 1];
      const hasArg = next && !next.sw && (['m', 'l', 'p', 'v', 'f', 's', '*'].includes(key) || (next.q && !['n', 't', 'y'].includes(key)));
      if (!token.sw) { cites.at(-1).switches.push({ ...token }); continue; }
      if (key === 'm' && hasArg) cites.push({ tag: next.v, switches: [] });
      else cites.at(-1).switches.push({ sw: token.sw, arg: hasArg ? next.v : undefined });
      if (hasArg) index++;
    }
    return cites;
  };
  C.instruction = cites => ' CITATION ' + cites.map(c => [quote(c.tag), ...c.switches.map(t =>
    t.sw ? t.sw + (t.arg == null ? '' : ' ' + quote(t.arg)) : quote(t.v))].join(' ')).join(' \\m ') + ' ';
  C.bibliographyTags = instr => {
    const tokens = L.fields.tokens(instr);
    return tokens.flatMap((t, i) => t.sw?.toLowerCase() === '\\m' && tokens[i + 1]?.v ? [tokens[i + 1].v] : []);
  };

  C.fields = function* (doc) {
    for (const story of D.stories(doc)) {
      const found = [];
      D.walk(story, (p, container, index, fieldStory) => {
        if (p.t !== 'p') return;
        for (const it of p.runs) if (it.t === 'fb' && /^(CITATION|BIBLIOGRAPHY)$/.test(D.fieldType(it.instr))) found.push({ p, it, story: fieldStory, fid: it.fid });
      });
      yield* found;
    }
  };
  C.worksCitedInstruction = (doc, field, bibliography) => {
    if (!C.isWorksCited(doc, field)) return field.it.instr;
    const order = bibliography?.order || C.used(doc);
    const tags = C.state(doc).sources.filter(s => !s.placeholder && order.has(s.tag.toLowerCase())).map(s => s.tag);
    const tokens = L.fields.tokens(field.it.instr), switches = [];
    for (let i = 1; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.sw?.toLowerCase() === '\\m' && tokens[i + 1]?.v) i++;
      else switches.push(token.sw || quote(token.v));
    }
    return ' BIBLIOGRAPHY' + switches.map(s => ' ' + s).join('') + tags.map(tag => ' \\m ' + quote(tag)).join(' ') + ' ';
  };
  C.isWorksCited = (doc, field) => {
    const container = D.info(doc, field.p)?.cont;
    const heading = container?.blocks[container.blocks.indexOf(field.p) - 1];
    return !!heading?.pPr?.sdts?.some(c => c.type === 'bibliography' && c.name === C.worksCitedTag);
  };

  // A bibliography spans paragraphs. Place its begin and separator before the
  // result and its end after the last entry, even when all markers share offset 0.
  C.setBibliographyResult = (doc, field, blocks) => {
    const O = L.O, fid = field.fid;
    let markers = O.findField(field.story, fid);
    if (!markers.begin || !markers.end) return false;
    if (!markers.sep) {
      const { p, i } = markers.end;
      D.touch(p).runs.splice(i, 0, D.item('fs', { fid }));
      markers = O.findField(field.story, fid);
    }
    const { sep, end } = markers;
    const first = sep.p, last = end.p;
    const container = D.info(doc, first)?.cont;
    if (!container || D.info(doc, last)?.cont !== container) return false;
    const start = container.blocks.indexOf(first), stop = container.blocks.indexOf(last);
    if (start < 0 || stop < start || container.blocks.slice(start, stop + 1).some(p => p.t !== 'p' || p.sect && p !== last)) return false;
    const prefix = first.runs.slice(0, sep.i + 1), tail = last.runs.slice(end.i);
    D.touch(first);
    if (first === last && blocks.length === 1) {
      first.runs = [...prefix, ...blocks[0].runs, ...tail];
      if (!sep.o && !tail.some(D.ilen)) first.pPr.style = blocks[0].pPr.style;
      return true;
    }
    const list = D.touchList(container).blocks;
    first.runs = [...prefix, ...blocks[0].runs];
    if (!sep.o) first.pPr.style = blocks[0].pPr.style;
    if (blocks.length === 1) {
      first.runs.push(...tail);
      if (last.sect) first.sect = last.sect;
      if (last.mark) first.mark = last.mark;
      if (last !== first && last.pPr.sdte) first.pPr.sdte = [...(first.pPr.sdte || []), ...last.pPr.sdte];
      list.splice(start + 1, stop - start);
      return true;
    }
    const endParagraph = last === first ? D.para() : D.touch(last);
    const final = blocks.at(-1);
    endParagraph.runs = [...final.runs, ...tail];
    endParagraph.pPr.style = final.pPr.style;
    if (last === first) {
      for (const key of ['sect', 'mark']) if (first[key]) {
        endParagraph[key] = first[key];
        delete first[key];
      }
      if (first.pPr.sdte) {
        endParagraph.pPr.sdte = first.pPr.sdte;
        delete first.pPr.sdte;
      }
    }
    list.splice(start + 1, stop - start, ...blocks.slice(1, -1), endParagraph);
    return true;
  };
  C.used = doc => {
    const used = new Map();
    for (const { it } of C.fields(doc)) for (const cite of C.citation(it.instr) || []) {
      const tag = cite.tag.toLowerCase();
      if (!used.has(tag)) used.set(tag, used.size + 1);
    }
    return used;
  };
  C.rename = (doc, oldTag, newTag) => {
    for (const { p, it } of C.fields(doc)) {
      const cites = C.citation(it.instr);
      if (cites?.some(c => C.sameTag(c.tag, oldTag))) {
        for (const cite of cites) if (C.sameTag(cite.tag, oldTag)) cite.tag = newTag;
        D.touch(p);
        it.instr = C.instruction(cites);
      } else if (D.fieldType(it.instr) === 'BIBLIOGRAPHY' && C.bibliographyTags(it.instr).some(t => C.sameTag(t, oldTag))) {
        D.touch(p);
        it.instr = remapBibliography(it.instr, tag => C.sameTag(tag, oldTag) ? newTag : tag);
      }
    }
  };

  function remapBibliography(instr, tag) {
    const toks = L.fields.tokens(instr);
    return ' ' + toks.map((t, i) => t.sw || quote(toks[i - 1]?.sw?.toLowerCase() === '\\m' ? tag(t.v) : t.v)).join(' ') + ' ';
  }
  function fragmentFields(blocks) {
    const items = [];
    D.walk({ blocks }, p => { if (p.t === 'p') for (const item of p.runs) if (item.t === 'fb') items.push(item); });
    return items;
  }
  C.clipboard = (doc, blocks) => {
    const tags = new Set(), state = C.state(doc);
    for (const field of fragmentFields(blocks)) {
      if (D.fieldType(field.instr) === 'BIBLIOGRAPHY' && !C.bibliographyTags(field.instr).length) return state.sources;
      for (const { tag } of C.citation(field.instr) || []) tags.add(tag.toLowerCase());
      for (const tag of C.bibliographyTags(field.instr)) tags.add(tag.toLowerCase());
    }
    return state.sources.filter(s => tags.has(s.tag.toLowerCase()));
  };
  C.paste = (doc, blocks, sources) => {
    const state = C.change(doc), remap = new Map();
    for (const source of sources) {
      if (typeof source?.tag !== 'string' || !source.tag || !source.fields || typeof source.fields !== 'object') continue;
      const existing = C.source(doc, source.tag);
      const same = existing && existing.type === source.type && existing.lcid === source.lcid &&
        existing.placeholder === source.placeholder && equal(existing.fields, source.fields)
        && (existing.xml === source.xml || (!source.xml && !existing.xml) || (source.guid && source.guid === existing.guid));
      if (same) continue;
      const tag = existing ? C.tag(doc, source.tag) : source.tag;
      state.sources.push({ ...L.clone(source), tag, guid: existing ? guid() : source.guid });
      if (tag !== source.tag) remap.set(source.tag.toLowerCase(), tag);
    }
    if (!remap.size) return;
    const rename = tag => remap.get(tag.toLowerCase()) || tag;
    for (const field of fragmentFields(blocks)) {
      const cites = C.citation(field.instr);
      if (cites) { field.instr = C.instruction(cites.map(cite => ({ ...cite, tag: rename(cite.tag) }))); }
      else if (D.fieldType(field.instr) === 'BIBLIOGRAPHY') field.instr = remapBibliography(field.instr, rename);
    }
  };
})();
