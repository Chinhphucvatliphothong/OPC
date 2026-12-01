/**
 * admin-ops.js — THÊM 20/10/2026 · công cụ VẬN HÀNH cho thầy (nạp trong admin.html, sau React, trước script chính)
 *  1) LINK TIẾN ĐỘ PHỤ HUYNH: mỗi em 1 link riêng /phuhuynh?t=<mã 24 ký tự> — điểm dự đoán (khoảng + độ tin cậy), bản đồ
 *     lỗ hổng (nano-point đỏ/vàng/xanh), lỗ hổng đã vá 30 ngày, biểu đồ điểm & bài thi thử, nhận xét của thầy.
 *     Dữ liệu là "ảnh chụp" ghi vào parent_views/{mã} (phụ huynh chỉ đọc được đúng link của con; thầy "Đổi link" để thu hồi).
 *  2) HỌC PHÍ: bảng giá 3 gói (settings/billing), mỗi em: gói · cách đóng (tháng/quý/trọn lộ trình/học thử/miễn phí) ·
 *     đã đóng tới ngày · lịch sử đóng · nhắc Zalo (soạn sẵn tin nhắn).
 *  3) VIỆC HÔM NAY: gom mọi cảnh báo thành 1 danh sách "hôm nay cần làm gì với ai" (học phí, nhắc học, cần hỗ trợ,
 *     điểm tụt, đề giao chưa làm, gửi link phụ huynh, khách mới) — tích "Xong" để ẩn trong ngày.
 * Xuất: window.OPC_OPS = { TodayPanel, BillingPanel, ParentLinkBox, refreshParentView, buildParentSnapshot }
 */
