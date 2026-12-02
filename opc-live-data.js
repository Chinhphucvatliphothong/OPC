/**
 * OPC Luyện Thi Vật Lí — Kết nối dữ liệu THẬT (Firestore) cho trang học sinh
 * ---------------------------------------------------------------------
 * Trang học sinh (index.html) trước đây chỉ dùng dữ liệu minh hoạ cứng
 * (QUESTION_BANK trong prepscholar.js, danh sách học sinh mẫu trong
 * prepscholar-ui.js). File này nạp DỮ LIỆU THẬT từ cùng project Firebase
 * mà admin.html dùng, để:
 *   1) Học sinh đăng nhập bằng tên đăng nhập/mật khẩu thầy đã cấp sẵn khi
 *      thêm học sinh trong admin (nút "🔄 Đồng bộ đăng nhập").
 *   2) Nạp ngân hàng đề thật (collection "de_thi") thay cho câu hỏi minh hoạ.
 *
 * SỬA 25/9/2026 — chuyển sang Firebase Authentication THẬT (trước khi mở
 * công khai ra thị trường): "loginStudent" giờ gọi api/student-login.js
 * (server, dùng Firebase Admin SDK kiểm tra username/mật khẩu — không lộ
 * qua firestore.rules nữa) để lấy 1 Custom Token, rồi ký vào phiên Firebase
 * Auth thật bằng signInWithCustomToken. Từ đây firestore.rules mới biết
 * chắc chắn request.auth.uid == đúng studentId, nên khoá được: ngân hàng đề
 * + hồ sơ học sinh không còn đọc công khai (không cần đăng nhập) được nữa,
 * mỗi em chỉ đọc/ghi đúng dữ liệu của chính mình (xem firestore.rules).
 * Phiên đăng nhập giờ do chính Firebase Auth SDK lưu lại (bền hơn hẳn
 * sessionStorage cũ — sống sót qua cả việc đóng hẳn trình duyệt, không chỉ
 * trong 1 tab), nên "resumeSession" chỉ cần chờ onAuthStateChanged báo lại.
 * KHÔNG cần sửa gì ở prepscholar-ui.js cho phần đăng nhập/đăng xuất — vẫn
 * gọi đúng loginStudent/resumeSession/logoutStudent như cũ (đúng như ghi
 * chú cũ đã tính trước: "chỉ cần sửa trong file này").
 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, deleteDoc, query, orderBy, limit, where
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import {
  getAuth, onAuthStateChanged, signInWithCustomToken, signOut
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";

// SỬA 2/12/2026 — Firebase chọn theo tên miền (tenants.js, nạp trước file này). Không có tenants.js thì dùng config cũ bên dưới.
var firebaseConfig = (window.FaradayTenant && window.FaradayTenant.firebaseConfig) || {
  apiKey: "AIzaSyDurMtOnC6ghLYFIRBteHL348i-D983oRk",
  authDomain: "opcluyenthivatli.firebaseapp.com",
  projectId: "opcluyenthivatli",
  storageBucket: "opcluyenthivatli.firebasestorage.app",
  messagingSenderId: "90488773349",
  appId: "1:90488773349:web:4bd83994c72afe12dc920c",
  measurementId: "G-T3W59KBK01"
};

var app = initializeApp(firebaseConfig);
var db = getFirestore(app);
var auth = getAuth(app);

// ================= Đăng nhập học sinh =================
async function loginStudent(usernameRaw, passwordRaw){
  var username = String(usernameRaw || '').trim().toLowerCase();
  var password = String(passwordRaw || '');
  if(!username || !password){
    return { ok: false, error: 'Vui lòng nhập đủ tên đăng nhập và mật khẩu.' };
  }
  try{
    var res = await fetch('/api/student-login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username, password: password })
    });
    var data = await res.json().catch(function(){ return {}; });
    if(!res.ok || !data || !data.ok || !data.token){
      // SỬA 26/11/2026 — tài khoản đang khoá (hết học thử) + đúng mật khẩu: server trả kèm link thanh toán để hiện nút "Đóng học phí" + "Chia sẻ link"
      return { ok: false, error: (data && data.error) || 'Đăng nhập thất bại — thử lại sau ít phút.', locked: !!(data && data.locked), payUrl: (data && data.payUrl) || '' };
    }
    await signInWithCustomToken(auth, data.token);
    var stuSnap = await getDoc(doc(db, 'students', data.studentId));
    if(!stuSnap.exists()){
      return { ok: false, error: 'Tài khoản không hợp lệ — liên hệ thầy cô để được hỗ trợ.' };
    }
    // SỬA 1/10/2026: id của DOC luôn thắng — nếu hồ sơ lỡ có trường "id" riêng, trước đây nó ĐÈ lên mã doc
    // khiến đường dẫn ghi students/{id}/attempts sai và bị rules từ chối (uid != id).
    return { ok: true, student: Object.assign({}, stuSnap.data(), { id: stuSnap.id }) };
  }catch(e){
    console.error('Lỗi đăng nhập học sinh:', e);
    return { ok: false, error: 'Lỗi kết nối tới máy chủ (' + (e && (e.code || e.message) || 'không rõ') + ') — thử lại sau ít phút.' };
  }
}

// THÊM 26/11/2026 — link thanh toán 1 chạm của CHÍNH em đang đăng nhập (student-extras.js › thẻ "Gói học / Đóng học phí")
async function getMyPayLink(){
  try{
    if(!auth.currentUser) return null;
    var idToken = await auth.currentUser.getIdToken();
    var res = await fetch('/api/student-login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pay_link', idToken: idToken }) });
    var data = await res.json().catch(function(){ return null; });
    return (res.ok && data && data.ok) ? data : null;
  }catch(e){ console.error('Lỗi lấy link thanh toán:', e); return null; }
}

// THÊM 2/12/2026 — "vé" đăng nhập gửi kèm mỗi lần gọi AI (api/_lib/ai-guard.js kiểm tra + đếm hạn mức theo gói).
// Trả về object header để ghép vào fetch; chưa đăng nhập thì trả {} (máy chủ sẽ báo cần đăng nhập).
async function getAiAuthHeaders(){
  try{
    if(!auth.currentUser) await waitForAuthUser();
    if(!auth.currentUser) return {};
    var t = await auth.currentUser.getIdToken();
    return t ? { Authorization: 'Bearer ' + t } : {};
  }catch(e){ console.error('Lỗi lấy vé đăng nhập cho AI:', e); return {}; }
}

function logoutStudent(){
  signOut(auth).catch(function(e){ console.error('Lỗi đăng xuất:', e); });
}

// Chờ Firebase Auth SDK tự báo lại phiên đăng nhập cũ (đã lưu bền trên máy
// học sinh từ lần đăng nhập trước — KHÔNG cần sessionStorage tự quản nữa).
// onAuthStateChanged luôn gọi lại ít nhất 1 lần lúc khởi động (null nếu
// chưa từng đăng nhập/đã đăng xuất), nên Promise này luôn resolve.
function waitForAuthUser(){
  return new Promise(function(resolve){
    var unsub = onAuthStateChanged(auth, function(user){
      unsub();
      resolve(user);
    });
  });
}

async function resumeSession(){
  try{
    var user = await waitForAuthUser();
    if(!user) return null;
    var stuSnap = await getDoc(doc(db, 'students', user.uid));
    if(!stuSnap.exists()){ logoutStudent(); return null; }
    return Object.assign({}, stuSnap.data(), { id: stuSnap.id });
  }catch(e){
    console.error('Lỗi tải lại phiên đăng nhập:', e);
    return null;
  }
}

// ================= Lịch sử luyện tập thật =================
// Lưu dưới subcollection students/{studentId}/attempts — KHÔNG lưu lại toàn
// bộ nội dung câu hỏi (đã có sẵn trong ngân hàng đề), chỉ lưu điểm số + kết
// quả đúng/sai từng câu (kèm nanoId/baiKey/topicKey) để tính lại mastery
// thật. SỬA 25/9/2026: nhờ Firebase Auth thật (xem loginStudent ở trên),
// firestore.rules giờ chỉ cho phép đúng học sinh đang đăng nhập (hoặc
// admin) ghi vào đúng attempts của chính mình — không còn ai ghi được cho
// người khác nữa.
// THÊM 1/10/2026 — Firestore TỪ CHỐI cả bản ghi nếu có bất kỳ trường undefined
// (lỗi "Unsupported field value: undefined"), khiến kết quả bài làm mất âm
// thầm. Loại bỏ trường undefined (và đổi undefined trong mảng thành null) trước
// khi ghi để một trường thiếu không làm mất cả lượt làm bài.
function stripUndefined(v){
  if(Array.isArray(v)) return v.map(function(x){ return x === undefined ? null : stripUndefined(x); });
  if(v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype){
    var o = {};
    Object.keys(v).forEach(function(k){ if(v[k] !== undefined) o[k] = stripUndefined(v[k]); });
    return o;
  }
  return v;
}

// ---- THÊM 1/10/2026 — HÀNG ĐỢI LƯU BÀI + LƯU IDEMPOTENT ----
// Trước đây lưu thất bại là MẤT bài làm (admin không thấy em nào đã làm). Nay:
//  - mỗi lượt nộp có clientId -> dùng làm ID doc, nên lưu lại nhiều lần vẫn chỉ
//    ra ĐÚNG 1 doc (không trùng lượt);
//  - lưu thất bại -> bản ghi được giữ trong localStorage của máy và tự lưu lại
//    ở lần đăng nhập kế tiếp (flushPendingAttempts) hoặc khi em bấm "Lưu lại";
//  - lỗi trả về kèm mã lỗi + uid đang đăng nhập để chẩn đoán đúng nguyên nhân.
var PENDING_KEY = 'faradayai_pending_attempts_v1';
function readPending(){
  try{
    var raw = window.localStorage.getItem(PENDING_KEY);
    var arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  }catch(e){ return []; }
}
function writePending(arr){
  try{ window.localStorage.setItem(PENDING_KEY, JSON.stringify(arr.slice(-20))); }catch(e){}
}
function queueAttempt(studentId, record){
  if(!record || !record.clientId) return;
  var arr = readPending().filter(function(x){ return !(x && x.record && x.record.clientId === record.clientId); });
  arr.push({ studentId: studentId, record: record });
  writePending(arr);
}
function dequeueAttempt(clientId){
  writePending(readPending().filter(function(x){ return !(x && x.record && x.record.clientId === clientId); }));
}
function saveErrorInfo(e){
  return {
    ok: false,
    error: (e && e.code) || 'unknown',
    message: (e && e.message) || '',
    authUid: (auth.currentUser && auth.currentUser.uid) || null,
    online: (typeof navigator !== 'undefined') ? navigator.onLine !== false : true
  };
}
async function saveAttempt(studentId, attempt){
  if(!studentId) return { ok: false, error: 'Thiếu studentId.' };
  var rec = Object.assign({}, attempt, { createdAt: (attempt && attempt.createdAt) || new Date().toISOString() });
  try{
    var ref = rec.clientId
      ? doc(db, 'students', studentId, 'attempts', String(rec.clientId))
      : doc(collection(db, 'students', studentId, 'attempts'));
    await setDoc(ref, stripUndefined(rec));
    if(rec.clientId) dequeueAttempt(rec.clientId);
    return { ok: true, id: ref.id };
  }catch(e){
    console.error('Lỗi lưu kết quả luyện tập:', e);
    queueAttempt(studentId, rec);
    return saveErrorInfo(e);
  }
}
// THÊM 7/10/2026 — đánh dấu "em vừa hoạt động" (lastActivityAt) vào student_stats bằng merge (không đụng các trường khác),
// để trang admin / "Hàng nhắc học" không coi em đang làm dở là "chưa làm bài". Lỗi thì bỏ qua (không quan trọng).
async function touchActivity(studentId){
  if(!studentId) return false;
  try{
    await setDoc(doc(db, 'student_stats', String(studentId)), { lastActivityAt: new Date().toISOString() }, { merge: true });
    return true;
  }catch(e){ console.warn('Không ghi được lastActivityAt:', e && e.code); return false; }
}
// Lưu nốt các bài còn tồn trên máy này của em (gọi ngay sau khi đăng nhập).
async function flushPendingAttempts(studentId){
  var list = readPending().filter(function(x){ return x && x.studentId === studentId && x.record; });
  var saved = 0;
  for(var i = 0; i < list.length; i++){
    var r = await saveAttempt(studentId, list[i].record);
    if(r && r.ok) saved++; else break;
  }
  return saved;
}
// Tự chẩn đoán: em đang đăng nhập bằng tài khoản nào, đọc/ghi được lịch sử không.
async function diagnoseSave(studentId){
  var out = {
    studentId: studentId || null,
    authUid: (auth.currentUser && auth.currentUser.uid) || null,
    online: (typeof navigator !== 'undefined') ? navigator.onLine !== false : true,
    pending: readPending().filter(function(x){ return x && x.studentId === studentId; }).length,
    read: null, write: null
  };
  try{
    await getDocs(query(collection(db, 'students', studentId, 'attempts'), limit(1)));
    out.read = 'ok';
  }catch(e){ out.read = (e && e.code) || 'unknown'; }
  try{
    var pref = doc(db, 'students', studentId, 'attempts', '_ping');
    await setDoc(pref, { type: 'ping', createdAt: new Date().toISOString() });
    await deleteDoc(pref);
    out.write = 'ok';
  }catch(e){ out.write = (e && e.code) || 'unknown'; }
  return out;
}

async function loadAttempts(studentId, max){
  if(!studentId) return [];
  try{
    var snap = await getDocs(query(
      collection(db, 'students', studentId, 'attempts'),
      orderBy('createdAt', 'desc'),
      limit(max || 100)
    ));
    var out = [];
    snap.forEach(function(d){ out.push(Object.assign({ id: d.id }, d.data())); });
    return out;
  }catch(e){
    console.error('Lỗi tải lịch sử luyện tập:', e);
    return [];
  }
}

// ================= THÊM 16/10/2026 — EM ĐÃ XEM VIDEO THẦY CHỮA CHƯA =================
// students/{studentId}/videoViews/{examId_qN} — 1 doc cho mỗi câu (đoạn video) em từng mở:
//   { qId, examId, index, segSec, opens, watchedSec, pct, completed, totalPlaySec, firstAt, lastAt }
// watchedSec/pct giữ MỨC CAO NHẤT qua các lần xem (xem lại lần 2 xem ít hơn không làm tụt);
// totalPlaySec cộng dồn thời gian phát thật. Ghi do video-walkthrough.js báo lên (info.onProgress).
// Rules: chỉ đúng em đó hoặc admin đọc/ghi (khối match /videoViews trong firestore.rules).
var videoWriteChain = Promise.resolve(); // ghi lần lượt, tránh 2 lần ghi cùng lúc đè nhau
function recordVideoView(studentId, ev){
  if(!studentId || !ev || !ev.qId) return Promise.resolve(null);
  videoWriteChain = videoWriteChain.then(async function(){
    try{
      var ref = doc(db, 'students', String(studentId), 'videoViews', String(ev.qId));
      var snap = await getDoc(ref);
      var old = snap.exists() ? (snap.data() || {}) : {};
      var now = new Date().toISOString();
      var rec = {
        qId: String(ev.qId),
        examId: ev.examId || old.examId || null,
        index: ev.index != null ? Number(ev.index) : (old.index != null ? old.index : null),
        segSec: Number(ev.segSec) || old.segSec || 0,
        opens: (Number(old.opens) || 0) + (ev.kind === 'open' ? 1 : 0),
        watchedSec: Math.max(Number(old.watchedSec) || 0, Number(ev.watchedSec) || 0),
        pct: Math.max(Number(old.pct) || 0, Number(ev.pct) || 0),
        completed: !!(old.completed || ev.completed),
        totalPlaySec: (Number(old.totalPlaySec) || 0) + Math.max(0, Math.min(3600, Number(ev.deltaSec) || 0)),
        firstAt: old.firstAt || now,
        lastAt: now
      };
      await setDoc(ref, rec);
      return rec;
    }catch(e){
      console.warn('Không ghi được lượt xem video chữa đề:', e && e.code);
      return null;
    }
  });
  return videoWriteChain;
}
async function loadVideoViews(studentId){
  if(!studentId) return {};
  try{
    var snap = await getDocs(collection(db, 'students', String(studentId), 'videoViews'));
    var out = {};
    snap.forEach(function(d){ out[d.id] = d.data(); });
    return out;
  }catch(e){
    console.warn('Không tải được lượt xem video:', e && e.code);
    return {};
  }
}

// ================= Đề cá nhân hóa được giao =================
// Lưu dưới subcollection students/{studentId}/assignedExams — GHI chỉ do
// admin.html (Firebase Auth thật) khi giáo viên bấm "Giao đề cho học sinh"
// trong panel "Tạo đề theo lộ trình cá nhân hóa". Mỗi đề đã chứa SẴN câu hỏi
// ở đúng định dạng QUESTION_BANK (xem toStudentQuestionShape trong
// admin.html, lặp lại transformQuestion/resolveQuestionImages ở trên) nên
// trang luyện tập chỉ cần đọc và cho làm bài ngay, không cần transform gì
// thêm.
async function loadAssignedExams(studentId, max){
  if(!studentId) return [];
  try{
    var snap = await getDocs(query(
      collection(db, 'students', studentId, 'assignedExams'),
      orderBy('createdAt', 'desc'),
      limit(max || 20)
    ));
    var out = [];
    snap.forEach(function(d){ out.push(Object.assign({ id: d.id }, d.data())); });
    return out;
  }catch(e){
    console.error('Lỗi tải đề được giao:', e);
    return [];
  }
}

// ================= Đăng ký lớp thử nghiệm (trang giới thiệu) =================
// THÊM 24/9/2026 — thay cho luồng mailto cũ trong index.html (gửi thẳng mật
// khẩu tự đặt qua email, không lưu gì lại nên lỡ sót email là mất luôn
// lead). Ghi thẳng vào collection "registrations" — công khai (create) vì
// học sinh đăng ký chưa có tài khoản gì, nhưng bị firestore.rules giới hạn
// chặt (chỉ đúng các trường liệt kê, đúng kiểu, status luôn 'pending') để
// tránh bị spam ghi rác. Thầy cô duyệt trong admin.html (panel "Danh sách
// học sinh" — banner "Đăng ký chờ duyệt") rồi mới tạo tài khoản thật, tự
// sinh username/mật khẩu — KHÔNG còn thu mật khẩu tự đặt của học sinh nữa.
// THÊM 2/10/2026 — chuẩn hoá mã giới thiệu: bỏ dấu tiếng Việt, bỏ khoảng trắng, IN HOA,
// chỉ giữ A-Z 0-9 _ -. Mã cũ sinh từ tên có dấu (vd. "TÚ123VLY") — học sinh gõ
// "TU123VLY" vẫn khớp khi admin so khớp bằng cùng hàm này (xem admin.html).
function normalizeReferralCode(v){
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

// THÊM 2/10/2026 — mức ưu đãi giới thiệu do admin đặt (settings/referral, đọc công khai).
// discountVnd: giảm cho học sinh mới nhập mã hợp lệ; commissionVnd: cộng cho người giới thiệu.
// Chưa cấu hình/lỗi mạng -> mặc định 100.000đ (đúng mức cũ).
async function loadReferralSettings(){
  var out = { discountVnd: 100000, commissionVnd: 100000, giftNew: '', giftReferrer: '' };
  try{
    var snap = await getDoc(doc(db, 'settings', 'referral'));
    if(snap.exists()){
      var d = snap.data() || {};
      if(isFinite(Number(d.discountVnd)) && Number(d.discountVnd) >= 0) out.discountVnd = Number(d.discountVnd);
      if(isFinite(Number(d.commissionVnd)) && Number(d.commissionVnd) >= 0) out.commissionVnd = Number(d.commissionVnd);
      out.giftNew = String(d.giftNew || '').slice(0, 160);            // THÊM 2/11/2026 — quà tặng bằng chữ (vd. "Tặng gói luyện ĐGNL V-ACT")
      out.giftReferrer = String(d.giftReferrer || '').slice(0, 160);
    }
  }catch(e){ console.warn('Lỗi tải ưu đãi giới thiệu:', e); }
  return out;
}

// THÊM 5/10/2026 — nano-point do thầy tự thêm trong admin (settings/nanoExtra, đọc công khai): gộp vào
// OPC_NANO trước khi dựng bản đồ kiến thức/ngân hàng câu hỏi. Lỗi mạng -> dùng danh mục có sẵn, không chặn.
async function loadNanoExtra(){
  try{
    var snap = await getDoc(doc(db, 'settings', 'nanoExtra'));
    var items = snap.exists() ? ((snap.data() || {}).items || []) : [];
    if(window.OPC_NANO && window.OPC_NANO.setExtra) window.OPC_NANO.setExtra(items);
    // THÊM 6/10/2026 — quan hệ tiên quyết do thầy chỉnh (settings/nanoPrereq). Nạp SAU nano-point mở rộng vì các cạnh
    // có thể trỏ tới nano-point mới thêm. Lỗi/chưa có doc -> dùng gợi ý ban đầu có sẵn trong nano-map.js.
    try{
      var psnap = await getDoc(doc(db, 'settings', 'nanoPrereq'));
      var edits = psnap.exists() ? ((psnap.data() || {}).edits || []) : [];
      if(window.OPC_NANO && window.OPC_NANO.setPrereqEdits) window.OPC_NANO.setPrereqEdits(edits);
    }catch(e2){ console.warn('Lỗi tải quan hệ tiên quyết:', e2); }
    return items.length;
  }catch(e){ console.warn('Lỗi tải nano-point mở rộng:', e); return 0; }
}

async function submitRegistration(data){
  try{
    var ref = doc(collection(db, 'registrations'));
    await setDoc(ref, {
      name: String((data && data.name) || '').slice(0, 99),
      gmail: String((data && data.gmail) || '').slice(0, 119),
      phone: String((data && data.phone) || '').slice(0, 19),
      parentZalo: String((data && data.parentZalo) || '').slice(0, 19),
      referralCode: normalizeReferralCode((data && data.referralCode) || '').slice(0, 29),
      status: 'pending',
      createdAt: new Date().toISOString(),
      // THÊM 2/11/2026 — gói khách chọn trên trang chủ đi kèm trong "source" (landing_page:<mã gói>:<tên gói>) nên KHÔNG cần đổi
      // quy tắc Firestore; admin đọc lại để gán gói + mở học thử khi duyệt.
      source: 'landing_page' + (data && data.plan ? ':' + String(data.plan).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) + ':' + String((data && data.planName) || '').replace(/[:\n\r]/g, ' ').slice(0, 60) : '')
    });
    return { ok: true, id: ref.id };
  }catch(e){
    console.error('Lỗi gửi đăng ký lớp thử nghiệm:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// ================= Số liệu học tập thật (cho trang Giám sát của thầy cô) ====
// Ghi vào collection RIÊNG ở cấp cao nhất "student_stats/{studentId}" (KHÔNG
// phải subcollection của students/{studentId}) vì phiên học của học sinh
// không có quyền ghi vào chính document students/{studentId} (document đó
// admin-only, xem firestore.rules). student_stats là bản "snapshot" mastery/
// điểm dự đoán/sổ câu sai mới nhất do CHÍNH trang luyện tập tự tính (qua
// computeStudentStatsFromAttempts trong prepscholar.js) rồi ghi đè lại sau
// mỗi lần nộp bài — nhờ vậy trang admin (PrepScholarMonitoringPanel) chỉ cần
// đọc 1 lần toàn bộ collection này thay vì đọc attempts của từng học sinh.
// SỬA 25/9/2026: firestore.rules giờ chỉ cho phép đúng học sinh đang đăng
// nhập ghi vào đúng student_stats của chính mình (request.auth.uid ==
// studentId) — xem match /student_stats/{studentId} trong firestore.rules.
async function saveStudentStats(studentId, stats){
  if(!studentId) return { ok: false, error: 'Thiếu studentId.' };
  try{
    var ref = doc(db, 'student_stats', studentId);
    await setDoc(ref, stripUndefined(Object.assign({}, stats, { updatedAt: new Date().toISOString() })), { merge: true });
    return { ok: true };
  }catch(e){
    console.error('Lỗi lưu số liệu học tập:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// ================= Mặt bằng chung (peer benchmark) cho Radar 5 chiều ========
// Đọc TOÀN BỘ collection student_stats (SỬA 25/9/2026: giờ chỉ đọc được khi
// đã đăng nhập thật — request.auth != null — không còn công khai cho người
// lạ nữa, xem firestore.rules) để tính trung bình cộng radar5 của MỌI học
// sinh THẬT đã có số liệu, dùng
// vẽ đường "Mặt bằng chung" trên biểu đồ Radar của từng em. Đây là số liệu
// THẬT (trung bình của các bạn học cùng hệ thống OPC) — KHÔNG PHẢI mặt bằng
// chuẩn quốc gia "THPT 2026" (không có nguồn dữ liệu đó) nên giao diện phải
// ghi rõ "Mặt bằng chung OPC", không được gắn nhãn quốc gia dễ gây hiểu nhầm.
// Trả về null nếu chưa có học sinh nào có đủ số liệu cho ít nhất 1 chiều.
async function loadPeerRadar5(){
  try{
    var snap = await getDocs(collection(db, 'student_stats'));
    var sums = { lyThuyet: 0, vdc: 0, neBayTF: 0, doThi: 0, tinhNhanh: 0 };
    var counts = { lyThuyet: 0, vdc: 0, neBayTF: 0, doThi: 0, tinhNhanh: 0 };
    var studentsCounted = 0;
    snap.forEach(function(d){
      var r = (d.data() || {}).radar5;
      if(!r) return;
      var any = false;
      Object.keys(sums).forEach(function(k){
        if(r[k] != null){ sums[k] += Number(r[k]); counts[k]++; any = true; }
      });
      if(any) studentsCounted++;
    });
    if(!studentsCounted) return null;
    var avg = {};
    Object.keys(sums).forEach(function(k){ avg[k] = counts[k] ? Math.round(sums[k] / counts[k]) : null; });
    avg.sampleSize = studentsCounted;
    return avg;
  }catch(e){
    console.error('Lỗi tải mặt bằng chung Radar 5 chiều:', e);
    return null;
  }
}

// ================= Hình ảnh minh họa =================
// Ảnh được nạp ở CẤP ĐỀ THI (giáo viên chọn nhiều file cùng lúc khi upload
// .tex), không gắn trực tiếp theo từng câu trong Firestore. parseTexBank
// (admin.html) chỉ ghi lại TÊN FILE mà mỗi câu tham chiếu qua lệnh
// \includegraphics{...} (q.images: mảng tên file). Ở đây ta khớp tên file đó
// với danh sách ảnh thật của đề (exam.images: {name, url/dataUrl, ...}) để
// lấy đúng dữ liệu ảnh (dataURL đã nén) hiển thị cho học sinh.
// Nếu đề có nhiều ảnh/dung lượng lớn, saveExamDoc (admin.html) đã tách ảnh
// sang subcollection "images" — cần tải riêng trước khi khớp tên.
// col (THÊM 30/9/2026): collection chứa đề — mặc định 'de_thi'; ngân hàng
// HSG/Olympic dùng 'de_thi_hsg' / 'de_thi_olympic'.
async function loadExamImages(examId, imagesMeta, col){
  if(!imagesMeta || !imagesMeta.length) return [];
  if(imagesMeta[0] && (imagesMeta[0].url || imagesMeta[0].dataUrl)) return imagesMeta;
  try{
    var snap = await getDocs(collection(db, col || 'de_thi', examId, 'images'));
    var map = {};
    snap.forEach(function(d){ map[d.id] = d.data(); });
    return imagesMeta.map(function(im, idx){
      var full = map['img_' + idx] || map[im.subdocId];
      return full ? Object.assign({}, im, full) : im;
    });
  }catch(e){
    console.warn('Lỗi tải subcollection images:', e);
    return imagesMeta;
  }
}

function normalizeImgName(name){
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/^.*[\\/]/, '') // bỏ đường dẫn thư mục nếu có
    .replace(/\.[a-z0-9]+$/i, ''); // bỏ phần đuôi file để so khớp linh hoạt hơn
}

// Trả về mảng {name, url} các ảnh mà 1 câu hỏi tham chiếu, dựa trên danh sách
// tên file trong q.images và danh sách ảnh thật đã tải của đề thi.
function resolveQuestionImages(q, examImages){
  var refs = q.images || [];
  if(!refs.length || !examImages || !examImages.length) return [];
  var out = [];
  refs.forEach(function(ref){
    var key = normalizeImgName(ref);
    var found = examImages.filter(function(im){ return normalizeImgName(im.name) === key; })[0];
    var url = found ? (found.url || found.dataUrl) : '';
    if(url) out.push({ name: ref, url: url });
  });
  return out;
}

// THÊM 4/10/2026 — ĐỌC ĐÁP ÁN TRẢ LỜI NGẮN từ chuỗi LaTeX trong \shortans{...}.
// Lỗi cũ: "1{,}73" (dấu phẩy thập phân viết trong ngoặc để KaTeX hiện đúng) bị cắt ở "{" nên đọc ra 1.
// Nay chuẩn hoá {,} -> , rồi đọc đủ số; hiểu cả dạng 2{,}5\cdot10^{3}. Trả { value, decimals, exp } hoặc null.
// decimals = số chữ số sau dấu thập phân của đáp án gốc (dùng suy ra dung sai chấm bài).
function parseShortAnswer(raw){
  var s = String(raw == null ? '' : raw)
    .replace(/\{\s*,\s*\}/g, ',').replace(/\{\s*\.\s*\}/g, '.')
    .replace(/\$/g, '').replace(/\\[,;:!]/g, '').replace(/\\ /g, '').replace(/~/g, '');
  var sci = /(-?\d+(?:[.,]\d+)?)\s*(?:\\cdot|\\times|·|×|\*)\s*10\s*\^\s*\{?\s*(-?\d+)\s*\}?/.exec(s);
  var m = sci || /-?\d+(?:[.,]\d+)?/.exec(s);
  if(!m) return null;
  var mant = String(sci ? sci[1] : m[0]).replace(',', '.');
  var exp = sci ? parseInt(sci[2], 10) : 0;
  var dot = mant.indexOf('.');
  var decimals = dot < 0 ? 0 : mant.length - dot - 1;
  var value = Number((Number(mant) * Math.pow(10, exp)).toPrecision(12));
  if(!isFinite(value)) return null;
  return { value: value, decimals: decimals, exp: exp };
}

// ================= Ngân hàng đề thật =================
// Chuyển 1 câu hỏi ở định dạng admin.html (parseTexBank) sang định dạng mà
// prepscholar.js / prepscholar-ui.js đang render (xem QUESTION_BANK mẫu).
// THÊM 14/10/2026 — câu "dựa vào câu trên" mang theo dữ kiện câu trước (xem prepscholar.js linkPrevContext)
function linkCtx(list){
  var E = window.PrepScholarEngine;
  try{ return (E && E.linkPrevContext) ? E.linkPrevContext(list) : list; }catch(e){ console.warn('linkPrevContext lỗi:', e); return list; }
}

function transformQuestion(q, examMeta){
  var NANO = window.OPC_NANO;
  var chuDe = NANO ? NANO.findChuDeByText(q.chuDeLon) : null;
  var bai = null;
  if(NANO){
    bai = (q.nanoBaiKey && NANO.getBai(q.nanoBaiKey)) || NANO.findBaiByText(q.dangBai, chuDe ? chuDe.key : null);
  }
  var topicKey = chuDe ? chuDe.key : (bai ? bai.chuDeKey : null);
  var out = {
    id: examMeta.examId + '_q' + q.index,
    topicKey: topicKey,
    topicName: chuDe ? chuDe.name : (q.chuDeLon || 'Khác'),
    subtopic: bai ? bai.name : (q.dangBai || ''),
    part: q.part || 'I',
    level: q.level || 'M2',
    stem: q.stem || '',
    loiGiai: q.loigiai || '',
    images: resolveQuestionImages(q, examMeta.images),
    groupPassage: q.groupPassage || null,
    groupImages: resolveQuestionImages({ images: q.groupImages || [] }, examMeta.images),
    ctxFrom: q.ctxFrom != null ? q.ctxFrom : null, // THÊM 14/10/2026 — ngữ cảnh lấy từ câu trước (index)
    // THÊM 9/11/2026 — chùm tường minh (PrepScholarEngine.buildGroups): các câu cùng groupId (cùng đề) là 1 chùm, bốc đề phải lấy đủ cả chùm
    groupId: q.groupId || null, groupSeq: q.groupSeq || null, groupSize: q.groupSize || null, groupKind: q.groupKind || null,
    examTitle: examMeta.title,
    examId: examMeta.examId,
    baiKey: (q.nanoBaiKey || (bai ? bai.key : '')) || '',
    nanoId: (q.nanoPointIds && q.nanoPointIds[0]) || null,
    // THÊM 5/10/2026 — TẤT CẢ nano-point của câu (đề thi thử thường gộp 2-3); nanoId ở trên = nano đầu tiên
    nanoIds: (q.nanoPointIds && q.nanoPointIds.length) ? q.nanoPointIds.slice() : [],
    // THÊM 28/9/2026 — chương 1–4 (khoá/mở chương theo học sinh, xem
    // curriculum.js). null = chưa gắn chương -> không bao giờ hiện cho học
    // sinh (PrepScholarEngine chỉ giữ câu thuộc chương đã mở).
    chuong: window.OPC_CURRICULUM ? window.OPC_CURRICULUM.inferChuong(q) : null
  };
  if(q.type === 'choiceTF'){
    out.statements = (q.options || []).map(function(o){ return { key: o.key, text: o.text, isTrue: !!o.isTrue }; });
  } else if(q.type === 'shortans'){
    // SỬA 4/10/2026 — dùng parseShortAnswer (hiểu "1{,}73"); dung sai = nửa đơn vị chữ số cuối của đáp án
    // gốc (1,73 -> ±0,005; 7,5 -> ±0,05; 12 -> ±0,5). Trước đây cố định ±0,5 cho mọi câu nên đáp án 1,73
    // mà em điền 2 vẫn được tính đúng.
    var pa = parseShortAnswer(q.shortans);
    out.correctAnswer = pa ? pa.value : null;
    // SỬA 5/11/2026 — Phần III chấm CHÍNH XÁC (xem shortAnsMatch trong prepscholar.js): dung sai = 0
    out.tolerance = 0;
    out.unit = '';
  } else {
    out.options = (q.options || []).map(function(o){ return { key: o.key, text: o.text }; });
    var correct = (q.options || []).filter(function(o){ return o.isTrue; })[0];
    out.correctKey = correct ? correct.key : null;
  }
  return out;
}

// ================= THÊM 18/11/2026 — BỘ NHỚ ĐỆM NGÂN HÀNG ĐỀ TRÊN MÁY (IndexedDB) =================
// Ngân hàng lớn (hàng nghìn câu + ảnh) nên mỗi lần đăng nhập phải chờ tải hết mới dùng được.
// Nay lưu bản đã tải vào IndexedDB của trình duyệt: lần sau vào là dùng NGAY bản trên máy,
// đồng thời vẫn tải bản mới từ Firestore ở chế độ nền rồi thay vào khi xong (đề thầy vừa nạp vẫn cập nhật).
// Lỗi IndexedDB (chế độ ẩn danh, trình duyệt cũ, đầy bộ nhớ) → bỏ qua, chạy như cũ.
var BANK_DB = 'faradayai-cache', BANK_STORE = 'kv';
// SỬA 19/11/2026 — mỗi khối 1 bản riêng (máy phòng lab dùng chung cho học sinh khác khối)
function bankKey(khoi){ return 'questionBank_v2_k' + (Number(khoi) === 10 || Number(khoi) === 11 ? Number(khoi) : 12); }
function bankDbOpen(){
  return new Promise(function(resolve, reject){
    if(!window.indexedDB){ reject(new Error('no-idb')); return; }
    var req = window.indexedDB.open(BANK_DB, 1);
    req.onupgradeneeded = function(){ try{ req.result.createObjectStore(BANK_STORE); }catch(e){} };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
async function bankCacheGet(key){
  try{
    var dbi = await bankDbOpen();
    return await new Promise(function(resolve){
      var tx = dbi.transaction(BANK_STORE, 'readonly');
      var rq = tx.objectStore(BANK_STORE).get(key);
      rq.onsuccess = function(){ resolve(rq.result || null); };
      rq.onerror = function(){ resolve(null); };
    });
  }catch(e){ return null; }
}
async function bankCachePut(key, val){
  try{
    var dbi = await bankDbOpen();
    await new Promise(function(resolve){
      var tx = dbi.transaction(BANK_STORE, 'readwrite');
      tx.objectStore(BANK_STORE).put(val, key);
      tx.oncomplete = resolve; tx.onerror = resolve; tx.onabort = resolve;
    });
  }catch(e){}
}
// Đọc ngân hàng đã lưu trên máy (null nếu chưa có). Đăng kí lại video chữa đề như khi tải thật.
async function loadCachedQuestionBank(khoi){
  var c = await bankCacheGet(bankKey(khoi));
  if(!c || !c.list || !c.list.length) return null;
  if(window.OPC_WALKTHROUGH && c.walk){
    c.walk.forEach(function(w){ try{ window.OPC_WALKTHROUGH.register(w.id, w.title, w.video); }catch(e){} });
  }
  return c.list;
}

// SỬA 2/10/2026 — tải ảnh của các đề SONG SONG (trước đây tải lần lượt từng đề
// nên ngân hàng lớn chờ rất lâu sau đăng nhập) và ghi lại mã lỗi cuối cùng vào
// lastBankError để giao diện biết "tải lỗi" khác "ngân hàng thật sự trống".
var lastBankError = null;
// SỬA 19/11/2026 — CHỈ TẢI ĐỀ ĐÚNG KHỐI của học sinh (khoi: 10/11/12). Đề cũ chưa có trường khoi = khối 12.
// Khối 10/11: hỏi thẳng where('khoi','==',k). Khối 12: khi admin đã bổ sung khoi:12 cho mọi đề cũ
// (settings/bankMeta.khoiBackfilled — admin.html tự làm khi thầy mở trang quản trị) thì cũng hỏi where('khoi','==',12);
// chưa bổ sung thì tải như cũ rồi lọc bỏ đề khối 10/11. Không dùng orderBy trong truy vấn có where
// (khỏi phải tạo chỉ mục ghép) — sắp xếp mới nhất trước ngay trên máy.
function examKhoi(ex){ var n = Number(ex && ex.khoi); return (n === 10 || n === 11) ? n : 12; }
function createdMs(ex){ var c = ex && ex.createdAt; return c && c.toMillis ? c.toMillis() : (c && c.seconds ? c.seconds * 1000 : 0); }
async function loadRealQuestionBank(khoiArg){
  try{
    lastBankError = null;
    var khoi = (Number(khoiArg) === 10 || Number(khoiArg) === 11) ? Number(khoiArg) : 12;
    var direct = khoi !== 12;
    if(!direct){
      var meta = await loadSettingsDoc('bankMeta');
      direct = !!(meta && meta.khoiBackfilled);
    }
    var snap = direct
      ? await getDocs(query(collection(db, 'de_thi'), where('khoi', '==', khoi)))
      : await getDocs(query(collection(db, 'de_thi'), orderBy('createdAt', 'desc')));
    var docs = [];
    snap.forEach(function(d){ if(examKhoi(d.data()) === khoi) docs.push(d); });
    docs.sort(function(a, b){ return createdMs(b.data()) - createdMs(a.data()); });
    var imagesList = await Promise.all(docs.map(function(d){
      var ex = d.data() || {};
      return loadExamImages(d.id, ex.images);
    }));
    var all = [];
    var walk = []; // THÊM 18/11/2026 — lưu kèm mốc video chữa đề để dùng lại khi đọc từ bộ nhớ máy
    for(var i = 0; i < docs.length; i++){
      var d = docs[i];
      var exam = d.data() || {};
      var resolvedImages = imagesList[i];
      var meta = { examId: d.id, title: exam.title || '', images: resolvedImages };
      // SỬA 14/10/2026 — gắn dữ kiện câu trước cho câu "dựa vào câu trên" (PrepScholarEngine.linkPrevContext)
      linkCtx(exam.questions || []).forEach(function(q){
        all.push(transformQuestion(q, meta));
      });
      // THÊM 1/10/2026 — VIDEO CHỮA ĐỀ: ghi lại mốc video của đề này vào bảng
      // tra OPC_WALKTHROUGH (theo examId). Giao diện tra theo mã câu hỏi
      // (examId + '_q' + index) LÚC HIỂN THỊ — nên đề đã giao trước khi thêm
      // video, hay câu bị bốc/xáo ở chế độ nào, đều tìm đúng đoạn.
      if(window.OPC_WALKTHROUGH) window.OPC_WALKTHROUGH.register(d.id, exam.title || '', exam.videoWalkthrough || null);
      walk.push({ id: d.id, title: exam.title || '', video: exam.videoWalkthrough || null });
    }
    if(all.length) bankCachePut(bankKey(khoi), { savedAt: Date.now(), list: all, walk: walk }); // THÊM 18/11/2026 — không chờ, lưu nền (SỬA 19/11: theo khối)
    return all;
  }catch(e){
    console.error('Lỗi tải ngân hàng đề thật:', e);
    lastBankError = (e && (e.code || e.message)) || 'unknown';
    return [];
  }
}

// ================= Đề HSG tỉnh/TP & đội tuyển Olympic =================
// THÊM 30/9/2026 — 2 ngân hàng RIÊNG, KHÔNG đi qua loadRealQuestionBank
// (nên không bao giờ lẫn vào luyện tập/thi thử Vật lí 12). firestore.rules
// chỉ cho đọc khi hồ sơ học sinh có specialAccess chứa track tương ứng —
// chưa được mở thì trả { ok:false, locked:true }.
var SPECIAL_COLLECTIONS = { hsg: 'de_thi_hsg', olympic: 'de_thi_olympic', dgnl: 'de_thi_dgnl' }; // SỬA 26/10/2026 — thêm ĐGNL ĐHQG-HCM

// Chỉ tải DANH SÁCH đề (tiêu đề, số câu) — chưa tải ảnh cho nhẹ.
async function loadSpecialExamList(track){
  var col = SPECIAL_COLLECTIONS[track];
  if(!col) return { ok: false, error: 'Mục không tồn tại.' };
  try{
    var snap = await getDocs(query(collection(db, col), orderBy('createdAt', 'desc')));
    var list = [];
    snap.forEach(function(d){
      var ex = d.data() || {};
      var qs = ex.questions || [];
      list.push({ id: d.id, title: ex.title || 'Đề không tên', bai: ex.bai || '', chuDe: ex.chuDe || '',
        khoi: Number(ex.khoi) || 12, // THÊM 28/10/2026 — khối của đề HSG/Olympic (thiếu = 12)
        total: qs.length, essayCount: qs.filter(function(q){ return q.type === 'essay'; }).length, minutes: ex.minutes || null,
        images: ex.images || [], questions: qs });
    });
    return { ok: true, list: list };
  }catch(e){
    if(e && e.code === 'permission-denied') return { ok: false, locked: true };
    console.error('Lỗi tải đề ' + track + ':', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// Chuẩn bị 1 đề để làm: tải ảnh + đổi từng câu sang dạng hiển thị.
async function loadSpecialExam(track, exam){
  var imgs = await loadExamImages(exam.id, exam.images, SPECIAL_COLLECTIONS[track]);
  return linkCtx(exam.questions || []).map(function(q){
    return {
      index: q.index, part: q.part || 'I', type: q.type || 'choice', level: q.level || '',
      nano: q.nanoName || '', // THÊM 27/10/2026 — nano AI tự tạo cho đề ĐGNL (tên đơn vị kiến thức nhỏ nhất)
      section: q.chuDeLon || '', topic: q.dangBai || '', // THÊM 26/10/2026 — phần thi ĐGNL (Toán học / Phân tích số liệu / Suy luận khoa học…)
      stem: q.stem || '', loiGiai: q.loigiai || '',
      options: q.type === 'essay' ? [] : (q.options || []).map(function(o){ return { key: o.key, text: o.text, isTrue: !!o.isTrue }; }),
      shortans: q.shortans || null,
      images: resolveQuestionImages(q, imgs),
      groupPassage: q.groupPassage || null,
      groupImages: resolveQuestionImages({ images: q.groupImages || [] }, imgs)
    };
  });
}

// Lưu kết quả tự chấm — subcollection RIÊNG specialAttempts (không đụng
// attempts/student_stats của luyện thi Vật lí 12).
async function saveSpecialAttempt(studentId, data){
  if(!studentId) return { ok: false };
  try{
    var ref = doc(collection(db, 'students', studentId, 'specialAttempts'));
    await setDoc(ref, stripUndefined(Object.assign({}, data, { createdAt: new Date().toISOString() })));
    return { ok: true };
  }catch(e){
    console.error('Lỗi lưu kết quả HSG/Olympic:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// THÊM 26/10/2026 — kết quả luyện đề riêng của em theo mục (vd 'dgnl'), mới nhất trước
// THÊM 30/11/2026 — ghi kết quả ĐGNL vào đúng 1 doc có id định sẵn (đề được giao: 'dgnlpaper_<đề>' — làm online / tự nhập / tự chụp phiếu
// đều ghi đè đúng doc này, thầy chấm lại cũng vậy) + đánh dấu đề giao đã có kết quả. merge: không xoá trường cũ.
async function saveSpecialAttemptId(studentId, id, data){
  if(!studentId || !id) return { ok: false };
  try{
    await setDoc(doc(db, 'students', String(studentId), 'specialAttempts', String(id)), stripUndefined(data), { merge: true });
    return { ok: true };
  }catch(e){
    console.error('Lỗi lưu kết quả ĐGNL:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

async function loadSpecialAttempts(studentId, track){
  try{
    var snap = await getDocs(collection(db, 'students', String(studentId), 'specialAttempts'));
    var out = []; snap.forEach(function(d){ var x = d.data() || {}; if(!track || x.track === track) out.push(Object.assign({ id: d.id }, x)); });
    return out.sort(function(a, b){ return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); });
  }catch(e){ console.warn('Không tải được kết quả luyện đề riêng:', e && e.code); return []; }
}

// ================= Cấu hình Gói dịch vụ (giá/tính năng/ẩn-hiện) =============
// Đọc doc đơn "settings/pricing" do admin quản lý (panel "💰 Gói dịch vụ"
// trong admin.html) để trang chủ hiển thị đúng giá/tính năng hiện hành, và
// admin có thể ẩn/hiện từng gói hoặc cả mục mà không cần sửa code / deploy
// lại. Nếu doc chưa từng được lưu (admin chưa mở panel lần nào) hoặc lỗi
// mạng -> trả { ok:false } để trang chủ GIỮ NGUYÊN giá mặc định đã in sẵn
// trong HTML — không bao giờ vỡ giao diện chỉ vì chưa cấu hình.
async function loadPricingPlans(){
  try{
    var snap = await getDoc(doc(db, 'settings', 'pricing'));
    if(!snap.exists()) return { ok: false };
    return { ok: true, data: snap.data() };
  }catch(e){
    console.error('Lỗi tải cấu hình Gói dịch vụ:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// ================= Khoá/mở chương (settings/curriculum) =====================
// THÊM 28/9/2026 — doc đơn "settings/curriculum" { defaultUnlockedChapters }
// do admin quản lý (panel "📚 Quản lý chương" trong admin.html). "settings"
// đọc công khai (xem firestore.rules). Doc chưa tồn tại / lỗi mạng -> trả
// null để nơi gọi dùng mặc định [1,2] (OPC_CURRICULUM.getUnlockedChapters).
async function loadCurriculum(){
  try{
    var snap = await getDoc(doc(db, 'settings', 'curriculum'));
    return snap.exists() ? snap.data() : null;
  }catch(e){
    console.error('Lỗi tải cấu hình chương (settings/curriculum):', e);
    return null;
  }
}

// ================= THÊM 15/10/2026 — "CHẨN ĐOÁN 5 PHÚT" (phễu khách mới trên trang chủ) =================
// settings/diagnostic5 (đọc công khai): { enabled, title, minutes, questions:[{id,stem,options[{key,text}],correctKey,
// topicKey,topicName,baiName,level}], zaloLink }. Khách KHÔNG cần đăng nhập. Kết quả + liên hệ khách để lại ghi vào
// diag_leads (chỉ được TẠO, admin mới đọc); diag_events đếm lượt bắt đầu/hoàn thành để đo tỉ lệ chuyển đổi.
async function loadDiagnostic5(){
  try{
    var snap = await getDoc(doc(db, 'settings', 'diagnostic5'));
    if(!snap.exists()) return { ok: false, empty: true };
    var d = snap.data() || {};
    if(d.enabled === false) return { ok: false, disabled: true };
    return { ok: true, data: d };
  }catch(e){
    console.error('Lỗi tải Chẩn đoán 5 phút:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}
function diagSrc(){
  try{
    var p = new URLSearchParams(location.search);
    return String(p.get('utm_source') || p.get('src') || p.get('ref') || (document.referrer ? new URL(document.referrer).hostname : '') || 'direct').slice(0, 40);
  }catch(e){ return 'direct'; }
}
async function logDiagEvent(type, score){
  try{
    var rec = { type: String(type).slice(0, 10), createdAt: new Date().toISOString(), src: diagSrc() };
    if(typeof score === 'number' && isFinite(score)) rec.score = Math.max(0, Math.min(100, Math.round(score)));
    await setDoc(doc(collection(db, 'diag_events')), rec);
  }catch(e){ /* thống kê — lỗi thì bỏ qua, không ảnh hưởng khách */ }
}
async function submitDiagLead(data){
  var diag = data.diag || {}, rec = null;
  try{
    var r = doc(collection(db, 'diag_leads'));
    rec = {
      name: String(data.name || '').slice(0, 80),
      phone: String(data.phone || '').slice(0, 20),
      grade: String(data.grade || '').slice(0, 10),
      school: String(data.school || '').slice(0, 100),
      target: String(data.target || '').slice(0, 10),
      correct: Math.max(0, Math.min(100, Number(diag.correct) || 0)),
      total: Math.max(0, Math.min(100, Number(diag.total) || 0)),
      score10: Math.max(0, Math.min(10, Number(diag.score10) || 0)),
      weak: String(diag.weak || '').slice(0, 300),
      strong: String(diag.strong || '').slice(0, 300),
      answers: String(diag.answers || '').slice(0, 3000),   // THÊM 1/12/2026 — bài làm từng câu (JSON) cho thầy phân tích trước khi gọi
      levels: String(diag.levels || '').slice(0, 200),      // THÊM 1/12/2026 — đúng/tổng theo mức độ (Nhận biết… Vận dụng cao)
      seconds: Math.max(0, Math.min(3600, Math.round(Number(diag.seconds) || 0))),
      src: diagSrc(),
      status: 'new',
      createdAt: new Date().toISOString()
    };
    await setDoc(r, rec);
    return { ok: true, id: r.id };
  }catch(e){
    // SỬA 1/12/2026 — firestore.rules cũ (chưa Publish bản mới) chưa cho 2 trường answers/levels -> gửi lại bản cũ để KHÔNG mất khách
    if(rec && e && e.code === 'permission-denied'){
      try{
        var r2 = doc(collection(db, 'diag_leads'));
        var old = Object.assign({}, rec); delete old.answers; delete old.levels;
        await setDoc(r2, old);
        console.warn('diag_leads: đã lưu không kèm bài làm từng câu — cần Publish firestore.rules mới.');
        return { ok: true, id: r2.id, legacy: true };
      }catch(e2){ e = e2; }
    }
    console.error('Lỗi gửi kết quả Chẩn đoán 5 phút:', e);
    return { ok: false, error: (e && e.code) || 'unknown' };
  }
}

