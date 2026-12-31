/**
 * loigiai-video.js — THÊM 31/12/2026 · 🎬 XUẤT VIDEO MP4 LỜI GIẢI ĐỘNG (admin) — đăng TikTok, Facebook Reels, YouTube Shorts/YouTube
 * Nạp SAU loigiai-dong.js, mohinh3d.js, faraday-extras.js, admin-growth.js. Không cần máy chủ: dựng ngay trong trình duyệt của thầy.
 *
 * CÁCH LÀM
 *   1. Kịch bản (loi_giai_dong/{qid}.script) → các bước giống hệt trình phát học sinh (OPC_LGD.parse).
 *   2. Mỗi bước dài đúng bằng đoạn giọng AI đã lưu (audio/s<i>); thiếu giọng thì ước lượng theo số chữ (hoặc tạo giọng trước khi xuất).
 *   3. Vẽ từng khung hình lên canvas 1080×1920 (9:16) hoặc 1920×1080 (16:9): đề tô sáng, cảnh hiện dần, công thức (MathJax SVG),
 *      hình SVG dựng dần theo nhóm data-b + hoạt hoạ SMIL tính theo thời gian, mô hình 3D (OPC_3D.sim), phụ đề lớn, thanh chặng.
 *      Câu "? …" → đồng hồ đếm 3 giây "em tự tính thử". Cảnh "Giải" xong mới đánh dấu đáp án (không lộ đáp án từ đầu clip).
 *   4. Mã hoá H.264 bằng WebCodecs (VideoEncoder) + âm thanh AAC (AudioEncoder; máy không có AAC thì Opus), ghép MP4 bằng
 *      mp4-muxer.min.js (đặt sẵn trong repo, MIT). Cần Chrome / Cốc Cốc / Edge bản mới trên máy tính.
 *
 * Xuất: window.OPC_LGD_VIDEO = { ExportDialog, render(job, cb) → { blob, name, sec, mb, text }, FORMATS, supported(), postText, lint }
 */
