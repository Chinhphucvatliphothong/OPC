/**
 * admin-lead5.js — THÊM 1/12/2026: 🔍 PHÂN TÍCH BÀI MINI TEST 5 PHÚT + KỊCH BẢN GỌI TƯ VẤN cho từng khách (diag_leads).
 *  • Trước đây admin chỉ thấy "8/10 câu" → không đủ để gọi tư vấn. Nay khách làm xong (bản diagnostic5.js mới) gửi kèm bài làm
 *    TỪNG CÂU (trường answers: JSON [{id, a: em chọn, c: đáp án, t: chuyên đề, l: mức độ}]) + levels (đúng/tổng theo mức độ).
 *  • Hộp thoại gồm: thông tin khách + nút Gọi/Zalo, kết quả & mức hiện tại, khoảng cách tới mục tiêu, cảnh báo (làm quá nhanh,
 *    bỏ trống, hết giờ), theo chuyên đề, theo mức độ, bảng từng câu (bấm để xem đề + lời giải), KỊCH BẢN GỌI 6 bước điền sẵn số liệu,
 *    tin nhắn Zalo soạn sẵn, ô ghi chú cuộc gọi + trạng thái (lưu vào diag_leads: callNote, status, calledAt).
 *  • Khách cũ (trước bản này) không có dữ liệu từng câu → vẫn có kịch bản dựa trên điểm + chuyên đề yếu/vững đã lưu.
 * Xuất: window.OPC_LEAD5 = { LeadModal, analyze, whyText }
 */