// ================= THÊM 23/10/2026 — THI THỬ THÁNG · VIDEO BÀI GIẢNG · KHẢO SÁT (student-extras.js) =================
// video_lessons: thư viện bài giảng lý thuyết (FaradayAI) + video YouTube ứng dụng thực tế — đọc khi đã đăng nhập.
async function loadLessons(){
  try{
    var snap = await getDocs(collection(db, 'video_lessons'));
    var out = []; snap.forEach(function(d){ out.push(Object.assign({ id: d.id }, d.data())); });
    return out.filter(function(l){ return l.published !== false; });
  }catch(e){ console.warn('Không tải được thư viện video bài giảng:', e && e.code); return []; }
}
// THÊM 24/10/2026 — giọng đọc đã lưu của 1 bài giảng (giọng AI / giọng thầy, MP3 base64)
async function loadLessonAudio(lessonId){
  try{ var snap = await getDocs(collection(db, 'video_lessons', String(lessonId), 'audio')); var m = {}; snap.forEach(function(d){ m[d.id.replace(/^s/, '')] = d.data(); }); return m; }
  catch(e){ console.warn('Không tải được giọng đọc bài giảng:', e && e.code); return {}; }
}
// THÊM 4/11/2026 — ✨ LỜI GIẢI ĐỘNG (loigiai-dong.js): chỉ bản thầy đã "Duyệt & phát" (firestore.rules chỉ cho học sinh đọc bản này)
async function loadLoiGiaiDong(){
  try{
    var snap = await getDocs(query(collection(db, 'loi_giai_dong'), where('status', '==', 'published')));
    var out = []; snap.forEach(function(d){ out.push(Object.assign({ qid: d.id }, d.data())); });
    return out;
  }catch(e){ console.warn('Không tải được lời giải động:', e && e.code); return []; }
}
// giọng AI đã lưu (khoá 0..n) + bản thầy ghi bút + giọng (khoá tp0.., tk) của 1 câu
async function loadLoiGiaiAudio(qid){
  try{ var snap = await getDocs(collection(db, 'loi_giai_dong', String(qid), 'audio')); var m = {}; snap.forEach(function(d){ m[d.id.replace(/^s/, '')] = d.data(); }); return m; }
  catch(e){ console.warn('Không tải được giọng lời giải động:', e && e.code); return {}; }
}
// mock_exams: kỳ thi thử định kỳ (đề giao online qua assignedExams) + bảng xếp hạng thầy đã công bố.
async function loadMocks(){
  try{
    var snap = await getDocs(collection(db, 'mock_exams'));
    var out = []; snap.forEach(function(d){ out.push(Object.assign({ id: d.id }, d.data())); });
    return out;
  }catch(e){ console.warn('Không tải được kỳ thi thử:', e && e.code); return []; }
}
async function loadSettingsDoc(name){
  try{ var s = await getDoc(doc(db, 'settings', name)); return s.exists() ? s.data() : null; }catch(e){ return null; }
}
// survey_state/{studentId}: lần khảo sát / hoãn gần nhất của em (để không hỏi dồn dập)
async function getSurveyState(studentId){
  try{ var s = await getDoc(doc(db, 'survey_state', String(studentId))); return s.exists() ? s.data() : {}; }catch(e){ return {}; }
}
async function saveSurveyState(studentId, data){
  try{ await setDoc(doc(db, 'survey_state', String(studentId)), stripUndefined(data)); return true; }catch(e){ console.warn('Không lưu được trạng thái khảo sát:', e && e.code); return false; }
}
async function submitSurvey(studentId, data){
  var ref = doc(collection(db, 'surveys'));
  await setDoc(ref, stripUndefined(Object.assign({}, data, { studentId: String(studentId), createdAt: new Date().toISOString() })));
  return ref.id;
}
async function loadLessonViews(studentId){
  try{ var snap = await getDocs(collection(db, 'students', String(studentId), 'lessonViews')); var out = {}; snap.forEach(function(d){ out[d.id] = d.data(); }); return out; }catch(e){ return {}; }
}
// students/{id}/lessonViews/{lessonId}: em đã mở bài giảng nào, mấy lần (thầy xem trong hồ sơ / thống kê thư viện)
function recordLessonView(studentId, lesson, done){
  if(!studentId || !lesson || !lesson.id) return Promise.resolve(null);
  return (async function(){
    try{
      var ref = doc(db, 'students', String(studentId), 'lessonViews', String(lesson.id));
      var snap = await getDoc(ref), old = snap.exists() ? (snap.data() || {}) : {}, now = new Date().toISOString();
      await setDoc(ref, { lessonId: String(lesson.id), title: String(lesson.title || '').slice(0, 160), baiKey: lesson.baiKey || '', kind: lesson.kind || 'faraday',
        opens: (Number(old.opens) || 0) + (done ? 0 : 1), completed: !!(old.completed || done), firstAt: old.firstAt || now, lastAt: now });
    }catch(e){ console.warn('Không ghi được lượt xem bài giảng:', e && e.code); }
  })();
}

