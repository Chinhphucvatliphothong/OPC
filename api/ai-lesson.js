// ================= FaradayAI — Soạn nháp kịch bản BÀI GIẢNG LÝ THUYẾT =================
// THÊM 23/10/2026 — Vercel Serverless Function, dùng CHUNG GEMINI_API_KEY / GEMINI_MODEL với các api/ai-*.js khác
// (không cần cấu hình thêm). Thầy bấm "✨ AI soạn nháp" trong admin › 📺 Video bài giảng → trả về kịch bản đúng cú
// pháp của trình phát bài giảng FaradayAI (faraday-extras.js). Đây là BẢN NHÁP: thầy luôn đọc, sửa rồi mới Lưu.
// SỬA 29/10/2026 — kịch bản có HÌNH VẼ ĐỘNG (SVG, mỗi cảnh 1 hình) + chế độ mode:"visuals": chỉ CHÈN hình vào kịch bản
// đã có (không được đổi chữ — server kiểm tra từng dòng). Biến môi trường tuỳ chọn:
//   GEMINI_LESSON_THINKING = low | medium | high   (mặc định low; đặt medium nếu model hỗ trợ để hình chính xác hơn)

import { guardAdmin } from './_lib/ai-guard.js';  // THÊM 2/12/2026 — chỉ admin của khu mới gọi được (kèm ID token)
var SVG_RULES = [
  'HÌNH VẼ ĐỘNG (rất quan trọng — học sinh cần NHÌN thấy hiện tượng, không chỉ đọc chữ):',
  '  [svg: <svg viewBox="0 0 400 240">…</svg>]   ← MỘT dòng duy nhất, không xuống dòng bên trong, đặt SAU các ý chính của cảnh',
  '  và NGAY SAU nó là một dòng "> …" mô tả hình bằng lời (đọc thành tiếng, không chứa LaTeX).',
  'Quy tắc vẽ:',
  '  • viewBox="0 0 400 240". KHÔNG vẽ hình nền (khung chứa đã tối). Màu: chữ #f5f1e6, vàng #c9a25f, xanh dương #60a5fa,',
  '    xanh lá #34d399, đỏ #fb7185, cam #f59e0b, tím #a78bfa, đường phụ #64748b. Nét vẽ dày 2–3, chữ font-size 14–18.',
  '  • Nhãn bằng tiếng Việt NGẮN (tối đa 3 từ) và ký hiệu Unicode (Δ θ λ ω ρ ² ³ ₀ ₁ → ↑), KHÔNG dùng LaTeX trong hình.',
  '  • Cho hình CHUYỂN ĐỘNG khi hiện tượng có chuyển động (hạt, sóng, dao động, dòng điện, hạt nhân phân rã…) bằng',
  '    <animate>, <animateTransform>, <animateMotion> với repeatCount="indefinite" và dur 2–6s. Hình tĩnh thì thôi.',
  '  • CHỈ dùng các thẻ: svg g defs path circle ellipse rect line polyline polygon text tspan linearGradient radialGradient',
  '    stop marker animate animateTransform animateMotion set. CẤM script, style, image, foreignObject, sự kiện onclick/onload…,',
  '    liên kết ngoài. Mũi tên: định nghĩa <marker> trong <defs>.',
  '  • Hình phải ĐÚNG vật lí (chiều vectơ, chiều dòng điện, tỉ lệ, nhãn đúng). Đơn giản mà đúng tốt hơn cầu kỳ mà sai.',
  '  • Mỗi hình dưới 1800 ký tự. Chọn đúng hình đáng vẽ nhất của cảnh (sơ đồ thí nghiệm, đồ thị, mô hình hạt, vectơ lực…).'
].join('\n');

var SYSTEM_INSTRUCTION = [
  'Bạn là "FaradayAI" — trợ lý soạn bài giảng lý thuyết NGẮN (3–5 phút) môn Vật lí (Vật lí 10, 11 hoặc 12 — theo bài thầy nêu), chương trình GDPT 2018, sách Kết nối tri thức.',
  'Người xem là học sinh vừa làm sai câu hỏi thuộc bài này và cần ôn lại lý thuyết.',
  '',
  'Viết KỊCH BẢN theo ĐÚNG cú pháp sau (mỗi dòng 1 bước, hiện lần lượt trên màn hình):',
  '  # Tiêu đề cảnh            (3–5 cảnh)',
  '  - Ý chính ngắn gọn, có thể chứa công thức $...$ (LaTeX)',
  '  $$ công thức quan trọng $$',
  '  ! Lưu ý / lỗi hay sai',
  '  ? Câu hỏi nhanh để em tự kiểm tra',
  '  [svg: <svg …>…</svg>]     hình vẽ minh hoạ (xem quy tắc bên dưới)',
  '  > Lời giảng đọc thành tiếng cho DÒNG NGAY TRÊN (tiếng Việt nói tự nhiên, KHÔNG chứa LaTeX, đọc công thức bằng lời)',
  '',
  'Yêu cầu: chính xác tuyệt đối theo SGK; ngắn gọn, mỗi ý tối đa 20 từ; dùng đơn vị SI; nêu rõ lỗi',
  'học sinh hay mắc; mỗi công thức $$...$$ PHẢI có một dòng "> ..." ngay sau để đọc bằng lời; giọng thầy giáo thân',
  'thiện, xưng "mình"/"em". MỖI CẢNH (trừ cảnh chỉ có câu hỏi) PHẢI có 1 hình [svg: …] minh hoạ đúng nội dung cảnh.',
  'Không viết gì ngoài kịch bản, không dùng markdown khác, không code fence.',
  '',
  SVG_RULES,
  '',
  'Dòng đầu tiên PHẢI là: TITLE: <tên bài giảng ngắn gọn>'
].join('\n');

