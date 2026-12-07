/* Ecrivaine — Japanese Find equivalences (Word's Sounds like (Japanese) options).
 * Each checked option folds both the text and the word being sought to one form, and remembers which
 * original characters a folded character came from, so a match can be longer or shorter than the word
 * (ヴァ and ば, a cho-on that drops out). Punctuation and spaces are equated, not removed.
 * The variant-kanji pairs are the joyo kanji table's old forms, plus a few forms people still type.
 */
(function () {
  'use strict';
  const L = window.L;
  const J = (L.jpFind = {});

  const DEFAULTS = {
    case: true, bv: true, dz: true, zj: true, oldKana: true, hf: true, tc: true, hiragana: true, ay: true,
    byte: true, dash: true, vowel: true, iteration: true, kanji: true, kiku: true, small: true,
    punct: true, space: true,
  };
  J.DEFAULTS = DEFAULTS;

  function resolve(over) {
    const o = Object.assign({}, DEFAULTS);
    if (over) for (const k in over) if (over[k] != null && Object.prototype.hasOwnProperty.call(DEFAULTS, k)) o[k] = !!over[k];
    return o;
  }
  function uiLang() {
    return (typeof VO !== 'undefined' && VO.i18n && VO.i18n.lang) || 'en';
  }
  /** the saved switch; unset follows the UI language (on for Japanese) */
  J.soundsOn = function () {
    const opts = (L.app && L.app.opts) || {};
    if (opts.jpSounds != null) return !!opts.jpSounds;
    return uiLang() === 'ja';
  };
  /** saved equivalences, with DEFAULTS for anything not stored yet */
  J.opts = function (over) {
    const stored = (L.app && L.app.opts && L.app.opts.jp) || {};
    return resolve(Object.assign({}, stored, over || {}));
  };

  function tokenize(text) {
    const out = [];
    for (let i = 0; i < text.length;) {
      const ch = String.fromCodePoint(text.codePointAt(i));
      out.push({ ch, a: i, b: i + ch.length });
      i += ch.length;
    }
    return out;
  }
  function pack(tokens) {
    let s = '';
    const map = [];
    for (const t of tokens) {
      s += t.ch;
      for (let i = 0; i < t.ch.length; i++) map.push(t);
    }
    return { s, map };
  }
  function mapEach(tokens, fn) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const r = fn(tokens, i);
      if (!r) { out.push(tokens[i]); continue; }
      out.push(r.tok);
      i += (r.eat || 1) - 1;
    }
    return out;
  }
  function sub(t, ch, b) { return { ch, a: t.a, b: b == null ? t.b : b }; }

  /* ---------- width, case, kana ---------- */
  const HW = {
    '｡': '。', '｢': '「', '｣': '」', '､': '、', '･': '・', 'ｦ': 'ヲ',
    'ｧ': 'ァ', 'ｨ': 'ィ', 'ｩ': 'ゥ', 'ｪ': 'ェ', 'ｫ': 'ォ', 'ｬ': 'ャ', 'ｭ': 'ュ', 'ｮ': 'ョ', 'ｯ': 'ッ', 'ｰ': 'ー',
    'ｱ': 'ア', 'ｲ': 'イ', 'ｳ': 'ウ', 'ｴ': 'エ', 'ｵ': 'オ', 'ｶ': 'カ', 'ｷ': 'キ', 'ｸ': 'ク', 'ｹ': 'ケ', 'ｺ': 'コ',
    'ｻ': 'サ', 'ｼ': 'シ', 'ｽ': 'ス', 'ｾ': 'セ', 'ｿ': 'ソ', 'ﾀ': 'タ', 'ﾁ': 'チ', 'ﾂ': 'ツ', 'ﾃ': 'テ', 'ﾄ': 'ト',
    'ﾅ': 'ナ', 'ﾆ': 'ニ', 'ﾇ': 'ヌ', 'ﾈ': 'ネ', 'ﾉ': 'ノ', 'ﾊ': 'ハ', 'ﾋ': 'ヒ', 'ﾌ': 'フ', 'ﾍ': 'ヘ', 'ﾎ': 'ホ',
    'ﾏ': 'マ', 'ﾐ': 'ミ', 'ﾑ': 'ム', 'ﾒ': 'メ', 'ﾓ': 'モ', 'ﾔ': 'ヤ', 'ﾕ': 'ユ', 'ﾖ': 'ヨ',
    'ﾗ': 'ラ', 'ﾘ': 'リ', 'ﾙ': 'ル', 'ﾚ': 'レ', 'ﾛ': 'ロ', 'ﾜ': 'ワ', 'ﾝ': 'ン',
  };
  const HW_DAKU = {
    'カ': 'ガ', 'キ': 'ギ', 'ク': 'グ', 'ケ': 'ゲ', 'コ': 'ゴ', 'サ': 'ザ', 'シ': 'ジ', 'ス': 'ズ', 'セ': 'ゼ', 'ソ': 'ゾ',
    'タ': 'ダ', 'チ': 'ヂ', 'ツ': 'ヅ', 'テ': 'デ', 'ト': 'ド', 'ハ': 'バ', 'ヒ': 'ビ', 'フ': 'ブ', 'ヘ': 'ベ', 'ホ': 'ボ', 'ウ': 'ヴ',
  };
  const HW_HAN = { 'ハ': 'パ', 'ヒ': 'ピ', 'フ': 'プ', 'ヘ': 'ペ', 'ホ': 'ポ' };
  function widthFold(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      const cp = t.ch.codePointAt(0);
      if (cp >= 0xFF01 && cp <= 0xFF5E) { out.push(sub(t, String.fromCharCode(cp - 0xFEE0))); continue; }
      const full = HW[t.ch];
      if (!full) { out.push(t); continue; }
      const n = tokens[i + 1];
      if (n && n.ch === 'ﾞ' && HW_DAKU[full]) { out.push(sub(t, HW_DAKU[full], n.b)); i++; continue; }
      if (n && n.ch === 'ﾟ' && HW_HAN[full]) { out.push(sub(t, HW_HAN[full], n.b)); i++; continue; }
      out.push(sub(t, full));
    }
    return out;
  }
  function caseFold(tokens) {
    return tokens.map((t) => {
      const cp = t.ch.codePointAt(0);
      if ((cp >= 0x41 && cp <= 0x5A) || (cp >= 0xFF21 && cp <= 0xFF3A)) return sub(t, String.fromCharCode(cp + 32));
      return t;
    });
  }
  function hiraFold(tokens) {
    return tokens.map((t) => {
      const cp = t.ch.codePointAt(0);
      return (cp >= 0x30A1 && cp <= 0x30F6) ? sub(t, String.fromCharCode(cp - 0x60)) : t;
    });
  }
  const OLD = { 'ゐ': 'い', 'ゑ': 'え', 'ヰ': 'イ', 'ヱ': 'エ' };
  function oldFold(tokens) { return tokens.map((t) => (OLD[t.ch] ? sub(t, OLD[t.ch]) : t)); }
  const SMALL = {
    'ぁ': 'あ', 'ぃ': 'い', 'ぅ': 'う', 'ぇ': 'え', 'ぉ': 'お', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ', 'っ': 'つ',
    'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ッ': 'ツ',
  };
  function smallFold(tokens) { return tokens.map((t) => (SMALL[t.ch] ? sub(t, SMALL[t.ch]) : t)); }
  const DZ = { 'ぢ': 'じ', 'づ': 'ず', 'ヂ': 'ジ', 'ヅ': 'ズ' };
  function dzFold(tokens) { return tokens.map((t) => (DZ[t.ch] ? sub(t, DZ[t.ch]) : t)); }

  /* sequences that still contain a small kana, so they run before small kana is widened */
  function hfFold(tokens) {
    return mapEach(tokens, (ts, i) => {
      const n = ts[i + 1];
      if (!n || (n.ch !== 'ゅ' && n.ch !== 'ュ')) return null;
      const c = ts[i].ch;
      let ch = null;
      if (c === 'ひ') ch = 'い';
      else if (c === 'ヒ') ch = 'イ';
      else if (c === 'ゔ') ch = 'び';
      else if (c === 'ヴ') ch = 'ビ';
      return ch ? { tok: sub(ts[i], ch), eat: 1 } : null;
    });
  }
  function seq(tokens, pairs) {
    return mapEach(tokens, (ts, i) => {
      const n = ts[i + 1];
      if (!n) return null;
      const hit = pairs[ts[i].ch + n.ch];
      return hit ? { tok: sub(ts[i], hit, n.b), eat: 2 } : null;
    });
  }
  function bvFold(tokens) { return seq(tokens, { 'ゔぁ': 'ば', 'ヴァ': 'バ', 'ふぁ': 'は', 'ファ': 'ハ' }); }
  function tcFold(tokens) { return seq(tokens, { 'つぃ': 'ち', 'てぃ': 'ち', 'ツィ': 'チ', 'ティ': 'チ', 'でぃ': 'じ', 'ディ': 'ジ' }); }
  function zjFold(tokens) { return seq(tokens, { 'しぇ': 'せ', 'じぇ': 'ぜ', 'シェ': 'セ', 'ジェ': 'ゼ' }); }

  const I_ROW = new Set('いきしちにひみりぎじぢびぴゐイキシチニヒミリギジヂビピヰ'.split(''));
  const E_ROW = new Set('えけせてねへめれげぜでべぺゑエケセテネヘメレゲゼデベペヱ'.split(''));
  function ayFold(tokens) {
    const out = [];
    for (const t of tokens) {
      const prev = out.length ? out[out.length - 1].ch : '';
      const ya = t.ch === 'や' ? 'あ' : t.ch === 'ヤ' ? 'ア' : '';
      out.push(ya && (I_ROW.has(prev) || E_ROW.has(prev)) ? sub(t, ya) : t);
    }
    return out;
  }
  const SA_ROW = new Set('さしすせそざじずぜぞサシスセソザジズゼゾ'.split(''));
  function kikuFold(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const n = tokens[i + 1];
      const c = tokens[i].ch;
      if (n && SA_ROW.has(n.ch) && (c === 'き' || c === 'キ')) out.push(sub(tokens[i], c === 'き' ? 'く' : 'ク'));
      else out.push(tokens[i]);
    }
    return out;
  }

  const DASH = new Set(['-', '－', '\u2212', '\u2013', '\u2014', '\u2015', '\u2010', '\u2011', 'ー', 'ｰ']);
  function dashFold(tokens) { return tokens.map((t) => (DASH.has(t.ch) ? sub(t, 'ー') : t)); }

  /* えい stays distinct from え: only a cho-on, or the same vowel repeated, counts as length */
  const O_ROW = new Set('おこそとのほもよろをごぞどぼぽぉょオコソトノホモヨロヲゴゾドボポォョ'.split(''));
  const A_ROW = new Set('あかさたなはまやらわがあざだばぱぁゃアカサタナハマヤラワガアザダバパァャ'.split(''));
  const II_ROW = new Set('いきしちにひみりぎじぢびぴぃイキシチニヒミリギジヂビピィ'.split(''));
  const U_ROW = new Set('うくすつぬふむゆるぐずづぶぷぅゅウクスツヌフムユルグズヅブプゥュ'.split(''));
  const EE_ROW = new Set('えけせてねへめれげぜでべぺぇエケセテネヘメレゲゼデベペェ'.split(''));
  function isKana(ch) {
    const c = ch.codePointAt(0);
    return (c >= 0x3041 && c <= 0x3096) || (c >= 0x30A1 && c <= 0x30F6);
  }
  function lengthener(p, c) {
    if (c === 'ー' && isKana(p)) return true;
    if (O_ROW.has(p) && (c === 'う' || c === 'ウ' || c === 'お' || c === 'オ')) return true;
    if (A_ROW.has(p) && (c === 'あ' || c === 'ア')) return true;
    if (II_ROW.has(p) && (c === 'い' || c === 'イ')) return true;
    if (U_ROW.has(p) && (c === 'う' || c === 'ウ')) return true;
    if (EE_ROW.has(p) && (c === 'え' || c === 'エ')) return true;
    return false;
  }
  function vowelFold(tokens) {
    const out = [];
    for (const t of tokens) {
      const prev = out[out.length - 1];
      if (prev && lengthener(prev.ch, t.ch)) prev.b = t.b;
      else out.push({ ch: t.ch, a: t.a, b: t.b });
    }
    return out;
  }

  const DAKU = {
    'か': 'が', 'き': 'ぎ', 'く': 'ぐ', 'け': 'げ', 'こ': 'ご', 'さ': 'ざ', 'し': 'じ', 'す': 'ず', 'せ': 'ぜ', 'そ': 'ぞ',
    'た': 'だ', 'ち': 'ぢ', 'つ': 'づ', 'て': 'で', 'と': 'ど', 'は': 'ば', 'ひ': 'び', 'ふ': 'ぶ', 'へ': 'べ', 'ほ': 'ぼ', 'う': 'ゔ',
    'カ': 'ガ', 'キ': 'ギ', 'ク': 'グ', 'ケ': 'ゲ', 'コ': 'ゴ', 'サ': 'ザ', 'シ': 'ジ', 'ス': 'ズ', 'セ': 'ゼ', 'ソ': 'ゾ',
    'タ': 'ダ', 'チ': 'ヂ', 'ツ': 'ヅ', 'テ': 'デ', 'ト': 'ド', 'ハ': 'バ', 'ヒ': 'ビ', 'フ': 'ブ', 'ヘ': 'ベ', 'ホ': 'ボ', 'ウ': 'ヴ',
  };
  function isKanji(ch) {
    const c = ch.codePointAt(0);
    return (c >= 0x3400 && c <= 0x9FFF) || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0x20000 && c <= 0x2A6DF);
  }
  function iterFold(tokens) {
    const out = [];
    for (const t of tokens) {
      const prev = out[out.length - 1];
      if (!prev || !isKana(prev.ch) && !isKanji(prev.ch)) { out.push(t); continue; }
      if ((t.ch === '々' || t.ch === '〻') && isKanji(prev.ch)) { out.push(sub(t, prev.ch)); continue; }
      if ((t.ch === 'ゝ' || t.ch === 'ヽ') && isKana(prev.ch)) { out.push(sub(t, prev.ch)); continue; }
      if ((t.ch === 'ゞ' || t.ch === 'ヾ') && isKana(prev.ch)) { out.push(sub(t, DAKU[prev.ch] || prev.ch)); continue; }
      out.push(t);
    }
    return out;
  }

  /* old form, then the form the joyo table uses now. A modern character is never a key. */
  const ITAIJI_PAIRS = [
    '亞亜', '惡悪', '壓圧', '圍囲', '醫医', '爲為', '壹壱', '隱隠', '榮栄', '營営', '衞衛', '驛駅',
    '圓円', '鹽塩', '緣縁', '應応', '歐欧', '毆殴', '穩穏', '假仮', '價価', '畫画', '會会', '懷懐',
    '繪絵', '擴拡', '覺覚', '學学', '嶽岳', '樂楽', '勸勧', '卷巻', '歡歓', '觀観', '氣気', '歸帰',
    '龜亀', '僞偽', '戲戯', '犧犠', '卻却', '舊旧', '據拠', '舉挙', '虛虚', '峽峡', '挾挟', '敎教',
    '鄕郷', '堯尭', '曉暁', '區区', '驅駆', '勳勲', '薰薫', '羣群', '徑径', '莖茎', '經経', '繼継',
    '螢蛍', '輕軽', '鷄鶏', '藝芸', '缺欠', '擊撃', '縣県', '儉倹', '劍剣', '險険', '圈圏', '檢検',
    '獻献', '權権', '顯顕', '驗験', '嚴厳', '廣広', '恆恒', '黃黄', '鑛鉱', '號号', '國国', '黑黒',
    '濟済', '碎砕', '齋斎', '劑剤', '雜雑', '參参', '慘惨', '棧桟', '蠶蚕', '贊賛', '殘残', '絲糸',
    '齒歯', '兒児', '辭辞', '濕湿', '實実', '寫写', '釋釈', '壽寿', '收収', '從従', '澁渋', '獸獣',
    '縱縦', '肅粛', '處処', '敍叙', '獎奨', '將将', '燒焼', '稱称', '證証', '乘乗', '觸触', '囑嘱',
    '寢寝', '愼慎', '盡尽', '圖図', '粹粋', '醉酔', '隨随', '髓髄', '樞枢', '數数', '瀨瀬', '聲声',
    '齊斉', '靜静', '竊窃', '攝摂', '專専', '戰戦', '淺浅', '潛潜', '纖繊', '踐践', '錢銭', '禪禅',
    '雙双', '壯壮', '搜捜', '插挿', '巢巣', '爭争', '瘦痩', '總総', '聰聡', '莊荘', '裝装', '騷騒',
    '增増', '藏蔵', '臟臓', '卽即', '屬属', '續続', '體体', '對対', '帶帯', '滯滞', '臺台', '瀧滝',
    '擇択', '澤沢', '脫脱', '單単', '擔担', '膽胆', '團団', '斷断', '彈弾', '遲遅', '蟲虫', '晝昼',
    '鑄鋳', '豬猪', '廳庁', '聽聴', '敕勅', '鎭鎮', '遞逓', '鐵鉄', '點点', '轉転', '傳伝', '燈灯',
    '當当', '黨党', '盜盗', '稻稲', '鬪闘', '德徳', '獨独', '讀読', '屆届', '貳弐', '惱悩', '腦脳',
    '霸覇', '拜拝', '廢廃', '賣売', '麥麦', '發発', '髮髪', '拔抜', '蠻蛮', '祕秘', '濱浜', '甁瓶',
    '佛仏', '拂払', '竝並', '倂併', '餠餅', '邊辺', '邉辺', '辨弁', '瓣弁', '辯弁', '舖舗', '穗穂',
    '寶宝', '豐豊', '沒没', '飜翻', '每毎', '萬万', '滿満', '麵麺', '默黙', '譯訳', '藥薬', '與与',
    '豫予', '餘余', '譽誉', '搖揺', '樣様', '謠謡', '來来', '賴頼', '亂乱', '覽覧', '龍竜', '兩両',
    '獵猟', '綠緑', '淚涙', '壘塁', '禮礼', '勵励', '戾戻', '靈霊', '齡齢', '曆暦', '歷歴', '戀恋',
    '鍊練', '爐炉', '勞労', '郞郎', '樓楼', '錄録', '灣湾', '罐缶', '糺糾', '窗窓', '效効', '舍舎',
    '緖緒', '髙高', '﨑崎', '𠮷吉',
  ];
  const ITAIJI = Object.create(null);
  for (const s of ITAIJI_PAIRS) {
    const a = String.fromCodePoint(s.codePointAt(0));
    const b = String.fromCodePoint(s.codePointAt(a.length));
    if (a.length + b.length !== s.length || a === b) throw new Error('bad itaiji pair');
    ITAIJI[a] = b;
  }
  function kanjiFold(tokens) { return tokens.map((t) => (ITAIJI[t.ch] ? sub(t, ITAIJI[t.ch]) : t)); }

  const PUNCT = /\p{P}/u;
  const SPACE = /[\t\p{Zs}]/u;
  function punctFold(tokens) { return tokens.map((t) => (PUNCT.test(t.ch) ? sub(t, '\uE000') : t)); }
  function spaceFold(tokens) { return tokens.map((t) => (SPACE.test(t.ch) ? sub(t, '\uE001') : t)); }

  /** fold text. Returns { s, map } where map[i] is { a, b } in the original for folded unit i. */
  J.fold = function (text, over) {
    const o = resolve(over);
    let t = tokenize(String(text || ''));
    if (o.byte) t = widthFold(t);
    if (o.case) t = caseFold(t);
    if (o.hiragana) t = hiraFold(t);
    if (o.oldKana) t = oldFold(t);
    if (o.hf) t = hfFold(t);
    if (o.bv) t = bvFold(t);
    if (o.tc) t = tcFold(t);
    if (o.zj) t = zjFold(t);
    if (o.small) t = smallFold(t);
    if (o.dz) t = dzFold(t);
    if (o.ay) t = ayFold(t);
    if (o.kiku) t = kikuFold(t);
    if (o.dash) t = dashFold(t);
    if (o.vowel) t = vowelFold(t);
    if (o.iteration) t = iterFold(t);
    if (o.kanji) t = kanjiFold(t);
    if (o.punct) t = punctFold(t);
    if (o.space) t = spaceFold(t);
    return pack(t);
  };

  /** non-overlapping [start, end) spans of needle in hay, in original offsets */
  J.spans = function (hay, needle, over) {
    const n = J.fold(needle, over);
    if (!n.s) return [];
    const h = J.fold(hay, over);
    const out = [];
    let from = 0;
    while (from <= h.s.length) {
      const i = h.s.indexOf(n.s, from);
      if (i < 0) break;
      out.push([h.map[i].a, h.map[i + n.s.length - 1].b]);
      from = i + n.s.length;
      if (out.length > 20000) break;
    }
    return out;
  };

  /** document search: the Japanese fold while the switch is on, otherwise a case-insensitive literal */
  J.hits = function (text, needle, flags) {
    if (!needle) return [];
    const on = flags && flags.jp != null ? !!flags.jp : J.soundsOn();
    if (!on) {
      const hay = flags && flags.matchCase ? text : text.toLowerCase();
      const nd = flags && flags.matchCase ? needle : needle.toLowerCase();
      const out = [];
      let i = 0;
      while (i <= hay.length) {
        const j = hay.indexOf(nd, i);
        if (j < 0) break;
        out.push([j, j + nd.length]);
        i = j + Math.max(1, nd.length);
        if (out.length > 20000) break;
      }
      return out;
    }
    const o = J.opts();
    if (flags && flags.matchCase) o.case = false;
    return J.spans(text, needle, o);
  };
})();