// ================= THÊM 24/10/2026 — TRANG CHỦ BÁN HÀNG (sales-home.js) =================
// settings/proof: số liệu công khai + câu chuyện tiến bộ + cam kết + ưu đãi + lịch tư vấn (thầy soạn ở admin › 📣 Bán hàng)
// proof_photos: ảnh lớp học thật (đã có sự đồng ý) — đọc công khai.
async function loadProof(){
  var out = { proof: null, photos: [] };
  try{ var s = await getDoc(doc(db, 'settings', 'proof')); out.proof = s.exists() ? s.data() : null; }catch(e){}
  try{ var snap = await getDocs(collection(db, 'proof_photos')); snap.forEach(function(d){ out.photos.push(Object.assign({ id: d.id }, d.data())); }); }catch(e){}
  return out;
}
// bookings: khách đặt lịch tư vấn (chỉ được TẠO, đúng các trường — xem firestore.rules)
async function submitBooking(d){
  try{
    var r = doc(collection(db, 'bookings'));
    await setDoc(r, {
      role: d.role === 'hs' ? 'hs' : 'ph', name: String(d.name || '').slice(0, 80), student: String(d.student || '').slice(0, 80),
      phone: String(d.phone || '').slice(0, 20), slot: String(d.slot || '').slice(0, 20), when: String(d.when || '').slice(0, 80),
      note: String(d.note || '').slice(0, 400), source: String(d.source || 'home').slice(0, 20), src: diagSrc(), status: 'new', createdAt: new Date().toISOString()
    });
    return { ok: true, id: r.id };
  }catch(e){ console.error('Lỗi đặt lịch tư vấn:', e); return { ok: false, error: (e && e.code) || 'unknown' }; }
}