var VISUALS_INSTRUCTION = [
  'Bạn là "FaradayAI" — chuyên vẽ hình minh hoạ cho bài giảng Vật lí. Thầy đưa một KỊCH BẢN BÀI GIẢNG đã viết xong.',
  'Nhiệm vụ DUY NHẤT: CHÈN thêm các hình vẽ [svg: …] vào kịch bản, mỗi cảnh (dòng bắt đầu bằng #) 1 hình (bỏ qua cảnh chỉ có câu hỏi).',
  'TUYỆT ĐỐI KHÔNG sửa, xoá, đổi thứ tự, thêm bớt bất kỳ dòng chữ nào của kịch bản gốc. Trả về TOÀN BỘ kịch bản gốc, nguyên vẹn từng dòng,',
  'chỉ khác là có thêm các cặp dòng:',
  '  [svg: <svg viewBox="0 0 400 240">…</svg>]',
  '  > Lời mô tả hình bằng tiếng Việt tự nhiên (không LaTeX)',
  'đặt SAU các dòng ý chính của cảnh đó (trước dòng "#" của cảnh kế tiếp). Nếu kịch bản đã có dòng [svg: …] thì bỏ chúng và vẽ lại cho đúng.',
  'Không viết gì ngoài kịch bản, không code fence.',
  '',
  SVG_RULES
].join('\n');

function clampStr(v, max){ return String(v == null ? '' : v).slice(0, max); }

