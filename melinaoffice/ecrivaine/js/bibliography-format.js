/* Format native Word bibliography records as document runs and paragraphs. */
(function () {
  'use strict';
  const L = window.L, G = L.gbt7714, D = L.D, C = L.bibliography;
  const plain = text => ({ text: String(text) });
  const italics = text => ({ text: String(text), italic: true });
  const join = (groups, sep) => groups.filter(g => g.length).flatMap((g, i) => i ? [plain(sep), ...g] : g);
  const group = (...values) => values.filter(Boolean).map(v => typeof v === 'string' ? plain(v) : v);
  const wrap = (lead, parts, tail) => parts.length ? [plain(lead), ...parts, plain(tail)] : [];
  const words = (...values) => values.filter(Boolean).join(' ');
  const list = (...values) => values.filter(Boolean).join(', ');
  const imprint = (location, publisher) => [location, publisher].filter(Boolean).join(': ');
  const withPeriod = parts => parts.length && !/[.!?]$/.test(parts.at(-1).text) ? [...parts, plain('.')] : parts;
  const sentences = (...parts) => join(parts.map(withPeriod), ' ');
  const initials = name => name.split(/[\s.]+/u).filter(Boolean).map(part =>
    part.split('-').filter(Boolean).map(s => [...s][0].toLocaleUpperCase() + '.').join('-')).join(' ');
  const switchValue = (cite, name) => cite.switches.findLast(t => t.sw?.toLowerCase() === '\\' + name)?.arg || '';
  const hides = (cite, name) => cite.switches.some(t => t.sw?.toLowerCase() === '\\' + name);
  const primaryRoles = {
    Art: ['Artist'], Film: ['Director'], Interview: ['Interviewee'], Patent: ['Inventor'],
    Performance: ['Writer', 'Performer', 'Director'], SoundRecording: ['Composer', 'Performer', 'Artist'],
  };
  const containers = {
    BookSection: 'BookTitle', JournalArticle: 'JournalName', ArticleInAPeriodical: 'PeriodicalTitle',
    ConferenceProceedings: 'ConferenceName', InternetSite: 'InternetSiteTitle', DocumentFromInternetSite: 'InternetSiteTitle',
    ElectronicSource: 'PublicationTitle', Art: 'PublicationTitle', SoundRecording: 'AlbumTitle', Interview: 'BroadcastTitle',
    Misc: 'PublicationTitle',
  };
  const hasPerson = role => role?.corporate || role?.names?.length;
  const credit = source => [...(primaryRoles[source.type] || []), 'Author', 'Editor', 'Translator']
    .map(role => source.fields['role:' + role]).find(hasPerson);
  const sortName = source => credit(source)?.corporate || credit(source)?.names.map(n => list(n.last, words(n.first, n.middle))).join('; ') || '';
  const titleOf = source => source.fields.Title || source.fields.ShortTitle || '';
  const nameJoin = (names, delimiter, conjunction) => names.length > 1
    ? names.slice(0, -1).join(delimiter) + conjunction + names.at(-1) : names[0] || '';

  function people(role, style) {
    if (!role) return '';
    if (role.corporate) return role.corporate;
    let names = role.names || [];
    if (style === 'apa') {
      const invert = n => list(n.last, initials(words(n.first, n.middle)));
      if (names.length > 7) return names.slice(0, 6).map(invert).join(', ') + ', . . . ' + invert(names.at(-1));
      return nameJoin(names.map(invert), ', ', names.length > 1 ? ', & ' : '');
    }
    if (['ieee', 'harvard', 'sist', 'isoDate', 'isoNumber', 'gb7714', 'gostName', 'gostTitle'].includes(style)) {
      const normal = n => words(initials(words(n.first, n.middle)), n.last);
      const invert = n => list(n.last, initials(words(n.first, n.middle)));
      if (style === 'ieee') return names.length > 6 ? normal(names[0]) + ' et al.' : nameJoin(names.map(normal), ', ', names.length > 2 ? ', and ' : ' and ');
      if (style === 'gb7714') return names.slice(0, 3).map(n => words(n.last, n.first, n.middle)).join(', ') + (names.length > 3 ? ', et al.' : '');
      if (style.startsWith('gost')) return names.slice(0, 3).map(invert).join(', ') + (names.length > 3 ? ' [et al.]' : '');
      if (style.startsWith('iso') || style === 'sist') return names.map(n => list(n.last.toLocaleUpperCase(), initials(words(n.first, n.middle)))).join('; ');
      return nameJoin(names.map(invert), ', ', names.length > 2 ? ', and ' : ' and ');
    }
    const formatted = names.map((n, i) => i ? words(n.first, n.middle, n.last) : list(n.last, words(n.first, n.middle)));
    if (style === 'mla' && names.length > 3) return formatted[0] + ', et al.';
    return nameJoin(formatted, ', ', names.length > 2 ? ', and ' : ' and ');
  }

  function shortNames(role, style, repeated) {
    if (!role) return '';
    if (role.corporate) return role.corporate;
    const names = (role.names || []).map(n => n.last || words(n.first, n.middle)).filter(Boolean);
    const limit = style === 'apa' ? (repeated ? 2 : 5) : style === 'mla' ? 3 : style === 'chicago' ? 3 : 3;
    if (names.length > limit) return names[0] + ' et al.';
    return nameJoin(names, ', ', style === 'apa' ? (names.length > 2 ? ', & ' : ' & ') : names.length > 2 ? ', and ' : ' and ');
  }

  const localeFor = (source, code) => {
    const id = +source.lcid || +code || 1033;
    return ({ 1028: 'zh-TW', 1029: 'cs-CZ', 1030: 'da-DK', 1031: 'de-DE', 1032: 'el-GR', 1033: 'en-US',
      1034: 'es-ES', 1035: 'fi-FI', 1036: 'fr-FR', 1037: 'he-IL', 1038: 'hu-HU', 1040: 'it-IT',
      1041: 'ja-JP', 1042: 'ko-KR', 1043: 'nl-NL', 1044: 'nb-NO', 1045: 'pl-PL', 1046: 'pt-BR',
      1049: 'ru-RU', 1053: 'sv-SE', 1055: 'tr-TR', 2052: 'zh-CN', 2057: 'en-GB', 2070: 'pt-PT' })[id] || 'en-US';
  };
  C.languages = [[1033, 'en-US'], [2057, 'en-GB'], [1036, 'fr-FR'], [1031, 'de-DE'], [1034, 'es-ES'],
    [1040, 'it-IT'], [1041, 'ja-JP'], [1042, 'ko-KR'], [2052, 'zh-CN'], [1028, 'zh-TW'], [1049, 'ru-RU'],
    [1046, 'pt-BR'], [2070, 'pt-PT'], [1043, 'nl-NL'], [1030, 'da-DK'], [1044, 'nb-NO'], [1053, 'sv-SE'],
    [1035, 'fi-FI'], [1045, 'pl-PL'], [1029, 'cs-CZ'], [1032, 'el-GR'], [1037, 'he-IL'], [1038, 'hu-HU'], [1055, 'tr-TR']];
  function monthWord(month, locale, short = false) {
    const index = +month;
    return index >= 1 && index <= 12
      ? new Intl.DateTimeFormat(locale, { month: short ? 'short' : 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, index - 1, 1)))
      : month;
  }

  const undated = locale => ({ fr: 's. d.', de: 'o. D.', es: 's. f.', it: 's.d.', pt: 's.d.',
    zh: '无日期', ja: '発行年不明', ru: 'б. г.' })[locale.split('-')[0]] || 'n.d.';

  function date(source, style, code, access = false) {
    const f = source.fields, key = access ? 'Accessed' : '', locale = localeFor(source, code);
    const year = f['Year' + key], month = f['Month' + key], day = f['Day' + key];
    const detailed = access || !['Book', 'BookSection', 'JournalArticle', 'Report', 'Film', 'SoundRecording', 'Patent'].includes(source.type);
    const name = detailed && monthWord(month, locale, ['ieee', 'mla'].includes(style));
    if (style === 'apa') return list(year || (!access && undated(locale)), detailed && words(name, day));
    if (['gb7714', 'sist', 'isoNumber', 'isoDate'].includes(style) && (month || day) && detailed)
      return [year, month && String(month).padStart(2, '0'), day && String(day).padStart(2, '0')].filter(Boolean).join('-');
    if (style === 'mla' || style === 'ieee') return detailed ? words(day, name, year) : year || '';
    return detailed ? list(words(name, day), year) : year || '';
  }

  function title(source, style, text, bibliography = false) {
    if (!text) return [];
    const part = ['BookSection', 'JournalArticle', 'ArticleInAPeriodical', 'ConferenceProceedings',
      'DocumentFromInternetSite', 'InternetSite', 'Interview', 'SoundRecording'].includes(source.type);
    if (part && ['mla', 'chicago', 'turabian', 'ieee'].includes(style) && bibliography) return group('“' + text + '”');
    if (part && (bibliography || style !== 'mla')) return group(text);
    if (['Patent', 'Case'].includes(source.type) || ['gostName', 'gostTitle', 'gb7714', 'sist'].includes(style)) return group(text);
    if (part && !bibliography) return group('“' + text + '”');
    return group(italics(text));
  }

  const numerical = new Set(['ieee', 'isoNumber', G.numeric]);
  const authorDate = new Set(['apa', 'chicago', 'harvard', 'isoDate', 'turabian', 'gb7714', 'gostName', 'gostTitle', 'sist', G.authorDate]);
  C.formatContext = doc => {
    const style = C.state(doc).style;
    const sources = C.state(doc).sources.filter(s => !s.placeholder), order = new Map(), first = new Map(), variants = new Map();
    const tags = new Set(sources.map(s => s.tag.toLowerCase()));
    for (const { it } of C.fields(doc)) for (const cite of C.citation(it.instr) || []) {
      const tag = cite.tag.toLowerCase();
      if (!tags.has(tag) || order.has(tag)) continue;
      order.set(tag, order.size + 1);
      first.set(tag, it);
    }
    if (authorDate.has(style)) {
      const byAuthorYear = new Map();
      for (const source of sources.filter(s => style === G.authorDate || order.has(s.tag.toLowerCase()))) {
        const key = style === G.authorDate ? G.authorKey(source) + '\n' + G.year(source)
          : (sortName(source) || titleOf(source)) + '\n' + (source.fields.Year || '');
        if (!byAuthorYear.has(key)) byAuthorYear.set(key, []);
        byAuthorYear.get(key).push(source);
      }
      for (const same of byAuthorYear.values()) if (same.length > 1) {
        same.sort(style === G.authorDate ? G.sort : (a, b) => titleOf(a).localeCompare(titleOf(b)));
        same.forEach((s, i) => variants.set(s.tag.toLowerCase(), String.fromCharCode(97 + i)));
      }
    }
    return { order, variants, first };
  };
  C.formatCitation = (doc, instr, current, prepared) => {
    const cites = C.citation(instr), style = C.state(doc).style;
    if (!C.style(style) || !cites?.length) return null;
    if (cites.some(c => !C.source(doc, c.tag))) return null;
    const ctx = prepared || C.formatContext(doc);
    if (G.supports(style)) return G.citation(cites.map(cite => {
      const source = C.source(doc, cite.tag), tag = source.tag.toLowerCase();
      return { source, number: ctx.order.get(tag) || source.refOrder || 1, variant: ctx.variants.get(tag) || '',
        hidden: key => hides(cite, key), pages: switchValue(cite, 'p'), prefix: switchValue(cite, 'f'), suffix: switchValue(cite, 's') };
    }), style);
    const numberStyle = numerical.has(style);
    const out = cites.map(cite => {
      const source = C.source(doc, cite.tag), f = source.fields, tag = source.tag.toLowerCase();
      if (source.placeholder) return group(cite.tag);
      const pages = switchValue(cite, 'p'), volume = switchValue(cite, 'v'), prefix = switchValue(cite, 'f'), suffix = switchValue(cite, 's');
      const names = shortNames(credit(source), style, current && ctx.first.get(tag) !== current);
      const named = hides(cite, 'n') ? [] : group(names);
      const year = hides(cite, 'y') ? '' : (f.Year || (style === 'apa' ? undated(localeFor(source, switchValue(cite, 'l'))) : '')) + (ctx.variants.get(tag) || '');
      const shortTitle = hides(cite, 't') ? [] : title(source, style, f.ShortTitle || titleOf(source));
      let parts;
      if (numberStyle) {
        const number = String(ctx.order.get(tag) || source.refOrder || 1);
        parts = group(number, pages && ', ' + (style === 'ieee' ? (/[-–]/.test(pages) ? 'pp. ' : 'p. ') : 'p. ') + pages);
      } else if (style === 'mla') {
        parts = join([named.length ? named : hides(cite, 'n') && names ? [] : shortTitle, group(volume && volume + ':', pages)], ' ');
      } else {
        const useTitle = !named.length && !(hides(cite, 'n') && names);
        const dateSep = ['chicago', 'turabian', 'isoDate', 'sist'].includes(style) ? ' ' : ', ';
        const heading = join([useTitle ? shortTitle : named, group(year)], dateSep);
        const locator = style === 'apa' && pages ? (/[-–,]/.test(pages) ? 'pp. ' : 'p. ') + pages : pages;
        parts = join([heading, group(volume && 'vol. ' + volume), group(locator)], ', ');
      }
      return [...group(prefix), ...parts, ...group(suffix)];
    });
    if (style === 'ieee') return join(out.map(p => wrap('[', p, ']')), ', ');
    return wrap('(', join(out, '; '), ')');
  };

  function entry(source, style, number, suffix, code) {
    const f = source.fields, role = credit(source), who = people(role, style), name = titleOf(source);
    const main = title(source, style, name, true), containerName = f[containers[source.type]];
    const container = containerName ? (['gostName', 'gostTitle', 'gb7714', 'sist'].includes(style) ? plain(containerName) : italics(containerName)) : null;
    const pages = f.Pages || '', year = (f.Year || '') + suffix;
    const when = (date(source, style, code) || '') + suffix;
    const publisher = f.Publisher || f.Institution || f.ProductionCompany || f.Distributor;
    const city = style === 'apa' ? list(f.City, f.StateProvince || f.CountryRegion) : f.City;
    const pub = imprint(city, publisher);
    const chapter = source.type === 'BookSection', journal = source.type === 'JournalArticle', periodical = source.type === 'ArticleInAPeriodical';
    const website = ['InternetSite', 'DocumentFromInternetSite'].includes(source.type);
    const editor = people(f['role:Editor'] || f['role:BookAuthor'], style);
    const translator = people(f['role:Translator'], style);
    const edition = f.Edition && f.Edition + ' ed.';
    const accessed = date(source, style, code, true);
    const roleLabel = {
      SoundRecording: ['Performer', 'Conductor', 'Artist'],
      Performance: ['Director', 'Performer'],
      Film: ['Writer', 'Performer', 'ProducerName'],
      Interview: ['Interviewer'],
    };
    const contributors = (roleLabel[source.type] || []).map(roleName => {
      const contributor = f['role:' + roleName];
      return contributor === role ? '' : people(contributor, style);
    });
    const special = list(
      ...contributors, f.Court, f.CaseNumber, f.PatentNumber && list(f.CountryRegion, f.PatentNumber),
      f.Theater, f.RecordingNumber, f.Broadcaster, f.Station,
      f.Department, f.ReportType && f.ReportNumber);
    const medium = f.Medium || f.Type;
    const url = f.URL;
    const volume = f.Volume && 'vol. ' + f.Volume, issue = f.Issue && 'no. ' + f.Issue;
    const labelPages = pages && (/[-–,]/.test(pages) ? 'pp. ' : 'p. ') + pages;
    const roleAndTitle = who ? [group(who), main] : [main];
    if (style === 'apa') {
      const head = who ? [group(who), group('(' + when + ')'), main] : [main, group('(' + when + ')')];
      if (journal) {
        const vol = group(f.Volume && italics(f.Volume), f.Issue && '(' + f.Issue + ')');
        return sentences(...head, join([group(container), vol, group(pages)], ', '));
      }
      if (periodical) return sentences(...head, join([group(container), group(pages)], ', '));
      if (chapter) {
        const book = [...group('In ' + (editor ? editor + ', ' : '')), ...group(container), ...group(pages && ' (' + labelPages + ')')];
        return sentences(...head, book, group(pub));
      }
      if (website || url) return [...sentences(...head, group(container)), ...group(url && ' Retrieved ' + (accessed ? accessed + ', ' : '') + 'from ' + url)];
      const details = list(edition, f.Volume && 'Vol. ' + f.Volume, translator && translator + ', Trans.', f.ReportType);
      if (details && main.length) head[head.length - 1] = [...head.at(-1), ...group(' (' + details + ')')];
      return sentences(...head, group(container), group(list(special, pub, medium)));
    }
    if (style === 'mla') {
      const periodicalInfo = journal ? words(f.Volume && f.Volume + (f.Issue ? '.' + f.Issue : ''), '(' + year + ')' + (pages ? ': ' + pages : ''))
        : words(when, pages && ': ' + pages);
      const printing = join([group(pub), group(year)], ', ');
      const bookInfo = chapter ? [group(container), group(editor && 'Ed. ' + editor), printing, group(pages)] : [group(edition), printing];
      return sentences(...roleAndTitle, ...(journal || periodical ? [join([group(container), group(periodicalInfo)], ' ')]
        : website ? [group(container), group(publisher || 'N.p.'), group(when || 'n.d.')] : bookInfo),
      group(special), group(medium || (website ? 'Web' : 'Print')), group(website && accessed));
    }
    if (style === 'chicago' || style === 'turabian') {
      const chicago = style === 'chicago';
      const head = [...(who ? [group(who)] : []), ...(chicago ? [group(year)] : []), main];
      if (journal || periodical) {
        const publication = [...group(container), ...group(container && ' '), ...group(list(f.Volume, issue)),
          ...group(!chicago && when && ' (' + when + ')'), ...group(pages && ': ' + pages)];
        return sentences(...head, publication, group(url));
      }
      if (chapter) return sentences(...head, join([group('In ', container), group(editor && 'edited by ' + editor), group(pages)], ', '),
        group(list(pub, !chicago && year)), group(url));
      return sentences(...head, group(container), group(edition), group(translator && 'Translated by ' + translator),
        group(list(pub || publisher, (!chicago || website) && when, special, medium)), group(url));
    }
    if (style === 'harvard') {
      const head = join([group(who), group(year), main], ', ');
      const book = chapter ? group('in ', container, editor && ', ' + editor + ' (ed.)') : group(container);
      const detail = journal || periodical ? list(volume, issue, labelPages) : list(edition, publisher, city, special, labelPages);
      return sentences(join([head, book, group(detail)], ', '), group(url && words('viewed', accessed, '<' + url + '>')));
    }
    if (style === 'ieee') {
      const body = join([...roleAndTitle, group(container), group(volume), group(issue),
        group(edition), group(special), group(pub), group(labelPages), group(when)], ', ');
      return [plain('[' + number + '] '), ...sentences(body, group(url && '[Online]. Available: ' + url))];
    }
    if (style === 'gb7714') {
      const codes = { Book: 'M', BookSection: 'M', JournalArticle: 'J', ArticleInAPeriodical: 'N', ConferenceProceedings: 'C',
        Report: 'R', InternetSite: 'EB/OL', DocumentFromInternetSite: 'EB/OL', ElectronicSource: 'EB', Patent: 'P' };
      const mark = '[' + (codes[source.type] || 'Z') + ']';
      const details = journal || periodical ? words(list(when, f.Volume), f.Issue && '(' + f.Issue + ')', pages && ': ' + pages)
        : list(edition, pub, when, special);
      const labelled = [...main, plain(mark)];
      const work = chapter && container ? [...labelled, plain('//'), container] : labelled;
      const attachment = chapter ? [] : group(container);
      return sentences(group(list(who, year)), work, join([attachment, group(details)], ', '), group(url));
    }
    if (style === 'gostName' || style === 'gostTitle') {
      const front = style === 'gostTitle' ? join([main, group(who)], ' / ') : join(roleAndTitle, ' ');
      const body = join([front, group(container), group(edition), group(list(pub, year)), group(list(special, labelPages))], ' — ');
      return sentences(body, group(url));
    }
    if (style === 'sist') {
      return sentences(...roleAndTitle, group(container), group(list(edition, pub, when, volume, issue, special, labelPages)), group(url));
    }
    const leadingYear = style === 'isoDate' && year;
    const body = sentences(group(list(who, leadingYear)), main, group(container),
      group(list(edition, pub, !leadingYear && when, volume, issue, special, labelPages)), group(url));
    return style === 'isoNumber' ? [plain(String(number) + '. '), ...body] : body;
  }

  C.blocksToRuns = (parts, defaults) => parts.filter(p => p.text).map(p => D.text(p.text,
    Object.assign({}, defaults, p.italic ? { i: true } : p.superscript ? { vert: 'superscript' } : {})));
  function bibliographyLocale(instr) {
    const tokens = L.fields.tokens(instr);
    const lookup = key => {
      const index = tokens.findIndex(token => token.sw?.toLowerCase() === '\\' + key);
      return index >= 0 && /^\d+$/.test(tokens[index + 1]?.v || '') ? tokens[index + 1].v : null;
    };
    return lookup('f') || lookup('l');
  }
  C.bibliographyEntries = (doc, instr = 'BIBLIOGRAPHY', prepared) => {
    const state = C.state(doc), style = state.style, restricted = C.bibliographyTags(instr);
    if (!C.style(style)) return null;
    const ctx = prepared || C.formatContext(doc), locale = bibliographyLocale(instr);
    const sorted = state.sources.filter(s => !s.placeholder &&
      (!restricted.length || restricted.some(t => C.sameTag(t, s.tag))) &&
      (style !== G.numeric || !ctx.order.size || ctx.order.has(s.tag.toLowerCase())));
    if (numerical.has(style)) sorted.sort((a, b) =>
      (ctx.order.get(a.tag.toLowerCase()) || Infinity) - (ctx.order.get(b.tag.toLowerCase()) || Infinity));
    else if (style === G.authorDate) sorted.sort(G.sort);
    else {
      const key = style === 'gostTitle' ? titleOf : s => sortName(s) || titleOf(s);
      const compare = new Intl.Collator(localeFor({ lcid: '' }, locale), { sensitivity: 'base', numeric: true }).compare;
      sorted.sort((a, b) => compare(key(a), key(b)) || compare(a.fields.Year || '', b.fields.Year || '') || compare(titleOf(a), titleOf(b)));
    }
    return sorted.map((s, i) => {
      const tag = s.tag.toLowerCase(), variant = ctx.variants.get(tag) || '';
      const number = restricted.length || style === G.numeric ? ctx.order.get(tag) || i + 1 : i + 1;
      return G.supports(style) ? G.entry(s, style, number, variant) : entry(s, style, number, variant, locale);
    });
  };
  C.bibliographyBlocks = (doc, instr, prepared, worksCited) => {
    if (!C.style(C.state(doc).style)) return null;
    const entries = worksCited && !C.bibliographyTags(instr).length ? [] : C.bibliographyEntries(doc, instr, prepared);
    if (!entries) return null;
    if (!entries.length) return [D.para([D.text(L.t('There are no sources in the current document.'))])];
    return entries.map(parts => D.para(C.blocksToRuns(parts), { style: D.useStyle(doc, 'Bibliography') }));
  };
})();
