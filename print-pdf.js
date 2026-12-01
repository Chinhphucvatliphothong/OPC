/**
 * print-pdf.js — THÊM 1/12/2026: "🖨 In / Lưu PDF" đáp án + lời giải của MỘT lượt làm bài.
 *  • Dùng chung cho trang học sinh (tab 🕓 Lịch sử › Xem lại, màn hình kết quả) và admin (Xem lại bài làm).
 *  • Không cần thư viện PDF: in đúng phần màn hình đang hiện (công thức KaTeX, hình, lời giải đã vẽ sẵn) bằng hộp thoại
 *    In của trình duyệt → chọn "Lưu dưới dạng PDF" (máy tính) / "Lưu vào Tệp" (iPhone, iPad) hoặc in thẳng ra giấy.
 *  • Tự thêm đầu trang (tên học sinh, tên bài, ngày, điểm) + BẢNG ĐÁP ÁN NHANH; mở hết các mục "💡 Lời giải" đang thu gọn;
 *    ẩn nút bấm, video, lớp viết tay; luôn in nền trắng chữ đen (kể cả đang để giao diện tối). In xong trả lại như cũ.
 * Dùng: window.OPC_PRINT.print({ target: phầnTử, title, info: [['Học sinh','…'], …], keyRows: [{ n, part, mine, key, ok }],
 *        wrongOnly: true|false (ẩn câu đúng — chỉ dùng cho màn kết quả học sinh: thẻ .ps-solution-card.correct) })
 */
