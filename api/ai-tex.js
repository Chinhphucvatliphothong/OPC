// ================= FaradayAI — CHUYỂN TRANG ĐỀ (PDF/ẢNH) → .tex ĐÚNG MẪU CỦA THẦY =================
// THÊM 26/10/2026 — Vercel Serverless Function, dùng CHUNG GEMINI_API_KEY / GEMINI_MODEL (không cấu hình thêm).
// Admin › Ngân hàng đề › "✨ Nhập từ PDF/ảnh bằng AI": trình duyệt gửi TỪNG TRANG (ảnh JPEG) + trang kế tiếp
// (để chép nốt câu tràn trang). AI trả về:
//   { tex: "...\\begin{ex}...\\end{ex}...", figures: [{ id, img: 0|1, box: [ymin,xmin,ymax,xmax] (0–1000) }], notes }
// Trình duyệt tự CẮT hình theo box, đặt tên đúng id rồi đưa vào form nạp đề như file .tex + ảnh bình thường.

import { guardAdmin } from './_lib/ai-guard.js';  // THÊM 2/12/2026 — chỉ admin của khu mới gọi được (kèm ID token)
var SYSTEM_INSTRUCTION = [
  'Bạn là trợ lý số hoá đề thi Vật lí THPT (Việt Nam) sang LaTeX cho FaradayAI. Chép CHÍNH XÁC nội dung đề trong ảnh',
  '(không sửa đề, không tự giải lại nếu đề không có lời giải), theo ĐÚNG mẫu LaTeX sau (gói ex_test):',
  '',
  '% PHẦN I — mỗi câu trắc nghiệm 4 phương án:',
  '\\begin{ex}%[M2][Khí lí tưởng][Định luật Boyle]',
  'Nội dung câu hỏi, công thức đặt trong $...$',
  '\\choice',
  '{Phương án A}',
  '{\\True Phương án B đúng}',
  '{Phương án C}',
  '{Phương án D}',
  '\\loigiai{Lời giải nếu đề có}',
  '\\end{ex}',
  '',
  '% PHẦN II — câu Đúng/Sai 4 ý:',
  '\\begin{ex}%[M3][Từ trường][Cảm ứng điện từ]',
  'Đoạn dẫn của câu.',
  '\\choiceTF',
  '{\\True Ý a đúng}',
  '{Ý b sai}',
  '{\\True Ý c đúng}',
  '{Ý d sai}',
  '\\loigiai{...}',
  '\\end{ex}',
  '',
  '% PHẦN III — trả lời ngắn:',
  '\\begin{ex}%[M3][Vật lí nhiệt][Nhiệt dung riêng]',
  'Nội dung câu hỏi.',
  '\\shortans{1{,}73}',
  '\\loigiai{...}',
  '\\end{ex}',
  '',
  'QUY TẮC:',
  '- Đầu mỗi phần ghi đúng 1 dòng tiêu đề: \\tieuephan{PHẦN I} / \\tieuephan{PHẦN II} / \\tieuephan{PHẦN III} khi trong ảnh có tiêu đề phần.',
  '- Tag %[M?][Chủ đề][Dạng bài] ngay sau \\begin{ex}: chọn mức M1 nhận biết, M2 thông hiểu, M3 vận dụng, M4 vận dụng cao; Chủ đề là 1 trong: Vật lí nhiệt, Khí lí tưởng, Từ trường, Vật lí hạt nhân (hoặc chủ đề khác nếu đề không thuộc 4 chủ đề này).',
  '- Đáp án đúng: nếu đề có bảng đáp án / đánh dấu / lời giải thì đặt \\True đúng phương án; nếu KHÔNG xác định được thì không đặt \\True và thêm dòng "% CHUA_CO_DAP_AN" ngay trước \\end{ex}. Không đoán bừa.',
  '- Số thập phân trong công thức dùng {,} (vd $1{,}5$). Đơn vị để ngoài $ hoặc dùng \\text{}. Không dùng \\( \\).',
  // THÊM 28/11/2026 — chặn các lệnh LaTeX làm hỏng hiển thị trên web (lỗi thầy gặp ở đề ĐGNL)
  '- CÔNG THỨC: mọi công thức, kể cả phương trình hoá học và công thức đứng riêng 1 dòng, đều đặt trong $...$. KHÔNG dùng \\[ \\], $$ $$, \\( \\), equation, align, \\ce{}. Hoá học viết $6\\text{CO}_2+6\\text{H}_2\\text{O}\\xrightarrow{\\text{ánh sáng}}\\text{C}_6\\text{H}_{12}\\text{O}_6+6\\text{O}_2$; chỉ số dưới luôn nằm trong $ (O$_2$, không viết O_2 trần).',
  '- BẢNG: chỉ dùng \\begin{tabular}{|c|c|...} … \\end{tabular} với \\hline, mỗi hàng kết thúc bằng \\\\. KHÔNG bọc \\resizebox, \\scalebox, \\adjustbox, \\begin{table}, \\begin{center}; không \\multirow (ô gộp dọc thì để trống các ô dưới); không ký tự % ở cuối dòng.',
  '- CHỮ: in đậm \\textbf{}, nghiêng \\textit{}, gạch chân \\underline{} (giữ đúng chữ được gạch chân trong đề Tiếng Anh/Tiếng Việt). KHÔNG dùng markdown (**…**, __…__, #).',
  '- KHÔNG dùng lệnh căn lề/khoảng cách: \\hspace, \\hfill, \\vspace, \\noindent, \\quad (ngoài công thức), \\newline, \\centering. Tên tác giả/nguồn trích dẫn sau đoạn văn ghi xuống dòng riêng trong ngoặc, vd: (Nguyễn Đình Chiểu, Văn tế nghĩa sĩ Cần Giuộc).',
  '- Ký tự đặc biệt trong chữ thường: viết \\% \\& \\_ \\#; dấu ngoặc kép dùng " " thường.',
  '- Câu chùm "Sử dụng các thông tin sau cho Câu 1 và Câu 2:" → chép đoạn dữ kiện thành 1 dòng \\textbf{Sử dụng các thông tin sau cho Câu X và Câu Y:} <nội dung> ĐẶT TRƯỚC các \\begin{ex} của chùm đó.',
  '- CÂU CHÙM (nhiều câu dùng chung 1 dữ kiện, hoặc câu sau dùng kết quả câu trước — gồm mọi kiểu ghi "Sử dụng thông tin sau cho câu x và y", "Dữ kiện chung cho câu…", "Dựa vào … trả lời câu…"): ngay TRƯỚC dòng dữ kiện chung luôn ghi thêm 1 dòng thẻ "% @group: X-Y" (X, Y = số câu đầu và cuối của chùm trong đề gốc; chùm 2 câu thì "% @group: 5-6"). KHÔNG tách rời các câu của chùm, KHÔNG bỏ dữ kiện chung. Nếu chùm chỉ là câu sau dùng kết quả câu trước (không có đoạn dữ kiện chung) thì vẫn ghi "% @group: X-Y" rồi chép các câu liền nhau.',
  '- HÌNH VẼ / ĐỒ THỊ / BẢNG DẠNG ẢNH: KHÔNG vẽ lại. Đặt \\begin{center}\\includegraphics[width=0.5\\textwidth]{ID}\\end{center} đúng chỗ (trong \\begin{ex} trước \\choice, hoặc trong đoạn dữ kiện câu chùm), với ID dạng h1, h2… và khai báo khung cắt hình trong "figures". Bảng số liệu đơn giản thì chép thành tabular.',
  '- Ảnh có thể gồm 2 trang: ẢNH 1 là trang chính; ẢNH 2 (nếu có) chỉ để chép NỐT câu cuối của ảnh 1 bị tràn sang. Chỉ chép các câu BẮT ĐẦU trên ẢNH 1. Bỏ qua câu đầu ẢNH 1 nếu nó là phần tiếp của câu từ trang trước (đã được chép ở lượt trước).',
  '- Bỏ qua tiêu đề trường, số trang, mã đề, chữ ký, chân trang, phần phiếu trả lời.',
  '',
  'CHỈ trả về ĐÚNG MỘT đối tượng JSON, không markdown, theo dạng:',
  '{"tex":"<LaTeX>","figures":[{"id":"h1","img":0,"box":[ymin,xmin,ymax,xmax]}],"notes":"<ghi chú ngắn nếu có chỗ mờ/không chắc>"}',
  'box là toạ độ chuẩn hoá 0–1000 trên ảnh tương ứng (img 0 = ẢNH 1, img 1 = ẢNH 2), bao trọn hình kèm nhãn, sát mép, không lấn chữ đề.'
].join('\n');

