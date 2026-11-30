/**
 * dgnl.js — THÊM 26/10/2026 · LUYỆN THI ĐÁNH GIÁ NĂNG LỰC ĐHQG-HCM (V-ACT) cho học sinh (index.html)
 * Cấu trúc đề thật (tham khảo 2026): 120 câu 4 lựa chọn, 150 phút — Tiếng Việt 30 · Tiếng Anh 30 · Toán học 30 ·
 * Tư duy khoa học 30 (Logic & phân tích số liệu 12 + Suy luận khoa học 18); thang 1.200 (mỗi phần lớn 300).
 * FaradayAI tập trung Toán học + Tư duy khoa học. Đề nạp ở admin › 🏆 HSG · Olympic · ĐGNL (collection de_thi_dgnl),
 * phần thi lấy từ ô thứ 2 của tag %[M?][Phần thi][Dạng bài]. Em được thầy mở khoá 'dgnl' mới thấy đề.
 * Làm trên máy như thi thật: chia phần, đồng hồ (1,25 phút/câu), đánh dấu câu, tự lưu nháp; nộp → chấm tự động,
 * điểm từng phần, điểm QUY ĐỔI THAM KHẢO thang 1.200 (đề thật chấm theo IRT — đây chỉ là ước tính), xem lời giải.
 * SỬA 27/10/2026 — (1) LỖI KHÔNG VÀO ĐƯỢC: khung danh sách bọc class 'dg2-fs' không có CSS nên bị đẩy xuống cuối trang → đổi sang 'dg2-ov' (toàn màn hình).
 *   (2) MINI TEST THÍCH ỨNG: gom câu từ mọi đề ĐGNL, chọn phần thi + số câu (5/10/20/30), ưu tiên câu chưa làm/từng sai, giữ nguyên cụm câu chung dữ kiện; lưu track 'dgnl-mini' (không lẫn điểm 1.200).
 * SỬA 19/11/2026 — "Làm cả đề (150 phút)": hệ thống tự tạo đề 120 câu đúng cấu trúc V-ACT từ ngân hàng (buildFullExam), không còn hiện đề thô.
 * SỬA 28/11/2026 — (1) LUYỆN TẬP THÍCH ỨNG (Practice): từng câu, chấm ngay, chọn câu tiếp theo sau mỗi câu; lưu track 'dgnl-practice'.
 *   (2) Viết lại bộ hiển thị LaTeX (tex): \\[..\\], bảng tabular/\\resizebox, \\underline, \\hspace*{\\fill}, danh sách…
 * Xuất: window.OPC_DGNL = { openList(student) }
 */