(function(window, document){
  'use strict';
  var CSS = '' +
    '.opc-print-only{display:none;}' +
    '@media print{' +
      '@page{size:A4;margin:12mm 11mm 14mm;}' +
      'html.opc-printing,html.opc-printing body{background:#fff !important;color:#111 !important;height:auto !important;overflow:visible !important;}' +
      'html.opc-printing{--surface:#fff;--surface-2:#f3f4f1;--ink:#111;--ink-2:#333;--muted:#555;--line:#cfd3c8;--good:#137a13;--critical:#b42318;}' +
      'html.opc-printing .opc-print-hide{display:none !important;}' +
      'html.opc-printing .opc-print-path,html.opc-printing .opc-print-target{position:static !important;inset:auto !important;transform:none !important;' +
        'overflow:visible !important;max-height:none !important;height:auto !important;min-height:0 !important;width:auto !important;max-width:none !important;' +
        'box-shadow:none !important;backdrop-filter:none !important;background:#fff !important;margin:0 !important;padding:0 !important;border:0 !important;zoom:1 !important;}' +
      'html.opc-printing .opc-print-target button,html.opc-printing .opc-print-target iframe,html.opc-printing .opc-print-target video,' +
        'html.opc-printing .opc-print-target canvas,html.opc-printing .opc-print-target .no-print,html.opc-printing .opc-print-target .tr-fsbar{display:none !important;}' +
      'html.opc-printing .opc-print-target details>summary{list-style:none;}' +
      'html.opc-printing .opc-print-target details>summary::-webkit-details-marker{display:none;}' +
      'html.opc-printing .opc-print-target .sm-modal-head,html.opc-printing .opc-print-target .hv-toolbar{display:none !important;}' +
      'html.opc-printing.opc-print-wrong-only .ps-solution-card.correct{display:none !important;}' +
      'html.opc-printing .opc-print-only{display:block !important;}' +
      'html.opc-printing .ps-solution-card,html.opc-printing .hv-q,html.opc-printing [data-hvi]{break-inside:avoid;page-break-inside:avoid;}' +
      'html.opc-printing .ps-choice-item,html.opc-printing .hv-opt,html.opc-printing tr,html.opc-printing img,html.opc-printing svg,html.opc-printing .katex-display{break-inside:avoid;page-break-inside:avoid;}' +
      'html.opc-printing img{max-width:100% !important;}' +
      'html.opc-printing *{-webkit-print-color-adjust:exact;print-color-adjust:exact;animation:none !important;transition:none !important;}' +
    '}' +
    '.opc-ph{font-family:"Be Vietnam Pro",system-ui,sans-serif;color:#111;margin:0 0 14px;}' +
    '.opc-ph-top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:6px;margin-bottom:8px;}' +
    '.opc-ph-brand{font:800 15px "Be Vietnam Pro",system-ui,sans-serif;letter-spacing:.02em;}' +
    '.opc-ph-brand span{color:#8f5714;}' +
    '.opc-ph-title{font:800 17px "Be Vietnam Pro",system-ui,sans-serif;margin:2px 0 0;}' +
    '.opc-ph-info{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:12.5px;margin:4px 0 10px;}' +
    '.opc-ph-key{width:100%;border-collapse:collapse;font-size:11.5px;margin:6px 0 4px;}' +
    '.opc-ph-key th,.opc-ph-key td{border:1px solid #999;padding:3px 5px;text-align:center;}' +
    '.opc-ph-key th{background:#eee;}' +
    '.opc-ph-key td.bad{color:#b42318;font-weight:700;}' +
    '.opc-ph-key td.ok{color:#137a13;font-weight:700;}' +
    '.opc-ph-note{font-size:11px;color:#555;margin-top:4px;}';

  function ensureStyle(){
    if(document.getElementById('opc-print-style')) return;
    var st = document.createElement('style'); st.id = 'opc-print-style'; st.textContent = CSS; document.head.appendChild(st);
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today(){ var d = new Date(); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }

  // Bảng đáp án nhanh: chia 10 câu mỗi bảng để vừa khổ A4 dọc.
  function keyTable(rows){
    if(!rows || !rows.length) return '';
    var out = '', per = 10;
    for(var i = 0; i < rows.length; i += per){
      var part = rows.slice(i, i + per);
      out += '<table class="opc-ph-key"><tr><th>Câu</th>' + part.map(function(r){ return '<th>' + esc(r.n) + '</th>'; }).join('') + '</tr>' +
        '<tr><th>Em làm</th>' + part.map(function(r){ return '<td class="' + (r.ok ? 'ok' : 'bad') + '">' + esc(r.mine == null || r.mine === '' ? '—' : r.mine) + '</td>'; }).join('') + '</tr>' +
        '<tr><th>Đáp án</th>' + part.map(function(r){ return '<td>' + esc(r.key == null || r.key === '' ? '—' : r.key) + '</td>'; }).join('') + '</tr></table>';
    }
    return out;
  }
  function headHtml(o){
    var ok = (o.keyRows || []).filter(function(r){ return r.ok; }).length, n = (o.keyRows || []).length;
    return '<div class="opc-ph-top"><div><div class="opc-ph-brand">Faraday<span>AI</span> · Đáp án &amp; lời giải</div>' +
      '<div class="opc-ph-title">' + esc(o.title || 'Bài làm') + (o.wrongOnly ? ' — các câu làm sai' : '') + '</div></div>' +
      '<div style="font-size:11px;color:#555">In ngày ' + today() + '</div></div>' +
      '<div class="opc-ph-info">' + (o.info || []).filter(function(x){ return x && x[1] != null && x[1] !== ''; })
        .map(function(x){ return '<span><b>' + esc(x[0]) + ':</b> ' + esc(x[1]) + '</span>'; }).join('') + '</div>' +
      (n ? '<div style="font-weight:700;font-size:12.5px">' + (o.wrongOnly ? 'Bảng đáp án các câu cần xem lại (' + n + ' câu)' : 'Bảng đáp án nhanh (' + ok + '/' + n + ' câu đúng hoàn toàn)') + '</div>' + keyTable(o.keyRows) +
        '<div class="opc-ph-note">Phần II ghi theo thứ tự ý a b c d (Đ = đúng, S = sai). Lời giải chi tiết từng câu ở bên dưới.</div>' : '');
  }

  var active = null;
  function cleanup(){
    if(!active) return;
    var a = active; active = null;
    var root = document.documentElement;
    root.classList.remove('opc-printing', 'opc-print-wrong-only');
    if(a.theme == null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', a.theme);
    a.hidden.forEach(function(el){ el.classList.remove('opc-print-hide'); });
    a.path.forEach(function(el){ el.classList.remove('opc-print-path'); });
    a.target.classList.remove('opc-print-target');
    a.opened.forEach(function(d){ d.open = false; });
    if(a.head && a.head.parentNode) a.head.parentNode.removeChild(a.head);
    window.removeEventListener('afterprint', cleanup);
    window.removeEventListener('focus', onFocusBack);
    if(a.scroll != null) try{ window.scrollTo(0, a.scroll); }catch(e){}
  }
  function onFocusBack(){ setTimeout(cleanup, 300); }

  function print(o){
    o = o || {};
    var target = o.target;
    if(!target || !target.parentNode){ window.alert('Chưa có nội dung để in.'); return; }
    if(active) cleanup();
    ensureStyle();
    var root = document.documentElement;
    var a = { target: target, hidden: [], path: [], opened: [], head: null, theme: root.getAttribute('data-theme'), scroll: window.pageYOffset };
    // đầu trang + bảng đáp án (chỉ hiện khi in)
    var head = document.createElement('div');
    head.className = 'opc-print-only opc-ph';
    head.innerHTML = headHtml(o);
    target.insertBefore(head, target.firstChild);
    a.head = head;
    // mở hết các mục lời giải đang thu gọn
    target.querySelectorAll('details').forEach(function(d){ if(!d.open){ d.open = true; a.opened.push(d); } });
    // ẩn mọi thứ không nằm trên đường từ <body> tới phần cần in
    target.classList.add('opc-print-target');
    var el = target;
    while(el && el !== document.body && el.parentNode){
      var par = el.parentNode;
      Array.prototype.forEach.call(par.children, function(sib){
        if(sib !== el && !/^(SCRIPT|STYLE|LINK)$/.test(sib.tagName)){ sib.classList.add('opc-print-hide'); a.hidden.push(sib); }
      });
      if(par !== document.body){ par.classList.add('opc-print-path'); a.path.push(par); }
      el = par;
    }
    root.classList.add('opc-printing');
    if(o.wrongOnly) root.classList.add('opc-print-wrong-only');
    root.setAttribute('data-theme', 'light');
    active = a;
    window.addEventListener('afterprint', cleanup);
    // một số trình duyệt điện thoại không báo "afterprint" -> dọn khi quay lại trang
    setTimeout(function(){ if(active === a) window.addEventListener('focus', onFocusBack); }, 800);
    setTimeout(function(){
      try{ window.print(); }catch(e){ cleanup(); window.alert('Trình duyệt này chưa hỗ trợ in — thử mở bằng Chrome hoặc Safari.'); }
    }, 120); // chờ trình duyệt vẽ lại giao diện sáng + lời giải vừa mở
  }

  // Ghi đáp án Phần II gọn: "ĐSĐS"
  function tfString(statements, pick){
    return (statements || []).map(function(st){
      var v = pick(st);
      return v === true ? 'Đ' : (v === false ? 'S' : '·');
    }).join('');
  }

  window.OPC_PRINT = { print: print, cleanup: cleanup, tfString: tfString };
})(window, document);