(function(window){
  'use strict';
  var React = window.React; if(!React){ console.error('[admin-ops] Chưa nạp React'); return; }
  var h = React.createElement;

  // ------------------------------------------------------------------ tiện ích
  function pad(n){ return (n < 10 ? '0' : '') + n; }
  function ymd(d){ d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s){ if(!s) return null; var p = String(s).slice(0, 10).split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]); return isNaN(d) ? null : d; }
  function vnDate(s){ var d = parseYmd(s) || (s ? new Date(s) : null); return d && !isNaN(d) ? pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() : '—'; }
  function daysFromToday(s){ var d = parseYmd(s); if(!d) return null; var t = parseYmd(ymd()); return Math.round((d - t) / 86400000); }
  function addMonths(s, n){ var d = parseYmd(s) || parseYmd(ymd()); var day = d.getDate(); d.setMonth(d.getMonth() + n); if(d.getDate() < day) d.setDate(0); return ymd(d); }
  function monthsUntil(examYmd){ var e = parseYmd(examYmd), t = parseYmd(ymd()); if(!e || e <= t) return 1; return Math.max(1, Math.ceil((e - t) / (30.44 * 86400000))); }
  function vnd(n){ n = Math.round(Number(n) || 0); return n.toLocaleString('vi-VN') + 'đ'; }
  function zalo(phone){ var n = String(phone || '').replace(/[\s.\-()]/g, ''); if(n.indexOf('+84') === 0) n = '84' + n.slice(3); else if(n.indexOf('0') === 0) n = '84' + n.slice(1); return n ? 'https://zalo.me/' + n : ''; }
  // SỬA 20/10/2026: hiển thị SĐT dễ đọc 0912 345 678 + link gọi
  function phoneDigits(p){ return String(p || '').replace(/[^\d+]/g, ''); }
  function fmtPhone(p){ var d = String(p || '').replace(/\D/g, ''); if(d.indexOf('84') === 0 && d.length >= 11) d = '0' + d.slice(2); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7) : (d || String(p || '')); }
  function copy(text){ try{ if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text); }catch(e){} var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); }catch(e){} ta.remove(); return Promise.resolve(); }
  function token(){ var a = new Uint8Array(24); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function(x){ return 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]; }).join('').slice(0, 24); }
  function origin(){ var o = location.origin; return (o && o !== 'null') ? o : 'https://faradayai.vn'; }
  function parentUrl(t){ return origin() + '/phuhuynh?t=' + t; }
  // THÊM 26/11/2026 — trang thanh toán 1 chạm của từng em (api/student-login.js › pay_page): phụ huynh chọn gói, app ngân hàng tự điền sẵn
  function payPageUrl(s){ return (s && s.id && s.payCode) ? origin() + '/thanhtoan?id=' + encodeURIComponent(s.id) + '&c=' + encodeURIComponent(s.payCode) : ''; }
  function payLinkMsg(s){
    return 'Kính gửi phụ huynh em ' + (s.name || '') + ',\nThầy gửi link chọn gói và đóng học phí FaradayAI của con. Phụ huynh bấm link, chọn gói, bấm vào app ngân hàng của mình (số tài khoản, số tiền, nội dung đã điền sẵn) rồi xác nhận chuyển — tiền vào là tài khoản của con tự kích hoạt, không cần báo thầy:\n' + payPageUrl(s) + '\nThầy cảm ơn phụ huynh!';
  }
  function lastName(n){ var p = String(n || '').trim().split(/\s+/); return p[p.length - 1] || n || 'em'; }

  // ------------------------------------------------------------------ 1) ảnh chụp tiến độ cho phụ huynh
  var TOPIC_NAMES = { 'nhiet': 'Vật lí nhiệt', 'khi': 'Khí lí tưởng', 'tu-truong': 'Từ trường', 'hat-nhan': 'Vật lí hạt nhân' };
  function nanoInfo(id){
    var N = window.OPC_NANO, n = N && N.getNano ? N.getNano(id) : null;
    var bai = n && N.getBai ? N.getBai(n.baiKey) : null;
    return { id: id, name: n ? n.name : id, bai: bai ? bai.name : '', topic: bai ? bai.chuDeKey : String(id).split('-')[0] };
  }
  // THÊM 16/11/2026 — báo cáo phụ huynh theo ĐÚNG KHỐI của em (10/11/12): chủ đề, điểm kiến thức, dự đoán điểm thi
  // chỉ lấy của khối đó. Trước đây luôn dùng 4 chủ đề Vật lí 12 nên học sinh lớp 10/11 bị ghi "chưa có dữ liệu Vật lí nhiệt…".
  function khoiOfStu(stu){ return window.OPC_CURRICULUM && window.OPC_CURRICULUM.khoiOf ? window.OPC_CURRICULUM.khoiOf(stu) : ((Number(stu && stu.khoi) === 10 || Number(stu && stu.khoi) === 11) ? Number(stu.khoi) : 12); }
  function topicNamesForKhoi(khoi){
    var E = window.PrepScholarEngine, N = window.OPC_NANO;
    if(khoi === 12 || !E || !E.getTopicKeysForKhoi) return TOPIC_NAMES;
    var out = {};
    E.getTopicKeysForKhoi(khoi).forEach(function(k){ var c = N && N.getChuDe ? N.getChuDe(k) : null; out[k] = String((c && c.name) || k).replace(/\s*\(VL1[01]\)\s*$/, ''); });
    return out;
  }
  function buildParentSnapshot(stu, attempts){
    var E = window.PrepScholarEngine;
    var khoi = khoiOfStu(stu), names = topicNamesForKhoi(khoi);
    var keySet = {}; (E.getTopicKeysForKhoi ? E.getTopicKeysForKhoi(khoi) : Object.keys(names)).forEach(function(k){ keySet[k] = 1; });
    attempts = (attempts || []).slice().sort(function(a, b){ return new Date(a.createdAt) - new Date(b.createdAt); });
    var st = E.computeStudentStatsFromAttempts(attempts, khoi);
    var pr = st.prediction || null;
    var now = Date.now();
    var old = E.computeStudentStatsFromAttempts(attempts.filter(function(a){ return new Date(a.createdAt).getTime() < now - 30 * 86400000; }));
    var nm = st.nanoMastery || {}, om = old.nanoMastery || {};
    // chỉ giữ điểm kiến thức thuộc chủ đề của khối em (lớp 12 giữ nguyên như cũ)
    var ids = Object.keys(nm).filter(function(id){ return khoi === 12 || !!keySet[nanoInfo(id).topic]; });
    var red = [], yellow = [], green = 0;
    ids.forEach(function(id){
      var v = nm[id], c = E.classifyMastery(v), info = nanoInfo(id);
      info.v = Math.round(v);
      if(c === 'red') red.push(info); else if(c === 'yellow') yellow.push(info); else if(c === 'green') green++;
    });
    red.sort(function(a, b){ return a.v - b.v; }); yellow.sort(function(a, b){ return a.v - b.v; });
    // lỗ hổng đã vá trong 30 ngày: 30 ngày trước đang Đỏ (hoặc chưa kiểm tra mà nay vững), nay đã ≥ 50
    var fixed = ids.filter(function(id){ return om[id] != null && om[id] < 50 && nm[id] >= 50; }).map(function(id){ return nanoInfo(id).name; });
    var finals = attempts.filter(function(a){ return !a.partial && isFinite(Number(a.scaledScore10)); });
    var scores = finals.slice(-40).map(function(a){
      var nq = (a.wrongQuestions || []).length + (a.rightQuestions || []).length;
      var parts = {}; (a.wrongQuestions || []).concat(a.rightQuestions || []).forEach(function(r){ parts[r.part || 'I'] = 1; });
      return { d: ymd(a.createdAt), s: Math.round(Number(a.scaledScore10) * 100) / 100, n: nq, full: nq >= 22 && !!parts.II && !!parts.III,
        t: String(a.examTitle || a.title || ({ exam: 'Thi thử', diagnostic: 'Kiểm tra đầu vào', drill: 'Luyện chuyên đề', adaptive: 'Luyện thích ứng', assigned: 'Đề thầy giao', paper: 'Bài làm trên giấy', mistakes: 'Ôn câu sai' }[a.type] || 'Bài luyện')).slice(0, 60) };
    });
    var wk = attempts.filter(function(a){ return new Date(a.createdAt).getTime() >= now - 7 * 86400000; });
    var wkQ = wk.reduce(function(s, a){ return s + (a.wrongQuestions || []).length + (a.rightQuestions || []).length; }, 0);
    var wkF = wk.filter(function(a){ return !a.partial && isFinite(Number(a.scaledScore10)); });
    var topics = {};
    Object.keys(names).forEach(function(k){ if(st.mastery && st.mastery[k] != null) topics[k] = { name: names[k], pct: st.mastery[k] }; });
    var nanoTotal = 0;
    if(window.OPC_NANO && window.OPC_NANO.NANO){
      // đếm điểm kiến thức của ĐÚNG khối em (trước đây đếm cả 3 khối nên mẫu số "Đã kiểm tra x/y" bị phồng)
      nanoTotal = window.OPC_NANO.NANO.filter(function(n){ var b = window.OPC_NANO.getBai ? window.OPC_NANO.getBai(n.baiKey) : null; return b && keySet[b.chuDeKey]; }).length
        || window.OPC_NANO.NANO.length;
    }
    var focus = red.slice(0, 3).map(function(x){ return x.name + (x.bai ? ' (' + x.bai.replace(/^Bài \d+:\s*/, '') + ')' : ''); });
    return {
      v: 1, khoi: khoi, studentId: stu.id, name: stu.name || '', school: stu.school && stu.school !== 'Chưa cập nhật' ? stu.school : '', lop: stu.lop || '',
      target: Number(stu.targetScore) || null, updatedAt: new Date().toISOString(),
      predicted: pr && pr.predicted != null ? { p: pr.predicted, low: pr.low, high: pr.high, conf: pr.confidence, parts: pr.parts, tips: pr.tips || [], cov: pr.coverage, n: pr.nItems } : null,
      reason: pr && pr.predicted == null ? (pr.reason || '') : '',
      avg: st.completedExamsCount ? st.averageScore : null, completed: st.completedExamsCount || 0,
      week: { attempts: wk.length, questions: wkQ, avg: wkF.length ? Math.round(wkF.reduce(function(s, a){ return s + Number(a.scaledScore10); }, 0) / wkF.length * 10) / 10 : null },
      scores: scores, topics: topics,
      gaps: { red: red.slice(0, 10), yellow: yellow.slice(0, 8), green: green, tested: ids.length, total: nanoTotal, fixed30: fixed.slice(0, 12), fixed30Count: fixed.length },
      focus: focus, note: String(stu.parentNote || '').slice(0, 1200),
      mistakes: st.mistakeTotal != null ? st.mistakeTotal : (st.mistakeLog || []).length
    };
  }
  async function refreshParentView(stu, opts){
    opts = opts || {};
    var OPC = window.OPC;
    var attempts = await OPC.attempts.loadForStudent(stu.id);
    var snap = buildParentSnapshot(stu, attempts);
    var t = (!opts.newToken && stu.parentViewToken) || token();
    // THÊM 29/10/2026 — giữ khối thanh toán (QR + trạng thái học phí) khi làm mới số liệu (save ghi đè cả trang)
    try{ var oldView = (!opts.newToken && stu.parentViewToken && OPC.parentViews.get) ? await OPC.parentViews.get(stu.parentViewToken) : null; if(oldView && oldView.pay) snap.pay = oldView.pay; }catch(e){}
    if(opts.zaloLink) snap.zalo = opts.zaloLink;
    await OPC.parentViews.save(t, snap);
    var patch = { parentViewToken: t, parentViewUpdatedAt: snap.updatedAt };
    if(opts.newToken && stu.parentViewToken && stu.parentViewToken !== t){ try{ await OPC.parentViews.remove(stu.parentViewToken); }catch(e){} }
    await OPC.students.update(stu.id, patch);
    return { token: t, url: parentUrl(t), snap: snap };
  }
  function parentMsg(stu, url){
    return 'Kính gửi phụ huynh em ' + (stu.name || '') + ',\nThầy gửi trang theo dõi tiến độ học Vật lí của con trên FaradayAI (điểm dự đoán, những phần con còn hổng và đã vá được, kết quả các bài thi thử). Phụ huynh mở xem bất cứ lúc nào, thầy cập nhật hằng tuần:\n' + url;
  }

  function useZaloLink(){
    var st = React.useState(''); var z = st[0], setZ = st[1];
    React.useEffect(function(){
      var OPC = window.OPC; if(!OPC || !OPC.diag5 || !OPC.diag5.subscribeConfig) return;
      return OPC.diag5.subscribeConfig(function(d){ setZ((d && d.zaloLink) || ''); }, function(){});
    }, []);
    return z;
  }

  // Khối trong Hồ sơ học sinh
  function ParentLinkBox(props){
    var stu = props.student, fire = props.fireToast || function(){};
    var busyState = React.useState(false); var busy = busyState[0], setBusy = busyState[1];
    var noteState = React.useState(stu.parentNote || ''); var note = noteState[0], setNote = noteState[1];
    var zl = useZaloLink();
    React.useEffect(function(){ setNote(stu.parentNote || ''); }, [stu.id]);
    var t = stu.parentViewToken, url = t ? parentUrl(t) : '';
    async function run(newToken){
      if(busy) return; setBusy(true);
      try{
        if(note !== (stu.parentNote || '')) await window.OPC.students.update(stu.id, { parentNote: note });
        var r = await refreshParentView(Object.assign({}, stu, { parentNote: note }), { newToken: newToken, zaloLink: zl });
        fire(newToken ? 'Đã đổi link mới — link cũ không mở được nữa.' : 'Đã cập nhật trang tiến độ của ' + stu.name + '.');
        if(props.onUpdated) props.onUpdated(r);
      }catch(e){ console.error(e); fire('Không cập nhật được: ' + (e && e.message ? e.message : 'lỗi') + ' (đã Publish firestore.rules mới chưa?)', true); }
      setBusy(false);
    }
    var age = stu.parentViewUpdatedAt ? Math.floor((Date.now() - new Date(stu.parentViewUpdatedAt).getTime()) / 86400000) : null;
    return h('div', { className: 'sm-info-block' },
      h('div', { className: 'sm-info-title' }, '👪 Trang tiến độ cho phụ huynh'),
      h('p', { style: { fontSize: '0.82rem', color: 'var(--ink-2)', margin: '0 0 8px' } },
        t ? ('Cập nhật lần cuối: ' + vnDate(stu.parentViewUpdatedAt) + (age != null ? ' (' + (age === 0 ? 'hôm nay' : age + ' ngày trước') + ')' : '') + '. Phụ huynh chỉ thấy số liệu tới lần cập nhật này.')
          : 'Chưa có link. Bấm "Tạo link" — mỗi em 1 link riêng, phụ huynh mở xem không cần đăng nhập.'),
      h('label', { style: { display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-2)', marginBottom: '4px' } }, 'Nhận xét của thầy (hiện trên trang phụ huynh)'),
      h('textarea', { value: note, rows: 3, maxLength: 1200, onChange: function(e){ setNote(e.target.value); }, placeholder: 'Vd: Tuần này con làm bài đều, đã vững phần Khí lí tưởng. Tuần sau thầy tập trung câu Đúng/Sai phần Từ trường.',
        style: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--line)', background: 'var(--surface)', color: 'var(--ink)', font: '0.86rem "Be Vietnam Pro",sans-serif' } }),
      h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' } },
        h('button', { type: 'button', className: 'btn btn-primary', disabled: busy, onClick: function(){ run(false); } }, busy ? 'Đang cập nhật…' : (t ? '🔄 Cập nhật số liệu' : '🔗 Tạo link')),
        t ? h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(url).then(function(){ fire('Đã chép link.'); }); } }, '📋 Chép link') : null,
        t ? h('a', { className: 'btn btn-secondary', href: url, target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '👀 Xem như phụ huynh') : null,
        (t && stu.parentPhone) ? h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(parentMsg(stu, url)).then(function(){ fire('Đã chép tin nhắn — dán vào Zalo phụ huynh.'); window.open(zalo(stu.parentPhone), '_blank'); }); } }, '💬 Gửi Zalo phụ huynh') : null,
        t ? h('button', { type: 'button', className: 'btn btn-secondary', disabled: busy, title: 'Tạo link mới, link cũ hết hiệu lực (vd. lỡ gửi nhầm người)', onClick: function(){ if(window.confirm('Đổi link mới? Link cũ sẽ không mở được nữa.')) run(true); } }, '♻ Đổi link') : null));
  }

  // ------------------------------------------------------------------ 2) học phí
  // SỬA 20/10/2026 — GỘP BẢNG GIÁ: gói & giá (tháng / trọn khóa), ngày thi, % giảm lấy từ settings/pricing (tab 💰 Gói dịch vụ
  // — cùng bảng giá trang chủ). settings/billing chỉ còn: thông tin chuyển khoản + số ngày nhắc trước hạn.
  var DEFAULT_BILLING = { plans: [], quarterOff: 10, fullOff: 20, examDate: '2027-06-11', bankInfo: '', remindDays: 5 };
  var CYCLES = { month: 'Theo tháng', full: 'Trọn khóa (đến kỳ thi)', quarter: 'Theo quý (3 tháng)', trial: 'Học thử', free: 'Miễn phí' };
  function tiersToPlans(tiers){
    var idf = window.OPC_pricingTierId || function(t, i){ return (t && t.id) || ('g' + (i + 1)); };
    return (tiers || []).map(function(t, i){ return { key: idf(t, i), name: t.name || ('Gói ' + (i + 1)), monthly: Number(t.price) || 0, full: Number(t.fullPrice) || 0, visible: t.visible !== false, courseOnly: !/th[aá]ng/i.test(String(t.unit || '/tháng')), features: (Array.isArray(t.features) ? t.features : []).slice(0, 6), badge: t.badge || '', featured: !!t.featured }; });
  }
  function mergeBilling(bill, pricing){
    var pr = pricing || {}, tiers = (Array.isArray(pr.tiers) && pr.tiers.length) ? pr.tiers : (window.OPC_defaultPricingTiers ? window.OPC_defaultPricingTiers() : []);
    return Object.assign({}, DEFAULT_BILLING, bill || {}, {
      plans: tiersToPlans(tiers),
      examDate: pr.examDate || (bill && bill.examDate) || DEFAULT_BILLING.examDate,
      fullOff: pr.fullOff != null ? Number(pr.fullOff) : ((bill && bill.fullOff != null) ? bill.fullOff : DEFAULT_BILLING.fullOff),
      quarterOff: pr.quarterOff != null ? Number(pr.quarterOff) : ((bill && bill.quarterOff != null) ? bill.quarterOff : DEFAULT_BILLING.quarterOff)
    });
  }
  function useBilling(){
    var st = React.useState(null); var cfg = st[0], setCfg = st[1];
    React.useEffect(function(){
      var OPC = window.OPC; if(!OPC || !OPC.billingSettings) { setCfg(mergeBilling(null, null)); return; }
      var bill = null, pricing = null, got = { b: 0, p: 0 };
      function emit(){ if(got.b && got.p) setCfg(mergeBilling(bill, pricing)); }
      var u1 = OPC.billingSettings.subscribe(function(d){ bill = d || null; got.b = 1; emit(); }, function(){ got.b = 1; emit(); });
      var u2 = OPC.pricing ? OPC.pricing.subscribe(function(d){ pricing = d || null; got.p = 1; emit(); }, function(){ got.p = 1; emit(); }) : (got.p = 1, function(){});
      emit();
      return function(){ try{ u1(); }catch(e){} try{ u2(); }catch(e){} };
    }, []);
    return cfg;
  }
  function planOf(cfg, key){ return (cfg.plans || []).filter(function(p){ return p.key === key; })[0] || null; }
  function cycleMonths(cfg, cycle){ return cycle === 'quarter' ? 3 : (cycle === 'full' ? monthsUntil(cfg.examDate) : 1); }
  function cycleFee(cfg, b){
    if(!b || !b.plan) return 0;
    if(b.customFee) return Number(b.customFee) || 0;
    var p = planOf(cfg, b.plan); var base = p ? Number(p.monthly) || 0 : 0;
    // THÊM 2/11/2026 — gói bán THEO KHÓA (đơn vị giá không phải "/tháng", vd "/khóa"): chỉ có 1 mức giá trọn khóa
    if(p && p.courseOnly) return Number(p.full) > 0 ? Number(p.full) : base;
    var m = cycleMonths(cfg, b.cycle);
    if(b.cycle === 'full' && p && Number(p.full) > 0) return Number(p.full);   // giá trọn khóa cố định của gói
    var off = b.cycle === 'quarter' ? cfg.quarterOff : (b.cycle === 'full' ? cfg.fullOff : 0);
    return Math.round(base * m * (1 - (Number(off) || 0) / 100) / 1000) * 1000;
  }
  function billingStatus(cfg, b){
    if(!b || !b.plan) return { k: 'none', t: 'Chưa thiết lập', c: 'var(--muted)' };
    if(b.cycle === 'free') return { k: 'free', t: 'Miễn phí', c: 'var(--muted)' };
    if(b.cycle === 'trial'){
      var dt = daysFromToday(b.trialEnd);
      if(dt == null) return { k: 'trial', t: 'Học thử', c: 'var(--accent)' };
      return dt < 0 ? { k: 'trialEnd', t: 'Hết học thử ' + (-dt) + ' ngày', c: 'var(--critical)', d: dt } : { k: 'trial', t: 'Học thử · còn ' + dt + ' ngày', c: 'var(--accent)', d: dt };
    }
    var d = daysFromToday(b.paidUntil);
    if(d == null) return { k: 'unpaid', t: 'Chưa đóng', c: 'var(--critical)' };
    if(d < 0) return { k: 'overdue', t: 'Quá hạn ' + (-d) + ' ngày', c: 'var(--critical)', d: d };
    if(d <= (Number(cfg.remindDays) || 5)) return { k: 'due', t: 'Đến hạn sau ' + d + ' ngày', c: 'var(--warning)', d: d };
    return { k: 'ok', t: 'Đã đóng tới ' + vnDate(b.paidUntil), c: 'var(--good)', d: d };
  }
  // ===== THÊM 29/10/2026 — THANH TOÁN TỰ ĐỘNG: VietQR + SePay (xem api/sepay-webhook.js) =====
  // Mỗi học sinh có payCode "FDY"+5 ký tự (đặt trong NỘI DUNG chuyển khoản). Khi tiền vào tài khoản, SePay gọi webhook → hệ thống tự
  // khớp mã, gia hạn "đã đóng tới ngày…", ghi sổ payments và cập nhật trang phụ huynh. Số tiền kỳ tới (billing.pay) do trang này tự
  // tính theo bảng giá và ghi sẵn cho webhook dùng.
  var BANK_CODES = [['MB', 'MB Bank'], ['VCB', 'Vietcombank'], ['TCB', 'Techcombank'], ['ACB', 'ACB'], ['VPB', 'VPBank'], ['TPB', 'TPBank'], ['BIDV', 'BIDV'], ['ICB', 'VietinBank'], ['STB', 'Sacombank'], ['VBA', 'Agribank'], ['OCB', 'OCB'], ['MSB', 'MSB'], ['HDB', 'HDBank'], ['SHB', 'SHB'], ['VIB', 'VIB'], ['SEAB', 'SeABank'], ['LPB', 'LPBank'], ['EIB', 'Eximbank']];
  function gwOn(cfg){ var g = cfg && cfg.gateway; return !!(g && g.enabled && g.bank && g.acc); }
  function genPayCode(used){
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for(var guard = 0; guard < 200; guard++){
      var a = new Uint8Array(5); (window.crypto || window.msCrypto).getRandomValues(a);
      var c = 'FDY' + Array.prototype.map.call(a, function(x){ return A[x % 32]; }).join('');
      if(!used[c]) return c;
    }
    return 'FDY' + Date.now().toString(36).toUpperCase().slice(-5);
  }
  // Số tiền & kỳ đóng KỲ TỚI của 1 em (null = chưa thiết lập gói / miễn phí)
  function payInfoFor(cfg, s){
    var b = s.billing || {};
    if(!b.plan || b.cycle === 'free') return null;
    var cyc = (b.cycle === 'trial' || !b.cycle) ? 'month' : b.cycle;
    var pl0 = planOf(cfg, b.plan); if(pl0 && pl0.courseOnly) cyc = 'full';   // gói theo khóa: chỉ đóng trọn khóa
    var fee = cycleFee(cfg, Object.assign({}, b, { cycle: cyc }));
    if(!(fee > 0)) return null;
    var o = { amount: fee, cycle: cyc };
    if(cyc === 'full') o.fixedUntil = cfg.examDate; else o.months = cycleMonths(cfg, cyc);
    return o;
  }
  function samePay(a, b){ return JSON.stringify(a || null) === JSON.stringify(b || null); }
  // THÊM 2/11/2026 — CHỌN GÓI NGAY TRÊN LINK PHỤ HUYNH: mỗi gói hiển thị (tối đa 3) là một "ưu đãi" trọn khóa có mã QR riêng.
  // Webhook (api/sepay-webhook.js) thấy số tiền khớp gói nào thì tự kích hoạt gói đó. Em đang đóng đủ trọn khóa → chỉ hiện
  // các gói CAO HƠN với số tiền = chênh lệch (nâng cấp). Em chưa có gói (billing.plan trống) thì không có ưu đãi.
  function offersFor(cfg, s){
    var b = s.billing || {};
    if(!b.plan || b.cycle === 'free') return [];
    var plans = (cfg.plans || []).filter(function(p){ return p.visible !== false; }).slice(0, 3);
    if(!plans.length) return [];
    var st = billingStatus(cfg, b).k;
    var paidFull = (b.cycle === 'full' && (st === 'ok' || st === 'due'));
    var curFee = paidFull ? cycleFee(cfg, { plan: b.plan, cycle: 'full' }) : 0;
    var out = [];
    plans.forEach(function(p){
      var fee = cycleFee(cfg, { plan: p.key, cycle: 'full' });
      if(!(fee > 0)) return;
      if(paidFull){ if(p.key === b.plan || fee <= curFee) return; fee = fee - curFee; }
      out.push({ plan: p.key, name: p.name, amount: fee, cycle: 'full', fixedUntil: cfg.examDate, upgrade: paidFull });
    });
    return out;
  }
  function offersRich(cfg, offers){
    return offers.map(function(o){ var p = planOf(cfg, o.plan) || {}; return Object.assign({}, o, { features: p.features || [], badge: p.badge || '', featured: !!p.featured }); });
  }
  function qrUrl(cfg, code, amount){
    var g = cfg.gateway || {};
    return 'https://img.vietqr.io/image/' + encodeURIComponent(g.bank) + '-' + encodeURIComponent(g.acc) + '-compact2.png?amount=' + Math.round(Number(amount) || 0) +
      '&addInfo=' + encodeURIComponent(code) + (g.name ? '&accountName=' + encodeURIComponent(g.name) : '');
  }
  function payBlock(cfg, s, pay, code){
    var g = cfg.gateway || {}, b = s.billing || {}, st = billingStatus(cfg, b);
    var offers = offersRich(cfg, offersFor(cfg, s));
    var showBase = pay && !(pay.cycle === 'full' && st.k === 'ok');   // đã đóng trọn khóa thì không mời "đóng kỳ tiếp theo"
    return { bank: g.bank, acc: g.acc, name: g.name || '', amount: showBase ? pay.amount : 0, content: code, cycle: showBase ? (CYCLES[pay.cycle] || '') : '', status: st.k, paidUntil: b.paidUntil || '', trialEnd: b.trialEnd || '', offers: offers,
      sid: s.id };   // THÊM 26/11/2026 — trang phụ huynh dựng nút "Thanh toán trên điện thoại" (/thanhtoan?id=…&c=…)
  }
  function payLines(cfg, stu, fee){
    var b = stu.billing || {}, pay = payInfoFor(cfg, stu);
    if(gwOn(cfg) && stu.payCode && pay){
      var g = cfg.gateway;
      return '\nCách đóng nhanh nhất: bấm link, chọn app ngân hàng (tự điền sẵn): ' + payPageUrl(stu) +   // SỬA 26/11/2026
        '\nHoặc mở mã QR (đã điền sẵn số tiền & nội dung): ' + qrUrl(cfg, stu.payCode, pay.amount) +
        '\nHoặc chuyển khoản: ' + g.bank + ' ' + g.acc + (g.name ? ' — ' + g.name : '') + ', số tiền ' + vnd(pay.amount) + ', NỘI DUNG: ' + stu.payCode +
        ' (giữ nguyên nội dung để hệ thống tự ghi nhận, không cần báo thầy).';
    }
    return cfg.bankInfo ? '\nThông tin chuyển khoản: ' + cfg.bankInfo + '\nNội dung CK: ' + (stu.name || '') + ' - FaradayAI' : '';
  }
  function billingMsg(cfg, stu){
    var b = stu.billing || {}, p = planOf(cfg, b.plan), fee = cycleFee(cfg, b);
    var st = billingStatus(cfg, b);
    var when = b.cycle === 'trial' ? ('kết thúc học thử ngày ' + vnDate(b.trialEnd)) : ('hạn đóng ngày ' + vnDate(b.paidUntil));
    return 'Kính gửi phụ huynh em ' + (stu.name || '') + ',\nThầy xin nhắc học phí FaradayAI kỳ tới của con' + (p ? ' (gói ' + p.name + ', ' + (CYCLES[b.cycle === 'trial' ? 'month' : b.cycle] || '').toLowerCase() + ')' : '') +
      ' là ' + vnd(fee || (p ? p.monthly : 0)) + ', ' + when + (st.k === 'overdue' ? ' (đã quá hạn ' + (-st.d) + ' ngày)' : '') + '.' +
      payLines(cfg, stu, fee) +
      (stu.parentViewToken ? '\nTiến độ học của con: ' + parentUrl(stu.parentViewToken) : '') + '\nThầy cảm ơn phụ huynh!';
  }

  function Modal(props){
    return h('div', { className: 'sm-overlay', onClick: function(e){ if(e.target === e.currentTarget) props.onClose(); } },
      h('div', { className: 'sm-modal', role: 'dialog', 'aria-modal': 'true', style: { maxWidth: '520px' } },
        h('div', { className: 'sm-modal-head' }, h('h3', null, props.title), h('button', { type: 'button', className: 'sm-modal-close', onClick: props.onClose }, '✕')),
        props.children));
  }
  function Field(label, el){ return h('div', { className: 'sm-field', style: { marginBottom: '10px' } }, h('label', null, label), el); }

  function PlanModal(props){
    var cfg = props.cfg, stu = props.student, b0 = stu.billing || {};
    var st = React.useState(function(){ var d14 = new Date(); d14.setDate(d14.getDate() + 14);
      return { plan: b0.plan || ((cfg.plans || [])[0] || {}).key || '', cycle: b0.cycle || 'trial', startDate: b0.startDate || ymd(), trialEnd: b0.trialEnd || ymd(d14), customFee: b0.customFee || '', paidUntil: b0.paidUntil || '' }; });
    var f = st[0], setF = st[1];
    function set(k, v){ setF(function(p){ var n = Object.assign({}, p); n[k] = v; return n; }); }
    var fee = cycleFee(cfg, f);
    return h(Modal, { title: 'Gói học của ' + stu.name, onClose: props.onClose },
      Field('Gói', h('select', { value: f.plan, onChange: function(e){ set('plan', e.target.value); } }, (cfg.plans || []).map(function(p){ return h('option', { key: p.key, value: p.key }, p.name + (p.visible ? '' : ' (ẩn khỏi trang chủ)') + (p.monthly ? ' — ' + vnd(p.monthly) + '/tháng' : '') + (cycleFee(cfg, { plan: p.key, cycle: 'full' }) ? ' · trọn khóa ' + vnd(cycleFee(cfg, { plan: p.key, cycle: 'full' })) : '')); }))),
      Field('Cách đóng', h('select', { value: f.cycle, onChange: function(e){ set('cycle', e.target.value); } }, Object.keys(CYCLES).map(function(k){ return h('option', { key: k, value: k }, CYCLES[k]); }))),
      Field('Ngày bắt đầu học', h('input', { type: 'date', value: f.startDate, onChange: function(e){ set('startDate', e.target.value); } })),
      f.cycle === 'trial' ? Field('Học thử đến ngày', h('input', { type: 'date', value: f.trialEnd, onChange: function(e){ set('trialEnd', e.target.value); } })) : null,
      (f.cycle !== 'trial' && f.cycle !== 'free') ? Field('Học phí mỗi kỳ (để trống = tính theo bảng giá: ' + vnd(cycleFee(cfg, Object.assign({}, f, { customFee: '' }))) + ')',
        h('input', { type: 'number', min: 0, step: 10000, value: f.customFee, placeholder: 'tự tính', onChange: function(e){ set('customFee', e.target.value); } })) : null,
      (f.cycle !== 'trial' && f.cycle !== 'free') ? Field('Đã đóng tới ngày (sửa tay nếu cần)', h('input', { type: 'date', value: f.paidUntil, onChange: function(e){ set('paidUntil', e.target.value); } })) : null,
      (f.cycle !== 'trial' && f.cycle !== 'free') ? h('p', { style: { fontSize: '0.85rem', color: 'var(--ink-2)' } }, 'Mỗi kỳ ' + cycleMonths(cfg, f.cycle) + ' tháng · học phí ' + vnd(fee) + (f.cycle === 'full' ? ' (đến kỳ thi ' + vnDate(cfg.examDate) + ')' : '')) : null,
      h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' } },
        h('button', { type: 'button', className: 'btn btn-secondary', onClick: props.onClose }, 'Huỷ'),
        h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){
          var nb = Object.assign({}, b0, { plan: f.plan, cycle: f.cycle, startDate: f.startDate, trialEnd: f.cycle === 'trial' ? f.trialEnd : (b0.trialEnd || null), customFee: f.customFee ? Number(f.customFee) : null, paidUntil: f.paidUntil || null, payments: b0.payments || [] });
          window.OPC.students.update(stu.id, { billing: nb }).then(function(){ props.fireToast('Đã lưu gói học của ' + stu.name + '.'); props.onClose(); })
            .catch(function(e){ props.fireToast('Không lưu được: ' + (e && e.message), true); });
        } }, 'Lưu')));
  }
  function PayModal(props){
    var cfg = props.cfg, stu = props.student, b = stu.billing || {};
    var cyc = (b.cycle === 'trial' || b.cycle === 'free' || !b.cycle) ? 'month' : b.cycle;
    var ini = props.initial || {};
    var st = React.useState({ cycle: cyc, months: cycleMonths(cfg, cyc), amount: ini.amount != null ? ini.amount : (cycleFee(cfg, Object.assign({}, b, { cycle: cyc })) || ''), date: ymd(), note: ini.note || '' });
    var f = st[0], setF = st[1];
    function set(k, v){ setF(function(p){ var n = Object.assign({}, p); n[k] = v; return n; }); }
    var from = (b.paidUntil && daysFromToday(b.paidUntil) >= 0) ? b.paidUntil : f.date;
    var until = f.cycle === 'full' ? cfg.examDate : addMonths(from, Number(f.months) || 1);
    return h(Modal, { title: '💵 Ghi nhận đóng học phí — ' + stu.name, onClose: props.onClose },
      Field('Đóng theo', h('select', { value: f.cycle, onChange: function(e){ var c = e.target.value; setF(function(p){ return Object.assign({}, p, { cycle: c, months: cycleMonths(cfg, c), amount: cycleFee(cfg, Object.assign({}, b, { cycle: c })) || p.amount }); }); } },
        ['month', 'quarter', 'full'].map(function(k){ return h('option', { key: k, value: k }, CYCLES[k]); }))),
      f.cycle !== 'full' ? Field('Số tháng', h('input', { type: 'number', min: 1, max: 12, value: f.months, onChange: function(e){ set('months', e.target.value); } })) : null,
      Field('Số tiền đã nhận (đ)', h('input', { type: 'number', min: 0, step: 10000, value: f.amount, onChange: function(e){ set('amount', e.target.value); } })),
      Field('Ngày nhận', h('input', { type: 'date', value: f.date, onChange: function(e){ set('date', e.target.value); } })),
      Field('Ghi chú (vd. chuyển khoản VCB)', h('input', { value: f.note, onChange: function(e){ set('note', e.target.value); } })),
      h('p', { style: { fontSize: '0.86rem' } }, 'Sau khi ghi nhận: đã đóng tới ', h('b', null, vnDate(until))),
      h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'btn btn-secondary', onClick: props.onClose }, 'Huỷ'),
        h('button', { type: 'button', className: 'btn btn-success', onClick: function(){
          var amt = Number(f.amount) || 0;
          if(amt <= 0 && !window.confirm('Số tiền bằng 0 — vẫn ghi nhận?')) return;
          var pays = (b.payments || []).concat([{ date: f.date, amount: amt, months: f.cycle === 'full' ? monthsUntil(cfg.examDate) : Number(f.months) || 1, cycle: f.cycle, note: String(f.note || '').slice(0, 120) }]).slice(-60);
          var nb = Object.assign({}, b, { plan: b.plan || ((cfg.plans || [])[0] || {}).key || '', cycle: f.cycle, paidUntil: until, payments: pays, startDate: b.startDate || f.date });
          window.OPC.students.update(stu.id, { billing: nb }).then(function(){ if(props.onRecorded) props.onRecorded(); props.fireToast('Đã ghi nhận ' + vnd(amt) + ' của ' + stu.name + ' — đóng tới ' + vnDate(until) + '.'); props.onClose(); })
            .catch(function(e){ props.fireToast('Không lưu được: ' + (e && e.message), true); });
        } }, 'Ghi nhận')));
  }

  // THÊM 29/10/2026 — mã QR thanh toán của 1 em
  function QrModal(props){
    var cfg = props.cfg, s = props.student, pay = payInfoFor(cfg, s), g = cfg.gateway || {};
    var url = pay && s.payCode ? qrUrl(cfg, s.payCode, pay.amount) : '';
    return h(Modal, { title: '📱 Mã QR thu học phí — ' + s.name, onClose: props.onClose },
      !url ? h('p', null, 'Em này chưa có gói/số tiền kỳ tới — bấm "Gói" để thiết lập trước.') : h('div', { style: { textAlign: 'center' } },
        h('img', { src: url, alt: 'Mã QR chuyển khoản học phí', style: { maxWidth: '100%', width: '300px', borderRadius: '10px', background: '#fff' } }),
        h('p', { style: { margin: '6px 0 2px', fontWeight: 800, fontSize: '1.1rem' } }, vnd(pay.amount) + ' · ' + (CYCLES[pay.cycle] || '')),
        h('p', { style: { margin: '0 0 8px', fontSize: '0.86rem', color: 'var(--ink-2)' } }, g.bank + ' ' + g.acc + (g.name ? ' — ' + g.name : '') + ' · Nội dung: ', h('b', null, s.payCode)),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' } },
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(url).then(function(){ props.fireToast('Đã chép link mã QR.'); }); } }, '📋 Chép link QR'),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(payPageUrl(s)).then(function(){ props.fireToast('Đã chép link thanh toán 1 chạm.'); }); } }, '🔗 Chép link thanh toán'),
          s.parentPhone ? h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ copy(billingMsg(cfg, s)).then(function(){ props.fireToast('Đã chép tin nhắn kèm QR — dán vào Zalo.'); window.open(zalo(s.parentPhone), '_blank'); }); } }, '💬 Gửi Zalo phụ huynh') : null),
        h('p', { style: { fontSize: '0.78rem', color: 'var(--muted)', marginTop: '10px' } }, 'Phụ huynh quét mã bằng app ngân hàng: số tiền và nội dung đã điền sẵn. Tiền vào là hệ thống tự ghi nhận, thầy không cần làm gì.')));
  }
  function AssignModal(props){
    var st = React.useState(''); var sid = st[0], setSid = st[1];
    var tx = props.tx;
    return h(Modal, { title: 'Gán giao dịch cho học sinh', onClose: props.onClose },
      h('p', { style: { fontSize: '0.86rem' } }, vnd(tx.amount) + ' · "' + String(tx.content || '').slice(0, 80) + '"'),
      Field('Học sinh', h('select', { value: sid, onChange: function(e){ setSid(e.target.value); } }, h('option', { value: '' }, '— chọn —'), (props.students || []).map(function(s){ return h('option', { key: s.id, value: s.id }, s.name + (s.lop ? ' · ' + s.lop : '')); }))),
      h('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } },
        h('button', { type: 'button', className: 'btn btn-secondary', onClick: props.onClose }, 'Huỷ'),
        h('button', { type: 'button', className: 'btn btn-primary', disabled: !sid, onClick: function(){ props.onPick(sid); } }, 'Tiếp: ghi nhận học phí')));
  }

  function useStudents(){
    var st = React.useState(null); var list = st[0], setList = st[1];
    var ss = React.useState({}); var stats = ss[0], setStats = ss[1];
    React.useEffect(function(){
      var OPC = window.OPC; if(!OPC) return;
      var u1 = OPC.students.subscribe(function(snap){ setList(snap.docs.map(function(d){ return Object.assign({}, d.data() || {}, { id: d.id }); })); }, function(){ setList([]); });
      var u2 = OPC.studentStats.subscribe(function(snap){ var m = {}; snap.docs.forEach(function(d){ m[d.id] = d.data() || {}; }); setStats(m); }, function(){});
      return function(){ u1(); u2(); };
    }, []);
    return { list: list, stats: stats };
  }

  function BillingPanel(props){
    var cfg = useBilling(), S = useStudents(), fire = props.fireToast;
    var editState = React.useState(null); var edit = editState[0], setEdit = editState[1];
    var payState = React.useState(null); var pay = payState[0], setPay = payState[1];
    var draftState = React.useState(null); var draft = draftState[0], setDraft = draftState[1];
    var filterState = React.useState('all'); var filter = filterState[0], setFilter = filterState[1];
    var showSetState = React.useState(false); var showSet = showSetState[0], setShowSet = showSetState[1];
    // THÊM 29/10/2026 — thanh toán tự động
    var qrState = React.useState(null); var qrStu = qrState[0], setQrStu = qrState[1];
    var ledState = React.useState([]); var ledger = ledState[0], setLedger = ledState[1];
    var asState = React.useState(null); var assignTx = asState[0], setAssignTx = asState[1];
    var payTxState = React.useState(null); var payTx = payTxState[0], setPayTx = payTxState[1]; // { tx, student }
    var syncRef = React.useRef('');
    React.useEffect(function(){ if(cfg && !draft) setDraft({ bankInfo: cfg.bankInfo || '', remindDays: cfg.remindDays || 5, gw: Object.assign({ enabled: false, bank: 'MB', acc: '', name: '' }, cfg.gateway || {}) }); }, [cfg]);
    React.useEffect(function(){
      var OPC = window.OPC; if(!OPC || !OPC.payments) return;
      return OPC.payments.subscribe(function(snap){ setLedger(snap.docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); })); }, function(){});
    }, []);
    // Tự cấp mã thanh toán + ghi số tiền kỳ tới cho webhook + cập nhật khối thanh toán trên trang phụ huynh (chỉ ghi khi có thay đổi)
    React.useEffect(function(){
      if(!cfg || !S.list || !gwOn(cfg)) return;
      var OPC = window.OPC; if(!OPC) return;
      var used = {}; S.list.forEach(function(s){ if(s.payCode) used[s.payCode] = 1; });
      var jobs = [], sig = [];
      S.list.filter(function(s){ return s.status !== 'inactive'; }).forEach(function(s){
        var upd = {}, b = s.billing || {}, code = s.payCode;
        if(!code){ code = genPayCode(used); used[code] = 1; upd.payCode = code; }
        var pay = payInfoFor(cfg, s);
        if(b.plan && !samePay(b.pay, pay)) upd['billing.pay'] = pay;
        var offs = offersFor(cfg, s);
        if(b.plan && !samePay(b.offers || [], offs)) upd['billing.offers'] = offs;   // webhook dùng để nhận ra khách chọn gói nào
        if(s.parentViewToken){
          var blk = (pay || offs.length) ? payBlock(cfg, s, pay, code) : null, hs = blk ? JSON.stringify(blk) : '';
          if(hs !== (s.parentPayHash || '')){ upd.parentPayHash = hs; jobs.push(OPC.parentViews.patch(s.parentViewToken, { pay: blk }).catch(function(){})); }
        }
        if(Object.keys(upd).length){ sig.push(s.id + JSON.stringify(upd)); jobs.push(OPC.students.update(s.id, upd)); }
      });
      var key = sig.join('|');
      if(!key || key === syncRef.current) return;
      syncRef.current = key;
      Promise.all(jobs).catch(function(e){ console.error('Đồng bộ thanh toán:', e); });
    }, [cfg, S.list]);
    if(!cfg || !S.list) return h('div', { className: 'card' }, h('p', { style: { color: 'var(--ink-2)' } }, 'Đang tải…'));
    var rows = S.list.filter(function(s){ return s.status !== 'inactive'; }).map(function(s){ return { s: s, st: billingStatus(cfg, s.billing) }; });
    var order = { overdue: 0, trialEnd: 1, unpaid: 2, due: 3, trial: 4, ok: 5, none: 6, free: 7 };
    rows.sort(function(a, b){ return (order[a.st.k] - order[b.st.k]) || String(a.s.name).localeCompare(String(b.s.name), 'vi'); });
    var shown = rows.filter(function(r){ return filter === 'all' || (filter === 'attention' ? ['overdue', 'trialEnd', 'unpaid', 'due'].indexOf(r.st.k) > -1 : r.st.k === filter); });
    var month = ymd().slice(0, 7);
    var collected = 0, payingCount = 0;
    S.list.forEach(function(s){ (s.billing && s.billing.payments || []).forEach(function(p){ if(String(p.date).slice(0, 7) === month) collected += Number(p.amount) || 0; }); });
    rows.forEach(function(r){ if(['ok', 'due', 'overdue'].indexOf(r.st.k) > -1) payingCount++; });
    var monthlyRevenue = rows.reduce(function(sum, r){ var b = r.s.billing; if(!b || ['ok', 'due', 'overdue'].indexOf(r.st.k) < 0) return sum; var f = cycleFee(cfg, b); return sum + f / cycleMonths(cfg, b.cycle); }, 0);
    var cnt = function(k){ return rows.filter(function(r){ return r.st.k === k; }).length; };
    function stat(label, val, sub){ return h('div', { style: { flex: '1 1 140px', background: 'var(--surface-2)', borderRadius: '10px', padding: '10px 12px' } },
      h('div', { style: { fontSize: '0.75rem', color: 'var(--ink-2)', fontWeight: 700 } }, label), h('div', { style: { fontSize: '1.35rem', fontWeight: 800 } }, val), sub ? h('div', { style: { fontSize: '0.74rem', color: 'var(--ink-2)' } }, sub) : null); }
    function setD(k, v){ setDraft(function(d){ var n = Object.assign({}, d); n[k] = v; return n; }); }
    var noPrices = !(cfg.plans || []).some(function(p){ return Number(p.monthly) > 0; });
    return h('div', null,
      h('div', { className: 'card' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center' } },
          h('div', null, h('h3', { style: { margin: 0 } }, '💳 Học phí'), h('p', { className: 'sm-sub', style: { margin: '4px 0 0' } }, 'Gói học, cách đóng, đã đóng tới ngày nào — tự nhắc em sắp đến hạn. Ghi nhận bằng tay khi phụ huynh chuyển khoản.')),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ setShowSet(!showSet); } }, showSet ? 'Đóng bảng giá' : '⚙️ Bảng giá & cài đặt nhắc phí')),
        noPrices ? h('div', { className: 'banner warn', style: { marginTop: '10px' } }, h('span', null, '⚠️'), h('div', null, 'Chưa có giá gói nào — nhập ở tab 💰 Gói dịch vụ.')) : null,
        showSet && draft ? h('div', { style: { marginTop: '12px', borderTop: '1px solid var(--line)', paddingTop: '12px' } },
          // SỬA 20/10/2026 — gói & giá chỉ xem ở đây; sửa ở tab 💰 Gói dịch vụ (bảng giá chung với trang chủ)
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' } },
            h('b', null, 'Bảng giá (chung với trang chủ) · trọn khóa đến ' + vnDate(cfg.examDate) + ', còn ' + monthsUntil(cfg.examDate) + ' tháng'),
            props.onGoPricing ? h('button', { type: 'button', className: 'btn btn-secondary', onClick: props.onGoPricing }, '✏️ Sửa gói & giá ở 💰 Gói dịch vụ') : null),
          h('div', { className: 'sm-table-wrap', style: { marginTop: 0 } }, h('table', { className: 'sm-table' },
            h('thead', null, h('tr', null, ['Gói', 'Theo tháng', 'Theo quý', 'Trọn khóa', 'Tiết kiệm trọn khóa', 'Trang chủ'].map(function(t){ return h('th', { key: t }, t); }))),
            h('tbody', null, (cfg.plans || []).map(function(p){
              var m = monthsUntil(cfg.examDate), ff = cycleFee(cfg, { plan: p.key, cycle: 'full' }), save = p.monthly * m - ff;
              return h('tr', { key: p.key }, h('td', null, h('b', null, p.name)), h('td', null, vnd(p.monthly)), h('td', null, vnd(cycleFee(cfg, { plan: p.key, cycle: 'quarter' }))),
                h('td', null, vnd(ff), p.full ? null : h('span', { style: { fontSize: '0.72rem', color: 'var(--muted)' } }, ' (tự tính −' + cfg.fullOff + '%)')),
                h('td', null, save > 0 ? vnd(save) + ' (' + Math.round(save / (p.monthly * m) * 100) + '%)' : '—'),
                h('td', null, p.visible ? '✓ hiện' : h('span', { style: { color: 'var(--muted)' } }, 'ẩn')));
            })))),
          h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: '10px', marginTop: '10px' } },
            Field('Nhắc trước hạn (ngày)', h('input', { type: 'number', min: 1, max: 15, value: draft.remindDays, onChange: function(e){ setD('remindDays', Number(e.target.value) || 5); } }))),
          Field('Thông tin chuyển khoản (đưa vào tin nhắn nhắc học phí)', h('input', { value: draft.bankInfo, placeholder: 'Vd: Vietcombank 0123456789 — NGUYEN VAN A', onChange: function(e){ setD('bankInfo', e.target.value); } })),
          // THÊM 29/10/2026 — cài đặt thanh toán tự động
          h('div', { style: { border: '1px solid var(--line)', borderRadius: '10px', padding: '12px', margin: '10px 0' } },
            h('label', { style: { display: 'flex', gap: '8px', alignItems: 'center', fontWeight: 800 } }, h('input', { type: 'checkbox', checked: !!(draft.gw && draft.gw.enabled), onChange: function(e){ setD('gw', Object.assign({}, draft.gw, { enabled: e.target.checked })); } }), '⚡ Thu học phí tự động (VietQR + SePay)'),
            h('p', { style: { fontSize: '0.8rem', color: 'var(--ink-2)', margin: '6px 0 8px' } }, 'Phụ huynh quét mã QR → tiền vào tài khoản → hệ thống tự ghi nhận & gia hạn, không cần thầy đối chiếu tay.'),
            h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '10px' } },
              Field('Ngân hàng (mã VietQR)', h('div', null, h('input', { list: 'fx-bank-codes', value: (draft.gw && draft.gw.bank) || '', onChange: function(e){ setD('gw', Object.assign({}, draft.gw, { bank: e.target.value.trim().toUpperCase() })); } }), h('datalist', { id: 'fx-bank-codes' }, BANK_CODES.map(function(b){ return h('option', { key: b[0], value: b[0] }, b[1]); })))),
              Field('Số tài khoản', h('input', { value: (draft.gw && draft.gw.acc) || '', inputMode: 'numeric', onChange: function(e){ setD('gw', Object.assign({}, draft.gw, { acc: e.target.value.replace(/\s/g, '') })); } })),
              Field('Tên chủ tài khoản (không dấu)', h('input', { value: (draft.gw && draft.gw.name) || '', onChange: function(e){ setD('gw', Object.assign({}, draft.gw, { name: e.target.value.toUpperCase() })); } }))),
            h('details', { style: { fontSize: '0.82rem', marginTop: '6px' } }, h('summary', { style: { cursor: 'pointer', fontWeight: 700 } }, 'Cách kết nối SePay (làm 1 lần, ~10 phút)'),
              h('ol', { style: { margin: '6px 0 0 18px', lineHeight: 1.6 } },
                h('li', null, 'Đăng ký my.sepay.vn → "Thêm tài khoản ngân hàng" và liên kết tài khoản nhận học phí ở trên.'),
                h('li', null, 'Vào "Cấu hình công ty → Cấu trúc mã thanh toán": tiền tố ', h('b', null, 'FDY'), ', hậu tố 5 ký tự chữ + số, in hoa.'),
                h('li', null, 'Vào "Tích hợp Webhooks → Thêm webhook": URL ', h('code', null, (location.origin && location.origin !== 'null' ? location.origin : 'https://faradayai.vn') + '/api/sepay-webhook'), ', kiểu chứng thực "Apikey", tự đặt 1 khoá bí mật; chỉ gửi khi "có tiền vào".'),
                h('li', null, 'Trên Vercel → Settings → Environment Variables thêm ', h('code', null, 'SEPAY_API_KEY'), ' (đúng khoá vừa đặt ở SePay), rồi Redeploy. (Khoá dịch vụ Firebase đã có sẵn từ chức năng đăng nhập học sinh.)'),
                h('li', null, 'Tick ô trên, bấm Lưu. Thử chuyển 10.000đ với nội dung là mã của 1 em để kiểm tra.')))),
          h('p', { style: { fontSize: '0.8rem', color: 'var(--ink-2)' } }, 'Em vào học giữa năm hoặc được giá riêng: bấm nút "Gói" của em đó và sửa "Học phí mỗi kỳ".'),
          h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ window.OPC.billingSettings.save({ bankInfo: draft.bankInfo || '', remindDays: Number(draft.remindDays) || 5, gateway: { enabled: !!(draft.gw && draft.gw.enabled), bank: (draft.gw && draft.gw.bank) || '', acc: (draft.gw && draft.gw.acc) || '', name: (draft.gw && draft.gw.name) || '' } }).then(function(){ fire('Đã lưu bảng giá.'); setShowSet(false); }).catch(function(e){ fire('Không lưu được: ' + (e && e.message), true); }); } }, '💾 Lưu bảng giá')) : null,
        h('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '12px' } },
          stat('Đang đóng phí', payingCount + ' em', cnt('trial') + ' em học thử'),
          stat('Đã thu tháng ' + month.slice(5) + '/' + month.slice(0, 4), vnd(collected)),
          stat('Doanh thu ước tính / tháng', vnd(monthlyRevenue), 'quy đổi gói quý/trọn khóa ra tháng'),
          stat('Cần xử lý', (cnt('overdue') + cnt('trialEnd') + cnt('unpaid') + cnt('due')) + ' em', cnt('overdue') + ' quá hạn · ' + cnt('due') + ' sắp đến hạn'))),
      h('div', { className: 'card' },
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' } },
          [['all', 'Tất cả'], ['attention', 'Cần xử lý'], ['trial', 'Học thử'], ['ok', 'Đã đóng'], ['none', 'Chưa thiết lập']].map(function(x){
            return h('button', { key: x[0], type: 'button', className: 'eb-nano-chip' + (filter === x[0] ? ' active' : ''), onClick: function(){ setFilter(x[0]); } }, x[1]); })),
        h('div', { className: 'sm-table-wrap', style: { marginTop: 0 } }, h('table', { className: 'sm-table' },
          h('thead', null, h('tr', null, ['Học sinh', 'Gói', 'Cách đóng', 'Học phí/kỳ', 'Trạng thái', 'Lần đóng gần nhất', ''].map(function(t){ return h('th', { key: t }, t); }))),
          h('tbody', null, shown.map(function(r){
            var s = r.s, b = s.billing || {}, p = planOf(cfg, b.plan), last = (b.payments || [])[(b.payments || []).length - 1];
            return h('tr', { key: s.id },
              h('td', null, h('b', null, s.name), h('div', { style: { fontSize: '0.75rem', color: 'var(--muted)' } }, (s.lop ? 'Lớp ' + s.lop + ' · ' : '') + (s.parentPhone ? 'PH ' + s.parentPhone : 'chưa có SĐT phụ huynh'))),
              h('td', null, p ? p.name : '—'),
              h('td', null, b.cycle ? CYCLES[b.cycle] : '—'),
              h('td', null, (b.cycle && b.cycle !== 'trial' && b.cycle !== 'free') ? vnd(cycleFee(cfg, b)) : '—'),
              h('td', null, h('span', { style: { fontWeight: 700, color: r.st.c } }, r.st.t)),
              h('td', null, last ? vnDate(last.date) + ' · ' + vnd(last.amount) : '—'),
              h('td', { style: { whiteSpace: 'nowrap' } },
                h('button', { type: 'button', className: 'btn btn-success', style: { fontSize: '0.75rem', padding: '4px 9px' }, onClick: function(){ setPay(s); } }, '💵 Đóng tiền'), ' ',
                (gwOn(cfg) && s.payCode && payInfoFor(cfg, s)) ? h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.75rem', padding: '4px 9px' }, title: 'Mã QR thu học phí của em này', onClick: function(){ setQrStu(s); } }, '📱 QR') : null, ' ',
                // THÊM 26/11/2026 — link thanh toán 1 chạm: dùng được cả khi em chưa có gói (phụ huynh tự chọn gói trên trang)
                (gwOn(cfg) && s.payCode) ? h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.75rem', padding: '4px 9px' }, title: 'Chép tin nhắn kèm link chọn gói + thanh toán (mở thẳng app ngân hàng)' + (s.parentPhone ? ' rồi mở Zalo phụ huynh' : ''),
                  onClick: function(){ copy(payLinkMsg(s)).then(function(){ fire(s.parentPhone ? 'Đã chép tin nhắn kèm link — dán vào Zalo.' : 'Đã chép tin nhắn kèm link thanh toán.'); if(s.parentPhone) window.open(zalo(s.parentPhone), '_blank'); }); } }, '🔗 Link TT') : null, ' ',
                h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.75rem', padding: '4px 9px' }, onClick: function(){ setEdit(s); } }, 'Gói'), ' ',
                (s.parentPhone && ['overdue', 'due', 'trialEnd', 'unpaid'].indexOf(r.st.k) > -1) ? h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.75rem', padding: '4px 9px' }, title: 'Chép tin nhắn nhắc học phí rồi mở Zalo phụ huynh',
                  onClick: function(){ copy(billingMsg(cfg, s)).then(function(){ fire('Đã chép tin nhắn — dán vào Zalo.'); window.open(zalo(s.parentPhone), '_blank'); }); } }, '💬 Nhắc') : null));
          }))))),
      // ---- THÊM 29/10/2026: sổ giao dịch nhận tự động ----
      (gwOn(cfg) || ledger.length) ? h('div', { className: 'card', style: { marginTop: '12px' } },
        h('h3', { style: { margin: '0 0 4px' } }, '💸 Giao dịch nhận tự động'),
        h('p', { className: 'sm-sub', style: { margin: '0 0 8px' } }, (function(){ var n = ledger.filter(function(x){ return x.status === 'applied' && String(x.receivedAt || '').slice(0, 7) === month; }); return 'Tháng này: ' + n.length + ' giao dịch đã tự ghi nhận · ' + vnd(n.reduce(function(s, x){ return s + (Number(x.amount) || 0); }, 0)) + '. Giao dịch không khớp học sinh hoặc đóng thiếu hiện ở đây để thầy xử lý.'; })()),
        !ledger.length ? h('p', { style: { color: 'var(--muted)', fontSize: '0.84rem' } }, 'Chưa có giao dịch nào. Sau khi kết nối SePay, tiền phụ huynh chuyển sẽ hiện ở đây.') :
        h('div', { className: 'sm-table-wrap', style: { marginTop: 0 } }, h('table', { className: 'sm-table' },
          h('thead', null, h('tr', null, ['Thời gian', 'Số tiền', 'Nội dung', 'Học sinh', 'Kết quả', ''].map(function(t){ return h('th', { key: t }, t); }))),
          h('tbody', null, ledger.slice(0, 40).map(function(x){
            var SM = { applied: ['✅ Đã ghi nhận', 'var(--good)'], partial: ['🟡 Đóng thiếu', 'var(--warning)'], unmatched: ['❓ Chưa khớp', 'var(--critical)'], ambiguous: ['❓ Mã trùng', 'var(--critical)'], needs_setup: ['⚠️ Chưa có gói', 'var(--warning)'], manual: ['✍️ Đã ghi tay', 'var(--ink-2)'], ignored: ['— Bỏ qua', 'var(--muted)'] }[x.status] || [x.status, 'var(--muted)'];
            var needs = ['unmatched', 'ambiguous', 'needs_setup', 'partial'].indexOf(x.status) > -1;
            return h('tr', { key: x.id },
              h('td', { style: { whiteSpace: 'nowrap', fontSize: '0.8rem' } }, x.receivedAt ? vnDate(x.receivedAt) + ' ' + String(x.receivedAt).slice(11, 16) : '—'),
              h('td', null, h('b', null, vnd(x.amount))),
              h('td', { style: { fontSize: '0.78rem', maxWidth: '220px' } }, String(x.content || '').slice(0, 90)),
              h('td', null, x.studentName || '—'),
              h('td', null, h('span', { style: { fontWeight: 700, color: SM[1] } }, SM[0]), x.message ? h('div', { style: { fontSize: '0.72rem', color: 'var(--muted)' } }, x.message) : null),
              h('td', { style: { whiteSpace: 'nowrap' } }, needs ? [
                h('button', { key: 'a', type: 'button', className: 'btn btn-success', style: { fontSize: '0.72rem', padding: '3px 8px' }, onClick: function(){ if(x.studentId){ var st0 = S.list.filter(function(s){ return s.id === x.studentId; })[0]; if(st0) setPayTx({ tx: x, student: st0 }); } else setAssignTx(x); } }, 'Ghi nhận tay'), ' ',
                h('button', { key: 'b', type: 'button', className: 'sm-link-btn', onClick: function(){ window.OPC.payments.patch(x.id, { status: 'ignored' }); } }, 'Bỏ qua')] : null));
          }))))) : null,
      edit ? h(PlanModal, { cfg: cfg, student: edit, fireToast: fire, onClose: function(){ setEdit(null); } }) : null,
      pay ? h(PayModal, { cfg: cfg, student: pay, fireToast: fire, onClose: function(){ setPay(null); } }) : null,
      qrStu ? h(QrModal, { cfg: cfg, student: qrStu, fireToast: fire, onClose: function(){ setQrStu(null); } }) : null,
      assignTx ? h(AssignModal, { tx: assignTx, students: S.list, onClose: function(){ setAssignTx(null); }, onPick: function(id){ var st1 = S.list.filter(function(s){ return s.id === id; })[0]; setPayTx({ tx: assignTx, student: st1 }); setAssignTx(null); } }) : null,
      payTx ? h(PayModal, { cfg: cfg, student: payTx.student, fireToast: fire, initial: { amount: payTx.tx.amount, note: 'SePay #' + (payTx.tx.sepayId || payTx.tx.id) }, onRecorded: function(){ window.OPC.payments.patch(payTx.tx.id, { status: 'manual', studentId: payTx.student.id, studentName: payTx.student.name }); }, onClose: function(){ setPayTx(null); } }) : null);
  }

  // ------------------------------------------------------------------ 3) việc hôm nay
  function doneKey(){ return 'opc-today-done-' + ymd(); }
  function loadDone(){ try{ return JSON.parse(localStorage.getItem(doneKey()) || '{}') || {}; }catch(e){ return {}; } }
  function saveDone(m){ try{ localStorage.setItem(doneKey(), JSON.stringify(m)); }catch(e){} }
  function TodayPanel(props){
    var cfg = useBilling(), S = useStudents(), fire = props.fireToast, zl = useZaloLink();
    var leadsState = React.useState([]); var leads = leadsState[0], setLeads = leadsState[1];
    var regsState = React.useState([]); var regs = regsState[0], setRegs = regsState[1];
    var bkState = React.useState([]); var bks = bkState[0], setBks = bkState[1]; // THÊM 24/10/2026 — khách đặt lịch tư vấn
    var doneState = React.useState(loadDone); var done = doneState[0], setDone = doneState[1];
    var showDoneState = React.useState(false); var showDone = showDoneState[0], setShowDone = showDoneState[1];
    var payState = React.useState(null); var pay = payState[0], setPay = payState[1];
    var busyState = React.useState({}); var busy = busyState[0], setBusy = busyState[1];
    var leadViewState = React.useState(null); var leadView = leadViewState[0], setLeadView = leadViewState[1]; // THÊM 1/12/2026 — 🔍 phân tích mini test
    React.useEffect(function(){
      var OPC = window.OPC, us = [];
      if(OPC.diag5 && OPC.diag5.subscribeLeads) us.push(OPC.diag5.subscribeLeads(function(snap){ setLeads(snap.docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); })); }, function(){}));
      if(OPC.bookings) us.push(OPC.bookings.subscribe(function(snap){ setBks(snap.docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); })); }, function(){}));
      if(OPC.registrations) us.push(OPC.registrations.subscribe(function(snap){ setRegs(snap.docs.map(function(d){ return Object.assign({ id: d.id }, d.data()); })); }, function(){}));
      return function(){ us.forEach(function(u){ try{ u(); }catch(e){} }); };
    }, []);
    if(!cfg || !S.list) return h('div', { className: 'card' }, h('p', { style: { color: 'var(--ink-2)' } }, 'Đang tải…'));
    function mark(id){ var n = Object.assign({}, done); if(n[id]) delete n[id]; else n[id] = 1; setDone(n); saveDone(n); }
    var items = []; // { id, group, icon, who, why, actions:[h…], prio }
    var nowMs = Date.now();
    // Khi thầy đã bắt đầu gắn gói học: chỉ nhắc các em có gói (đóng phí / học thử) — tài khoản miễn phí cả lớp (vd. 12E3)
    // không làm danh sách dài vô ích. Chưa em nào có gói thì vẫn nhắc tất cả.
    var anyPlan = S.list.some(function(s){ return s.billing && s.billing.plan; });
    S.list.filter(function(s){ return s.status !== 'inactive'; }).forEach(function(s){
      var st = S.stats[s.id] || {}, b = s.billing || {}, bs = billingStatus(cfg, b);
      var paying = b.plan ? b.cycle !== 'free' : !anyPlan;
      // học phí
      if(['overdue', 'trialEnd', 'unpaid'].indexOf(bs.k) > -1 || (bs.k === 'due' && bs.d <= 3) || (bs.k === 'trial' && bs.d != null && bs.d <= 2)){
        items.push({ id: 'fee-' + s.id + '-' + (b.paidUntil || b.trialEnd || ''), group: 'fee', prio: bs.k === 'overdue' ? 0 : 1, icon: '💳', who: s,
          why: (bs.k === 'trial' || bs.k === 'trialEnd') ? (bs.t + ' — mời phụ huynh buổi chốt / đăng ký gói') : ('Học phí: ' + bs.t),
          actions: [
            s.parentPhone ? h('button', { key: 'z', type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(billingMsg(cfg, s)).then(function(){ fire('Đã chép tin nhắn — dán vào Zalo.'); window.open(zalo(s.parentPhone), '_blank'); }); } }, '💬 Nhắc phụ huynh') : null,
            h('button', { key: 'p', type: 'button', className: 'btn btn-success', onClick: function(){ setPay(s); } }, '💵 Đã nhận tiền'),
            // THÊM 23/11/2026 — hết học thử: hệ thống KHÔNG tự khoá, thầy gọi phụ huynh xong tự quyết định khoá
            bs.k === 'trialEnd' ? h('button', { key: 'lk', type: 'button', className: 'btn btn-secondary', title: 'Khoá đăng nhập (mở lại được ở tab Học sinh)',
              onClick: function(){ if(!window.confirm('Khoá tài khoản của ' + s.name + '? Em sẽ không đăng nhập được cho đến khi thầy mở lại ở tab Học sinh.')) return;
                window.OPC.students.update(s.id, { status: 'inactive', lockedReason: 'Hết học thử', lockedAt: new Date().toISOString() })
                  .then(function(){ fire('Đã khoá tài khoản của ' + s.name + '.'); }).catch(function(){ fire('Không khoá được — thử lại.', true); }); } }, '🔒 Khoá') : null] });
      }
      // nhắc học: không hoạt động ≥ 3 ngày
      var last = [st.lastActivityAt, st.updatedAt].filter(Boolean).map(function(x){ return new Date(x).getTime(); }).filter(isFinite);
      var lastMs = last.length ? Math.max.apply(null, last) : null;
      var idle = lastMs ? Math.floor((nowMs - lastMs) / 86400000) : null;
      if(paying && (idle == null || idle >= 3)){
        items.push({ id: 'idle-' + s.id + '-' + ymd(), group: 'learn', prio: 2, icon: '⏰', who: s,
          why: idle == null ? 'Chưa làm bài nào trên FaradayAI' : (idle + ' ngày chưa làm bài'),
          actions: [ s.phone ? h('a', { key: 'z', className: 'btn btn-secondary', href: zalo(s.phone), target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '💬 Nhắn em') : null,
            s.parentPhone ? h('a', { key: 'zp', className: 'btn btn-secondary', href: zalo(s.parentPhone), target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '💬 Báo phụ huynh') : null] });
      }
      // cần thầy hỗ trợ
      var hn = st.helpNeeded || {};
      Object.keys(hn).filter(function(k){ return hn[k]; }).forEach(function(k){
        items.push({ id: 'help-' + s.id + '-' + k, group: 'help', prio: 1, icon: '🆘', who: s, why: 'Luyện 3 lượt vẫn chưa đạt: ' + (hn[k].name || k) + (hn[k].part ? ' (Phần ' + hn[k].part + ')' : '') + ' — giảng riêng ở buổi tới',
          actions: [h('button', { key: 'c', type: 'button', className: 'btn btn-secondary', onClick: function(){ window.OPC.studentStats.clearHelp(s.id, k).then(function(){ fire('Đã gỡ.'); }); } }, '✓ Đã hỗ trợ')] });
      });
      // điểm tụt
      if(st.recentTrend === 'down'){
        items.push({ id: 'down-' + s.id + '-' + ymd().slice(0, 8), group: 'help', prio: 2, icon: '📉', who: s,
          why: 'Điểm tụt gần đây (TB ' + (st.priorAvgScore != null ? Number(st.priorAvgScore).toFixed(1) : '—') + ' → ' + (st.recentAvgScore != null ? Number(st.recentAvgScore).toFixed(1) : '—') + ') — hỏi han, xem lại bài', actions: [] });
      }
      // đề giao chưa làm
      var pend = (Number(st.assignedExamsCount) || 0) - (Number(st.assignedExamsCompletedCount) || 0);
      if(pend > 0 && (idle == null || idle >= 2)){
        items.push({ id: 'ae-' + s.id + '-' + pend, group: 'learn', prio: 3, icon: '📋', who: s, why: pend + ' đề thầy giao chưa làm', actions: [] });
      }
      // link phụ huynh chưa có / cũ quá 7 ngày (chỉ em có đóng phí / học thử)
      var pvAge = s.parentViewUpdatedAt ? Math.floor((nowMs - new Date(s.parentViewUpdatedAt).getTime()) / 86400000) : null;
      if(paying && b.plan && (pvAge == null || pvAge >= 7)){
        items.push({ id: 'pv-' + s.id + '-' + (s.parentViewUpdatedAt || 'none'), group: 'parent', prio: 3, icon: '👪', who: s,
          why: pvAge == null ? 'Chưa gửi trang tiến độ cho phụ huynh' : ('Trang tiến độ đã ' + pvAge + ' ngày chưa cập nhật'),
          actions: [h('button', { key: 'u', type: 'button', className: 'btn btn-primary', disabled: !!busy[s.id], onClick: function(){
            setBusy(function(p){ var n = Object.assign({}, p); n[s.id] = 1; return n; });
            refreshParentView(s, { zaloLink: zl }).then(function(r){
              if(s.parentPhone){ copy(parentMsg(s, r.url)).then(function(){ fire('Đã cập nhật + chép tin nhắn — dán vào Zalo phụ huynh.'); window.open(zalo(s.parentPhone), '_blank'); }); }
              else { copy(r.url); fire('Đã cập nhật — đã chép link (em chưa có SĐT phụ huynh).'); }
            }).catch(function(e){ fire('Không cập nhật được: ' + (e && e.message) + ' (đã Publish firestore.rules mới chưa?)', true); })
              .then(function(){ setBusy(function(p){ var n = Object.assign({}, p); delete n[s.id]; return n; }); });
          } }, busy[s.id] ? 'Đang cập nhật…' : '🔄 Cập nhật & gửi Zalo')] });
      }
    });
    leads.filter(function(l){ return (l.status || 'new') === 'new'; }).forEach(function(l){
      items.push({ id: 'lead-' + l.id, group: 'sales', prio: 0, icon: '🌱', who: { name: l.name, lop: l.grade }, phone: l.phone,
        // SỬA 1/12/2026 — mô tả có câu sai theo chuyên đề + mức độ, mục tiêu; nút 🔍 mở phân tích + kịch bản gọi (admin-lead5.js)
        why: window.OPC_LEAD5 ? window.OPC_LEAD5.whyText(l) : ('Khách Mini test 5 phút: ' + l.correct + '/' + l.total + ' câu' + (l.weak ? ' · yếu: ' + l.weak : '') + ' — gọi tư vấn trong 24 giờ'),
        actions: [window.OPC_LEAD5 ? h('button', { key: 'an', type: 'button', className: 'btn btn-primary', onClick: function(){ setLeadView(l.id); } }, '🔍 Phân tích & kịch bản gọi') : null,
          h('a', { key: 't', className: 'btn ' + (window.OPC_LEAD5 ? 'btn-secondary' : 'btn-primary'), href: 'tel:' + phoneDigits(l.phone), style: { textDecoration: 'none' } }, '📞 Gọi ' + fmtPhone(l.phone)),
          h('button', { key: 'cp', type: 'button', className: 'btn btn-secondary', onClick: function(){ copy(String(l.phone || '').replace(/\D/g, '')).then(function(){ fire('Đã chép số ' + fmtPhone(l.phone) + '.'); }); } }, '📋 Chép số'),
          h('a', { key: 'z', className: 'btn btn-secondary', href: zalo(l.phone), target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '💬 Zalo'),
          h('button', { key: 'c', type: 'button', className: 'btn btn-secondary', onClick: function(){ window.OPC.diag5.updateLead(l.id, { status: 'contacted' }).then(function(){ fire('Đã chuyển sang "Đã liên hệ".'); }); } }, '✓ Đã liên hệ')] });
    });
    bks.filter(function(b){ return b.status === 'new' || b.status === 'noans'; }).forEach(function(b){
      var sl = b.slot ? b.slot.split(' ') : null, dd = sl ? new Date(sl[0] + 'T' + sl[1]) : null;
      var when = dd ? (['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][dd.getDay()] + ' ' + pad(dd.getDate()) + '/' + pad(dd.getMonth() + 1) + ' lúc ' + sl[1]) : (b.when || 'giờ bất kỳ');
      var isToday = sl && sl[0] === ymd();
      items.push({ id: 'bk-' + b.id, group: 'sales', prio: isToday ? -1 : 0, icon: '📅', who: { name: b.name, lop: b.role === 'ph' ? 'phụ huynh' + (b.student ? ' của ' + b.student : '') : 'học sinh' }, phone: b.phone,
        why: (isToday ? '⏰ HÔM NAY · ' : '') + 'Hẹn tư vấn ' + when + (b.status === 'noans' ? ' · lần trước chưa nghe máy' : '') + (b.note ? ' — ' + b.note : ''),
        actions: [h('a', { key: 't', className: 'btn btn-primary', href: 'tel:' + phoneDigits(b.phone), style: { textDecoration: 'none' } }, '📞 Gọi ' + fmtPhone(b.phone)),
          h('button', { key: 'c', type: 'button', className: 'btn btn-secondary', onClick: function(){ window.OPC.bookings.update(b.id, { status: 'called' }).then(function(){ fire('Đã đánh dấu "Đã gọi".'); }); } }, '✓ Đã gọi'),
          h('button', { key: 'n', type: 'button', className: 'btn btn-secondary', onClick: function(){ window.OPC.bookings.update(b.id, { status: 'noans' }); } }, '📵 Chưa nghe')] });
    });
    regs.filter(function(r){ return r.status === 'pending'; }).forEach(function(r){
      var rp = r.phone || r.parentZalo;
      items.push({ id: 'reg-' + r.id, group: 'sales', prio: 0, icon: '📝', who: { name: r.name }, phone: r.phone, phone2: r.parentZalo && r.parentZalo !== r.phone ? r.parentZalo : null,
        why: 'Đăng ký học trên trang chủ — duyệt ở tab "Học sinh"',
        actions: [rp ? h('a', { key: 't', className: 'btn btn-primary', href: 'tel:' + phoneDigits(rp), style: { textDecoration: 'none' } }, '📞 Gọi ' + fmtPhone(rp)) : null,
          r.parentZalo ? h('a', { key: 'z', className: 'btn btn-secondary', href: zalo(r.parentZalo), target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '💬 Zalo phụ huynh') : null] });
    });
    // THÊM 23/11/2026 — học sinh TỰ ĐĂNG KÝ HỌC THỬ trên trang chủ (api/student-login.js › signup): nhắc thầy nhắn chào phụ huynh
    // trong 3 ngày đầu (tạo thiện cảm sớm). Khi còn ≤ 2 ngày học thử, mục "💳 Học phí" ở trên tự nhắc gọi tư vấn chuyển gói.
    // SỬA 24/11/2026 — thêm em chọn "Đăng ký khoá học ngay" (signupSource 'pay_signup'): đã/chưa thấy chuyển khoản
    S.list.filter(function(s){ return (s.signupSource === 'free_signup' || s.signupSource === 'pay_signup') && s.status !== 'inactive' && s.signupAt && (nowMs - new Date(s.signupAt).getTime()) < 3 * 86400000; }).forEach(function(s){
      var b = s.billing || {}, left = b.trialEnd ? Math.ceil((new Date(b.trialEnd + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000) : null;
      var ref = s.referredByCode ? ' · mã giới thiệu ' + s.referredByCode + ' — cộng hoa hồng khi em đóng phí' : '';
      var isPaySignup = s.signupSource === 'pay_signup', paidFull = b.cycle === 'full' && !!b.paidUntil;
      var why = isPaySignup
        ? (paidFull ? 'Tự đăng ký khoá học và ĐÃ chuyển khoản (hệ thống đã kích hoạt tới ' + vnDate(b.paidUntil) + ')' + ref + ' — nhắn cảm ơn phụ huynh'
                    : 'Chọn "Đăng ký khoá học ngay" nhưng CHƯA thấy chuyển khoản' + (left != null ? ' (còn ' + left + ' ngày chờ)' : '') + (s.phoneReused ? ' · SĐT từng học thử' : '') + ref + ' — nhắn phụ huynh hỗ trợ thanh toán')
        : ('Tự đăng ký học thử' + (left != null ? ' (còn ' + left + ' ngày)' : '') + ref + ' — nhắn chào phụ huynh, hẹn trao đổi kết quả sau 2 tuần');
      items.push({ id: 'fs-' + s.id + (paidFull ? '-paid' : ''), group: 'sales', prio: 0, icon: isPaySignup ? (paidFull ? '💰' : '💳') : '🎓', who: s, phone: s.parentPhone,
        why: why,
        actions: [s.parentPhone ? h('a', { key: 'z', className: 'btn btn-primary', href: zalo(s.parentPhone), target: '_blank', rel: 'noopener', style: { textDecoration: 'none' } }, '💬 Zalo phụ huynh') : null,
          s.parentPhone ? h('a', { key: 't', className: 'btn btn-secondary', href: 'tel:' + phoneDigits(s.parentPhone), style: { textDecoration: 'none' } }, '📞 Gọi ' + fmtPhone(s.parentPhone)) : null,
          // THÊM 23/11/2026 (lần 2) — gọi/nhắn thấy số phụ huynh không có thật -> khoá tài khoản học thử (Gmail + SĐT vẫn bị giữ, không đăng ký học thử lại được)
          h('button', { key: 'lk', type: 'button', className: 'btn btn-secondary', title: 'Số điện thoại / thông tin không có thật — khoá tài khoản học thử này',
            onClick: function(){ if(!window.confirm('Khoá tài khoản học thử của ' + s.name + '? Em sẽ không đăng nhập được nữa (mở lại được ở tab Học sinh).')) return;
              window.OPC.students.update(s.id, { status: 'inactive', lockedReason: 'Thông tin học thử không đúng', lockedAt: new Date().toISOString() })
                .then(function(){ fire('Đã khoá tài khoản học thử của ' + s.name + '.'); }).catch(function(){ fire('Không khoá được — thử lại.', true); }); } }, '🔒 Số sai — khoá')] });
    });
    var GROUPS = [['sales', '🌱 Khách mới & đăng ký'], ['fee', '💳 Học phí'], ['help', '🆘 Cần thầy hỗ trợ'], ['learn', '⏰ Nhắc học'], ['parent', '👪 Gửi tiến độ cho phụ huynh']];
    var total = items.length, doneN = items.filter(function(it){ return done[it.id]; }).length;
    var d = new Date(), wd = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][d.getDay()];
    return h('div', null,
      h('div', { className: 'card' },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
          h('div', null, h('h3', { style: { margin: 0 } }, '📌 Việc hôm nay — ' + wd + ', ' + vnDate(ymd())),
            h('p', { className: 'sm-sub', style: { margin: '4px 0 0' } }, total ? ('Còn ' + (total - doneN) + '/' + total + ' việc. Tích ✓ khi xong — danh sách tự làm mới mỗi ngày.') : 'Hôm nay không có việc nào cần làm 🎉')),
          h('label', { style: { fontSize: '0.84rem', display: 'flex', gap: '6px', alignItems: 'center' } }, h('input', { type: 'checkbox', checked: showDone, onChange: function(e){ setShowDone(e.target.checked); } }), 'Hiện việc đã xong')),
        total ? h('div', { style: { height: '8px', background: 'var(--surface-2)', borderRadius: '99px', overflow: 'hidden', marginTop: '10px' } },
          h('div', { style: { width: Math.round(doneN / total * 100) + '%', height: '100%', background: 'var(--good)', transition: 'width .3s' } })) : null),
      GROUPS.map(function(g){
        var list = items.filter(function(it){ return it.group === g[0] && (showDone || !done[it.id]); }).sort(function(a, b){ return a.prio - b.prio; });
        var all = items.filter(function(it){ return it.group === g[0]; });
        if(!all.length) return null;
        return h('div', { key: g[0], className: 'card' },
          h('h4', { style: { margin: '0 0 8px' } }, g[1] + ' (' + all.filter(function(it){ return !done[it.id]; }).length + ')'),
          !list.length ? h('p', { style: { color: 'var(--ink-2)', fontSize: '0.86rem', margin: 0 } }, 'Đã xong hết ✓') :
          list.map(function(it){
            var isDone = !!done[it.id];
            return h('div', { key: it.id, style: { display: 'flex', gap: '10px', alignItems: 'center', padding: '8px 0', borderTop: '1px solid var(--line)', opacity: isDone ? 0.5 : 1, flexWrap: 'wrap' } },
              h('input', { type: 'checkbox', checked: isDone, onChange: function(){ mark(it.id); }, title: 'Đánh dấu đã xong hôm nay', style: { width: '20px', height: '20px', flex: 'none' } }),
              h('span', { style: { fontSize: '1.1rem', flex: 'none' } }, it.icon),
              h('div', { style: { flex: '1 1 260px', minWidth: 0 } },
                h('b', null, it.who.name || '—'), it.who.lop ? h('span', { style: { color: 'var(--muted)', fontSize: '0.8rem' } }, ' · ' + it.who.lop) : null,
                it.phone ? h('a', { href: 'tel:' + phoneDigits(it.phone), style: { marginLeft: '8px', fontWeight: 800, fontSize: '1rem', color: 'var(--accent)', textDecoration: 'none', whiteSpace: 'nowrap' } }, '☎ ' + fmtPhone(it.phone)) : null,
                it.phone2 ? h('a', { href: 'tel:' + phoneDigits(it.phone2), style: { marginLeft: '8px', fontWeight: 700, fontSize: '0.9rem', color: 'var(--ink-2)', textDecoration: 'none', whiteSpace: 'nowrap' } }, 'PH ' + fmtPhone(it.phone2)) : null,
                h('div', { style: { fontSize: '0.84rem', color: 'var(--ink-2)', textDecoration: isDone ? 'line-through' : 'none' } }, it.why)),
              h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, (it.actions || []).filter(Boolean)));
          }));
      }),
      pay ? h(PayModal, { cfg: cfg, student: pay, fireToast: fire, onClose: function(){ setPay(null); } }) : null,
      (function(){ // THÊM 1/12/2026 — lấy bản mới nhất của khách từ danh sách (ghi chú vừa lưu hiện ngay)
        var lv = leadView && window.OPC_LEAD5 ? leads.filter(function(x){ return x.id === leadView; })[0] : null;
        return lv ? h(window.OPC_LEAD5.LeadModal, { key: lv.id, lead: lv, fireToast: fire, onClose: function(){ setLeadView(null); } }) : null;
      })());
  }

  window.OPC_OPS = { TodayPanel: TodayPanel, BillingPanel: BillingPanel, ParentLinkBox: ParentLinkBox,
    refreshParentView: refreshParentView, buildParentSnapshot: buildParentSnapshot, billingStatus: billingStatus, _u: { cycleFee: cycleFee, monthsUntil: monthsUntil, addMonths: addMonths } };
})(window);