(function(window){
  'use strict';
  var React = window.React, ReactDOM = window.ReactDOM;
  if(!React) return;
  var h = React.createElement;
  function L(){ return window.OPC_LGD; }
  function O(){ return window.OPC; }
  function V(){ return window.OPC_VOICE || null; }
  function FX(){ return window.OPC_FX || {}; }

  var FORMATS = {
    '9x16': { w: 1080, h: 1920, label: 'Dọc 9:16', sub: 'TikTok · Reels · Shorts' },
    '16x9': { w: 1920, h: 1080, label: 'Ngang 16:9', sub: 'YouTube · Facebook' }
  };
  var FPS = 30, SR = 48000;
  var C = { bg: '#FAF8F3', card: '#FFFDF8', line: '#E4DFD3', ink: '#15171C', ink2: '#3D3A33', muted: '#5E5A51', gold: '#C9A24A', bronze: '#7A4E16',
    mark: '#F3E3B8', ok: '#1F7A4D', okBg: '#E8F4EC', bad: '#B42318', badBg: '#FCE9E7', note: '#F3EBDA', ask: '#EAF1FA', askInk: '#1F4E8A' };
  var SANS = '"Be Vietnam Pro", system-ui, sans-serif', SERIF = 'Literata, "Noto Serif", Georgia, serif';
  var HL_A = '\u0001', HL_B = '\u0002';

  // ------------------------------------------------------------ tiện ích
  function sleep(ms){ return new Promise(function(ok){ setTimeout(ok, ms); }); }
  function clamp(x, a, b){ return Math.max(a, Math.min(b, x)); }
  function ease(x){ x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
  function normSay(t){ return String(t || '').replace(/\s+/g, ' ').trim(); }
  function slug(s){
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'De';
  }
  function b64ToBytes(b64){ var bin = atob(b64), n = bin.length, u = new Uint8Array(n); for(var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u; }
  function shortTitle(t){ t = String(t || '').replace(/^chọn\s+/i, ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function fmtMB(bytes){ return (bytes / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
  function fmtTime(s){ s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  var scriptP = {};
  function loadScript(src){
    if(scriptP[src]) return scriptP[src];
    scriptP[src] = new Promise(function(ok, bad){
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function(){ ok(); }; s.onerror = function(){ delete scriptP[src]; bad(new Error('Không tải được ' + src)); };
      document.head.appendChild(s);
    });
    return scriptP[src];
  }
  async function loadMuxer(){ if(!window.Mp4Muxer) await loadScript('/mp4-muxer.min.js'); return window.Mp4Muxer; }
  var MJ_URLS = ['https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js', 'https://cdnjs.cloudflare.com/ajax/libs/mathjax/3.2.2/es5/tex-svg.min.js'];
  var mjP = null;
  function loadMathJax(){
    if(mjP) return mjP;
    mjP = (async function(){
      if(window.MathJax && window.MathJax.tex2svg) return window.MathJax;
      if(!window.MathJax) window.MathJax = { startup: { typeset: false }, svg: { fontCache: 'local' }, options: { enableMenu: false } };
      var urls = window.LGD_MATHJAX_URL ? [window.LGD_MATHJAX_URL] : MJ_URLS, err = null;
      for(var i = 0; i < urls.length; i++){ try{ await loadScript(urls[i]); err = null; break; }catch(e){ err = e; } }
      if(window.MathJax && window.MathJax.startup && window.MathJax.startup.promise) await window.MathJax.startup.promise;
      if(!window.MathJax || !window.MathJax.tex2svg) throw err || new Error('Không tải được MathJax');
      return window.MathJax;
    })().catch(function(e){ mjP = null; throw e; });
    return mjP;
  }
  function loadImg(src, cors){
    return new Promise(function(ok){
      if(!src){ ok(null); return; }
      var im = new Image(); if(cors && /^https?:/i.test(src)) im.crossOrigin = 'anonymous';
      im.onload = function(){ ok(im); }; im.onerror = function(){ ok(null); }; im.src = src;
    });
  }
  async function svgToImg(svgText){
    var url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' }));
    try{ var im = new Image(); im.src = url; await im.decode(); return im; }
    catch(e){ return null; }
    finally{ setTimeout(function(){ URL.revokeObjectURL(url); }, 0); }
  }
  async function ensureFonts(){
    if(!document.fonts || !document.fonts.load) return;
    var sample = 'Đề bài ếổữ ạ Ợ 0123';
    try{ await Promise.all(['400 40px "Be Vietnam Pro"', '600 40px "Be Vietnam Pro"', '700 40px "Be Vietnam Pro"', '700 40px Literata', '600 40px Literata']
      .map(function(f){ return document.fonts.load(f, sample); })); }catch(e){}
  }
  function supported(){
    return !!(window.VideoEncoder && window.VideoFrame && window.OfflineAudioContext);
  }

  // ------------------------------------------------------------ công thức: MathJax → ảnh SVG (thiếu MathJax → chữ Unicode)
  var GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', pi: 'π',
    rho: 'ρ', sigma: 'σ', tau: 'τ', varphi: 'φ', phi: 'φ', Phi: 'Φ', omega: 'ω', Omega: 'Ω', cdot: '·', times: '×', approx: '≈', leq: '≤', geq: '≥', neq: '≠',
    Rightarrow: '⇒', rightarrow: '→', to: '→', infty: '∞', circ: '°', pm: '±', sqrt: '√' };
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺' };
  var SUB = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };
  function texPlain(t){
    var s = String(t || '');
    for(var k = 0; k < 4; k++) s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '($1)/($2)');
    s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, '$1').replace(/\\left|\\right/g, '').replace(/\\[,;: !]/g, ' ')
      .replace(/\^\{([^{}]*)\}/g, function(_, x){ return x.split('').map(function(c){ return SUP[c] || c; }).join(''); })
      .replace(/\^(\S)/g, function(_, c){ return SUP[c] || '^' + c; })
      .replace(/_\{([^{}]*)\}/g, function(_, x){ return /^\d+$/.test(x) ? x.split('').map(function(c){ return SUB[c]; }).join('') : x; })
      .replace(/_(\d)/g, function(_, c){ return SUB[c]; }).replace(/_(\w)/g, '$1')
      .replace(/\\([A-Za-z]+)/g, function(_, n){ return GREEK[n] != null ? GREEK[n] : ''; }).replace(/[{}]/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }
  var mathCache = {}, mathOff = false;
  function mathKey(tex, display, color){ return (display ? 'D' : 'I') + color + '|' + tex; }
  async function prepMath(tex, display, color){
    var key = mathKey(tex, display, color);
    if(mathCache[key]) return mathCache[key];
    var out = { plain: texPlain(tex) };
    if(!mathOff){
      try{
        var MJ = await loadMathJax();
        var node = MJ.tex2svg(tex, { display: !!display });
        var svg = node.querySelector('svg');
        if(svg && !node.querySelector('[data-mjx-error]')){
          var wEx = parseFloat(svg.getAttribute('width')), hEx = parseFloat(svg.getAttribute('height'));
          var va = parseFloat(((svg.getAttribute('style') || '').match(/vertical-align:\s*(-?[\d.]+)ex/) || [0, 0])[1]) || 0;
          var PX = 36;   // độ phân giải ảnh: 1ex = 36 px (vẽ ra nhỏ hơn vẫn nét)
          svg.setAttribute('width', (wEx * PX).toFixed(1)); svg.setAttribute('height', (hEx * PX).toFixed(1));
          svg.removeAttribute('style'); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
          var txt = new XMLSerializer().serializeToString(svg).replace(/currentColor/g, color);
          var im = await svgToImg(txt);
          if(im && wEx > 0) out = { img: im, wEx: wEx, hEx: hEx, va: va, plain: out.plain };
        }
      }catch(e){ mathOff = true; console.warn('MathJax lỗi, công thức vẽ bằng chữ thường:', e); }
    }
    mathCache[key] = out;
    return out;
  }

  // ------------------------------------------------------------ chữ giàu định dạng: **đậm**, $công thức$, cụm tô sáng, xuống dòng
  function tokenize(text){
    var out = [], bold = false, hl = false;
    String(text || '').split(/(\$[^$]+\$)/g).forEach(function(part){
      if(/^\$[^$]+\$$/.test(part)){ out.push({ t: 'm', tex: part.slice(1, -1).trim(), b: bold, hl: hl }); return; }
      var buf = '';
      function flush(){
        if(!buf) return;
        buf.split(/( +)/).forEach(function(w){ if(!w) return; if(/^ +$/.test(w)) out.push({ t: 'sp', hl: hl }); else out.push({ t: 'w', s: w, b: bold, hl: hl }); });
        buf = '';
      }
      for(var i = 0; i < part.length; i++){
        var c = part[i];
        if(c === '*' && part[i + 1] === '*'){ flush(); bold = !bold; i++; continue; }
        if(c === HL_A){ flush(); hl = true; continue; }
        if(c === HL_B){ flush(); hl = false; continue; }
        if(c === '\n'){ flush(); out.push({ t: 'br' }); continue; }
        buf += c;
      }
      flush();
    });
    return out;
  }
  function richTexts(text){ return tokenize(text).filter(function(r){ return r.t === 'm'; }).map(function(r){ return r.tex; }); }
  async function prepRich(text, color){ var ts = richTexts(text); for(var i = 0; i < ts.length; i++) await prepMath(ts[i], false, color); }
  function font(F, bold, serif){ return (bold ? '700 ' : '400 ') + Math.round(F) + 'px ' + (serif ? SERIF : SANS); }
  // → { lines: [{ items: [{ x, w, r }], w, asc, desc }], h, lh }
  function layoutRich(ctx, text, maxW, F, o){
    o = o || {};
    var runs = tokenize(text), lines = [], cur = null, exPx = F * 0.46, color = o.color || C.ink2;
    function nl(){ cur = { items: [], w: 0, asc: F * 0.95, desc: F * 0.32 }; lines.push(cur); }
    nl();
    var pendSp = null;
    runs.forEach(function(r){
      if(r.t === 'br'){ nl(); pendSp = null; return; }
      if(r.t === 'sp'){ if(cur.items.length) pendSp = r; return; }
      var w, asc = 0, desc = 0, m = null;
      if(r.t === 'm'){
        m = mathCache[mathKey(r.tex, false, color)] || { plain: texPlain(r.tex) };
        if(m.img){ w = m.wEx * exPx; var bot = -m.va * exPx; desc = bot; asc = m.hEx * exPx - bot; }
        else { ctx.font = font(F, r.b, true); w = ctx.measureText(m.plain).width; }
      } else { ctx.font = font(F, r.b); w = ctx.measureText(r.s).width; }
      ctx.font = font(F, false);
      var spW = pendSp ? ctx.measureText(' ').width : 0;
      if(cur.items.length && cur.w + spW + w > maxW){ nl(); spW = 0; pendSp = null; }
      if(pendSp && spW) cur.items.push({ x: cur.w, w: spW, r: { t: 'sp', hl: pendSp.hl && r.hl } });
      cur.w += spW;
      cur.items.push({ x: cur.w, w: w, r: r, m: m });
      cur.w += w; cur.asc = Math.max(cur.asc, asc + F * 0.08); cur.desc = Math.max(cur.desc, desc + F * 0.08);
      pendSp = null;
    });
    var lh = 0; lines.forEach(function(l){ lh += l.asc + l.desc; });
    var gap = F * (o.lineGap != null ? o.lineGap : 0.18);
    return { lines: lines, h: lh + gap * Math.max(0, lines.length - 1), gap: gap, F: F, color: color };
  }
  // vẽ; o = { align: 'left'|'center', maxLines, color, hlAlpha, boldColor }
  function drawRich(ctx, lay, x, y, maxW, o){
    o = o || {};
    var F = lay.F, color = o.color || lay.color, yy = y, n = o.maxLines ? Math.min(o.maxLines, lay.lines.length) : lay.lines.length;
    for(var li = 0; li < n; li++){
      var line = lay.lines[li], base = yy + line.asc;
      var x0 = o.align === 'center' ? x + (maxW - line.w) / 2 : x;
      // nền tô sáng (gộp các ô liền nhau)
      if(o.hlAlpha > 0){
        ctx.save(); ctx.globalAlpha *= o.hlAlpha; ctx.fillStyle = C.mark;
        line.items.forEach(function(it){ if(it.r.hl) ctx.fillRect(x0 + it.x - 3, base - F * 0.92, it.w + 6, F * 1.22); });
        ctx.restore();
      }
      line.items.forEach(function(it){
        var r = it.r;
        if(r.t === 'sp') return;
        if(r.t === 'm'){
          var m = it.m || {};
          if(m.img){ var exPx = F * 0.46, hh = m.hEx * exPx, bot = base + (-m.va * exPx); ctx.drawImage(m.img, x0 + it.x, bot - hh, it.w, hh); }
          else { ctx.font = font(F, r.b, true); ctx.fillStyle = C.ink; ctx.fillText(m.plain || '', x0 + it.x, base); }
          return;
        }
        ctx.font = font(F, r.b); ctx.fillStyle = r.b ? (o.boldColor || C.ink) : color; ctx.fillText(r.s, x0 + it.x, base);
      });
      if(o.maxLines && li === n - 1 && lay.lines.length > n){ ctx.font = font(F, false); ctx.fillStyle = color; ctx.fillText('…', x0 + Math.min(line.w + 4, maxW - F * 0.6), base); }
      yy = base + line.desc + lay.gap;
    }
    return yy - lay.gap - y;
  }
  function linesH(lay, n){ var hh = 0, k = Math.min(n, lay.lines.length); for(var i = 0; i < k; i++) hh += lay.lines[i].asc + lay.lines[i].desc; return hh + lay.gap * Math.max(0, k - 1); }
  function rr(ctx, x, y, w, hh, r){ r = Math.min(r, w / 2, hh / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function card(ctx, x, y, w, hh, r, fill, stroke, lw){ rr(ctx, x, y, w, hh, r); ctx.fillStyle = fill; ctx.fill(); if(stroke){ ctx.lineWidth = lw || 2; ctx.strokeStyle = stroke; ctx.stroke(); } }

  // ------------------------------------------------------------ hình SVG: dựng dần (data-b) + hoạt hoạ SMIL tính theo thời gian t
  var measSvg = null, lenCache = {};
  function measureLen(el){
    var key = el.outerHTML;
    if(lenCache[key] != null) return lenCache[key];
    var L0 = 0;
    try{
      if(!measSvg){ measSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); measSvg.setAttribute('width', '0'); measSvg.setAttribute('height', '0'); measSvg.style.cssText = 'position:absolute;left:-9999px;top:0;'; document.body.appendChild(measSvg); }
      var c = document.createElementNS('http://www.w3.org/2000/svg', el.localName);
      Array.prototype.forEach.call(el.attributes, function(a){ c.setAttribute(a.name, a.value); });
      measSvg.appendChild(c); L0 = c.getTotalLength ? c.getTotalLength() : 0; measSvg.removeChild(c);
    }catch(e){ L0 = 0; }
    lenCache[key] = L0;
    return L0;
  }
  function pathPoint(d, p){
    try{
      if(!measSvg) measureLen(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
      var c = document.createElementNS('http://www.w3.org/2000/svg', 'path'); c.setAttribute('d', d); measSvg.appendChild(c);
      var len = c.getTotalLength(), a = c.getPointAtLength(clamp(p, 0, 1) * len), b = c.getPointAtLength(clamp(p + 0.002, 0, 1) * len);
      measSvg.removeChild(c);
      return { x: a.x, y: a.y, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
    }catch(e){ return null; }
  }
  function clock(v){ v = String(v || '').split(';')[0].trim(); if(!v) return 0; var m = v.match(/^(-?[\d.]+)\s*(ms|s|min)?$/); if(!m) return 0; var n = parseFloat(m[1]); return m[2] === 'ms' ? n / 1000 : (m[2] === 'min' ? n * 60 : n); }
  var NUM = /-?\d*\.?\d+(?:e[-+]?\d+)?/gi;
  function lerpVal(a, b, f){
    a = String(a); b = String(b);
    var na = a.match(NUM), nb = b.match(NUM);
    if(na && nb && na.length === nb.length && a.replace(NUM, '#') === b.replace(NUM, '#')){
      var k = 0; return a.replace(NUM, function(){ var x = parseFloat(na[k]) + (parseFloat(nb[k]) - parseFloat(na[k])) * f; k++; return String(Math.round(x * 1000) / 1000); });
    }
    var ca = hexRgb(a), cb = hexRgb(b);
    if(ca && cb) return 'rgb(' + [0, 1, 2].map(function(i){ return Math.round(ca[i] + (cb[i] - ca[i]) * f); }).join(',') + ')';
    return f < 0.5 ? a : b;
  }
  function hexRgb(s){ var m = String(s).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i); if(!m) return null; var x = m[1]; if(x.length === 3) x = x.replace(/./g, '$&$&'); var n = parseInt(x, 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  // giá trị của 1 phần tử hoạt hoạ tại thời điểm t; null = không tác động
  function animValue(a, t, base){
    var tag = a.localName.toLowerCase(), begin = clock(a.getAttribute('begin')), dur = clock(a.getAttribute('dur'));
    var rc = a.getAttribute('repeatCount'), fill = a.getAttribute('fill');
    var local = t - begin;
    if(local < 0) return null;
    if(tag === 'set'){ if(dur > 0 && local >= dur && fill !== 'freeze') return null; return { v: a.getAttribute('to'), p: 1 }; }
    if(!(dur > 0)) return null;
    var count = rc === 'indefinite' ? Infinity : (parseFloat(rc) || 1), active = dur * count, p;
    if(local >= active){ if(fill !== 'freeze') return null; p = 1; } else p = (local % dur) / dur;
    var vals = a.getAttribute('values');
    var list = vals ? vals.split(';').map(function(s){ return s.trim(); }).filter(function(s){ return s !== ''; }) : null;
    if(!list){
      var fr = a.getAttribute('from'), to = a.getAttribute('to'), by = a.getAttribute('by');
      if(fr != null && to != null) list = [fr, to];
      else if(to != null) list = [base == null ? to : base, to];
      else if(by != null){ var f0 = fr != null ? fr : (base || '0'); list = [f0, lerpVal(f0, String(parseFloat(f0) + parseFloat(by)), 1)]; }
    }
    if(tag === 'animatemotion') return { p: p, list: list };
    if(!list || !list.length) return null;
    if(list.length === 1) return { v: list[0], p: p };
    var mode = a.getAttribute('calcMode') || 'linear', kt = (a.getAttribute('keyTimes') || '').split(';').map(parseFloat).filter(function(x){ return !isNaN(x); });
    if(mode === 'discrete'){
      var n = list.length, idx = Math.min(n - 1, Math.floor(p * n));
      if(kt.length === n){ idx = 0; for(var j = 0; j < n; j++) if(p >= kt[j]) idx = j; }
      return { v: list[idx], p: p };
    }
    var m = list.length - 1, seg, f;
    if(kt.length === list.length){ seg = 0; for(var i = 0; i < m; i++) if(p >= kt[i]) seg = i; var span = (kt[seg + 1] - kt[seg]) || 1; f = clamp((p - kt[seg]) / span, 0, 1); }
    else { var x = p * m; seg = Math.min(m - 1, Math.floor(x)); f = x - seg; }
    return { v: lerpVal(list[seg], list[seg + 1], f), p: p };
  }
  function allEls(root){ return Array.prototype.slice.call(root.getElementsByTagName('*')); }
  function isAnim(el){ var n = el.localName.toLowerCase(); return n === 'animate' || n === 'animatetransform' || n === 'animatemotion' || n === 'set'; }
  // mẫu hình đã lọc (dùng lại cho mọi khung)
  function figModel(svgStr){
    var clean = FX().sanitizeSvg ? FX().sanitizeSvg(svgStr) : '';
    if(!clean) return null;
    var d = new DOMParser().parseFromString('<body>' + clean + '</body>', 'text/html'), root = d.body.firstElementChild;
    if(!root || root.localName.toLowerCase() !== 'svg') return null;
    var vb = String(root.getAttribute('viewBox') || '0 0 400 240').split(/[\s,]+/).map(Number);
    if(vb.length !== 4 || !(vb[2] > 0) || !(vb[3] > 0)) vb = [0, 0, 400, 240];
    var groups = allEls(root).filter(function(e){ return e.hasAttribute('data-b'); }), maxB = 1;
    groups.forEach(function(g){ maxB = Math.max(maxB, Number(g.getAttribute('data-b')) || 1); });
    return { root: root, vb: vb, hasAnim: allEls(root).some(isAnim), groups: groups.length, maxB: maxB, cache: {} };
  }
  // trạng thái: { t (giây tính từ lúc hình hiện), reveal: [giây tính từ lúc nhóm k hiện | null] }
  function bakeSvg(model, t, reveal, pxW, pxH){
    var root = model.root.cloneNode(true), els = allEls(root);
    function byId(id){ for(var i = 0; i < els.length; i++) if(els[i].getAttribute('id') === id) return els[i]; return null; }
    var baseTf = new Map();
    els.filter(isAnim).forEach(function(a){
      var tag = a.localName.toLowerCase(), href = a.getAttribute('href') || a.getAttribute('xlink:href');
      var tgt = href && href.charAt(0) === '#' ? byId(href.slice(1)) : a.parentNode;
      if(!tgt || !tgt.setAttribute) return;
      if(!baseTf.has(tgt)) baseTf.set(tgt, tgt.getAttribute('transform') || '');
      var attr = a.getAttribute('attributeName');
      if(tag === 'animatemotion'){
        var r = animValue(a, t, null); if(!r) return;
        var d = a.getAttribute('path');
        var mp = Array.prototype.filter.call(a.children || [], function(c){ return c.localName.toLowerCase() === 'mpath'; })[0];
        if(!d && mp){ var ref = byId(String(mp.getAttribute('href') || mp.getAttribute('xlink:href') || '').slice(1)); if(ref) d = ref.getAttribute('d'); }
        if(!d && r.list && r.list.length > 1) d = 'M' + r.list.join(' L');
        if(!d) return;
        var pt = pathPoint(d, r.p); if(!pt) return;
        var rot = a.getAttribute('rotate'), ang = rot === 'auto' ? pt.ang : (rot === 'auto-reverse' ? pt.ang + 180 : (parseFloat(rot) || 0));
        tgt.setAttribute('transform', 'translate(' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + ')' + (ang ? ' rotate(' + ang.toFixed(1) + ')' : '') + ' ' + baseTf.get(tgt));
        return;
      }
      if(tag === 'animatetransform'){
        var r2 = animValue(a, t, null); if(!r2) return;
        var tf = (a.getAttribute('type') || 'translate') + '(' + String(r2.v).replace(/,/g, ' ') + ')';
        tgt.setAttribute('transform', a.getAttribute('additive') === 'sum' ? (tgt.getAttribute('transform') || '') + ' ' + tf : tf);
        return;
      }
      if(!attr) return;
      var r3 = animValue(a, t, tgt.getAttribute(attr));
      if(r3 && r3.v != null) tgt.setAttribute(attr, r3.v);
    });
    els.filter(isAnim).forEach(function(a){ if(a.parentNode) a.parentNode.removeChild(a); });
    // dựng dần: nhóm chưa tới lượt ẩn; nhóm vừa hiện mờ dần vào + nét vẽ chạy
    function grow(scope, since){
      if(since == null || since >= 0.95) return;
      var e = ease(since / 0.9);
      allEls(scope).concat([scope]).forEach(function(el){
        var n = el.localName.toLowerCase();
        if(!/^(path|line|polyline|polygon|circle|ellipse|rect)$/.test(n)) return;
        var st = el.getAttribute('stroke'); if(!st || st === 'none' || el.getAttribute('stroke-dasharray') || (el.closest && el.closest('marker,defs'))) return;
        var L0 = measureLen(el); if(!(L0 > 2) || L0 > 5000) return;
        el.setAttribute('stroke-dasharray', L0.toFixed(1)); el.setAttribute('stroke-dashoffset', (L0 * (1 - e)).toFixed(1));
      });
    }
    var groups = allEls(root).filter(function(e){ return e.hasAttribute('data-b'); });
    if(!groups.length) grow(root, reveal[1]);
    groups.forEach(function(g){
      var k = Number(g.getAttribute('data-b')) || 1, since = reveal[k];
      var op0 = parseFloat(g.getAttribute('opacity')); if(isNaN(op0)) op0 = 1;
      if(since == null){ g.setAttribute('opacity', '0'); return; }
      g.setAttribute('opacity', String(op0 * ease(since / 0.5)));
      grow(g, since);
    });
    root.setAttribute('width', String(Math.round(pxW))); root.setAttribute('height', String(Math.round(pxH)));
    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return new XMLSerializer().serializeToString(root);
  }
  async function figImage(model, t, reveal, pxW, pxH){
    var moving = false; for(var k = 1; k <= model.maxB; k++) if(reveal[k] != null && reveal[k] < 0.95) moving = true;
    var key = reveal.map(function(x){ return x == null ? '-' : (x < 0.95 ? Math.floor(x * 30) : 'v'); }).join(',') + '|' + (model.hasAnim ? Math.floor(t * 15) : 's') + '|' + Math.round(pxW);
    var c = model.cache;
    if(c.key === key) return c.img;
    var im = await svgToImg(bakeSvg(model, model.hasAnim ? Math.floor(t * 15) / 15 : 0, reveal, pxW, pxH));
    if(!moving && !model.hasAnim){ c.key = key; c.img = im; } else { c.key = key; c.img = im; }
    return im;
  }

  // ------------------------------------------------------------ bố cục
  function layoutFor(fmt){
    var F = FORMATS[fmt], W = F.w, H = F.h;
    if(fmt === '16x9') return { W: W, H: H, land: true, M: 64, head: { y: 40, h: 84 },
      stem: { x: 64, y: 150, w: 720, h: H - 150 - 150 }, stage: { x: 812, y: 150, w: W - 812 - 64, h: 676 },
      cap: { x: 812, y: 844, w: W - 812 - 64, h: 150 }, chap: { x: 812, y: 1012, w: W - 812 - 64 }, foot: { y: H - 40, x: 64 + 360 }, F: { stem: 30, item: 34, title: 46, cap: 38 } };
    return { W: W, H: H, land: false, M: 64, head: { y: 56, h: 96 },
      stem: { x: 64, y: 196, w: W - 128, h: 0 }, stage: { x: 64, y: 0, w: W - 128, h: 0 },
      cap: { x: 64, y: 1488, w: W - 128, h: 170 }, chap: { x: 64, y: 1686, w: W - 128 }, foot: { y: 1792 }, F: { stem: 34, item: 38, title: 52, cap: 44 } };
  }

  // ------------------------------------------------------------ kế hoạch dựng 1 clip
  // job = { rec, q, audio (map giọng đã lưu), fmt, cta, wrongRate, examTitle }
  async function buildPlan(job){
    var Lg = L(); if(!Lg) throw new Error('Chưa nạp loigiai-dong.js');
    var rec = job.rec, q = job.q || {}, lay = layoutFor(job.fmt || '9x16'), W = lay.W, H = lay.H;
    var parsed = Lg.parse(rec.script), steps = parsed.steps, says = Lg.says(rec), scenes = parsed.scenes;
    if(!steps.length) throw new Error('Câu ' + rec.index + ' chưa có kịch bản.');
    await ensureFonts();
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    // ---- giọng: giải mã các đoạn MP3 đã lưu (khớp đúng chữ, như trình phát)
    var dec = new OfflineAudioContext(1, SR, SR), clips = {};
    for(var i = 0; i < says.length; i++){
      var c = job.audio && job.audio[i];
      if(!c || !c.b64 || normSay(c.text) !== normSay(says[i])) continue;
      try{ var buf = await dec.decodeAudioData(b64ToBytes(c.b64).buffer); clips[i] = { buf: buf, dur: buf.duration }; }catch(e){ console.warn('Không giải mã được giọng đoạn ' + i, e); }
    }
    // ---- thời gian từng đoạn
    var segs = [], t = 0;
    function words(s){ return String(s || '').split(/\s+/).filter(Boolean).length; }
    var c0 = clips[0], introD = c0 ? Math.max(2.6, c0.dur + 0.7) : 2.6;
    segs.push({ kind: 'intro', i: 0, t0: 0, t1: introD, sp: { t0: 0.3, dur: c0 ? c0.dur : 0 }, clip: c0 });
    t = introD;
    steps.forEach(function(st, k){
      var i = k + 1, cl = clips[i], it = st.upto ? scenes[st.scene].items[st.upto - 1] : null;
      var visual = it && (it.t === 'svg' || it.t === 'math' || it.t === '3d' || it.t === 'img');
      var spDur = cl ? cl.dur : (st.say ? Math.max(1.4, words(st.say) * 0.36) : 0);
      var d = spDur ? spDur + 0.5 + (cl && st.pause ? Math.min(st.pause, 1200) / 1000 : 0) : (visual ? 2.4 : (st.upto ? 1.4 : 1.2));
      if(it && it.t === 'trap' && !spDur) d = 0.8;
      var seg = { kind: 'step', i: i, st: st, it: it, t0: t, sp: { t0: t + 0.15, dur: spDur }, clip: cl };
      if(st.wait){ seg.cd = { t0: t + d, dur: 3 }; d += 3; }
      seg.t1 = t + d; t += d; segs.push(seg);
    });
    segs.push({ kind: 'end', i: steps.length + 1, t0: t, t1: t + 3.8, sp: { t0: t, dur: 0 } });
    t += 3.8;
    var plan = { job: job, rec: rec, q: q, lay: lay, W: W, H: H, cv: cv, ctx: ctx, parsed: parsed, segs: segs, total: t, clips: clips, nVoice: Object.keys(clips).length, nSay: says.filter(function(s){ return normSay(s); }).length };
    // mốc xuất hiện của từng mục (cảnh si, mục ii) và đầu mỗi cảnh
    plan.itemT = scenes.map(function(sc, si){ return sc.items.map(function(_, ii){ var s = segs[parsed.sceneStart[si] + ii + 1]; return s ? s.t0 : t; }); });
    plan.sceneT = scenes.map(function(sc, si){ var s = segs[parsed.sceneStart[si]]; return s ? s.t0 : t; });
    // cảnh "Giải" kết thúc → đánh dấu đáp án đúng
    var giai = -1; scenes.forEach(function(sc, si){ if(giai < 0 && /giải/i.test(sc.title || '') && !/đề/i.test(sc.title || '')) giai = si; });
    plan.revealT = giai >= 0 ? (scenes[giai].items.length ? plan.itemT[giai][scenes[giai].items.length - 1] : plan.sceneT[giai]) : segs[segs.length - 1].t0;
    // ---- tài nguyên
    plan.logo = await loadImg('/logo-mark.svg');
    var qImg = q.images && q.images[0] && q.images[0].url;
    plan.qImg = qImg ? await loadImg(qImg, true) : null;
    // công thức (inline trong đề/mục, display trong $$)
    var allText = [q.stem || '', q.groupPassage || ''].concat((q.options || []).map(function(o){ return o.text; })).concat((q.statements || []).map(function(o){ return o.text; }));
    for(var a = 0; a < allText.length; a++) await prepRich(Lg.cleanTex(allText[a]), C.ink2);
    for(var si = 0; si < scenes.length; si++){
      var sc = scenes[si];
      for(var ii = 0; ii < sc.items.length; ii++){
        var x = sc.items[ii];
        if(x.t === 'math'){ await prepMath(x.v, true, C.ink); }
        else if(x.t === 'svg'){ x._fig = figModel(x.v); }
        else if(x.t === '3d'){ x._sim = window.OPC_3D && window.OPC_3D.sim ? window.OPC_3D.sim(x.v) : null; }
        else if(x.t === 'img'){ x._img = await loadImg(x.v, true); }
        else if(x.v){ await prepRich(x.v, C.ink2); await prepRich(x.v, C.ink); if(x.hint) await prepRich(x.hint, C.ink2); }
      }
    }
    precomputeScenes(plan);
    precomputeCaps(plan);
    return plan;
  }

  // vùng đề / sân khấu theo bố cục
  function stemBox(plan, compact){
    var lay = plan.lay;
    if(lay.land) return lay.stem;
    return { x: lay.stem.x, y: lay.stem.y, w: lay.stem.w, h: compact ? plan.stemCompactH : plan.stemFullH };
  }
  function stageBox(plan, compact){
    var lay = plan.lay;
    if(lay.land) return lay.stage;
    var sb = stemBox(plan, compact), y = sb.y + sb.h + 24;
    return { x: lay.stage.x, y: y, w: lay.stage.w, h: lay.cap.y - 24 - y };
  }

  // ---- đề bài: chữ + phương án (2 kiểu: đầy đủ / gọn)
  function stemText(plan, hl){
    var Lg = L(), q = plan.q, src = Lg.cleanTex((q.groupPassage ? q.groupPassage + '\n' : '') + (q.stem || ''));
    if(hl && hl.length){
      src = src.split(/(\$[^$]+\$)/g).map(function(part){
        if(/^\$[^$]+\$$/.test(part)) return part;
        hl.forEach(function(p){ if(!p) return; var i = part.indexOf(p); if(i > -1) part = part.slice(0, i) + HL_A + p + HL_B + part.slice(i + p.length); });
        return part;
      }).join('');
    }
    return src;
  }
  function optList(plan){
    var q = plan.q;
    if(q.options && q.options.length) return q.options.map(function(o){ return { key: o.key, text: L().cleanTex(o.text), ok: o.key === q.correctKey }; });
    if(q.statements && q.statements.length) return q.statements.map(function(s){ return { key: s.key, text: L().cleanTex(s.text), tf: true, ok: !!s.isTrue }; });
    return [];
  }
  function measureStem(plan, compact, F){
    var ctx = plan.ctx, box = plan.lay.land ? plan.lay.stem : { w: plan.lay.stem.w }, pad = 30, innerW = box.w - pad * 2;
    var lay = layoutRich(ctx, stemText(plan, []), innerW, F, { color: C.ink2 });
    var maxLines = compact ? 3 : 99, textH = linesH(lay, maxLines);
    var opts = optList(plan), optH = 0, cols = 1, oF = compact ? F * 0.86 : F * 0.92, optLays = [];
    if(opts.length){
      var tf = !!opts[0].tf, long = opts.some(function(o){ return o.text.length > 34 || /\$/.test(o.text) && o.text.length > 24; });
      cols = (tf || (long && !compact) || plan.lay.land) ? 1 : 2;
      if(compact && !tf) cols = 2;
      var cw = (innerW - (cols - 1) * 14) / cols, keyW = oF * 1.5;
      optLays = opts.map(function(o){ return layoutRich(ctx, o.text, cw - keyW - 30 - (tf ? oF * 2.2 : 0), oF, { color: C.ink2 }); });
      var rows = Math.ceil(opts.length / cols);
      for(var r = 0; r < rows; r++){
        var rh = 0; for(var c = 0; c < cols; c++){ var lo = optLays[r * cols + c]; if(lo) rh = Math.max(rh, compact ? linesH(lo, 1) : lo.h); }
        optH += rh + 22 + (r ? 12 : 0);
      }
      optH += 20;
    } else if(plan.q.correctAnswer != null) optH = oF * 1.6 + 20;
    var imgH = 0;
    if(!compact && plan.qImg){ imgH = Math.min(plan.lay.land ? 300 : 280, plan.qImg.height * (innerW * 0.7) / plan.qImg.width) + 16; }
    return { lay: lay, F: F, pad: pad, innerW: innerW, textH: textH, maxLines: maxLines, opts: opts, optLays: optLays, cols: cols, oF: oF, optH: optH, imgH: imgH,
      h: pad * 2 + 34 + textH + imgH + optH };
  }
  function precomputeScenes(plan){
    var lay = plan.lay, ctx = plan.ctx;
    // đề: chọn cỡ chữ vừa khung
    var limitFull = lay.land ? lay.stem.h : 640, Fs = lay.F.stem, m;
    for(var F = Fs; F >= 22; F -= 2){ m = measureStem(plan, false, F); if(m.h <= limitFull) break; }
    plan.stemFull = m; plan.stemFullH = Math.min(m.h, limitFull);
    if(!lay.land){ plan.stemCompact = measureStem(plan, true, 28); plan.stemCompactH = plan.stemCompact.h; }
    // cảnh: chiều cao từng mục ở 2 trạng thái đề (đầy đủ ở cảnh 0, gọn từ cảnh 1 — dọc)
    plan.sceneLay = plan.parsed.scenes.map(function(sc, si){
      var compact = !lay.land && si > 0, sb = stageBox(plan, compact), pad = lay.land ? 34 : 36;
      var hasFig = sc.items.some(function(x){ return (x.t === 'svg' && x._fig) || (x.t === '3d' && x._sim); });
      var titleH = sc.title ? lay.F.title + 72 : 30;   // nhãn BƯỚC + tiêu đề + gạch vàng
      var fig = null, itemsX = sb.x + pad, itemsW = sb.w - pad * 2, itemsY = sb.y + pad + titleH;
      if(hasFig){
        if(lay.land){ var fw = Math.round(sb.w * 0.46); fig = { x: sb.x + sb.w - pad - fw, y: sb.y + pad + titleH, w: fw, h: Math.min(sb.h - pad * 2 - titleH, Math.round(fw * 0.66)) }; itemsW = sb.w - pad * 3 - fw; }
        else { var fh = Math.round(Math.min((sb.h - titleH) * 0.46, itemsW * 0.62)); fig = { x: itemsX, y: itemsY, w: itemsW, h: fh }; itemsY += fh + 22; }
      }
      var F = lay.F.item, y = 0, pos = [];
      sc.items.forEach(function(x){
        var hh = 0, info = {};
        if(x.t === 'svg' || x.t === '3d'){ pos.push({ y: y, h: 0, fig: true }); return; }
        if(x.t === 'math'){ var mm = mathCache[mathKey(x.v, true, C.ink)] || { plain: texPlain(x.v) }, ex = F * 0.46 * 1.3;
          if(mm.img){ var sc2 = Math.min(1, itemsW / (mm.wEx * ex)); info.mw = mm.wEx * ex * sc2; info.mh = mm.hEx * ex * sc2; hh = info.mh + 18; }
          else hh = F * 1.6; info.m = mm; }
        else if(x.t === 'img'){ if(x._img){ info.ih = Math.min(260, x._img.height * Math.min(1, itemsW / x._img.width)); hh = info.ih + 12; } }
        else if(x.t === 'trap'){ hh = F * 1.5; }
        else {
          var indent = x.t === 'li' ? F * 1.0 : ((x.t === 'note' || x.t === 'ask') ? 28 : 0), wInner = itemsW - indent - ((x.t === 'note' || x.t === 'ask') ? 28 : 0);
          info.lay0 = layoutRich(ctx, x.v, wInner, F, { color: C.ink2 }); info.lay1 = layoutRich(ctx, x.v, wInner, F, { color: C.ink });
          info.indent = indent; hh = info.lay0.h + ((x.t === 'note' || x.t === 'ask') ? 36 : 0);
        }
        pos.push({ y: y, h: hh, info: info }); if(hh) y += hh + Math.round(F * 0.55);
      });
      var avail = sb.y + sb.h - pad - itemsY;
      // cuộn: mục mới nhất luôn nằm trong khung
      var scroll = sc.items.map(function(x, ii){ var bot = 0; for(var j = 0; j <= ii; j++) if(pos[j] && pos[j].h) bot = pos[j].y + pos[j].h; return Math.max(0, bot - avail); });
      return { sb: sb, pad: pad, titleH: titleH, fig: fig, itemsX: itemsX, itemsW: itemsW, itemsY: itemsY, avail: avail, pos: pos, scroll: scroll, compact: compact };
    });
  }
  // phụ đề: chia lời đọc thành các đoạn ≤ 2 dòng, thời gian theo số ký tự
  function precomputeCaps(plan){
    var ctx = plan.ctx, lay = plan.lay, F = lay.F.cap, maxW = (lay.cap.w - 56) * 1.9;
    ctx.font = '600 ' + F + 'px ' + SANS;
    plan.segs.forEach(function(sg){
      var say = sg.kind === 'step' ? normSay(sg.st.say) : ''; sg.caps = [];
      if(!say || !sg.sp.dur) return;
      var ws = say.split(' '), parts = [], cur = '';
      ws.forEach(function(w){ var tt = cur ? cur + ' ' + w : w; if(cur && ctx.measureText(tt).width > maxW){ parts.push(cur); cur = w; } else cur = tt; if(/[.!?;:]$/.test(w) && ctx.measureText(cur).width > maxW * 0.55){ parts.push(cur); cur = ''; } });
      if(cur) parts.push(cur);
      var total = parts.reduce(function(s, p){ return s + p.length; }, 0) || 1, t = sg.sp.t0;
      parts.forEach(function(p){ var d = sg.sp.dur * p.length / total; sg.caps.push({ s: p, t0: t, t1: t + d }); t += d; });
    });
  }

  // ------------------------------------------------------------ vẽ 1 khung hình
  function segAt(plan, t){ var s = plan.segs; for(var i = s.length - 1; i >= 0; i--) if(t >= s[i].t0) return s[i]; return s[0]; }
  async function drawFrame(plan, t){
    var ctx = plan.ctx, lay = plan.lay, W = plan.W, H = plan.H, seg = segAt(plan, t);
    ctx.save(); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    drawHeader(plan, t, seg);
    if(seg.kind === 'intro') drawIntro(plan, t, seg);
    else if(seg.kind === 'end') drawEnd(plan, t, seg);
    else await drawStep(plan, t, seg);
    // chân: tên miền (luôn có — video lan ra ngoài vẫn dẫn về web)
    ctx.font = '600 ' + (lay.land ? 26 : 30) + 'px ' + SANS; ctx.fillStyle = C.muted; ctx.textAlign = 'center';
    ctx.fillText('faradayai.vn · Luyện thi Vật lí 12', (seg.kind === 'step' && lay.foot.x) ? lay.foot.x : W / 2, lay.foot.y); ctx.textAlign = 'left';
    ctx.restore();
  }
  function drawHeader(plan, t, seg){
    var ctx = plan.ctx, lay = plan.lay, y = lay.head.y, hh = lay.head.h, M = lay.M, s = hh * 0.78;
    if(plan.logo) ctx.drawImage(plan.logo, M, y + (hh - s) / 2, s, s);
    var x = M + s + 18, F = Math.round(hh * 0.44);
    ctx.font = '700 ' + F + 'px ' + SERIF; ctx.fillStyle = C.ink; ctx.textBaseline = 'middle';
    ctx.fillText('Faraday', x, y + hh * 0.38); var w = ctx.measureText('Faraday').width;
    ctx.fillStyle = C.bronze; ctx.fillText('AI', x + w + 2, y + hh * 0.38);
    ctx.font = '500 ' + Math.round(F * 0.56) + 'px ' + SANS; ctx.fillStyle = C.muted;
    var sub = String(plan.job.examTitle || plan.rec.examTitle || 'Lời giải động'); if(sub.length > 46) sub = sub.slice(0, 45) + '…';
    ctx.fillText(sub, x, y + hh * 0.8);
    // nhãn "Câu n"
    var lab = 'Câu ' + (plan.rec.index != null ? plan.rec.index : ''); ctx.font = '700 ' + Math.round(F * 0.8) + 'px ' + SANS;
    var lw = ctx.measureText(lab).width + 44, lx = plan.W - M - lw - (lay.land ? 0 : 0);
    card(ctx, lx, y + hh * 0.14, lw, hh * 0.72, hh * 0.36, C.ink); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(lab, lx + lw / 2, y + hh * 0.5); ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
  function drawIntro(plan, t, seg){
    var ctx = plan.ctx, W = plan.W, H = plan.H, lay = plan.lay, k = ease((t - seg.t0) / 0.6);
    var sc0 = plan.parsed.scenes[0], hook = sc0 && sc0.say ? sc0.say : '';
    ctx.save(); ctx.globalAlpha = k; ctx.translate(0, (1 - k) * 40);
    var cy = lay.land ? H * 0.42 : H * 0.36;
    ctx.textAlign = 'center';
    ctx.font = '800 ' + (lay.land ? 30 : 34) + 'px ' + SANS; ctx.fillStyle = C.bronze;
    ctx.fillText('L Ờ I   G I Ả I   Đ Ộ N G', W / 2, cy - (lay.land ? 150 : 210));
    ctx.font = '700 ' + (lay.land ? 150 : 190) + 'px ' + SERIF; ctx.fillStyle = C.ink;
    ctx.fillText('Câu ' + (plan.rec.index != null ? plan.rec.index : ''), W / 2, cy);
    ctx.fillStyle = C.gold; ctx.fillRect(W / 2 - 60, cy + 34, 120, 8);
    ctx.textAlign = 'left';
    if(plan.job.wrongRate != null){
      var pct = Math.round(plan.job.wrongRate * 100), txt = pct + '% học sinh lớp thầy làm sai câu này';
      ctx.font = '700 ' + (lay.land ? 34 : 40) + 'px ' + SANS; var tw = ctx.measureText(txt).width + 60;
      card(ctx, (W - tw) / 2, cy + 80, tw, lay.land ? 66 : 78, 39, C.badBg); ctx.fillStyle = C.bad; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, cy + 80 + (lay.land ? 45 : 53)); ctx.textAlign = 'left';
    }
    if(hook){
      var hw = lay.land ? 1300 : W - 160, hl = layoutRich(ctx, hook, hw, lay.land ? 44 : 50, { color: C.ink2 });
      drawRich(ctx, hl, (W - hw) / 2, cy + (plan.job.wrongRate != null ? 200 : 110), hw, { align: 'center', maxLines: 4 });
    }
    ctx.restore();
  }
  function drawEnd(plan, t, seg){
    var ctx = plan.ctx, W = plan.W, H = plan.H, lay = plan.lay, k = ease((t - seg.t0) / 0.6);
    ctx.save(); ctx.globalAlpha = k;
    var cy = lay.land ? H * 0.36 : H * 0.34;
    ctx.textAlign = 'center';
    ctx.font = '700 ' + (lay.land ? 70 : 78) + 'px ' + SERIF; ctx.fillStyle = C.ink;
    ctx.fillText('Giờ em làm lại câu này nhé!', W / 2, cy, W - 120);
    var s = lay.land ? 140 : 180; if(plan.logo) ctx.drawImage(plan.logo, (W - s) / 2, cy + 60, s, s);
    var cta = String(plan.job.cta || 'Luyện đề miễn phí tại faradayai.vn');
    var m = cta.match(/^(.*?)\s*((?:https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(?:\/\S*)?)\s*$/i);
    ctx.font = '500 ' + (lay.land ? 40 : 46) + 'px ' + SANS; ctx.fillStyle = C.ink2;
    ctx.fillText(m ? m[1] : cta, W / 2, cy + s + 140, W - 120);
    if(m){
      ctx.font = '800 ' + (lay.land ? 84 : 96) + 'px ' + SANS; var tw = ctx.measureText(m[2]).width + 90, bh = lay.land ? 128 : 150, by = cy + s + 190;
      card(ctx, (W - tw) / 2, by, tw, bh, bh / 2, C.ink); ctx.fillStyle = '#F3E3B8'; ctx.fillText(m[2], W / 2, by + bh * 0.68);
    }
    ctx.font = '500 ' + (lay.land ? 32 : 36) + 'px ' + SANS; ctx.fillStyle = C.muted;
    ctx.fillText('Theo dõi để xem lời giải các câu tiếp theo', W / 2, cy + s + (lay.land ? 400 : 460));
    ctx.textAlign = 'left'; ctx.restore();
  }
  function hlUpTo(plan, si){ var out = []; plan.parsed.scenes.forEach(function(sc, i){ if(i <= si) out = out.concat(sc.hl); }); return out; }
  function hlSince(plan, si, t){ // tô sáng mới của cảnh hiện tại mờ dần vào
    var sc = plan.parsed.scenes[si]; if(!sc || !sc.hl.length) return 1;
    return ease((t - plan.sceneT[si]) / 0.6);
  }
  function drawStem(plan, t, si, compact){
    var ctx = plan.ctx, box = stemBox(plan, compact), m = compact ? plan.stemCompact : plan.stemFull;
    var revealed = t >= plan.revealT + 0.2, rk = ease((t - plan.revealT - 0.2) / 0.5);
    card(ctx, box.x, box.y, box.w, box.h, 26, '#fff', C.line, 2);
    ctx.save(); rr(ctx, box.x, box.y, box.w, box.h, 26); ctx.clip();
    var x = box.x + m.pad, y = box.y + m.pad;
    ctx.font = '700 22px ' + SANS; ctx.fillStyle = C.bronze; ctx.fillText('ĐỀ BÀI', x, y + 18); y += 34;
    var hl = hlUpTo(plan, si), ck = si + '|' + (compact ? 1 : 0), cache = plan._stemLay || (plan._stemLay = {});
    var lay = cache[ck] || (cache[ck] = layoutRich(ctx, stemText(plan, hl), m.innerW, m.F, { color: C.ink2 }));
    // tô sáng: cụm của cảnh trước hiện ngay; cụm mới của cảnh này mờ dần vào (gần đúng: cả lớp tô sáng theo cảnh mới)
    var alpha = (plan.parsed.scenes[si] && plan.parsed.scenes[si].hl.length) ? hlSince(plan, si, t) : 1;
    drawRich(ctx, lay, x, y, m.innerW, { maxLines: m.maxLines, hlAlpha: alpha });
    y += linesH(lay, m.maxLines) + 16;
    if(m.imgH && plan.qImg){ var iw = Math.min(m.innerW * 0.7, plan.qImg.width * (m.imgH - 16) / plan.qImg.height); ctx.drawImage(plan.qImg, x + (m.innerW - iw) / 2, y, iw, m.imgH - 16); y += m.imgH; }
    if(m.opts.length){
      var cols = m.cols, cw = (m.innerW - (cols - 1) * 14) / cols, rows = Math.ceil(m.opts.length / cols), oF = m.oF;
      for(var r = 0; r < rows; r++){
        var rh = 0; for(var c = 0; c < cols; c++){ var lo = m.optLays[r * cols + c]; if(lo) rh = Math.max(rh, compact ? linesH(lo, 1) : lo.h); }
        rh += 22;
        for(var c2 = 0; c2 < cols; c2++){
          var oi = r * cols + c2, o = m.opts[oi]; if(!o) continue;
          var ox = x + c2 * (cw + 14), good = revealed && o.ok && !o.tf;
          var fill = good ? lerpCol('#ffffff', C.okBg, rk) : '#fff', stroke = good ? C.ok : C.line;
          card(ctx, ox, y, cw, rh, 14, fill, stroke, good ? 3 : 2);
          var kx = ox + 12 + oF * 0.7, ky = y + rh / 2;
          ctx.beginPath(); ctx.arc(kx, ky, oF * 0.68, 0, Math.PI * 2); ctx.fillStyle = good ? C.ok : C.note; ctx.fill();
          ctx.font = '700 ' + Math.round(oF * 0.8) + 'px ' + SANS; ctx.fillStyle = good ? '#fff' : C.bronze; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(o.key).toUpperCase(), kx, ky + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          var lo2 = m.optLays[oi], tx = ox + 24 + oF * 1.5;
          drawRich(ctx, lo2, tx, y + 11, cw - (tx - ox) - 12 - (o.tf ? oF * 2.2 : 0), { maxLines: compact ? 1 : 99 });
          if(o.tf && revealed){ ctx.save(); ctx.globalAlpha *= rk; var tag = o.ok ? 'Đúng' : 'Sai'; ctx.font = '700 ' + Math.round(oF * 0.8) + 'px ' + SANS; var tw = ctx.measureText(tag).width + 24;
            card(ctx, ox + cw - tw - 10, ky - oF * 0.6, tw, oF * 1.2, oF * 0.6, o.ok ? C.okBg : C.badBg); ctx.fillStyle = o.ok ? C.ok : C.bad; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tag, ox + cw - tw / 2 - 10, ky + 1); ctx.restore(); }
        }
        y += rh + 12;
      }
    } else if(plan.q.correctAnswer != null){
      var oF2 = m.oF; ctx.font = '700 ' + oF2 + 'px ' + SANS; ctx.fillStyle = revealed ? C.ok : C.muted;
      ctx.fillText('Đáp số: ' + (revealed ? String(plan.q.correctAnswer) : '?'), x, y + oF2);
    }
    ctx.restore();
  }
  function lerpCol(a, b, f){ var ca = hexRgb(a), cb = hexRgb(b); return 'rgb(' + [0, 1, 2].map(function(i){ return Math.round(ca[i] + (cb[i] - ca[i]) * clamp(f, 0, 1)); }).join(',') + ')'; }
  async function drawStep(plan, t, seg){
    var ctx = plan.ctx, lay = plan.lay, st = seg.st, si = st.scene, sc = plan.parsed.scenes[si], SL = plan.sceneLay[si], upto = st.upto;
    var sceneK = ease((t - plan.sceneT[si]) / 0.35);
    drawStem(plan, t, si, SL.compact);
    // sân khấu
    var sb = SL.sb;
    card(ctx, sb.x, sb.y, sb.w, sb.h, 30, C.card, C.line, 2);
    ctx.save(); rr(ctx, sb.x, sb.y, sb.w, sb.h, 30); ctx.clip();
    ctx.globalAlpha = sceneK;
    var x = sb.x + SL.pad, y = sb.y + SL.pad;
    ctx.font = '700 20px ' + SANS; ctx.fillStyle = C.bronze;
    ctx.fillText(('BƯỚC ' + (si + 1) + ' / ' + plan.parsed.scenes.length).split('').join(' '), x, y + 12);
    if(sc.title){
      ctx.font = '700 ' + lay.F.title + 'px ' + SERIF; ctx.fillStyle = C.ink; ctx.fillText(sc.title, x, y + 24 + lay.F.title, sb.w - SL.pad * 2);
      ctx.fillStyle = C.gold; rr(ctx, x, y + 24 + lay.F.title + 16, 96, 7, 4); ctx.fill();
    }
    // hình
    if(SL.fig){
      var figItem = null, figIdx = -1;
      sc.items.forEach(function(it, ii){ if(ii < upto && ((it.t === 'svg' && it._fig) || (it.t === '3d' && it._sim))){ figItem = it; figIdx = ii; } });
      var fb = SL.fig;
      if(figItem){
        var appear = plan.itemT[si][figIdx], fk = ease((t - appear) / 0.45);
        ctx.save(); ctx.globalAlpha *= fk;
        card(ctx, fb.x, fb.y, fb.w, fb.h, 20, '#FFFDF8', '#EFE9DC', 2);
        var pad = 14, aw = fb.w - pad * 2, ah = fb.h - pad * 2;
        if(figItem.t === 'svg'){
          var md = figItem._fig, sc2 = Math.min(aw / md.vb[2], ah / md.vb[3]), pw = md.vb[2] * sc2, ph = md.vb[3] * sc2;
          var reveal = [];
          for(var k = 1; k <= md.maxB; k++){ var at = groupRevealT(plan, si, figIdx, k); reveal[k] = (at != null && t >= at) ? t - at : null; }
          var im = await figImage(md, t - appear, reveal, pw * 1.5, ph * 1.5);
          if(im) ctx.drawImage(im, fb.x + pad + (aw - pw) / 2, fb.y + pad + (ah - ph) / 2, pw, ph);
        } else {
          var c3 = figItem._cv || (figItem._cv = document.createElement('canvas'));
          if(c3.width !== Math.round(aw) || c3.height !== Math.round(ah)){ c3.width = Math.round(aw); c3.height = Math.round(ah); }
          try{ figItem._sim.draw(c3.getContext('2d'), c3.width, c3.height, Math.max(0, t - appear)); }catch(e){}
          ctx.drawImage(c3, fb.x + pad, fb.y + pad);
          if(figItem._sim.note){ ctx.font = '500 24px ' + SANS; ctx.fillStyle = C.muted; ctx.textAlign = 'center'; ctx.fillText(figItem._sim.note, fb.x + fb.w / 2, fb.y + 36, fb.w - 40); ctx.textAlign = 'left'; }
        }
        ctx.restore();
      }
    }
    // các mục (cuộn mượt khi dài)
    var prevScroll = upto >= 2 ? SL.scroll[upto - 2] : 0, curScroll = upto >= 1 ? SL.scroll[upto - 1] : 0;
    var scroll = prevScroll + (curScroll - prevScroll) * ease((t - seg.t0) / 0.45);
    ctx.save();
    ctx.beginPath(); ctx.rect(sb.x, SL.itemsY - 6, sb.w, SL.avail + 12); ctx.clip();
    var F = lay.F.item;
    sc.items.forEach(function(it, ii){
      if(ii >= upto) return;
      var p = SL.pos[ii]; if(!p || !p.h) return;
      var at = plan.itemT[si][ii], k = ease((t - at) / 0.45), cur = ii === upto - 1;
      var iy = SL.itemsY + p.y - scroll + (1 - k) * 24, ix = SL.itemsX, iw = SL.itemsW, info = p.info;
      if(iy > SL.itemsY + SL.avail + 10 || iy + p.h < SL.itemsY - 10) return;
      ctx.save(); ctx.globalAlpha *= k;
      if(it.t === 'math'){
        var mm = info.m;
        if(mm.img) ctx.drawImage(mm.img, ix + (iw - info.mw) / 2, iy + 6, info.mw, info.mh);
        else { ctx.font = '400 ' + Math.round(F * 1.2) + 'px ' + SERIF; ctx.fillStyle = C.ink; ctx.textAlign = 'center'; ctx.fillText(mm.plain, ix + iw / 2, iy + F * 1.15, iw); ctx.textAlign = 'left'; }
      } else if(it.t === 'img'){
        if(it._img){ var w2 = it._img.width * info.ih / it._img.height; ctx.drawImage(it._img, ix + (iw - w2) / 2, iy, w2, info.ih); }
      } else if(it.t === 'trap'){
        var lab = it.key ? ('Nếu em chọn ' + String(it.key).toUpperCase()) : 'Lỗi hay gặp'; ctx.font = '700 ' + Math.round(F * 0.82) + 'px ' + SANS;
        var tw = ctx.measureText(lab).width + 40; card(ctx, ix, iy, tw, F * 1.3, F * 0.65, C.badBg); ctx.fillStyle = C.bad; ctx.textBaseline = 'middle'; ctx.fillText(lab, ix + 20, iy + F * 0.66); ctx.textBaseline = 'alphabetic';
      } else {
        var lo = cur ? info.lay1 : info.lay0, bx = ix + info.indent;
        if(it.t === 'note' || it.t === 'ask'){ card(ctx, ix, iy, iw, p.h, 18, it.t === 'note' ? C.note : C.ask); bx = ix + 28; }
        if(it.t === 'li'){ ctx.beginPath(); ctx.arc(ix + F * 0.32, iy + lo.lines[0].asc - F * 0.32, F * 0.19, 0, Math.PI * 2); ctx.fillStyle = C.gold; ctx.fill(); }
        drawRich(ctx, lo, bx, iy + ((it.t === 'note' || it.t === 'ask') ? 18 : 0), iw - (bx - ix) - ((it.t === 'note' || it.t === 'ask') ? 28 : 0), { color: cur ? C.ink : C.ink2 });
      }
      ctx.restore();
    });
    ctx.restore();
    // đếm ngược "em tự tính thử"
    if(seg.cd && t >= seg.cd.t0){
      var e = t - seg.cd.t0, left = Math.max(1, Math.ceil(seg.cd.dur - e)), pk = ease(e / 0.3);
      var bw = sb.w - 2 * SL.pad, bh = lay.land ? 150 : 170, bx2 = sb.x + SL.pad, by2 = sb.y + sb.h - SL.pad - bh;
      ctx.save(); ctx.globalAlpha = pk;
      card(ctx, bx2, by2, bw, bh, 26, C.ink);
      var cx = bx2 + 40 + bh * 0.34, cy = by2 + bh / 2, r = bh * 0.32;
      ctx.lineWidth = 10; ctx.strokeStyle = '#3A3C42'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = C.gold; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - clamp(e / seg.cd.dur, 0, 1))); ctx.stroke();
      ctx.font = '800 ' + Math.round(r * 1.1) + 'px ' + SANS; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(left), cx, cy + 2);
      ctx.textAlign = 'left';
      ctx.font = '700 ' + (lay.land ? 38 : 42) + 'px ' + SANS; ctx.fillStyle = '#F3E3B8'; ctx.fillText('Dừng video, em tự tính thử!', cx + r + 36, cy - 22, bw - (cx + r + 36 - bx2) - 20);
      ctx.font = '500 ' + (lay.land ? 28 : 30) + 'px ' + SANS; ctx.fillStyle = '#D9D4C7'; ctx.fillText('Bấm giữ màn hình để tạm dừng', cx + r + 36, cy + 30, bw - (cx + r + 36 - bx2) - 20);
      ctx.textBaseline = 'alphabetic'; ctx.restore();
    }
    ctx.restore();
    drawCaption(plan, t, seg);
    drawChapters(plan, t, si);
  }
  // nhóm k của hình (mục figIdx) hiện lúc nào: k=1 cùng hình; k ≥ 2 khi dòng thứ k−1 sau hình hiện; quá số dòng → dòng cuối cảnh
  function groupRevealT(plan, si, figIdx, k){
    var sc = plan.parsed.scenes[si], times = plan.itemT[si];
    if(k <= 1) return times[figIdx];
    var after = []; for(var j = figIdx + 1; j < sc.items.length; j++) if(sc.items[j].t !== 'svg' && sc.items[j].t !== '3d') after.push(j);
    if(!after.length) return times[figIdx];
    return times[after[Math.min(k - 2, after.length - 1)]];
  }
  function drawCaption(plan, t, seg){
    if(!seg.caps || !seg.caps.length || (seg.cd && t >= seg.cd.t0 - 0.05)) return;
    var cap = null; for(var i = 0; i < seg.caps.length; i++) if(t >= seg.caps[i].t0) cap = seg.caps[i];
    if(!cap) return;
    var ctx = plan.ctx, lay = plan.lay, box = lay.cap, F = lay.F.cap;
    var lo = layoutRich(ctx, cap.s, box.w - 56, F, { color: '#fff' });
    var n = Math.min(2, lo.lines.length), hh = linesH(lo, n) + 40, y = box.y + Math.max(0, (box.h - hh) / 2);
    ctx.save(); ctx.globalAlpha = 0.94; card(ctx, box.x, y, box.w, hh, 24, C.ink); ctx.globalAlpha = 1;
    ctx.font = '600 ' + F + 'px ' + SANS; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    var yy = y + 20;
    for(var li = 0; li < n; li++){ var l = lo.lines[li], txt = l.items.map(function(it){ return it.r.t === 'sp' ? ' ' : (it.r.s || (it.m && it.m.plain) || ''); }).join(''); yy += l.asc; ctx.fillText(txt, box.x + box.w / 2, yy, box.w - 40); yy += l.desc + lo.gap; }
    ctx.restore();
  }
  function drawChapters(plan, t, curSi){
    var ctx = plan.ctx, lay = plan.lay, box = lay.chap, scs = plan.parsed.scenes, n = scs.length, gap = 10, w = (box.w - gap * (n - 1)) / n;
    scs.forEach(function(sc, si){
      var a = plan.sceneT[si], b = si + 1 < n ? plan.sceneT[si + 1] : plan.segs[plan.segs.length - 1].t0, pct = clamp((t - a) / Math.max(0.1, b - a), 0, 1);
      var x = box.x + si * (w + gap);
      card(ctx, x, box.y, w, 10, 5, C.line); if(pct > 0){ rr(ctx, x, box.y, Math.max(10, w * pct), 10, 5); ctx.fillStyle = C.gold; ctx.fill(); }
      ctx.font = (si === curSi ? '700 ' : '500 ') + (lay.land ? 22 : 24) + 'px ' + SANS; ctx.fillStyle = si === curSi ? C.ink : C.muted;
      ctx.fillText(shortTitle(sc.title) || ('Phần ' + (si + 1)), x, box.y + 44, w);
    });
  }

  // ------------------------------------------------------------ âm thanh + mã hoá MP4
  async function renderAudio(plan){
    var n = Math.ceil(plan.total * SR), oac = new OfflineAudioContext(1, n, SR), any = false;
    plan.segs.forEach(function(sg){ if(sg.clip){ var s = oac.createBufferSource(); s.buffer = sg.clip.buf; s.connect(oac.destination); s.start(sg.sp.t0); any = true; } });
    var buf = await oac.startRendering(), d = buf.getChannelData(0), peak = 0;
    for(var i = 0; i < d.length; i += 4){ var a = Math.abs(d[i]); if(a > peak) peak = a; }
    if(peak > 0.02 && peak < 0.8){ var g = Math.min(2.5, 0.89 / peak); for(var j = 0; j < d.length; j++) d[j] *= g; }
    return { pcm: d, any: any };
  }
  async function pickVideoCodec(W, H){
    var list = ['avc1.640028', 'avc1.4d0028', 'avc1.640032', 'avc1.42e028'];
    for(var i = 0; i < list.length; i++){
      var cfg = { codec: list[i], width: W, height: H, bitrate: 6000000, framerate: FPS, avc: { format: 'avc' } };
      try{ var r = await VideoEncoder.isConfigSupported(cfg); if(r && r.supported) return cfg; }catch(e){}
    }
    return null;
  }
  async function pickAudioCodec(){
    if(!window.AudioEncoder || !window.AudioData) return null;
    var list = [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }];
    for(var i = 0; i < list.length; i++){
      var cfg = { codec: list[i].codec, sampleRate: SR, numberOfChannels: 1, bitrate: 128000 };
      try{ var r = await AudioEncoder.isConfigSupported(cfg); if(r && r.supported) return { cfg: cfg, mux: list[i].mux }; }catch(e){}
    }
    return null;
  }
  // cb = { progress(pct, phase), frame(canvas), stopped() → true để dừng }
  async function encode(plan, cb){
    cb = cb || {};
    if(!supported()) throw new Error('Trình duyệt này chưa xuất được MP4. Thầy dùng Chrome, Cốc Cốc hoặc Edge bản mới trên máy tính.');
    var Mux = await loadMuxer(), W = plan.W, H = plan.H;
    var vcfg = await pickVideoCodec(W, H); if(!vcfg) throw new Error('Máy này không mã hoá được H.264 cỡ ' + W + '×' + H + '.');
    var audio = await renderAudio(plan), acod = audio.any ? await pickAudioCodec() : null;
    if(audio.any && !acod) throw new Error('Trình duyệt không mã hoá được âm thanh. Thầy dùng Chrome hoặc Edge bản mới trên máy tính.');
    var target = new Mux.ArrayBufferTarget();
    var muxer = new Mux.Muxer({ target: target, video: { codec: 'avc', width: W, height: H, frameRate: FPS },
      audio: acod ? { codec: acod.mux, numberOfChannels: 1, sampleRate: SR } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    var failed = null;
    var ve = new VideoEncoder({ output: function(chunk, meta){ muxer.addVideoChunk(chunk, meta); }, error: function(e){ failed = e; } });
    ve.configure(vcfg);
    if(acod){
      var ae = new AudioEncoder({ output: function(chunk, meta){ muxer.addAudioChunk(chunk, meta); }, error: function(e){ failed = e; } });
      ae.configure(acod.cfg);
      var N = audio.pcm.length, STEP = 4800;
      for(var off = 0; off < N; off += STEP){
        var n = Math.min(STEP, N - off), ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: n, numberOfChannels: 1, timestamp: Math.round(off / SR * 1e6), data: audio.pcm.slice(off, off + n) });
        ae.encode(ad); ad.close();
      }
      await ae.flush(); ae.close();
    }
    var nF = Math.ceil(plan.total * FPS), dur = Math.round(1e6 / FPS), lastYield = performance.now();
    for(var f = 0; f < nF; f++){
      if(failed) throw failed;
      if(cb.stopped && cb.stopped()){ try{ ve.close(); }catch(e){} throw new Error('Đã dừng.'); }
      var t = f / FPS;
      await drawFrame(plan, t);
      var vf = new VideoFrame(plan.cv, { timestamp: Math.round(t * 1e6), duration: dur });
      ve.encode(vf, { keyFrame: f % (FPS * 2) === 0 }); vf.close();
      while(ve.encodeQueueSize > 6) await sleep(2);
      if(performance.now() - lastYield > 120){ lastYield = performance.now(); if(cb.progress) cb.progress(f / nF, 'frames'); if(cb.frame) cb.frame(plan.cv); await sleep(0); }
    }
    await ve.flush(); ve.close();
    if(failed) throw failed;
    muxer.finalize();
    return { blob: new Blob([target.buffer], { type: 'video/mp4' }), audio: acod ? acod.mux : 'none' };
  }

  // ------------------------------------------------------------ đăng mạng xã hội: chú thích + hashtag
  function postText(examTitle, rec, opt){
    opt = opt || {};
    var sc0 = L() ? L().parse(rec.script).scenes[0] : null, hook = sc0 && sc0.say ? sc0.say : '';
    return [
      'Câu ' + (rec.index != null ? rec.index : '') + ' · ' + (examTitle || rec.examTitle || 'Vật lí 12') + (hook ? ' — ' + hook : ''),
      'Luyện đề Vật lí 12 miễn phí, có lời giải từng bước: faradayai.vn',
      '#vatly12 #onthithpt #thpt2027 #luyende #faradayai #hocvatly'
    ].join('\n');
  }
  async function render(job, cb){
    var plan = await buildPlan(job);
    if(cb && cb.plan) cb.plan(plan);
    var r = await encode(plan, cb);
    var name = 'FaradayAI_' + slug(job.examTitle || job.rec.examTitle) + '_Cau' + job.rec.index + '_' + (job.fmt || '9x16') + '.mp4';
    return { blob: r.blob, name: name, sec: plan.total, mb: r.blob.size / 1048576, audio: r.audio, nVoice: plan.nVoice, nSay: plan.nSay,
      text: postText(job.examTitle, job.rec) };
  }

  // ------------------------------------------------------------ kiểm tra kịch bản (không tốn API)
  function numsOf(s){ return (String(s || '').replace(/\$[^$]*\$/g, function(m){ return m; }).match(/-?\d+(?:[.,]\d+)?/g) || []).map(function(x){ return x.replace(',', '.'); }); }
  function lint(script, q){
    var out = [], Lg = L(); if(!Lg) return out;
    var p = Lg.parse(script), scs = p.scenes;
    if(!String(script || '').trim()) return out;
    if(!scs.length || !scs[0].title){ out.push({ lv: 'err', t: 'Chưa có cảnh nào bắt đầu bằng "# Tiêu đề".' }); return out; }
    if(scs.length !== 5) out.push({ lv: 'info', t: 'Có ' + scs.length + ' cảnh (khung chuẩn là 5: Đọc đề · Chọn định luật · Giải · Bẫy · Mẹo nhớ).' });
    var nSvg = 0, mathNoSay = 0;
    scs.forEach(function(sc){ sc.items.forEach(function(it){ if(it.t === 'svg') nSvg++; if(it.t === 'math' && !it.say) mathNoSay++; }); });
    if(!nSvg) out.push({ lv: 'warn', t: 'Chưa có hình minh hoạ — video sẽ kém sinh động. Bấm "AI vẽ lại".' });
    if(mathNoSay) out.push({ lv: 'warn', t: mathNoSay + ' công thức chưa có lời đọc "> …" ngay sau — clip sẽ im lặng ở đó.' });
    if(q){
      var correct = null, keyC = null;
      if(q.type === 'shortans') correct = String(q.shortans || '');
      else if(q.type !== 'choiceTF'){ var c = (q.options || []).filter(function(o){ return o.isTrue; })[0]; if(c){ correct = c.text; keyC = String(c.key).toUpperCase(); } }
      if(correct){
        var ns = numsOf(correct), flat = String(script).replace(/\{,\}/g, ',').replace(/,/g, '.');
        if(ns.length && !ns.some(function(n){ return flat.indexOf(n) > -1; })) out.push({ lv: 'warn', t: 'Chưa thấy đáp số đúng (' + ns.slice(0, 2).join('; ').replace(/\./g, ',') + ') trong kịch bản — soát lại cảnh Giải.' });
      }
      if(keyC && p.traps[keyC] != null) out.push({ lv: 'err', t: 'Có đoạn [bẫy ' + keyC + '] nhưng ' + keyC + ' là đáp án ĐÚNG.' });
    }
    var sec = Lg.estimateSec(script);
    if(sec > 150) out.push({ lv: 'info', t: 'Clip khoảng ' + fmtTime(sec) + ' — TikTok/Shorts nên dưới 90 giây (bớt đoạn [bẫy] ít người chọn).' });
    return out;
  }

  // ------------------------------------------------------------ giọng: tạo các đoạn còn thiếu trước khi xuất
  async function ensureVoice(rec, pref, onStep){
    var Vv = V(), Lg = L(); if(!Vv || !O() || !O().loiGiai) return null;
    var says = Lg.says(rec), have = {};
    try{ have = await O().loiGiai.loadAudio(rec.qid); }catch(e){}
    var todo = [];
    says.forEach(function(t, i){ if(!normSay(t)) return; var c = have[i]; if(!c || normSay(c.text) !== normSay(t)) todo.push(i); });
    for(var k = 0; k < todo.length; k++){
      if(onStep) onStep(k + 1, todo.length);
      var i = todo[k], clip = null, tries = 0;
      while(!clip){
        try{ clip = await Vv.ttsClip(says[i], pref); }
        catch(e){ tries++; var lim = /giới hạn/.test(e.message); if((lim ? tries >= 10 : tries >= 3) || /GEMINI_API_KEY|không hỗ trợ|404/.test(e.message)) throw e; await sleep(lim ? 30000 : 2500); }
      }
      await O().loiGiai.saveAudio(rec.qid, i, clip); have[i] = clip;
    }
    var audio = { voice: pref.voice, n: says.length, at: new Date().toISOString() };
    if(todo.length){ await O().loiGiai.save(rec.qid, { audio: audio }); if(Lg.clearAudioCache) Lg.clearAudioCache(); }
    return { map: have, audio: todo.length ? audio : null, made: todo.length };
  }

  // ------------------------------------------------------------ hộp thoại xuất (admin)
  var CSS = [
    '.lgv-ov{position:fixed;inset:0;z-index:4300;background:rgba(21,23,28,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Be Vietnam Pro",system-ui,sans-serif;}',
    '.lgv{width:min(980px,100%);max-height:100%;overflow:auto;background:#FAF8F3;color:#15171C;border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.35);display:flex;flex-direction:column;}',
    '.lgv-hd{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 22px 8px;} .lgv-hd h3{margin:0;font-family:Literata,Georgia,serif;font-size:24px;}',
    '.lgv-bd{display:flex;flex-wrap:wrap;gap:18px;padding:8px 22px 22px;}',
    '.lgv-col{flex:1 1 320px;min-width:0;display:flex;flex-direction:column;gap:14px;}',
    '.lgv-pv{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:8px;margin:0 auto;}',
    '.lgv-pv canvas{background:#FAF8F3;border:1px solid #E4DFD3;border-radius:14px;display:block;}',
    '.lgv-grp{background:#fff;border:1px solid #E4DFD3;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;}',
    '.lgv-grp > b{font-size:14px;}',
    '.lgv-seg{display:flex;gap:8px;flex-wrap:wrap;} .lgv-seg button{flex:1 1 140px;min-height:52px;border:1px solid #E4DFD3;background:#fff;border-radius:12px;font:inherit;font-size:14px;font-weight:600;color:#15171C;cursor:pointer;text-align:left;padding:8px 12px;display:flex;flex-direction:column;gap:2px;}',
    '.lgv-seg button small{font-weight:500;color:#5E5A51;font-size:12px;} .lgv-seg button[aria-pressed="true"]{background:#15171C;color:#fff;border-color:#15171C;} .lgv-seg button[aria-pressed="true"] small{color:#E4DFD3;}',
    '.lgv label.ck{display:flex;gap:8px;align-items:flex-start;font-size:14px;line-height:1.4;cursor:pointer;} .lgv label.ck input{margin-top:3px;width:18px;height:18px;accent-color:#7A4E16;}',
    '.lgv input[type=text]{height:42px;border:1px solid #E4DFD3;border-radius:10px;padding:0 12px;font:inherit;font-size:14px;width:100%;box-sizing:border-box;}',
    '.lgv-btn{height:46px;padding:0 18px;border-radius:12px;border:1px solid #E4DFD3;background:#fff;color:#15171C;font:inherit;font-size:15px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;}',
    '.lgv-btn:hover{background:#F3EBDA;} .lgv-btn.dark{background:#15171C;color:#fff;border-color:#15171C;} .lgv-btn.dark:hover{background:#2A2C31;} .lgv-btn:disabled{opacity:.5;cursor:not-allowed;}',
    '.lgv-btn:focus-visible,.lgv-seg button:focus-visible,.lgv input:focus-visible,.lgv textarea:focus-visible{outline:2px solid #7A4E16;outline-offset:2px;}',
    '.lgv-bar{height:8px;border-radius:4px;background:#E4DFD3;overflow:hidden;} .lgv-bar i{display:block;height:100%;background:#C9A24A;transition:width .2s;}',
    '.lgv-log{display:flex;flex-direction:column;gap:6px;max-height:220px;overflow:auto;font-size:13px;}',
    '.lgv-log div{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#fff;border:1px solid #EFECE4;} .lgv-log b{min-width:40px;} .lgv-log span{flex:1;min-width:0;color:#3D3A33;}',
    '.lgv-log .ok{color:#1F6B43;} .lgv-log .bad{color:#B42318;}',
    '.lgv textarea{width:100%;min-height:96px;border:1px solid #E4DFD3;border-radius:10px;padding:10px;font:inherit;font-size:13px;box-sizing:border-box;resize:vertical;}',
    '.lgv-note{font-size:12px;color:#5E5A51;line-height:1.5;} .lgv-err{font-size:13px;color:#B42318;line-height:1.5;}'
  ].join('\n');
  function ensureCss(){ if(document.getElementById('lgv-css')) return; var s = document.createElement('style'); s.id = 'lgv-css'; s.textContent = CSS; document.head.appendChild(s); }
  function download(blob, name){
    var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 4000);
  }

  // props: exam, rows [{ q, qid, rec, st }], curQid, makeQ(q) → câu kiểu trình phát, fireToast, onClose, onPatch(qid, patch)
  function ExportDialog(props){
    ensureCss();
    var toast = props.fireToast || function(){};
    var withScript = (props.rows || []).filter(function(r){ return r.rec && String(r.rec.script || '').trim(); });
    var cur = withScript.filter(function(r){ return r.qid === props.curQid; })[0] || null;
    var nPub = withScript.filter(function(r){ return r.rec.status === 'published'; }).length;
    var s1 = React.useState(function(){ try{ return localStorage.getItem('lgv-fmt') || '9x16'; }catch(e){ return '9x16'; } }); var fmt = s1[0], setFmt = s1[1];
    var s2 = React.useState(cur ? 'cur' : (nPub ? 'pub' : 'all')); var scope = s2[0], setScope = s2[1];
    var s3 = React.useState(true); var mkVoice = s3[0], setMkVoice = s3[1];
    var s4 = React.useState(true); var showRate = s4[0], setShowRate = s4[1];
    var s5 = React.useState(function(){ try{ return localStorage.getItem('lgv-cta') || 'Luyện đề miễn phí tại faradayai.vn'; }catch(e){ return 'Luyện đề miễn phí tại faradayai.vn'; } }); var cta = s5[0], setCta = s5[1];
    var s6 = React.useState(false); var running = s6[0], setRunning = s6[1];
    var s7 = React.useState({ pct: 0, txt: '' }); var prog = s7[0], setProg = s7[1];
    var s8 = React.useState([]); var log = s8[0], setLog = s8[1];
    var s9 = React.useState(''); var post = s9[0], setPost = s9[1];
    var s10 = React.useState(''); var err = s10[0], setErr = s10[1];
    var s11 = React.useState(null); var last = s11[0], setLast = s11[1];
    var pvRef = React.useRef(null), stop = React.useRef(false);
    var ok = supported();
    var landPv = fmt === '16x9', pvW = landPv ? 400 : 225, pvH = landPv ? 225 : 400;
    function list(){
      if(scope === 'cur') return cur ? [cur] : [];
      if(scope === 'pub') return withScript.filter(function(r){ return r.rec.status === 'published'; });
      return withScript;
    }
    function addLog(e){ setLog(function(l){ var n = l.filter(function(x){ return x.qid !== e.qid; }); n.push(e); return n; }); }
    function drawPv(cv){ var p = pvRef.current; if(!p || !cv) return; var c = p.getContext('2d'); c.drawImage(cv, 0, 0, p.width, p.height); }
    React.useEffect(function(){ function onKey(e){ if(e.key === 'Escape' && !running) props.onClose(); } window.addEventListener('keydown', onKey); return function(){ window.removeEventListener('keydown', onKey); }; }, [running]);
    async function start(){
      var todo = list(); if(!todo.length) return;
      try{ localStorage.setItem('lgv-fmt', fmt); localStorage.setItem('lgv-cta', cta); }catch(e){}
      setErr(''); setLog([]); setPost(''); setLast(null); stop.current = false;
      // nhiều clip: chọn thư mục 1 lần (Chrome/Edge/Cốc Cốc) — không thì tải từng file
      var dir = null;
      if(todo.length > 1 && window.showDirectoryPicker){ try{ dir = await window.showDirectoryPicker({ mode: 'readwrite', id: 'faradayai-video' }); }catch(e){ if(e && e.name === 'AbortError') return; dir = null; } }
      setRunning(true);
      var pref = V() ? V().voicePref() : { voice: 'Charon' }, okN = 0;
      for(var i = 0; i < todo.length; i++){
        if(stop.current) break;
        var r = todo[i], name = 'C' + r.q.index, rec = Object.assign({}, r.rec, { qid: r.qid, index: r.q.index, examTitle: props.exam.title || r.rec.examTitle || '' });
        var head = (todo.length > 1 ? (i + 1) + '/' + todo.length + ' · ' : '') + name;
        addLog({ qid: r.qid, name: name, st: 'run', txt: 'Đang chuẩn bị…' });
        try{
          var audioMap = null;
          if(mkVoice && V()){
            var ev = await ensureVoice(rec, pref, function(k, n){ setProg({ pct: 0, txt: head + ': tạo giọng AI ' + k + '/' + n + '…' }); });
            if(ev){ audioMap = ev.map; if(ev.audio && props.onPatch) props.onPatch(r.qid, { audio: ev.audio }); }
          }
          if(!audioMap){ try{ audioMap = await O().loiGiai.loadAudio(r.qid); }catch(e){ audioMap = {}; } }
          setProg({ pct: 0, txt: head + ': đang dựng hình…' });
          var rate = (showRate && r.st && r.st.n >= 5 && r.st.wrong / r.st.n >= 0.3) ? r.st.wrong / r.st.n : null;
          var res = await render({ rec: rec, q: props.makeQ(r.q), audio: audioMap, fmt: fmt, cta: cta, wrongRate: rate, examTitle: props.exam.title || '' }, {
            progress: function(p){ setProg({ pct: p, txt: head + ': ' + Math.round(p * 100) + '%' }); },
            frame: drawPv, stopped: function(){ return stop.current; }
          });
          if(dir){
            var fh = await dir.getFileHandle(res.name, { create: true }), w = await fh.createWritable(); await w.write(res.blob); await w.close();
            var th = await dir.getFileHandle(res.name.replace(/\.mp4$/, '.txt'), { create: true }), w2 = await th.createWritable(); await w2.write(res.text); await w2.close();
          } else download(res.blob, res.name);
          okN++; setPost(res.text); setLast(res);
          addLog({ qid: r.qid, name: name, st: 'ok', txt: fmtTime(res.sec) + ' · ' + fmtMB(res.blob.size) + (res.nVoice < res.nSay ? ' · thiếu giọng ' + (res.nSay - res.nVoice) + ' đoạn' : '') + (res.audio === 'opus' ? ' · âm thanh Opus' : '') });
        }catch(e){
          addLog({ qid: r.qid, name: name, st: 'bad', txt: String((e && e.message) || e) });
          if(/chưa xuất được|không mã hoá/.test(String(e && e.message))){ setErr(String(e.message)); break; }
        }
      }
      setRunning(false); setProg({ pct: 1, txt: '' });
      if(okN) toast('Đã xuất ' + okN + ' video MP4' + (dir ? ' vào thư mục đã chọn.' : ' — xem thư mục Tải về.'));
    }
    var opt = function(val, label, sub, dis){ return h('button', { type: 'button', 'aria-pressed': scope === val ? 'true' : 'false', disabled: dis || running, onClick: function(){ setScope(val); } }, label, h('small', null, sub)); };
    var todoN = list().length;
    return h('div', { className: 'lgv-ov', onClick: function(e){ if(e.target === e.currentTarget && !running) props.onClose(); } },
      h('div', { className: 'lgv', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Xuất video MP4' },
        h('div', { className: 'lgv-hd' }, h('h3', null, '🎬 Xuất video MP4'),
          h('button', { type: 'button', className: 'lgv-btn', style: { width: '46px', padding: 0 }, disabled: running, onClick: props.onClose, 'aria-label': 'Đóng' }, '✕')),
        h('div', { className: 'lgv-bd' },
          h('div', { className: 'lgv-col' },
            !ok ? h('div', { className: 'lgv-err', role: 'alert' }, 'Trình duyệt này chưa xuất được MP4. Thầy mở trang admin bằng Chrome, Cốc Cốc hoặc Edge bản mới trên máy tính.') : null,
            h('div', { className: 'lgv-grp' }, h('b', null, 'Khung hình'),
              h('div', { className: 'lgv-seg', role: 'group', 'aria-label': 'Khung hình' }, Object.keys(FORMATS).map(function(k){
                return h('button', { key: k, type: 'button', 'aria-pressed': fmt === k ? 'true' : 'false', disabled: running, onClick: function(){ setFmt(k); } }, FORMATS[k].label, h('small', null, FORMATS[k].sub + ' · ' + FORMATS[k].w + '×' + FORMATS[k].h));
              }))),
            h('div', { className: 'lgv-grp' }, h('b', null, 'Câu cần xuất'),
              h('div', { className: 'lgv-seg', role: 'group', 'aria-label': 'Câu cần xuất' },
                opt('cur', cur ? 'Câu ' + cur.q.index : 'Câu đang chọn', cur ? 'đang soạn' : 'chưa có kịch bản', !cur),
                opt('pub', 'Câu đã duyệt', nPub + ' câu', !nPub),
                opt('all', 'Mọi câu có kịch bản', withScript.length + ' câu', !withScript.length))),
            h('div', { className: 'lgv-grp' }, h('b', null, 'Tuỳ chọn'),
              h('label', { className: 'ck' }, h('input', { type: 'checkbox', checked: mkVoice, disabled: running || !V(), onChange: function(e){ setMkVoice(e.target.checked); } }),
                h('span', null, 'Tạo giọng AI cho đoạn còn thiếu trước khi xuất ', h('span', { className: 'lgv-note' }, '(lưu luôn cho học sinh nghe; không tạo thì đoạn đó chỉ có phụ đề)'))),
              h('label', { className: 'ck' }, h('input', { type: 'checkbox', checked: showRate, disabled: running, onChange: function(e){ setShowRate(e.target.checked); } }),
                h('span', null, 'Mở đầu bằng "…% học sinh lớp thầy làm sai câu này" ', h('span', { className: 'lgv-note' }, '(chỉ khi ≥ 30% sai và ≥ 5 em làm — không ghi tên em nào)'))),
              h('label', { style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px', color: '#5E5A51' } }, 'Lời kêu gọi ở cảnh cuối (tên miền in to)',
                h('input', { type: 'text', value: cta, disabled: running, onChange: function(e){ setCta(e.target.value); } }))),
            h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap' } },
              running ? h('button', { type: 'button', className: 'lgv-btn', onClick: function(){ stop.current = true; } }, 'Dừng')
                : h('button', { type: 'button', className: 'lgv-btn dark', style: { flex: '1 1 auto' }, disabled: !ok || !todoN, onClick: start }, 'Xuất ' + (todoN > 1 ? todoN + ' video' : 'video') + ' MP4'),
              (last && !running) ? h('button', { type: 'button', className: 'lgv-btn', onClick: function(){ download(last.blob, last.name); } }, 'Tải lại ' + fmtMB(last.blob.size)) : null),
            (running || prog.txt) ? h('div', null, h('div', { className: 'lgv-bar', role: 'progressbar', 'aria-valuenow': Math.round(prog.pct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i', { style: { width: Math.round(prog.pct * 100) + '%' } })),
              h('div', { className: 'lgv-note', style: { marginTop: '6px' }, 'aria-live': 'polite' }, prog.txt)) : null,
            err ? h('div', { className: 'lgv-err', role: 'alert' }, err) : null,
            log.length ? h('div', { className: 'lgv-log' }, log.map(function(e){
              return h('div', { key: e.qid }, h('b', null, e.name), h('span', null, e.txt), h('strong', { className: e.st === 'ok' ? 'ok' : (e.st === 'bad' ? 'bad' : '') }, e.st === 'ok' ? '✓' : (e.st === 'bad' ? 'Lỗi' : '…')));
            })) : null,
            post ? h('div', { className: 'lgv-grp' }, h('b', null, 'Chú thích để đăng (TikTok / Facebook / YouTube)'),
              h('textarea', { value: post, onChange: function(e){ setPost(e.target.value); }, 'aria-label': 'Chú thích để đăng' }),
              h('button', { type: 'button', className: 'lgv-btn', onClick: function(){ try{ navigator.clipboard.writeText(post); toast('Đã chép chú thích.'); }catch(e){} } }, 'Chép chú thích')) : null),
          h('div', { className: 'lgv-pv' },
            h('canvas', { ref: pvRef, width: pvW * 2, height: pvH * 2, style: { width: pvW + 'px', height: pvH + 'px' }, 'aria-label': 'Xem trước khung hình đang dựng' }),
            h('div', { className: 'lgv-note', style: { maxWidth: pvW + 'px', textAlign: 'center' } }, running ? 'Đang dựng — để tab này mở, không thu nhỏ trình duyệt.' : 'Khung hình hiện ở đây khi bắt đầu dựng. Mỗi clip 1–2 phút dựng mất khoảng 1–3 phút.')))));
  }

  window.OPC_LGD_VIDEO = { ExportDialog: ExportDialog, render: render, buildPlan: buildPlan, encode: encode, drawFrame: drawFrame, FORMATS: FORMATS,
    supported: supported, postText: postText, lint: lint, ensureVoice: ensureVoice, _bake: bakeSvg, _figModel: figModel };
})(window);