// SỬA 27/10/2026 — CHẾ ĐỘ "AI TỰ GIẢI" (mặc định bật cho đề ĐGNL): lời giải chi tiết cho MỌI câu, đáp án tự giải khi đề thiếu,
// và nano (đơn vị kiến thức nhỏ nhất) do AI tự đặt tên — thầy không cần tự gắn. Ưu tiên hơn các quy tắc cũ về đáp án/lời giải.
var SOLVE_ADDON = [
  '',
  'QUY TẮC BỔ SUNG — CHẾ ĐỘ TỰ GIẢI (ƯU TIÊN HƠN các quy tắc ở trên về đáp án và lời giải):',
  '- MỌI câu đều phải có \\loigiai{...} CHI TIẾT bằng tiếng Việt: nêu dữ kiện, công thức/quy tắc dùng, từng bước biến đổi và thay số (có đơn vị), kết luận chọn phương án nào; ngắn gọn nêu vì sao các phương án còn lại sai. Công thức đặt trong $...$, số thập phân dùng {,}.',
  '- Nếu đề CÓ đáp án/lời giải sẵn: dùng đúng đáp án của đề (đặt \\True), viết lại lời giải rõ từng bước cho học sinh hiểu.',
  '- Nếu đề KHÔNG có đáp án: TỰ GIẢI cẩn thận từng bước (kiểm tra lại phép tính, đơn vị, điều kiện), đặt \\True vào phương án đúng và thêm dòng \"% AI_TU_GIAI\" ngay trước \\end{ex}. Chỉ khi hình/chữ mờ không thể giải thì không đặt \\True, ghi \"% CHUA_CO_DAP_AN\" và nêu lý do trong notes.',
].join('\n');

