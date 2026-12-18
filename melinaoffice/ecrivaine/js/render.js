/* Ecrivaine — rendering of paragraphs, runs and tables into DOM.
 * Every paragraph fragment is <div class="p" data-pid data-from data-to><div class="pc">…spans…</div></div>.
 * Spans that map to model content carry data-o (start offset) and data-n (length).
 */
(function () {
  'use strict';
  const L = window.L, D = L.D;
  const R = (L.R = {});
  const PX = D.PX;
  R.px = (pt) => Math.round(pt * PX * 100) / 100;

  /* ---------- font metrics (line height of "single" spacing as a multiple of font size) ---------- */
  /* (Times New Roman, Arial, Calibri, Cambria, Courier New, Georgia and Verdana as Word 2016 prints them at 10 to 12 pt,
     tmp/lead-q/lh: a little taller than the fonts' own metrics, 13.8 pt for 12 pt Times New Roman, not 13.79) */
  const LH = {
    'calibri': 1.2209, 'calibri light': 1.2209, 'cambria': 1.1727, 'times new roman': 1.1502, 'arial': 1.1502, 'courier new': 1.1331, 'verdana': 1.2155, 'georgia': 1.1363,
    'tahoma': 1.2069, 'trebuchet ms': 1.1611, 'segoe ui': 1.3301, 'garamond': 1.1235, 'comic sans ms': 1.3936, 'book antiqua': 1.1704, 'bookman old style': 1.1636, 'century gothic': 1.2251,
    'palatino linotype': 1.1353, 'lucida console': 1.0, 'impact': 1.2197, 'arial black': 1.41, 'arial narrow': 1.1502, 'franklin gothic medium': 1.1338, 'symbol': 1.2275, 'wingdings': 1.1, 'aptos': 1.2, 'helvetica': 1.1502,
    /* the metric-compatible families, as tall as the fonts they stand in for (Word printed Liberation Sans as Arial) */
    'liberation sans': 1.1502, 'arimo': 1.1502, 'liberation serif': 1.1502, 'tinos': 1.1502, 'liberation mono': 1.1331, 'cousine': 1.1331, 'carlito': 1.2209, 'caladea': 1.1727,
    /* East Asian fonts, by their English names (L.fontKey: ＭＳ 明朝 is ms mincho), from the fonts' Windows metrics;
       unverified against Word (python3 tools/linegrid.py fonts measures them from its PDF) */
    'ms mincho': 1.0, 'ms pmincho': 1.0, 'ms gothic': 1.0, 'ms pgothic': 1.0, 'ms ui gothic': 1.0, 'yu mincho': 1.73, 'yu gothic': 1.73, 'yu gothic light': 1.73,
    'meiryo': 1.5, 'malgun gothic': 1.33,
  };
  R.lineFactor = (font) => LH[L.fontKey(font)] || 1.17;
  /** a line height v (a multiple of a font size of pt) as CSS's unitless number, nudged so that the browser's line,
      which it cuts down to a 64th of a pixel, comes to the nearest 64th: lines 13.8 pt apart stay 13.8 pt apart and not
      13.79, which over a page decides whether its last line fits (Word) */
  R.lhNum = (v, pt) => { const px = R.px(pt || 12); return String(L.round((Math.round(v * px * 64) + 0.5) / 64 / px, 6)); };
  /* a run's line factor: its East Asian font's where its text has East Asian characters and that font is taller */
  const runFactorFont = (r) => (r.eaText && r.fontEA && LH[L.fontKey(r.fontEA)] > R.lineFactor(r.font) ? r.fontEA : r.font);
  const SPACE_EM = { 'times new roman': 0.25, arial: 0.2778, calibri: 0.2261, 'calibri light': 0.2261, cambria: 0.2197, georgia: 0.2412, verdana: 0.3516, tahoma: 0.3125, 'courier new': 0.6, garamond: 0.25, 'book antiqua': 0.25, 'palatino linotype': 0.25, 'segoe ui': 0.2744, 'trebuchet ms': 0.3013, 'century gothic': 0.2773, helvetica: 0.2778, aptos: 0.2, 'arial narrow': 0.2278,
    'liberation sans': 0.2778, arimo: 0.2778, 'liberation mono': 0.6, cousine: 0.6, carlito: 0.2261, caladea: 0.2197,
    simsun: 0.5, nsimsun: 0.5, simhei: 0.5, kaiti: 0.5, fangsong: 0.5, dengxian: 0.5, 'microsoft yahei': 0.5, 'ms gothic': 0.5, 'ms mincho': 0.5 };
  R.spaceEm = (font) => SPACE_EM[L.fontKey(font)] || 0.25;
  /* Word's balanceSingleByteDoubleByteWidth draws an ASCII space as half a fullwidth em */
  R.balanceSBCS = (d) => D.layoutOn(d?.settings, 'balanceSingleByteDoubleByteWidth');
  /** LibreOffice BalanceCjkSpaces (tdf#88908): a normal space becomes half an ideographic em when the
      portion is CJK, or it touches another space, or it is the first or last character of the portion.
      A single space between Latin letters keeps the font's own width. Ideographic space is left alone. */
  R.balancedSpaceParts = function (text, cjk) {
    if (!text.includes(' ')) return [{ text, half: false }];
    const parts = [];
    let buf = '', half = false;
    const flush = () => { if (buf) { parts.push({ text: buf, half }); buf = ''; } };
    for (let i = 0; i < text.length; i++) {
      let h = false;
      if (text.charAt(i) === ' ') {
        const prev = i === 0 || !!cjk || text.charAt(i - 1) === ' ';
        const next = i === text.length - 1 || !!cjk || text.charAt(i + 1) === ' ';
        h = prev || next;
      }
      if (buf && h !== half) flush();
      half = h;
      buf += text.charAt(i);
    }
    flush();
    return parts;
  };
  // These Japanese faces have fixed half/full-width advances in Word.
  // Their proportional stand-ins can have a much narrower ASCII space.
  const fixedJapanese = new Set(['ms gothic', 'ms mincho']);
  R.spaceParts = function (text, font, cjk, balanced) {
    if (fixedJapanese.has(L.fontKey(font))) {
      return text.split(/( +|　+)/).filter(Boolean).map(part => ({
        text: part, width: part[0] === ' ' ? 0.5 : part[0] === '　' ? 1 : undefined,
      }));
    }
    if (!balanced) return [{ text }];
    return R.balancedSpaceParts(text, cjk).map(part => ({ text: part.text, width: part.half ? 0.5 : undefined }));
  };
  const spaceAdvances = new Map();
  let spaceProbe;
  /** Signed letter-spacing correction for the glyph actually used by the CSS stack. */
  R.spaceAdjustment = function (r, width) {
    const ch = width === 1 ? '　' : ' ';
    const font = r.font || 'Times New Roman';
    const size = (r.sz || 12) * (r.vert === 'superscript' || r.vert === 'subscript' ? 0.65 : 1);
    let advance = width === 1 ? 1 : R.spaceEm(font);
    if (typeof document !== 'undefined') {
      spaceProbe ||= document.createElement('canvas').getContext('2d');
      if (spaceProbe) {
        const css = `${r.i ? 'italic ' : ''}${r.b ? 'bold ' : ''}100px ${L.fontStack(font, r.fontEA)}`;
        const key = ch + css;
        let measured = spaceAdvances.get(key);
        if (measured == null) {
          spaceProbe.font = css;
          measured = spaceProbe.measureText(ch).width / 100;
          if (measured > 0 && document.fonts?.status !== 'loading') spaceAdvances.set(key, measured);
        }
        if (measured > 0) advance = measured;
      }
    }
    return L.round((width - advance) * R.px(size), 2);
  };
  /** one fullwidth East Asian advance (ideographs and fullwidth punctuation, not halfwidth kana) */
  R.fullWidthChar = (ch) => {
    const c = ch.codePointAt(0);
    return (c >= 0x1100 && c <= 0x11FF) || (c >= 0x2E80 && c <= 0x9FFF) || (c >= 0xAC00 && c <= 0xD7AF) || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0xFE30 && c <= 0xFE4F) || (c >= 0xFF01 && c <= 0xFF60) || (c >= 0xFFE0 && c <= 0xFFE6);
  };
  /** fullwidth punctuation whose advance a justified line may narrow, down to half an em */
  R.compressPunct = (ch) => {
    if (!ch) return '';
    if ('、。，．：；'.includes(ch)) return 'middle';
    if ('〈《「『【〔〖〘〚（［｛〝'.includes(ch)) return 'left';
    if ('〉》」』】〕〗〙〛）］｝〞〟'.includes(ch)) return 'right';
    return '';
  };
  /** the document allows that squeeze (Word's compress punctuation; kana is left alone) */
  R.punctCompress = (d) => !d || !d.settings || d.settings.charSpacing !== 'doNotCompress';
  /**
   * One line of fullwidth advances (px) under distributed or justified alignment.
   * Shorter than the measure: distributed spreads the spare space between characters.
   * Longer: fullwidth punctuation may narrow to half an em, and only by as much as the
   * overflow needs. If that still does not fit, the line wraps (null). Justified text
   * that already fits is left as the last line of a justified paragraph.
   */
  R.distributeFit = function (advances, inner, opts) {
    opts = opts || {};
    const chars = opts.chars || [];
    const n = advances.length;
    if (!n || !(inner > 0)) return null;
    let sum = 0;
    for (const w of advances) sum += w;
    const over = sum - inner;
    if (over > 0.05) {
      if (opts.compress === false) return null;
      let budget = 0;
      const save = [];
      for (let i = 0; i < n; i++) {
        const w = advances[i];
        const room = R.compressPunct(chars[i]) && w >= 0.75 * (opts.em || w) ? w / 2 : 0;
        save.push(room);
        budget += room;
      }
      if (!(budget > 0) || over > budget + 0.5) return null;
      const frac = over / budget;
      const out = [];
      let got = 0;
      for (let i = 0; i < n; i++) {
        const w = advances[i] - save[i] * frac;
        out.push(w);
        got += w;
      }
      const dust = inner - got;
      if (Math.abs(dust) > 0.01) {
        for (let i = n - 1; i >= 0; i--) if (save[i]) { out[i] += dust; break; }
      }
      return { advances: out };
    }
    if (opts.mode === 'justify') return null;
    return { gap: n > 1 ? Math.max(0, -over / (n - 1)) : 0 };
  };
  /* a lone equation is a display zone, including one that has only its number.
     Whitespace alone is not: that space is what keeps a converted inline equation inline. */
  R.mathSolo = (p) => {
    let maths = 0, other = '';
    for (const it of p.runs) {
      if (it.t === 'raw' && it.math) maths++;
      else if (it.t === 'text') other += it.text;
      else if (it.t === 'tab' || it.t === 'ptab' || D.ilen(it) === 0 || it.t === 'fb' || it.t === 'fs' || it.t === 'fe') continue;
      else return false;
    }
    return maths === 1 && other.replace(/[\s()[\]0-9.,:;\-–a-zA-Z]/g, '').length === 0 && other.trim().length <= 14 && !/^\s+$/.test(other);
  };
  /* a paragraph whose text is only an equation number: Word still centers the display equation on a justified line */
  R.mathLine = (p) => {
    let text = '';
    for (const it of p.runs) {
      if (it.t === 'raw' && it.math) continue;
      if (it.t === 'text') text += it.text;
      else if (it.t === 'tab' || it.t === 'ptab' || it.t === 'br' || D.ilen(it) === 0) continue;
      else return false;
    }
    return text.replace(/[\s()[\]0-9.,:;\-–]/g, '').length === 0;
  };
  /* an equation number such as (1), not a lone equation and not ordinary text */
  R.mathNumbered = (p) => {
    if (!R.mathLine(p)) return false;
    let text = '';
    for (const it of p.runs) if (it.t === 'text' && !(it.rPr && it.rPr.del)) text += it.text || '';
    return /\d/.test(text);
  };
  /**
   * Where a display equation sits on a justified line.
   * Left and Right do what they say. Centered and Centered as Group both center the equation
   * (Centered as Group is what Word uses when m:jc is omitted). A group of equations stays
   * aligned with each other; an equation number sits on the right margin.
   */
  R.mathAlign = function (jc) {
    if (jc === 'left' || jc === 'right') return jc;
    return 'center';
  };
  /* equations: MathML built once per source XML */
  const mathCache = new Map();
  R.mathFor = (it) => {
    if (!L.omml) return null;
    let m = mathCache.get(it.xml);
    if (m === undefined) {
      try { m = L.omml.toMathML(it.xml); } catch (e) { m = null; }
      if (mathCache.size > 500) mathCache.clear();
      mathCache.set(it.xml, m);
    }
    return m;
  };
  /* A line of math wider than its column or text box breaks before a binary operator (L.omml.fit). */
  R.fitMath = function (frag, frameW) {
    if (L.omml && L.omml.fit) L.omml.fit(frag, frameW);
  };

  /* ---------- colours ---------- */
  R.HIGHLIGHT = { yellow: '#FFFF00', green: '#00FF00', cyan: '#00FFFF', magenta: '#FF00FF', blue: '#0000FF', red: '#FF0000', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#C0C0C0', black: '#000000', white: '#FFFFFF' };
  R.HIGHLIGHT_NAMES = Object.keys(R.HIGHLIGHT);
  R.col = (c, dflt) => (!c || c === 'auto' ? dflt || '' : '#' + String(c).replace(/^#/, ''));
  R.AUTHOR_COLORS = ['#C00000', '#1F4FBF', '#2E8B37', '#9B3FB0', '#C06000', '#008080', '#7F6000', '#B03060'];
  const authors = [];
  R.authorColor = (name) => { let i = authors.indexOf(name || ''); if (i < 0) { authors.push(name || ''); i = authors.length - 1; } return R.AUTHOR_COLORS[i % R.AUTHOR_COLORS.length]; };
  R.authors = () => authors.slice();
  /* automatic text colour turns white on dark shading (same luminance threshold LibreOffice uses for Word compatibility) */
  R.isDark = (hex) => { if (!hex || hex === 'auto') return false; const [r, g, b] = L.color.hexToRgb('#' + String(hex).replace('#', '')); return (r * 299 + g * 587 + b * 114) / 1000 <= 156; };
  /** 'pct25' style shading over a colour: that share of the pattern colour over the fill (pct12 is 12.5%) */
  R.shadeCSS = function (shd) {
    if (!shd || shd.val === 'nil') return '';
    const fill = shd.fill && shd.fill !== 'auto' ? '#' + shd.fill : null;
    const v = shd.val || 'clear';
    if (v === 'clear') return fill || '';
    const fg = shd.color && shd.color !== 'auto' ? '#' + shd.color : '#000000';
    if (v === 'solid') return fg;
    const m = /^pct(\d+)$/.exec(v);
    if (m) return L.color.mix(fill || '#FFFFFF', fg, ({ 12: 12.5, 37: 37.5, 62: 62.5, 87: 87.5 }[m[1]] || +m[1]) / 100);
    /* patterns approximated by their density */
    const dens = { horzStripe: 0.5, vertStripe: 0.5, reverseDiagStripe: 0.5, diagStripe: 0.5, horzCross: 0.6, diagCross: 0.6, thinHorzStripe: 0.25, thinVertStripe: 0.25, thinReverseDiagStripe: 0.25, thinDiagStripe: 0.25, thinHorzCross: 0.4, thinDiagCross: 0.4 }[v];
    return dens ? L.color.mix(fill || '#FFFFFF', fg, dens) : fill || '';
  };

  /* ---------- borders ---------- */
  R.borderCSS = function (b) {
    if (!b || !b.val || b.val === 'nil' || b.val === 'none') return 'none';
    const w = Math.max(0.75, (b.sz || 0.5) * PX);
    const c = R.col(b.color, '#000000');
    const v = b.val;
    let style = 'solid', width = w;
    if (v === 'double' || /^thinThick|^thickThin|triple/.test(v)) { style = 'double'; width = Math.max(3, w * 3); }
    else if (v === 'dotted') style = 'dotted';
    else if (/dash/.test(v) && !/dot/i.test(v)) style = 'dashed';
    else if (/dotDash|dotDotDash/.test(v)) style = 'dashed';
    else if (v === 'thick') width = Math.max(1.5, w);
    else if (v === 'threeDEmboss' || v === 'outset') style = 'outset';
    else if (v === 'threeDEngrave' || v === 'inset') style = 'inset';
    else if (v === 'wave' || v === 'doubleWave') style = 'solid';
    return `${L.round(width, 2)}px ${style} ${c || '#000'}`;
  };
  R.hasBorder = (b) => !!(b && b.val && b.val !== 'nil' && b.val !== 'none');
  /* Word draws one line on a shared edge. A heavier style wins; the same weight keeps the cell above or to the left. */
  const BORDER_RANK = { hair: 1, dotted: 2, dotDotDash: 3, dotDash: 4, dashed: 5, dashSmallGap: 5, single: 6, wave: 6, threeDEmboss: 6, threeDEngrave: 6, outset: 6, inset: 6, thick: 12, double: 13, triple: 13, doubleWave: 13, thinThickSmallGap: 13, thickThinSmallGap: 13, thinThickMediumGap: 13, thickThinMediumGap: 13, thinThickLargeGap: 13, thickThinLargeGap: 13 };
  R.borderRank = (b) => (!b || !b.val || b.val === 'nil' || b.val === 'none' ? 0 : (BORDER_RANK[b.val] != null ? BORDER_RANK[b.val] : 6) * 1000 + (b.sz || 0.5) * 10);
  R.borderWins = (aboveOrLeft, belowOrRight) => {
    const wa = R.borderRank(aboveOrLeft), wb = R.borderRank(belowOrRight);
    if (!wa && !wb) return null;
    if (wb > wa) return belowOrRight;
    return aboveOrLeft || belowOrRight;
  };
  /* Browsers snap border widths to whole device pixels (a 0.5pt rule becomes 1px at 100%), so each table
     row grows by a fraction of a pixel; over a long table that is enough to push rows to another page.
     snapPx(w): the width the browser really draws for a w px border (measured once per width and DPR). */
  const snapCache = new Map();
  R.snapPx = function (w) {
    if (!(w > 0)) return 0;
    const k = Math.round(w * 1000) + '@' + (window.devicePixelRatio || 1);
    let v = snapCache.get(k);
    if (v === undefined) {
      const dv = document.createElement('div');
      dv.style.cssText = `position:absolute;visibility:hidden;left:0;top:0;width:10px;height:0;border-top:${w}px solid #000`;
      document.body.appendChild(dv);
      v = dv.getBoundingClientRect().height;
      dv.remove();
      snapCache.set(k, v);
    }
    return v;
  };
  /** how much taller (px, may be negative) a drawn border is than the border Word lays out */
  R.borderExcess = function (b) {
    if (!R.hasBorder(b)) return 0;
    const v = b.val;
    if (v !== 'single' && v !== 'dotted' && v !== 'dashed' && !/^dash|^dot/.test(v)) return 0;
    const exact = (b.sz || 0.5) * PX;
    const drawn = Math.max(0.75, exact);
    return R.snapPx(L.round(drawn, 2)) - exact;
  };

  /** Word 2010's text effects (w14) as CSS: a gradient fill painted through the letters, the outline as a stroke over
      them, shadow and glow as text shadows; each only while the property it stands in place of is as it was read
      (setting a colour drops the fill, as in Word) */
  R.textEffectsCSS = function (r) {
    const fx = r.fx, own = fx.own || {}, s = [];
    const rgba = (c, a) => L.color.rgba(c, a);
    if (fx.fill && (r.color || null) === (own.color || null)) {
      const f = fx.fill;
      if (f.t === 'none') s.push('color:transparent');
      else if (f.t === 'solid') s.push(`color:${rgba(f.c, f.a)}`);
      else if (f.t === 'grad' && f.stops && f.stops.length) {
        const stops = L.color.lightStops(f.stops.slice().sort((a, b) => a.p - b.p).map((g) => ({ p: g.p, c: g.c, a: g.a })));
        s.push(`background-image:linear-gradient(${L.round((f.ang || 0) + 90, 2)}deg,${stops.map((g) => rgba(g.c, g.a) + ' ' + L.round(g.p * 100, 2) + '%').join(',')})`,
          '-webkit-background-clip:text', 'background-clip:text', 'color:transparent');
      }
    }
    if (fx.line && fx.line.t !== 'none' && !!r.outline === own.outline) {
      /* (a gradient outline takes its first colour; a double or triple one is that many thin lines, drawn as one) */
      const ln = fx.line, g = ln.grad && ln.grad.stops && ln.grad.stops.slice().sort((a, b) => a.p - b.p)[0];
      const w = (ln.w || 0.75) / ({ dbl: 3, thickThin: 3, thinThick: 3, tri: 5 }[ln.cmpd] || 1);
      s.push(`-webkit-text-stroke:${L.round(Math.max(0.25, w) * PX, 2)}px ${rgba(g ? g.c : ln.c || '#000000', g ? g.a : ln.a)}`, 'paint-order:stroke fill');
    }
    const shadows = [];
    if (fx.shadow && !!r.shadow === own.shadow) {
      const sh = fx.shadow, a = sh.dir * Math.PI / 180;
      shadows.push(`${L.round(Math.cos(a) * sh.dist * PX, 2)}px ${L.round(Math.sin(a) * sh.dist * PX, 2)}px ${L.round(sh.blur * PX, 2)}px ${rgba(sh.c, sh.a)}`);
    }
    if (fx.glow && fx.glow.r) for (let i = 0; i < 2; i++) shadows.push(`0 0 ${L.round(fx.glow.r * PX, 2)}px ${rgba(fx.glow.c, fx.glow.a)}`);
    if (shadows.length) s.push(`text-shadow:${shadows.join(',')}`);
    return s;
  };
  /* ---------- run CSS ---------- */
  const rcssCache = new Map();
  R.clearCaches = () => rcssCache.clear();
  /** CSS for resolved run properties. lineMult: line spacing multiple (auto rule), null for exact, or on a document line
      grid {grid, mult, line}: the paragraph's line (line px) sizes the line, and a run whose text needs more pitches
      takes its own grid line (R.gridLine); a run that fits keeps its single line height, well inside the paragraph's,
      as runs of other fonts (a bullet, a fallback font) sitting on the same baseline would otherwise make it taller */
  R.runCSS = function (r, lineMult, opts) {
    const key = JSON.stringify(r) + '|' + (lineMult && lineMult.grid ? [lineMult.grid, lineMult.mult, lineMult.line] : lineMult) + '|' + (opts ? opts.key : '');
    let css = rcssCache.get(key);
    if (css != null) return css;
    const s = [];
    const sz = r.sz || 12;
    const vert = r.vert;
    const fsz = vert === 'superscript' || vert === 'subscript' ? sz * 0.65 : sz;
    s.push(`font-family:${L.fontStack(r.font || 'Times New Roman', r.fontEA).replace(/\x22/g, "'")}`);
    const lf = runFactorFont(r);
    s.push(`font-size:${R.px(fsz)}px`);
    /* superscript/subscript text is raised or lowered inside the line Word has already sized: it must not
       stretch the line (a footnote reference would otherwise push its line down a few pixels) */
    if (vert === 'superscript' || vert === 'subscript') s.push('line-height:0');
    else if (lineMult && lineMult.grid) { const g = R.gridLine(lineMult.grid, lineMult.mult, sz, lf); s.push(g > lineMult.line ? `line-height:${g}px` : `line-height:${R.lineFactor(lf)}`); }
    else if (lineMult != null) s.push(`line-height:${R.lhNum(R.lineFactor(lf) * lineMult * (fsz < sz ? sz / fsz : 1), fsz)}`);
    if (r.b) s.push('font-weight:bold');
    if (r.i) s.push('font-style:italic');
    const deco = [];
    let decoStyle = '';
    if (r.u && r.u !== 'none') {
      deco.push('underline');
      decoStyle = { double: 'double', dotted: 'dotted', dottedHeavy: 'dotted', dash: 'dashed', dashLong: 'dashed', dashedHeavy: 'dashed', dashLongHeavy: 'dashed', dotDash: 'dashed', dotDotDash: 'dashed', wave: 'wavy', wavyHeavy: 'wavy', wavyDouble: 'wavy' }[r.u] || '';
      if (/thick|Heavy/.test(r.u)) s.push('text-decoration-thickness:2px');
      if (r.uColor && r.uColor !== 'auto') s.push(`text-decoration-color:#${r.uColor}`);
    }
    if (r.strike) deco.push('line-through');
    if (r.dstrike) { deco.push('line-through'); if (!decoStyle) decoStyle = 'double'; }
    if (deco.length) s.push(`text-decoration-line:${deco.join(' ')}`, 'text-decoration-skip-ink:none', 'text-underline-offset:0.12em');
    if (decoStyle) s.push(`text-decoration-style:${decoStyle}`);
    let color = r.color && r.color !== 'auto' ? '#' + r.color : null;
    const bg = r.hl && r.hl !== 'none' ? R.HIGHLIGHT[r.hl] : r.shd ? R.shadeCSS(r.shd) : null;
    if (!color && bg && R.isDark(bg.replace('#', ''))) color = '#FFFFFF';
    if (!color && opts && opts.autoWhite) color = '#FFFFFF';
    if (color) s.push(`color:${color}`);
    if (bg) s.push(`background-color:${bg}`);
    if (r.caps) s.push('text-transform:uppercase');
    if (r.smallCaps) s.push('font-variant:small-caps');
    if (r.ligatures != null || r.numForm != null || r.numSpacing != null || r.stylisticSets || r.cntxtAlts != null) {
      const features = [];
      if (r.ligatures != null) {
        const type = r.ligatures.toLowerCase();
        for (const [name, tag] of [['standard', 'liga'], ['contextual', 'clig'], ['historical', 'hlig'], ['discretional', 'dlig']]) {
          features.push(`"${tag}" ${Number(type === 'all' || type.includes(name))}`);
        }
      }
      if (r.numForm === 'lining') features.push('"lnum"');
      if (r.numForm === 'oldStyle') features.push('"onum"');
      if (r.numSpacing === 'proportional') features.push('"pnum"');
      if (r.numSpacing === 'tabular') features.push('"tnum"');
      for (const id of r.stylisticSets || []) features.push(`"ss${String(id).padStart(2, '0')}"`);
      if (r.cntxtAlts != null) features.push(`"calt" ${Number(r.cntxtAlts)}`);
      s.push('font-feature-settings:' + (features.length ? features.join(', ') : 'normal'));
    }
    if (r.spacing) s.push(`letter-spacing:${L.round(r.spacing * PX, 2)}px`);
    if (vert === 'superscript') s.push('vertical-align:super');
    else if (vert === 'subscript') s.push('vertical-align:sub');
    else if (r.pos) s.push(`vertical-align:${L.round(r.pos * PX, 2)}px`);
    if (r.outline) s.push(`-webkit-text-stroke:0.8px ${color || '#000'}`, 'color:#FFFFFF');
    if (r.shadow) s.push('text-shadow:1px 1px 0 #A0A0A0');
    if (r.emboss) s.push('text-shadow:-1px -1px 0 #FFFFFF,1px 1px 0 #808080', 'color:#D0D0D0');
    if (r.imprint) s.push('text-shadow:1px 1px 0 #FFFFFF,-1px -1px 0 #808080', 'color:#D0D0D0');
    if (r.fx) s.push(...R.textEffectsCSS(r));
    if (r.border && R.hasBorder(r.border)) s.push(`border:${R.borderCSS(r.border)}`, 'padding:0 1px');
    if (r.kern === 0) s.push('font-kerning:none');
    if (r.w && r.w !== 100) s.push(`font-stretch:${L.clamp(r.w, 50, 200)}%`);
    css = s.join(';');
    rcssCache.set(key, css);
    return css;
  };

  /* ---------- paragraph helpers ---------- */
  /** line spacing info: {mult} for auto rule or {px, rule} for exact/atLeast */
  R.lineSpec = function (pPr) {
    const sp = pPr.sp || {};
    if (sp.rule === 'exact' && sp.line) return { exact: R.px(sp.line) };
    if (sp.rule === 'atLeast' && sp.line) return { atLeast: R.px(sp.line), mult: 1 };
    return { mult: sp.line && sp.rule !== 'exact' && sp.rule !== 'atLeast' ? sp.line : 1 };
  };
  /** a line's height on a document line grid, in px (pitch in px, font size in pt): the pitch times the spacing
      multiple, and at least the whole pitches the text needs. As Word draws them: 1.5 lines on a 15.6pt grid are 23.4pt,
      and 14pt text at 1.7 lines takes two pitches, 31.2pt (issue 11; tests/from-issues/11/) */
  R.gridLine = (pitch, mult, sz, font) => L.round(pitch * Math.max(1, mult, Math.ceil(R.px(sz * R.lineFactor(font)) / pitch - 0.02)), 3);
  const ALIGN = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify', lowKashida: 'justify', mediumKashida: 'justify', highKashida: 'justify', thaiDistribute: 'justify' };
  R.isJustified = (jc) => ALIGN[jc] === 'justify';

  /**
   * Render a fragment [from,to) of paragraph p.
   * ctx: {doc, labels, story, first, last, cont (continuation), showMarks, showHidden, view, fieldCodes,
   *       tbl (table context {tblRPr,tblPPr}), prev, next (neighbour paragraphs for border/contextual grouping),
   *       atTop (suppress space before), pageNum, numPages, sectPages, openCmts (Set), markup}
   */
  R.para = function (p, from, to, ctx) {
    const d = ctx.doc;
    const tctx = ctx.tbl || null;
    const pPr = D.pProps(d, p, tctx);
    const n = D.plen(p);
    if (to == null) to = n;
    const first = from === 0, last = to >= n;
    const outer = document.createElement('div');
    outer.className = 'p';
    outer.dataset.pid = p.id;
    outer.dataset.from = from;
    outer.dataset.to = to;
    const pc = document.createElement('div');
    pc.className = 'pc';
    outer.appendChild(pc);
    const ls = R.lineSpec(pPr);
    const layout = key => D.layoutOn(d.settings, key);
    const autoHyphen = d.settings.autoHyphen && !pPr.noHyphen;
    if (autoHyphen) {
      pc.style.hyphens = 'auto';
      pc.lang = d.settings.themeLang?.val || d.defaults?.rPr?.lang || 'en-US';
    }
    if (autoHyphen) pc.dataset.autoHyphen = '1';
    else if (pPr.noHyphen) pc.style.hyphens = 'manual';
    const justifyBreak = R.isJustified(pPr.jc) && pPr.jc !== 'distribute' && !layout('doNotExpandShiftReturn');
    if (justifyBreak) pc.dataset.justifyBreak = '1';
    if (ls.exact && layout('noExtraLineSpacing')) pc.dataset.exactLayout = ls.exact;
    if (ctx.startPage && (ls.exact || ls.atLeast) && layout('suppressTopSpacing')) pc.dataset.topSpacing = ls.exact || ls.atLeast;
    if (layout('ulTrailSpace')) pc.dataset.underlineTail = '1';
    const markR = D.rProps(d, p, null, tctx);
    pc.dataset.markSz = R.px(markR.sz || 12);   /* the ¶ drawn with formatting marks is the mark's size (R.layoutMarks) */
    /* paragraph box */
    const st = [];
    const ind = pPr.ind || {};
    const l = ind.l || 0, r = ind.r || 0, fl = ind.fl || 0;
    const sp = pPr.sp || {};
    const fixedAuto = layout('doNotUseHTMLParagraphAutoSpacing');
    const autoBefore = fixedAuto ? 5 : 14, autoAfter = fixedAuto ? 10 : 14;
    let before = sp.bAuto ? autoBefore : sp.b || 0, after = sp.aAuto ? autoAfter : sp.a || 0;
    /* auto spacing stays out from between paragraphs of one list, its numbering going on from one to the next at any
       level, as between the items of an HTML list; next to any other paragraph, another list's or one that restarts the
       numbering, it is 14 pt (Word 2016's prints, tmp/qp/auto) */
    const label = (q) => q && ctx.labels && ctx.labels.get(q.id);
    const oneList = (a, b) => { const la = label(a), lb = label(b); return !!(la && lb && la.abs === lb.abs && !lb.restarts); };
    if (!fixedAuto && sp.bAuto && oneList(ctx.prev, p)) before = 0;
    if (!fixedAuto && sp.aAuto && oneList(p, ctx.next)) after = 0;
    if (pPr.contextual) {
      const sid = p.pPr.style || 'Normal';
      if (ctx.prev && (ctx.prev.pPr.style || 'Normal') === sid) before = 0;
      if (ctx.next && (ctx.next.pPr.style || 'Normal') === sid) after = 0;
    }
    if (ctx.inCell && ctx.firstInCell && sp.bAuto) before = 0;
    if (ctx.inCell && ctx.lastInCell && sp.aAuto) after = 0;
    if (!first || ctx.atTop) before = 0;
    /* Word (since 2000) doesn't add a paragraph's space before to the previous paragraph's space after:
       the larger of the two separates them — unless the document asks for Word 97's cumulative spacing */
    if (before && ctx.prev && !ctx.prevTbl && !ctx.frameEmpty && ctx.prev.t === 'p' && !R.cumulativeSpacing(d)) {
      const pp = D.pProps(d, ctx.prev, tctx);
      const ps = pp.sp || {};
      let pa = ps.aAuto ? (!fixedAuto && oneList(ctx.prev, p) ? 0 : autoAfter) : ps.a || 0;
      if (pp.contextual && (ctx.prev.pPr.style || 'Normal') === (p.pPr.style || 'Normal')) pa = 0;
      before = Math.max(0, before - pa);
    }
    if (!last) after = 0;
    if (before) outer.style.paddingTop = R.px(before) + 'px';
    if (after) outer.style.paddingBottom = R.px(after) + 'px';
    const mirrorInd = false;
    void mirrorInd;
    if (l) st.push(`margin-left:${R.px(l)}px`);
    if (r) st.push(`margin-right:${R.px(r)}px`);
    if (fl && first) st.push(`text-indent:${R.px(fl)}px`);
    const jc = ALIGN[pPr.jc] || 'left';
    if (jc !== 'left') st.push(`text-align:${jc}`);
    if (jc === 'justify' && (!last || pPr.jc === 'distribute')) st.push('text-align-last:' + (pPr.jc === 'distribute' ? 'justify' : 'justify'));
    /* CJK has no spaces for the browser to stretch; Word's Distributed puts the extra between every character */
    if (pPr.jc === 'distribute') st.push('text-justify:inter-character');
    if (jc === 'justify' && !last) outer.classList.add('jl');
    /* document grid (lines): R.gridLine. A table cell keeps the paragraph's own line spacing unless the
       document asks to adjust line height to the grid inside tables. Otherwise a line taller than one
       pitch jumps to the next whole pitch, and the cell grows an empty band above and below the glyphs.
       LibreOffice sw/source/core/text/itrform2.cxx SwTextFormatter::CalcRealHeight (tdf#88752, tdf#167583);
       the flag defaults off when a DOCX omits w:adjustLineHeightInTable. */
    const gridPx = ctx.grid && !pPr.noSnap && !ls.exact && !ls.atLeast && (!ctx.inCell || R.adjustLineHeightInTable(d)) ? ctx.grid : 0;
    const gridLine = (rr) => R.gridLine(gridPx, ls.mult || 1, rr.sz || 12, rr.font);
    /* line height strut from the first text run (Word sizes lines by their content, not the mark) */
    const firstText = p.runs.find((it) => it.t === 'text' && it.text && !(it.rPr && it.rPr.hidden && !ctx.showHidden) && !(it.rPr && it.rPr.del && ctx.markup === 'final'));
    const strutR = firstText ? D.rProps(d, p, firstText, tctx) : markR;
    st.push(`font-family:${L.fontStack(strutR.font).replace(/\x22/g, "'")}`, `font-size:${R.px(strutR.sz || 12)}px`);
    /* Word 2013+ (compatibility mode 15) fits justified lines by shrinking spaces up to 20% */
    if (pPr.jc === 'both' && d.settings && d.settings.compat >= 15) st.push(`word-spacing:${L.round(-0.2 * R.spaceEm(strutR.font) * R.px(strutR.sz || 12), 3)}px`);
    /* the paragraph's own line (CSS's strut): what each line is at least, where the line rule gives one (exact, at
       least, a grid's pitch); with auto spacing R.lineBoxes takes it away once a line holds anything */
    const gridMin = gridPx ? R.gridLine(gridPx, ls.mult || 1, 0, strutR.font) : 0;
    if (ls.exact) st.push(`line-height:${ls.exact}px`);
    else if (ls.atLeast) st.push(`line-height:${ls.atLeast}px`);
    else if (gridPx) st.push(`line-height:${gridMin}px`);
    else st.push(`line-height:${R.lhNum(R.lineFactor(strutR.font) * ls.mult, strutR.sz || 12)}`);
    const runLine = gridPx ? { grid: gridPx, mult: ls.mult || 1, line: gridMin } : ls.mult != null && !ls.exact ? ls.mult : null;
    if (gridPx) pc.dataset.grid = runLine.line;   /* the line's box when measured (LY.lines): runs that fit are shorter */
    /* borders & shading. Adjacent paragraphs with the same borders and the same left and right
       indents share one box (Word; LibreOffice SwBorderAttrs::JoinWithCmp): the top rule only on
       the first, the bottom rule only on the last. A missing indent is zero, so the blank lines
       pressed in front of a bottom rule stay blank lines rather than each drawing the rule. */
    const bd = pPr.borders;
    const shd = pPr.shd ? R.shadeCSS(pPr.shd) : '';
    const edge = (v) => v || 0;
    const sameBox = (q) => { if (!q || q.t !== 'p') return false; const qp = D.pProps(d, q, tctx); const qi = qp.ind || {}; return JSON.stringify(qp.borders || null) === JSON.stringify(bd || null) && edge(qi.l) === l && edge(qi.r) === r; };
    if (bd && Object.keys(bd).some((k) => R.hasBorder(bd[k]))) {
      const groupPrev = first && sameBox(ctx.prev), groupNext = last && sameBox(ctx.next);
      const side = (k) => (R.hasBorder(bd[k]) ? R.borderCSS(bd[k]) : 'none');
      const spc = (k) => R.px(bd[k] && bd[k].space != null ? bd[k].space : k === 'left' || k === 'right' ? 4 : 1);
      if (!groupPrev && first) { st.push(`border-top:${side('top')}`); if (R.hasBorder(bd.top)) st.push(`padding-top:${spc('top')}px`); }
      else if (groupPrev && R.hasBorder(bd.between)) { st.push(`border-top:${R.borderCSS(bd.between)}`, `padding-top:${spc('between')}px`); }
      if (!groupNext && last) { st.push(`border-bottom:${side('bottom')}`); if (R.hasBorder(bd.bottom)) st.push(`padding-bottom:${spc('bottom')}px`); }
      /* the left border sits at the leftmost of the left and first-line indents */
      if (R.hasBorder(bd.left)) { const lo = Math.min(l, l + Math.min(0, fl)); st.push(`border-left:${side('left')}`, `padding-left:${spc('left') + R.px(l - lo)}px`, `margin-left:${R.px(lo) - spc('left') - 1}px`); }
      if (R.hasBorder(bd.right)) st.push(`border-right:${side('right')}`, `padding-right:${spc('right')}px`, `margin-right:${R.px(r) - spc('right') - 1}px`);
      /* with grouped borders, the spacing between the boxed paragraphs sits inside the box */
      if (groupPrev && before) { outer.style.paddingTop = '0'; st.push(`padding-top:${R.px(before)}px`); }
      if (groupNext && after) { outer.style.paddingBottom = '0'; st.push(`padding-bottom:${R.px(after)}px`); }
    }
    if (shd) { st.push(`background-color:${shd}`); if (R.isDark(shd.replace('#', ''))) outer.classList.add('dk'); }
    if (pPr.bidi) st.push('direction:rtl');
    if (pPr.textDir === 'tbRl' || pPr.textDir === 'btLr') { /* vertical text only meaningful in cells */ }
    pc.style.cssText = st.join(';');
    /* drop cap paragraph: floats beside the following paragraph */
    if (pPr.dropCap && pPr.dropCap.type && pPr.dropCap.type !== 'none' && ctx.view !== 'outline') {
      outer.classList.add('dropcap');
      const lines = pPr.dropCap.lines || 3;
      const nextR = ctx.next ? D.rProps(d, ctx.next, ctx.next.runs.find((x) => x.t === 'text'), tctx) : markR;
      const lhPx = R.px((nextR.sz || 12) * R.lineFactor(nextR.font) * (R.lineSpec(ctx.next ? D.pProps(d, ctx.next, tctx) : pPr).mult || 1));
      outer.style.cssText += `;float:left;height:${lhPx * lines}px;margin-right:${R.px(pPr.dropCap.dist || 0) + 2}px;padding:0;${pPr.dropCap.type === 'margin' ? `margin-left:-${lhPx * lines * 0.7}px;` : ''}`;
      pc.style.lineHeight = lhPx * lines + 'px';
      pc.dataset.dropLines = lines;
    }
    /* list label */
    if (first && ctx.labels) {
      const lb = ctx.labels.get(p.id);
      if (lb && ctx.view !== 'outline-plain') {
        const lv = lb.lv || {};
        const lr = D.mergeRPr(D.mergeRPr(markR, lv.rPr ? Object.assign({}, lv.rPr) : {}), { u: undefined, hl: undefined });
        delete lr.u; delete lr.hl; delete lr.link; delete lr.style; delete lr.ins; delete lr.del; delete lr.border;
        const span = document.createElement('span');
        span.className = 'lbl';
        span.contentEditable = 'false';
        let text = lb.text;
        if (lv.fmt === 'bullet') { text = lb.text; if (lv.picture && L.media.has(lv.picture)) text = ''; }
        span.textContent = text;
        if (lv.fmt === 'bullet' && lv.rPr && /symbol|wingdings/i.test(lv.rPr.font || '')) lr.font = 'Arial';
        span.style.cssText = R.runCSS(lr, runLine);
        /* a Symbol or Wingdings bullet is drawn in Arial, but its line is as tall as its own font makes it (Word) */
        if (lv.rPr && lr.font !== lv.rPr.font && typeof runLine === 'number') span.style.lineHeight = R.lhNum(R.lineFactor(lv.rPr.font) * runLine, lr.sz || 12);
        if (lv.picture && L.media.has(lv.picture)) { const im = document.createElement('img'); im.src = L.media.url(lv.picture); im.style.cssText = 'height:0.75em;vertical-align:baseline'; span.appendChild(im); }
        pc.appendChild(span);
        if (lv.suff !== 'nothing') {
          const t = document.createElement('span');
          t.className = lv.suff === 'space' ? 'lsp' : 'tb lbt';
          t.contentEditable = 'false';
          if (lv.suff === 'space') t.textContent = ' ';
          else t.dataset.al = lv.jc || 'left';
          pc.appendChild(t);
        }
        if (lv.jc === 'right' || lv.jc === 'center') span.dataset.jc = lv.jc;
      }
    }
    R.fillRuns(pc, p, from, to, ctx, pPr, ls, tctx, runLine);
    /* quarter-em between East Asian text and Latin letters or digits (Word's autoSpaceDE / autoSpaceDN) */
    R.applyAutoSpace(pc, pPr, ctx);
    if (layout('applyBreakingRules')) R.ethiopicBreaks(pc);
    if (ctx.endHyphen) {
      const tail = [...pc.children].findLast(el => el.dataset.o != null && el.firstChild?.nodeType === 3);
      if (tail) {
        const hyphen = document.createElement('span');
        hyphen.style.cssText = tail.style.cssText;
        hyphen.textContent = '‐';
        hyphen.contentEditable = 'false';
        hyphen.className = 'layout-hyphen';
        hyphen.setAttribute('aria-hidden', 'true');
        tail.after(hyphen);
      }
    }
    /* Justified and distributed lines squeeze fullwidth punctuation (down to half an em)
       before wrapping, which is why a line left alignment would break still fits here. */
    if ((pPr.jc === 'distribute' || pPr.jc === 'both') && ctx.contentWidth && R.fitDistribute(pc, ctx.contentWidth - R.px((l || 0) + (r || 0) + (fl > 0 ? fl : 0)), pPr.jc, d)) {
      pc.style.textAlign = 'left';
      pc.style.textAlignLast = 'auto';
      pc.style.whiteSpace = 'nowrap';
      pc.style.overflowWrap = 'normal';
    }
    /* empty fragment or a trailing line break needs a filler so the line has height */
    const lastEl = pc.lastChild;
    if (!pc.querySelector('[data-o]:not(.zw)') && !pc.querySelector('.lbl')) {
      const br = document.createElement('br');
      br.className = 'fill';
      pc.appendChild(br);
    } else if (lastEl && (lastEl.nodeName === 'BR' && !lastEl.classList.contains('fill') || lastEl.firstChild?.nodeType === 3 && /\n$/.test(lastEl.firstChild.data))) {
      const br = document.createElement('br');
      br.className = 'fill';
      pc.appendChild(br);
    }
    /* an empty line still takes room: Word moves it below an object text can't go beside (Chromium sets an empty
       line beside a float that leaves no room). Not a paragraph with anchors: its own floats go before the line */
    if (!pc.querySelector('[data-o]:not(.zw)') && !pc.querySelector('.lbl')) pc.classList.add('blank');
    /* each line as tall as what it holds (portions.js) */
    R.lineBoxes(pc, {
      ls, grid: !!gridPx, dropCap: pc.dataset.dropLines != null, to,
      markCSS: R.runCSS(markR, ls.exact ? null : ls.atLeast ? 1 : runLine), markFont: L.fontStack(markR.font).replace(/"/g, "'"), markSize: R.px(markR.sz || 12) + 'px',
      markLine: gridPx ? gridLine(markR) + 'px' : R.lhNum(R.lineFactor(markR.font) * ls.mult, markR.sz || 12), strutLine: R.lhNum(R.lineFactor(strutR.font) * (ls.mult || 1), strutR.sz || 12),
    });
    if (last) {
      outer.classList.add('last');
      if (p.sect && ctx.view !== 'web') outer.classList.add('has-sect');
      if (p.mark && p.mark.del && ctx.markup !== 'original') outer.classList.add('mdel');
      if (p.mark && p.mark.ins) outer.classList.add('mins');
    }
    if (first) outer.classList.add('first');
    /* paragraph the reader had to add after a trailing table: takes no visible space until used */
    /* (Word also collapses the empty end-of-cell paragraph that follows a nested table) */
    if (!n && (p.synth || (ctx.inCell && ctx.lastInCell && ctx.prevTbl))) { outer.classList.add('synth'); outer.style.padding = '0'; }
    else if (!n && R.bareSectBreak(d, p, ctx.view)) { outer.classList.add('bare-sect'); outer.style.padding = '0'; }
    if (pPr.keepNext) outer.dataset.kn = '1';
    if (ctx.markup && ctx.markup !== 'final' && ctx.markup !== 'original' && (p.mark || p.runs.some((it) => it.rPr && (it.rPr.ins || it.rPr.del || it.rPr.chg)) || p.pPr.chg)) outer.classList.add('chg');
    if (pPr.outline != null && pPr.outline < 9) outer.dataset.lvl = pPr.outline + 1;
    if (p.sect && last && ctx.showMarks) {
      const sb = document.createElement('span');
      sb.className = 'sectmark';
      sb.contentEditable = 'false';
      /* (named, as in Word, by how the next section starts: its own type) */
      sb.dataset.label = L.t({ nextPage: 'Section Break (Next Page)', continuous: 'Section Break (Continuous)', evenPage: 'Section Break (Even Page)', oddPage: 'Section Break (Odd Page)', nextColumn: 'Section Break (Next Column)' }[D.sectAfter(d, p).type || 'nextPage'] || 'Section Break (Next Page)');
      pc.appendChild(sb);
    }
    return outer;
  };

  /** Pull one character out of a run span so its advance can change on its own. */
  function isolateChar(span, i) {
    const text = span.firstChild.data;
    if (text.length === 1) return span;
    const o = +span.dataset.o;
    const s = span.cloneNode(false);
    s.appendChild(document.createTextNode(text[i]));
    s.dataset.o = String(o + i);
    s.dataset.n = '1';
    s.style.letterSpacing = '';
    if (i === 0) {
      span.firstChild.data = text.slice(1);
      span.dataset.o = String(o + 1);
      span.dataset.n = String(text.length - 1);
      span.before(s);
    } else if (i === text.length - 1) {
      span.firstChild.data = text.slice(0, -1);
      span.dataset.n = String(text.length - 1);
      span.after(s);
    } else {
      const rest = span.cloneNode(false);
      rest.appendChild(document.createTextNode(text.slice(i + 1)));
      rest.dataset.o = String(o + i + 1);
      rest.dataset.n = String(text.length - i - 1);
      rest.style.letterSpacing = '';
      span.firstChild.data = text.slice(0, i);
      span.dataset.n = String(i);
      span.after(s);
      s.after(rest);
    }
    return s;
  }

  /* Automatic space between East Asian text and Latin letters or digits (w:autoSpaceDE, w:autoSpaceDN).
     Word's PDF of a Chinese document puts about a quarter of the East Asian character's font size
     between 院 and 94 at 16 pt (JIS X 4051; wordcraft layout::tests_autospace). LibreOffice inserts
     the same kind of gap at a script change, a fifth of the font height, and only when the line is
     not on a character grid (sw/source/core/text/itrform2.cxx, tdf#89288, tdf#136663). The quarter
     follows the first of the two characters. East Asian text here is ideographs, kana and bopomofo,
     not their punctuation and not Hangul; Latin is any other letter, digits are ASCII. A character
     grid the paragraph snaps to turns both off. */
  const ALNUM = /^(?:\p{Alphabetic}|\p{N})$/u;
  const ALPHA = /^\p{Alphabetic}$/u;
  function eastAsianCp(cp) {
    return (cp >= 0x2E80 && cp <= 0x2FFF) || (cp >= 0x3001 && cp <= 0x303F) || (cp >= 0x3040 && cp <= 0x3098)
      || (cp >= 0x309B && cp <= 0x30FF) || (cp >= 0x3100 && cp <= 0x312F) || (cp >= 0x3190 && cp <= 0x31FF)
      || (cp >= 0x3400 && cp <= 0x4DBF) || (cp >= 0x4E00 && cp <= 0x9FFF) || (cp >= 0xF900 && cp <= 0xFAFF)
      || (cp >= 0xFE30 && cp <= 0xFE4F) || (cp >= 0xFF01 && cp <= 0xFFEF) || (cp >= 0x20000 && cp <= 0x3FFFF);
  }
  function hangulCp(cp) {
    return (cp >= 0x1100 && cp <= 0x11FF) || (cp >= 0x3130 && cp <= 0x318F) || (cp >= 0xA960 && cp <= 0xA97F)
      || (cp >= 0xAC00 && cp <= 0xD7FF) || (cp >= 0xFFA0 && cp <= 0xFFDC);
  }
  function asianText(ch) {
    const cp = ch.codePointAt(0);
    return eastAsianCp(cp) && ALNUM.test(ch) && !hangulCp(cp);
  }
  function latinLetter(ch) {
    const cp = ch.codePointAt(0);
    return ALPHA.test(ch) && !eastAsianCp(cp) && !hangulCp(cp);
  }
  /** 'left' or 'right': which of the two touching characters is the East Asian one. '' when they take no gap. */
  R.autoSpaceSide = function (a, b, de, dn) {
    const spaced = (ch) => (de && latinLetter(ch)) || (dn && ch.length === 1 && ch >= '0' && ch <= '9');
    if (asianText(a) && spaced(b)) return 'left';
    if (asianText(b) && spaced(a)) return 'right';
    return '';
  };
  /**
   * Gap after each character, in the same unit as `sizes` (a quarter of the East Asian size).
   * `chars` entries are one character, or null where a tab, break or object separates the text.
   * flags.de / flags.dn default on.
   */
  R.autoSpaceGaps = function (chars, sizes, flags) {
    const de = !flags || flags.de !== false;
    const dn = !flags || flags.dn !== false;
    const gaps = chars.map(() => 0);
    if (!de && !dn) return gaps;
    for (let i = 0; i < chars.length - 1; i++) {
      const a = chars[i], b = chars[i + 1];
      if (a == null || b == null) continue;
      const side = R.autoSpaceSide(a, b, de, dn);
      if (!side) continue;
      const asian = side === 'left' ? sizes[i] : sizes[i + 1];
      if (asian > 0 && isFinite(asian)) gaps[i] = asian / 4;
    }
    return gaps;
  };
  /** Which of the paragraph's automatic-spacing flags are on. A character grid the paragraph snaps to turns both off. */
  R.autoSpaceFlags = function (pPr, ctx) {
    if (ctx && ctx.charGrid && !(pPr && pPr.noSnap)) return { de: false, dn: false };
    return { de: !pPr || pPr.autoSpaceDE !== false, dn: !pPr || pPr.autoSpaceDN !== false };
  };
  const AUTO_SKIP = ['zw', 'ms', 'cmk', 'anc', 'bmk'];
  const AUTO_BREAK = ['tb', 'img', 'shp', 'obj-missing', 'mml', 'hbrk', 'fnsep', 'sectmark', 'flt'];
  function autoFontPx(el) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      const n = parseFloat(e.style.fontSize);
      if (n > 0) return n;
    }
    return 0;
  }
  function autoText(el) {
    if (el.nodeName === 'RUBY') {
      for (const n of el.childNodes) if (n.nodeType === 3 && n.data) return n;
      return null;
    }
    if (el.childNodes.length === 1 && el.firstChild.nodeType === 3) return el.firstChild;
    return null;
  }
  /** Cut `el` so its text ends at UTF-16 index `end`; the rest is the next sibling. The copy keeps letter-spacing already set. */
  function splitSpanAt(el, end) {
    const text = el.firstChild.data;
    const right = el.cloneNode(false);
    right.appendChild(document.createTextNode(text.slice(end)));
    el.firstChild.data = text.slice(0, end);
    if (el.dataset.o != null) {
      const o = +el.dataset.o;
      right.dataset.o = String(o + end);
      right.dataset.n = String(text.length - end);
      el.dataset.n = String(end);
    }
    el.after(right);
  }
  // Add render-only break controls before Ethiopic punctuation and keep it
  // with the following text. The document and caret offsets stay intact.
  R.ethiopicBreaks = function (pc) {
    for (const span of [...pc.children]) {
      const tn = autoText(span);
      if (!tn || tn !== span.firstChild || span.childNodes.length !== 1 || span.dataset.o == null) continue;
      const indices = [...tn.data.matchAll(/[\u1361-\u1368]/g)].map(m => m.index);
      for (const at of indices.reverse()) {
        if (at + 1 < span.firstChild.length) splitSpanAt(span, at + 1);
        if (at) splitSpanAt(span, at);
        const punctuation = at ? span.nextElementSibling : span;
        const opportunity = document.createElement('wbr');
        const join = document.createElement('span');
        join.textContent = '\u2060';
        join.className = 'layout-join';
        join.contentEditable = 'false';
        join.setAttribute('aria-hidden', 'true');
        punctuation.before(opportunity);
        punctuation.after(join);
      }
    }
  };

  // Use the actual wrapped lines for formatting that depends on a line's
  // contents. A range keeps this pass independent of text run boundaries.
  R.finishCompatLines = function (frag, scale) {
    const pc = frag.firstChild;
    const checkTail = !pc.dataset.underlineTail && [...pc.querySelectorAll('[style*="text-decoration-line"]')]
      .some(span => span.style.textDecorationLine.includes('underline') && /[ \u00a0\u3000]/.test(span.textContent));
    const justify = pc.dataset.justifyBreak && pc.querySelector('.soft-break');
    const exact = +pc.dataset.exactLayout || 0, top = +pc.dataset.topSpacing || 0;
    if (!checkTail && !justify && !exact && !top) return;
    const lines = [], range = document.createRange();
    let line, prev, forced = true;
    for (const el of pc.children) {
      if (el.nodeName === 'BR') {
        if (line && el.classList.contains('soft-break')) line.soft = true;
        forced = true;
        continue;
      }
      const tn = autoText(el);
      if (!tn || tn !== el.firstChild || el.childNodes.length !== 1 || el.dataset.o == null) continue;
      const natural = autoFontPx(el) * R.lineFactor(el.style.fontFamily.split(',')[0].replace(/["']/g, '').trim());
      for (let i = 0; i < tn.length; i++) {
        if (tn.data[i] === '\n') { if (line) line.soft = true; forced = true; continue; }
        range.setStart(tn, i); range.setEnd(tn, i + 1);
        const r = range.getClientRects()[0];
        if (!r?.height) continue;
        if (forced || r.top >= line.bottom - 0.5 || (r.left < prev.left - 1 && r.top > prev.top + 0.5)) {
          line = { items: [], bottom: r.bottom, natural: 0 };
          lines.push(line);
          forced = false;
        }
        prev = r;
        line.bottom = Math.max(line.bottom, r.bottom);
        line.natural = Math.max(line.natural, natural || r.height / scale);
        line.items.push({ el, i, r, blank: /[ \u00a0\u3000]/.test(tn.data[i]), wordGap: tn.data[i] === ' ' });
      }
    }
    const changes = new Map();
    const set = (item, css) => {
      if (!changes.has(item.el)) changes.set(item.el, new Map());
      const perChar = changes.get(item.el);
      perChar.set(item.i, Object.assign(perChar.get(item.i) || {}, css));
    };
    const bounds = justify && pc.getBoundingClientRect();
    let trimTop = 0;
    for (const [index, ln] of lines.entries()) {
      const first = ln.items.findIndex(item => !item.blank);
      const last = ln.items.findLastIndex(item => !item.blank);
      if (checkTail) for (const item of ln.items.slice(last + 1)) {
        const deco = item.el.style.textDecorationLine;
        if (deco.includes('underline')) set(item, { textDecorationLine: deco.replace('underline', '').trim() || 'none' });
      }
      if (justify && ln.soft && first >= 0 && last > first) {
        const kept = ln.items.slice(first, last + 1);
        const gaps = kept.filter(item => item.wordGap);
        if (gaps.length) {
          const edge = getComputedStyle(pc).direction === 'rtl' ? Math.min(...kept.map(it => it.r.left)) - bounds.left : bounds.right - Math.max(...kept.map(it => it.r.right));
          const extra = Math.max(0, edge / scale - 0.25) / gaps.length;
          for (const item of gaps) set(item, { wordSpacing: `${(parseFloat(getComputedStyle(item.el).wordSpacing) || 0) + extra}px` });
        }
      }
      const extra = Math.max(0, exact - ln.natural);
      if (index === 0 && top) trimTop = Math.max(0, top - ln.natural);
      const shift = index === 0 && trimTop ? trimTop / 2 : -extra / 2;
      if (shift) for (const item of ln.items) set(item, { position: 'relative', top: `${(parseFloat(item.el.style.top) || 0) + shift}px` });
    }
    if (trimTop) {
      // Stop the negative margin from collapsing through the paragraph box.
      if (!frag.style.paddingTop) frag.style.paddingTop = '0.01px';
      pc.style.marginTop = `-${trimTop}px`;
    }
    // Split only when the changes differ, keeping the browser's shaping
    // across uninterrupted text and retaining the model's UTF-16 offsets.
    for (const [el, perChar] of changes) {
      const apply = (span, rule) => { if (rule) Object.assign(span.style, rule); };
      const right = el.firstChild.length;
      let rule = perChar.get(right - 1), signature = JSON.stringify(rule);
      for (let i = right - 1; i > 0; i--) {
        const next = perChar.get(i - 1), nextSignature = JSON.stringify(next);
        if (nextSignature === signature) continue;
        splitSpanAt(el, i);
        apply(el.nextElementSibling, rule);
        rule = next;
        signature = nextSignature;
      }
      apply(el, rule);
    }
  };

  /** The gap follows one character. Letter-spacing sits in that character's box, so a selection
      paints across it; a margin would leave a hole in the highlight. */
  function autoSpaceGap(el, at, gap) {
    const node = el.firstChild;
    if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) return;
    if (at > 0) splitSpanAt(el, at);
    const gapEl = at > 0 ? el.nextElementSibling : el;
    const prev = parseFloat(gapEl.style.letterSpacing) || 0;
    gapEl.style.letterSpacing = L.round(prev + gap, 2) + 'px';
  }
  /** Put the automatic space on the rendered paragraph, after the first of each pair. */
  R.applyAutoSpace = function (pc, pPr, ctx) {
    const flags = R.autoSpaceFlags(pPr, ctx);
    if (!flags.de && !flags.dn) return;
    const items = [];
    for (const el of pc.childNodes) {
      if (el.nodeType !== 1) continue;
      const c = el.classList;
      if (AUTO_SKIP.some((k) => c.contains(k))) continue;
      if (el.nodeName === 'BR' || el.nodeName === 'IMG' || AUTO_BREAK.some((k) => c.contains(k))) { items.push(null); continue; }
      const tn = autoText(el);
      if (!tn) { items.push(null); continue; }
      const size = autoFontPx(el);
      const data = tn.data;
      for (let i = 0; i < data.length;) {
        const ch = String.fromCodePoint(data.codePointAt(i));
        if (ch === '\n' || ch === '\r') { items.push(null); i += ch.length; continue; }
        if (ch === '\u200b' || ch === '\u00ad' || ch === '\ufeff') { i += ch.length; continue; }
        items.push({ el, i, len: ch.length, ch, size });
        i += ch.length;
      }
    }
    const gaps = R.autoSpaceGaps(items.map((it) => it && it.ch), items.map((it) => it ? it.size : 0), flags);
    const byEl = new Map();
    for (let i = 0; i < gaps.length; i++) {
      if (!(gaps[i] > 0) || !items[i]) continue;
      let list = byEl.get(items[i].el);
      if (!list) byEl.set(items[i].el, list = []);
      list.push({ i: items[i].i, len: items[i].len, gap: gaps[i] });
    }
    for (const [el, list] of byEl) {
      list.sort((a, b) => b.i - a.i);
      for (const g of list) {
        const node = el.firstChild;
        if (!node || node.nodeType !== 3 || el.childNodes.length !== 1) continue;
        const end = g.i + g.len;
        if (end < node.data.length) splitSpanAt(el, end);
        autoSpaceGap(el, g.i, g.gap);
      }
    }
  };

  /** Apply distributed spacing, or the punctuation squeeze that keeps a justified line together.
      Returns false when the browser should wrap the line itself. */
  R.fitDistribute = function (pc, inner, jc, doc) {
    if (!(inner > 0) || pc.querySelector('.tb, .lbl, .img, .shp, br, .mml')) return false;
    const spans = [...pc.children].filter((e) => e.nodeType === 1 && e.dataset.o != null && e.firstChild && e.firstChild.nodeType === 3);
    if (!spans.length) return false;
    const items = [];
    for (const sp of spans) {
      const fs = parseFloat(sp.style.fontSize);
      if (!(fs > 0)) return false;
      const text = sp.firstChild.data;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === '\n' || ch === '\u200b' || !R.fullWidthChar(ch)) return false;
        items.push({ sp, i, ch, fs });
      }
    }
    if (!items.length) return false;
    const fit = R.distributeFit(items.map((it) => it.fs), inner, {
      chars: items.map((it) => it.ch),
      mode: jc === 'both' ? 'justify' : 'distribute',
      compress: R.punctCompress(doc),
      em: items[0].fs,
    });
    if (!fit) return false;
    const lock = (sp) => { sp.style.whiteSpace = 'nowrap'; };
    if (fit.gap > 0.01) {
      let last = spans[spans.length - 1];
      const data = last.firstChild.data;
      if (data.length > 1) {
        const cut = data.length - 1;
        last.firstChild.data = data.slice(0, cut);
        last.dataset.n = String(cut);
        const s2 = last.cloneNode(false);
        s2.appendChild(document.createTextNode(data.slice(cut)));
        s2.dataset.o = String(+last.dataset.o + cut);
        s2.dataset.n = '1';
        s2.style.letterSpacing = '';
        last.after(s2);
        spans.push(s2);
        last = s2;
      }
      for (const sp of spans) {
        lock(sp);
        if (sp !== last) sp.style.letterSpacing = L.round(fit.gap, 2) + 'px';
      }
      return true;
    }
    if (!fit.advances) return false;
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k];
      const adv = fit.advances[k];
      if (adv >= it.fs - 0.05) continue;
      const el = isolateChar(it.sp, it.i);
      lock(el);
      const kind = R.compressPunct(it.ch);
      el.style.display = 'inline-block';
      el.style.width = L.round(adv, 2) + 'px';
      el.style.overflow = 'visible';
      el.style.verticalAlign = 'baseline';
      el.style.lineHeight = '1';
      el.style.letterSpacing = 'normal';
      el.style.textAlign = kind === 'left' ? 'right' : kind === 'middle' ? 'center' : 'left';
    }
    for (const sp of pc.children) if (sp.nodeType === 1 && sp.dataset && sp.dataset.o != null) lock(sp);
    return true;
  };

  /* the names docx-read gives the objects it keeps without showing them (preserve.js keepObject); alt text is the document's */
  /* a kept object's label (preserve.js keepObject); a SmartArt diagram is shown by its feature's name in the UI */
  const rawLabel = (s) => (s === 'SmartArt' ? L.t('IntelliArt') : [L.N('Embedded object'), L.N('Drawing'), L.N('Form control'), L.N('Embedded content')].includes(s) ? L.t(s) : s);
  /** fill a paragraph content element with spans for items in [from,to) */
  R.fillRuns = function (pc, p, from, to, ctx, pPr, ls, tctx, runLine) {
    const d = ctx.doc;
    const mult = ls.exact ? null : ls.atLeast ? 1 : runLine && runLine.grid ? runLine : ls.mult;
    let pos = 0;
    let maxTextSz; /* largest size of runs with visible text (computed when first needed) */
    const open = ctx.openCmts ? new Set(ctx.openCmts) : new Set();
    let fieldDepth = ctx.fieldStack ? ctx.fieldStack.slice() : [];
    const markup = ctx.markup || 'markup';
    const balance = R.balanceSBCS(d);
    const items = p.runs;
    const controls = (p.pPr.sdts || []).slice();
    const controlSpan = el => {
      const c = controls.at(-1);
      if(c)el.dataset.contentControl=c.key;
      if (c && !c.converted && ['checkbox', 'date', 'dropDownList', 'comboBox'].includes(c.type) &&
          c.lock !== 'contentLocked' && c.lock !== 'sdtContentLocked' && !c.binding?.complex) {
        el.dataset.control = c.key; el.style.cursor = 'pointer'; el.title = c.name;
      }
    };
    let lastSpan = null, lastCss = null, groupNum = false;
    let formField = null;
    const fieldTag = (el, field) => {
      el.dataset.ffid = field.it.fid;
      el.dataset.fftype = field.it.ff.type;
      if (field.it.ff.disabled || field.it.lock) el.dataset.ffdisabled = 'true';
    };
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const n = D.ilen(it);
      const s = pos, e = pos + n;
      pos = e;
      // Track the result even when a paragraph fragment starts inside it.
      // Keep each mapped text span intact: no fake text or nested caret nodes.
      if (formField && idx >= formField.endIdx) formField = null;
      if (!ctx.fieldCodes && it.t === 'fb' && ['text','dropdown'].includes(it.ff?.type)) {
        const f = findFieldEnd(items, idx, it.fid, s);
        if (f?.plain && f.sepIdx >= 0) formField = { ...f, it };
        lastSpan = null;
      }
      /* zero-length markers */
      if (n === 0) {
        if (it.t === 'sdts') { controls.push(it.control); lastSpan = null; }
        if (it.t === 'sdte') { const i = controls.findIndex(c => c.key === it.key); if (i >= 0) controls.splice(i, 1); lastSpan = null; }
        if (s < from || s > to) { trackMarker(it, open, fieldDepth); continue; }
        if (s === to && to !== from && to < (ctx._plen != null ? ctx._plen : D.plen(p)) && it.t !== 'ce' && it.t !== 'be' && it.t !== 'fe') { continue; }
        trackMarker(it, open, fieldDepth);
        if (formField && it.t === 'fe' && it.fid === formField.it.fid && (s > from || formField.resLen === 0 && s === from)) {
          // An empty result still has an editable control target. The arrow
          // is a separate hit area, not part of the document's saved text.
          if (!formField.resLen) {
            const m = document.createElement('span');
            m.className = 'ffvalue ffempty ffstart ffend'; m.contentEditable = 'false'; m.dataset.z = s;
            m.style.cssText = R.runCSS(D.rProps(d, p, formField.it, tctx), mult);
            fieldTag(m, formField); pc.appendChild(m);
          }
          if (formField.it.ff.type === 'dropdown') {
            const m = document.createElement('span');
            m.className = 'ffarrow'; m.contentEditable = 'false'; m.dataset.z = s;
            m.style.cssText = R.runCSS(D.rProps(d, p, formField.it, tctx), mult);
            fieldTag(m, formField); m.setAttribute('aria-label', L.t('Choose an item'));
            pc.appendChild(m);
          }
          lastSpan = null;
        } else if (it.t === 'cs' || it.t === 'ce') {
          if (ctx.showComments !== false && d.comments[it.id]) {
            const m = document.createElement('span');
            m.className = 'cmk ' + (it.t === 'cs' ? 'cmk-s' : 'cmk-e');
            m.contentEditable = 'false';
            m.dataset.cid = it.id;
            m.dataset.z = s;
            m.style.color = R.authorColor(d.comments[it.id].author);
            pc.appendChild(m);
            lastSpan = null;
          }
        } else if ((it.t === 'bs' || it.t === 'be') && ctx.showBookmarks && it.name && !/^_/.test(it.name || '')) {
          const m = document.createElement('span');
          m.className = 'bmk ' + (it.t === 'bs' ? 'bmk-s' : 'bmk-e');
          m.contentEditable = 'false';
          m.dataset.z = s;
          pc.appendChild(m);
          lastSpan = null;
        } else if (it.t === 'fb' && ctx.fieldCodes) {
          const m = document.createElement('span');
          m.className = 'fcode';
          m.contentEditable = 'false';
          m.dataset.z = s;
          m.dataset.fid = it.fid;
          m.textContent = '{' + (it.instr || '') + '}';
          pc.appendChild(m);
          lastSpan = null;
        } else if (it.t === 'fb' && it.ff && it.ff.type === 'checkbox') {
          const m = document.createElement('span');
          m.className = 'ffcb';
          m.contentEditable = 'false';
          m.dataset.z = s;
          m.dataset.fid = it.fid;
          fieldTag(m, { it });
          m.dataset.checked = String(!!it.ff.checked);
          m.setAttribute('role', 'checkbox');
          m.setAttribute('aria-checked', String(!!it.ff.checked));
          const rr = D.rProps(d, p, it, tctx);
          m.style.cssText = R.runCSS(Object.assign({}, rr, { font: 'Segoe UI Symbol', sz: it.ff.size || rr.sz }), mult);
          m.textContent = it.ff.checked ? '\u2612' : '\u2610';
          pc.appendChild(m);
          lastSpan = null;
        } else if (it.t === 'fb') {
          /* dynamic fields rendered from layout state */
          const ty = D.fieldType(it.instr);
          if (ty === 'PAGE' || ty === 'NUMPAGES' || ty === 'SECTIONPAGES' || ty === 'SECTION' || (ty === 'STYLEREF' && ctx.hf)) {
            const f = findFieldEnd(items, idx, it.fid);
            if (f) {
              const resLen = f.resLen;
              const rr = D.rProps(d, p, f.firstRes || it, tctx);
              const m = document.createElement('span');
              m.className = 'fdyn';
              m.contentEditable = 'false';
              m.dataset.o = f.resStart;
              m.dataset.n = resLen;
              m.dataset.fty = ty;
              m.dataset.fid = it.fid;
              m.dataset.fmt = (/\\\*\s*(\w+)/.exec(it.instr || '') || [, ''])[1];
              if (ty === 'STYLEREF') m.dataset.instr = it.instr || '';
              m.textContent = ctx.dyn ? ctx.dyn(ty, m.dataset.fmt, m.dataset.instr) : '#';
              m.style.cssText = R.runCSS(rr, mult);
              if (f.resStart >= from && f.resStart < to || resLen === 0 && f.resStart >= from && f.resStart <= to) pc.appendChild(m);
              /* skip the result items */
              const skipTo = f.endIdx;
              for (let k = idx + 1; k < skipTo; k++) pos += D.ilen(items[k]);
              idx = skipTo - 1;
              lastSpan = null;
              continue;
            }
          }
        }
        continue;
      }
      if (e <= from || s >= to) { continue; }
      const a = Math.max(s, from), b = Math.min(e, to);
      const rp = it.rPr || {};
      /* revisions display */
      if (rp.del && (markup === 'final')) continue;
      if (rp.ins && (markup === 'original')) continue;
      if (fieldDepth.length && ctx.fieldCodes) continue;
      let r = D.rProps(d, p, it, tctx);
      if (r.hidden && !ctx.showHidden) continue;
      if (rp.style === 'CommentReference') continue;
      const cls = [];
      let extra = '';
      if (rp.ins && markup !== 'final' && markup !== 'original') { const c = R.authorColor(rp.ins.author); extra += `;color:${c};text-decoration-line:underline;text-decoration-color:${c}`; cls.push('ins'); }
      if (rp.del && markup !== 'final' && markup !== 'original') { const c = R.authorColor(rp.del.author); extra += `;color:${c};text-decoration-line:line-through;text-decoration-color:${c}`; cls.push('del'); }
      if (rp.chg && markup !== 'final' && markup !== 'original' && ctx.showFmtChanges) cls.push('fchg');
      if (open.size) { cls.push('cmr'); }
      if (r.hidden) cls.push('hid');
      if (fieldDepth.length) cls.push('fr');
      if (r.link || rp.link) cls.push('lnk');
      const formResult = formField && idx > formField.sepIdx && idx < formField.endIdx - 1 ? formField : null;
      if (formResult) cls.push('ffvalue');
      let el;
      if (it.t === 'text') {
        if (groupNum) cls.push('eqnum');
        // Keep one DOM character per model character for caret/selection offsets.
        // Chromium ignores CR in a Text node; LF produces the intended line break.
        let text = it.text.slice(a - s, b - s).replace(/\r/g, (_, at) => {
          let next = it.text[a - s + at + 1];
          if (next == null) for (let j = idx + 1; j < items.length; j++) {
            const other = items[j];
            if (!D.ilen(other)) continue;
            const props = other.rPr || {}, visible = !(props.del && markup === 'final' || props.ins && markup === 'original') && (!D.rProps(d, p, other, tctx).hidden || ctx.showHidden);
            next = other.t === 'text' && visible ? other.text[0] : ''; break;
          }
          return next === '\n' ? '\u200b' : '\n';
        });
        /* text in the Symbol font shows its Greek letters and signs (q is θ), with the font on the computer or
           without it; one character for one, so caret offsets hold */
        if (r.font && /^symbol$/i.test(r.font)) text = text.replace(/[\u0020-\u00ff\uf020-\uf0ff]/g, (c) => L.mapSymbolChar(c, 'Symbol'));
        /* Word does not let a run of spaces in a larger font raise the line: draw it at the line's
           text size and keep its width with letter spacing */
        let blankTracking = 0;
        if (/^ +$/.test(text) && r.sz && !r.u && !r.highlight && !r.shd) {
          if (maxTextSz === undefined) { maxTextSz = 0; for (const t2 of p.runs) if (t2.t === 'text' && /\S/.test(t2.text)) maxTextSz = Math.max(maxTextSz, D.rProps(d, p, t2, tctx).sz || 0); }
          if (maxTextSz && r.sz > maxTextSz + 0.5) {
            blankTracking = L.round(R.px((r.sz - maxTextSz) * R.spaceEm(r.font)), 2);
            extra += `;letter-spacing:${blankTracking}px`;
            r = Object.assign({}, r, { sz: maxTextSz });
          }
        }
        /* East Asian characters take the run's East Asian font, the rest its Latin font, each in its own
           span so a Latin font that also has Chinese glyphs does not draw the Chinese. One span when the
           run names a single font. Offsets stay one DOM character per model character. */
        const distinct = r.fontEA && L.fontKey(r.fontEA) !== L.fontKey(r.font || '');
        const zh = L.chineseDoc(d) || L.chineseLang(r.langEA);
        const pieces = distinct ? L.splitEA(text, zh) : [{ ea: !!(r.fontEA && L.hasEAText(text, zh)), text }];
        let at = a;
        for (const piece of pieces) {
          const ea = piece.ea && !!r.fontEA;
          const rr = ea ? Object.assign({}, r, { font: r.fontEA, eaText: true }) : (distinct ? Object.assign({}, r, { fontEA: undefined }) : r);
          const lang = ea ? r.langEA || '' : r.lang || '';
          // Keep the correction inside each space so selection remains continuous.
          const parts = R.spaceParts(piece.text, rr.font, ea, balance);
          for (const part of parts) {
            const display = D.layoutOn(d.settings, 'doNotLeaveBackslashAlone') ? part.text.replace(/\\/g, '¥') : part.text;
            let pieceExtra = extra;
            if (part.width) {
              const gap = R.spaceAdjustment(rr, part.width);
              if (balance && part.width === 0.5) pieceExtra += ';word-spacing:0';
              if (gap) pieceExtra += `;letter-spacing:${L.round((blankTracking || R.px(rr.spacing || 0)) + gap, 2)}px`;
            }
            const underlinedEA = rr.u && rr.u !== 'none' && L.hasEAText(part.text, zh) && pPr.textAlign !== 'baseline' && D.layoutOn(d.settings, 'spaceForUL');
            if (underlinedEA && !rr.vert) {
              const extraPt = Math.max((rr.sz || 12) * 0.03, /^ja/i.test(rr.langEA || rr.lang || d.settings.themeLang?.eastAsia || '') ? 1.55 : 2);
              const natural = R.px((rr.sz || 12) * R.lineFactor(rr.font) * (Number(mult) || 1));
              const line = mult?.grid ? R.gridLine(mult.grid, mult.mult, rr.sz || 12, rr.font) : natural;
              const shift = R.px(extraPt) / 2;
              pieceExtra += `;line-height:${line + 2 * shift}px;vertical-align:-${shift}px;position:relative;top:-${shift}px;text-underline-offset:calc(0.12em + ${R.px(extraPt)}px)`;
            }
            const css = R.runCSS(rr, mult, ctx.dkPara ? { autoWhite: true, key: 'w' } : null) + pieceExtra;
            const clsS = cls.join(' ') + (lang ? '|' + lang : '') + (formResult ? '|' + formResult.it.fid : '');
            if (lastSpan && lastCss === css + '|' + clsS && +lastSpan.dataset.o + +lastSpan.dataset.n === at) {
              lastSpan.firstChild.appendData(display);
              lastSpan.dataset.n = +lastSpan.dataset.n + part.text.length;
            } else {
              el = document.createElement('span');
              el.appendChild(document.createTextNode(display));
              el.style.cssText = css;
              if (cls.length) el.className = cls.join(' ');
              el.dataset.o = at;
              el.dataset.n = part.text.length;
              if (r.link || rp.link) el.dataset.link = linkStr(r.link || rp.link);
              if (r.noProof) el.spellcheck = false;
              if (lang) el.lang = lang;
              controlSpan(el);
              if (formResult) fieldTag(el, formResult);
              pc.appendChild(el);
              lastSpan = el; lastCss = css + '|' + clsS;
            }
            if (formResult && lastSpan) {
              if (+lastSpan.dataset.o === Math.max(from, formResult.resStart)) lastSpan.classList.add('ffstart');
              if (at + part.text.length === Math.min(to, formResult.resStart + formResult.resLen)) lastSpan.classList.add('ffend');
            }
            at += part.text.length;
          }
        }
        continue;
      }
      lastSpan = null;
      if (it.t === 'tab' || it.t === 'ptab') {
        el = document.createElement('span');
        if (groupNum) cls.push('eqnum');
        el.className = 'tb' + (cls.length ? ' ' + cls.join(' ') : '');
        el.contentEditable = 'false';
        el.style.cssText = R.runCSS(r, mult) + extra;
        if (it.t === 'ptab') { el.dataset.al = it.al || 'left'; el.dataset.ptab = it.rel || 'margin'; el.dataset.leader = it.leader || 'none'; }
      } else if (it.t === 'br') {
        if (it.type === 'page' || it.type === 'column') {
          el = document.createElement('span');
          el.className = 'hbrk ' + (it.type === 'page' ? 'pbrk' : 'cbrk');
          el.contentEditable = 'false';
          el.dataset.label = it.type === 'page' ? L.t('Page Break') : L.t('Column Break');
        } else {
          el = document.createElement('br');
          /* Chromium sizes a line by its block, not by a <br>: R.lineBoxes gives this style to the line it ends */
          el.style.cssText = R.runCSS(r, mult);
          el.className = 'soft-break';
        }
      } else if ((it.t === 'img' || it.t === 'shape' || it.t === 'group' || it.t === 'chart') && it.float) {
        if (!L.drawing) continue;
        el = L.drawing.renderInline(it, r, ctx, p);
      } else if (it.t === 'img') {
        el = R.image(it, r, ctx);
        if (!el) continue;
        if(it.keep?.activeX)L.drawing.mountFormControl(el,it,ctx);
        R.effectRoom(el, it);
      } else if (it.t === 'shape' || it.t === 'group' || it.t === 'chart') {
        el = L.drawing && L.drawing.renderInline ? L.drawing.renderInline(it, r, ctx, p) : null;
        if (!el) { el = document.createElement('span'); el.className = 'obj-missing'; el.contentEditable = 'false'; }
      } else if (it.t === 'fn' || it.t === 'en') {
        el = document.createElement('span');
        el.className = 'nref';
        el.contentEditable = 'false';
        const rr = D.mergeRPr(r, { vert: r.vert || 'superscript' });
        el.style.cssText = R.runCSS(rr, mult) + extra;
        el.textContent = it.custom || (ctx.noteNum ? ctx.noteNum(it) : '1');
        el.dataset.note = it.t + ':' + it.id;
      } else if (it.t === 'ruby') {
        /* phonetic guide: annotation set small above the base text */
        el = document.createElement('ruby');
        el.contentEditable = 'false';
        el.className = 'ruby';
        const br = D.mergeRPr(r, it.baseRPr || {});
        el.style.cssText = R.runCSS(br, mult) + extra;
        el.appendChild(document.createTextNode(it.base || ''));
        const rt = document.createElement('rt');
        const hps = it.pr && it.pr.hps ? +it.pr.hps / 2 : null;
        rt.style.cssText = R.runCSS(D.mergeRPr(r, Object.assign({}, it.rtRPr || {}, hps ? { sz: hps } : {})), mult);
        rt.textContent = it.rt || '';
        el.appendChild(rt);
      } else if (it.t === 'sym') {
        el = document.createElement('span');
        const rr = Object.assign({}, r, { font: it.font || r.font });
        el.style.cssText = R.runCSS(rr, mult) + extra;
        el.textContent = L.mapSymbolChar(it.char, it.font) || it.char;
        el.contentEditable = 'false';
        el.className = 'sym';
      } else if (it.t === 'sep' || it.t === 'csep') {
        el = document.createElement('span');
        el.className = it.t === 'sep' ? 'fnsep' : 'fnsep cont';
        el.contentEditable = 'false';
      } else if (it.t === 'raw') {
        el = document.createElement('span');
        el.className = 'raw' + (it.math ? ' math' : '');
        el.contentEditable = 'false';
        const mres = it.math && it.xml ? R.mathFor(it) : null;
        if (mres) {
          /* Office Math rendered as MathML */
          /* a display equation that shares the paragraph with real text is not a display math zone:
             Word keeps it the size of an inline equation. With no size of its own it takes the text's. */
          const withText = !!(mres.display && !R.mathLine(p));
          if (withText && !(it.rPr && it.rPr.sz)) {
            const host = p.runs.find((t2) => t2 !== it && t2.t === 'text' && /\S/.test(t2.text || ''));
            const sz = host && D.rProps(d, p, host, tctx).sz;
            if (sz) r = Object.assign({}, r, { sz });
          }
          el.style.cssText = R.runCSS(r, mult) + ';font-style:normal;font-weight:normal;text-decoration:none';
          el.classList.add('mml');
          if (mres.display) {
            el.classList.add('mpara');
            const pjc = ALIGN[pPr.jc] || 'left';
            const justified = pjc === 'justify';
            const jc = mres.jc || 'centerGroup';
            /* On Justify, m:jc places the equation, in the body and in a text box.
               Off Justify the menu item is grey. Display and Inline stay on the menu, as in Word. */
            const place = L.omml && L.omml.place ? L.omml.place(jc, { justified, withText, numbered: R.mathNumbered(p), paraAlign: pjc }) : { align: R.mathAlign(jc), group: justified && !withText && jc === 'centerGroup' && R.mathNumbered(p), each: justified && jc === 'center', breakLine: withText, paraAlign: null };
            if (place.breakLine) el.classList.add('mbreak');
            if (place.group) { pc.classList.add('eq-group'); groupNum = true; }
            if (place.each) el.dataset.each = '1';
            el.style.textAlign = place.align;
            el.style.textAlignLast = place.align;
            if (place.paraAlign) { pc.style.textAlign = place.paraAlign; pc.style.textAlignLast = place.paraAlign; }
          }
          const mm = mres.math.cloneNode(true);
          if (withText) {
            mm.removeAttribute('display');
            mm.style.fontSize = R.px(r.sz || 12) + 'px';
          } else if (!mres.display && R.mathSolo(p)) {
            /* an equation alone on its line (perhaps with a tab and a number) is laid out in display style, as Word does */
            mm.setAttribute('displaystyle', 'true');
          }
          el.appendChild(mm);
          /* Centered puts each equation of a group on the middle of the line. Centered as Group keeps them
             aligned with each other and centers the whole group, so a single equation is just centered. */
          if (el.dataset.each && mm.querySelector('mtable')) el.classList.add('jc-each');
          delete el.dataset.each;
        } else {
          el.style.cssText = R.runCSS(r, mult) + (it.math ? ';font-family:"Cambria Math",Caladea,serif;font-style:italic' : '');
          el.textContent = it.text || rawLabel(it.label) || '';
          if (it.keep?.activeX) {
            const props={...it.keep.activeX.properties,...it.keep.activeX.edits};
            el.style.cssText+=`;display:inline-block;position:relative;width:${R.px(props.Width/20)}px;height:${R.px(props.Height/20)}px`;
            el.replaceChildren(L.h('span',{text:it.label||props.Name,translate:'no'}));
            L.drawing.mountFormControl(el,it,ctx);
          }
          if (it.opaquePlaceholder) { el.style.opacity = '0.65'; el.style.border = '1px dotted currentColor'; el.style.padding = '2px 5px'; }
          if (!it.text && !it.label) el.classList.add('empty');
        }
      } else {
        el = document.createElement('span');
        el.contentEditable = 'false';
      }
      el.dataset.o = a;
      el.dataset.n = 1;
      controlSpan(el);
      if (cls.length && el.classList) for (const c of cls) el.classList.add(c);
      /* a caret anchor before an equation that nothing editable abuts, so the caret can sit in a text
         node instead of inside the MathML */
      if (el.classList.contains('math')) {
        const prev = pc.lastChild;
        const abut = prev && prev.nodeType === 1 && prev.dataset.o != null && prev.contentEditable !== 'false' && prev.firstChild && prev.firstChild.nodeType === 3 && +prev.dataset.o + +prev.dataset.n === a;
        if (!abut) {
          const z = document.createElement('span');
          z.className = 'zw';
          z.dataset.z = a;
          z.appendChild(document.createTextNode('\u200b'));
          pc.appendChild(z);
        }
      }
      pc.appendChild(el);
    }
    /* trailing zero-width filler so the caret can sit after a trailing non-editable object */
    const lastEl = pc.lastChild;
    if (lastEl && lastEl.nodeType === 1 && (lastEl.contentEditable === 'false' || lastEl.nodeName === 'IMG') && !lastEl.classList.contains('sectmark')) {
      const z = document.createElement('span');
      z.className = 'zw';
      z.dataset.z = to;
      z.appendChild(document.createTextNode('​'));
      pc.appendChild(z);
    }
  };
  /** Paint marks over measured text, without splitting runs or changing shaping. */
  R.layoutMarks = function (root, show) {
    for (const old of root.querySelectorAll('.format-marks')) old.remove();
    if (!show && !root.querySelector('.p.mdel')) return;
    // Measure in local, unrotated CSS pixels. Restoring transforms before paint
    // makes marks follow zoom, rotated text boxes and vertical table cells.
    const transforms = [];
    for (const e of [root, ...root.querySelectorAll('[style*="transform"]')]) {
      const value = e.style.getPropertyValue('transform'), priority = e.style.getPropertyPriority('transform');
      if (value && value !== 'none') { transforms.push([e, value, priority]); e.style.setProperty('transform', 'none', priority); }
    }
    try {
      const range = document.createRange();
      for (const p of root.querySelectorAll('.p')) {
        if (!show && !p.classList.contains('mdel')) continue;
        const box = p.getBoundingClientRect(), layer = document.createElement('div');
        layer.className = 'format-marks'; layer.contentEditable = 'false'; layer.setAttribute('aria-hidden', 'true');
        const pc = p.firstChild, cs = getComputedStyle(pc), rtl = cs.direction === 'rtl', vertical = cs.writingMode !== 'horizontal-tb';
        layer.style.writingMode = cs.writingMode;
        /* a mark is as large as its character: ¶ the paragraph mark, ↵ its line break (not the paragraph's first run) */
        const mark = (cls, r, size) => {
          if (!r || !r.height) return;
          const span = document.createElement('span'); span.className = cls;
          const x = vertical || rtl ? r.left : r.right, y = vertical ? (rtl ? r.top : r.bottom) : r.top;
          span.style.cssText = `left:${x - box.left - p.clientLeft}px;top:${y - box.top - p.clientTop}px;font-size:${size || cs.fontSize}`;
          if (rtl) span.style.transform = vertical ? 'translateY(-100%)' : 'translateX(-100%)';
          layer.appendChild(span);
        };
        for (const br of show ? pc.querySelectorAll(':scope > br:not(.fill)') : []) mark('mark-br', br.getBoundingClientRect(), br.style.fontSize);
        if (p.classList.contains('last')) {
          range.selectNodeContents(pc);
          mark('mark-p', Array.from(range.getClientRects()).at(-1), pc.dataset.markSz && pc.dataset.markSz + 'px');
        }
        for (const sp of show ? pc.querySelectorAll(':scope > span[data-o]') : []) {
          const text = sp.firstChild;
          if (text?.nodeType !== 3) continue;
          for (let i = text.data.indexOf('\n'); i >= 0; i = text.data.indexOf('\n', i + 1)) {
            range.setStart(text, i); range.setEnd(text, i + 1); mark('mark-br', range.getClientRects()[0]);
          }
          for (let i = text.data.indexOf(' '); i >= 0; i = text.data.indexOf(' ', i + 1)) {
            range.setStart(text, i); range.setEnd(text, i + 1);
            const r = range.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            const dot = document.createElement('i');
            dot.style.left = r.left + r.width / 2 - box.left - p.clientLeft - 1 + 'px';
            dot.style.top = r.top + r.height * 0.55 - box.top - p.clientTop - 1 + 'px';
            layer.appendChild(dot);
          }
        }
        if (layer.childNodes.length) p.appendChild(layer);
      }
    } finally {
      for (const [e, value, priority] of transforms) e.style.setProperty('transform', value, priority);
    }
  };
  function linkStr(l) { return typeof l === 'string' ? l : l.url ? l.url + (l.anchor ? '#' + l.anchor : '') : '#' + (l.anchor || ''); }
  function trackMarker(it, open, fieldDepth) {
    if (it.t === 'cs') open.add(it.id);
    else if (it.t === 'ce') open.delete(it.id);
    else if (it.t === 'fb') fieldDepth.push(it.fid);
    else if (it.t === 'fs') { /* result follows */ const i = fieldDepth.lastIndexOf(it.fid); if (i >= 0) fieldDepth.splice(i, 1); }
    else if (it.t === 'fe') { const i = fieldDepth.lastIndexOf(it.fid); if (i >= 0) fieldDepth.splice(i, 1); }
  }
  /** locate a field's separate/end within one paragraph */
  function findFieldEnd(items, bIdx, fid, start) {
    let pos = start ?? 0;
    if (start == null) for (let k = 0; k <= bIdx; k++) pos += D.ilen(items[k]);
    let sepIdx = -1, resStart = pos, resLen = 0, firstRes = null, plain = true;
    for (let k = bIdx + 1; k < items.length; k++) {
      const x = items[k];
      if (x.fid === fid && x.t === 'fs') { sepIdx = k; resStart = pos; continue; }
      if (x.fid === fid && x.t === 'fe') return { endIdx: k + 1, sepIdx, resStart: sepIdx >= 0 ? resStart : pos, resLen: sepIdx >= 0 ? resLen : 0, firstRes, plain };
      if (sepIdx >= 0) { resLen += D.ilen(x); if (x.t !== 'text') plain = false; if (!firstRes && x.t === 'text') firstRes = x; }
      pos += D.ilen(x);
    }
    return null;
  }

  /* ---------- images ---------- */
  /** an object in line with text: Word sets it in its line with the room for its effects around it (wp:effectExtent:
      a shadow, a glow, a turned picture's corners) */
  R.effectRoom = function (el, it) {
    const e = it.eff;
    if (e) el.style.margin = `${R.px(e.t)}px ${R.px(e.r)}px ${R.px(e.b)}px ${R.px(e.l)}px`;
  };
  R.image = function (it, r, ctx) {
    const wrap = document.createElement('span');
    wrap.className = 'img';
    wrap.contentEditable = 'false';
    const w = R.px(it.w || 72), hh = R.px(it.h || 72);
    wrap.style.width = w + 'px';
    wrap.style.height = hh + 'px';
    if (it.float && ctx.view !== 'normal' && ctx.view !== 'outline') return null;
    const url = it.media ? L.media.url(it.media) : '';
    if (url) {
      const im = document.createElement('img');
      im.src = url;
      im.alt = it.alt || '';
      im.draggable = false;
      const c = it.crop;
      if (c && (c.l || c.t || c.r || c.b)) {
        const fw = 1 - (c.l || 0) - (c.r || 0), fh = 1 - (c.t || 0) - (c.b || 0);
        im.style.cssText = `position:absolute;width:${w / fw}px;height:${hh / fh}px;left:${(-w * (c.l || 0)) / fw}px;top:${(-hh * (c.t || 0)) / fh}px;max-width:none`;
      } else im.style.cssText = 'width:100%;height:100%';
      const f = [];
      if (it.gray) f.push('grayscale(1)');
      if (it.bw) f.push('grayscale(1) contrast(30)');
      // brightness and contrast as Word draws them; Washout is Word's bright 70%, contrast -70%
      const lum = it.washout ? L.lumFilter(0.7, -0.7) : L.lumFilter(it.bright, it.contrast);
      if (lum) f.push(lum.css);
      if (f.length) im.style.filter = f.join(' ');
      wrap.appendChild(im);
      if (lum) wrap.appendChild(lum.defs);
    } else {
      wrap.classList.add('missing');
      wrap.textContent = it.alt || L.t('Picture');
    }
    if (it.rot) wrap.style.transform = `rotate(${it.rot}deg)`;
    if (it.flipH || it.flipV) wrap.style.transform = (wrap.style.transform || '') + ` scale(${it.flipH ? -1 : 1},${it.flipV ? -1 : 1})`;
    if (it.border && R.hasBorder(it.border)) wrap.style.outline = R.borderCSS(it.border);
    if (it.sides) {   // a border per side (Word 97-2003), drawn over the picture's edges as Word draws it
      const frame = document.createElement('span');
      frame.className = 'img-sides';
      for (const side of ['top', 'left', 'bottom', 'right']) if (R.hasBorder(it.sides[side])) frame.style['border' + side[0].toUpperCase() + side.slice(1)] = R.borderCSS(it.sides[side]);
      wrap.appendChild(frame);
    }
    if (it.link) wrap.dataset.link = linkStr(it.link);
    return wrap;
  };

  /* ---------- tab stops (post-render pass) ---------- */
  /**
   * Resolve widths of tab spans in a rendered paragraph fragment.
   * colLeft: x (px, client coords) of the column's left edge; scale: current zoom.
   */
  /** documents saved with Word 97 spacing rules add space after and space before together */
  /* "Don't use HTML paragraph auto spacing" adds space after and before together, up to Word 2010's compatibility
     mode (14); in Word 2013's (15) they collapse to the larger even so (Word 2016's prints) */
  R.cumulativeSpacing = (d) => (d.settings?.compat || 12) < 15 && D.layoutOn(d.settings, 'doNotUseHTMLParagraphAutoSpacing');
  /** an empty paragraph that only ends a section, the next going on continuously on the same paper: on the page Word
      gives it no room at all, neither a line nor its spacing, in every compatibility mode (Word 2016's prints) */
  R.bareSectBreak = (d, p, view) => {
    if (!p || p.t !== 'p' || !p.sect || D.plen(p) || (view && view !== 'print' && view !== 'reading' && view !== 'preview')) return false;
    const nx = D.sectAfter(d, p);
    return nx.type === 'continuous' && Math.abs(nx.pgW - p.sect.pgW) < 1 && Math.abs(nx.pgH - p.sect.pgH) < 1;
  };
  /** snap lines inside tables to the document grid. Omitted, or val 0/false/off, means the cell uses its own spacing. */
  R.adjustLineHeightInTable = (d) => D.layoutOn(d?.settings, 'adjustLineHeightInTable');
  R.layoutTabs = function (outer, p, ctx, colLeftClient, scale, colWidthPx) {
    const tabs = outer.querySelectorAll('.tb');
    if (!tabs.length) return;
    const d = ctx.doc;
    const pPr = D.pProps(d, p, ctx.tbl || null);
    const custom = (pPr.tabs || []).filter((t) => t.al !== 'clear' && t.al !== 'bar' && t.al !== 'num');
    const numTabs = (pPr.tabs || []).filter((t) => t.al === 'num');
    /* right/centre-aligned list numbers hang to the left of the number position */
    const lbl = outer.querySelector('.lbl[data-jc]');
    if (lbl) { lbl.style.marginLeft = '0px'; const lw = lbl.getBoundingClientRect().width / scale; lbl.style.marginLeft = -(lbl.dataset.jc === 'right' ? lw : lw / 2) + 'px'; }
    const defTab = R.px(d.settings.defTab || 36);
    const ind = pPr.ind || {};
    const lIndPx = R.px(ind.l || 0), hangPx = R.px(ind.fl || 0) < 0 ? lIndPx : null;
    const rightLimit = colWidthPx - R.px(ind.r || 0);
    const pc = outer.firstChild;
    const anyDecimal = custom.some((t) => t.al === 'decimal');
    for (const tb of tabs) {
      tb.style.width = '0px';
      tb.style.marginRight = '';
      tb.classList.remove('lead-dot', 'lead-hyphen', 'lead-underscore', 'lead-heavy', 'lead-middleDot');
    }
    for (const e of outer.querySelectorAll('.tbsh')) { e.classList.remove('tbsh'); e.style.left = ''; }
    /** width for tab i standing at x (layout px from the column's left); seg(i, decimal) measures the text after it */
    const widthFor = (i, x, seg) => {
      const tb = tabs[i];
      if (tb.dataset.ptab) {
        const al = tb.dataset.al;
        const target = al === 'center' ? colWidthPx / 2 : al === 'right' ? colWidthPx : 0;
        const sw = seg(i, false) / scale;
        const w = al === 'right' ? target - x - sw : al === 'center' ? target - x - sw / 2 : target - x;
        return { w: Math.max(0, w), leader: tb.dataset.leader };
      }
      /* next stop after x */
      let stop = null;
      if (tb.classList.contains('lbt')) for (const t of numTabs) { const px = R.px(t.pos); if (px > x + 0.5) { stop = { px, al: 'left' }; break; } }
      if (!stop) for (const t of custom) { const px = R.px(t.pos); if (px > x + 0.5) { stop = { px, al: t.al, leader: t.leader }; break; } }
      if (hangPx != null && x + 0.5 < hangPx && (!stop || hangPx < stop.px)) stop = { px: hangPx, al: 'left' };
      if (!stop) {
        const lastCustom = custom.length ? R.px(custom[custom.length - 1].pos) : 0;
        const k = Math.floor(Math.max(x, lastCustom) / defTab) + 1;
        let px = k * defTab;
        while (px <= x + 0.5) px += defTab;
        stop = { px, al: 'left' };
      }
      let w, over = 0;
      if (stop.al === 'left' || stop.al === 'start' || !stop.al) w = stop.px - x;
      else {
        const sw = seg(i, stop.al === 'decimal') / scale;
        if (stop.al === 'center') w = stop.px - x - sw / 2;
        else w = stop.px - x - sw;
        if (w < 0) w = 0;
        /* a right/centre/decimal stop set beyond the right indent: Word wraps the text at the indent but
           lets the tabbed text run out to the stop, into the margin (TOC page numbers set this way) */
        if (stop.px > rightLimit + 0.5) {
          const fullW = stop.al === 'decimal' ? seg(i, false) / scale : sw;
          over = Math.max(0, x + w + fullW - rightLimit);
          if (over > stop.px - rightLimit + 0.5) over = 0;
        }
      }
      /* label tab never collapses below a space */
      if (tb.classList.contains('lbt') && w < 1) w = Math.max(defTab - (x % defTab), 4);
      if (x + w > rightLimit + 1 && stop.al === 'left' && !tb.classList.contains('lbt')) w = Math.max(0, Math.min(w, rightLimit - x));
      return { w: Math.max(0, w), leader: stop.leader, over };
    };
    const apply = (i, r) => {
      const tb = tabs[i];
      tb.style.width = L.round(r.w, 2) + 'px';
      if (r.leader && r.leader !== 'none') tb.classList.add('lead-' + r.leader);
      if (r.over > 0.5) {
        /* the line only counts the part that fits; what follows is drawn shifted out to the stop */
        tb.style.marginRight = -L.round(r.over + 0.05, 2) + 'px';
        for (let e = tb.nextSibling; e && !(e.classList && e.classList.contains('tb')); e = e.nextSibling) {
          if (e.nodeType !== 1) continue;
          e.classList.add('tbsh');
          e.style.left = L.round(r.over, 2) + 'px';
        }
      }
    };
    const live = (i, dec) => segWidth(tabs[i], tabs[i + 1], pc, dec);
    /* fast path: read every tab's position once with all tabs collapsed, work out the widths line by line,
       then verify with a single read; only a tab whose line wrapped differently is redone one by one */
    const n = tabs.length;
    let from = 0;
    if (n > 2) {
      const r0 = Array.from(tabs, (tb) => tb.getBoundingClientRect());
      const segs = Array.from(tabs, (_, i) => live(i, false));
      const decs = anyDecimal ? Array.from(tabs, (_, i) => live(i, true)) : null;
      const expect = new Array(n), res = new Array(n);
      let lineTop = null, shift = 0, lastRight = -Infinity;
      for (let i = 0; i < n; i++) {
        const r = r0[i];
        /* a new visual line starts when the tab sits lower, or left of where the previous one ended */
        if (lineTop === null || r.top > lineTop + Math.max(2, r.height * 0.5) || r.left < lastRight - 1) { lineTop = r.top; shift = 0; }
        const x = (r.left - colLeftClient) / scale + shift;
        expect[i] = x;
        res[i] = widthFor(i, x, (k, dec) => (dec ? decs[k] : segs[k]));
        shift += res[i].w - (res[i].over > 0.5 ? res[i].over + 0.05 : 0);
        lastRight = r.left;
      }
      for (let i = 0; i < n; i++) apply(i, res[i]);
      from = n;
      for (let i = 0; i < n; i++) {
        const x = (tabs[i].getBoundingClientRect().left - colLeftClient) / scale;
        if (Math.abs(x - expect[i]) > 0.75) { from = i; break; }
      }
      if (from < n) for (let i = from; i < n; i++) { tabs[i].style.width = '0px'; tabs[i].classList.remove('lead-dot', 'lead-hyphen', 'lead-underscore', 'lead-heavy', 'lead-middleDot'); }
    }
    for (let i = from; i < n; i++) {
      const x = (tabs[i].getBoundingClientRect().left - colLeftClient) / scale;
      apply(i, widthFor(i, x, live));
    }
  };
  /** width of the content that follows a tab, up to the next tab or line end (decimal: up to the decimal point) */
  function segWidth(tb, nextTab, pc, decimal) {
    const range = document.createRange();
    range.setStartAfter(tb);
    if (nextTab) range.setEndBefore(nextTab); else range.setEnd(pc, pc.childNodes.length);
    if (decimal) {
      /* shrink the range to the first '.' */
      const walker = document.createTreeWalker(pc, NodeFilter.SHOW_TEXT);
      let n, started = false;
      while ((n = walker.nextNode())) {
        if (!started) { if (tb.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) started = true; else continue; }
        if (nextTab && (nextTab.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
        const k = n.data.indexOf('.');
        if (k >= 0) { range.setEnd(n, k); break; }
      }
    }
    const rects = range.getClientRects();
    if (!rects.length) return 0;
    const top = rects[0].top;
    let x0 = Infinity, x1 = -Infinity;
    for (const r of rects) { if (Math.abs(r.top - top) > r.height * 0.6 && x1 > -Infinity) break; x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); }
    return x1 > x0 ? x1 - x0 : 0;
  }

  /* ---------- tables ---------- */
  /** grid map: for each row, list of {cell, c0, span}; vertical merge resolution → rowspan */
  R.tblMap = function (t) {
    const rows = t.rows.map((r) => {
      let c0 = (r.trPr.gridBefore || 0);
      return r.cells.map((cell) => { const span = cell.tcPr.span || 1; const o = { cell, c0, span }; c0 += span; return o; });
    });
    /* rowspans */
    for (let ri = 0; ri < rows.length; ri++) {
      for (const m of rows[ri]) {
        m.rowspan = 1;
        if (m.cell.tcPr.vMerge === 'continue') { m.hidden = true; continue; }
        if (m.cell.tcPr.vMerge === 'restart') {
          let k = ri + 1;
          while (k < rows.length) {
            const below = rows[k].find((x) => x.c0 === m.c0);
            if (below && below.cell.tcPr.vMerge === 'continue') { m.rowspan++; k++; } else break;
          }
        }
      }
    }
    return rows;
  };
  /** table conditional-format types that apply to a cell */
  R.cellConds = function (t, ri, ci, nRows, nCols, look) {
    look = look || {};
    const out = ['wholeTable'];
    /* Word gives the table style's header-row formatting to every repeating header row at the top
       (its own cnfStyle marks them all firstRow), not only to row 0 */
    let hdrRows = 0;
    if (look.firstRow) { hdrRows = 1; const rows = t.rows || []; while (hdrRows < rows.length && rows[hdrRows - 1].trPr && rows[hdrRows - 1].trPr.header && rows[hdrRows].trPr && rows[hdrRows].trPr.header) hdrRows++; }
    const bodyR = ri - hdrRows;
    const bandSizeR = t.tblPr.rowBand || 1, bandSizeC = t.tblPr.colBand || 1;
    if (!look.noVBand) { const cc = ci - (look.firstCol ? 1 : 0); if (cc >= 0 && !(look.lastCol && ci === nCols - 1)) out.push(Math.floor(cc / bandSizeC) % 2 ? 'band2Vert' : 'band1Vert'); }
    if (!look.noHBand && bodyR >= 0 && !(look.lastRow && ri === nRows - 1)) out.push(Math.floor(bodyR / bandSizeR) % 2 ? 'band2Horz' : 'band1Horz');
    if (look.firstCol && ci === 0) out.push('firstCol');
    if (look.lastCol && ci === nCols - 1) out.push('lastCol');
    if (look.firstRow && ri < hdrRows) out.push('firstRow');
    if (look.lastRow && ri === nRows - 1) out.push('lastRow');
    if (look.firstRow && look.firstCol && ri < hdrRows && ci === 0) out.push('nwCell');
    if (look.firstRow && look.lastCol && ri < hdrRows && ci === nCols - 1) out.push('neCell');
    if (look.lastRow && look.firstCol && ri === nRows - 1 && ci === 0) out.push('swCell');
    if (look.lastRow && look.lastCol && ri === nRows - 1 && ci === nCols - 1) out.push('seCell');
    return out;
  };
  /** resolved table-level properties: style + direct */
  R.tblProps = function (d, t) {
    const sp = D.tableStyleProps(d, t.tblPr.style || D.defaultStyleId(d, 'table'));
    const tp = Object.assign({}, sp.tblPr, t.tblPr);
    tp.borders = Object.assign({}, sp.tblPr.borders || {}, t.tblPr.borders || {});
    tp.cellMar = Object.assign({ l: 5.4, r: 5.4, t: 0, b: 0 }, sp.tblPr.cellMar || {}, t.tblPr.cellMar || {});
    return { tp, sp };
  };
  /** per-cell resolved formatting from the table style's conditional formats */
  R.cellStyle = function (d, t, sp, ri, ci, nRows, nCols) {
    const look = t.tblPr.look || { firstRow: true, firstCol: true, noVBand: true };
    const conds = R.cellConds(t, ri, ci, nRows, nCols, look);
    let tcPr = Object.assign({}, sp.tcPr || {}), rPr = Object.assign({}, sp.rPr || {}), pPr = Object.assign({}, sp.pPr || {});
    let borders = {};
    for (const c of conds) {
      const cf = sp.cond && sp.cond[c];
      if (!cf) continue;
      if (cf.tcPr) { tcPr = Object.assign({}, tcPr, cf.tcPr); if (cf.tcPr.borders) borders = Object.assign({}, borders, cf.tcPr.borders); }
      if (cf.rPr) rPr = Object.assign({}, rPr, cf.rPr);
      if (cf.pPr) pPr = D.mergePPr(pPr, cf.pPr);
      if (cf.tblPr && cf.tblPr.borders) borders = Object.assign({}, borders, cf.tblPr.borders);
    }
    return { tcPr, rPr, pPr, borders, conds };
  };
})();