// Lọc hình: bỏ dòng [svg: …] hỏng / không an toàn (kèm dòng "> lời mô tả" ngay sau nó) — lớp bảo vệ thứ 2, trình phát còn lọc lại.
var BAD_SVG = /<\s*(script|style|image|foreignObject|iframe|object|embed)\b|\son\w+\s*=|javascript:|data:|xlink:href\s*=\s*["']?\s*https?:|href\s*=\s*["']?\s*https?:/i;
function cleanSvgLines(text){
  var lines = text.split(/\r?\n/), out = [], skipSay = false, n = 0;
  lines.forEach(function(raw){
    var line = raw.trim();
    if(/^\[svg\s*:/i.test(line)){
      var ok = /^\[svg\s*:\s*<svg[\s\S]*<\/svg>\s*\]$/i.test(line) && !BAD_SVG.test(line) && line.length <= 6000;
      if(ok){ out.push(line); n++; skipSay = false; } else skipSay = true;
      return;
    }
    if(skipSay && /^>/.test(line)){ skipSay = false; return; }
    skipSay = false;
    out.push(raw);
  });
  return { text: out.join('\n'), n: n };
}
function stripSvgLines(text){
  var keep = [], skip = false;
  text.split(/\r?\n/).forEach(function(raw){
    var line = raw.trim();
    if(/^\[svg\s*:/i.test(line)){ skip = true; return; }
    if(skip && /^>/.test(line)){ skip = false; return; }
    skip = false;
    if(line) keep.push(line);
  });
  return keep;
}

export const config = { maxDuration: 60 };   // THÊM 31/12/2026 — lời giải động suy nghĩ "medium" + chế độ soát lỗi cần thêm thời gian (giống ai-tex.js)

export default async function handler(req, res){
  // THÊM 4/11/2026 — lời giải động từng câu (xem loigiaiHandler ở cuối file)
  if((req.query && req.query.kind === 'loigiai') || (req.body && typeof req.body === 'object' && req.body.kind === 'loigiai')) return loigiaiHandler(req, res);
  if(req.method !== 'POST'){ res.status(405).json({ error: 'Chỉ hỗ trợ POST.' }); return; }
  var ga = await guardAdmin(req, res); if(!ga) return;   // THÊM 2/12/2026 — chỉ admin đã đăng nhập (api/_lib/ai-guard.js)
  var apiKey = ga.apiKey;   // key Gemini của đúng khu — khu mặc định = GEMINI_API_KEY như cũ
  if(!apiKey){ res.status(500).json({ error: 'Server chưa cấu hình GEMINI_API_KEY (Vercel → Settings → Environment Variables).' }); return; }
  var body = req.body; if(typeof body === 'string'){ try{ body = JSON.parse(body); }catch(e){ body = {}; } } body = body || {};
  var visuals = body.mode === 'visuals';
  var lines = [];
  if(body.title) lines.push('Tên bài giảng thầy đặt: ' + clampStr(body.title, 160));
  if(body.baiName) lines.push('Bài SGK: ' + clampStr(body.baiName, 160));
  var original = [];
  if(visuals){
    var script = clampStr(body.script, 9000);
    original = stripSvgLines(script);
    if(!original.length){ res.status(400).json({ error: 'Chưa có kịch bản để vẽ hình.' }); return; }
    lines.push('', 'KỊCH BẢN GỐC (giữ nguyên từng dòng, chỉ chèn hình):', script);
  } else {
    if(Array.isArray(body.nanoNames) && body.nanoNames.length) lines.push('Tập trung vào các đơn vị kiến thức: ' + body.nanoNames.slice(0, 8).map(function(n){ return clampStr(n, 120); }).join('; '));
    lines.push('Mức độ: ' + (body.level === 'nang-cao' ? 'nâng cao (vận dụng, mẹo giải nhanh)' : 'cơ bản (hiểu bản chất, công thức, lỗi hay sai)'));
    if(body.note) lines.push('Ghi chú của thầy: ' + clampStr(body.note, 300));
    lines.push('', 'Hãy viết kịch bản theo đúng cú pháp.');
  }

  var model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
  var thinking = /^(minimal|low|medium|high)$/.test(process.env.GEMINI_LESSON_THINKING || '') ? process.env.GEMINI_LESSON_THINKING : 'low';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + apiKey;
  var payload = {
    systemInstruction: { role: 'system', parts: [{ text: visuals ? VISUALS_INSTRUCTION : SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: [{ text: lines.join('\n') }] }],
    generationConfig: { temperature: visuals ? 0.3 : 0.4, maxOutputTokens: 14000, thinkingConfig: { thinkingLevel: thinking } }
  };
  try{
    var up = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    var data = await up.json();
    if(!up.ok){ console.error('Lỗi Gemini (ai-lesson):', data); res.status(502).json({ error: (data && data.error && data.error.message) || 'FaradayAI đang bận, thử lại sau.' }); return; }
    var text = '';
    try{ text = (data.candidates[0].content.parts || []).map(function(p){ return p.text || ''; }).join('\n').trim(); }catch(e){ text = ''; }
    text = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    if(!text){ res.status(502).json({ error: 'Chưa soạn được — thử lại sau.' }); return; }
    var title = '', m = text.match(/^TITLE:\s*(.+)$/m);
    if(m){ title = m[1].trim(); text = text.replace(m[0], '').trim(); }
    var cl = cleanSvgLines(text);
    text = cl.text;
    if(visuals){
      // AI chỉ được CHÈN hình: bỏ các dòng hình đi thì phải đúng y nguyên kịch bản gốc, từng dòng
      var after = stripSvgLines(text), same = after.length === original.length;
      for(var i = 0; same && i < original.length; i++){ if(after[i] !== original[i]) same = false; }
      if(!same){ res.status(502).json({ error: 'AI lỡ sửa chữ trong kịch bản nên mình không áp dụng (kịch bản của thầy vẫn nguyên). Bấm vẽ lại thử nhé.' }); return; }
      if(!cl.n){ res.status(502).json({ error: 'AI chưa vẽ được hình hợp lệ — bấm vẽ lại thử nhé.' }); return; }
    }
    res.status(200).json({ title: title, script: text, nSvg: cl.n });
  }catch(err){ console.error('Lỗi kết nối Gemini (ai-lesson):', err); res.status(502).json({ error: 'Không kết nối được tới FaradayAI.' }); }
}

// ================= GỘP 4/11/2026 — trước đây là api/ai-loigiai.js (AI viết kịch bản LỜI GIẢI ĐỘNG từng câu) =================
// Gộp vào file này vì gói Hobby của Vercel cho tối đa 12 hàm serverless trong api/. Đường dẫn cũ /api/ai-loigiai
// vẫn dùng được nhờ rewrite trong vercel.json → /api/ai-lesson?kind=loigiai. Bọc trong 1 hàm riêng để các tên
// (SVG_RULES, VISUALS_INSTRUCTION, cleanSvgLines…) không đụng với phần bài giảng ở trên.
var loigiaiHandler = (function(){
  // ================= FaradayAI — AI viết KỊCH BẢN LỜI GIẢI ĐỘNG cho 1 câu hỏi =================
  // THÊM 4/11/2026 — Vercel Serverless Function, dùng CHUNG GEMINI_API_KEY / GEMINI_MODEL với các api/ai-*.js khác
  // (không cần cấu hình thêm). Thầy bấm "✨ AI viết" trong admin › Ngân hàng đề › chi tiết đề › ✨ Lời giải động.
  // Trả về kịch bản đúng cú pháp của loigiai-dong.js. Đây là BẢN NHÁP: thầy đọc, sửa rồi mới "Duyệt & phát".
  //   mode: "draft"   (mặc định) — viết cả kịch bản từ đề + đáp án + lời giải gốc (.tex) + phân bố đáp án sai của lớp
  //   mode: "visuals" — chỉ CHÈN hình [svg: …] vào kịch bản đã có (server kiểm tra không được sửa chữ)
  // Biến môi trường tuỳ chọn: GEMINI_LESSON_THINKING = low | medium | high (mặc định low)

  // SỬA 31/12/2026 — hình CHÍNH XÁC hơn (tính toạ độ từ số liệu trước khi vẽ) + DỰNG DẦN theo lời giảng (data-b)
  //   + dùng được cho video MP4 xuất ra TikTok/YouTube (loigiai-video.js vẽ lại đúng các nhóm data-b và hoạt hoạ SMIL)
  var SVG_RULES = [
    'HÌNH VẼ (học sinh cần NHÌN thấy hiện tượng/sơ đồ, không chỉ đọc chữ):',
    '  [svg: <svg viewBox="0 0 400 240">…</svg>]   ← MỘT dòng duy nhất, không xuống dòng bên trong',
    '  và NGAY SAU nó là một dòng "> …" mô tả hình bằng lời (đọc thành tiếng, không chứa LaTeX).',
    'BƯỚC 1 — TÍNH TRƯỚC RỒI MỚI VẼ (làm trong đầu, không viết ra):',
    '  • Chọn tỉ lệ cố định (vd 1 m ↔ 40 px, 1 N ↔ 12 px, 1 s ↔ 50 px) rồi TÍNH toạ độ từng điểm từ số liệu của đề.',
    '  • Đồ thị: trục có mũi tên + tên đại lượng + đơn vị, vạch chia ĐỀU có số, điểm/đoạn đúng toạ độ theo số liệu, đường đứt nét gióng xuống trục.',
    '  • Vectơ (lực, vận tốc, cảm ứng từ, điện trường): gốc tại điểm đặt, độ dài tỉ lệ với độ lớn, đúng phương chiều.',
    '  • Mạch điện: kí hiệu chuẩn (điện trở = hình chữ nhật, nguồn = vạch dài + vạch ngắn, tụ = 2 vạch song song), dây nối kín.',
    '  • Sóng/dao động: đúng số bước sóng, biên độ, vị trí nút/bụng; tia sáng: đúng góc tới/khúc xạ; khí: pittông, nhiệt kế, áp kế khi cần.',
    '  • Mọi số ghi trên hình phải KHỚP số liệu đề và lời giải. Không chắc thì vẽ sơ đồ định tính, không ghi số.',
    'BƯỚC 2 — VẼ:',
    '  • viewBox="0 0 400 240", chừa lề 16 px. KHÔNG vẽ hình nền (khung chứa màu TRẮNG NGÀ #FFFDF8). Màu: chữ/nét chính #15171C,',
    '    vàng đồng #9A6B1F, xanh dương #1F5FA8, xanh lá #1F7A4D, đỏ #C0392B, cam #D97706, tím #6D28D9, đường phụ #6B7280.',
    '    Tô nền vật thể bằng màu nhạt: xanh nhạt #EAF1FA, đỏ nhạt #FCEDEA, vàng nhạt #F3E3B8. Nét dày 2–3, chữ font-size 14–18.',
    '  • Mũi tên: khai báo <defs><marker id="m1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#C0392B"/></marker></defs>',
    '    rồi dùng marker-end="url(#m1)" (mỗi màu mũi tên 1 marker riêng). Nhãn đặt cách nét ít nhất 6 px, KHÔNG đè lên nét hay lên nhau.',
    '  • Nhãn tiếng Việt NGẮN (tối đa 3 từ), ký hiệu Unicode (Δ θ λ ω ρ ² ³ ₀ ₁ ₂ → ↑ °), KHÔNG dùng LaTeX trong hình.',
    '  • DỰNG DẦN theo lời giảng: chia hình thành 2–4 nhóm <g data-b="1">…</g> <g data-b="2">…</g> … Nhóm 1 hiện cùng lúc với hình',
    '    (vật, hệ trục, khung cảnh); nhóm k hiện khi dòng ý thứ k−1 SAU hình trong cùng cảnh xuất hiện (vd nhóm 2 = vectơ lực khi giảng',
    '    tới định luật, nhóm 3 = kết quả/đáp số). Vì vậy đặt [svg] TRƯỚC các dòng mà nó minh hoạ. Hình đơn giản thì 1 nhóm cũng được.',
    '  • Có chuyển động thật của hiện tượng (hạt khí, dòng điện, sóng truyền, dao động, phân rã, vật rơi…) thì dùng <animate>/',
    '    <animateTransform>/<animateMotion> repeatCount="indefinite", dur 2–6s — làm hình SINH ĐỘNG nhưng không rối mắt (tối đa 3 hoạt hoạ).',
    '  • HÌNH CHÍNH (video đăng TikTok giữ hình này trên màn hình suốt clip): hình ở cảnh "Đọc đề" vẽ TOÀN BỘ tình huống, to, rõ, chiếm',
    '    gần hết viewBox. Hình ở cảnh "Giải" (nếu có) là CHÍNH hình đó — giữ nguyên toạ độ, màu, nhãn — chỉ VẼ THÊM nét dựng, vectơ,',
    '    đường đi, kết quả (nhóm data-b mới). Như vậy video chuyển cảnh mà hình không nhảy.',
    '  • Chuyển động THẬT của bài: vật đi đúng quỹ đạo tính được (animateMotion path="…" khớp đường trong hình), pittông dịch đúng chiều,',
    '    sóng truyền, kim quay… Người xem phải NHÌN thấy hiện tượng xảy ra.',
    '  • KÍNH LÚP cho chi tiết nhỏ quyết định lời giải (bán kính bi, góc rất nhỏ, khe hở…): vòng tròn r≈45 ở một góc hình, viền vàng #9A6B1F,',
    '    bên trong vẽ phóng to chi tiết đó (dùng <clipPath id="k1"><circle …/></clipPath> và clip-path="url(#k1)"), nối bằng nét đứt tới chỗ thật.',
    '  • CHỈ dùng các thẻ: svg g defs path circle ellipse rect line polyline polygon text tspan linearGradient radialGradient',
    '    stop marker clipPath animate animateTransform animateMotion set. CẤM script, style, image, foreignObject, sự kiện on…, liên kết ngoài.',
    '  • Hình phải ĐÚNG vật lí và ĐÚNG số liệu của đề. Đơn giản mà đúng tốt hơn cầu kỳ mà sai. Mỗi hình dưới 3500 ký tự.'
  ].join('\n');

  var DRAFT_INSTRUCTION = [
    'Bạn là "FaradayAI" — trợ lý của thầy giáo Vật lí 12 (chương trình GDPT 2018, đề thi tốt nghiệp THPT).',
    'Thầy đưa MỘT câu hỏi (đề, phương án, đáp án đúng, lời giải gốc). Hãy viết KỊCH BẢN LỜI GIẢI ĐỘNG 60–120 giây cho học sinh',
    'vừa làm sai câu này. Giọng thầy giáo thân thiện, xưng "mình"/"em", nói tự nhiên như đang giảng trực tiếp.',
    '',
    'CÚ PHÁP (mỗi dòng 1 bước, hiện lần lượt trên màn hình):',
    '  # Tiêu đề cảnh                 (đúng 5 cảnh, tiêu đề NGẮN 1–3 từ, theo thứ tự: Đọc đề · Chọn định luật · Giải · Bẫy · Mẹo nhớ)',
    '  - Ý chính ngắn (tối đa 18 từ), có thể có công thức $...$',
    '  $$ công thức / phép tính quan trọng $$',
    '  ! Lưu ý / lỗi hay sai',
    '  [hl: cụm 1 | cụm 2 | cụm 3]    tô sáng dữ kiện trong đề — mỗi cụm phải CHÉP Y NGUYÊN từng chữ trong ĐỀ BÀI, không nằm trong $...$',
    '  ? Câu hỏi để em tự làm thử | Gợi ý: gợi ý ngắn     (video dừng chờ em)',
    '  [bẫy X]                        mở đầu đoạn giải thích riêng cho phương án sai X',
    '  [svg: <svg …>…</svg>]           hình minh hoạ',
    '  [cam: x y w h]                  MÁY QUAY: khi dòng KẾ TIẾP hiện, hình chính phóng tới vùng (x y rộng cao, toạ độ viewBox) rồi giữ; [cam] = trở lại toàn',
    '                                  cảnh. Dùng 1–3 lần khi giảng một chi tiết nhỏ của hình (một vật, một góc, một con số) — như máy quay zoom vào.',
    '  [3d: tên | xoay | tham số]      MÔ HÌNH 3D xoay được — CHỈ dùng tên có sẵn, tối đa 1 lần, đặt cạnh [svg] cùng cảnh khi đề đúng chủ đề:',
    '                                  binh-khi (chất khí, T=… K, vd T=400) · hat-nhan (Z=… A=…) · nam-cham · day-dan (dòng điện thẳng, I=- nếu ngược)',
    '                                  · khung-day (khung dây quay trong từ trường, từ thông, máy phát). Không đúng chủ đề thì KHÔNG dùng.',
    '  > Lời giảng đọc thành tiếng cho DÒNG NGAY TRÊN (tiếng Việt nói, KHÔNG có LaTeX, đọc số và công thức bằng lời)',
    '',
    'KHUNG BẮT BUỘC:',
    '  1) Cảnh "Đọc đề": dòng "> ..." đầu tiên ngay sau tiêu đề là câu MỞ ĐẦU gây chú ý trong 3 giây đầu (video còn đăng TikTok/YouTube),',
    '     nêu cái bẫy của câu (vd: "Câu này có một cái bẫy rất quen: đơn vị nhiệt độ."). Sau đó [hl: …] các dữ kiện quan trọng, [svg: …] sơ đồ',
    '     hiện tượng / thí nghiệm của đề (gần như câu nào cũng vẽ được), rồi 1–3 ý "- " tóm tắt dữ kiện/đại lượng cần tìm.',
    '  2) Cảnh "Chọn định luật": nêu định luật/công thức dùng và VÌ SAO chọn. Kết thúc bằng đúng 1 dòng "? …" để em tự tính thử, kèm "| Gợi ý: …".',
    '  3) Cảnh "Giải": từng bước bằng $$…$$, mỗi $$ PHẢI có một dòng "> …" ngay sau. Ra đúng đáp án của đề. Nếu bài có đồ thị, vectơ,',
    '     mạch điện hay quá trình biến đổi trạng thái thì thêm 1 [svg: …] dựng dần (data-b) minh hoạ đúng các bước tính.',
    '  4) Cảnh "Bẫy": với câu trắc nghiệm 4 phương án, viết 1 đoạn [bẫy X] cho MỖI phương án sai (ưu tiên phương án lớp hay chọn), mỗi đoạn',
    '     1–2 dòng nêu em đã làm sai ở đâu để ra X (đúng phép tính dẫn tới X nếu suy ra được). Câu Đúng/Sai: [bẫy a] … cho từng ý a, b, c, d',
    '     (giải thích vì sao ý đó Đúng hoặc Sai). Câu trả lời ngắn: một đoạn [bẫy] (không chữ cái) nêu lỗi hay gặp.',
    '  5) Cảnh "Mẹo nhớ": 1 dòng "! …" mẹo ngắn dễ nhớ + 1 dòng "> …".',
    '',
    'Yêu cầu: chính xác tuyệt đối, đúng số liệu của đề, đơn vị SI, khớp đáp án thầy đưa (nếu lời giải gốc khác thì theo đáp án đúng đã đánh dấu).',
    'Tự kiểm tra lại từng phép tính trước khi trả lời. Tổng cộng 1–3 hình [svg], mỗi cảnh tối đa 1 hình.',
    'PHONG CÁCH VIDEO (clip còn đăng TikTok — chữ hiện ra giữa màn hình theo lời đọc): mỗi dòng "- " NGẮN (tối đa 14 từ), một ý;',
    'số liệu và đại lượng viết trong $…$; từ khoá quan trọng **đậm**; kết quả then chốt đặt riêng một dòng $$…$$ (sẽ được đóng khung vàng).',
    'Cảnh "Bẫy" nêu đúng "chi tiết nhỏ" làm học sinh sai (vd: quên bán kính, quên đổi độ C sang K), không chung chung.',
    'Không viết gì ngoài kịch bản, không markdown khác, không code fence.',
    '',
    SVG_RULES
  ].join('\n');

  var VISUALS_INSTRUCTION = [
    'Bạn là "FaradayAI" — chuyên vẽ hình minh hoạ cho lời giải Vật lí. Thầy đưa ĐỀ BÀI và một KỊCH BẢN LỜI GIẢI đã viết xong.',
    'Nhiệm vụ DUY NHẤT: CHÈN 1–3 hình [svg: …] vào kịch bản (ưu tiên cảnh đầu tiên — sơ đồ/hiện tượng của đề — và cảnh giải nếu có đồ thị/vectơ),',
    'mỗi cảnh tối đa 1 hình, đặt NGAY SAU tiêu đề cảnh hoặc ngay trước các dòng mà hình minh hoạ (để nhóm data-b hiện dần đúng lúc).',
    'TUYỆT ĐỐI KHÔNG sửa, xoá, đổi thứ tự, thêm bớt bất kỳ dòng chữ nào của kịch bản gốc. Trả về TOÀN BỘ kịch bản gốc nguyên vẹn,',
    'chỉ thêm các cặp dòng:',
    '  [svg: <svg viewBox="0 0 400 240">…</svg>]',
    '  > Lời mô tả hình bằng tiếng Việt tự nhiên (không LaTeX)',
    'Nếu kịch bản đã có dòng [svg: …] thì bỏ chúng và vẽ lại.',
    'Không viết gì ngoài kịch bản, không code fence.',
    '',
    SVG_RULES
  ].join('\n');

  function clampStr(v, max){ return String(v == null ? '' : v).slice(0, max); }

  var BAD_SVG = /<\s*(script|style|image|foreignObject|iframe|object|embed)\b|\son\w+\s*=|javascript:|data:|xlink:href\s*=\s*["']?\s*https?:|href\s*=\s*["']?\s*https?:/i;
  function cleanSvgLines(text){
    var out = [], skipSay = false, n = 0;
    text.split(/\r?\n/).forEach(function(raw){
      var line = raw.trim();
      if(/^\[svg\s*:/i.test(line)){
        var ok = /^\[svg\s*:\s*<svg[\s\S]*<\/svg>\s*\]$/i.test(line) && !BAD_SVG.test(line) && line.length <= 8000;
        if(ok){ out.push(line); n++; skipSay = false; } else skipSay = true;
        return;
      }
      if(skipSay && /^>/.test(line)){ skipSay = false; return; }
      skipSay = false;
      out.push(raw);
    });
    return { text: out.join('\n'), n: n };
  }
  function stripSvgLines(text){
    var keep = [], skip = false;
    text.split(/\r?\n/).forEach(function(raw){
      var line = raw.trim();
      if(/^\[svg\s*:/i.test(line)){ skip = true; return; }
      if(skip && /^>/.test(line)){ skip = false; return; }
      skip = false;
      if(line) keep.push(line);
    });
    return keep;
  }
  // chữ thường của đề (bỏ công thức $…$, lệnh LaTeX trình bày) — để kiểm tra các cụm [hl: …] có thật trong đề
  function plainStem(s){
    return String(s || '').replace(/\$[^$]*\$/g, ' ')
      .replace(/\\(?:textbf|textit|emph|underline|text|mathrm)\{([^{}]*)\}/g, '$1')
      .replace(/\\\\/g, '\n').replace(/~/g, ' ').replace(/\\%/g, '%');
  }
  // giữ các cụm tô sáng có thật trong đề; bỏ dòng [hl] rỗng
  function fixHighlights(text, stem){
    var plain = plainStem(stem), nOk = 0, nBad = 0;
    var out = text.split(/\r?\n/).map(function(raw){
      var m = raw.trim().match(/^\[(?:hl|tô sáng)\s*:\s*([^\]]+)\]$/i);
      if(!m) return raw;
      var keep = m[1].split('|').map(function(p){ return p.trim(); }).filter(function(p){
        var ok = p.length >= 2 && p.length <= 80 && plain.indexOf(p) > -1;
        if(ok) nOk++; else nBad++;
        return ok;
      });
      return keep.length ? '[hl: ' + keep.join(' | ') + ']' : null;
    }).filter(function(x){ return x !== null; });
    return { text: out.join('\n'), ok: nOk, dropped: nBad };
  }

  function describeQuestion(b){
    var L = [];
    if(b.examTitle) L.push('Đề: ' + clampStr(b.examTitle, 160) + (b.index != null ? ' — Câu ' + clampStr(b.index, 6) : ''));
    if(b.groupPassage) L.push('Dữ kiện chung (câu chùm): ' + clampStr(b.groupPassage, 3000));
    L.push('ĐỀ BÀI: ' + clampStr(b.stem, 4000));
    var opts = Array.isArray(b.options) ? b.options.slice(0, 6) : [];
    if(b.type === 'choiceTF'){
      L.push('Dạng: ĐÚNG/SAI (4 ý). Các ý (đáp án đúng ghi trong ngoặc):');
      opts.forEach(function(o){ L.push('  ' + clampStr(o.key, 2) + ') ' + clampStr(o.text, 800) + '  (' + (o.isTrue ? 'ĐÚNG' : 'SAI') + ')'); });
    } else if(b.type === 'shortans'){
      L.push('Dạng: TRẢ LỜI NGẮN. Đáp số đúng: ' + clampStr(b.shortans, 40));
    } else {
      L.push('Dạng: TRẮC NGHIỆM 4 phương án:');
      opts.forEach(function(o){ L.push('  ' + clampStr(o.key, 2) + '. ' + clampStr(o.text, 600) + (o.isTrue ? '   ← ĐÁP ÁN ĐÚNG' : '')); });
    }
    if(b.loigiai) L.push('LỜI GIẢI GỐC (LaTeX của thầy): ' + clampStr(b.loigiai, 5000));
    if(b.wrongDist && typeof b.wrongDist === 'object'){
      var parts = Object.keys(b.wrongDist).slice(0, 8).map(function(k){ return clampStr(k, 2) + ': ' + (Number(b.wrongDist[k]) || 0) + ' em'; });
      if(parts.length) L.push('Phương án SAI học sinh lớp hay chọn: ' + parts.join(', ') + ' (ưu tiên giải thích các phương án này).');
    }
    if(b.note) L.push('Ghi chú của thầy: ' + clampStr(b.note, 400));
    return L.join('\n');
  }

  // THÊM 31/12/2026 — chế độ "check": AI soát lại kịch bản (phép tính, đáp án, số trên hình) và trả danh sách lỗi + bản đã sửa
  var CHECK_INSTRUCTION = [
    'Bạn là "FaradayAI" — người PHẢN BIỆN lời giải Vật lí 12. Thầy đưa ĐỀ BÀI (kèm đáp án đúng) và KỊCH BẢN LỜI GIẢI ĐỘNG.',
    'Hãy tự giải lại độc lập rồi soát kịch bản: (1) phép tính, đơn vị, làm tròn; (2) ra đúng đáp án đã đánh dấu; (3) lời giảng "> …" đọc',
    'số/công thức khớp dòng trên nó; (4) mọi số/nhãn/chiều vectơ trong các hình [svg: …] đúng vật lí và khớp đề; (5) đoạn [bẫy X] giải thích',
    'đúng vì sao ra X; (6) cú pháp: 5 cảnh "#", mỗi $$ có "> …" ngay sau, [hl: …] chép y nguyên chữ trong đề.',
    'Trả về DUY NHẤT một JSON: {"ok": true|false, "issues": [{"where": "cảnh/dòng ngắn gọn", "problem": "lỗi", "fix": "sửa thế nào"}],',
    '"script": "TOÀN BỘ kịch bản đã sửa (giữ nguyên cú pháp, chỉ sửa chỗ sai) — để chuỗi rỗng nếu không có lỗi"}.',
    'Chỉ báo lỗi THẬT (sai kiến thức, sai số, sai cú pháp làm hỏng trình phát). Không báo lỗi văn phong. Tối đa 8 lỗi.',
    '',
    SVG_RULES
  ].join('\n');

  // gọi Gemini; model không nhận mức suy nghĩ đang đặt → tự lùi về "low" (tránh hỏng nút AI viết khi đổi model)
  async function callGemini(apiKey, sys, userText, opt){
    var model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + apiKey;
    var levels = [opt.thinking]; if(opt.thinking !== 'low') levels.push('low');
    var last = null;
    for(var k = 0; k < levels.length; k++){
      var gc = { temperature: opt.temperature, maxOutputTokens: opt.maxTokens || 14000, thinkingConfig: { thinkingLevel: levels[k] } };
      if(opt.json) gc.responseMimeType = 'application/json';
      var up = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { role: 'system', parts: [{ text: sys }] }, contents: [{ role: 'user', parts: [{ text: userText }] }], generationConfig: gc }) });
      var data = await up.json().catch(function(){ return {}; });
      last = { ok: up.ok, status: up.status, data: data };
      if(up.ok) break;
      var m = String((data && data.error && data.error.message) || '');
      if(!(up.status === 400 && /thinking/i.test(m))) break;   // chỉ thử lại khi lỗi do mức suy nghĩ
    }
    if(last.ok){
      var text = '';
      try{ text = (last.data.candidates[0].content.parts || []).filter(function(p){ return !p.thought; }).map(function(p){ return p.text || ''; }).join('\n').trim(); }catch(e){ text = ''; }
      last.text = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
    }
    return last;
  }
  function geminiError(res, r){
    console.error('Lỗi Gemini (ai-loigiai):', r.data);
    var msg = (r.data && r.data.error && r.data.error.message) || 'FaradayAI đang bận, thử lại sau.';
    res.status(r.status === 429 ? 429 : 502).json({ error: r.status === 429 ? 'Đang chạm giới hạn của Google, chờ một lát rồi thử lại.' : msg });
  }

  async function handler(req, res){
    if(req.method !== 'POST'){ res.status(405).json({ error: 'Chỉ hỗ trợ POST.' }); return; }
    var ga = await guardAdmin(req, res); if(!ga) return;   // THÊM 2/12/2026 — chỉ admin đã đăng nhập (api/_lib/ai-guard.js)
    var apiKey = ga.apiKey;   // key Gemini của đúng khu — khu mặc định = GEMINI_API_KEY như cũ
    if(!apiKey){ res.status(500).json({ error: 'Server chưa cấu hình GEMINI_API_KEY (Vercel → Settings → Environment Variables).' }); return; }
    var body = req.body; if(typeof body === 'string'){ try{ body = JSON.parse(body); }catch(e){ body = {}; } } body = body || {};
    if(!String(body.stem || '').trim()){ res.status(400).json({ error: 'Câu hỏi chưa có nội dung đề.' }); return; }
    var visuals = body.mode === 'visuals', check = body.mode === 'check';
    var userText = describeQuestion(body), original = [];
    var stemAll = (body.groupPassage ? body.groupPassage + '\n' : '') + body.stem;
    if(visuals || check){
      var script = clampStr(body.script, 14000);
      original = stripSvgLines(script);
      if(!original.length){ res.status(400).json({ error: visuals ? 'Chưa có kịch bản để vẽ hình.' : 'Chưa có kịch bản để soát.' }); return; }
      userText += visuals ? '\n\nKỊCH BẢN GỐC (giữ nguyên từng dòng, chỉ chèn hình):\n' + script : '\n\nKỊCH BẢN CẦN SOÁT:\n' + script;
    } else {
      userText += '\n\nHãy viết kịch bản lời giải động theo đúng cú pháp và khung.';
    }
    // SỬA 31/12/2026 — mặc định suy nghĩ "medium" cho lời giải động (hình + phép tính chính xác hơn); đặt GEMINI_LGD_THINKING để đổi
    var envT = process.env.GEMINI_LGD_THINKING || process.env.GEMINI_LESSON_THINKING || '';
    var thinking = /^(minimal|low|medium|high)$/.test(envT) ? envT : 'medium';
    try{
      var r = await callGemini(apiKey, check ? CHECK_INSTRUCTION : (visuals ? VISUALS_INSTRUCTION : DRAFT_INSTRUCTION), userText,
        { thinking: thinking, temperature: check ? 0.2 : (visuals ? 0.3 : 0.35), json: check });
      if(!r.ok){ geminiError(res, r); return; }
      var text = r.text || '';
      if(!text){ res.status(502).json({ error: 'Chưa viết được — thử lại sau.' }); return; }
      if(check){
        var j = null;
        try{ j = JSON.parse(text); }catch(e){ var mm = text.match(/\{[\s\S]*\}/); if(mm) try{ j = JSON.parse(mm[0]); }catch(e2){} }
        if(!j || typeof j !== 'object'){ res.status(502).json({ error: 'AI soát chưa trả kết quả đọc được — bấm soát lại nhé.' }); return; }
        var issues = (Array.isArray(j.issues) ? j.issues : []).slice(0, 8).map(function(x){
          return { where: clampStr(x && x.where, 120), problem: clampStr(x && x.problem, 400), fix: clampStr(x && x.fix, 400) };
        }).filter(function(x){ return x.problem; });
        var fixed = String(j.script || '').trim(), nSvg = 0;
        if(fixed){
          var cl2 = cleanSvgLines(fixed); fixed = fixHighlights(cl2.text, stemAll).text; nSvg = cl2.n;
          if(!/^#/m.test(fixed)) fixed = '';
        }
        res.status(200).json({ ok: !issues.length, issues: issues, script: issues.length ? fixed : '', nSvg: nSvg });
        return;
      }
      var cl = cleanSvgLines(text);
      text = cl.text;
      if(visuals){
        var after = stripSvgLines(text), same = after.length === original.length;
        for(var i = 0; same && i < original.length; i++){ if(after[i] !== original[i]) same = false; }
        if(!same){ res.status(502).json({ error: 'AI lỡ sửa chữ trong kịch bản nên mình không áp dụng (kịch bản của thầy vẫn nguyên). Bấm vẽ lại thử nhé.' }); return; }
        if(!cl.n){ res.status(502).json({ error: 'AI chưa vẽ được hình hợp lệ — bấm vẽ lại thử nhé.' }); return; }
        res.status(200).json({ script: text, nSvg: cl.n });
        return;
      }
      var fx = fixHighlights(text, stemAll);
      text = fx.text;
      if(!/^#/m.test(text)){ res.status(502).json({ error: 'AI trả về sai cú pháp — bấm viết lại thử nhé.' }); return; }
      res.status(200).json({ script: text, nSvg: cl.n, hlOk: fx.ok, hlDropped: fx.dropped });
    }catch(err){ console.error('Lỗi kết nối Gemini (ai-loigiai):', err); res.status(502).json({ error: 'Không kết nối được tới FaradayAI.' }); }
  }
  return handler;
})();