(function(window){
  'use strict';
  var React = window.React; if(!React){ console.error('[admin-lead5] Chưa nạp React'); return; }
  var h = React.createElement;

  var LV_NAME = { M1: 'Nhận biết', M2: 'Thông hiểu', M3: 'Vận dụng', M4: 'Vận dụng cao' };
  var LV_ORDER = ['M1', 'M2', 'M3', 'M4'];
  var STATUS = { 'new': 'Mới', contacted: 'Đã liên hệ', converted: 'Đã đăng ký học', lost: 'Không tiếp tục' };

  function phoneDigits(p){ return String(p || '').replace(/[^\d+]/g, ''); }
  function fmtPhone(p){ var d = String(p || '').replace(/\D/g, ''); if(d.indexOf('84') === 0 && d.length >= 11) d = '0' + d.slice(2); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : (d || String(p || '')); }
  function zalo(phone){ var n = String(phone || '').replace(/[\s.\-()]/g, ''); if(n.indexOf('+84') === 0) n = '84' + n.slice(3); else if(n.indexOf('0') === 0) n = '84' + n.slice(1); return n ? 'https://zalo.me/' + n : ''; }
  function copy(text){ try{ if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text); }catch(e){} var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); }catch(e){} ta.remove(); return Promise.resolve(); }
  function lastName(n){ var p = String(n || '').trim().split(/\s+/); return p[p.length - 1] || 'em'; }
  function num(x){ return String(Math.round(Number(x) * 10) / 10).replace('.', ','); }
  function mmss(sec){ sec = Math.max(0, Math.round(Number(sec) || 0)); return Math.floor(sec / 60) + ' phút ' + ('0' + (sec % 60)).slice(-2) + ' giây'; }
  function origin(){ var o = location.origin; return (o && /^https?:/.test(o)) ? o : 'https://faradayai.vn'; }
  function whenTxt(iso){
    var d = iso ? new Date(iso) : null; if(!d || isNaN(d)) return '';
    var mins = Math.round((Date.now() - d.getTime()) / 60000);
    var ago = mins < 60 ? mins + ' phút trước' : (mins < 48 * 60 ? Math.round(mins / 60) + ' giờ trước' : Math.round(mins / 1440) + ' ngày trước');
    return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) + ' (' + ago + ')';
  }
  function teacherName(){ try{ return localStorage.getItem('opc-teacher-call-name') || ''; }catch(e){ return ''; } }

  function levelOf(s10){
    if(s10 >= 8.5) return { name: 'Giỏi', color: '#0ca30c' };
    if(s10 >= 7) return { name: 'Khá – Giỏi', color: '#2f7d32' };
    if(s10 >= 5) return { name: 'Trung bình – Khá', color: '#b8790a' };
    return { name: 'Cần củng cố nền tảng', color: '#d03b3b' };
  }
  function parseList(str){
    // "Từ trường 1/2; Hạt nhân 0/1" -> [{name, right, total}]
    return String(str || '').split(';').map(function(x){ x = x.trim(); var m = x.match(/^(.*?)\s+(\d+)\/(\d+)$/); return m ? { name: m[1], right: +m[2], total: +m[3] } : (x ? { name: x } : null); }).filter(Boolean);
  }

  // ---------- phân tích 1 khách ----------
  function analyze(l){
    l = l || {};
    var list = null;
    try{ list = l.answers ? JSON.parse(l.answers) : null; }catch(e){ list = null; }
    var A = { has: !!(list && list.length), rows: [], topics: [], levels: [], wrong: [], blank: 0,
      correct: Number(l.correct) || 0, total: Number(l.total) || 0, s10: Number(l.score10) || 0, sec: Number(l.seconds) || 0, flags: [] };
    if(A.has){
      var tp = {}, lv = {};
      list.forEach(function(x, i){
        var blank = !x.a, ok = !blank && x.a === x.c, t = x.t || 'Khác', lk = x.l || '';
        var row = { n: i + 1, id: x.id, a: x.a || '', c: x.c || '', t: t, l: lk, ok: ok, blank: blank };
        A.rows.push(row);
        if(!ok) A.wrong.push(row);
        if(blank) A.blank++;
        tp[t] = tp[t] || { name: t, right: 0, total: 0, wrongLv: [] }; tp[t].total++; if(ok) tp[t].right++; else if(lk) tp[t].wrongLv.push(lk);
        if(lk){ lv[lk] = lv[lk] || { key: lk, name: LV_NAME[lk] || lk, right: 0, total: 0 }; lv[lk].total++; if(ok) lv[lk].right++; }
      });
      A.topics = Object.keys(tp).map(function(k){ var x = tp[k]; x.pct = x.right / x.total; return x; }).sort(function(a, b){ return a.pct - b.pct || b.total - a.total; });
      A.levels = LV_ORDER.filter(function(k){ return lv[k]; }).map(function(k){ var x = lv[k]; x.pct = x.right / x.total; return x; });
      if(!A.total){ A.total = A.rows.length; A.correct = A.rows.filter(function(r){ return r.ok; }).length; }
    } else {
      A.topics = parseList(l.weak).map(function(x){ x.pct = x.total ? x.right / x.total : 0; return x; })
        .concat(parseList(l.strong).map(function(x){ return { name: x.name, pct: 1 }; }));
      A.levels = parseList(l.levels).map(function(x){ x.pct = x.total ? x.right / x.total : 0; return x; });
    }
    A.level = levelOf(A.s10);
    A.strong = A.topics.filter(function(t){ return t.pct >= 0.999 && (t.total == null || t.total >= 1); }).map(function(t){ return t.name; });
    A.weakTopics = A.topics.filter(function(t){ return t.pct < 0.999; });
    var tg = parseFloat(String(l.target || '').replace(',', '.').replace(/[^\d.]/g, ''));
    A.target = isFinite(tg) ? tg : null;
    A.gap = A.target != null ? Math.round((A.target - A.s10) * 10) / 10 : null;
    A.avgSec = A.total ? A.sec / A.total : 0;
    if(A.total && A.avgSec > 0 && A.avgSec < 20) A.flags.push('Làm rất nhanh (~' + Math.round(A.avgSec) + ' giây/câu) — có thể một số câu chọn may, nên hỏi lại cách em làm.');
    if(A.blank) A.flags.push('Bỏ trống ' + A.blank + ' câu — có thể hết giờ hoặc chưa học tới phần đó.');
    if(A.sec >= 290 && A.total) A.flags.push('Dùng gần hết / hết 5 phút — tốc độ làm bài là điểm cần luyện.');
    var hiWrong = A.wrong.filter(function(r){ return r.l === 'M3' || r.l === 'M4'; }).length, loWrong = A.wrong.filter(function(r){ return r.l === 'M1' || r.l === 'M2'; }).length;
    A.pattern = !A.has ? '' : (!A.wrong.length ? 'all' : (loWrong && hiWrong ? 'mixed' : (loWrong ? 'basic' : (hiWrong ? 'apply' : ''))));
    return A;
  }

  function wrongSummary(A){
    if(!A.has) return '';
    var g = {};
    A.wrong.forEach(function(r){ g[r.t] = g[r.t] || []; g[r.t].push(r.l ? (LV_NAME[r.l] || r.l) : '?'); });
    return Object.keys(g).map(function(t){ return t + ' (' + g[t].join(', ') + ')'; }).join('; ');
  }

  // dòng mô tả ngắn cho "📌 Việc hôm nay"
  function whyText(l){
    var A = analyze(l), ws = wrongSummary(A);
    return 'Khách Mini test 5 phút: ' + A.correct + '/' + A.total + ' câu (' + num(A.s10) + 'đ · ' + A.level.name + ')' +
      (ws ? ' · sai: ' + ws : (l.weak ? ' · yếu: ' + l.weak : (A.has && !A.wrong.length ? ' · đúng hết' : ''))) +
      (l.target ? ' · mục tiêu ' + l.target : '') + ' — gọi tư vấn trong 24 giờ';
  }

  // ---------- kịch bản gọi ----------
  function callSteps(l, A){
    var ten = l.name || 'bạn', goi = lastName(l.name), thay = teacherName() || '…';
    var strongTxt = A.strong.length ? A.strong.slice(0, 3).join(', ') : '';
    var weakTxt = A.weakTopics.length ? A.weakTopics.slice(0, 3).map(function(t){ return t.name; }).join(', ') : '';
    var steps = [];
    steps.push(['Chào & lý do gọi (≤ 20 giây)',
      'Dạ em chào anh/chị, em là thầy ' + thay + ' dạy Vật lí 12 bên FaradayAI. Em gọi vì bạn ' + ten + ' vừa làm bài mini test Vật lí 5 phút trên faradayai.vn' +
      (l.createdAt ? ' lúc ' + new Date(l.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '') +
      '. Anh/chị là phụ huynh của ' + goi + ' phải không ạ? Anh/chị cho em xin 3 phút báo kết quả của ' + goi + ' nhé.',
      'Nếu học sinh nghe máy: báo kết quả ngắn cho em, rồi xin số Zalo của mẹ/bố và hỏi giờ tiện để thầy gọi.']);
    steps.push(['Báo kết quả cụ thể',
      goi + ' làm đúng ' + A.correct + '/' + A.total + ' câu' + (A.sec ? ' trong ' + mmss(A.sec) : '') + ', quy đổi ' + num(A.s10) + ' điểm — mức ' + A.level.name + '.' +
      (strongTxt ? ' ' + goi + ' đã vững phần ' + strongTxt + '.' : ''), 'Khen thật, cụ thể trước — phụ huynh nghe điểm mạnh của con thì mới mở lòng nghe phần còn hổng.']);
    var gapLine;
    if(A.pattern === 'all') gapLine = goi + ' làm đúng hết — nền rất tốt. Bài mini test chỉ có trắc nghiệm nhiều lựa chọn; đề thi thật còn phần Đúng/Sai và trả lời ngắn, câu vận dụng cao. Đó là chỗ quyết định 9 hay 10 điểm.';
    else if(A.pattern === 'basic') gapLine = 'Câu ' + goi + ' sai nằm ở mức nhận biết – thông hiểu (' + wrongSummary(A) + ') — tức là còn hổng lý thuyết, công thức nền. Phần này vá nhanh nhất, 1–2 tuần là thấy khác.';
    else if(A.pattern === 'apply') gapLine = 'Lý thuyết ' + goi + ' chắc, câu sai đều ở mức vận dụng (' + wrongSummary(A) + '). Đây đúng là loại câu phân hoá điểm 7 – 8 – 9, cần luyện dạng bài có hướng dẫn.';
    else if(A.pattern === 'mixed') gapLine = goi + ' sai ở cả câu cơ bản lẫn câu vận dụng: ' + wrongSummary(A) + '. Cần vá lý thuyết phần này trước rồi mới lên dạng bài khó.';
    else gapLine = weakTxt ? ('Phần ' + goi + ' còn mất điểm: ' + weakTxt + '.') : (goi + ' còn sai ' + Math.max(0, A.total - A.correct) + ' câu — em xem kỹ bài rồi sẽ nói cụ thể phần cần luyện.');
    steps.push(['Chỉ đúng chỗ hổng', gapLine, A.flags.length ? 'Lưu ý: ' + A.flags.join(' ') : 'Nói bằng chuyên đề + mức độ, không đọc từng câu — phụ huynh cần biết "con hổng ở đâu", không cần biết câu số mấy.']);
    steps.push(['Hỏi mục tiêu — để phụ huynh tự nói ra khoảng cách',
      'Anh/chị mong ' + goi + ' thi tốt nghiệp môn Lí được bao nhiêu điểm ạ? ' + goi + ' xét tuyển khối nào, nhắm trường nào?' +
      (A.target != null ? ' (Em ghi ' + goi + ' đặt mục tiêu ' + l.target + (A.gap > 0 ? ' — hiện còn cách khoảng ' + num(A.gap) + ' điểm' : ' — hiện đã chạm mức này, cần giữ chắc và lên thêm') + '.)' : ''),
      'Hỏi xong thì IM LẶNG nghe. Ghi lại câu trả lời ở ô ghi chú bên dưới.']);
    steps.push(['Đề xuất học thử — rủi ro bằng 0',
      'Em mời ' + goi + ' học thử FaradayAI 14 ngày miễn phí: mỗi ngày có "Bài thầy giao 10 phút" đúng phần ' + goi + ' đang hổng' + (weakTxt ? ' (' + weakTxt + ')' : '') +
      ', em theo dõi bài làm, cuối tuần gửi báo cáo cho anh/chị qua Zalo. Hết 2 tuần em gọi lại báo ' + goi + ' tiến bộ thế nào, lúc đó anh/chị mới quyết định có học tiếp không.',
      'Nếu phụ huynh hỏi giá: nói thật, ngắn; nhấn mạnh học thử trước, không mất gì.']);
    steps.push(['Chốt bằng 1 câu hỏi cụ thể',
      'Em gửi link đăng ký học thử qua Zalo số này luôn nhé anh/chị? Mình đăng ký trong 1 phút, tối nay ' + goi + ' làm được bài đầu tiên.',
      'Nếu "để chị suy nghĩ thêm": "Dạ vâng ạ. Anh/chị đang băn khoăn điều gì nhất ạ?" → ghi đúng câu trả lời vào ô ghi chú, hẹn ngày gọi lại.']);
    return steps;
  }
  function zaloMsg(l, A){
    var goi = lastName(l.name), thay = teacherName();
    var strongTxt = A.strong.slice(0, 3).join(', '), weakTxt = A.weakTopics.slice(0, 3).map(function(t){ return t.name; }).join(', ');
    return 'Dạ em chào anh/chị, em là thầy ' + (thay ? thay + ' ' : '') + 'dạy Vật lí 12 (FaradayAI). Bạn ' + (l.name || goi) + ' vừa làm bài mini test Vật lí 5 phút: đúng ' +
      A.correct + '/' + A.total + ' câu (' + num(A.s10) + ' điểm, mức ' + A.level.name + ').' +
      (strongTxt ? '\n✅ Đã vững: ' + strongTxt + '.' : '') +
      (weakTxt ? '\n📌 Cần củng cố: ' + weakTxt + (A.pattern === 'apply' ? ' (câu vận dụng)' : (A.pattern === 'basic' ? ' (lý thuyết nền)' : '')) + '.' : '') +
      '\nEm mời ' + goi + ' học thử FaradayAI 14 ngày miễn phí: mỗi ngày "Bài thầy giao 10 phút" đúng phần đang hổng, cuối tuần em gửi báo cáo tiến độ cho anh/chị.' +
      '\nĐăng ký học thử: ' + origin() + '/#lien-he' +
      '\nAnh/chị cần trao đổi thêm cứ nhắn em ạ. Em cảm ơn anh/chị!';
  }

  // ---------- giao diện ----------
  function Bar(props){
    var p = Math.max(0, Math.min(1, props.pct || 0)), col = p >= 0.8 ? '#0ca30c' : (p >= 0.5 ? '#e0a838' : '#d03b3b');
    return h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(120px,1.2fr) 2fr 52px', gap: '8px', alignItems: 'center', fontSize: '0.84rem', margin: '5px 0' } },
      h('span', null, props.name), h('span', { style: { height: '9px', background: 'var(--surface-2)', borderRadius: '99px', overflow: 'hidden' } },
        h('i', { style: { display: 'block', height: '100%', width: Math.max(4, Math.round(p * 100)) + '%', background: col, borderRadius: '99px' } })),
      h('b', { style: { textAlign: 'right' } }, props.right != null ? props.right + '/' + props.total : (p >= 0.999 ? 'vững' : '')));
  }
  function Sec(props){
    return h('div', { style: { border: '1px solid var(--line)', borderRadius: '12px', padding: '12px 14px', margin: '10px 0', background: 'var(--surface)' } },
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' } },
        h('b', { style: { fontSize: '0.95rem' } }, props.title), props.right || null),
      props.children);
  }

  function LeadModal(props){
    var l = props.lead || {};
    var A = React.useMemo(function(){ return analyze(l); }, [l.id, l.answers]);
    var cfgS = React.useState(null); var cfg = cfgS[0], setCfg = cfgS[1];
    var openS = React.useState({}); var openQ = openS[0], setOpenQ = openS[1];
    var noteS = React.useState(l.callNote || ''); var note = noteS[0], setNote = noteS[1];
    var stS = React.useState(l.status || 'new'); var status = stS[0], setStatus = stS[1];
    var tnS = React.useState(teacherName()); var tName = tnS[0], setTName = tnS[1];
    var busyS = React.useState(false); var busy = busyS[0], setBusy = busyS[1];
    React.useEffect(function(){
      var D = window.OPC && window.OPC.diag5;
      if(!D || !A.has) return;
      var u = D.subscribeConfig(function(d){ setCfg(d); }, function(){ setCfg(null); });
      return function(){ try{ u(); }catch(e){} };
    }, [A.has]);
    function fire(m, bad){ if(props.fireToast) props.fireToast(m, bad); }
    var qMap = {}; ((cfg && cfg.questions) || []).forEach(function(q){ qMap[q.id] = q; });
    var render = window.OPC_LATEX_HTML || function(t){ return String(t || '').replace(/[&<>]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
    var steps = callSteps(l, A);
    var scriptText = steps.map(function(s, i){ return (i + 1) + '. ' + s[0].toUpperCase() + '\n' + s[1] + (s[2] ? '\n   (' + s[2] + ')' : ''); }).join('\n\n');
    function save(extra){
      var D = window.OPC && window.OPC.diag5;
      if(!D || !l.id){ fire('Chưa lưu được (thiếu kết nối).', true); return; }
      setBusy(true);
      var patch = Object.assign({ callNote: String(note || '').slice(0, 2000), status: status, notedAt: new Date().toISOString() }, extra || {});
      D.updateLead(l.id, patch).then(function(){ fire('Đã lưu ghi chú & trạng thái của ' + (l.name || 'khách') + '.'); })
        .catch(function(e){ fire('Không lưu được: ' + ((e && (e.code || e.message)) || 'lỗi'), true); })
        .then(function(){ setBusy(false); });
    }
    var ph = phoneDigits(l.phone);
    var smallBtn = { fontSize: '0.8rem', padding: '5px 10px', textDecoration: 'none' };

    return h('div', { className: 'sm-overlay', style: { zIndex: 1300 }, onClick: function(e){ if(e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sm-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Phân tích bài mini test', style: { maxWidth: '780px' } },
        h('div', { className: 'sm-modal-head' },
          h('h3', null, '🔍 Phân tích mini test — ' + (l.name || 'khách')),
          h('button', { type: 'button', className: 'sm-modal-close', onClick: props.onClose }, '✕')),

        // thông tin + gọi
        h('div', { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' } },
          h('div', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6 } },
            h('div', null, [l.grade ? 'Lớp ' + l.grade : '', l.school || '', l.target ? 'Mục tiêu ' + l.target : '', l.src ? 'Nguồn: ' + l.src : ''].filter(Boolean).join(' · ')),
            h('div', null, 'Làm bài: ' + whenTxt(l.createdAt) + ' · Trạng thái: ' + (STATUS[l.status || 'new'] || l.status))),
          h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
            h('a', { href: 'tel:' + ph, style: { fontWeight: 800, fontSize: '1.05rem', color: 'var(--accent)', textDecoration: 'none', marginRight: '4px' } }, '☎ ' + fmtPhone(l.phone)),
            h('a', { className: 'btn btn-primary', href: 'tel:' + ph, style: smallBtn }, '📞 Gọi'),
            h('a', { className: 'btn btn-secondary', href: zalo(l.phone), target: '_blank', rel: 'noopener', style: smallBtn }, '💬 Zalo'))),

        // kết quả
        h(Sec, { title: '📊 Kết quả' },
          h('div', { style: { display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' } },
            h('div', { style: { width: '92px', height: '92px', borderRadius: '50%', border: '4px solid ' + A.level.color, color: A.level.color, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flex: 'none' } },
              h('span', { style: { fontSize: '1.6rem', lineHeight: 1 } }, A.correct + '/' + A.total), h('span', { style: { fontSize: '0.7rem', fontWeight: 600 } }, num(A.s10) + ' điểm')),
            h('div', { style: { flex: 1, minWidth: '220px', fontSize: '0.88rem', lineHeight: 1.6 } },
              h('div', null, h('b', null, 'Mức hiện tại: '), h('b', { style: { color: A.level.color } }, A.level.name)),
              A.sec ? h('div', null, h('b', null, 'Thời gian: '), mmss(A.sec) + (A.total ? ' (~' + Math.round(A.avgSec) + ' giây/câu)' : '')) : null,
              A.target != null ? h('div', null, h('b', null, 'Mục tiêu: '), l.target + (A.gap > 0 ? ' — còn cách ~' + num(A.gap) + ' điểm' : ' — đã chạm mức mục tiêu ở bài ngắn này')) : null,
              A.has ? h('div', null, h('b', null, 'Câu sai: '), A.wrong.length ? wrongSummary(A) : 'không có — đúng hết 🎉') : null)),
          A.flags.length ? h('div', { style: { marginTop: '8px', padding: '8px 10px', borderRadius: '8px', background: 'color-mix(in srgb, var(--warning, #b8790a) 12%, var(--surface))', fontSize: '0.82rem', lineHeight: 1.55 } },
            A.flags.map(function(f, i){ return h('div', { key: i }, '⚠ ' + f); })) : null,
          !A.has ? h('div', { style: { marginTop: '8px', fontSize: '0.8rem', color: 'var(--muted)' } },
            'Khách này làm bài trước bản cập nhật 1/12/2026 nên chưa lưu bài làm từng câu — chỉ có điểm và chuyên đề yếu/vững. Khách mới từ nay sẽ có đủ phân tích.') : null),

        // chuyên đề + mức độ
        (A.topics.length || A.levels.length) ? h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: '0 12px' } },
          A.topics.length ? h(Sec, { title: '📚 Theo chuyên đề' }, A.topics.map(function(t, i){ return h(Bar, { key: i, name: t.name, pct: t.pct, right: t.right, total: t.total }); })) : null,
          A.levels.length ? h(Sec, { title: '🎯 Theo mức độ' }, A.levels.map(function(t, i){ return h(Bar, { key: i, name: t.name, pct: t.pct, right: t.right, total: t.total }); }),
            h('div', { style: { fontSize: '0.76rem', color: 'var(--muted)', marginTop: '4px' } }, 'Sai câu Nhận biết/Thông hiểu = hổng lý thuyết · Sai câu Vận dụng = cần luyện dạng bài.')) : null) : null,

        // từng câu
        A.has ? h(Sec, { title: '📝 Từng câu (bấm để xem đề + lời giải)', right: h('span', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, cfg ? '' : 'đang tải đề…') },
          h('div', { style: { overflowX: 'auto' } }, h('table', { className: 'sm-table', style: { width: '100%', fontSize: '0.84rem' } },
            h('thead', null, h('tr', null, ['Câu', 'Chuyên đề', 'Mức độ', 'Em chọn', 'Đáp án', ''].map(function(t){ return h('th', { key: t }, t); }))),
            h('tbody', null, A.rows.map(function(r){
              var q = qMap[r.id], isOpen = !!openQ[r.n];
              var main = h('tr', { key: r.n, style: { cursor: q ? 'pointer' : 'default', background: r.ok ? null : 'color-mix(in srgb, var(--critical, #d03b3b) 7%, transparent)' },
                onClick: function(){ if(!q) return; var n = Object.assign({}, openQ); n[r.n] = !isOpen; setOpenQ(n); } },
                h('td', null, h('b', null, (q ? (isOpen ? '▾ ' : '▸ ') : '') + r.n)),
                h('td', null, r.t), h('td', null, LV_NAME[r.l] || r.l || '—'),
                h('td', { style: { fontWeight: 700, color: r.ok ? 'var(--good)' : 'var(--critical)' } }, r.blank ? 'bỏ trống' : r.a),
                h('td', { style: { fontWeight: 700 } }, r.c),
                h('td', { style: { fontWeight: 700, color: r.ok ? 'var(--good)' : 'var(--critical)' } }, r.ok ? '✓' : '✗'));
              if(!isOpen || !q) return main;
              return [main, h('tr', { key: r.n + '_d' }, h('td', { colSpan: 6, style: { background: 'var(--surface-2)', padding: '10px 12px' } },
                h('div', { style: { fontSize: '0.88rem', lineHeight: 1.6 }, dangerouslySetInnerHTML: { __html: render(q.stem) } }),
                h('div', { style: { margin: '6px 0' } }, (q.options || []).map(function(o){
                  var isC = o.key === r.c, isP = o.key === r.a;
                  return h('div', { key: o.key, style: { display: 'flex', gap: '8px', alignItems: 'flex-start', padding: '4px 8px', borderRadius: '8px', margin: '3px 0', fontSize: '0.86rem',
                    border: '1px solid ' + (isC ? 'var(--good)' : (isP ? 'var(--critical)' : 'var(--line)')) } },
                    h('b', null, o.key + '.'), h('span', { style: { flex: 1 }, dangerouslySetInnerHTML: { __html: render(o.text) } }),
                    isC ? h('span', { style: { color: 'var(--good)', fontWeight: 700, fontSize: '0.76rem' } }, '✓ đáp án') : (isP ? h('span', { style: { color: 'var(--critical)', fontWeight: 700, fontSize: '0.76rem' } }, '✗ em chọn') : null));
                })),
                q.loiGiai ? h('details', null, h('summary', { style: { cursor: 'pointer', fontSize: '0.84rem', fontWeight: 700 } }, '💡 Lời giải'),
                  h('div', { style: { fontSize: '0.86rem', marginTop: '4px' }, dangerouslySetInnerHTML: { __html: render(q.loiGiai) } })) : null))];
            })))),
          (cfg && A.rows.some(function(r){ return !qMap[r.id]; })) ? h('div', { style: { fontSize: '0.76rem', color: 'var(--muted)', marginTop: '6px' } },
            'Một số câu không còn trong bộ mini test hiện tại (thầy đã đổi câu) nên không mở được đề — kết quả vẫn đúng như lúc em làm.') : null) : null,

        // kịch bản gọi
        h(Sec, { title: '☎ Kịch bản gọi tư vấn (điền sẵn số liệu của khách này)',
            right: h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.78rem', padding: '4px 10px' }, onClick: function(){ copy(scriptText).then(function(){ fire('Đã chép kịch bản.'); }); } }, '📋 Chép') },
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.8rem', margin: '0 0 8px', flexWrap: 'wrap' } },
            h('span', null, 'Thầy xưng tên:'),
            h('input', { value: tName, placeholder: 'vd: Bình', style: { width: '140px', padding: '4px 8px' }, onChange: function(e){ setTName(e.target.value); try{ localStorage.setItem('opc-teacher-call-name', e.target.value.trim()); }catch(err){} } }),
            h('span', { style: { color: 'var(--muted)' } }, '(nhớ trên máy này)')),
          steps.map(function(s, i){
            return h('div', { key: i, style: { display: 'grid', gridTemplateColumns: '28px 1fr', gap: '8px', padding: '8px 0', borderTop: i ? '1px dashed var(--line)' : 'none' } },
              h('b', { style: { width: '24px', height: '24px', borderRadius: '50%', background: 'var(--accent)', color: 'var(--accent-ink, #fff)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem' } }, i + 1),
              h('div', null, h('div', { style: { fontWeight: 700, fontSize: '0.86rem' } }, s[0]),
                h('div', { style: { fontSize: '0.88rem', lineHeight: 1.6, margin: '2px 0' } }, '“' + s[1] + '”'),
                s[2] ? h('div', { style: { fontSize: '0.78rem', color: 'var(--muted)', lineHeight: 1.5 } }, '👉 ' + s[2]) : null));
          })),

        // tin nhắn Zalo
        h(Sec, { title: '💬 Tin nhắn Zalo soạn sẵn (gửi sau cuộc gọi, hoặc khi gọi không nghe máy)',
            right: h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.78rem', padding: '4px 10px' },
              onClick: function(){ copy(zaloMsg(l, A)).then(function(){ fire('Đã chép tin nhắn — dán vào Zalo.'); var z = zalo(l.phone); if(z) window.open(z, '_blank'); }); } }, '📋 Chép & mở Zalo') },
          h('div', { style: { whiteSpace: 'pre-wrap', fontSize: '0.84rem', lineHeight: 1.55, background: 'var(--surface-2)', borderRadius: '8px', padding: '8px 10px' } }, zaloMsg(l, A))),

        // ghi chú cuộc gọi
        h(Sec, { title: '🗒 Ghi chú cuộc gọi' },
          h('textarea', { value: note, rows: 3, placeholder: 'Phụ huynh nói gì? Mục tiêu, băn khoăn ("để chị suy nghĩ" vì…), hẹn gọi lại ngày nào…',
            style: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--line)', font: 'inherit', fontSize: '0.88rem' },
            onChange: function(e){ setNote(e.target.value); } }),
          h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' } },
            h('select', { value: status, onChange: function(e){ setStatus(e.target.value); } }, Object.keys(STATUS).map(function(k){ return h('option', { key: k, value: k }, STATUS[k]); })),
            h('button', { type: 'button', className: 'btn btn-primary', disabled: busy, onClick: function(){ save(status !== 'new' && !l.calledAt ? { calledAt: new Date().toISOString() } : null); } }, busy ? 'Đang lưu…' : '💾 Lưu'),
            l.notedAt ? h('span', { style: { fontSize: '0.76rem', color: 'var(--muted)' } }, 'Lưu lần cuối ' + whenTxt(l.notedAt)) : null))
      ));
  }

  window.OPC_LEAD5 = { LeadModal: LeadModal, analyze: analyze, whyText: whyText, wrongSummary: wrongSummary };
})(window);
