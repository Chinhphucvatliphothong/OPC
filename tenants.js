/*
 * FaradayAI — BẢNG "KHU RIÊNG" (TENANT) THEO TÊN MIỀN
 * THÊM 2/12/2026
 * ---------------------------------------------------------------------
 * Mục đích: chuẩn bị cho việc cho GIÁO VIÊN KHÁC thuê bao FaradayAI. Mỗi giáo
 * viên dùng CHUNG bộ code này nhưng có Firebase RIÊNG (dữ liệu tách hẳn), truy
 * cập qua một tên miền phụ riêng, vd. cohoa.faradayai.vn.
 *
 * Trang web (index.html, admin.html, phuhuynh.html) và hàm máy chủ (api/*)
 * đều đọc bảng này để biết: tên miền đang mở thuộc khu nào → dùng Firebase nào,
 * email nào là admin, hạn mức AI bao nhiêu.
 *
 * File chạy được ở CẢ HAI nơi:
 *   - Trình duyệt: <script src="/tenants.js"></script>  → window.FaradayTenant
 *   - Máy chủ Vercel: import '../../tenants.js'          → globalThis.FaradayTenants
 *
 * ── THÊM MỘT GIÁO VIÊN MỚI ────────────────────────────────────────────
 * 1) Tạo Firebase project mới BẰNG GMAIL CỦA THẦY (thầy giữ quyền chủ sở hữu),
 *    bật Authentication (Google) + Firestore, Publish firestore.rules với email
 *    giáo viên đó trong isOpcAdmin().
 * 2) Thêm 1 mục vào TENANTS bên dưới (copy mục mẫu đang để trong ghi chú).
 * 3) Vercel → Settings → Domains: thêm tên miền phụ (vd. cohoa.faradayai.vn).
 *    Firebase Console → Authentication → Settings → Authorized domains: thêm
 *    đúng tên miền đó.
 * 4) Vercel → Environment Variables:
 *      FIREBASE_SERVICE_ACCOUNT_JSON__COHOA = <JSON service account của project mới>
 *      GEMINI_API_KEY__COHOA                = <key riêng, tuỳ chọn — bỏ trống dùng key chung>
 *    (đuôi __COHOA = id của khu, viết HOA, dấu gạch ngang đổi thành gạch dưới)
 *    rồi Redeploy.
 *
 * Firebase config phía trình duyệt KHÔNG phải bí mật (an toàn nằm ở
 * firestore.rules) nên để thẳng ở đây được. Service account và API key thì
 * TUYỆT ĐỐI chỉ để trong biến môi trường Vercel.
 */
(function(root){
  // Hạn mức số lượt dùng AI cho HỌC SINH (thầy/admin không bị giới hạn).
  //   ask  = học sinh chủ động hỏi: "Hỏi FaradayAI" (sổ tay câu sai), "Thầy gợi mở"
  //   auto = app tự gọi ngầm: gợi ý trang chủ, sắp thứ tự luyện tập thích ứng
  //          (hết lượt auto thì app tự dùng thuật toán thường, học sinh không thấy lỗi)
  // Các nhóm: paid = đang đóng phí (gói Pro); trial = đang học thử;
  //           free = thầy cấp miễn phí / tài khoản cũ chưa gán gói;
  //           expired = hết hạn học thử, quá hạn đóng phí hoặc tài khoản bị khoá.
  var DEFAULT_AI_QUOTA = {
    paid:    { askPerDay: 40, askPerMonth: 600 },
    trial:   { askPerDay: 15, askPerMonth: 100 },
    free:    { askPerDay: 15, askPerMonth: 200 },
    expired: { askPerDay: 3,  askPerMonth: 20 },
    autoPerDay: 20
  };

  var TENANTS = {
    // Khu mặc định — FaradayAI của thầy (giữ nguyên toàn bộ như trước 2/12/2026)
    faraday: {
      id: 'faraday',
      name: 'FaradayAI',
      subject: 'Vật lí',
      hosts: ['faradayai.vn', 'www.faradayai.vn', 'opc-weld.vercel.app', 'localhost', '127.0.0.1'],
      siteUrl: 'https://faradayai.vn',
      adminEmails: ['vovanthai2018tv@gmail.com', 'chinhphucvatliphothong@gmail.com'],
      firebaseConfig: {
        apiKey: 'AIzaSyDurMtOnC6ghLYFIRBteHL348i-D983oRk',
        authDomain: 'opcluyenthivatli.firebaseapp.com',
        projectId: 'opcluyenthivatli',
        storageBucket: 'opcluyenthivatli.firebasestorage.app',
        messagingSenderId: '90488773349',
        appId: '1:90488773349:web:4bd83994c72afe12dc920c',
        measurementId: 'G-T3W59KBK01'
      },
      aiQuota: DEFAULT_AI_QUOTA
    }

    // ── MẪU khu cho giáo viên khác (bỏ // và điền thông tin thật) ──
    // , cohoa: {
    //   id: 'cohoa',
    //   name: 'Hoá học cô Hoa',
    //   subject: 'Hoá học',
    //   hosts: ['cohoa.faradayai.vn'],
    //   siteUrl: 'https://cohoa.faradayai.vn',
    //   adminEmails: ['email-co-hoa@gmail.com'],
    //   firebaseConfig: { apiKey: '...', authDomain: '...', projectId: '...', storageBucket: '...', messagingSenderId: '...', appId: '...' },
    //   aiQuota: { paid: { askPerDay: 30, askPerMonth: 400 }, trial: { askPerDay: 10, askPerMonth: 50 }, free: { askPerDay: 0, askPerMonth: 0 }, expired: { askPerDay: 0, askPerMonth: 0 }, autoPerDay: 10 }
    // }
  };

  var DEFAULT_ID = 'faraday';

  // Tên miền → khu. Tên miền lạ (bản xem trước *.vercel.app, tên miền chưa khai báo)
  // luôn rơi về khu mặc định để không bao giờ làm hỏng trang của thầy.
  function resolve(host){
    var h = String(host || '').toLowerCase().split(':')[0].replace(/\.$/, '');
    for(var id in TENANTS){
      if(!Object.prototype.hasOwnProperty.call(TENANTS, id)) continue;
      if((TENANTS[id].hosts || []).indexOf(h) > -1) return TENANTS[id];
    }
    return TENANTS[DEFAULT_ID];
  }

  var api = { all: TENANTS, defaultId: DEFAULT_ID, defaultQuota: DEFAULT_AI_QUOTA, resolve: resolve };
  root.FaradayTenants = api;
  if(root.location && root.location.hostname) root.FaradayTenant = resolve(root.location.hostname);
})(typeof window !== 'undefined' ? window : globalThis);
