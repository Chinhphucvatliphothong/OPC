// ================= FaradayAI — "người gác cổng" AI: xác thực + HẠN MỨC =================
// THÊM 2/12/2026
// Trước đây các hàm AI cho học sinh (ai-tutor, ai-socratic, ai-suggest,
// ai-adaptive-priority) KHÔNG kiểm tra ai đang gọi — bất kỳ ai biết địa chỉ
// /api/... đều tiêu được key Gemini của thầy. Nay mỗi lần gọi phải kèm "vé"
// Firebase (ID token) của học sinh đang đăng nhập; máy chủ:
//   1) xác minh vé → biết chắc là học sinh nào, thuộc khu (tenant) nào;
//   2) đọc students/{uid}.billing → xếp nhóm: paid / trial / free / expired;
//   3) đếm lượt trong ai_usage/{uid} (theo NGÀY và THÁNG, giờ Việt Nam) và chặn
//      khi vượt hạn mức đặt trong tenants.js (aiQuota). Admin không bị giới hạn.
// Collection ai_usage KHÔNG có trong firestore.rules → trình duyệt không đọc/ghi
// được (mặc định bị từ chối), chỉ máy chủ (Admin SDK) ghi → học sinh không tự
// "reset" lượt được. KHÔNG cần Publish lại rules.
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { tenantFromReq, adminAppFor, geminiKeyFor } from './tenant.js';

var T = globalThis.FaradayTenants;

function vnYmd(){ return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); }

function readToken(req){
  var auth = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || '');
  var m = auth.match(/^Bearer\s+(.+)$/i);
  if(m) return m[1].trim();
  var b = req.body;
  if(typeof b === 'string'){ try{ b = JSON.parse(b); }catch(e){ b = null; } }
  return (b && typeof b.idToken === 'string') ? b.idToken : '';
}

// = cùng quy ước với api/student-login.js › billState (đơn giản hoá còn 4 nhóm)
export function tierOf(s, today){
  s = s || {};
  if(s.status === 'inactive') return 'expired';
  var b = s.billing || {};
  if(!b.plan || b.cycle === 'free') return 'free';   // thầy cấp miễn phí / tài khoản cũ chưa gán gói
  if(b.cycle === 'trial') return (b.trialEnd && String(b.trialEnd).slice(0, 10) < today) ? 'expired' : 'trial';
  if(!b.paidUntil) return 'expired';
  return String(b.paidUntil).slice(0, 10) >= today ? 'paid' : 'expired';
}

function quotaFor(tenant, tier){
  var q = Object.assign({}, T.defaultQuota, (tenant && tenant.aiQuota) || {});
  return { lim: q[tier] || q.free || { askPerDay: 0, askPerMonth: 0 }, autoPerDay: Number(q.autoPerDay) || 0 };
}

function overMsg(tier, scope, n){
  if(tier === 'expired') return 'Gói học của em đã hết hạn nên chỉ còn ít lượt hỏi FaradayAI mỗi ngày — đóng học phí (nút 💳 trong app) để dùng tiếp đầy đủ nhé.';
  var base = scope === 'day'
    ? 'Hôm nay em đã dùng hết ' + n + ' lượt hỏi FaradayAI. Lượt mới mở lại từ 0 giờ đêm nay nhé.'
    : 'Tháng này em đã dùng hết ' + n + ' lượt hỏi FaradayAI — nhắn thầy nếu em cần thêm.';
  return tier === 'paid' ? base : (base + ' Gói Pro có nhiều lượt hơn.');
}