window.OPC_LIVE = {
  loadProof: loadProof, submitBooking: submitBooking, // THÊM 24/10/2026
  loadLoiGiaiDong: loadLoiGiaiDong, loadLoiGiaiAudio: loadLoiGiaiAudio, // THÊM 4/11/2026
  loadLessons: loadLessons, loadMocks: loadMocks, loadSettingsDoc: loadSettingsDoc, // THÊM 23/10/2026
  getSurveyState: getSurveyState, saveSurveyState: saveSurveyState, submitSurvey: submitSurvey, recordLessonView: recordLessonView, loadLessonViews: loadLessonViews, loadLessonAudio: loadLessonAudio,
  loadCurriculum: loadCurriculum,
  loginStudent: loginStudent,
  getMyPayLink: getMyPayLink, // THÊM 26/11/2026
  getAiAuthHeaders: getAiAuthHeaders, // THÊM 2/12/2026 — kèm vé đăng nhập khi gọi /api/ai-*
  logoutStudent: logoutStudent,
  resumeSession: resumeSession,
  loadRealQuestionBank: loadRealQuestionBank,
  loadCachedQuestionBank: loadCachedQuestionBank, // THÊM 18/11/2026 — ngân hàng lưu trên máy, dùng ngay khi đăng nhập
  getLastBankError: function(){ return lastBankError; },
  saveAttempt: saveAttempt,
  flushPendingAttempts: flushPendingAttempts,
  diagnoseSave: diagnoseSave,
  loadAttempts: loadAttempts,
  recordVideoView: recordVideoView, // THÊM 16/10/2026
  loadVideoViews: loadVideoViews,
  loadAssignedExams: loadAssignedExams,
  submitRegistration: submitRegistration,
  saveStudentStats: saveStudentStats,
  loadPeerRadar5: loadPeerRadar5,
  loadPricingPlans: loadPricingPlans,
  loadReferralSettings: loadReferralSettings,
  loadNanoExtra: loadNanoExtra,
  touchActivity: touchActivity,
  parseShortAnswer: parseShortAnswer,
  loadSpecialExamList: loadSpecialExamList,
  loadSpecialExam: loadSpecialExam,
  saveSpecialAttempt: saveSpecialAttempt,
  loadSpecialAttempts: loadSpecialAttempts, // THÊM 26/10/2026
  saveSpecialAttemptId: saveSpecialAttemptId, // THÊM 30/11/2026 — đề ĐGNL được giao
  // THÊM 15/10/2026 — Chẩn đoán 5 phút (diagnostic5.js)
  loadDiagnostic5: loadDiagnostic5,
  logDiagEvent: logDiagEvent,
  submitDiagLead: submitDiagLead
};
try{ window.dispatchEvent(new CustomEvent('opc-live-ready')); }catch(e){}