// Nano tự tạo CHỈ dành cho đề ĐGNL (đề Vật lí 12 thường dùng danh mục nano-point có sẵn của app)
var NANO_ADDON = '\n' + '- NANO (bắt buộc cho mỗi câu): ngay dòng liền sau \\begin{ex}%[...] thêm 1 dòng \"% @nano-dgnl: <Tên nano>\". Nano = đơn vị kiến thức nhỏ nhất cần có để làm đúng câu đó (vd \"Nhiệt nóng chảy\", \"Xác suất có điều kiện\", \"Đọc biểu đồ cột\", \"Suy luận từ bảng số liệu\"). Tên 2–6 từ, danh từ chuẩn theo chương trình, KHÔNG kèm số/mã. Nếu cùng kiến thức với một nano đã có trong danh sách được cung cấp thì dùng ĐÚNG tên đó, chỉ đặt tên mới khi thật sự khác.';

function clampStr(v, max){ return String(v == null ? '' : v).slice(0, max); }

// THÊM 27/10/2026 — tự giải + lời giải chi tiết lâu hơn chép thuần → cho phép chạy tới 60 giây
export const config = { maxDuration: 60 };

export default async function handler(req, res){
  if(req.method !== 'POST'){ res.status(405).json({ error: 'Chỉ hỗ trợ POST.' }); return; }
  var ga = await guardAdmin(req, res); if(!ga) return;   // THÊM 2/12/2026 — chỉ admin đã đăng nhập (api/_lib/ai-guard.js)
  var apiKey = ga.apiKey;   // key Gemini của đúng khu — khu mặc định = GEMINI_API_KEY như cũ
  if(!apiKey){ res.status(500).json({ error: 'Server chưa cấu hình GEMINI_API_KEY (Vercel → Settings → Environment Variables).' }); return; }
  var body = req.body; if(typeof body === 'string'){ try{ body = JSON.parse(body); }catch(e){ body = {}; } } body = body || {};
  var imgs = Array.isArray(body.images) ? body.images.slice(0, 2) : [];
  if(!imgs.length || !imgs[0].data){ res.status(400).json({ error: 'Thiếu ảnh trang đề.' }); return; }
  var parts = [];
  imgs.forEach(function(im, i){
    parts.push({ text: i === 0 ? 'ẢNH 1 (trang chính):' : 'ẢNH 2 (trang kế tiếp — chỉ dùng để chép nốt câu tràn trang):' });
    parts.push({ inlineData: { mimeType: im.mime || 'image/jpeg', data: String(im.data) } });
  });
  var hint = [];
  var solve = body.solve !== false; // SỬA 28/10/2026 — mặc định BẬT cho mọi loại đề (Vật lí 12, ĐGNL, HSG): lời giải chi tiết + tự giải khi đề thiếu đáp án
  if(solve && body.mode === 'dgnl'){
    var nl = Array.isArray(body.nanoList) ? body.nanoList.slice(0, 80).map(function(x){ return clampStr(x, 60); }).filter(Boolean) : [];
    hint.push(nl.length ? 'Danh sách nano ĐÃ CÓ (ưu tiên dùng lại đúng tên): ' + nl.join(' | ') : 'Chưa có nano nào — hãy đặt tên nano chuẩn, ngắn.');
  }
  if(body.mode === 'dgnl') hint.push('ĐÂY LÀ ĐỀ ĐÁNH GIÁ NĂNG LỰC ĐHQG-HCM (V-ACT): mọi câu là trắc nghiệm 4 lựa chọn (\\choice), KHÔNG chia Phần I/II/III (không ghi \\tieuephan). Ô thứ 2 của tag là PHẦN THI: Toán học / Logic / Phân tích số liệu / Suy luận khoa học / Tiếng Việt / Tiếng Anh; ô thứ 3 là dạng bài (vd Hàm số, Xác suất, Đồ thị, Vật lí, Hoá học, Sinh học). Đoạn dữ kiện dùng chung cho nhiều câu ghi như câu chùm.');
  else if(body.mode === 'hsg' || body.mode === 'olympic') hint.push('ĐÂY LÀ ĐỀ HỌC SINH GIỎI/OLYMPIC: câu tự luận chép nguyên văn trong \\begin{ex}...\\end{ex} kèm \\loigiai nếu có, không cần \\choice.');
  if(body.chuDe && body.mode !== 'dgnl') hint.push('Chủ đề chính của đề (gợi ý): ' + clampStr(body.chuDe, 80));
  if(body.part) hint.push('Phần đang chép ở cuối trang trước: ' + clampStr(body.part, 10));
  if(body.extra) hint.push('Ghi chú của thầy: ' + clampStr(body.extra, 300));
  hint.push('Hãy chép đề trong ẢNH 1 theo đúng mẫu và trả về JSON.');
  parts.push({ text: hint.join('\n') });

  var model = process.env.GEMINI_VISION_MODEL || process.env.GEMINI_MODEL || 'gemini-3.6-flash';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent';
  var payload = {
    systemInstruction: { role: 'system', parts: [{ text: solve ? SYSTEM_INSTRUCTION + SOLVE_ADDON + (body.mode === 'dgnl' ? NANO_ADDON : '') : SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: parts }],
    generationConfig: { temperature: 0.1, maxOutputTokens: solve ? 24000 : 16000, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: solve ? 'medium' : 'low' } }
  };
  var lastErr = '';
  for(var attempt = 0; attempt < 2; attempt++){
    try{
      var up = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(payload) });
      var data = await up.json().catch(function(){ return {}; });
      if(!up.ok){
        lastErr = (data && data.error && data.error.message) || ('Lỗi ' + up.status);
        if(up.status === 429){ res.status(429).json({ error: 'Đang vượt giới hạn của Google — chờ 1 phút rồi tiếp tục.' }); return; }
        if(up.status >= 500){ await new Promise(function(ok){ setTimeout(ok, 1500); }); continue; }
        res.status(502).json({ error: lastErr }); return;
      }
      var text = '';
      try{ text = (data.candidates[0].content.parts || []).map(function(p){ return p.text || ''; }).join('').trim(); }catch(e){ text = ''; }
      text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
      var j = null;
      try{ j = JSON.parse(text); }catch(e){
        var a = text.indexOf('{'), b = text.lastIndexOf('}');
        if(a > -1 && b > a){ try{ j = JSON.parse(text.slice(a, b + 1)); }catch(e2){} }
      }
      if(!j || typeof j.tex !== 'string'){ lastErr = 'AI trả về sai định dạng.'; continue; }
      var figs = (Array.isArray(j.figures) ? j.figures : []).filter(function(f){ return f && f.id && Array.isArray(f.box) && f.box.length === 4; })
        .map(function(f){ return { id: String(f.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20), img: f.img === 1 ? 1 : 0, box: f.box.map(function(v){ return Math.max(0, Math.min(1000, Number(v) || 0)); }) }; });
      res.status(200).json({ tex: j.tex, figures: figs, notes: clampStr(j.notes || '', 500), model: model });
      return;
    }catch(err){ lastErr = 'Không kết nối được tới Google.'; }
  }
  res.status(502).json({ error: lastErr || 'Chưa chuyển được trang này.' });
}