// Dùng ở đầu mỗi hàm AI:
//   var g = await guardAi(req, res, { feature: 'tutor', kind: 'ask' });
//   if(!g) return;            // đã trả lỗi 401/403/429 cho trình duyệt
//   ... gọi Gemini bằng g.apiKey ...; nếu Gemini lỗi: await g.refund();
// kind: 'ask'  = học sinh chủ động hỏi (tính vào askPerDay/askPerMonth)
//       'auto' = app tự gọi ngầm (tính vào autoPerDay)
export async function guardAi(req, res, opts){
  opts = opts || {};
  var kind = opts.kind === 'auto' ? 'auto' : 'ask';
  var feature = String(opts.feature || 'ai').slice(0, 30);
  var tenant = tenantFromReq(req);
  var apiKey = geminiKeyFor(tenant);
  var noop = async function(){};

  var token = readToken(req);
  if(!token){ res.status(401).json({ error: 'Em cần đăng nhập để dùng FaradayAI — tải lại trang rồi thử lại nhé.', code: 'AUTH' }); return null; }

  var app;
  try{ app = adminAppFor(tenant); }
  catch(e){
    console.error('ai-guard: thiếu cấu hình Firebase Admin cho khu', tenant.id, e && e.message);
    res.status(500).json({ error: 'Máy chủ chưa cấu hình Firebase cho khu này (' + tenant.id + ') — thầy cô kiểm tra biến môi trường trên Vercel.', code: 'CONFIG' });
    return null;
  }

  var decoded;
  try{ decoded = await getAuth(app).verifyIdToken(token); }
  catch(e){ res.status(401).json({ error: 'Phiên đăng nhập đã hết — em tải lại trang rồi thử lại nhé.', code: 'AUTH' }); return null; }

  var email = String(decoded.email || '').toLowerCase();
  var admins = (tenant.adminEmails || []).map(function(x){ return String(x).toLowerCase(); });
  if(email && admins.indexOf(email) > -1) return { tenant: tenant, apiKey: apiKey, tier: 'admin', uid: decoded.uid, refund: noop };

  var db = getFirestore(app);
  var uid = decoded.uid, today = vnYmd(), month = today.slice(0, 7);
  var usageRef = db.collection('ai_usage').doc(uid);
  var out;
  try{
    out = await db.runTransaction(async function(tx){
      var sSnap = await tx.get(db.collection('students').doc(uid));
      if(!sSnap.exists) return { block: 403, error: 'Không tìm thấy tài khoản học sinh — em đăng nhập lại nhé.', code: 'NO_STUDENT' };
      var tier = tierOf(sSnap.data(), today);
      var qa = quotaFor(tenant, tier);
      var uSnap = await tx.get(usageRef);
      var u = uSnap.exists ? uSnap.data() : {};
      var dayAsk = u.day === today ? (Number(u.dayAsk) || 0) : 0;
      var dayAuto = u.day === today ? (Number(u.dayAuto) || 0) : 0;
      var monthAsk = u.month === month ? (Number(u.monthAsk) || 0) : 0;
      if(kind === 'auto'){
        if(dayAuto >= qa.autoPerDay) return { block: 429, error: 'Đã đủ lượt gợi ý tự động hôm nay.', code: 'QUOTA_AUTO', tier: tier };
        dayAuto++;
      }else{
        var perDay = Number(qa.lim.askPerDay) || 0, perMonth = Number(qa.lim.askPerMonth) || 0;
        if(dayAsk >= perDay) return { block: 429, error: overMsg(tier, 'day', perDay), code: 'QUOTA_DAY', tier: tier };
        if(monthAsk >= perMonth) return { block: 429, error: overMsg(tier, 'month', perMonth), code: 'QUOTA_MONTH', tier: tier };
        dayAsk++; monthAsk++;
      }
      var byF = (u.day === today && u.byFeature && typeof u.byFeature === 'object') ? Object.assign({}, u.byFeature) : {};
      byF[feature] = (Number(byF[feature]) || 0) + 1;
      tx.set(usageRef, {
        day: today, month: month, dayAsk: dayAsk, dayAuto: dayAuto, monthAsk: monthAsk, byFeature: byF,
        total: (Number(u.total) || 0) + 1, tier: tier, tenant: tenant.id, lastAt: new Date().toISOString()
      });
      return { tier: tier, leftDay: kind === 'ask' ? Math.max(0, (Number(qa.lim.askPerDay) || 0) - dayAsk) : null };
    });
  }catch(e){
    // Lỗi sổ sách bất ngờ (Firestore chập chờn…): KHÔNG chặn việc học của em — cho qua và ghi log.
    console.error('ai-guard: lỗi đếm lượt, tạm cho qua:', e && e.message);
    return { tenant: tenant, apiKey: apiKey, tier: 'unknown', uid: uid, refund: noop };
  }

  if(out.block){ res.status(out.block).json({ error: out.error, code: out.code, tier: out.tier || null }); return null; }
  if(out.leftDay != null){ try{ res.setHeader('X-AI-Left-Today', String(out.leftDay)); }catch(e){} }

  // Gemini lỗi thì trả lại lượt vừa trừ (em không bị mất lượt oan).
  var refunded = false;
  async function refund(){
    if(refunded) return; refunded = true;
    try{
      var upd = { total: FieldValue.increment(-1) };
      upd['byFeature.' + feature] = FieldValue.increment(-1);
      if(kind === 'auto') upd.dayAuto = FieldValue.increment(-1);
      else { upd.dayAsk = FieldValue.increment(-1); upd.monthAsk = FieldValue.increment(-1); }
      var snap = await usageRef.get();
      if(snap.exists && snap.data().day === vnYmd()) await usageRef.update(upd);
    }catch(e){ console.error('ai-guard: lỗi trả lại lượt:', e && e.message); }
  }
  return { tenant: tenant, apiKey: apiKey, tier: out.tier, uid: uid, refund: refund };
}

// ================= THÊM 2/12/2026 — chỉ ADMIN của khu mới gọi được các hàm AI phía quản trị =================
// (ai-tex, ai-verify, ai-lesson, ai-voice, ai-parent-report, ai-suggest-nano). Trước đây ai biết địa chỉ
// /api/... cũng gọi được → tiêu key Gemini của thầy. Nay phải kèm ID token của tài khoản Google đã đăng nhập
// trang admin, và email đó nằm trong tenants.js › adminEmails của đúng khu. Admin không bị đếm hạn mức.
export async function guardAdmin(req, res){
  var tenant = tenantFromReq(req);
  var token = readToken(req);
  if(!token){ res.status(401).json({ error: 'Cần đăng nhập trang quản trị (admin) để dùng tính năng AI này — tải lại trang admin rồi thử lại.', code: 'AUTH' }); return null; }
  var app;
  try{ app = adminAppFor(tenant); }
  catch(e){
    console.error('ai-guard: thiếu cấu hình Firebase Admin cho khu', tenant.id, e && e.message);
    res.status(500).json({ error: 'Máy chủ chưa cấu hình Firebase cho khu này (' + tenant.id + ') — kiểm tra biến môi trường trên Vercel.', code: 'CONFIG' });
    return null;
  }
  var decoded;
  try{ decoded = await getAuth(app).verifyIdToken(token); }
  catch(e){ res.status(401).json({ error: 'Phiên đăng nhập admin đã hết — tải lại trang admin rồi thử lại.', code: 'AUTH' }); return null; }
  var email = String(decoded.email || '').toLowerCase();
  var admins = (tenant.adminEmails || []).map(function(x){ return String(x).toLowerCase(); });
  if(!email || admins.indexOf(email) < 0){ res.status(403).json({ error: 'Tài khoản này không có quyền dùng tính năng AI của trang quản trị.', code: 'NOT_ADMIN' }); return null; }
  return { tenant: tenant, apiKey: geminiKeyFor(tenant), email: email };
}