(function(window){
  'use strict';
  var React = window.React, ReactDOM = window.ReactDOM; if(!React || !ReactDOM) return;
  var h = React.createElement;
  function live(){ return window.OPC_LIVE || null; }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // LaTeX trong đề → HTML (KaTeX nếu có)
  // SỬA 28/11/2026 — VIẾT LẠI bộ hiển thị cho đề ĐGNL (đề nạp bằng AI/Claude hay có lệnh LaTeX mà bản cũ chỉ in thô ra màn hình):
  //  • công thức \[...\], \(...\), $$...$$, $...$ (phương trình hoá học \xrightarrow, \text{CO}_2 … nằm trong \[ \] trước đây hiện thô);
  //  • bảng \begin{tabular} (kể cả bọc \resizebox{\textwidth}{!}{%…}, \begin{table}, \begin{center}, \multicolumn, \hline) → bảng HTML có khung;
  //  • chữ: \textbf \textit \emph \underline \uline \text \texttt…, lồng nhau và có công thức bên trong; **đậm** kiểu markdown;
  //  • \hspace*{\fill} / \hfill (tên tác giả/nguồn trích dẫn) → canh phải; bỏ \vspace \noindent \quad \centering…; \itemize/\enumerate → danh sách;
  //  • ký hiệu ngoài công thức: \% \& \_ \# ~ -- --- `` '' \ldots \circ, chữ Hy Lạp…; lệnh lạ còn lại: bỏ tên lệnh, giữ nội dung.
  var TX_TAG = { textbf: 'b', bf: 'b', bfseries: 'b', textit: 'i', it: 'i', emph: 'i', textsl: 'i', underline: 'u', uline: 'u', underbar: 'u',
    text: 'span', textrm: 'span', textnormal: 'span', mbox: 'span', textup: 'span', textsf: 'span', textsc: 'span', mathrm: 'span', texttt: 'code' };
  var TX_DROP_ARG = { vspace: 1, label: 1, ref: 0, includegraphics: 1, phantom: 1, hphantom: 1, vphantom: 1, setlength: 2, renewcommand: 2, setcounter: 2, addtocounter: 2, color: 1, pagecolor: 1 };
  var TX_DROP = { noindent: 1, centering: 1, raggedright: 1, raggedleft: 1, medskip: 1, smallskip: 1, bigskip: 1, small: 1, footnotesize: 1, scriptsize: 1, large: 1, Large: 1, LARGE: 1, normalsize: 1, huge: 1,
    allowbreak: 1, newpage: 1, clearpage: 1, sffamily: 1, rmfamily: 1, selectfont: 1, displaystyle: 1, hline: 1, toprule: 1, midrule: 1, bottomrule: 1, protect: 1, relax: 1, null: 1, indent: 1 };
  var TX_SYM = { circ: '°', deg: '°', degree: '°', pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', infty: '∞', approx: '≈', neq: '≠', ne: '≠', leq: '≤', le: '≤', geq: '≥', ge: '≥',
    rightarrow: '→', to: '→', Rightarrow: '⇒', leftarrow: '←', Leftrightarrow: '⇔', ldots: '…', dots: '…', cdots: '⋯', textendash: '–', textemdash: '—', textquotedblleft: '“', textquotedblright: '”',
    Omega: 'Ω', omega: 'ω', Delta: 'Δ', delta: 'δ', alpha: 'α', beta: 'β', gamma: 'γ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', theta: 'θ', Phi: 'Φ', phi: 'φ', varphi: 'φ', rho: 'ρ', eta: 'η', epsilon: 'ε', varepsilon: 'ε',
    quad: ' ', qquad: '  ', enspace: ' ', thinspace: ' ', textbackslash: '\\', S: '§', copyright: '©', checkmark: '✓', textbullet: '•', bullet: '•' };
  var TX_HF = '\u0003';
  function brace(s, i){ // s[i] === '{' → { body, end } (end = vị trí sau '}')
    var d = 0, j = i;
    for(; j < s.length; j++){ var c = s[j]; if(c === '\\'){ j++; continue; } if(c === '{') d++; else if(c === '}'){ d--; if(d === 0) return { body: s.slice(i + 1, j), end: j + 1 }; } }
    return { body: s.slice(i + 1), end: s.length };
  }
  function skipWs(s, j){ while(j < s.length && (s[j] === ' ' || s[j] === '\t' || s[j] === '\n')) j++; return j; }
  function skipOpt(s, j){ j = skipWs(s, j); if(s[j] !== '['){ return j; } var d = 0; for(; j < s.length; j++){ if(s[j] === '[') d++; else if(s[j] === ']'){ d--; if(d === 0) return j + 1; } } return j; }
  // \resizebox{w}{h}{X} / \scalebox{k}{X} / \adjustbox{..}{X} / \makebox[..]{X} / \parbox{w}{X} / \fbox{X} → X
  function unwrapBoxes(s){
    var re = /\\(resizebox|scalebox|adjustbox|makebox|parbox|framebox|fbox|mbox)\*?/g, m, guard = 0;
    while((m = re.exec(s)) && guard++ < 200){
      var name = m[1], j = skipOpt(s, m.index + m[0].length), drop = { resizebox: 2, scalebox: 1, adjustbox: 1, parbox: 1, makebox: 0, framebox: 0, fbox: 0, mbox: 0 }[name];
      if(name === 'mbox') continue;
      for(var k = 0; k < drop; k++){ j = skipWs(s, j); if(s[j] === '{') j = brace(s, j).end; }
      j = skipWs(s, j);
      if(s[j] !== '{') continue;
      var b = brace(s, j);
      s = s.slice(0, m.index) + b.body + s.slice(b.end);
      re.lastIndex = m.index;
    }
    return s;
  }
  function splitCells(row){
    var out = [], cur = '', d = 0;
    for(var i = 0; i < row.length; i++){
      var c = row[i];
      if(c === '\\' && row[i + 1] === '&'){ cur += '\\&'; i++; continue; }
      if(c === '{') d++; else if(c === '}') d--;
      if(c === '&' && d <= 0){ out.push(cur); cur = ''; continue; }
      cur += c;
    }
    out.push(cur); return out;
  }
  function splitRows(body){ // tách theo \\ ở mức ngoặc 0 (bỏ \\[2pt])
    var out = [], cur = '', d = 0;
    for(var i = 0; i < body.length; i++){
      var c = body[i];
      if(c === '{') d++; else if(c === '}') d--;
      if(c === '\\' && body[i + 1] === '\\' && d <= 0){ out.push(cur); cur = ''; i++; if(body[i + 1] === '['){ var e = body.indexOf(']', i); if(e > -1) i = e; } continue; }
      cur += c;
    }
    out.push(cur); return out;
  }
  function tex(t){
    // SỬA 27/10/2026 — bỏ comment LaTeX (dòng tag %[M3][..][..], % @nano…) còn sót trong dữ liệu cũ; giữ \% (phần trăm thật)
    var s = String(t || '').replace(/%\s*\[M[1-4]\]\s*\[[^\]\n]*\]\s*\[[^\]\n]*\]/gi, '').replace(/(^|\n)[ \t]*%[^\n]*/g, '$1').replace(/%\s*(?:@nano[\w-]*\s*:|@group|AI_TU_GIAI|AI_CAN_KIEM_TRA|CHUA_CO_DAP_AN)[^\n]*/gi, '');
    s = s.replace(/([{}])[ \t]*%[ \t]*(?=\n|$)/g, '$1');                     // "%" ngay sau ngoặc ở cuối dòng (vd \resizebox{..}{!}{%) là comment LaTeX; "50%" trong chữ giữ nguyên
    s = s.replace(/\\(?:Opensolutionfile|Closesolutionfile)\s*\{[^}]*\}(?:\s*\[[^\]]*\])?/g, '');
    s = unwrapBoxes(s);
    s = s.replace(/\\begin\{(?:table|figure|center|flushleft|flushright|minipage|adjustbox)\}(?:\[[^\]]*\])?(?:\{[^}]*\})*/g, '\n').replace(/\\end\{(?:table|figure|center|flushleft|flushright|minipage|adjustbox)\}/g, '\n');
    s = s.replace(/\\caption\*?\{([^{}]*)\}/g, '\\textbf{$1}\n');
    var keep = [];
    function hold(html){ keep.push(html); return '\u0001' + (keep.length - 1) + '\u0002'; }
    function km(src, disp){
      src = src.replace(/\\ce\{([^{}]*)\}/g, '\\mathrm{$1}');
      try{ return window.katex ? window.katex.renderToString(src, { displayMode: disp, throwOnError: false, strict: 'ignore' }) : esc(src); }catch(e){ return esc(src); }
    }
    s = s.replace(/\\\$/g, '\u0004');                                          // \$ = dấu $ thật
    // 1) công thức → giữ chỗ (KaTeX)
    s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\begin\{(equation|align|gather)\*?\}([\s\S]+?)\\end\{\3\*?\}|\\\(([\s\S]+?)\\\)|\$([^$]+?)\$/g, function(all, a, b, env, c, d, e){
      if(a != null) return hold('<div class="dg2-dm">' + km(a, true) + '</div>');
      if(b != null) return hold('<div class="dg2-dm">' + km(b, true) + '</div>');
      if(c != null) return hold('<div class="dg2-dm">' + km(env === 'equation' ? c : '\\begin{aligned}' + c.replace(/\\label\{[^}]*\}/g, '') + '\\end{aligned}', true) + '</div>');
      return hold(km(d != null ? d : e, false));
    });
    // 2) bảng
    s = s.replace(/\\begin\{(tabular\*?|tabularx|longtable|array)\}(?:\{[^{}]*\})?\{((?:[^{}]|\{[^{}]*\})*)\}([\s\S]*?)\\end\{\1\}/g, function(all, env, spec, body){
      var rows = splitRows(body.replace(/\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead)\b/g, '').replace(/\\cline\{[^}]*\}/g, ''))
        .map(function(r){ return r.trim(); }).filter(function(r){ return r.replace(/\s/g, ''); });
      if(!rows.length) return '';
      var html = '<div class="dg2-tbw"><table class="dg2-tb">' + rows.map(function(r, ri){
        return '<tr>' + splitCells(r).map(function(cell){
          var cs = 1, mc = /^\s*\\multicolumn\{(\d+)\}\{[^}]*\}\{([\s\S]*)\}\s*$/.exec(cell);
          if(mc){ cs = +mc[1] || 1; cell = mc[2]; }
          cell = cell.replace(/^\s*\\multirow\{\d+\}\{[^}]*\}\{([\s\S]*)\}\s*$/, '$1');
          return '<td' + (cs > 1 ? ' colspan="' + cs + '"' : '') + '>' + inline(cell.trim()) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</table></div>';
      return hold(html);
    });
    // 3) danh sách
    s = s.replace(/\\begin\{(itemize|enumerate)\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\}/g, function(all, env, body){
      var items = body.split(/\\item\b(?:\[[^\]]*\])?/).slice(1).map(function(x){ return '<li>' + inline(x.trim()) + '</li>'; }).join('');
      return hold(env === 'enumerate' ? '<ol>' + items + '</ol>' : '<ul>' + items + '</ul>');
    });
    s = s.replace(/\\begin\{[a-zA-Z*]+\}(?:\[[^\]]*\])?|\\end\{[a-zA-Z*]+\}/g, '');   // môi trường còn lại: bỏ khung, giữ nội dung
    // 4) chữ + dòng; dòng có \hfill → canh phải
    var html = inline(s);
    html = html.split('<br>').map(function(line){
      if(line.indexOf(TX_HF) < 0) return line;
      var parts = line.split(TX_HF), left = parts[0].trim(), right = parts.slice(1).join(' ').trim();
      return left ? '<span class="dg2-hfl"><span>' + left + '</span><span>' + right + '</span></span>' : '<span class="dg2-hfr">' + right + '</span>';
    }).join('<br>');
    for(var guard = 0; guard < 4 && /\u0001\d+\u0002/.test(html); guard++) html = html.replace(/\u0001(\d+)\u0002/g, function(all, n){ return keep[+n]; });   // bảng chứa công thức → thay 2 lượt
    // bảng/công thức riêng dòng đã là khối → bỏ <br> thừa quanh nó
    return html.replace(/(<br>\s*)+(<div class="dg2-(?:tbw|dm)">)/g, '$2').replace(/(<\/table><\/div>|<\/div>)(\s*<br>)+/g, '$1').replace(/^(\s*<br>)+|(<br>\s*)+$/g, '');
  }
  // phần chữ (ngoài công thức): lệnh định dạng lồng nhau, ký hiệu, xuống dòng
  function inline(s){
    var out = '', i = 0, n = s.length;
    while(i < n){
      var c = s[i];
      if(c === '\u0001'){ var e = s.indexOf('\u0002', i); out += s.slice(i, e + 1); i = e + 1; continue; }
      if(c === '\u0004'){ out += '$'; i++; continue; }
      if(c === '\\'){
        var nx = s[i + 1];
        if(nx === '\\'){ out += '<br>'; i += 2; if(s[i] === '['){ var e2 = s.indexOf(']', i); if(e2 > -1 && e2 - i < 12) i = e2 + 1; } continue; }
        if(nx && '%&_#{}$'.indexOf(nx) > -1){ out += esc(nx); i += 2; continue; }
        if(nx && ',;:! '.indexOf(nx) > -1){ out += ' '; i += 2; continue; }
        if(nx === '-' ){ i += 2; continue; }
        var m = /^\\([a-zA-Z]+)(\*?)/.exec(s.slice(i));
        if(!m){ out += '\\'; i++; continue; }
        var name = m[1], j = i + m[0].length;
        if(name === 'hfill' || name === 'hfil'){ out += TX_HF; i = j; continue; }
        if(name === 'hspace'){ j = skipWs(s, j); if(s[j] === '{'){ var hb = brace(s, j); out += /fill/.test(hb.body) ? TX_HF : ' '; j = hb.end; } i = j; continue; }
        if(name === 'newline' || name === 'linebreak' || name === 'par' || name === 'break'){ out += '<br>'; i = j; continue; }
        if(TX_SYM[name] !== undefined){ out += esc(TX_SYM[name]); i = j; if(s[i] === '{' && s[i + 1] === '}') i += 2; continue; }
        if(TX_DROP[name]){ i = j; if(s[i] === ' ' ) i++; continue; }
        if(TX_DROP_ARG[name] != null){ j = skipOpt(s, j); var na = TX_DROP_ARG[name] || 1; for(var k = 0; k < na; k++){ j = skipWs(s, j); if(s[j] === '{') j = brace(s, j).end; } i = j; continue; }
        var j2 = skipOpt(s, j); j2 = (s[j2] === ' ' && s[j2 + 1] === '{') ? j2 + 1 : j2;
        if(s[j2] === '{'){
          var b = brace(s, j2), tag = TX_TAG[name];
          if(name === 'href'){ var b2 = s[b.end] === '{' ? brace(s, b.end) : null; out += inline(b2 ? b2.body : b.body); i = b2 ? b2.end : b.end; continue; }
          out += tag && tag !== 'span' ? '<' + tag + '>' + inline(b.body) + '</' + tag + '>' : inline(b.body);
          i = b.end; continue;
        }
        i = j; continue;   // lệnh lạ không tham số: bỏ
      }
      if(c === '{' || c === '}'){ i++; continue; }
      if(c === '~'){ out += '&nbsp;'; i++; continue; }
      if(c === '\n'){ out += (s[i + 1] === '\n') ? '<br>' : '<br>'; i++; continue; }
      if(c === '-' && s[i + 1] === '-'){ if(s[i + 2] === '-'){ out += '—'; i += 3; } else { out += '–'; i += 2; } continue; }
      if(c === '`' && s[i + 1] === '`'){ out += '“'; i += 2; continue; }
      if(c === '\'' && s[i + 1] === '\''){ out += '”'; i += 2; continue; }
      if(c === '*' && s[i + 1] === '*'){ var e3 = s.indexOf('**', i + 2); if(e3 > -1 && e3 - i < 300){ out += '<b>' + inline(s.slice(i + 2, e3)) + '</b>'; i = e3 + 2; continue; } }
      out += esc(c); i++;
    }
    return out;
  }
  function T(t, tag){ return h(tag || 'span', { dangerouslySetInnerHTML: { __html: tex(t) } }); }
  function fmtT(s){ s = Math.max(0, Math.floor(s)); var hh = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (hh ? hh + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }
  function norm(s){ return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').toLowerCase(); }
  // phần thi → nhóm chấm điểm (mỗi nhóm tối đa 300 điểm như đề thật)
  var SECTIONS = [
    { key: 'tv', name: 'Tiếng Việt', group: 'tv', test: /tieng viet|ngu van|van hoc/ },
    { key: 'ta', name: 'Tiếng Anh', group: 'ta', test: /tieng anh|english/ },
    { key: 'toan', name: 'Toán học', group: 'toan', test: /toan/ },
    { key: 'logic', name: 'Logic & phân tích số liệu', group: 'tdkh', test: /logic|so lieu|phan tich|du lieu/ },
    { key: 'kh', name: 'Suy luận khoa học', group: 'tdkh', test: /suy luan|khoa hoc|vat li|vat ly|hoa hoc|sinh hoc|tu duy/ }
  ];
  var GROUPS = { tv: 'Tiếng Việt', ta: 'Tiếng Anh', toan: 'Toán học', tdkh: 'Tư duy khoa học' };
  function sectionOf(q){
    var s = norm(q.section || '') + ' ' + norm(q.topic || '');
    for(var i = 0; i < SECTIONS.length; i++) if(SECTIONS[i].test.test(s)) return SECTIONS[i];
    return { key: 'khac', name: q.section || 'Khác', group: 'khac' };
  }
  function correctKey(q){ var o = (q.options || []).filter(function(x){ return x.isTrue; })[0]; return o ? o.key : null; }
  function score(qs, ans){
    var by = {}, grp = {}, correct = 0;
    qs.forEach(function(q){
      var sec = sectionOf(q), ok = ans[q.index] && ans[q.index] === correctKey(q);
      if(ok) correct++;
      (by[sec.key] = by[sec.key] || { name: sec.name, group: sec.group, total: 0, correct: 0 }); by[sec.key].total++; if(ok) by[sec.key].correct++;
      (grp[sec.group] = grp[sec.group] || { total: 0, correct: 0 }); grp[sec.group].total++; if(ok) grp[sec.group].correct++;
    });
    var scaled = 0, groupsN = 0;
    Object.keys(grp).forEach(function(g){ if(g === 'khac') return; grp[g].points = Math.round(grp[g].correct / grp[g].total * 300); scaled += grp[g].points; groupsN++; });
    var est1200 = groupsN ? Math.round(scaled / (groupsN * 300) * 1200) : null;
    return { correct: correct, total: qs.length, sections: by, groups: grp, scaled: scaled, maxScaled: groupsN * 300, est1200: est1200, full: groupsN === 4 };
  }

  var CSS = [
    '.dg2-ov{position:fixed;inset:0;z-index:3600;background:var(--bg,#f6f4ee);color:var(--ink,#111);overflow:auto;}',
    '.dg2-top{position:sticky;top:0;z-index:5;background:var(--surface,#fff);border-bottom:1px solid var(--line,#e5e0d4);padding:10px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;}',
    '.dg2-top .t{font-weight:800;flex:1;min-width:180px;} .dg2-timer{font-family:"IBM Plex Mono",monospace;font-weight:800;font-size:1.15rem;padding:4px 12px;border-radius:8px;background:var(--surface-2,#f1ede3);} .dg2-timer.low{color:#fff;background:#dc2626;}',
    '.dg2-b{border:1px solid var(--line,#ddd);background:var(--surface,#fff);color:inherit;border-radius:9px;padding:8px 14px;font-weight:700;cursor:pointer;font-family:inherit;font-size:.9rem;} .dg2-b.p{background:#b88a3e;border-color:#b88a3e;color:#fff;} .dg2-b:disabled{opacity:.5;cursor:default;}',
    '.dg2-wrap{max-width:1180px;margin:0 auto;padding:16px;display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;} @media(max-width:860px){.dg2-wrap{grid-template-columns:1fr;}}',
    '.dg2-card{background:var(--surface,#fff);border:1px solid var(--line,#e5e0d4);border-radius:14px;padding:16px 18px;}',
    '.dg2-sec{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;} .dg2-sec button{border:1px solid var(--line,#ddd);background:transparent;color:inherit;border-radius:999px;padding:5px 12px;font-weight:700;font-size:.82rem;cursor:pointer;} .dg2-sec button.on{background:#b88a3e;border-color:#b88a3e;color:#fff;}',
    '.dg2-pass{background:var(--surface-2,#f6f3ec);border-left:3px solid #b88a3e;padding:10px 12px;border-radius:0 8px 8px 0;margin-bottom:10px;font-size:.95rem;line-height:1.65;}',
    '.dg2-stem{font-size:1.02rem;line-height:1.7;} .dg2-img{max-width:100%;max-height:340px;display:block;margin:8px auto;border-radius:6px;background:#fff;}',
    '.dg2-opt{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;border:1.5px solid var(--line,#ddd);background:var(--surface,#fff);color:inherit;border-radius:10px;padding:10px 12px;margin-top:8px;cursor:pointer;font:inherit;line-height:1.55;}',
    '.dg2-opt b{flex:none;width:26px;height:26px;border-radius:50%;border:1.5px solid currentColor;display:inline-flex;align-items:center;justify-content:center;font-size:.85rem;}',
    '.dg2-opt.sel{border-color:#b88a3e;background:rgba(201,162,95,.13);} .dg2-opt.sel b{background:#b88a3e;color:#fff;border-color:#b88a3e;}',
    '.dg2-opt.ok{border-color:#16a34a;background:rgba(22,163,74,.1);} .dg2-opt.bad{border-color:#dc2626;background:rgba(220,38,38,.08);}',
    '.dg2-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:5px;} .dg2-grid button{border:1px solid var(--line,#ddd);background:var(--surface,#fff);color:inherit;border-radius:6px;padding:5px 0;font-size:.78rem;font-weight:700;cursor:pointer;position:relative;}',
    '.dg2-grid button.a{background:#b88a3e;color:#fff;border-color:#b88a3e;} .dg2-grid button.c{outline:2px solid #111;outline-offset:1px;} .dg2-grid button.f:after{content:"";position:absolute;top:2px;right:2px;width:6px;height:6px;border-radius:50%;background:#f59e0b;}',
    '.dg2-grid button.ok{background:#16a34a;color:#fff;border-color:#16a34a;} .dg2-grid button.bad{background:#dc2626;color:#fff;border-color:#dc2626;}',
    '.dg2-gh{font-size:.78rem;font-weight:800;color:var(--ink-2,#555);margin:10px 0 5px;}',
    '.dg2-sol{margin-top:12px;padding:10px 12px;border-radius:8px;background:var(--surface-2,#f6f3ec);font-size:.92rem;line-height:1.6;}',
    '.dg2-score{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px;} .dg2-score div{background:var(--surface-2,#f6f3ec);border-radius:10px;padding:10px 12px;} .dg2-score b{display:block;font-size:1.5rem;}',
    // THÊM 28/11/2026 — bảng, công thức riêng dòng, dòng canh phải (\\hfill), danh sách
    '.dg2-tbw{overflow-x:auto;margin:10px 0;} .dg2-tb{border-collapse:collapse;margin:0 auto;font-size:.9rem;min-width:50%;} .dg2-tb td{border:1px solid var(--line-strong,#bdb5a3);padding:5px 9px;text-align:center;vertical-align:middle;} .dg2-tb tr:first-child td{background:var(--surface-2,#f1ede3);font-weight:700;}',
    '.dg2-dm{overflow-x:auto;overflow-y:hidden;margin:8px 0;text-align:center;} .dg2-hfr{display:block;text-align:right;font-style:italic;} .dg2-hfl{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;}',
    '.dg2-stem ul,.dg2-stem ol,.dg2-sol ul,.dg2-sol ol,.dg2-pass ul,.dg2-pass ol{margin:6px 0;padding-left:22px;} .dg2-stem code,.dg2-sol code{font-family:ui-monospace,monospace;font-size:.92em;}',
    '.dg2-ex{display:flex;justify-content:space-between;align-items:center;gap:10px;border:1px solid var(--line,#e5e0d4);border-radius:10px;padding:10px 12px;margin-top:8px;flex-wrap:wrap;}'
  ].join('\n');
  function ensureCss(){ if(document.getElementById('dg2-css')) return; var s = document.createElement('style'); s.id = 'dg2-css'; s.textContent = CSS; document.head.appendChild(s); }

  // THÊM 27/10/2026 — các nano (đơn vị kiến thức nhỏ) em làm sai trong bài này, nhiều lỗi nhất trước
  function weakNanoList(qs, ans){
    var m = {};
    qs.forEach(function(q){ if(!q.nano) return; var x = m[q.nano] = m[q.nano] || { name: q.nano, wrong: 0, total: 0 }; x.total++; if(ans[q.index] !== correctKey(q)) x.wrong++; });
    return Object.keys(m).map(function(k){ return m[k]; }).filter(function(x){ return x.wrong > 0; }).sort(function(a, b){ return b.wrong - a.wrong; }).slice(0, 8);
  }
  function nanoSummary(qs, ans){
    var m = {};
    qs.forEach(function(q){ if(!q.nano) return; var k = q.nano.slice(0, 60).replace(/[.\/#$\[\]]/g, ' '); var x = m[k] = m[k] || { correct: 0, total: 0 }; x.total++; if(ans[q.index] === correctKey(q)) x.correct++; });
    return m;
  }
  function Exam(props){
    var qs = props.questions, ex = props.exam, st = props.student;
    var isMini = !!ex.mini; // SỬA 27/10/2026 — mini test: không lưu nháp, không quy đổi 1.200
    var storeKey = 'dgnl-draft-' + st.id + '-' + ex.id;
    var draft0 = isMini ? null : (function(){ try{ return JSON.parse(localStorage.getItem(storeKey) || 'null'); }catch(e){ return null; } })();
    var isRO = !!props.reviewAns; // THÊM 27/10/2026 — chế độ chỉ xem lại các câu đã sai (từ lịch sử bài làm), không nộp/không lưu
    var as = React.useState(isRO ? props.reviewAns : ((draft0 && draft0.ans) || {})); var ans = as[0], setAns = as[1];
    var fs = React.useState((draft0 && draft0.flag) || {}); var flag = fs[0], setFlag = fs[1];
    var is = React.useState(0); var cur = is[0], setCur = is[1];
    var ss = React.useState((draft0 && draft0.startedAt) || Date.now()); var startedAt = ss[0];
    var ns = React.useState(Date.now()); var now = ns[0], setNow = ns[1];
    var rs = React.useState(isRO ? Object.assign(score(qs, props.reviewAns), { minutesUsed: 0 }) : null); var result = rs[0], setResult = rs[1];
    var vs = React.useState(isRO); var saved = vs[0], setSaved = vs[1];
    var minutes = ex.minutes || Math.ceil(qs.length * 1.25);
    var left = minutes * 60 - (now - startedAt) / 1000;
    var secs = []; qs.forEach(function(q, i){ var s = sectionOf(q); var g = secs.filter(function(x){ return x.key === s.key; })[0]; if(!g){ g = { key: s.key, name: s.name, idx: [] }; secs.push(g); } g.idx.push(i); });
    React.useEffect(function(){ if(result) return; var t = setInterval(function(){ setNow(Date.now()); }, 1000); return function(){ clearInterval(t); }; }, [result]);
    React.useEffect(function(){ if(!result && !isMini){ try{ localStorage.setItem(storeKey, JSON.stringify({ ans: ans, flag: flag, startedAt: startedAt })); }catch(e){} } }, [ans, flag]);
    React.useEffect(function(){ if(!result && left <= 0) finish(true); }, [now]);
    React.useEffect(function(){ try{ document.querySelector('.dg2-ov').scrollTo(0, 0); }catch(e){} }, [cur, !!result]);
    function finish(auto){
      if(result) return;
      if(!auto){ var miss = qs.length - Object.keys(ans).length; if(!window.confirm(miss ? 'Còn ' + miss + ' câu chưa làm. Vẫn nộp bài?' : 'Nộp bài và xem kết quả?')) return; }
      var r = score(qs, ans); r.minutesUsed = Math.round(Math.min(minutes * 60, (Date.now() - startedAt) / 1000) / 60);
      setResult(r); if(!isMini){ try{ localStorage.removeItem(storeKey); if(ex.generated) localStorage.removeItem('dgnl-auto-' + st.id); }catch(e){} } // SỬA 19/11/2026 — nộp xong thì bỏ đề tự tạo đang làm dở
      var L = live();
      // THÊM 30/11/2026 — đề THẦY GIAO làm online: lưu vào đúng doc kết quả của đề đó (List › saveAssigned)
      if(ex.assigned && props.onAssignedSave){ props.onAssignedSave(r, ans, !!auto).then(function(ok){ setSaved(!!ok); }); return; }
      if(L && L.saveSpecialAttempt){
        var sec = {}; Object.keys(r.sections).forEach(function(k){ sec[k] = { name: r.sections[k].name, correct: r.sections[k].correct, total: r.sections[k].total }; });
        if(isMini){
          L.saveSpecialAttempt(st.id, { track: 'dgnl-mini', mini: true, examId: 'mini', examTitle: ex.title, correct: r.correct, total: r.total, pct: Math.round(r.correct / Math.max(1, r.total) * 100),
            sections: sec, nanos: nanoSummary(qs, ans), minutesUsed: r.minutesUsed, answers: ans, qids: qs.map(function(x){ return x.index; }), auto: !!auto }).then(function(res){ setSaved(!!(res && res.ok)); });
          return;
        }
        L.saveSpecialAttempt(st.id, { track: 'dgnl', examId: ex.id, examTitle: ex.title, autoScore: r.est1200, scaled: r.scaled, maxScaled: r.maxScaled, correct: r.correct, total: r.total,
          sections: sec, nanos: nanoSummary(qs, ans), minutesUsed: r.minutesUsed, maxScore: 1200, selfScore: r.est1200 != null ? Math.round(r.est1200 / 60 * 100) / 100 : null, answers: ans, qids: qs.map(function(x){ return x.index; }), generated: !!ex.generated, auto: !!auto }) // SỬA 19/11/2026 — thêm qids (xem lại câu bỏ trống), generated (đề tự tạo)
          .then(function(res){ setSaved(!!(res && res.ok)); });
      }
    }
    var q = qs[cur], review = !!result, ck = correctKey(q);
    function optCls(o){ var c = 'dg2-opt'; if(review){ if(o.key === ck) c += ' ok'; else if(ans[q.index] === o.key) c += ' bad'; } else if(ans[q.index] === o.key) c += ' sel'; return c; }
    var curSec = sectionOf(q).key;
    return h('div', null,
      h('div', { className: 'dg2-top' },
        h('div', { className: 't' }, '🎯 ' + ex.title, h('div', { style: { fontSize: '.78rem', fontWeight: 500, color: 'var(--ink-2,#666)' } }, review ? (isRO ? 'Ôn lại câu đã sai' : 'Kết quả & lời giải') : (qs.length + ' câu · ' + minutes + ' phút · đã làm ' + Object.keys(ans).length + '/' + qs.length))),
        !review ? h('span', { className: 'dg2-timer' + (left < 300 ? ' low' : '') }, '⏱ ' + fmtT(left)) : null,
        !review ? h('button', { type: 'button', className: 'dg2-b p', onClick: function(){ finish(false); } }, 'Nộp bài') : null,
        h('button', { type: 'button', className: 'dg2-b', onClick: function(){ if(review || window.confirm(isMini ? 'Thoát? Mini test chưa nộp sẽ không được lưu.' : 'Thoát? Bài làm được lưu nháp trên máy này, quay lại làm tiếp được (đồng hồ vẫn chạy).')) props.onExit(); } }, review ? '← Danh sách đề' : 'Thoát')),
      isRO ? h('div', { style: { maxWidth: '1180px', margin: '16px auto 0', padding: '0 16px' } }, h('div', { className: 'dg2-card' },
        h('b', { style: { fontSize: '1.05rem' } }, ex.reviewAll ? '👁 Xem lại bài · đúng ' + score(qs, props.reviewAns).correct + '/' + qs.length + ' câu' : '🔍 Ôn lại ' + qs.length + ' câu em đã làm sai'),   // SỬA 30/11/2026 — xem lại cả bài (đề được giao, lịch sử)
        h('div', { style: { fontSize: '.84rem', color: 'var(--ink-2)', margin: '4px 0' } }, (ex.reviewAll ? 'Ô màu xanh là đáp án đúng, màu đỏ là đáp án em đã chọn (câu bỏ trống chỉ hiện ô xanh). ' : 'Đọc lời giải từng câu rồi tự làm lại trên giấy. Ô màu xanh là đáp án đúng, màu đỏ là đáp án em đã chọn.')),
        (function(){ var wn = weakNanoList(qs, ans); return wn.length ? h('div', { style: { marginTop: '8px', fontSize: '.88rem' } }, h('b', null, '🔬 Kiến thức cần ôn: '), wn.map(function(x, i){ return h('span', { key: i, style: { display: 'inline-block', margin: '3px 6px 0 0', padding: '3px 10px', borderRadius: '999px', background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.35)' } }, x.name + ' (' + x.wrong + ' câu)'); })) : null; })())) : null,
      review && !isRO ? h('div', { style: { maxWidth: '1180px', margin: '16px auto 0', padding: '0 16px' } }, h('div', { className: 'dg2-card' },
        h('div', { style: { display: 'flex', gap: '16px', alignItems: 'baseline', flexWrap: 'wrap' } },
          isMini
            ? h('div', null, h('div', { style: { fontSize: '.8rem', fontWeight: 700, color: 'var(--ink-2)' } }, 'KẾT QUẢ MINI TEST'),
              h('div', { style: { fontFamily: 'Literata,serif', fontSize: '2.4rem', fontWeight: 700, color: '#8a5a12' } }, result.correct, h('span', { style: { fontSize: '1rem', color: 'var(--ink-2)' } }, ' / ' + result.total + ' câu · ' + Math.round(result.correct / Math.max(1, result.total) * 100) + '%')))
            : h('div', null, h('div', { style: { fontSize: '.8rem', fontWeight: 700, color: 'var(--ink-2)' } }, result.full ? 'ĐIỂM QUY ĐỔI THAM KHẢO' : 'ĐIỂM QUY ĐỔI CÁC PHẦN ĐÃ LÀM'),
            h('div', { style: { fontFamily: 'Literata,serif', fontSize: '2.4rem', fontWeight: 700, color: '#8a5a12' } }, result.full ? result.est1200 : result.scaled, h('span', { style: { fontSize: '1rem', color: 'var(--ink-2)' } }, ' / ' + (result.full ? 1200 : result.maxScaled)))),
          h('div', { style: { fontSize: '.92rem' } }, 'Đúng ', h('b', null, result.correct + '/' + result.total), ' câu · ' + result.minutesUsed + ' phút',
            !isMini && !result.full && result.est1200 != null ? h('div', { style: { fontSize: '.84rem', color: 'var(--ink-2)' } }, 'Nếu các phần còn lại đạt tương đương → khoảng ', h('b', null, result.est1200 + '/1.200')) : null,
            isMini ? null : h('div', { style: { fontSize: '.76rem', color: 'var(--ink-2)', marginTop: '4px' } }, 'Đề thật chấm theo độ khó từng câu (IRT) nên điểm thật có thể lệch — dùng để theo dõi tiến bộ.'),
            saved ? h('div', { style: { fontSize: '.8rem', color: '#15803d', fontWeight: 700 } }, '✓ Đã lưu kết quả.') : null)),
        h('div', { className: 'dg2-score' }, Object.keys(result.sections).map(function(k){ var s = result.sections[k];
          return h('div', { key: k }, h('span', { style: { fontSize: '.78rem', fontWeight: 700 } }, s.name), h('b', null, s.correct + '/' + s.total), h('span', { style: { fontSize: '.76rem', color: 'var(--ink-2)' } }, Math.round(s.correct / s.total * 100) + '% đúng')); })),
        (function(){ var wn = weakNanoList(qs, ans); return wn.length ? h('div', { style: { marginTop: '12px', fontSize: '.88rem' } }, h('b', null, '🔬 Kiến thức cần ôn lại: '), wn.map(function(x, i){ return h('span', { key: i, style: { display: 'inline-block', margin: '3px 6px 0 0', padding: '3px 10px', borderRadius: '999px', background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.35)' } }, x.name + ' (sai ' + x.wrong + '/' + x.total + ')'); })) : null; })())) : null,
      h('div', { className: 'dg2-wrap' },
        h('div', null,
          h('div', { className: 'dg2-sec' }, secs.map(function(s){ var done = s.idx.filter(function(i){ return ans[qs[i].index]; }).length;
            return h('button', { key: s.key, type: 'button', className: s.key === curSec ? 'on' : '', onClick: function(){ setCur(s.idx[0]); } }, s.name + ' (' + done + '/' + s.idx.length + ')'); })),
          h('div', { className: 'dg2-card' },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' } },
              h('b', null, 'Câu ' + (cur + 1) + ' · ', h('span', { style: { fontWeight: 600, color: 'var(--ink-2)' } }, sectionOf(q).name)),
              !review ? h('button', { type: 'button', className: 'dg2-b', style: { padding: '4px 10px', fontSize: '.8rem' }, onClick: function(){ var f = Object.assign({}, flag); if(f[q.index]) delete f[q.index]; else f[q.index] = 1; setFlag(f); } }, flag[q.index] ? '🚩 Bỏ đánh dấu' : '🏳 Đánh dấu xem lại') : null),
            q.groupPassage ? h('div', { className: 'dg2-pass' }, T(q.groupPassage, 'div'), (q.groupImages || []).map(function(im, k){ return h('img', { key: k, className: 'dg2-img', src: im.url, alt: '' }); })) : null,
            h('div', { className: 'dg2-stem' }, T(q.stem, 'div')),
            (q.images || []).map(function(im, k){ return h('img', { key: k, className: 'dg2-img', src: im.url, alt: '' }); }),
            (q.options || []).map(function(o){ return h('button', { key: o.key, type: 'button', className: optCls(o), disabled: review, onClick: function(){ var a = Object.assign({}, ans); a[q.index] = o.key; setAns(a); } }, h('b', null, o.key), T(o.text, 'div')); }),
            review ? h('div', { className: 'dg2-sol' }, q.nano ? h('div', { style: { fontSize: '.76rem', fontWeight: 700, color: '#8a5a12', marginBottom: '6px' } }, '🔬 Kiến thức: ' + q.nano) : null, h('b', null, ans[q.index] ? (ans[q.index] === ck ? '✅ Em chọn đúng ' + ck + '. ' : '❌ Em chọn ' + ans[q.index] + ', đáp án đúng ' + ck + '. ') : '⚪ Em bỏ trống — đáp án ' + ck + '. '), q.loiGiai ? T(q.loiGiai, 'div') : h('span', { style: { color: 'var(--ink-2)' } }, 'Thầy chưa nạp lời giải.')) : null,
            h('div', { style: { display: 'flex', justifyContent: 'space-between', marginTop: '14px' } },
              h('button', { type: 'button', className: 'dg2-b', disabled: cur === 0, onClick: function(){ setCur(cur - 1); } }, '← Câu trước'),
              cur < qs.length - 1 ? h('button', { type: 'button', className: 'dg2-b p', onClick: function(){ setCur(cur + 1); } }, 'Câu sau →') : (!review ? h('button', { type: 'button', className: 'dg2-b p', onClick: function(){ finish(false); } }, 'Nộp bài') : null)))),
        h('div', null, h('div', { className: 'dg2-card', style: { position: 'sticky', top: '70px' } },
          secs.map(function(s){
            return h('div', { key: s.key }, h('div', { className: 'dg2-gh' }, s.name),
              h('div', { className: 'dg2-grid' }, s.idx.map(function(i){ var qq = qs[i], c = '';
                if(review) c = ans[qq.index] === correctKey(qq) ? 'ok' : (ans[qq.index] ? 'bad' : ''); else c = ans[qq.index] ? 'a' : '';
                if(flag[qq.index] && !review) c += ' f'; if(i === cur) c += ' c';
                return h('button', { key: i, type: 'button', className: c, onClick: function(){ setCur(i); } }, i + 1); })));
          }),
          h('div', { style: { fontSize: '.74rem', color: 'var(--ink-2)', marginTop: '10px', lineHeight: 1.5 } }, review ? '🟩 đúng · 🟥 sai · ⬜ bỏ trống' : '🟫 đã làm · 🟠 đánh dấu xem lại · khung đen: câu đang xem')))));
  }

  // ===== THÊM 27/10/2026 — MINI TEST THÍCH ỨNG: gom câu từ mọi đề ĐGNL, chọn theo phần thi + lịch sử làm bài =====
  function nanoKey(n){ return norm(n).replace(/[^a-z0-9]+/g, ' ').trim(); }
  var SEC_ORDER = ['toan', 'logic', 'kh', 'tv', 'ta', 'khac'];
  function rawSec(q){ return sectionOf({ section: q.chuDeLon || '', topic: q.dangBai || '' }); }
  function rawCorrect(q){ var o = (q.options || []).filter(function(x){ return x.isTrue; })[0]; return o ? o.key : null; }
  function refersPrev(stem){ try{ var E = window.PrepScholarEngine; return !!(E && E.refersPrevQuestion && E.refersPrevQuestion(stem)); }catch(e){ return false; } }
  // Dựng kho câu + gom thành "cụm" (câu chung dữ kiện / câu dựa vào câu trên phải đi cùng nhau)
  function buildPool(list){
    var units = [], byUid = {};
    (list || []).forEach(function(ex){
      var qs = (ex.questions || []).filter(function(q){ return q && q.type !== 'essay' && (q.options || []).length >= 2 && rawCorrect(q); });
      qs.sort(function(a, b){ return Number(a.index) - Number(b.index); });
      var cur = null, prev = null;
      qs.forEach(function(q){
        var uid = ex.id + '_q' + q.index, sec = rawSec(q);
        var dep = prev && (q.ctxFrom != null || (q.groupPassage && q.groupPassage === prev.groupPassage) || refersPrev(q.stem));
        var item = { uid: uid, exId: ex.id, index: q.index, sec: sec.key, ck: rawCorrect(q), nano: q.nanoName ? nanoKey(q.nanoName) : '', nanoName: q.nanoName || '' };
        byUid[uid] = item;
        if(dep && cur){ cur.items.push(item); }
        else { cur = { exId: ex.id, sec: sec.key, items: [item] }; units.push(cur); }
        prev = q;
      });
    });
    return { units: units, byUid: byUid };
  }
  // Lịch sử: uid → 1 (lần gần nhất đúng) / 0 (sai); suy ra cả từ bài đầy đủ cũ (answers theo số câu)
  function buildHistory(attempts, byUid){
    var st = {};
    (attempts || []).forEach(function(a){ // attempts đã sắp mới nhất trước → chỉ ghi nếu chưa có
      if(a.track !== 'dgnl' && a.track !== 'dgnl-mini' && a.track !== 'dgnl-practice' && a.track !== 'dgnl-paper') return;   // SỬA 28/11/2026 — tính cả luyện tập thích ứng + bài giấy đã chấm
      Object.keys(a.answers || {}).forEach(function(k){
        var uid = String(k).indexOf('_q') > -1 ? String(k) : String(a.examId) + '_q' + k;
        var it = byUid[uid]; if(!it || st[uid] != null) return;
        st[uid] = a.answers[k] === it.ck ? 1 : 0;
      });
    });
    return st;
  }
  // THÊM 27/10/2026 — độ thành thạo từng nano (theo lần làm gần nhất của mỗi câu): { nanoKey: { seen, ok } }
  function buildNanoStats(history, byUid){
    var ns = {};
    Object.keys(history).forEach(function(uid){ var it = byUid[uid]; if(!it || !it.nano) return; var x = ns[it.nano] = ns[it.nano] || { seen: 0, ok: 0 }; x.seen++; x.ok += history[uid]; });
    return ns;
  }
  function pickMini(pool, hist, secKeys, n, adaptive, nanoStats){
    nanoStats = nanoStats || {};
    var cand = pool.units.filter(function(u){ return secKeys.indexOf(u.sec) > -1; });
    if(!cand.length) return [];
    // trọng số từng phần: phần em yếu hơn → được nhiều câu hơn
    var acc = {}, w = {}, sumW = 0;
    secKeys.forEach(function(k){
      var seen = 0, ok = 0;
      cand.forEach(function(u){ if(u.sec !== k) return; u.items.forEach(function(it){ if(hist[it.uid] != null){ seen++; ok += hist[it.uid]; } }); });
      acc[k] = seen >= 3 ? ok / seen : null;
      w[k] = !adaptive ? 1 : (acc[k] == null ? 1.2 : 1.8 - acc[k]);
      if(!cand.some(function(u){ return u.sec === k; })) w[k] = 0;
      sumW += w[k];
    });
    var quota = {}, assigned = 0;
    secKeys.forEach(function(k){ quota[k] = Math.floor(n * w[k] / (sumW || 1)); assigned += quota[k]; });
    secKeys.slice().sort(function(a, b){ return w[b] - w[a]; }).forEach(function(k){ if(assigned < n && w[k] > 0){ quota[k]++; assigned++; } });
    function unitScore(u){
      var sc = 0; u.items.forEach(function(it){ var v = hist[it.uid]; var base = !adaptive ? 1 : (v == null ? 2 : (v === 0 ? 3 : 0.5));
        if(adaptive && it.nano){ var ns = nanoStats[it.nano]; if(!ns) base += 0.5; else if(ns.seen >= 2 && ns.ok / ns.seen < 0.6) base += 1.5; } // nano em còn yếu → ưu tiên
        sc += base; });
      return sc / u.items.length * (0.7 + Math.random() * 0.6);
    }
    var chosen = [], used = {}, total = 0;
    function take(u){ used[u.items[0].uid] = 1; chosen.push(u); total += u.items.length; }
    secKeys.forEach(function(k){
      var got = 0, us = cand.filter(function(u){ return u.sec === k; }).map(function(u){ return { u: u, s: unitScore(u) }; }).sort(function(a, b){ return b.s - a.s; });
      us.forEach(function(x){ if(got >= quota[k] || used[x.u.items[0].uid]) return; if(got + x.u.items.length > quota[k] + 2 && got > 0) return; take(x.u); got += x.u.items.length; });
    });
    if(total < n){ // thiếu → bù từ các cụm còn lại của các phần đã chọn
      cand.map(function(u){ return { u: u, s: unitScore(u) }; }).sort(function(a, b){ return b.s - a.s; }).forEach(function(x){ if(total >= n || used[x.u.items[0].uid]) return; if(total + x.u.items.length > n + 2) return; take(x.u); });
    }
    chosen.sort(function(a, b){ var d = SEC_ORDER.indexOf(a.sec) - SEC_ORDER.indexOf(b.sec); return d; });
    return chosen;
  }
  var SEC_NAMES = { toan: 'Toán học', logic: 'Logic & phân tích số liệu', kh: 'Suy luận khoa học', tv: 'Tiếng Việt', ta: 'Tiếng Anh', khac: 'Khác' };

  // ===== THÊM 19/11/2026 — TỰ TẠO ĐỀ ĐẦY ĐỦ ĐÚNG CẤU TRÚC V-ACT ĐHQG-HCM (đề minh hoạ 2025, 2026) =====
  // 120 câu · 150 phút, thứ tự như đề thật: Tiếng Việt 30 (câu 1–30) · Tiếng Anh 30 (31–60) · Toán học 30 (61–90) ·
  // Logic, phân tích số liệu 12 (91–102) · Suy luận khoa học 18 (103–120). Câu bốc từ MỌI đề ĐGNL thầy đã nạp,
  // giữ nguyên cụm câu chung dữ kiện, mỗi phần lấy ĐÚNG số câu (không lố), ưu tiên câu em chưa làm, rồi câu từng sai.
  // Phần nào ngân hàng chưa có câu thì bỏ phần đó (báo rõ), thời gian tính 1,25 phút/câu như đề thật.
  var FULL_PLAN = [
    { key: 'tv', need: 30 }, { key: 'ta', need: 30 }, { key: 'toan', need: 30 }, { key: 'logic', need: 12 }, { key: 'kh', need: 18 }
  ];
  function buildFullExam(pool, hist){
    var used = {}, parts = [], units = [], total = 0;
    FULL_PLAN.forEach(function(pl){
      var cand = pool.units.filter(function(u){ return u.sec === pl.key && u.items.length <= pl.need; });
      var have = 0; pool.units.forEach(function(u){ if(u.sec === pl.key) have += u.items.length; });
      function sc(u){ var x = 0; u.items.forEach(function(it){ var v = hist[it.uid]; x += v == null ? 3 : (v === 0 ? 2 : 1); }); return x / u.items.length + Math.random() * 1.2; }
      var ranked = cand.map(function(u){ return { u: u, s: sc(u) }; }).sort(function(a, b){ return b.s - a.s; });
      var got = 0, chosen = [];
      // lượt 1: lấy cụm vừa khít phần còn thiếu (không vượt số câu của phần)
      ranked.forEach(function(x){ var k = x.u.items[0].uid; if(used[k] || got + x.u.items.length > pl.need) return; used[k] = 1; chosen.push(x.u); got += x.u.items.length; });
      // lượt 2: còn thiếu mà cụm lớn không vừa → thử đổi 1 cụm nhỏ đã chọn lấy cụm lớn hơn cho khít
      if(got < pl.need){
        ranked.forEach(function(x){
          var k = x.u.items[0].uid; if(used[k] || got >= pl.need) return;
          var over = got + x.u.items.length - pl.need; if(over <= 0) return;
          for(var i = chosen.length - 1; i >= 0; i--){ if(chosen[i].items.length === over){ delete used[chosen[i].items[0].uid]; got -= over; chosen.splice(i, 1); used[k] = 1; chosen.push(x.u); got += x.u.items.length; break; } }
        });
      }
      parts.push({ key: pl.key, name: SEC_NAMES[pl.key], need: pl.need, have: have, got: got });
      chosen.forEach(function(u){ units.push(u); }); total += got;
    });
    return { units: units, parts: parts, total: total, full: parts.every(function(p){ return p.got === p.need; }) };
  }
  function fullPendingKey(st){ return 'dgnl-auto-' + st.id; }

  // ===== THÊM 28/11/2026 — LUYỆN TẬP THÍCH ỨNG ĐGNL (giống "Luyện tập thích ứng" Vật lí 12): làm TỪNG CÂU, chấm & xem lời giải ngay,
  // câu tiếp theo do hệ thống chọn lại sau MỖI câu theo kết quả vừa làm: ưu tiên phần thi em đang yếu, câu chưa làm, câu từng sai,
  // nano (đơn vị kiến thức) đang yếu; câu chung dữ kiện đi cùng nhau. Không giới hạn số câu, không đồng hồ.
  // Lưu vào lịch sử (track 'dgnl-practice') mỗi 10 câu và khi bấm "Kết thúc" → thầy xem ở admin, lần sau chọn câu dựa trên kết quả này.
  function Practice(props){
    var st = props.student, pool = props.pool, okList = props.list, secSel = props.sections;
    var hs = React.useState(function(){ return Object.assign({}, props.history); }); var hist = hs[0], setHist = hs[1];
    var qs0 = React.useState([]); var queue = qs0[0], setQueue = qs0[1];          // các câu của cụm hiện tại
    var ci = React.useState(0); var qi = ci[0], setQi = ci[1];
    var an = React.useState({}); var picked = an[0], setPicked = an[1];           // uid → phương án em chọn (phiên này)
    var ld = React.useState(''); var busy = ld[0], setBusy = ld[1];
    var sv = React.useState(''); var saveMsg = sv[0], setSaveMsg = sv[1];
    var sk = React.useState(0); var streak = sk[0], setStreak = sk[1];
    var seenRef = React.useRef({}), cacheRef = React.useRef({}), pendRef = React.useRef([]), t0Ref = React.useRef(Date.now()), allRef = React.useRef([]);
    var nanoStats = React.useMemo(function(){ return buildNanoStats(hist, pool.byUid); }, [hist]);

    function loadEx(id){
      if(cacheRef.current[id]) return Promise.resolve(cacheRef.current[id]);
      var ex = okList.filter(function(e){ return e.id === id; })[0];
      return live().loadSpecialExam('dgnl', ex).then(function(qs){ var m = {}; qs.forEach(function(q){ m[id + '_q' + q.index] = q; }); cacheRef.current[id] = m; return m; });
    }
    function next(){
      var left = { units: pool.units.filter(function(u){ return !seenRef.current[u.items[0].uid]; }), byUid: pool.byUid };
      if(!left.units.filter(function(u){ return secSel.indexOf(u.sec) > -1; }).length){ seenRef.current = {}; left = pool; }   // đã đi hết ngân hàng → vòng mới
      var u = pickMini(left, hist, secSel, 1, true, nanoStats)[0];
      if(!u){ setQueue([]); return; }
      seenRef.current[u.items[0].uid] = 1;
      setBusy('Đang chọn câu phù hợp…');
      loadEx(u.exId).then(function(m){
        var out = []; u.items.forEach(function(it){ var q = m[it.uid]; if(q) out.push(Object.assign({}, q, { uid: it.uid, index: it.uid })); });
        setBusy(''); if(!out.length){ next(); return; }
        setQueue(out); setQi(0);
        try{ document.querySelector('.dg2-ov').scrollTo(0, 0); }catch(e){}
      }).catch(function(){ setBusy('Không tải được câu hỏi — kiểm tra mạng rồi bấm "Câu tiếp".'); });
    }
    React.useEffect(function(){ next(); }, []);
    React.useEffect(function(){ return function(){ if(pendRef.current.length) flush(false); }; }, []);   // đóng ngang (không bấm Kết thúc) vẫn lưu câu đã làm

    function flush(final){
      var items = pendRef.current; if(!items.length){ if(final) props.onExit(); return; }
      pendRef.current = [];
      var r = score(items, items.reduce(function(m, q){ m[q.index] = picked[q.index] || q._ans; return m; }, {}));
      var sec = {}; Object.keys(r.sections).forEach(function(k){ sec[k] = { name: r.sections[k].name, correct: r.sections[k].correct, total: r.sections[k].total }; });
      var ans = {}; items.forEach(function(q){ ans[q.index] = q._ans; });
      var L = live(), mins = Math.max(1, Math.round((Date.now() - t0Ref.current) / 60000)); t0Ref.current = Date.now();
      var p = (L && L.saveSpecialAttempt) ? L.saveSpecialAttempt(st.id, { track: 'dgnl-practice', examId: 'practice', examTitle: 'Luyện tập thích ứng · ' + items.length + ' câu', correct: r.correct, total: r.total,
        pct: Math.round(r.correct / Math.max(1, r.total) * 100), sections: sec, nanos: nanoSummary(items, ans), minutesUsed: mins, answers: ans, qids: items.map(function(q){ return q.index; }) }) : Promise.resolve({ ok: false });
      p.then(function(res){ setSaveMsg(res && res.ok ? '✓ Đã lưu ' + items.length + ' câu vào lịch sử' : '⚠ Chưa lưu được — kiểm tra mạng'); if(!(res && res.ok)) pendRef.current = items.concat(pendRef.current); if(final) props.onExit(); });
    }
    function choose(o){
      var q = queue[qi]; if(!q || picked[q.index]) return;
      var ck = correctKey(q), ok = o.key === ck;
      var pk = Object.assign({}, picked); pk[q.index] = o.key; setPicked(pk);
      var h2 = Object.assign({}, hist); h2[q.uid] = ok ? 1 : 0; setHist(h2);
      setStreak(ok ? streak + 1 : 0);
      var rec = Object.assign({}, q, { _ans: o.key }); pendRef.current.push(rec); allRef.current.push(rec);
      if(allRef.current.length % 10 === 0) flush(false);
    }
    function goNext(){ if(qi < queue.length - 1) setQi(qi + 1); else next(); }

    var all = allRef.current, nOk = all.filter(function(q){ return q._ans === correctKey(q); }).length;
    var bySec = {}; all.forEach(function(q){ var s = sectionOf(q); var x = bySec[s.key] = bySec[s.key] || { name: s.name, ok: 0, n: 0 }; x.n++; if(q._ans === correctKey(q)) x.ok++; });
    var weak = Object.keys(nanoStats).map(function(k){ var x = nanoStats[k]; return { k: k, x: x }; }).filter(function(o){ return o.x.seen >= 2 && o.x.ok / o.x.seen < 0.6; })
      .sort(function(a, b){ return a.x.ok / a.x.seen - b.x.ok / b.x.seen; }).slice(0, 6);
    var nanoName = {}; Object.keys(pool.byUid).forEach(function(u){ var it = pool.byUid[u]; if(it.nano && !nanoName[it.nano]) nanoName[it.nano] = it.nanoName; });
    var q = queue[qi], done = q && picked[q.index], ck = q && correctKey(q);
    function optCls(o){ var c = 'dg2-opt'; if(done){ if(o.key === ck) c += ' ok'; else if(picked[q.index] === o.key) c += ' bad'; } return c; }

    return h('div', null,
      h('div', { className: 'dg2-top' },
        h('div', { className: 't' }, '🧠 Luyện tập thích ứng ĐGNL', h('div', { style: { fontSize: '.78rem', fontWeight: 500, color: 'var(--ink-2,#666)' } },
          'Đã làm ' + all.length + ' câu · đúng ' + nOk + (all.length ? ' (' + Math.round(nOk / all.length * 100) + '%)' : '') + (streak >= 2 ? ' · 🔥 chuỗi đúng ' + streak : '') + (saveMsg ? ' · ' + saveMsg : ''))),
        h('button', { type: 'button', className: 'dg2-b p', onClick: function(){ flush(true); } }, 'Kết thúc & lưu')),
      h('div', { className: 'dg2-wrap' },
        h('div', null,
          busy ? h('div', { className: 'dg2-card', style: { fontWeight: 700 } }, '⏳ ' + busy, /Không tải/.test(busy) ? h('div', null, h('button', { type: 'button', className: 'dg2-b', style: { marginTop: '8px' }, onClick: next }, 'Câu tiếp →')) : null) :
          !q ? h('div', { className: 'dg2-card' }, 'Chưa có câu phù hợp trong các phần đã chọn.') :
          h('div', { className: 'dg2-card' },
            h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' } },
              h('b', null, 'Câu ' + (all.length + (done ? 0 : 1)) + ' · ', h('span', { style: { fontWeight: 600, color: 'var(--ink-2)' } }, sectionOf(q).name)),
              queue.length > 1 ? h('span', { style: { fontSize: '.78rem', color: 'var(--ink-2)' } }, 'Cụm câu chung dữ kiện · ' + (qi + 1) + '/' + queue.length) : null,
              hist[q.uid] === 0 && !done ? h('span', { style: { fontSize: '.74rem', fontWeight: 700, color: '#b45309' } }, '↻ Câu em từng làm sai') : null),
            q.groupPassage ? h('div', { className: 'dg2-pass' }, T(q.groupPassage, 'div'), (q.groupImages || []).map(function(im, k){ return h('img', { key: k, className: 'dg2-img', src: im.url, alt: '' }); })) : null,
            h('div', { className: 'dg2-stem' }, T(q.stem, 'div')),
            (q.images || []).map(function(im, k){ return h('img', { key: k, className: 'dg2-img', src: im.url, alt: '' }); }),
            (q.options || []).map(function(o){ return h('button', { key: o.key, type: 'button', className: optCls(o), disabled: !!done, onClick: function(){ choose(o); } }, h('b', null, o.key), T(o.text, 'div')); }),
            done ? h('div', { className: 'dg2-sol' }, q.nano ? h('div', { style: { fontSize: '.76rem', fontWeight: 700, color: '#8a5a12', marginBottom: '6px' } }, '🔬 Kiến thức: ' + q.nano) : null,
              h('b', null, picked[q.index] === ck ? '✅ Chính xác! ' : '❌ Chưa đúng — đáp án ' + ck + '. '), q.loiGiai ? T(q.loiGiai, 'div') : h('span', { style: { color: 'var(--ink-2)' } }, 'Thầy chưa nạp lời giải.')) : null,
            done ? h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '14px' } }, h('button', { type: 'button', className: 'dg2-b p', onClick: goNext }, qi < queue.length - 1 ? 'Câu tiếp trong cụm →' : 'Câu tiếp →')) : null)),
        h('div', null, h('div', { className: 'dg2-card', style: { position: 'sticky', top: '70px' } },
          h('b', null, 'Phiên luyện này'),
          !all.length ? h('p', { style: { fontSize: '.84rem', color: 'var(--ink-2)' } }, 'Làm câu đầu tiên để bắt đầu.') :
          Object.keys(bySec).map(function(k){ var x = bySec[k], pc = Math.round(x.ok / x.n * 100);
            return h('div', { key: k, style: { margin: '8px 0' } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '.84rem' } }, h('span', null, x.name), h('b', null, x.ok + '/' + x.n)),
              h('div', { style: { height: '6px', borderRadius: '99px', background: 'var(--surface-2,#eee)', overflow: 'hidden', marginTop: '3px' } }, h('div', { style: { width: pc + '%', height: '100%', background: pc > 50 ? '#16a34a' : '#d97706' } }))); }),
          weak.length ? h('div', { style: { marginTop: '12px' } }, h('b', { style: { fontSize: '.86rem' } }, '🔬 Kiến thức đang yếu'),
            weak.map(function(o){ return h('div', { key: o.k, style: { fontSize: '.8rem', marginTop: '4px' } }, (nanoName[o.k] || o.k) + ' · ' + o.x.ok + '/' + o.x.seen); })) : null,
          h('div', { style: { fontSize: '.74rem', color: 'var(--ink-2)', marginTop: '12px', lineHeight: 1.5 } }, 'Sau mỗi câu, hệ thống chọn câu tiếp theo ưu tiên phần em còn yếu, câu chưa làm, câu từng sai và kiến thức (nano) em hay sai. Tự lưu mỗi 10 câu.')))));
  }

  function List(props){
    var st = props.student;
    var ls = React.useState(null); var list = ls[0], setList = ls[1];
    var hs = React.useState([]); var hist = hs[0], setHist = hs[1];
    var es = React.useState(null); var exam = es[0], setExam = es[1];
    var bs = React.useState(''); var busy = bs[0], setBusy = bs[1];
    var ms = React.useState(props.startTab || 'home'); var mode = ms[0], setMode = ms[1];   // SỬA 30/11/2026 — tab như Vật lí 12: home | practice | mini | full | assigned | history
    var ns = React.useState(10); var nQ = ns[0], setNQ = ns[1];
    var ps = React.useState(null); var picked = ps[0], setPicked = ps[1]; // null = mặc định tất cả phần có sẵn
    var as = React.useState(true); var adaptive = as[0], setAdaptive = as[1];

    function load(){
      var L = live(); if(!L) return;
      L.loadSpecialExamList('dgnl').then(function(r){ setList(r.ok ? r.list : { locked: r.locked, error: r.error }); });
      if(L.loadSpecialAttempts) L.loadSpecialAttempts(st.id).then(function(a){ setHist(a || []); });
    }
    React.useEffect(load, []);

    var okList = list && Array.isArray(list) ? list : null;
    var pool = React.useMemo(function(){ return okList ? buildPool(okList) : { units: [], byUid: {} }; }, [list]);
    var avail = {}; pool.units.forEach(function(u){ avail[u.sec] = (avail[u.sec] || 0) + u.items.length; });
    var secKeys = SEC_ORDER.filter(function(k){ return avail[k]; });
    var defaultSel = secKeys.filter(function(k){ return k === 'toan' || k === 'logic' || k === 'kh'; });
    if(!defaultSel.length) defaultSel = secKeys;
    var sel = (picked || defaultSel).filter(function(k){ return avail[k]; });
    var history = React.useMemo(function(){ return buildHistory(hist, pool.byUid); }, [hist, list]);
    var nanoStats = React.useMemo(function(){ return buildNanoStats(history, pool.byUid); }, [history, pool]);
    var weakNanos = Object.keys(nanoStats).filter(function(k){ return nanoStats[k].seen >= 2 && nanoStats[k].ok / nanoStats[k].seen < 0.6; }).length;
    var seenCount = Object.keys(history).length, wrongCount = Object.keys(history).filter(function(k){ return history[k] === 0; }).length;

    function toggleSec(k){ var cur = sel.slice(); var i = cur.indexOf(k); if(i > -1) cur.splice(i, 1); else cur.push(k); setPicked(cur); }

    // SỬA 19/11/2026 — "Làm cả đề": KHÔNG còn mở nguyên đề thô trong ngân hàng; hệ thống TỰ TẠO đề 120 câu
    // đúng cấu trúc V-ACT (buildFullExam). Đề đang làm dở được nhớ trên máy (dgnl-auto-…) để quay lại làm tiếp.
    function loadUids(uids){
      var need = {}; uids.forEach(function(u){ var it = pool.byUid[u]; if(it) need[it.exId] = 1; });
      return Promise.all(Object.keys(need).map(function(id){
        var ex = okList.filter(function(e){ return e.id === id; })[0];
        return live().loadSpecialExam('dgnl', ex).then(function(qs){ return { id: id, qs: qs }; });
      })).then(function(res){
        var map = {}; res.forEach(function(r){ r.qs.forEach(function(q){ map[r.id + '_q' + q.index] = q; }); });
        var out = []; uids.forEach(function(u){ var q = map[u]; if(q) out.push(Object.assign({}, q, { uid: u, index: u })); });
        return out;
      });
    }
    function pendingFull(){
      try{
        var p = JSON.parse(localStorage.getItem(fullPendingKey(st)) || 'null');
        if(!p || !p.id || !p.uids) return null;
        if(!localStorage.getItem('dgnl-draft-' + st.id + '-' + p.id) && Date.now() - (p.createdAt || 0) > 5 * 60 * 1000) return null; // đã nộp / bỏ
        return p;
      }catch(e){ return null; }
    }
    function openFull(p){
      setBusy('Đang tải đề…');
      loadUids(p.uids).then(function(qs){
        setBusy('');
        if(!qs.length){ alert('Không tải được câu hỏi — thử lại.'); return; }
        setExam({ meta: { id: p.id, generated: true, title: p.title, minutes: p.minutes }, questions: qs });
      }).catch(function(){ setBusy(''); alert('Không tải được đề — thử lại.'); });
    }
    function startFull(){
      var plan = buildFullExam(pool, history);
      if(!plan.total){ alert('Ngân hàng ĐGNL chưa có câu để tạo đề.'); return; }
      var miss = plan.parts.filter(function(p){ return p.got < p.need; });
      if(miss.length && !window.confirm('Ngân hàng chưa đủ câu để tạo đề đủ 120 câu:\n' +
          miss.map(function(p){ return '• ' + p.name + ': có ' + p.got + '/' + p.need + ' câu'; }).join('\n') +
          '\n\nVẫn tạo đề ' + plan.total + ' câu (' + Math.ceil(plan.total * 1.25) + ' phút) với các phần đang có?')) return;
      var uids = []; plan.units.forEach(function(u){ u.items.forEach(function(it){ uids.push(it.uid); }); });
      var d = new Date(), stamp = d.getDate() + '/' + (d.getMonth() + 1) + ' ' + d.getHours() + 'h' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes();
      var p = { id: 'auto-' + Date.now().toString(36), uids: uids, createdAt: Date.now(),
        title: 'Đề ĐGNL tổng hợp ' + (plan.full ? '120 câu' : plan.total + ' câu') + ' · ' + stamp,
        minutes: plan.full ? 150 : Math.max(5, Math.ceil(plan.total * 1.25)) };
      try{ localStorage.setItem(fullPendingKey(st), JSON.stringify(p)); }catch(e){}
      openFull(p);
    }

    // THÊM 27/10/2026 — xem lại các câu đã sai của một bài trong lịch sử (làm lại đọc lời giải)
    function attemptWrong(a, includeBlank){
      var res = [], seen = {};
      Object.keys(a.answers || {}).forEach(function(k){
        var uid = String(k).indexOf('_q') > -1 ? String(k) : String(a.examId) + '_q' + k, it = pool.byUid[uid];
        if(it && a.answers[k] !== it.ck && !seen[uid]){ seen[uid] = 1; res.push(uid); }
      });
      if(includeBlank && a.qids){ a.qids.forEach(function(k){ var uid = String(k).indexOf('_q') > -1 ? String(k) : String(a.examId) + '_q' + k; if(pool.byUid[uid] && !(a.answers || {})[k] && !seen[uid]){ seen[uid] = 1; res.push(uid); } }); }
      return res;
    }
    function reviewWrong(a){
      var uids = attemptWrong(a, true);
      if(!uids.length){ alert('Bài này không có câu sai để xem lại.'); return; }
      var need = {}; uids.forEach(function(u){ need[pool.byUid[u].exId] = 1; });
      setBusy('Đang tải các câu sai…');
      Promise.all(Object.keys(need).map(function(id){
        var ex = okList.filter(function(e){ return e.id === id; })[0];
        return live().loadSpecialExam('dgnl', ex).then(function(qs){ return { id: id, qs: qs }; });
      })).then(function(res){
        var map = {}; res.forEach(function(r){ r.qs.forEach(function(q){ map[r.id + '_q' + q.index] = q; }); });
        var out = [], ra = {};
        uids.forEach(function(u){ var q = map[u]; if(!q) return; out.push(Object.assign({}, q, { uid: u, index: u })); var k = Object.keys(a.answers || {}).filter(function(k){ return (String(k).indexOf('_q') > -1 ? String(k) : String(a.examId) + '_q' + k) === u; })[0]; if(k != null) ra[u] = a.answers[k]; });
        setBusy('');
        if(!out.length){ alert('Không tải được câu hỏi — thử lại.'); return; }
        setExam({ meta: { id: 'review-' + a.id, ro: true, title: 'Ôn lại câu sai · ' + (a.examTitle || 'bài làm'), minutes: 1 }, questions: out, reviewAns: ra });
      }).catch(function(){ setBusy(''); alert('Không tải được câu hỏi — thử lại.'); });
    }

    function startMini(){
      if(!sel.length){ alert('Chọn ít nhất 1 phần thi.'); return; }
      var units = pickMini(pool, history, sel, nQ, adaptive, nanoStats);
      if(!units.length){ alert('Chưa có câu phù hợp trong các phần đã chọn.'); return; }
      var need = {}; units.forEach(function(u){ need[u.exId] = 1; });
      setBusy('Đang chuẩn bị mini test…');
      Promise.all(Object.keys(need).map(function(id){
        var ex = okList.filter(function(e){ return e.id === id; })[0];
        return live().loadSpecialExam('dgnl', ex).then(function(qs){ return { id: id, qs: qs }; });
      })).then(function(res){
        var map = {}; res.forEach(function(r){ r.qs.forEach(function(q){ map[r.id + '_q' + q.index] = q; }); });
        var out = [];
        units.forEach(function(u){ u.items.forEach(function(it){ var q = map[it.uid]; if(q) out.push(Object.assign({}, q, { uid: it.uid, index: it.uid })); }); });
        setBusy('');
        if(!out.length){ alert('Không tải được câu hỏi — thử lại.'); return; }
        var mins = Math.max(5, Math.ceil(out.length * 1.25));
        setExam({ meta: { id: 'mini', mini: true, title: 'Mini test ĐGNL · ' + out.length + ' câu', minutes: mins }, questions: out });
      }).catch(function(){ setBusy(''); alert('Không tải được câu hỏi — thử lại.'); });
    }

    var ps2 = React.useState(null); var practice = ps2[0], setPractice = ps2[1];   // THÊM 28/11/2026 — đang luyện tập thích ứng
    // ================= THÊM 30/11/2026 — ĐỀ ĐƯỢC GIAO · LỊCH SỬ · TỰ CHẤM BÀI GIẤY =================
    var sgS = React.useState(null); var selfG = sgS[0], setSelfG = sgS[1];          // { rec, qs } — hộp nhập đáp án / chụp phiếu
    var opS = React.useState(''); var openH = opS[0], setOpenH = opS[1];            // dòng lịch sử đang mở chi tiết
    var assignedRecs = hist.filter(function(a){ return a.track === 'dgnl-paper-pending'; }).sort(function(a, b){ return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
    var resByPaper = {}; hist.forEach(function(a){ if(a.track === 'dgnl-paper' && a.paperId) resByPaper[a.paperId] = a; });
    var pendingN = assignedRecs.filter(function(r){ return !resByPaper[r.id]; }).length;
    var HIST_TRACKS = { dgnl: 1, 'dgnl-mini': 1, 'dgnl-practice': 1, 'dgnl-paper': 1 };
    var histAll = hist.filter(function(a){ return HIST_TRACKS[a.track]; });
    function kindOf(a){
      if(a.track === 'dgnl-mini') return { ic: '⚡', name: 'Mini test' };
      if(a.track === 'dgnl-practice') return { ic: '🧠', name: 'Luyện tập thích ứng' };
      if(a.track === 'dgnl-paper') return a.mode === 'online' ? { ic: '📋', name: 'Đề được giao · làm online' } : { ic: '🖨️', name: 'Bài làm giấy' + (a.gradedBy === 'teacher' ? ' · thầy chấm' : ' · em tự chấm') };
      return { ic: '📝', name: 'Thi thử cả đề' };
    }
    function scoreLine(a){ return (a.autoScore != null && (a.track === 'dgnl' || a.track === 'dgnl-paper')) ? a.autoScore + '/1.200 · đúng ' + a.correct + '/' + a.total : a.correct + '/' + a.total + ' câu (' + (a.pct != null ? a.pct : Math.round(a.correct / Math.max(1, a.total) * 100)) + '%)'; }
    function when(a){ try{ return new Date(a.createdAt || Date.now()).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }catch(e){ return ''; } }
    function uidOf(a, k){ return String(k).indexOf('_q') > -1 ? String(k) : String(a.examId) + '_q' + k; }
    // câu của 1 đề được giao, ĐÚNG thứ tự trên phiếu (câu đã bị xoá khỏi ngân hàng → ô giữ chỗ để số câu khớp phiếu)
    function loadAssigned(rec){
      var byEx = {}; (rec.qids || []).forEach(function(u){ var m = /^(.*)_q(.+)$/.exec(String(u)); if(m) byEx[m[1]] = 1; });
      return Promise.all(Object.keys(byEx).map(function(id){
        var ex = (okList || []).filter(function(e){ return e.id === id; })[0];
        return ex ? live().loadSpecialExam('dgnl', ex).then(function(qs){ return { id: id, qs: qs }; }).catch(function(){ return { id: id, qs: [] }; }) : Promise.resolve({ id: id, qs: [] });
      })).then(function(res){
        var map = {}; res.forEach(function(r){ r.qs.forEach(function(q){ map[r.id + '_q' + q.index] = q; }); });
        return (rec.qids || []).map(function(u){ var q = map[u]; return q ? Object.assign({}, q, { uid: String(u), index: String(u) }) : { uid: String(u), index: String(u), missing: true, stem: '(câu này đã bị xoá khỏi ngân hàng)', options: [] }; });
      });
    }
    function saveAssigned(rec, qs, ans, how, mode, mins){
      var L = live(), real = qs.filter(function(q){ return !q.missing; }), r = score(real, ans);
      var sec = {}; Object.keys(r.sections).forEach(function(k){ sec[k] = { name: r.sections[k].name, correct: r.sections[k].correct, total: r.sections[k].total }; });
      var clean = {}; real.forEach(function(q){ if(ans[q.index]) clean[q.index] = ans[q.index]; });
      var now = new Date().toISOString(), resId = 'dgnlpaper_' + rec.id;
      var data = { track: 'dgnl-paper', paperId: rec.id, examId: 'paper', examCode: rec.examCode || '', mode: mode, gradedBy: 'student', how: how,
        examTitle: (mode === 'online' ? '📋 ' : '🖨️ ') + (rec.examTitle || 'Đề ĐGNL') + ' · mã ' + (rec.examCode || ''), correct: r.correct, total: r.total, pct: Math.round(r.correct / Math.max(1, r.total) * 100),
        sections: sec, nanos: nanoSummary(real, ans), autoScore: (r.full && r.total >= 100) ? r.est1200 : null, minutesUsed: mins != null ? mins : (rec.minutes || null), answers: clean, qids: rec.qids || [],
        source: mode === 'online' ? 'online' : 'paper', createdAt: now, updatedAt: now };
      if(!L || !L.saveSpecialAttemptId) return Promise.resolve(false);
      return L.saveSpecialAttemptId(st.id, resId, data).then(function(res){
        if(!(res && res.ok)) return false;
        return L.saveSpecialAttemptId(st.id, rec.id, { gradedAt: now, resultId: resId, correct: r.correct, total: r.total }).then(function(){ return true; });
      });
    }
    function startAssigned(rec){
      setBusy('Đang tải đề thầy giao…');
      loadAssigned(rec).then(function(qs){
        setBusy('');
        var real = qs.filter(function(q){ return !q.missing; });
        if(!real.length){ alert('Không tải được câu hỏi của đề này — thử lại hoặc báo thầy.'); return; }
        setExam({ meta: { id: 'asg-' + rec.id, assigned: true, rec: rec, title: (rec.examTitle || 'Đề thầy giao') + ' · mã ' + (rec.examCode || ''), minutes: rec.minutes || Math.ceil(real.length * 1.25) }, questions: real });
      }).catch(function(){ setBusy(''); alert('Không tải được đề — thử lại.'); });
    }
    function openSelf(rec){
      setBusy('Đang tải đề để chấm…');
      loadAssigned(rec).then(function(qs){ setBusy(''); setSelfG({ rec: rec, qs: qs, prev: resByPaper[rec.id] || null }); }).catch(function(){ setBusy(''); alert('Không tải được đề — thử lại.'); });
    }
    // xem lại CẢ bài (đề được giao, bài giấy, mini, cả đề)
    function reviewAll(a){
      var uids = (a.qids && a.qids.length ? a.qids : Object.keys(a.answers || {})).map(function(k){ return uidOf(a, k); }).filter(function(u){ return pool.byUid[u]; });
      if(!uids.length){ alert('Bài này không còn câu hỏi trong ngân hàng để xem lại.'); return; }
      setBusy('Đang tải bài làm…');
      loadUids(uids).then(function(out){
        var ra = {}; Object.keys(a.answers || {}).forEach(function(k){ ra[uidOf(a, k)] = a.answers[k]; });
        setBusy('');
        if(!out.length){ alert('Không tải được câu hỏi — thử lại.'); return; }
        setExam({ meta: { id: 'rv-' + a.id, ro: true, reviewAll: true, title: 'Xem lại · ' + (a.examTitle || kindOf(a).name).replace(/^[📋🖨️]️?\s*/u, ''), minutes: 1 }, questions: out, reviewAns: ra });
      }).catch(function(){ setBusy(''); alert('Không tải được câu hỏi — thử lại.'); });
    }

    var body;
    if(practice) body = h(Practice, { student: st, pool: pool, list: okList, sections: practice.sections, history: history, onExit: function(){ setPractice(null); load(); } });
    else if(exam) body = h(Exam, { exam: exam.meta, questions: exam.questions, reviewAns: exam.reviewAns, student: st, onExit: function(){ setExam(null); load(); },
      onAssignedSave: exam.meta.assigned ? function(r, ans){ return saveAssigned(exam.meta.rec, exam.questions, ans, 'online', 'online', r.minutesUsed); } : null });
    else {
      var locked = list && !Array.isArray(list);
      // THÊM 30/11/2026 — thanh tab giống mục Luyện thi Vật lí 12 (ps-nav-tabs trong prepscholar.css)
      var tabBtn = function(k, label, badge, pulse){ return h('button', { key: k, type: 'button', className: 'ps-tab-btn ' + (mode === k ? 'active' : ''), onClick: function(){ setMode(k); } }, label,
        badge ? h('span', { className: 'ps-tab-badge' + (pulse ? ' pending-pulse' : '') }, badge) : null); };
      // số liệu tổng quan
      var secAcc = {}; Object.keys(history).forEach(function(u){ var it = pool.byUid[u]; if(!it) return; var x = secAcc[it.sec] = secAcc[it.sec] || { ok: 0, n: 0 }; x.n++; if(history[u]) x.ok++; });
      var okAll = Object.keys(history).filter(function(u){ return history[u]; }).length;
      var lastScore = histAll.filter(function(a){ return a.autoScore != null; })[0];
      var nanoName = {}; Object.keys(pool.byUid).forEach(function(u){ var it = pool.byUid[u]; if(it.nano && !nanoName[it.nano]) nanoName[it.nano] = it.nanoName; });
      var weak = Object.keys(nanoStats).map(function(k){ return { k: k, x: nanoStats[k] }; }).filter(function(o){ return o.x.seen >= 2 && o.x.ok / o.x.seen < 0.6; }).sort(function(a, b){ return a.x.ok / a.x.seen - b.x.ok / b.x.seen; }).slice(0, 6);
      function histRow(a, compact){
        var k = kindOf(a), isOpen = openH === a.id, nw = attemptWrong(a, true).length;
        return h('div', { key: a.id, style: { padding: '10px 0', borderBottom: '1px dashed var(--line,#ccc)' } },
          h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', cursor: compact ? 'default' : 'pointer' }, onClick: compact ? null : function(){ setOpenH(isOpen ? '' : a.id); } },
            h('span', { style: { fontSize: '1.3rem' } }, k.ic),
            h('div', { style: { flex: '1 1 220px', minWidth: 0 } }, h('b', null, (a.examTitle || k.name).replace(/^[📋🖨️⚡🧠]️?\s*/u, '')), h('div', { style: { fontSize: '.78rem', color: 'var(--ink-2)' } }, k.name + ' · ' + when(a) + (a.minutesUsed ? ' · ' + a.minutesUsed + ' phút' : ''))),
            h('b', { style: { color: '#8a5a12' } }, scoreLine(a)), compact ? null : h('span', { style: { color: 'var(--ink-2)' } }, isOpen ? '▾' : '▸')),
          isOpen ? h('div', { style: { margin: '8px 0 0 34px' } },
            Object.keys(a.sections || {}).length ? h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' } }, Object.keys(a.sections).map(function(s){ var x = a.sections[s];
              return h('span', { key: s, style: { fontSize: '.78rem', padding: '3px 9px', borderRadius: '999px', border: '1px solid var(--line,#ddd)' } }, x.name + ' ' + x.correct + '/' + x.total); })) : null,
            (function(){ var n = a.nanos || {}, wk = Object.keys(n).map(function(k2){ return { k: k2, w: (n[k2].total || 0) - (n[k2].correct || 0) }; }).filter(function(x){ return x.w > 0; }).sort(function(x, y){ return y.w - x.w; }).slice(0, 4);
              return wk.length ? h('div', { style: { fontSize: '.8rem', marginBottom: '8px' } }, '🔬 Sai nhiều: ' + wk.map(function(x){ return x.k + ' (' + x.w + ')'; }).join(', ')) : null; })(),
            h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
              (a.qids || Object.keys(a.answers || {}).length) && a.track !== 'dgnl-practice' ? h('button', { type: 'button', className: 'dg2-b', style: { padding: '4px 12px', fontSize: '.8rem' }, disabled: !!busy, onClick: function(){ reviewAll(a); } }, '👁 Xem lại cả bài') : null,
              nw ? h('button', { type: 'button', className: 'dg2-b', style: { padding: '4px 12px', fontSize: '.8rem' }, disabled: !!busy, onClick: function(){ reviewWrong(a); } }, '🔍 Ôn lại ' + nw + ' câu sai') : null)) : null);
      }
      var view;
      if(mode === 'home'){
        view = h('div', null,
          h('div', { className: 'ps-metrics-grid' },
            h('div', { className: 'ps-metric-card accent' }, h('div', { className: 'ps-metric-label' }, 'Điểm ĐGNL gần nhất'), h('div', { className: 'ps-metric-val' }, lastScore ? lastScore.autoScore : '—', h('span', { style: { fontSize: '.9rem', color: 'var(--muted)' } }, ' / 1.200')),
              h('div', { className: 'ps-metric-sub' }, lastScore ? 'Quy đổi tham khảo · ' + when(lastScore) : 'Làm 1 đề đủ 120 câu (online hoặc giấy) để có điểm quy đổi')),
            h('div', { className: 'ps-metric-card good' }, h('div', { className: 'ps-metric-label' }, 'Tỉ lệ đúng'), h('div', { className: 'ps-metric-val' }, seenCount ? Math.round(okAll / seenCount * 100) + '%' : '—'),
              h('div', { className: 'ps-metric-sub' }, seenCount ? okAll + '/' + seenCount + ' câu đã làm (lần gần nhất mỗi câu)' : 'Chưa làm câu nào')),
            h('div', { className: 'ps-metric-card' }, h('div', { className: 'ps-metric-label' }, 'Kiến thức cần ôn'), h('div', { className: 'ps-metric-val' }, weakNanos), h('div', { className: 'ps-metric-sub' }, 'đơn vị kiến thức (nano) em hay sai')),
            h('div', { className: 'ps-metric-card' + (pendingN ? ' accent' : '') }, h('div', { className: 'ps-metric-label' }, 'Đề được giao'), h('div', { className: 'ps-metric-val' }, pendingN, h('span', { style: { fontSize: '.9rem', color: 'var(--muted)' } }, ' / ' + assignedRecs.length)),
              h('div', { className: 'ps-metric-sub' }, pendingN ? 'đề thầy giao em chưa làm — mở tab 📋 Đề được giao' : (assignedRecs.length ? 'Đã làm hết đề thầy giao 🎉' : 'Chưa có đề nào')))),
          h('div', { className: 'dg2-card', style: { marginTop: '14px' } }, h('b', null, '📊 Kết quả theo phần thi'),
            !Object.keys(secAcc).length ? h('p', { style: { color: 'var(--ink-2)', fontSize: '.86rem' } }, 'Làm Luyện tập thích ứng hoặc Mini test để thấy em mạnh / yếu phần nào.') :
            SEC_ORDER.filter(function(k){ return secAcc[k]; }).map(function(k){ var x = secAcc[k], pc = Math.round(x.ok / x.n * 100);
              return h('div', { key: k, style: { margin: '10px 0' } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '.88rem' } }, h('span', null, SEC_NAMES[k]), h('b', null, pc + '% · ' + x.ok + '/' + x.n)),
                h('div', { style: { height: '8px', borderRadius: '99px', background: 'var(--surface-2,#eee)', overflow: 'hidden', marginTop: '4px' } }, h('div', { style: { width: pc + '%', height: '100%', background: pc > 50 ? '#16a34a' : '#d97706' } }))); })),
          weak.length ? h('div', { className: 'dg2-card', style: { marginTop: '14px' } }, h('b', null, '🔬 Kiến thức đang yếu'),
            h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', margin: '8px 0' } }, weak.map(function(o){ return h('span', { key: o.k, style: { fontSize: '.82rem', padding: '4px 10px', borderRadius: '999px', background: 'rgba(220,38,38,.08)', border: '1px solid rgba(220,38,38,.35)' } }, (nanoName[o.k] || o.k) + ' · ' + o.x.ok + '/' + o.x.seen); })),
            h('button', { type: 'button', className: 'dg2-b p', onClick: function(){ setMode('practice'); } }, '🧠 Luyện ngay ➔')) : null,
          h('div', { className: 'dg2-card', style: { marginTop: '14px' } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } }, h('b', null, '🕓 Bài làm gần đây'), histAll.length > 5 ? h('button', { type: 'button', className: 'dg2-b', style: { padding: '4px 12px', fontSize: '.8rem' }, onClick: function(){ setMode('history'); } }, 'Xem tất cả ' + histAll.length + ' ➔') : null),
            histAll.length ? histAll.slice(0, 5).map(function(a){ return histRow(a, true); }) : h('p', { style: { color: 'var(--ink-2)', fontSize: '.86rem' } }, 'Chưa có bài nào.')));
      } else if(mode === 'assigned'){
        view = !assignedRecs.length ? h('div', { className: 'dg2-card', style: { textAlign: 'center', padding: '36px' } }, h('div', { style: { fontSize: '2.4rem' } }, '📋'), h('h4', null, 'Chưa có đề nào được giao'), h('p', { style: { color: 'var(--ink-2)', fontSize: '.86rem' } }, 'Khi thầy giao đề ĐGNL cho em (làm online hoặc in giấy), đề sẽ hiện ở đây.')) :
          h('div', null, assignedRecs.slice().sort(function(a, b){ return (resByPaper[a.id] ? 1 : 0) - (resByPaper[b.id] ? 1 : 0); }).map(function(rec){
            var res = resByPaper[rec.id], byTeacher = res && res.gradedBy === 'teacher';
            return h('div', { key: rec.id, className: 'dg2-card', style: { marginBottom: '10px', borderLeft: '4px solid ' + (res ? '#16a34a' : '#b88a3e') } },
              h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '4px' } },
                h('span', { className: 'ps-q-badge' }, rec.common ? 'Đề chung' : 'Cá nhân hoá'),
                h('b', null, rec.examTitle || 'Đề ĐGNL'),
                res ? h('span', { style: { fontSize: '.8rem', fontWeight: 700, color: '#15803d' } }, '✅ ' + scoreLine(res)) : h('span', { style: { fontSize: '.8rem', fontWeight: 700, color: '#b45309' } }, '⏳ Chưa làm')),
              h('div', { style: { fontSize: '.8rem', color: 'var(--ink-2)', marginBottom: '10px' } }, 'Mã đề ' + (rec.examCode || '—') + ' · ' + (rec.n || (rec.qids || []).length) + ' câu · ' + (rec.minutes || '') + ' phút · giao ' + when(rec) + (rec.printed ? ' · có bản in giấy' : '') +
                (res ? ' · ' + kindOf(res).name.replace('Đề được giao · ', '') + (res.how === 'scan' ? ' (chụp phiếu)' : res.mode === 'paper' ? ' (nhập đáp án)' : '') : '')),
              h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                !res ? h('button', { type: 'button', className: 'dg2-b p', disabled: !!busy, onClick: function(){ startAssigned(rec); } }, '💻 Làm online ➔') : h('button', { type: 'button', className: 'dg2-b p', disabled: !!busy, onClick: function(){ reviewAll(res); } }, '👁 Xem lại bài'),
                !byTeacher ? h('button', { type: 'button', className: 'dg2-b', disabled: !!busy, onClick: function(){ openSelf(rec); }, title: 'Em làm trên giấy: gõ nhanh đáp án hoặc chụp phiếu tô để tự chấm' }, res && res.mode === 'paper' ? '✏️ Sửa bài giấy' : '🖨️ Làm giấy: nhập / chụp phiếu') : h('span', { style: { fontSize: '.8rem', color: 'var(--ink-2)', alignSelf: 'center' } }, '👨‍🏫 Thầy đã chấm bài giấy này'),
                res && attemptWrong(res, true).length ? h('button', { type: 'button', className: 'dg2-b', disabled: !!busy, onClick: function(){ reviewWrong(res); } }, '🔍 Ôn lại ' + attemptWrong(res, true).length + ' câu sai') : null));
          }));
      } else if(mode === 'history'){
        view = h('div', { className: 'dg2-card' }, h('b', null, '🕓 Lịch sử bài làm ĐGNL (' + histAll.length + ')'),
          h('div', { style: { fontSize: '.8rem', color: 'var(--ink-2)', margin: '4px 0 6px' } }, 'Gồm Luyện tập thích ứng, Mini test, Thi thử cả đề, Đề được giao (online) và Bài làm giấy. Bấm vào từng bài để xem từng phần, xem lại cả bài hoặc ôn câu sai.'),
          histAll.length ? histAll.map(function(a){ return histRow(a, false); }) : h('p', { style: { color: 'var(--ink-2)' } }, 'Chưa có bài nào.'));
      } else if(mode === 'practice'){
        view = h('div', { className: 'dg2-card' },
          h('b', { style: { fontSize: '1.02rem' } }, '🧠 Luyện tập thích ứng — từng câu, chấm ngay'),
          h('div', { style: { fontSize: '.86rem', color: 'var(--ink-2)', margin: '4px 0 10px', lineHeight: 1.55 } }, 'Làm từng câu, chọn xong là biết đúng/sai và đọc lời giải ngay. Sau mỗi câu hệ thống chọn câu tiếp theo phù hợp với em: phần đang yếu, câu chưa làm, câu từng sai, kiến thức hay sai. Không giới hạn thời gian, dừng lúc nào cũng được.'),
          h('b', null, 'Luyện phần'),
          h('div', { className: 'dg2-sec', style: { marginTop: '8px' } }, secKeys.map(function(k){ return h('button', { key: k, type: 'button', className: sel.indexOf(k) > -1 ? 'on' : '', onClick: function(){ toggleSec(k); } }, SEC_NAMES[k] + ' (' + avail[k] + ')'); })),
          h('div', { style: { fontSize: '.78rem', color: 'var(--ink-2)', margin: '0 0 12px' } }, 'Em đã làm ' + seenCount + ' câu' + (wrongCount ? ', ' + wrongCount + ' câu sai gần nhất sẽ được ưu tiên làm lại' : '') + (weakNanos ? '; ' + weakNanos + ' kiến thức (nano) cần ôn thêm.' : '.')),
          h('button', { type: 'button', className: 'dg2-b p', disabled: !!busy || !sel.length, onClick: function(){ if(!sel.length){ alert('Chọn ít nhất 1 phần.'); return; } setPractice({ sections: sel.slice() }); } }, 'Bắt đầu luyện ➔'));
      } else if(mode === 'mini'){
        view = h('div', { className: 'dg2-card' },
          h('b', { style: { fontSize: '1.02rem' } }, '⚡ Mini test thích ứng'),
          h('div', { style: { fontSize: '.86rem', color: 'var(--ink-2)', margin: '4px 0 10px' } }, 'Bài ngắn có tính giờ, chấm khi nộp. Câu được chọn theo kết quả luyện của em.'),
          h('b', null, 'Chọn phần thi'),
          h('div', { className: 'dg2-sec', style: { marginTop: '8px' } }, secKeys.map(function(k){ return h('button', { key: k, type: 'button', className: sel.indexOf(k) > -1 ? 'on' : '', onClick: function(){ toggleSec(k); } }, SEC_NAMES[k] + ' (' + avail[k] + ')'); })),
          h('b', null, 'Số câu'),
          h('div', { style: { display: 'flex', gap: '8px', margin: '8px 0 12px', flexWrap: 'wrap' } }, [5, 10, 20, 30].map(function(n){ return h('button', { key: n, type: 'button', className: 'dg2-b' + (nQ === n ? ' p' : ''), onClick: function(){ setNQ(n); } }, n + ' câu · ~' + Math.max(5, Math.ceil(n * 1.25)) + ' phút'); })),
          h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', fontSize: '.9rem', cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: adaptive, onChange: function(e){ setAdaptive(e.target.checked); } }), 'Thích ứng: ưu tiên câu em chưa làm, câu từng sai, và phần em còn yếu'),
          h('div', { style: { fontSize: '.78rem', color: 'var(--ink-2)', margin: '8px 0 12px' } }, 'Câu chung dữ kiện luôn đi cùng nhau (số câu có thể lệch 1–2 câu).'),
          h('button', { type: 'button', className: 'dg2-b p', disabled: !!busy || !sel.length, onClick: startMini }, 'Bắt đầu mini test ➔'));
      } else {
        view = (function(){
          var plan = buildFullExam(pool, history), pend = pendingFull();
          return h('div', { className: 'dg2-card' },
            h('b', { style: { fontSize: '1.02rem' } }, '📝 Thi thử cả đề chuẩn ĐGNL ĐHQG-HCM (V-ACT)'),
            h('div', { style: { fontSize: '.86rem', color: 'var(--ink-2)', margin: '4px 0 10px', lineHeight: 1.55 } }, 'Mỗi lần bấm, hệ thống tự tạo một đề mới 120 câu · 150 phút đúng cấu trúc đề thật, bốc từ toàn bộ ngân hàng ĐGNL của thầy (ưu tiên câu em chưa làm). Câu chung dữ kiện luôn đi cùng nhau.'),
            h('div', { className: 'dg2-score', style: { marginTop: 0 } }, plan.parts.map(function(p){
              return h('div', { key: p.key }, h('span', { style: { fontSize: '.78rem', fontWeight: 700 } }, p.name), h('b', { style: { color: p.got === p.need ? 'inherit' : '#b45309' } }, p.got + '/' + p.need),
                h('span', { style: { fontSize: '.74rem', color: 'var(--ink-2)' } }, p.got === p.need ? 'đủ câu' : (p.have ? 'ngân hàng còn thiếu' : 'chưa có câu'))); })),
            !plan.full && plan.total ? h('div', { style: { fontSize: '.8rem', color: '#b45309', marginTop: '8px' } }, 'Ngân hàng chưa đủ câu cho cả 120 câu — đề sẽ gồm ' + plan.total + ' câu của các phần đang có, thời gian ' + Math.max(5, Math.ceil(plan.total * 1.25)) + ' phút.') : null,
            h('div', { style: { display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' } },
              pend ? h('button', { type: 'button', className: 'dg2-b', disabled: !!busy, onClick: function(){ openFull(pend); } }, '↻ Làm tiếp đề đang làm dở') : null,
              h('button', { type: 'button', className: 'dg2-b p', disabled: !!busy || !plan.total, onClick: function(){
                if(pend && !window.confirm('Em đang có một đề làm dở. Tạo đề mới thì đề cũ sẽ bỏ, không lưu kết quả. Tiếp tục?')) return;
                if(pend){ try{ localStorage.removeItem('dgnl-draft-' + st.id + '-' + pend.id); }catch(e){} }
                startFull(); } }, 'Tạo đề mới & vào thi ➔')));
        })();
      }
      body = h('div', null,
        h('div', { className: 'dg2-top' }, h('div', { className: 't' }, '🎯 Luyện thi Đánh giá năng lực ĐHQG-HCM', h('div', { style: { fontSize: '.78rem', fontWeight: 500, color: 'var(--ink-2,#666)' } }, (st.name || '') + ' · V-ACT 120 câu · 150 phút')), h('button', { type: 'button', className: 'dg2-b', onClick: props.onClose }, '✕ Đóng')),
        h('div', { style: { maxWidth: '980px', margin: '0 auto', padding: '16px' } },
          busy ? h('div', { className: 'dg2-card', style: { marginBottom: '12px', fontWeight: 700 } }, '⏳ ' + busy) : null,
          !list ? h('div', { className: 'dg2-card' }, 'Đang tải…') :
          locked ? h('div', { className: 'dg2-card' }, list.locked ? 'Em cần được thầy mở khoá chức năng này.' : ('Không tải được đề (' + (list.error || 'lỗi') + ') — thử lại sau.')) :
          h('div', null,
            h('div', { className: 'ps-nav-tabs' },
              tabBtn('home', '🏠 Tổng quan'), tabBtn('practice', '🧠 Luyện tập thích ứng'), tabBtn('mini', '⚡ Mini test'), tabBtn('full', '📝 Thi thử cả đề'),
              tabBtn('assigned', '📋 Đề được giao', pendingN || (assignedRecs.length || null), !!pendingN), tabBtn('history', '🕓 Lịch sử', histAll.length || null)),
            view)),
        selfG ? h(SelfGrade, { rec: selfG.rec, qs: selfG.qs, prev: selfG.prev, onClose: function(){ setSelfG(null); },
          onSave: function(ans, how){ return saveAssigned(selfG.rec, selfG.qs, ans, how, 'paper').then(function(ok){ if(ok){ setSelfG(null); load(); } return ok; }); } }) : null);
    }
    return h('div', { className: 'dg2-ov' }, body); // SỬA 27/10/2026 — trước đây 'dg2-fs' (không có CSS) → danh sách nằm cuối trang, em không thấy
  }

  // ===== THÊM 30/11/2026 — EM TỰ CHẤM BÀI GIẤY của đề được giao: gõ nhanh đáp án, bấm chọn từng câu, hoặc CHỤP / CHỌN ẢNH PHIẾU TÔ
  // (đọc bằng paper-omr.js — đúng loại phiếu thầy in: có SBD + mã đề in sẵn). Kiểm tra mã đề trên phiếu có đúng đề của em không.
  function SelfGrade(props){
    var rec = props.rec, qs = props.qs, OMR = window.OPC_OMR;
    var as = React.useState(function(){ var a = {}; var p = props.prev; if(p && p.answers) Object.keys(p.answers).forEach(function(k){ a[k] = p.answers[k]; }); return a; }); var ans = as[0], setAns = as[1];
    var us = React.useState({}); var unsure = us[0], setUnsure = us[1];
    var qk = React.useState(''); var quick = qk[0], setQuick = qk[1];
    var ms = React.useState(null); var msg = ms[0], setMsg = ms[1];
    var hw = React.useState('entry'); var how = hw[0], setHow = hw[1];
    var sv = React.useState(false); var saving = sv[0], setSaving = sv[1];
    var L = OMR ? OMR.layoutSheet(qs.length, 0, 0, rec.sheet === 'id5' ? { withId: true, wideI: true } : undefined) : null;
    function setOne(q, k){ var n = Object.assign({}, ans); if(n[q.index] === k) delete n[q.index]; else n[q.index] = k; setAns(n); if(unsure[q.index]){ var u = Object.assign({}, unsure); delete u[q.index]; setUnsure(u); } }
    function applyQuick(){
      var str = quick.toUpperCase().replace(/[^ABCD.\-_ ]/g, ''), n = Object.assign({}, ans);
      qs.forEach(function(q, i){ var ch = str[i]; if(ch === undefined) return; if('ABCD'.indexOf(ch) > -1) n[q.index] = ch; else delete n[q.index]; });
      setAns(n); setMsg({ ok: 'Đã điền ' + Math.min(str.length, qs.length) + ' câu từ chuỗi gõ nhanh.' });
    }
    function onPhoto(e){
      var f = e.target.files && e.target.files[0]; e.target.value = '';
      if(!f || !OMR || !L){ if(!OMR) setMsg({ err: 'Chưa tải được bộ đọc phiếu — tải lại trang.' }); return; }
      setMsg({ ok: 'Đang đọc phiếu…' });
      var url = URL.createObjectURL(f), img = new Image();
      img.onload = function(){ setTimeout(function(){
        try{
          var sc = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
          var cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * sc); cv.height = Math.round(img.naturalHeight * sc);
          var ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0, cv.width, cv.height);
          var res = OMR.readSheet(ctx.getImageData(0, 0, cv.width, cv.height), L); URL.revokeObjectURL(url);
          if(!res.ok){ setMsg({ err: res.error + ' — chụp lại thẳng, đủ sáng, thấy trọn 4 ô vuông đen ở góc.' }); return; }
          var warn = '';
          if(L.withId && res.id && res.id.code && res.id.code.value != null && String(res.id.code.value) !== String(rec.examCode)) warn = ' ⚠️ Phiếu ghi mã đề ' + res.id.code.text + ', còn đề này mã ' + rec.examCode + ' — em kiểm tra đúng phiếu chưa.';
          var n = {}, un = {};
          qs.forEach(function(q, i){ if(res.answers.I[i]) n[q.index] = res.answers.I[i]; if(res.unsure.I[i]) un[q.index] = 1; });
          setAns(n); setUnsure(un); setHow('scan');
          setMsg({ ok: '✅ Đã đọc phiếu: ' + Object.keys(n).length + '/' + qs.length + ' câu có tô.' + (Object.keys(un).length ? ' Có ' + Object.keys(un).length + ' câu máy chưa chắc (ô vàng) — em xem lại.' : ' Em soát lại rồi bấm Chấm & lưu.') + warn, warn: !!warn });
        }catch(err){ setMsg({ err: 'Lỗi khi đọc ảnh: ' + (err && err.message) }); }
      }, 30); };
      img.onerror = function(){ setMsg({ err: 'Không mở được ảnh này — chụp lại (JPG/PNG).' }); };
      img.src = url;
    }
    function save(){
      var nA = Object.keys(ans).length;
      if(!window.confirm((nA < qs.length ? 'Em mới nhập ' + nA + '/' + qs.length + ' câu (câu trống tính sai). ' : '') + 'Chấm và lưu kết quả bài giấy?')) return;
      setSaving(true);
      props.onSave(ans, how).then(function(ok){ setSaving(false); if(!ok) setMsg({ err: 'Chưa lưu được — kiểm tra mạng rồi thử lại.' }); });
    }
    var chip = function(q, k){ var on = ans[q.index] === k; return h('button', { key: k, type: 'button', onClick: function(){ setOne(q, k); }, style: { width: '28px', height: '28px', borderRadius: '50%', fontWeight: 700, fontSize: '.78rem', cursor: 'pointer', padding: 0,
      border: on ? '2px solid var(--ink,#111)' : '1px solid var(--line,#ccc)', background: on ? 'var(--ink,#111)' : 'var(--surface,#fff)', color: on ? 'var(--surface,#fff)' : 'var(--ink-2,#555)' } }, k); };
    return h('div', { style: { position: 'fixed', inset: 0, zIndex: 3700, background: 'rgba(10,12,16,.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '16px', overflow: 'auto' }, onClick: function(e){ if(e.target === e.currentTarget && !saving) props.onClose(); } },
      h('div', { className: 'dg2-card', style: { width: 'min(860px,100%)', boxShadow: '0 20px 60px rgba(0,0,0,.35)' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '10px', alignItems: 'flex-start' } },
          h('div', null, h('b', { style: { fontSize: '1.08rem' } }, '🖨️ Chấm bài làm giấy'), h('div', { style: { fontSize: '.82rem', color: 'var(--ink-2)' } }, (rec.examTitle || '') + ' · mã đề ' + (rec.examCode || '') + ' · ' + qs.length + ' câu')),
          h('button', { type: 'button', className: 'dg2-b', onClick: props.onClose }, '✕')),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '12px 0' } },
          h('label', { className: 'dg2-b p', style: { cursor: 'pointer' } }, '📷 Chụp / chọn ảnh phiếu', h('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' }, onChange: onPhoto })),
          h('input', { value: quick, onChange: function(e){ setQuick(e.target.value); }, placeholder: 'Gõ nhanh: ABDC CBA… (dấu . = bỏ trống)', style: { flex: '1 1 220px', padding: '8px 10px', borderRadius: '9px', border: '1px solid var(--line,#ccc)', fontFamily: 'ui-monospace,monospace', background: 'var(--surface,#fff)', color: 'inherit' } }),
          h('button', { type: 'button', className: 'dg2-b', onClick: applyQuick, disabled: !quick.trim() }, 'Điền')),
        msg ? h('div', { style: { fontSize: '.86rem', padding: '8px 10px', borderRadius: '9px', marginBottom: '10px', background: msg.err ? 'rgba(220,38,38,.08)' : msg.warn ? 'rgba(234,179,8,.14)' : 'rgba(22,163,74,.08)' } }, msg.err || msg.ok) : null,
        h('div', { style: { fontSize: '.8rem', color: 'var(--ink-2)', marginBottom: '8px' } }, 'Đã nhập ' + Object.keys(ans).length + '/' + qs.length + ' câu. Bấm vào chữ cái để chọn / bỏ chọn.'),
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(170px,1fr))', gap: '4px 10px', maxHeight: '52vh', overflow: 'auto', padding: '2px' } },
          qs.map(function(q, i){ return h('div', { key: q.index, style: { display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 6px', borderRadius: '8px', border: unsure[q.index] ? '2px solid #eab308' : '1px solid transparent', opacity: q.missing ? 0.4 : 1 } },
            h('b', { style: { width: '30px', textAlign: 'right', fontSize: '.8rem', marginRight: '4px' } }, (i + 1) + '.'), ['A', 'B', 'C', 'D'].map(function(k){ return chip(q, k); })); })),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' } },
          h('button', { type: 'button', className: 'dg2-b', onClick: props.onClose, disabled: saving }, 'Huỷ'),
          h('button', { type: 'button', className: 'dg2-b p', onClick: save, disabled: saving }, saving ? 'Đang lưu…' : '✅ Chấm & lưu'))));
  }
  var host;
  function openList(student, startTab){
    if(!student || !student.id) return;
    ensureCss();
    if(!host){ host = document.createElement('div'); host.id = 'dgnl-host'; document.body.appendChild(host); }
    function close(){ try{ ReactDOM.unmountComponentAtNode(host); }catch(e){} }
    try{ ReactDOM.unmountComponentAtNode(host); }catch(e){}
    ReactDOM.render(h(List, { student: student, onClose: close, startTab: startTab || null }), host);
  }
  window.OPC_DGNL = { tex: tex, SEC_NAMES: SEC_NAMES, SEC_ORDER: SEC_ORDER, CSS: CSS, openList: openList,   // SỬA 28/11/2026 — admin dùng tex/tên phần để in đề ĐGNL
     _score: score, _nanoSummary: nanoSummary, _sectionOf: sectionOf, _buildPool: buildPool, _buildHistory: buildHistory, _pickMini: pickMini, _buildNanoStats: buildNanoStats, _buildFullExam: buildFullExam };
})(window);
