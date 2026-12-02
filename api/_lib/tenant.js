// ================= FaradayAI — chọn KHU (tenant) phía máy chủ =================
// THÊM 2/12/2026 — dùng chung cho các hàm trong api/. Thư mục bắt đầu bằng "_"
// nên Vercel KHÔNG biến file này thành một hàm riêng (không tính vào giới hạn
// 12 hàm của gói Hobby).
//
// Từ tên miền của request → tra bảng ../../tenants.js → biết dùng Firebase nào,
// key Gemini nào. Khu mặc định (faraday) dùng đúng các biến cũ:
//   FIREBASE_SERVICE_ACCOUNT_JSON, GEMINI_API_KEY  → không cần đổi gì trên Vercel.
// Khu khác dùng biến có đuôi id viết HOA, vd. khu "cohoa":
//   FIREBASE_SERVICE_ACCOUNT_JSON__COHOA, GEMINI_API_KEY__COHOA (tuỳ chọn).
import '../../tenants.js';
import { initializeApp, getApps, cert } from 'firebase-admin/app';

var T = globalThis.FaradayTenants;

function envSuffix(id){ return '__' + String(id).toUpperCase().replace(/[^A-Z0-9]/g, '_'); }

export function tenantFromReq(req){
  var hd = (req && req.headers) || {};
  var host = String(hd['x-forwarded-host'] || hd.host || '').split(',')[0].trim();
  return T.resolve(host);
}

export function isDefaultTenant(tenant){ return !tenant || tenant.id === T.defaultId; }

// Firebase Admin app của đúng khu. Khu mặc định = app [DEFAULT] (y như trước),
// khu khác = app đặt tên theo id khu, mỗi khu một service account riêng.
export function adminAppFor(tenant){
  var def = isDefaultTenant(tenant);
  var name = def ? '[DEFAULT]' : ('tenant-' + tenant.id);
  var existing = getApps().filter(function(a){ return a.name === name; })[0];
  if(existing) return existing;
  var raw = def
    ? (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT)
    : process.env['FIREBASE_SERVICE_ACCOUNT_JSON' + envSuffix(tenant.id)];
  if(!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_MISSING' + (def ? '' : envSuffix(tenant.id)));
  var sa;
  try{ sa = JSON.parse(raw); }
  catch(e){
    try{ sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); }   // chấp nhận cả dạng base64 (giống api/sepay-webhook.js)
    catch(e2){ throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_INVALID' + (def ? '' : envSuffix(tenant.id))); }
  }
  if(sa && sa.private_key) sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
  return def ? initializeApp({ credential: cert(sa) }) : initializeApp({ credential: cert(sa) }, name);
}

// Biến môi trường RIÊNG của khu (không dùng chung với khu mặc định), vd. envFor(t, 'SEPAY_API_KEY')
// → khu mặc định: SEPAY_API_KEY; khu "cohoa": SEPAY_API_KEY__COHOA (mỗi giáo viên một tài khoản SePay/ngân hàng riêng).
export function envFor(tenant, name){
  return isDefaultTenant(tenant) ? process.env[name] : process.env[name + envSuffix(tenant.id)];
}

// Key Gemini của khu: có key riêng thì dùng, không thì dùng key chung.
export function geminiKeyFor(tenant){
  if(!isDefaultTenant(tenant)){
    var own = process.env['GEMINI_API_KEY' + envSuffix(tenant.id)];
    if(own) return own;
  }
  return process.env.GEMINI_API_KEY;
}

