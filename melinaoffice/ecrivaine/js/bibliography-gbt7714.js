/* GB/T 7714—2025: sections 5–9 and Appendix A. */
(function () {
  'use strict';
  const L = window.L, G = (L.gbt7714 = {});
  G.numeric = 'gbt7714-2025-numeric';
  G.authorDate = 'gbt7714-2025-author-date';
  G.supports = id => id === G.numeric || id === G.authorDate;
  const fields = {
    'role:Author': L.N('Author'), Title: L.N('Title'), Subtitle: L.N('Subtitle'), Year: L.N('Year'),
    Publisher: L.N('Publisher'), City: L.N('City'), Institution: L.N('Institution'), Pages: L.N('Pages'),
    StandardNumber: L.N('Standard number'), Version: L.N('Version'), URL: L.N('URL'),
    DOI: L.N('DOI'), CSTR: L.N('CSTR'), PersistentIdentifier: L.N('Other persistent identifier'),
    PublicationDate: L.N('Publication or update date'), AccessDate: L.N('Access date'),
    CarrierCode: L.N('Carrier code'), ResourceCode: L.N('Resource type code'),
    ArchiveNumber: L.N('Archive number'), Scale: L.N('Map scale'), Dimensions: L.N('Dimensions'),
    ReportNumber: L.N('Report number'), ConferencePlace: L.N('Conference location'),
    ConferenceYear: L.N('Conference year'), ConferenceName: L.N('Conference publication name'), Platform: L.N('Publication platform'),
  };
  const web = 'PublicationDate AccessDate URL DOI CSTR PersistentIdentifier CarrierCode';
  const advanced = {
    Thesis: [L.N('Thesis'), 'Institution City Year Pages URL'],
    Standard: [L.N('Standard'), 'StandardNumber URL'],
    Archive: [L.N('Archive'), 'ArchiveNumber City Institution PublicationDate Pages URL'],
    Map: [L.N('Map'), 'Scale Edition City Publisher Year Dimensions URL'],
    Dataset: [L.N('Dataset'), 'Version Platform PublicationDate AccessDate URL DOI CSTR'],
    Preprint: [L.N('Preprint'), 'Version Platform PublicationDate AccessDate URL DOI CSTR'],
    Proceedings: [L.N('Conference proceedings volume'), 'ConferenceName ConferenceYear Pages URL'],
    Serial: [L.N('Serial publication'), 'Year Volume Issue City Publisher URL'],
  };
  const extra = {
    Book: 'Subtitle ' + web, BookSection: 'Subtitle ' + web,
    JournalArticle: 'Subtitle ' + web, ArticleInAPeriodical: 'Subtitle ' + web,
    ConferenceProceedings: 'Subtitle ConferencePlace ConferenceYear ' + web,
    Report: 'Subtitle ReportNumber ' + web, Patent: 'Subtitle ' + web,
    InternetSite: 'Subtitle ' + web, DocumentFromInternetSite: 'Subtitle ' + web,
  };
  G.extraTypes = Object.fromEntries(Object.entries(advanced).map(([id, [label]]) => [id, label]));
  G.extraFields = new Set(('Subtitle ' + web + ' ArchiveNumber Scale Dimensions ReportNumber ConferencePlace ConferenceYear Platform ResourceCode').split(' '));
  const core = {
    Book: 'role:Author Title role:Translator Edition City Publisher Year Pages',
    BookSection: 'role:Author Title role:BookAuthor BookTitle role:Editor Edition City Publisher Year Pages',
    JournalArticle: 'role:Author Title JournalName Year Volume Issue Pages',
    ArticleInAPeriodical: 'role:Author Title PeriodicalTitle Year Month Day Pages ResourceCode',
    ConferenceProceedings: 'role:Author Title ConferenceName ConferenceYear Year Pages',
    Report: 'role:Author Title Year Month Day Pages',
    Patent: 'role:Author Title PatentNumber Year Month Day Pages',
    InternetSite: 'role:Author Title Year Month Day YearAccessed MonthAccessed DayAccessed',
    DocumentFromInternetSite: 'role:Author Title Year Month Day YearAccessed MonthAccessed DayAccessed',
  };
  G.form = (type, base, all) => {
    const [label, suggested] = Object.hasOwn(advanced, type) ? advanced[type] : [];
    if (!base && !label) return [];
    const list = base?.fields || [];
    const keys = label ? 'role:Author Title ' + suggested : core[type] || list.slice(0, 5).map(([key]) => key).join(' ');
    const additions = label ? 'Subtitle ' + web : extra[type] || 'Subtitle ' + web;
    const selected = new Set((keys + ' ' + additions + (all ? ' ResourceCode' : '')).split(' ').filter(Boolean));
    if (!all && !label) for (const key of ['PersistentIdentifier', 'CarrierCode']) selected.delete(key);
    const options = all ? [...list] : list.filter(([key]) => selected.has(key));
    if (all && label) for (const key of ['City', 'Publisher', 'Year', 'Version']) selected.add(key);
    for (const key of selected) if (!options.some(([id]) => key === id)) {
      const field = fields[key] || ({ Edition: L.N('Edition'), Volume: L.N('Volume'), Issue: L.N('Issue'),
        PatentNumber: L.N('Patent number'), Month: L.N('Month'), Day: L.N('Day') })[key];
      if (field) options.push([key, field, key === 'role:Author']);
    }
    if (type === 'Patent') {
      const index = options.findIndex(([key]) => key === 'role:Author');
      if (index >= 0) options.splice(index, 1);
      options.unshift(['role:Author', L.N('Patent applicant or owner'), true]);
    }
    return options;
  };

  const han = /\p{Script=Han}/u, kana = /[\p{Script=Hiragana}\p{Script=Katakana}]/u, russian = /\p{Script=Cyrillic}/u;
  function language(source) {
    const lcid = +source.lcid, title = source.fields.Title || '';
    if ([2052, 1028, 3076, 4100, 5124].includes(lcid) || (!lcid && han.test(title) && !kana.test(title))) return 'zh';
    if (lcid === 1041 || (!lcid && kana.test(title))) return 'ja';
    if (lcid === 1049 || (!lcid && russian.test(title))) return 'ru';
    if (lcid === 1042 || /\p{Script=Hangul}/u.test(title)) return 'other';
    return /^\p{Script=Latin}/u.test(title) ? 'latin' : 'other';
  }
  const role = (s, name = 'Author') => s.fields['role:' + name];
  function authors(s) {
    if (s.type === 'Patent') return role(s) || role(s, 'Inventor');
    const main = { Art: 'Artist', Film: 'Director', Interview: 'Interviewee', SoundRecording: 'Composer', Performance: 'Writer' };
    return role(s) || role(s, main[s.type]) || role(s, 'Editor');
  }
  const cleanName = n => [n.last, n.first, n.middle].filter(Boolean).join(han.test(n.last || '') ? '' : ' ');
  const initials = text => (text || '').split(/[ .]+/u).filter(Boolean)
    .map(word => word.split('-').map(part => Array.from(part)[0]?.toUpperCase() || '').join('-')).join(' ');
  function writerName(n, lang) {
    if (lang === 'zh' || lang === 'ja' || han.test(n.last || '')) return cleanName(n);
    const last = (n.last || '').replace(/^\p{L}/u, letter => letter.toUpperCase());
    return [last, initials(n.first), initials(n.middle)].filter(Boolean).join(' ');
  }
  const compact = (parts, separator) => parts.filter(Boolean).join(separator);
  const persons = (credit, lang, comma) => credit?.corporate || compact([
    ...(credit?.names || []).slice(0, 3).map(n => writerName(n, lang)),
    credit?.names?.length > 3 ? (lang === 'zh' ? '等' : lang === 'ja' ? 'ほか' : lang === 'ru' ? 'и др.' : 'et al.') : '',
  ], comma);
  const yearOf = f => f.Year || /^\d{4}(?=-|$)/.exec(f.PublicationDate || '')?.[0] || '';
  G.year = source => yearOf(source.fields);
  G.authorKey = source => authors(source)?.corporate || authors(source)?.names?.map(cleanName).join(', ') || '';
  G.sort = (a, b) => {
    const langs = ['zh', 'ja', 'latin', 'ru', 'other'], x = language(a), y = language(b);
    if (x !== y) return langs.indexOf(x) - langs.indexOf(y);
    const collator = new Intl.Collator(x === 'zh' ? 'zh-CN-u-co-pinyin' : x === 'latin' || x === 'other' ? 'en' : x);
    const compare = collator.compare;
    return compare(G.authorKey(a), G.authorKey(b)) || compare(G.year(a), G.year(b)) || compare(a.fields.Title || '', b.fields.Title || '');
  };

  const part = (text, superscript) => ({ text, superscript });
  const codes = {
    Book: 'M', BookSection: 'M', JournalArticle: 'J', ArticleInAPeriodical: 'N', ConferenceProceedings: 'C',
    Proceedings: 'C', Report: 'R', Patent: 'P', InternetSite: 'EB', DocumentFromInternetSite: 'EB',
    Thesis: 'D', Standard: 'S', Archive: 'A', Map: 'CM', Dataset: 'DS', Preprint: 'PP', Serial: 'J',
  };
  function date(f, suffix = '') {
    const year = f['Year' + suffix], month = f['Month' + suffix], day = f['Day' + suffix];
    if (!year) return '';
    return compact([year, month && String(month).padStart(2, '0'), month && day && String(day).padStart(2, '0')], '-');
  }
  const pages = value => (value || '').replace(/[–—]/g, '-');
  function identifiers(f) {
    const values = [[f.DOI, 'DOI'], [f.CSTR, 'CSTR'], [f.PersistentIdentifier, '']];
    let url = f.URL || '';
    try { url = decodeURIComponent(url); } catch (error) { /* retain the supplied URL */ }
    return values.flatMap(([value, label]) => {
      if (!value) return [];
      const id = value.replace(/^(?:(?:DOI|CSTR)\s*[:：]\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '');
      return id && !url.toLowerCase().includes(id.toLowerCase()) ? [label ? label + ':' + id : id] : [];
    });
  }

  G.entry = (source, style, number, variant) => {
    const f = source.fields, type = source.type, lang = language(source), cn = lang === 'zh' || lang === 'ja';
    const comma = cn ? '，' : ', ', colon = cn ? '：' : ': ', authorDate = style === G.authorDate;
    const issueMark = value => cn ? '（' + value + '）' : '(' + value + ')';
    const year = yearOf(f), release = f.PublicationDate || date(f), access = f.AccessDate || date(f, 'Accessed');
    const web = ['InternetSite', 'DocumentFromInternetSite', 'Dataset', 'Preprint'].includes(type);
    const carrier = f.CarrierCode?.toUpperCase() || ((web || f.URL || f.DOI || f.CSTR || f.PersistentIdentifier) ? 'OL' : '');
    const code = f.ResourceCode?.toUpperCase() || codes[type] || 'Z';
    const mark = '[' + compact([code, carrier], '/') + ']';
    const title = compact([f.Title || f.ShortTitle || '[' + source.tag + ']', f.Subtitle], colon);
    const author = type === 'Standard' ? '' : persons(authors(source), lang, comma);
    const named = author || (authorDate ? (cn ? '佚名' : 'Anon') : '');
    const publisher = f.Publisher || f.Institution, city = f.City;
    const imprint = compact([compact([city, publisher], colon), !authorDate && year], comma);
    const page = pages(f.Pages);
    const withPages = text => compact([text, page], colon);
    const suffix = [...(f.URL ? [f.URL] : []), ...identifiers(f)];
    const other = persons(role(source, 'Translator'), lang, comma);
    const translator = other ? other + comma + (cn ? '译' : 'trans.') : '';
    const sourceTitle = title + mark;
    let body;
    switch (type) {
      case 'BookSection':
      case 'ConferenceProceedings': {
        const host = type === 'BookSection' ? f.BookTitle : f.ConferenceName;
        const hostAuthor = persons(role(source, 'BookAuthor') || role(source, 'Editor'), lang, comma);
        const meeting = type === 'BookSection' ? '' : f.ConferenceYear || (!authorDate && year);
        const container = compact([compact([hostAuthor, host], '. '), meeting], comma);
        body = type === 'ConferenceProceedings' ? [withPages(compact([sourceTitle, container], '//'))]
          : [compact([sourceTitle, container], '//'), translator, f.Edition, withPages(imprint)];
        break;
      }
      case 'JournalArticle':
      case 'ArticleInAPeriodical': {
        const newspaper = code === 'N', name = f.JournalName || f.PeriodicalTitle;
        const volumeIssue = (f.Volume || '') + (f.Issue ? issueMark(f.Issue) : '');
        const publication = compact([name, newspaper ? (!authorDate ? release : '') : (!authorDate ? year : ''), newspaper ? '' : volumeIssue], comma);
        body = [sourceTitle, translator, newspaper ? publication + (page ? issueMark(page) : '') : withPages(publication)];
        break;
      }
      case 'Standard':
        body = [compact([f.StandardNumber, title], ' ') + mark];
        break;
      case 'Archive':
        body = [compact([title, f.ArchiveNumber], colon) + mark, withPages(compact([compact([city, publisher], colon), !authorDate && release], comma))];
        break;
      case 'Patent':
        body = [compact([title, f.PatentNumber], colon) + mark, withPages(!authorDate && release)];
        break;
      case 'Report':
        body = [compact([title, f.ReportNumber], colon) + mark, withPages(!authorDate && release)];
        break;
      case 'Map':
        body = [f.Scale ? title + '. ' + f.Scale + mark : sourceTitle, f.Edition, imprint, f.Dimensions];
        break;
      case 'Dataset':
      case 'Preprint':
      case 'InternetSite':
      case 'DocumentFromInternetSite':
        body = [sourceTitle, f.Version, compact([f.Platform, !authorDate && release && '(' + release + ')', access && '[' + access + ']'], ' ')];
        break;
      case 'Proceedings':
        body = [withPages(compact([sourceTitle, compact([f.ConferenceName, f.ConferenceYear || (!authorDate && year)], comma)], '//'))];
        break;
      case 'Serial':
        body = [sourceTitle, compact([!authorDate && year, (f.Volume || '') + (f.Issue ? '(' + f.Issue + ')' : '')], comma), imprint];
        break;
      default:
        body = [sourceTitle, translator, f.Edition, withPages(imprint)];
    }
    const head = authorDate ? compact([named, (year || (cn ? '出版年不详' : 'n.d.')) + variant], comma) : named;
    const text = compact([head, ...body, ...suffix], '. ');
    return [part((authorDate ? '' : '[' + number + '] ') + text + (/[.!?。]$/.test(text) ? '' : '.'))];
  };

  G.citation = (items, style) => {
    const chunks = [];
    // Combine adjacent unqualified references. A locator belongs outside its own brackets.
    let numbers = [];
    function flush() {
      if (!numbers.length) return;
      const ranges = [];
      for (let i = 0; i < numbers.length; i++) {
        const first = numbers[i];
        let last = first;
        while (numbers[i + 1] === last + 1) last = numbers[++i];
        ranges.push(first === last ? String(first) : first + '-' + last);
      }
      chunks.push(part('[' + ranges.join(',') + ']'));
      numbers = [];
    }
    for (const item of items) {
      const { source, number, variant, hidden, prefix, suffix } = item;
      const page = pages(item.pages), lang = language(source), cn = lang === 'zh' || lang === 'ja';
      if (style === G.numeric && !source.placeholder && !page && !prefix && !suffix) { if (!numbers.includes(number)) numbers.push(number); continue; }
      flush();
      if (prefix) chunks.push(part(prefix));
      if (source.placeholder) chunks.push(part('[' + source.tag + ']'));
      else if (style === G.numeric) chunks.push(part('[' + number + ']'));
      else {
        const people = authors(source);
        const names = people?.names || [];
        const first = names[0];
        const name = people?.corporate || (first ? (cn ? cleanName(first) : first.last || first.first) : cn ? '佚名' : 'Anon');
        const short = name + (names.length > 1 ? (cn ? ' 等' : ' et al.') : '');
        const heading = compact([!hidden('n') && short, !hidden('y') && (G.year(source) || (cn ? '出版年不详' : 'n.d.')) + variant], cn ? '，' : ', ');
        if (heading) chunks.push(part((cn ? '（' : '(') + heading + (cn ? '）' : ')')));
      }
      if (page && !source.placeholder) chunks.push(part(page, true));
      if (suffix) chunks.push(part(suffix));
    }
    flush();
    return chunks;
  };
})();
