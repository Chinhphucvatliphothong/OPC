/**
 * FaradayAI Luyện Thi Vật Lí - PrepScholar UI Component
 * Giao diện tương tác trực tiếp theo chuẩn PrepScholar
 */

(function(window){
  'use strict';

  var React = window.React;
  var ReactDOM = window.ReactDOM;
  var h = React.createElement;

  // THÊM 2/12/2026 — gọi /api/ai-* KÈM "vé" đăng nhập (Firebase ID token) để máy chủ biết đúng học sinh nào và
  // đếm hạn mức theo gói (api/_lib/ai-guard.js). Trả về đúng Promise<Response> như fetch nên chỗ gọi giữ nguyên cách xử lý.
  function aiPost(url, payload){
    var live = window.OPC_LIVE;
    var getH = (live && live.getAiAuthHeaders) ? live.getAiAuthHeaders() : Promise.resolve({});
    return getH.catch(function(){ return {}; }).then(function(authH){
      return fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, authH || {}), body: JSON.stringify(payload) });
    });
  }

  // GIAI ĐOẠN THẬT HOÀN TOÀN (từ 23/9/2026): đã bỏ hẳn danh sách học sinh
  // minh hoạ và chế độ "Học thử với dữ liệu minh hoạ" — trang chỉ còn 1
  // đường vào duy nhất là đăng nhập bằng tài khoản thật do giáo viên cấp
  // trong admin. Không còn STUDENTS[] giả lập, không còn student.id === 'guest'.

  // Chuyển hồ sơ học sinh THẬT (từ Firestore, do admin.html tạo) sang đúng
  // hình dạng mà giao diện luyện tập cần. predicted/mastery/nanoMastery ở
  // đây chỉ là giá trị khởi điểm mặc định cho tới khi hydrateAndEnter() tải
  // xong lịch sử làm bài thật (nếu có) và ghi đè lại bằng số liệu thật —
  // xem computeStudentStatsFromAttempts trong prepscholar.js.
  function toAppStudent(real){
    // Mốc trung lập khi chưa có số liệu thật (giai đoạn thật hoàn toàn —
    // không giả định trước em nào yếu/mạnh chuyên đề nào). THÊM 25/9/2026:
    // suy TỰ ĐỘNG từ CHU_DE_MAP (nay 7 chủ đề, gồm 3 chuyên đề) thay vì gõ
    // cứng 4 key — để không bỏ sót chủ đề mới nếu danh mục còn mở rộng thêm.
    // THÊM 28/10/2026 — KHỐI 10/11/12 (students/{id}.khoi; thiếu = 12). Chủ đề mặc định theo đúng khối của em.
    var khoi = window.OPC_CURRICULUM ? window.OPC_CURRICULUM.khoiOf(real) : 12;
    var defMastery = {};
    window.PrepScholarEngine.getTopicKeysForKhoi(khoi).forEach(function(k){ defMastery[k] = 50; });
    return {
      id: real.id,
      khoi: khoi,
      name: real.name || 'Học sinh',
      email: real.email || '',
      target: Number(real.targetScore) || 9.0,
      // Không còn fallback 7.0 giả — điểm dự đoán chỉ có khi ĐàTHẬT có ít
      // nhất 1 lượt làm bài (real.predictedScore/averageScore do admin hoặc
      // hydrateAndEnter/computeStudentStatsFromAttempts ghi vào); chưa từng
      // luyện thì để null, UI hiển thị "Chưa có dữ liệu" thay vì số bịa.
      predicted: (real.predictedScore != null) ? Number(real.predictedScore) : (real.averageScore ? Number(real.averageScore) : null),
      hours: Number(real.weeklyHours) || 0,
      mastery: real.mastery || defMastery,
      nanoMastery: {},
      // radar5/levelXp/currentChuDe: mốc khởi điểm TRUNG THỰC trước khi tải
      // xong lịch sử làm bài thật (hydrateAndEnter ghi đè ngay sau đó bằng
      // window.PrepScholarEngine.computeStudentStatsFromAttempts) — radar5
      // toàn null (chưa đủ dữ liệu), Cấp 1/0 XP, chương hiện tại mặc định
      // chủ đề đầu chương trình. Không bịa số đẹp cho học sinh mới.
      radar5: { lyThuyet: null, vdc: null, neBayTF: null, doThi: null, tinhNhanh: null },
      levelXp: { totalXP: 0, level: 1, xpIntoLevel: 0, xpForNextLevel: 2000 },
      currentChuDe: window.PrepScholarEngine.getTopicKeysForKhoi(khoi)[0],
      // THÊM 28/9/2026 — danh sách chương admin mở RIÊNG cho em này (ghi đè
      // mặc định của lớp trong settings/curriculum). null = theo mặc định lớp.
      unlockedChapters: Array.isArray(real.unlockedChapters) ? real.unlockedChapters : null,
      // THÊM 28/10/2026 — bài admin khoá RIÊNG cho em này (ghi đè mặc định lớp). null = theo mặc định lớp.
      lockedLessons: Array.isArray(real.lockedLessons) ? real.lockedLessons : null,
      // THÊM 30/9/2026 — mục luyện đề HSG tỉnh/TP ('hsg') / Olympic
      // ('olympic') thầy đã mở riêng cho em này (admin tab "🏆 HSG & Olympic").
      specialAccess: Array.isArray(real.specialAccess) ? real.specialAccess : [],
      isLive: true
    };
  }

  function formatTime(seconds){
    var m = Math.floor(seconds / 60);
    var s = seconds % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ===== Render công thức LaTeX + lệnh định dạng văn bản LaTeX =====
  // Lời giải/đề bài gốc không chỉ chứa công thức toán trong $...$ mà còn có
  // các lệnh định dạng CHỮ THƯỜNG của LaTeX nằm NGOÀI dấu $ (vd:
  // "...sau đây \textbf{không} làm thay đổi...") — bản renderLatexText cũ
  // chỉ nhận diện $...$ nên các lệnh này lọt qua nguyên văn, hiển thị dạng
  // thô "\textbf{không}" thay vì chữ in đậm. Bộ tách token dưới đây quét
  // toàn bộ chuỗi (nhận diện đúng độ sâu ngoặc nhọn lồng nhau, giống
  // extractBraceBlocks bên admin.html) để xử lý cả công thức ($...$ -> KaTeX)
  // lẫn lệnh định dạng chữ (\textbf, \textit, \underline...) trong cùng một
  // lượt, thay vì chỉ xử lý mỗi phần toán học.
  var LATEX_TAG_MAP = {
    textbf: 'b', bf: 'b', bold: 'b',
    textit: 'i', it: 'i', emph: 'i',
    underline: 'u', uline: 'u',
    text: 'span', mathrm: 'span', mbox: 'span', textrm: 'span', textnormal: 'span'
  };
  // Lệnh không có nội dung hiển thị hữu ích (canh lề, khoảng cách, nhãn...) —
  // bỏ hẳn cả lệnh lẫn tham số của nó thay vì hiện ra chữ thô.
  var LATEX_DROP_CMDS = {
    vspace: 1, hspace: 1, label: 1, ref: 1, noindent: 1, hfill: 1, vfill: 1,
    centering: 1, allowbreak: 1, newpage: 1, clearpage: 1, quad: 1, qquad: 1,
    par: 1, item: 1, small: 1, large: 1, normalsize: 1, sffamily: 1, rmfamily: 1,
    // SỬA 27/9/2026: \includegraphics{Images/xxx.png} đứng trong đề bài chỉ
    // là tên file gốc — ảnh THẬT đã hiện riêng qua renderQuestionImages (khớp
    // tên file với q.images do opc-live-data.js gán), nên bỏ hẳn lệnh này
    // khỏi phần chữ để khỏi lộ tên file thô ra màn hình học sinh.
    includegraphics: 1
  };
  // SỬA 27/9/2026: nhiều đề (đặc biệt câu hỏi chùm/lời giải soạn tay) viết
  // các ký hiệu như "\circ" (độ), "\Omega" (điện trở Ω), các chữ cái Hy Lạp…
  // NGOÀI cặp $...$ (không ở chế độ toán) — ví dụ "100\,^\circ\text{C}" thay
  // vì "$100\,^\circ\text{C}$". Trước đây các lệnh này không kèm {} nên bị
  // coi là "lệnh canh lề/khoảng cách" và bị XOÁ HẲN, làm mất luôn ký hiệu
  // (hiện ra "100 C" mất dấu độ) — nay thay đúng bằng ký tự Unicode tương
  // ứng thay vì xoá, dù thiếu cặp $ vẫn hiển thị đúng.
  var LATEX_SYMBOL_CMDS = {
    circ: '°', deg: '°',
    pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·',
    infty: '∞', approx: '≈', neq: '≠', leq: '≤', geq: '≥',
    rightarrow: '→', to: '→', leftarrow: '←', ldots: '…', cdots: '⋯',
    Omega: 'Ω', omega: 'ω', Delta: 'Δ', delta: 'δ', alpha: 'α', beta: 'β',
    gamma: 'γ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', theta: 'θ',
    Phi: 'Φ', phi: 'φ', Psi: 'Ψ', psi: 'ψ'
  };
  // Tách 1 dòng bảng LaTeX ("ô 1 & ô 2 & ô 3") thành mảng các ô theo đúng
  // dấu "&" — trừ "\&" (dấu & thoát, nghĩa là ký tự & thật trong nội dung ô,
  // không phải dấu ngăn cột). Thay "\&" bằng ký tự tạm không đụng hàng trước
  // khi split rồi khôi phục lại, để "\&" vẫn được tokenizeLatexRuns xử lý
  // đúng thành ký tự "&" thật ở bước sau (xem nhánh '%&_$#{}~' bên dưới).
  function splitLatexTableCells(rowStr){
    var PLACEHOLDER = '\u0000AMP\u0000';
    return rowStr.split('\\&').join(PLACEHOLDER).split('&').map(function(cell){
      return cell.split(PLACEHOLDER).join('\\&');
    });
  }
  function tokenizeLatexRuns(str){
    str = String(str == null ? '' : str).replace(/%\s*\[M[1-4]\]\s*\[[^\]\n]*\]\s*\[[^\]\n]*\]/gi, '').replace(/(^|\n)[ \t]*%[^\n]*/g, '$1'); // SỬA 28/10/2026 — dữ liệu cũ còn thẻ %[M1][..][..] ở đầu đề: gỡ khi hiển thị
    
    var i = 0, len = str.length;
    function parseNodes(stopAtBrace){
      var nodes = [];
      var buf = '';
      function flush(){ if(buf){ nodes.push({ type: 'text', value: buf }); buf = ''; } }
      while(i < len){
        var c = str[i];
        if(stopAtBrace && c === '}'){ i++; break; }
        // SỬA 27/9/2026: "{,}"/"{.}" — cách viết dấu phẩy/chấm thập phân AN
        // TOÀN trong LaTeX (vd \shortans{7{,}5}) để tránh bị hiểu nhầm là
        // dấu phân cách tham số macro. Ở NGOÀI chế độ toán, không lệnh nào
        // "ăn" cặp ngoặc này nên trước đây hiện nguyên xi cả ngoặc — chỉ xử
        // lý đúng trường hợp hẹp (đúng 1 ký tự , hoặc . bên trong) để không
        // lỡ nuốt mất ngoặc nhóm có ý nghĩa khác.
        if(c === '{' && (str[i+1] === ',' || str[i+1] === '.') && str[i+2] === '}'){
          buf += str[i+1]; i += 3; continue;
        }
        if(c === '\\'){
          var next = str[i + 1];
          if(next === '\\'){ flush(); nodes.push({ type: 'br' }); i += 2; continue; }
          if(next && '%&_$#{}~'.indexOf(next) !== -1){ buf += (next === '~' ? ' ' : next); i += 2; continue; }
          // SỬA 27/9/2026: \, \; \: \! — các lệnh chèn khoảng trắng của LaTeX
          // (không phải chữ cái nên regex \\([a-zA-Z]+) bên dưới KHÔNG khớp,
          // trước đây rơi xuống nhánh mặc định và hiện nguyên xi dấu "\").
          if(next && ',;:!'.indexOf(next) !== -1){ buf += ' '; i += 2; continue; }
          var m = /^\\([a-zA-Z]+)\*?/.exec(str.slice(i));
          if(m){
            var cmdName = m[1];
            var j = i + m[0].length;
            while(str[j] === ' ') j++;
            if(str[j] === '['){ // bỏ qua tham số tùy chọn [..]
              var depth = 1; j++;
              while(j < len && depth > 0){ if(str[j] === '[') depth++; else if(str[j] === ']') depth--; j++; }
              while(str[j] === ' ') j++;
            }
            if(cmdName === 'begin' || cmdName === 'end'){
              // \begin{...}/\end{...}: mặc định bỏ cả lệnh lẫn tên môi trường,
              // không cố hiểu ngữ nghĩa (đủ cho \begin{center}/\end{center}...
              // chỉ dùng để canh giữa, không có nội dung cần giữ lại riêng).
              var envNameStart = -1, envName = '';
              if(str[j] === '{'){
                envNameStart = j + 1;
                var d = 1; j++;
                while(j < len && d > 0){ if(str[j] === '{') d++; else if(str[j] === '}') d--; j++; }
                envName = str.slice(envNameStart, j - 1).trim();
              }
              // SỬA 27/9/2026: \begin{tabular}{colspec}...\end{tabular} — đề
              // thí nghiệm vật lí hay có bảng số liệu ghi bằng bảng LaTeX
              // thật (không phải ảnh chụp), vd bảng I(A)/F(N) trong bài đo
              // lực từ. Trước đây \begin/\end bị bỏ "mù" như mọi môi trường
              // khác nên chỉ nuốt được tên môi trường "{tabular}", còn phần
              // {colspec} (vd "{|l|c|c|c|c|}") lẫn TOÀN BỘ nội dung bảng (nối
              // ô bằng "&", ngắt dòng bằng "\\", có "\hline") bị in ra chữ
              // thô một mạch, không hề có khung/viền bảng nào — đúng lỗi
              // "thiếu khung" thầy báo. Nay nhận diện riêng "tabular" để dựng
              // đúng bảng HTML có viền, ô nào cũng được tokenize lại (giữ
              // nguyên $...$ / \textbf... bên trong ô).
              // THÊM 2/10/2026 — HÌNH VẼ TikZ: \begin{tikzpicture}[...]...\end{tikzpicture}. Trước đây
              // \begin/\end bị bỏ "mù" nên TOÀN BỘ mã vẽ (\draw, \node, toạ độ...) hiện ra chữ thô trên
              // màn hình học sinh. Nay gom nguyên khối mã thành 1 node 'tikz' để tikz-lite.js dựng thành
              // hình SVG (xem renderLatexNodes); không dựng được thì hiện thông báo gọn thay vì mã thô.
              if(cmdName === 'begin' && envName === 'tikzpicture'){
                var endTagT = '\\end{tikzpicture}';
                var endIdxT = str.indexOf(endTagT, j);
                flush();
                nodes.push({ type: 'tikz', code: endIdxT > -1 ? str.slice(j, endIdxT) : str.slice(j) });
                i = endIdxT > -1 ? endIdxT + endTagT.length : len;
                continue;
              }
              if(cmdName === 'begin' && envName === 'tabular'){
                while(str[j] === ' ') j++;
                if(str[j] === '{'){ // bỏ qua {colspec}, vd {|l|c|c|c|c|}
                  var d2 = 1; j++;
                  while(j < len && d2 > 0){ if(str[j] === '{') d2++; else if(str[j] === '}') d2--; j++; }
                }
                var endTag = '\\end{tabular}';
                var endIdx = str.indexOf(endTag, j);
                var tableBody = (endIdx > -1 ? str.slice(j, endIdx) : str.slice(j)).replace(/\\hline/g, '');
                var tableRows = tableBody.split('\\\\').map(function(rowStr){
                  return splitLatexTableCells(rowStr).map(function(cellStr){
                    return tokenizeLatexRuns(cellStr.trim());
                  });
                }).filter(function(cells){
                  // bỏ "dòng" trắng (thường là phần sau dấu \\ cuối cùng, hoặc
                  // dòng chỉ có mỗi \hline vừa bị xoá ở trên)
                  return cells.some(function(cellNodes){
                    return cellNodes.some(function(n){ return (n.type === 'text' && n.value.trim()) || n.type === 'math' || n.type === 'cmd'; });
                  });
                });
                flush();
                nodes.push({ type: 'table', rows: tableRows });
                i = endIdx > -1 ? endIdx + endTag.length : len;
                continue;
              }
              flush();
              i = j;
              continue;
            }
            if(str[j] === '{'){
              flush();
              i = j + 1;
              var children = parseNodes(true);
              if(!LATEX_DROP_CMDS[cmdName]) nodes.push({ type: 'cmd', name: cmdName, children: children });
              continue;
            }
            // Lệnh không kèm { } (vd \quad, \item đứng riêng) — nếu là ký
            // hiệu toán phổ biến viết ngoài $...$ (xem LATEX_SYMBOL_CMDS ở
            // trên) thì thay đúng ký tự Unicode, còn lại vẫn bỏ qua như cũ.
            if(LATEX_SYMBOL_CMDS[cmdName] !== undefined){
              buf += LATEX_SYMBOL_CMDS[cmdName];
              i = j;
              continue;
            }
            flush();
            i = j;
            continue;
          }
          buf += '\\'; i++; continue;
        }
        if(c === '$'){
          flush();
          var end = str.indexOf('$', i + 1);
          if(end === -1){ buf += c; i++; continue; }
          nodes.push({ type: 'math', value: str.slice(i + 1, end) });
          i = end + 1;
          continue;
        }
        // SỬA 27/9/2026: dấu "^" đứng ngoài $...$ không có nghĩa gì (chỉ có
        // tác dụng "số mũ" trong chế độ toán) — thường chỉ là thói quen viết
        // "^\circ" thay cho "độ" khi soạn nhanh ngoài toán. Bỏ qua, không in
        // ra, để không còn sót ký tự "^" đứng trơ trước ký hiệu độ (vd
        // "100 ^°C" thay vì đúng ra phải là "100 °C").
        if(c === '^'){ i++; continue; }
        buf += c; i++;
      }
      flush();
      return nodes;
    }
    return parseNodes(false);
  }
  function renderLatexNodes(nodes, keyPrefix){
    var out = [];
    nodes.forEach(function(node, idx){
      var key = keyPrefix + '_' + idx;
      if(node.type === 'text'){ out.push(node.value); return; }
      if(node.type === 'br'){ out.push(h('br', { key: key })); return; }
      if(node.type === 'math'){
        if(window.katex){
          try{
            var html = window.katex.renderToString(node.value, { throwOnError: false });
            out.push(h('span', { key: key, dangerouslySetInnerHTML: { __html: html } }));
          }catch(e){
            out.push(h('span', { key: key }, '$' + node.value + '$'));
          }
        } else {
          out.push(h('span', { key: key }, '$' + node.value + '$'));
        }
        return;
      }
      if(node.type === 'cmd'){
        var tag = LATEX_TAG_MAP[node.name] || 'span';
        out.push(h(tag, { key: key }, renderLatexNodes(node.children, key)));
        return;
      }
      // Hình vẽ TikZ — dựng SVG bằng tikz-lite.js (nạp trước file này); SVG dùng currentColor nên tự
      // đổi màu theo giao diện sáng/tối. Không dựng được (cú pháp chưa hỗ trợ) -> thông báo gọn.
      if(node.type === 'tikz'){
        var tikzSvg = window.OPC_TIKZ ? window.OPC_TIKZ.render(node.code) : null;
        if(tikzSvg){
          out.push(h('div', { key: key, className: 'ps-tikz', style: { margin: '10px auto', textAlign: 'center', maxWidth: '100%', overflowX: 'auto', color: 'var(--ink, currentColor)' }, dangerouslySetInnerHTML: { __html: tikzSvg } }));
        } else {
          out.push(h('div', { key: key, className: 'ps-tikz-missing', style: { margin: '10px 0', padding: '10px 12px', border: '1px dashed var(--border, #cbd5e1)', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--ink-2, #64748b)' } }, '📐 Hình vẽ của câu này chưa hiển thị được — nếu cần xem hình, báo thầy/cô để cập nhật.'));
        }
        return;
      }
      // Bảng LaTeX (\begin{tabular}...\end{tabular}) — xem chú thích ở
      // tokenizeLatexRuns. Bọc trong div cuộn ngang để bảng nhiều cột không
      // vỡ layout trên màn hình điện thoại.
      if(node.type === 'table'){
        out.push(h('div', { key: key, style: { overflowX: 'auto', margin: '10px 0' } },
          h('table', { className: 'ps-latex-table' },
            h('tbody', null,
              node.rows.map(function(cells, rIdx){
                return h('tr', { key: key + '_r' + rIdx },
                  cells.map(function(cellNodes, cIdx){
                    return h('td', { key: key + '_r' + rIdx + '_c' + cIdx }, renderLatexNodes(cellNodes, key + '_r' + rIdx + '_c' + cIdx));
                  })
                );
              })
            )
          )
        ));
        return;
      }
    });
    return out;
  }
  // THÊM 2/10/2026 — dọn "rác" còn sót từ lúc nạp đề (dữ liệu đã lưu sẵn trong Firestore nên phải xử lý
  // ngay lúc hiển thị):
  //  (1) \immini{đoạn văn}{hình TikZ} bị bóc dở: còn "}{" ngay trước hình và "}" ngay sau hình.
  //  (2) lệnh của khung đề (\Opensolutionfile, \Closesolutionfile, \setcounter...) lọt vào đoạn dùng chung.
  function cleanLatexSource(text){
    var s = String(text);
    if(/\}\s*\{\s*\\begin\{tikzpicture\}/.test(s)){
      s = s.replace(/\}\s*\{\s*(\\begin\{tikzpicture\})/, '$1');
      s = s.replace(/(\\end\{tikzpicture\})\s*\}/, '$1');
    }
    s = s.replace(/\\(?:Opensolutionfile|Closesolutionfile)\s*\{[^}]*\}(?:\s*\[[^\]]*\])?/g, '')
         .replace(/\\(?:setcounter|addtocounter)\s*\{[^}]*\}\s*\{[^}]*\}/g, '')
         // (3) \renewcommand{\arraystretch}{1.3} đứng trước bảng: không có nghĩa gì khi hiển thị nhưng để lại chữ "{1.3}"
         .replace(/\\(?:renewcommand|newcommand|setlength)\*?\s*\{[^}]*\}\s*(?:\[[^\]]*\]\s*)?\{[^}]*\}/g, '');
    return s;
  }
  function renderLatexText(text){
    if(!text) return '';
    return h('span', null, renderLatexNodes(tokenizeLatexRuns(cleanLatexSource(text)), 'lx'));
  }

  // Hiển thị hình ảnh minh họa (sơ đồ, đồ thị...) đính kèm câu hỏi — dữ liệu
  // do opc-live-data.js khớp từ tên file \includegraphics với ảnh thật của đề
  // thi (xem resolveQuestionImages). q.images: mảng {name, url (dataURL)}.
  function renderQuestionImages(q){
    var imgs = (q && q.images) || [];
    if(!imgs.length) return null;
    return h('div', { className: 'ps-q-images', style: { display: 'flex', flexWrap: 'wrap', gap: '10px', margin: '10px 0' } },
      imgs.map(function(im, idx){
        return h('img', {
          key: idx,
          src: im.url,
          alt: im.name || ('Hình minh họa ' + (idx + 1)),
          style: { maxWidth: '100%', maxHeight: '320px', borderRadius: '8px', border: '1px solid var(--border, #e2e8f0)' }
        });
      })
    );
  }

  // Hiển thị đoạn ngữ cảnh dùng chung cho "câu hỏi chùm" — khi câu hỏi này
  // thuộc 1 nhóm câu dùng chung 1 đoạn văn/hình (gốc từ \immini trong file
  // .tex, xem groupPassage/groupImages do resolveQuestionImages gán trong
  // opc-live-data.js). Hiển thị riêng cho TỪNG câu (kể cả khi 2 câu cùng
  // nhóm không đứng cạnh nhau sau khi cá nhân hoá/xáo trộn đề) để học sinh
  // luôn thấy đủ ngữ cảnh cần thiết.
  // THÊM 16/10/2026 — thanh công cụ (🖍️ Tô dữ kiện · 🧮 Máy tính) + vùng tô chữ cho đoạn dữ kiện & đề bài của 1 câu.
  // Dấu tô nhớ theo (phiên làm bài + câu) nên đi câu khác rồi quay lại vẫn còn, làm bài mới thì sạch.
  function studyWrap(session, q, children){
    var T = window.OPC_TOOLS;
    var inner = h.apply(null, [React.Fragment, null].concat(children));
    if(!T) return inner;
    var key = ((session && (session.clientId || session.startedAtIso || session.title)) || '') + '|' + (q.id || String(q.stem || '').slice(0, 60));
    return h(React.Fragment, null,
      h(T.StudyBar, { zoneKey: key }),
      h(T.HighlightZone, { zoneKey: key }, inner));
  }

  // THÊM 16/10/2026 — dòng phụ dưới "Dự báo điểm": khoảng điểm + độ tin cậy, hoặc lý do chưa dự đoán được
  function predictionSub(student){
    var pr = student && student.prediction;
    if(student && student.predicted != null && pr && pr.low != null){
      return 'Khoảng ' + pr.low.toFixed(1).replace('.', ',') + ' – ' + pr.high.toFixed(1).replace('.', ',') + ' · độ tin cậy ' + pr.confidence +
        ' · mục tiêu ' + Number(student.target || 0).toFixed(1).replace('.', ',');
    }
    if(student && student.predicted != null) return 'Dựa trên lịch sử làm bài thật';
    return (pr && pr.reason) ? pr.reason : 'Chưa đủ dữ liệu — hãy làm Bài kiểm tra đầu vào';
  }

  // THÊM 16/10/2026 — bỏ nhãn số câu gốc ("Nội dung câu 4 và 5:") ở đầu đoạn dùng chung — xem prepscholar.js
  function cleanGroupLeadUI(t){
    var E = window.PrepScholarEngine;
    return (E && E.cleanGroupLead) ? E.cleanGroupLead(t) : t;
  }
  function renderGroupPassage(q){
    if(!q || !q.groupPassage) return null;
    return h('div', { className: 'ps-group-passage', style: { background: 'var(--surface-2, #f5f3ff)', border: '1px solid var(--border, #e2e8f0)', borderLeft: '3px solid #6d28d9', borderRadius: '8px', padding: '12px 14px', margin: '10px 0' } },
      h('div', { style: { fontSize: '0.78rem', fontWeight: 700, color: '#6d28d9', marginBottom: '6px' } }, q.ctxFrom != null ? '📎 Dữ kiện từ câu trước:' : '📎 Dùng chung ngữ cảnh sau:'), // SỬA 14/10/2026
      h('div', { style: { fontSize: '0.9rem', lineHeight: 1.6 } }, renderLatexText(cleanGroupLeadUI(q.groupPassage))), // SỬA 16/10/2026 — bỏ nhãn "Nội dung câu 4 và 5:"
      (q.groupImages && q.groupImages.length) ? h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '8px' } },
        q.groupImages.map(function(im, idx){
          return h('img', {
            key: idx,
            src: im.url,
            alt: im.name || ('Hình ' + (idx + 1)),
            style: { maxWidth: '100%', maxHeight: '260px', borderRadius: '8px', border: '1px solid var(--border, #e2e8f0)' }
          });
        })
      ) : null
    );
  }

  // Hiển thị "Bạn đã chọn gì / Đáp án đúng là gì" ở màn xem lại kết quả sau
  // khi nộp bài — THÊM 27/9/2026. scoreExam() trong prepscholar.js đã TÍNH
  // SẴN đầy đủ userChoice/correctKey (Phần I), userStmts (Phần II),
  // userAnswer/correctAnswer (Phần III) cho từng câu trong perQuestionResults,
  // nhưng màn "Phân tích chi tiết từng câu" trước đây chỉ hiện đề bài + lời
  // giải chữ, KHÔNG hiện lại các phương án lẫn phần đối chiếu này — học sinh
  // (và giáo viên xem hộ) không thấy được mình đã chọn gì sai ở đâu, phải tự
  // suy luận lại từ lời giải. Dùng lại đúng dữ liệu đã có sẵn, không cần
  // tính toán thêm gì mới.
  function renderAnswerReview(item, q){
    if(!item || !q) return null;
    if(q.part === 'I'){
      if(!q.options || !q.options.length) return null;
      return h('div', { className: 'ps-choice-list', style: { marginTop: '10px' } },
        q.options.map(function(opt){
          var isCorrect = opt.key === item.correctKey;
          var isUserPick = opt.key === item.userChoice;
          var cls = 'ps-choice-item' + (isCorrect ? ' correct-answer' : (isUserPick ? ' wrong-answer' : ''));
          return h('div', { key: opt.key, className: cls, style: { cursor: 'default' } },
            h('div', { className: 'ps-choice-key' }, opt.key),
            h('div', { style: { flex: 1 } }, renderLatexText(opt.text)),
            isCorrect ? h('span', { style: { fontSize: '0.74rem', fontWeight: 700, color: 'var(--good)', flex: 'none' } }, '✓ Đáp án đúng')
              : (isUserPick ? h('span', { style: { fontSize: '0.74rem', fontWeight: 700, color: 'var(--critical)', flex: 'none' } }, '✗ Bạn đã chọn') : null)
          );
        }),
        (item.userChoice === 'Chưa chọn') ? h('div', { style: { fontSize: '0.78rem', color: 'var(--critical)' } }, '⚠️ Bạn đã bỏ trống câu này.') : null
      );
    }
    if(q.part === 'II'){
      if(!q.statements || !q.statements.length) return null;
      return h('table', { className: 'ps-stmt-table', style: { marginTop: '10px' } },
        h('tbody', null,
          q.statements.map(function(st){
            var userVal = item.userStmts ? item.userStmts[st.key] : undefined;
            var isMatch = userVal === st.isTrue;
            return h('tr', { key: st.key, className: 'ps-stmt-row' },
              h('td', { className: 'ps-stmt-text' },
                h('span', { className: 'ps-stmt-key' }, st.key + ')'),
                renderLatexText(st.text)
              ),
              h('td', { className: 'ps-stmt-actions' },
                h('div', { style: { display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-end' } },
                  h('span', { className: 'ps-stmt-btn ' + (st.isTrue ? 'active-true' : 'active-false') }, 'Đáp án: ' + (st.isTrue ? 'ĐÚNG' : 'SAI')),
                  isMatch ? null : h('span', { className: 'ps-stmt-btn', style: { borderColor: 'var(--critical)', color: 'var(--critical)', background: 'transparent' } },
                    'Bạn chọn: ' + (userVal === undefined ? 'chưa chọn' : (userVal ? 'ĐÚNG' : 'SAI')))
                )
              )
            );
          })
        )
      );
    }
    if(q.part === 'III'){
      var isRight = item.isFullCorrect;
      return h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px', fontSize: '0.85rem' } },
        h('span', { style: { padding: '6px 12px', borderRadius: '8px', background: 'color-mix(in srgb, var(--good) 14%, var(--surface))', color: 'var(--good)', fontWeight: 700 } },
          'Đáp án đúng: ' + String(item.correctAnswer).replace('.', ',') + (item.unit ? ' ' + item.unit : '')),
        h('span', { style: { padding: '6px 12px', borderRadius: '8px', fontWeight: 700, background: isRight ? 'color-mix(in srgb, var(--good) 14%, var(--surface))' : 'color-mix(in srgb, var(--critical) 12%, var(--surface))', color: isRight ? 'var(--good)' : 'var(--critical)' } },
          'Bạn trả lời: ' + (item.userAnswer === undefined || item.userAnswer === '' ? 'chưa trả lời' : item.userAnswer + (item.unit ? ' ' + item.unit : '')))
      );
    }
    return null;
  }

  // ===== Radar năng lực 5 chiều (SVG thuần, không thư viện ngoài) =====
  // 5 chiều SUY RA TỰ ĐỘNG từ dữ liệu làm bài thật (computeRadar5 trong
  // prepscholar.js) — KHÔNG phải nhãn giáo viên gắn thủ công. "Mặt bằng
  // chung OPC" (peerRadar5) là trung bình cộng THẬT của các bạn học cùng
  // hệ thống (loadPeerRadar5 trong opc-live-data.js), KHÔNG PHẢI chuẩn
  // quốc gia — luôn ghi rõ "OPC" để không gây hiểu nhầm là số liệu Bộ GD&ĐT.
  var RADAR_DIMS = [
    { key: 'lyThuyet', label: 'Lý thuyết' },
    { key: 'tinhNhanh', label: 'Tính nhanh' },
    { key: 'doThi', label: 'Đồ thị' },
    { key: 'neBayTF', label: 'Né bẫy TF' },
    { key: 'vdc', label: 'VDC' }
  ];
  function renderRadarChart(studentRadar5, peerRadar5){
    var size = 280, center = size / 2, maxR = 92;
    var hasAnyStudent = RADAR_DIMS.some(function(d){ return studentRadar5 && studentRadar5[d.key] != null; });

    function angleOf(idx){ return (-90 + idx * (360 / RADAR_DIMS.length)) * Math.PI / 180; }
    function pointFor(idx, valuePct){
      var a = angleOf(idx);
      var r = maxR * (Math.max(0, Math.min(100, valuePct)) / 100);
      return { x: center + r * Math.cos(a), y: center + r * Math.sin(a) };
    }

    var gridPolys = [20, 40, 60, 80, 100].map(function(lvl){
      var pts = RADAR_DIMS.map(function(d, idx){ var p = pointFor(idx, lvl); return p.x + ',' + p.y; }).join(' ');
      return h('polygon', { key: 'grid' + lvl, points: pts, fill: 'none', stroke: 'var(--line)', strokeWidth: 1, opacity: lvl === 100 ? 0.7 : 0.35 });
    });
    var axisLines = RADAR_DIMS.map(function(d, idx){
      var end = pointFor(idx, 100);
      return h('line', { key: 'axis' + idx, x1: center, y1: center, x2: end.x, y2: end.y, stroke: 'var(--line)', strokeWidth: 1 });
    });

    function seriesPolygon(data, colorVar, dashed, keyName){
      var pts = RADAR_DIMS.map(function(d, idx){
        var v = (data && data[d.key] != null) ? data[d.key] : 0;
        var p = pointFor(idx, v);
        return p.x + ',' + p.y;
      }).join(' ');
      return h('polygon', {
        key: keyName, points: pts,
        fill: dashed ? 'none' : 'color-mix(in srgb, ' + colorVar + ' 22%, transparent)',
        stroke: colorVar, strokeWidth: 2, strokeDasharray: dashed ? '5,4' : 'none'
      });
    }
    var peerPoly = peerRadar5 ? seriesPolygon(peerRadar5, 'var(--muted)', true, 'peer-poly') : null;
    var studentPoly = hasAnyStudent ? seriesPolygon(studentRadar5, 'var(--accent-strong)', false, 'student-poly') : null;

    var labels = RADAR_DIMS.map(function(d, idx){
      var a = angleOf(idx);
      var lp = { x: center + (maxR + 30) * Math.cos(a), y: center + (maxR + 26) * Math.sin(a) };
      var anchor = Math.abs(lp.x - center) < 6 ? 'middle' : (lp.x > center ? 'start' : 'end');
      var val = studentRadar5 && studentRadar5[d.key];
      return h('text', { key: 'label' + idx, x: lp.x, y: lp.y, fontSize: 11, fontWeight: 600, fill: 'var(--ink-2)', textAnchor: anchor },
        d.label + (val != null ? ' (' + val + '%)' : ''));
    });

    return h('div', { className: 'ps-radar-wrap' },
      h('svg', { viewBox: '0 0 ' + size + ' ' + size, width: '100%', style: { maxWidth: '320px', display: 'block', margin: '0 auto' } },
        gridPolys, axisLines, peerPoly, studentPoly, labels
      ),
      h('div', { className: 'ps-radar-legend' },
        h('span', { className: 'ps-radar-legend-item' }, h('i', { className: 'ps-radar-swatch', style: { background: 'var(--accent-strong)' } }), 'Học sinh'),
        peerRadar5
          ? h('span', { className: 'ps-radar-legend-item' }, h('i', { className: 'ps-radar-swatch dashed', style: { borderColor: 'var(--muted)' } }), 'Mặt bằng chung FaradayAI (' + peerRadar5.sampleSize + ' bạn)')
          : h('span', { className: 'ps-radar-legend-item muted' }, 'Chưa đủ học sinh khác để so sánh')
      ),
      !hasAnyStudent ? h('p', { className: 'ps-radar-empty-note' }, 'Chưa có chiều nào đủ dữ liệu thật — làm thêm bài kiểm tra đầu vào/luyện tập để Radar hiện số liệu của em.') : null
    );
  }

  // ===== THÊM 29/10/2026 — GỢI MỞ SOCRATIC khi em dừng quá lâu ở một câu (CHỈ luyện thích ứng + luyện trọng tâm) =====
  // Sau một lúc em chưa làm xong câu (mặc định 75 giây câu phần I, 120 giây phần II/III; câu khó M3 ×1,4; M4 ×1,8) hiện lời mời
  // "thầy gợi mở nhé?". Em đồng ý mới gọi /api/ai-socratic — AI chỉ đặt câu hỏi dẫn dắt, KHÔNG nêu đáp án (server còn lọc lại).
  // Đặt window.OPC_SOCRATIC_IDLE_SEC = số giây để chỉnh/thử nhanh. Số lượt gợi ý của từng câu được ghi vào bài làm (trường hints).
  var socCssDone = false;
  function ensureSocraticCss(){
    if(socCssDone || !document || !document.head) return; socCssDone = true;
    var s = document.createElement('style'); s.id = 'ps-socratic-css';
    s.textContent = [
      '.ps-soc{margin:12px 0;border:1px solid var(--accent,#c9a25f);border-left-width:4px;border-radius:10px;padding:10px 12px;background:rgba(201,162,95,.08);font-size:.92rem;}',
      '.ps-soc-head{display:flex;align-items:center;gap:8px;font-weight:800;margin-bottom:6px;} .ps-soc-head span.sp{flex:1;}',
      '.ps-soc-msgs{display:flex;flex-direction:column;gap:6px;margin:6px 0;}',
      '.ps-soc-msg{padding:7px 10px;border-radius:10px;line-height:1.5;max-width:92%;} .ps-soc-msg.ai{background:rgba(96,165,250,.12);align-self:flex-start;} .ps-soc-msg.student{background:rgba(52,211,153,.14);align-self:flex-end;}',
      '.ps-soc-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;} .ps-soc-row input{flex:1;min-width:140px;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#d1d5db);font:inherit;}',
      '.ps-soc-note{font-size:.78rem;color:var(--muted,#6b7280);margin-top:4px;}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function socraticIdleMs(q){
    if(window.OPC_SOCRATIC_IDLE_SEC != null && isFinite(Number(window.OPC_SOCRATIC_IDLE_SEC))) return Number(window.OPC_SOCRATIC_IDLE_SEC) * 1000;
    var base = q.part === 'I' ? 75 : 120, f = q.level === 'M4' ? 1.8 : (q.level === 'M3' ? 1.4 : 1);
    return Math.round(base * f * 1000);
  }
  function answerSummary(q, ans){
    if(ans == null || ans === '' || ans === 'Chưa chọn') return '';
    if(typeof ans === 'object') return Object.keys(ans).map(function(k){ return k + ': ' + (ans[k] ? 'Đúng' : 'Sai'); }).join(', ');
    return String(ans);
  }
  var SOC_MAX_TURNS = 6;
  function SocraticCoach(props){
    var q = props.q, show = !!props.show;
    var s1 = React.useState(false), idle = s1[0], setIdle = s1[1];
    var s2 = React.useState(false), open = s2[0], setOpen = s2[1];
    var s3 = React.useState([]), msgs = s3[0], setMsgs = s3[1];
    var s4 = React.useState(''), input = s4[0], setInput = s4[1];
    var s5 = React.useState(false), busy = s5[0], setBusy = s5[1];
    var s6 = React.useState(''), err = s6[0], setErr = s6[1];
    var timerRef = React.useRef(0);
    var qid = q ? q.id : '';
    React.useEffect(function(){
      ensureSocraticCss();
      setIdle(false); setOpen(false); setMsgs([]); setInput(''); setBusy(false); setErr('');
      clearTimeout(timerRef.current);
      // SỬA 14/11/2026 — props.idleMs (tuỳ chọn): Luyện tập thích ứng truyền 1,5× THỜI GIAN CHUẨN của câu
      var idleMs = (props.idleMs > 0 && window.OPC_SOCRATIC_IDLE_SEC == null) ? props.idleMs : socraticIdleMs(q);
      if(show && q) timerRef.current = setTimeout(function(){ setIdle(true); }, idleMs);
      return function(){ clearTimeout(timerRef.current); };
    }, [qid, show]);
    if(!q || !show || !idle) return null;
    var nAi = msgs.filter(function(m){ return m.role === 'ai'; }).length;
    function ask(text){
      if(busy) return;
      var next = msgs.slice(); if(text) next.push({ role: 'student', text: text });
      var turn = nAi + 1;
      setMsgs(next); setInput(''); setBusy(true); setErr(''); setOpen(true);
      var body = { turn: turn, history: next.slice(-8), studentAnswer: answerSummary(q, props.answer), q: {
        part: q.part, level: q.level, topic: q.topicName, sub: q.subtopic, stem: q.stem,
        passage: q.groupPassage ? cleanGroupLeadUI(q.groupPassage) : '',
        options: q.part === 'I' ? (q.options || []).map(function(o){ return { key: o.key, text: o.text }; }) : undefined,
        statements: q.part === 'II' ? (q.statements || []).map(function(o){ return { key: o.key, text: o.text, isTrue: !!o.isTrue }; }) : undefined,
        unit: q.unit || '', correctKey: q.correctKey || null, correctAnswer: q.correctAnswer != null ? q.correctAnswer : null,
        tolerance: q.tolerance != null ? q.tolerance : null, solution: q.loiGiai || ''
      } };
      aiPost('/api/ai-socratic', body)   // SỬA 2/12/2026 — kèm vé đăng nhập
        .then(function(r){ return r.json().then(function(j){ if(!r.ok) throw new Error(j.error || 'Lỗi'); return j; }); })
        .then(function(j){ setMsgs(next.concat([{ role: 'ai', text: j.reply }])); setBusy(false); if(props.onUse) props.onUse(q.id, turn); })
        .catch(function(e){ setBusy(false); setErr(e.message || 'Chưa gợi ý được — thử lại nhé.'); });
    }
    if(!open){
      return h('div', { className: 'ps-soc', role: 'status' },
        h('div', { className: 'ps-soc-head' }, '🦉 Em dừng ở câu này khá lâu rồi'),
        h('div', null, 'Thầy có thể gợi mở từng bước để em tự tìm ra hướng giải — thầy sẽ không nói đáp án. Em muốn thử không?'),
        h('div', { className: 'ps-soc-row' },
          h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ ask(''); } }, '💡 Gợi mở giúp em'),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ setIdle(false); clearTimeout(timerRef.current); timerRef.current = setTimeout(function(){ setIdle(true); }, 60000); } }, 'Em tự làm tiếp')));
    }
    return h('div', { className: 'ps-soc' },
      h('div', { className: 'ps-soc-head' }, '🦉 Thầy gợi mở', h('span', { className: 'sp' }), h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.74rem', padding: '3px 8px' }, onClick: function(){ setOpen(false); setIdle(false); clearTimeout(timerRef.current); timerRef.current = setTimeout(function(){ setIdle(true); }, 60000); } }, 'Thu gọn')),
      h('div', { className: 'ps-soc-msgs', 'aria-live': 'polite' },
        msgs.map(function(m, i){ return h('div', { key: i, className: 'ps-soc-msg ' + m.role }, m.role === 'ai' ? renderLatexText(m.text) : m.text); }),
        busy ? h('div', { className: 'ps-soc-msg ai' }, '… thầy đang nghĩ câu hỏi gợi mở cho em') : null),
      err ? h('div', { className: 'ps-soc-note', style: { color: 'var(--critical,#dc2626)' } }, '⚠ ' + err + ' ', h('button', { type: 'button', className: 'sm-link-btn', onClick: function(){ ask(''); } }, 'Thử lại')) : null,
      nAi >= SOC_MAX_TURNS
        ? h('div', { className: 'ps-soc-note' }, 'Thầy đã gợi ý khá nhiều rồi. Em chọn/nhập đáp án rồi bấm Chấm để xem lời giải chi tiết nhé.')
        : h('div', { className: 'ps-soc-row' },
            h('input', { type: 'text', value: input, placeholder: 'Em nghĩ thế nào? (không bắt buộc)', disabled: busy, onChange: function(e){ setInput(e.target.value); }, onKeyDown: function(e){ if(e.key === 'Enter' && input.trim()) ask(input.trim()); } }),
            h('button', { type: 'button', className: 'btn btn-primary', disabled: busy || !input.trim(), onClick: function(){ ask(input.trim()); } }, 'Gửi'),
            h('button', { type: 'button', className: 'btn btn-secondary', disabled: busy || !nAi, onClick: function(){ ask(''); } }, '💡 Gợi ý thêm')),
      h('div', { className: 'ps-soc-note' }, 'Thầy chỉ gợi mở, không nêu đáp án. Lượt gợi ý được ghi lại để thầy biết câu nào em hay vướng.'));
  }

  function PrepScholarApp(){
    // Lưới an toàn: nếu vì lý do gì đó (mạng chậm, script bị chặn...) KaTeX
    // chưa sẵn sàng ngay lần render đầu, tự động re-render lại khi nó đã load
    // xong để công thức LaTeX luôn hiển thị đẹp thay vì mắc kẹt ở dạng thô.
    var katexReadyState = React.useState(function(){ return !!window.katex; });
    var katexReady = katexReadyState[0];
    var setKatexReady = katexReadyState[1];
    React.useEffect(function(){
      if(katexReady) return;
      var tries = 0;
      var timer = setInterval(function(){
        tries++;
        if(window.katex){ setKatexReady(true); clearInterval(timer); }
        else if(tries > 100){ clearInterval(timer); } // ~20s, bỏ cuộc nếu KaTeX không load được
      }, 200);
      return function(){ clearInterval(timer); };
    }, [katexReady]);

    // ================= Đăng nhập học sinh + ngân hàng đề thật =================
    // window.OPC_LIVE được nạp bởi opc-live-data.js — một <script type="module">
    // nên LUÔN chạy sau các script thường (kể cả file này); do đó dò/poll
    // thay vì giả định nó có sẵn ngay, giống cách xử lý katexReady ở trên.
    var liveReadyState = React.useState(function(){ return !!window.OPC_LIVE; });
    var liveReady = liveReadyState[0];
    var setLiveReady = liveReadyState[1];
    // Giai đoạn thật hoàn toàn: không còn lối thoát sang dữ liệu minh hoạ nếu
    // kết nối Firestore không nạp được — báo lỗi rõ ràng thay vì im lặng.
    var liveFailedState = React.useState(false);
    var liveFailed = liveFailedState[0];
    var setLiveFailed = liveFailedState[1];
    React.useEffect(function(){
      if(liveReady) return;
      function onReady(){ setLiveReady(true); }
      window.addEventListener('opc-live-ready', onReady);
      var tries = 0;
      var timer = setInterval(function(){
        tries++;
        if(window.OPC_LIVE){ setLiveReady(true); clearInterval(timer); }
        else if(tries > 100){ clearInterval(timer); setLiveFailed(true); } // ~20s, báo lỗi kết nối
      }, 200);
      return function(){ window.removeEventListener('opc-live-ready', onReady); clearInterval(timer); };
    }, [liveReady]);

    // authState: 'checking' (đang dò phiên đăng nhập cũ) | 'form' (chưa đăng
    // nhập, hiện form) | 'in' (đã vào — có thể là tài khoản thật hoặc học thử)
    var authStateState = React.useState('checking');
    var authState = authStateState[0];
    var setAuthState = authStateState[1];
    var loginUserState = React.useState(''); var loginUser = loginUserState[0], setLoginUser = loginUserState[1];
    var loginPassState = React.useState(''); var loginPass = loginPassState[0], setLoginPass = loginPassState[1];
    var loginErrState = React.useState(''); var loginErr = loginErrState[0], setLoginErr = loginErrState[1];
    var loginPayState = React.useState(''); var loginPayUrl = loginPayState[0], setLoginPayUrl = loginPayState[1]; // THÊM 26/11/2026 — tài khoản khoá: link thanh toán
    var loginBusyState = React.useState(false); var loginBusy = loginBusyState[0], setLoginBusy = loginBusyState[1];
    // authed: THÊM 25/9/2026 — true khi đã có phiên Firebase Auth thật (đăng
    // nhập thành công hoặc khôi phục phiên cũ), dùng để trì hoãn việc tải
    // ngân hàng đề/"Mặt bằng chung" tới ĐÚNG lúc có quyền đọc (xem
    // firestore.rules — 2 collection này không còn đọc công khai được nữa).
    var authedState = React.useState(false); var authed = authedState[0], setAuthed = authedState[1];

    var studentState = React.useState(null);
    var student = studentState[0];
    var setStudent = studentState[1];

    // Sau khi có hồ sơ học sinh thật (đăng nhập hoặc khôi phục phiên cũ): vào
    // ngay với số liệu mặc định, rồi tải lịch sử luyện tập thật (nếu có) để
    // tính lại mastery/điểm dự đoán/Sổ tay câu sai từ dữ liệu thật — CHỖ CẮM
    // DỮ LIỆU THẬT đã hoạt động (xem computeStudentStatsFromAttempts trong
    // prepscholar.js).
    // Đẩy số liệu học tập thật (mastery/điểm dự đoán/sổ câu sai) vừa tính lại
    // lên collection "student_stats" để trang admin (Giám sát thích ứng) đọc
    // được ngay — xem OPC_LIVE.saveStudentStats trong opc-live-data.js và
    // OPC.studentStats trong admin.html. Không chặn UI: lỗi mạng chỉ log ra
    // console, học sinh vẫn thấy số liệu của mình bình thường.
    function syncStudentStats(studentId, stats){
      if(!studentId || !window.OPC_LIVE || !window.OPC_LIVE.saveStudentStats) return;
      var payload = {};
      if(stats.mastery) payload.mastery = stats.mastery;
      // SỬA 16/10/2026 — luôn ghi (kể cả null) để admin không giữ số dự đoán cũ; kèm khoảng điểm + độ tin cậy + gợi ý
      if(stats.prediction){
        payload.predicted = stats.predicted != null ? stats.predicted : null;
        payload.prediction = window.PrepScholarEngine.compactPrediction(stats.prediction);
      } else if(stats.predicted != null) payload.predicted = stats.predicted;
      if(stats.nanoMastery) payload.nanoMastery = stats.nanoMastery;
      if(stats.mistakeLog) payload.mistakeCount = stats.mistakeLog.length;
      if(stats.mistakeTotal != null) payload.mistakeTotal = stats.mistakeTotal; // THÊM 29/9/2026 — tổng thật, không bị cắt 15
      // radar5/levelXp: đẩy lên để (1) trang admin có thể xem thêm nếu cần,
      // và (2) mọi học sinh ĐÃ ĐĂNG NHẬP khác đọc được (student_stats yêu
      // cầu Auth thật từ 25/9/2026, không còn công khai) để tính đường
      // "Mặt bằng chung" trên Radar — xem OPC_LIVE.loadPeerRadar5.
      if(stats.radar5) payload.radar5 = stats.radar5;
      if(stats.levelXp) payload.levelXp = stats.levelXp;
      if(stats.currentChuDe) payload.currentChuDe = stats.currentChuDe;
      // completedExamsCount/averageScore/highestScore: THÊM 23/9/2026 — để
      // trang admin (Danh sách học sinh) hiển thị đúng số đề đã làm/điểm TB/
      // điểm cao nhất THẬT (xem calculateStudentKPIs trong admin.html).
      if(stats.completedExamsCount != null) payload.completedExamsCount = stats.completedExamsCount;
      if(stats.averageScore != null) payload.averageScore = stats.averageScore;
      if(stats.highestScore != null) payload.highestScore = stats.highestScore;
      // assignedExamsCount/assignedExamsCompletedCount: THÊM 23/9/2026 — để
      // cột "Hoàn thành" trên trang admin phản ánh đúng tiến độ làm ĐỀ ĐƯỢC
      // GIAO (qua tính năng "Giao đề cá nhân hóa"), không phải mục tiêu bịa.
      if(stats.assignedExamsTotal != null) payload.assignedExamsCount = stats.assignedExamsTotal;
      if(stats.assignedExamsCompleted != null) payload.assignedExamsCompletedCount = stats.assignedExamsCompleted;
      // recentTrend/recentAvgScore/priorAvgScore: THÊM 24/9/2026 — nguồn dữ
      // liệu cho banner "Cảnh báo tự động" trên trang admin (StudentsPanel),
      // để giáo viên biết ngay học sinh nào đang tụt điểm gần đây mà không
      // cần tự rà từng dòng.
      if(stats.recentTrend != null) payload.recentTrend = stats.recentTrend;
      if(stats.recentAvgScore != null) payload.recentAvgScore = stats.recentAvgScore;
      if(stats.priorAvgScore != null) payload.priorAvgScore = stats.priorAvgScore;
      window.OPC_LIVE.saveStudentStats(studentId, payload).catch(function(err){
        console.error('Lỗi lưu số liệu học tập (student_stats):', err);
      });
    }

    function hydrateAndEnter(real){
      var appStu = toAppStudent(real);
      setStudent(appStu);
      setAuthState('in');
      setAuthed(true); // đã có phiên Firebase Auth thật — cho phép tải ngân hàng đề/Mặt bằng chung
      // SỬA 25/9/2026 — báo cho index.html (bên ngoài React) biết học sinh đã
      // đăng nhập, để ẨN toàn bộ trang giới thiệu công khai (hero, tính năng,
      // minh hoạ, bảng giá, đăng ký...) và chỉ còn lại đúng khu vực luyện thi
      // — trước đây 2 đằng "trộn chung" trên cùng 1 trang dài, cuộn lên/xuống
      // đều vẫn thấy trang chủ marketing lẫn với phần luyện tập thật.
      if(typeof window.dispatchEvent === 'function'){
        window.OPC_CURRENT_STUDENT = { id: real.id, name: real.name || '', lop: real.lop || '', specialAccess: Array.isArray(real.specialAccess) ? real.specialAccess : [] }; window.dispatchEvent(new CustomEvent('opc-student-auth', { detail: { loggedIn: true, student: window.OPC_CURRENT_STUDENT } })); // SỬA 23/10/2026 — kèm em nào (student-extras.js)
      }
      setMistakeLog([]); // học sinh thật bắt đầu từ sổ tay trống, không dùng seed minh hoạ
      setAssignedExams([]);
      if(!window.OPC_LIVE) return;
      // Tải SONG SONG lịch sử làm bài + đề được giao, rồi xử lý CÙNG LÚC khi
      // cả hai đã xong — cần cả 2 để tính đúng "Hoàn thành X/Y đề được giao"
      // (so khớp assignedExamId của từng lượt làm bài với danh sách đề được
      // giao) trước khi đẩy lên student_stats cho trang admin đọc.
      // THÊM 1/10/2026: lưu nốt các bài còn tồn trên máy này (lần nộp trước lưu thất bại) rồi mới tải lịch sử,
      // để lịch sử + student_stats (admin đọc) tính luôn cả những bài đó.
      var flushP = (window.OPC_LIVE.flushPendingAttempts ? window.OPC_LIVE.flushPendingAttempts(real.id) : Promise.resolve(0)).catch(function(){ return 0; });
      var loadAttemptsP = flushP.then(function(){ return window.OPC_LIVE.loadAttempts ? window.OPC_LIVE.loadAttempts(real.id) : []; });
      var loadAssignedP = window.OPC_LIVE.loadAssignedExams ? window.OPC_LIVE.loadAssignedExams(real.id) : Promise.resolve([]);
      Promise.all([loadAttemptsP, loadAssignedP]).then(function(results){
        var attempts = results[0] || [];
        var assigned = results[1] || [];
        setAssignedExams(assigned);
        setAttempts(attempts);
        if(!attempts.length) return;
        var stats = window.PrepScholarEngine.computeStudentStatsFromAttempts(attempts, appStu.khoi);
        setStudent(function(prev){
          if(!prev || prev.id !== appStu.id) return prev; // đã đăng xuất/đổi tài khoản trong lúc đang tải
          return Object.assign({}, prev, {
            mastery: Object.assign({}, prev.mastery, stats.mastery),
            predicted: stats.predicted, // SỬA 16/10/2026 — null = chưa đủ dữ liệu (không giữ số cũ)
            prediction: stats.prediction || null,
            nanoMastery: stats.nanoMastery,
            radar5: stats.radar5 || prev.radar5,
            levelXp: stats.levelXp || prev.levelXp,
            currentChuDe: stats.currentChuDe || prev.currentChuDe
          });
        });
        var withQ = stats.mistakeLog.map(function(m){
          return Object.assign({}, m, { question: window.PrepScholarEngine.QUESTION_BANK.filter(function(q){ return q.id === m.qId; })[0] });
        });
        setMistakeLog(withQ);
        stats.assignedExamsTotal = assigned.length;
        stats.assignedExamsCompleted = assigned.filter(function(ae){
          return attempts.some(function(a){ return a.assignedExamId === ae.id; });
        }).length;
        syncStudentStats(real.id, stats);
      });
    }

    // Khi OPC_LIVE sẵn sàng: thử khôi phục phiên đăng nhập cũ (sessionStorage);
    // nếu không có, hiện form đăng nhập thay vì tự vào bằng dữ liệu mẫu.
    React.useEffect(function(){
      if(!liveReady) return;
      var cancelled = false;
      window.OPC_LIVE.resumeSession().then(function(real){
        if(cancelled) return;
        if(real){ hydrateAndEnter(real); }
        else { setAuthState('form'); }
      }).catch(function(){ if(!cancelled) setAuthState('form'); });
      return function(){ cancelled = true; };
    }, [liveReady]);

    // Nạp ngân hàng đề thật — SỬA 25/9/2026: giờ CHỜ có phiên đăng nhập thật
    // (authed) mới tải, vì firestore.rules không còn cho đọc "de_thi" công
    // khai nữa (phải đăng nhập — xem opc-live-data.js). Giai đoạn thật hoàn
    // toàn: không còn ngân hàng minh hoạ để rơi vào — QUESTION_BANK bắt đầu
    // trống, học sinh vào xong sẽ thấy banner "Đang tải ngân hàng đề thật…"
    // trong lúc chờ (thường rất nhanh, ngay sau khi đăng nhập).
    var bankVersionState = React.useState(0); var bankVersion = bankVersionState[0], setBankVersion = bankVersionState[1];
    var bankLiveState = React.useState(false); var bankIsLive = bankLiveState[0], setBankIsLive = bankLiveState[1];
    // SỬA 2/10/2026 — TỰ THỬ LẠI khi tải ngân hàng đề lỗi: trước đây chỉ tải 1 lần,
    // nếu lỗi thoáng qua (token đăng nhập chưa kịp gắn vào Firestore, mạng chập
    // chờn) thì banner treo mãi, học sinh phải Ctrl+Shift+R. Nay thử lại tối đa
    // 4 lần (cách 1,5s / 3s / 6s) rồi hiện nút "Tải lại"; bankReloadTick tăng
    // khi học sinh bấm nút để chạy lại cả chuỗi.
    var bankFailState = React.useState(false); var bankFailed = bankFailState[0], setBankFailed = bankFailState[1];
    var bankTickState = React.useState(0); var bankReloadTick = bankTickState[0], setBankReloadTick = bankTickState[1];
    // THÊM 16/11/2026 — bankEmpty: đã tải xong nhưng ngân hàng thật sự trống (khác với "đang tải" / "lỗi mạng").
    // pendingAdaptive: em bấm Luyện tập thích ứng khi dữ liệu CHƯA tải xong (hay gặp trên điện thoại mạng yếu) →
    // ghi nhớ lại, tự bắt đầu bài ngay khi tải xong thay vì báo nhầm "ngân hàng đề chưa có đủ câu".
    var bankEmptyState = React.useState(false); var bankEmpty = bankEmptyState[0], setBankEmpty = bankEmptyState[1];
    var pendingAdaptiveState = React.useState(null); var pendingAdaptive = pendingAdaptiveState[0], setPendingAdaptive = pendingAdaptiveState[1];
    React.useEffect(function(){
      if(!liveReady || !authed) return;
      var cancelled = false;
      var delays = [1500, 3000, 6000];
      var bankKhoi = (student && student.khoi) || 12; // THÊM 19/11/2026 — khối của học sinh đang đăng nhập
      setBankFailed(false);
      setBankEmpty(false);
      // THÊM 18/11/2026 — dùng NGAY ngân hàng đã lưu trên máy từ lần trước (nếu có), không phải chờ tải hết.
      // Bản mới từ máy chủ vẫn tải song song bên dưới và thay vào khi xong. hasCache: nếu tải mới lỗi thì
      // vẫn dùng bản trên máy, không hiện banner lỗi.
      var hasCache = false, gotFresh = false;
      if(window.OPC_LIVE.loadCachedQuestionBank){
        window.OPC_LIVE.loadCachedQuestionBank(bankKhoi).then(function(list){
          if(cancelled || gotFresh || !list || !list.length) return;
          hasCache = true;
          window.PrepScholarEngine.replaceQuestionBank(list);
          setBankIsLive(true);
          setBankVersion(function(v){ return v + 1; });
        });
      }
      // THÊM 5/10/2026 — nạp nano-point thầy tự thêm (settings/nanoExtra) TRƯỚC khi dựng bản đồ/ngân hàng,
      // để tên nano-point mới hiện đúng ngay lần vào đầu tiên. Chỉ làm 1 lần mỗi lượt chạy hiệu ứng này.
      function attempt(n){
        var pre = (n === 0 && window.OPC_LIVE.loadNanoExtra) ? window.OPC_LIVE.loadNanoExtra() : Promise.resolve();
        Promise.resolve(pre).then(function(){ return window.OPC_LIVE.loadRealQuestionBank(bankKhoi); }).then(function(list){ // SỬA 19/11/2026 — chỉ đề đúng khối
          if(cancelled) return;
          if(list && list.length){
            gotFresh = true; // THÊM 18/11/2026
            window.PrepScholarEngine.replaceQuestionBank(list);
            setBankIsLive(true);
            setBankFailed(false);
            setBankVersion(function(v){ return v + 1; });
            return;
          }
          var err = window.OPC_LIVE.getLastBankError && window.OPC_LIVE.getLastBankError();
          if(!err){ setBankEmpty(true); return; } // ngân hàng thật sự trống (chưa nạp đề) — không phải lỗi
          if(n < delays.length){ setTimeout(function(){ if(!cancelled) attempt(n + 1); }, delays[n]); }
          else if(!hasCache){ setBankFailed(true); } // SỬA 18/11/2026 — đã có bản trên máy thì không báo lỗi
        });
      }
      attempt(0);
      return function(){ cancelled = true; };
    }, [liveReady, authed, bankReloadTick, (student && student.khoi) || 12]); // SỬA 19/11/2026 — đổi khối thì tải lại

    // THÊM 28/9/2026 — KHOÁ/MỞ CHƯƠNG THEO HỌC SINH. Đọc cấu hình lớp
    // (settings/curriculum) sau khi đăng nhập, gộp với unlockedChapters riêng
    // của em này (curriculum.js -> getUnlockedChapters), rồi báo cho engine
    // lọc lại QUESTION_BANK — mọi chức năng sinh đề chỉ còn thấy câu thuộc
    // chương đã mở. Trước khi tải xong cấu hình: [] (chưa mở gì) để không
    // lộ câu chương khoá trong lúc chờ.
    var curriculumState = React.useState({ loaded: false, data: null });
    var curriculum = curriculumState[0], setCurriculum = curriculumState[1];
    React.useEffect(function(){
      if(!liveReady || !authed || !window.OPC_LIVE) return;
      if(!window.OPC_LIVE.loadCurriculum){ setCurriculum({ loaded: true, data: null }); return; }
      var cancelled = false;
      window.OPC_LIVE.loadCurriculum().then(function(data){
        if(!cancelled) setCurriculum({ loaded: true, data: data });
      });
      return function(){ cancelled = true; };
    }, [liveReady, authed]);
    var unlockedChapters = (curriculum.loaded && student && window.OPC_CURRICULUM)
      ? window.OPC_CURRICULUM.getUnlockedChapters({ unlockedChapters: student.unlockedChapters, khoi: student.khoi }, curriculum.data)
      : [];
    var unlockedKey = unlockedChapters.join(',');
    // THÊM 28/10/2026 — bài đang khoá (riêng em hoặc mặc định lớp) + đề đang khoá trong ngân hàng
    var lockedLessons = (curriculum.loaded && student && window.OPC_CURRICULUM)
      ? window.OPC_CURRICULUM.getLockedLessons({ lockedLessons: student.lockedLessons }, curriculum.data)
      : [];
    var lockedExams = (curriculum.loaded && window.OPC_CURRICULUM)
      ? window.OPC_CURRICULUM.getLockedExams(curriculum.data)
      : [];
    var accessKey = unlockedKey + '|' + lockedLessons.join(',') + '|' + lockedExams.join(',');
    var hasAllChapters = !!window.OPC_CURRICULUM && window.OPC_CURRICULUM.hasAllChapters(unlockedChapters, student && student.khoi);
    React.useEffect(function(){
      if(!window.PrepScholarEngine.setUnlockedChapters) return;
      // SỬA 28/10/2026 — đặt luật khoá bài/đề TRƯỚC, rồi mới lọc theo chương (mỗi hàm đều lọc lại ngân hàng)
      if(window.PrepScholarEngine.setAccessRules) window.PrepScholarEngine.setAccessRules({ lockedLessons: lockedLessons, lockedExams: lockedExams });
      window.PrepScholarEngine.setUnlockedChapters(unlockedChapters);
      setBankVersion(function(v){ return v + 1; });
    }, [accessKey]);
    function chapterNamesText(list){
      if(!window.OPC_CURRICULUM || !list.length) return 'chưa có chương nào';
      return list.map(function(n){ var c = window.OPC_CURRICULUM.getChapter(n); return 'Chương ' + n + (c ? ' (' + c.name + ')' : ''); }).join(', ');
    }

    // "Mặt bằng chung FaradayAI" cho Radar 5 chiều — trung bình cộng radar5 THẬT
    // của mọi học sinh đã có số liệu (đọc 1 lần collection student_stats —
    // SỬA 25/9/2026: giờ cần đã đăng nhập mới đọc được, không còn công khai
    // — xem loadPeerRadar5 trong opc-live-data.js). null nếu chưa đủ dữ liệu
    // (hệ thống còn quá ít học sinh đã luyện tập) — Radar khi đó chỉ vẽ đa
    // giác của riêng học sinh, không vẽ đường so sánh giả.
    var peerRadar5State = React.useState(null);
    var peerRadar5 = peerRadar5State[0];
    var setPeerRadar5 = peerRadar5State[1];
    React.useEffect(function(){
      if(!liveReady || !authed || !window.OPC_LIVE || !window.OPC_LIVE.loadPeerRadar5) return;
      var cancelled = false;
      window.OPC_LIVE.loadPeerRadar5().then(function(avg){
        if(!cancelled && avg) setPeerRadar5(avg);
      });
      return function(){ cancelled = true; };
    }, [liveReady, authed]);

    function handleLoginSubmit(e){
      if(e && e.preventDefault) e.preventDefault();
      if(!window.OPC_LIVE) return;
      setLoginBusy(true); setLoginErr(''); setLoginPayUrl('');
      window.OPC_LIVE.loginStudent(loginUser, loginPass).then(function(res){
        setLoginBusy(false);
        if(res && res.ok){
          hydrateAndEnter(res.student);
        } else {
          setLoginErr((res && res.error) || 'Đăng nhập thất bại.');
          if(res && res.locked && res.payUrl) setLoginPayUrl(res.payUrl);
        }
      }).catch(function(){ setLoginBusy(false); setLoginErr('Lỗi kết nối — thử lại.'); });
    }

    function handleLogout(){
      if(window.OPC_LIVE) window.OPC_LIVE.logoutStudent();
      setStudent(null);
      setAuthState('form');
      setAuthed(false); // đăng nhập lại sẽ tải lại ngân hàng đề/Mặt bằng chung qua hydrateAndEnter
      // Thoát "chế độ luyện thi" trên index.html — hiện lại trang giới thiệu
      // công khai bình thường (xem ghi chú ở hydrateAndEnter).
      if(typeof window.dispatchEvent === 'function'){
        window.OPC_CURRENT_STUDENT = null; window.dispatchEvent(new CustomEvent('opc-student-auth', { detail: { loggedIn: false } }));
      }
    }

    var tabState = React.useState('home'); // home | map | drill | exam | mistakes
    var tab = tabState[0];
    var setTab = tabState[1];

    // ===== THÊM 30/9/2026 — MỤC LUYỆN ĐỀ HSG TỈNH/TP & ĐỘI TUYỂN OLYMPIC =====
    // Ngân hàng RIÊNG (de_thi_hsg / de_thi_olympic), không đi qua
    // PrepScholarEngine nên không lẫn vào luyện thi Vật lí 12, không tính vào
    // mastery/điểm dự đoán. Chưa được thầy mở khoá -> hiện dạng KHOÁ.
    var SPECIAL_META = {
      hsg: { title: '🏅 Đề thi HSG cấp tỉnh/thành phố', minutes: 180, maxScore: 20 },
      olympic: { title: '🏆 Đề thi đội tuyển Olympic', minutes: 180, maxScore: 20 }
    };
    var spListsState = React.useState({}); var spLists = spListsState[0], setSpLists = spListsState[1]; // track -> {loading, list, locked, error}
    var spExamState = React.useState(null); var spExam = spExamState[0], setSpExam = spExamState[1]; // {track, meta, questions, phase, startedAt, loading}
    var spNowState = React.useState(Date.now()); var spNow = spNowState[0], setSpNow = spNowState[1];
    var spScoreState = React.useState(''); var spScore = spScoreState[0], setSpScore = spScoreState[1];
    var spSavedState = React.useState(false); var spSaved = spSavedState[0], setSpSaved = spSavedState[1];

    function hasSpecial(track){ return !!(student && (student.specialAccess || []).indexOf(track) > -1); }

    // Đổi tài khoản (đăng xuất / đăng nhập em khác) -> bỏ danh sách đề đã tải.
    React.useEffect(function(){ setSpLists({ _sid: student ? student.id : null }); setSpExam(null); }, [student && student.id]);

    React.useEffect(function(){
      if(tab !== 'special' || !student || !window.OPC_LIVE || !window.OPC_LIVE.loadSpecialExamList) return;
      ['hsg', 'olympic'].forEach(function(track){
        if(!hasSpecial(track) || (spLists._sid === student.id && spLists[track])) return;
        setSpLists(function(p){ var n = Object.assign({}, p, { _sid: student.id }); n[track] = { loading: true }; return n; });
        window.OPC_LIVE.loadSpecialExamList(track).then(function(res){
          // THÊM 28/10/2026 — chỉ hiện đề đúng KHỐI của em (đề cũ chưa ghi khối = khối 12)
          var khoiNow = student.khoi || 12;
          setSpLists(function(p){ var n = Object.assign({}, p); n[track] = res.ok ? { list: res.list.filter(function(ex){ return (Number(ex.khoi) || 12) === khoiNow; }) } : { locked: !!res.locked, error: res.error }; return n; });
        });
      });
    }, [tab, student && student.id, student && (student.specialAccess || []).join(',')]);

    React.useEffect(function(){
      if(!spExam || spExam.phase !== 'doing') return;
      var t = setInterval(function(){ setSpNow(Date.now()); }, 1000);
      return function(){ clearInterval(t); };
    }, [spExam && spExam.phase]);

    function openSpecialExam(track, exam){
      setSpScore(''); setSpSaved(false);
      setSpExam({ track: track, meta: exam, loading: true, phase: 'doing', startedAt: Date.now(), questions: [] });
      window.OPC_LIVE.loadSpecialExam(track, exam).then(function(qs){
        setSpExam(function(p){ return p && p.meta.id === exam.id ? Object.assign({}, p, { loading: false, questions: qs, startedAt: Date.now() }) : p; });
        try{ window.scrollTo(0, 0); }catch(e){}
      }).catch(function(err){
        console.error(err);
        alert('Không tải được đề — thử lại sau.');
        setSpExam(null);
      });
    }
    function submitSpecialExam(){
      askConfirm('Nộp bài và xem đáp án, lời giải chi tiết?', function(){
        setSpExam(function(p){ return Object.assign({}, p, { phase: 'review', finishedAt: Date.now() }); });
        try{ window.scrollTo(0, 0); }catch(e){}
      }, 'Nộp bài');
    }
    function saveSpecialScore(){
      var meta = SPECIAL_META[spExam.track];
      var v = Number(String(spScore).replace(',', '.'));
      if(isNaN(v) || v < 0 || v > meta.maxScore){ alert('Nhập điểm từ 0 đến ' + meta.maxScore + '.'); return; }
      window.OPC_LIVE.saveSpecialAttempt(student.id, {
        track: spExam.track, examId: spExam.meta.id, examTitle: spExam.meta.title,
        selfScore: v, maxScore: meta.maxScore,
        minutesUsed: Math.round(((spExam.finishedAt || Date.now()) - spExam.startedAt) / 60000)
      }).then(function(res){
        if(res.ok) setSpSaved(true); else alert('Chưa lưu được kết quả — thử lại.');
      });
    }

    function renderSpecialQuestion(q, idx, review){
      var isEssay = q.type === 'essay';
      return h('div', { key: idx, className: 'ps-topic-card', style: { display: 'block', marginBottom: '14px' } },
        h('div', { style: { fontWeight: 700, marginBottom: '6px' } }, 'Câu ' + (idx + 1),
          isEssay ? h('span', { style: { marginLeft: '8px', fontSize: '0.74rem', fontWeight: 600, color: 'var(--muted)' } }, '· Tự luận') : null),
        q.groupPassage ? h('div', { style: { padding: '8px 12px', borderLeft: '3px solid var(--line)', margin: '0 0 8px', fontSize: '0.92rem' } },
          renderLatexText(cleanGroupLeadUI(q.groupPassage)), renderQuestionImages({ images: q.groupImages })) : null,
        h('div', { style: { lineHeight: 1.7 } }, renderLatexText(q.stem)),
        renderQuestionImages(q),
        (q.options || []).length ? h('div', { style: { marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '4px' } },
          q.options.map(function(o){
            var mark = review && o.isTrue;
            return h('div', { key: o.key, style: { padding: '4px 8px', borderRadius: '6px', background: mark ? 'color-mix(in srgb, var(--good, #16a34a) 14%, transparent)' : 'transparent' } },
              h('b', null, o.key + (q.type === 'choiceTF' ? ') ' : '. ')), renderLatexText(o.text),
              review && q.type === 'choiceTF' ? h('b', { style: { marginLeft: '6px', color: o.isTrue ? 'var(--good, #16a34a)' : 'var(--critical, #dc2626)' } }, o.isTrue ? '— Đúng' : '— Sai') : null,
              mark && q.type !== 'choiceTF' ? h('b', { style: { marginLeft: '6px', color: 'var(--good, #16a34a)' } }, '✓') : null);
          })) : null,
        review && q.shortans ? h('div', { style: { marginTop: '8px' } }, h('b', null, 'Đáp số: '), renderLatexText(q.shortans)) : null,
        review ? h('div', { style: { marginTop: '10px', padding: '10px 12px', borderRadius: '8px', background: 'var(--surface-2, #f8fafc)' } },
          h('b', null, '📖 Lời giải: '), q.loiGiai ? renderLatexText(q.loiGiai) : h('span', { style: { color: 'var(--muted)' } }, 'Thầy chưa nạp lời giải cho câu này.')) : null
      );
    }

    function renderSpecialTab(){
      if(spExam){
        var meta = SPECIAL_META[spExam.track];
        if(spExam.loading) return h('p', { style: { color: 'var(--muted)' } }, 'Đang tải đề…');
        var review = spExam.phase === 'review';
        var left = Math.max(0, meta.minutes * 60 - Math.floor((spNow - spExam.startedAt) / 1000));
        return h('div', null,
          h('div', { className: 'ps-topic-card', style: { display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 'env(safe-area-inset-top, 0px)', zIndex: 5, marginBottom: '14px' } },
            h('div', null, h('div', { style: { fontWeight: 700 } }, spExam.meta.title),
              h('div', { style: { fontSize: '0.8rem', color: 'var(--muted)' } }, review ? 'Đáp án & lời giải chi tiết' : ('Làm bài ra giấy như thi thật · ' + spExam.questions.length + ' câu'))),
            !review ? h('div', { style: { fontFamily: 'IBM Plex Mono, monospace', fontWeight: 700, fontSize: '1.1rem', color: left < 600 ? 'var(--critical, #dc2626)' : 'inherit' } }, '⏱ ' + formatTime(left)) : null,
            h('div', { style: { display: 'flex', gap: '8px' } },
              !review ? h('button', { type: 'button', className: 'btn btn-primary', onClick: submitSpecialExam }, 'Nộp bài & xem lời giải') : null,
              h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ if(review){ setSpExam(null); } else { askConfirm('Thoát khỏi đề đang làm?', function(){ setSpExam(null); }, 'Thoát'); } } }, review ? '← Về danh sách đề' : 'Thoát')
            )
          ),
          review ? h('div', { className: 'ps-topic-card', style: { display: 'block', marginBottom: '14px' } },
            h('div', { style: { fontWeight: 700, marginBottom: '6px' } }, '✍️ Tự chấm bài theo lời giải'),
            spSaved ? h('div', { style: { color: 'var(--good, #16a34a)', fontWeight: 600 } }, '✓ Đã lưu kết quả ' + spScore + '/' + meta.maxScore + ' — thầy xem được trong hồ sơ của em.')
              : h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } },
                  h('span', { style: { fontSize: '0.88rem' } }, 'Đối chiếu lời giải bên dưới, em tự chấm được:'),
                  h('input', { type: 'text', inputMode: 'decimal', value: spScore, placeholder: '0', onChange: function(e){ setSpScore(e.target.value); },
                    style: { width: '80px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--line, #e2e8f0)' } }),
                  h('span', null, '/ ' + meta.maxScore + ' điểm'),
                  h('button', { type: 'button', className: 'btn btn-primary', onClick: saveSpecialScore }, 'Lưu kết quả'))
          ) : null,
          spExam.questions.map(function(q, i){ return renderSpecialQuestion(q, i, review); })
        );
      }

      return h('div', null,
        h('p', { style: { fontSize: '0.88rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: 0 } },
          (student && student.khoi && student.khoi !== 12)
            ? 'Mục luyện đề chuyên sâu Vật lí ' + student.khoi + ' dành cho học sinh ôn thi học sinh giỏi và Olympic. Đề ở đây tách riêng, không tính vào điểm luyện tập thường của em.'
            : 'Mục luyện đề chuyên sâu dành cho học sinh ôn thi học sinh giỏi. Đề ở đây tách riêng, không tính vào điểm luyện thi Tốt nghiệp của em.'),
        // THÊM 26/10/2026 — Luyện thi ĐGNL ĐHQG-HCM (dgnl.js): làm trên máy, chấm tự động
        // SỬA 28/10/2026 — khối 10/11 KHÔNG có mục ĐGNL (thay bằng HSG & Olympic VL10/VL11)
        (window.OPC_DGNL && !(student && student.khoi && student.khoi !== 12)) ? h('div', { className: 'ps-topic-card', style: { display: 'block', marginBottom: '14px', opacity: hasSpecial('dgnl') ? 1 : 0.75 } },
          h('div', { className: 'ps-topic-title' }, (hasSpecial('dgnl') ? '' : '🔒 ') + '🎯 Luyện thi Đánh giá năng lực ĐHQG-HCM (V-ACT)'),
          hasSpecial('dgnl') ? h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '8px' } },
            h('span', { style: { fontSize: '0.86rem', color: 'var(--ink-2)' } }, 'Toán học + Tư duy khoa học · làm trên máy như thi thật · chấm ngay, điểm quy đổi thang 1.200.'),
            h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ window.OPC_DGNL.openList({ id: student.id, name: student.name }); } }, 'Vào luyện ĐGNL ➔'))
            : h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: '8px' } }, 'Mục này đang khoá. Em muốn luyện thi ĐGNL ĐHQG-HCM, hãy liên hệ thầy để được mở khoá.')) : null,
        ['hsg', 'olympic'].map(function(track){
          var meta = SPECIAL_META[track];
          var st = spLists[track] || {};
          var open = hasSpecial(track) && !st.locked;
          return h('div', { key: track, className: 'ps-topic-card', style: { display: 'block', marginBottom: '14px', opacity: open ? 1 : 0.75 } },
            h('div', { className: 'ps-topic-title' }, (open ? '' : '🔒 ') + meta.title),
            !open ? h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: '8px' } },
                'Mục này đang khoá. Nếu em có nhu cầu ôn luyện ' + (track === 'hsg' ? 'thi học sinh giỏi cấp tỉnh/thành phố' : 'đội tuyển Olympic') + ', hãy liên hệ thầy để được mở khoá.')
            : st.loading ? h('p', { style: { color: 'var(--muted)', fontSize: '0.86rem' } }, 'Đang tải danh sách đề…')
            : st.error ? h('p', { style: { color: 'var(--critical, #dc2626)', fontSize: '0.86rem' } }, 'Không tải được danh sách đề (' + st.error + ').')
            : !(st.list || []).length ? h('p', { style: { color: 'var(--muted)', fontSize: '0.86rem' } }, 'Thầy đang cập nhật đề — em quay lại sau nhé.')
            : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '10px' } },
                st.list.map(function(ex){
                  return h('div', { key: ex.id, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '10px 12px', border: '1px solid var(--line, #e2e8f0)', borderRadius: '10px' } },
                    h('div', null, h('div', { style: { fontWeight: 600 } }, ex.title),
                      h('div', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, ex.total + ' câu' + (ex.essayCount ? ' · ' + ex.essayCount + ' câu tự luận' : '') + ' · ' + meta.minutes + ' phút')),
                    h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ openSpecialExam(track, ex); } }, 'Làm đề ➔'));
                }))
          );
        })
      );
    }

    // Trạng thái bài thi hiện tại
    var examSessionState = React.useState(null);
    var examSession = examSessionState[0];
    var setExamSession = examSessionState[1];

    // THÊM 16/11/2026 — tự bắt đầu Luyện tập thích ứng đã bấm trong lúc chờ tải dữ liệu (xem pendingAdaptive).
    // Nếu em đã vào một bài khác trong lúc chờ thì bỏ yêu cầu cũ, không tự mở bài ngoài ý muốn.
    React.useEffect(function(){
      if(!pendingAdaptive) return;
      if(examSession){ setPendingAdaptive(null); return; }
      if((bankIsLive || bankEmpty) && curriculum.loaded){
        var c = pendingAdaptive.count;
        setPendingAdaptive(null);
        startAdaptiveDrill(c || undefined);
      }
    }, [pendingAdaptive, bankIsLive, bankEmpty, curriculum.loaded, bankVersion, examSession]);

    var curQIdxState = React.useState(0);
    var curQIdx = curQIdxState[0];
    var setCurQIdx = curQIdxState[1];

    var userAnswersState = React.useState({});
    var userAnswers = userAnswersState[0];
    var setUserAnswers = userAnswersState[1];

    var flaggedState = React.useState({});
    var flagged = flaggedState[0];
    var setFlagged = flaggedState[1];

    var timeLeftState = React.useState(600);
    var timeLeft = timeLeftState[0];
    var setTimeLeft = timeLeftState[1];

    var scoreResultState = React.useState(null);
    var scoreResult = scoreResultState[0];
    var setScoreResult = scoreResultState[1];

    var masteryImpactState = React.useState(null);
    var masteryImpact = masteryImpactState[0];
    var setMasteryImpact = masteryImpactState[1];

    // ===== Luyện tập thích ứng thời gian thực (CAT-lite, kiểu Squirrel AI) =====
    // Khác với Drill/Kiểm tra đầu vào (examSession.questions cố định ngay từ
    // đầu): ở chế độ này examSession.questions BẮT ĐẦU với 1 câu và được nối
    // thêm dần — mỗi câu mới được chọn NGAY sau khi chấm câu trước, dựa trên
    // adaptiveNanoMastery (bản mastery-theo-Tag chạy cục bộ, cập nhật tức thì
    // qua bumpNanoMastery, không đợi vòng lưu Firestore). Xem pickAdaptiveQuestion
    // trong prepscholar.js.
    var ADAPTIVE_TARGET_COUNT = 12;
    var adaptiveNanoMasteryState = React.useState({});
    var adaptiveNanoMastery = adaptiveNanoMasteryState[0];
    var setAdaptiveNanoMastery = adaptiveNanoMasteryState[1];

    var adaptiveCheckedState = React.useState(false); // câu hiện tại đã chấm chưa
    var adaptiveChecked = adaptiveCheckedState[0];
    var setAdaptiveChecked = adaptiveCheckedState[1];

    // THÊM 6/10/2026 — ghi chú "gốc lỗi" theo mã câu: khi hệ thống chuyển em sang luyện nano-point NỀN TẢNG (xem
    // pickAdaptiveQuestion trong prepscholar.js). Dùng ref vì chỉ cần đọc lúc vẽ câu hiện tại, ghi trước khi đổi câu.
    var adaptiveRootRef = React.useRef({});
    // THÊM 6/10/2026 — buộc vẽ lại sau khi em tắt mẹo "Thêm vào Màn hình chính" (xem renderDailyMissionCard)
    var installTipTickState = React.useState(0); var setInstallTipTick = installTipTickState[1];
    function nanoNameOf(id){ var n = window.OPC_NANO && window.OPC_NANO.getNano(id); return n ? n.name : id; }
    var adaptiveLastResultState = React.useState(null); // kết quả câu vừa chấm, để hiện phản hồi tức thì
    var adaptiveLastResult = adaptiveLastResultState[0];
    var setAdaptiveLastResult = adaptiveLastResultState[1];

    // THÊM 14/11/2026 — ĐỒNG HỒ TỪNG CÂU của Luyện tập thích ứng. Đếm XUÔI thời gian LÀM câu hiện tại; dừng khi bấm
    // "Kiểm tra đáp án" (thời gian đọc lời giải/AI phân tích KHÔNG bị tính), tạm dừng khi em rời tab. Số giây đo được so
    // với THỜI GIAN CHUẨN (PrepScholarEngine.benchmarkSec) → tín hiệu tốc độ cho mastery + chọn câu kế tiếp.
    // adaptiveClockRef: { qId, accumMs, runningSince (ms|0) } · adaptiveTimesRef: { qId: giây } các câu đã chấm.
    var adaptiveClockRef = React.useRef({ qId: null, accumMs: 0, runningSince: 0 });
    var adaptiveTimesRef = React.useRef({});
    var adaptiveLastSpeedRef = React.useRef(null); // { qId, correct, speed } của câu vừa chấm
    var adaptiveElapsedState = React.useState(0); // giây — chỉ để vẽ đồng hồ
    var adaptiveElapsed = adaptiveElapsedState[0];
    var setAdaptiveElapsed = adaptiveElapsedState[1];
    function adaptiveClockMs(){
      var c = adaptiveClockRef.current;
      return c.accumMs + (c.runningSince ? Date.now() - c.runningSince : 0);
    }
    function adaptiveClockStart(qId){
      adaptiveClockRef.current = { qId: qId, accumMs: 0, runningSince: document.hidden ? 0 : Date.now() };
      setAdaptiveElapsed(0);
    }
    function adaptiveClockPause(){
      var c = adaptiveClockRef.current;
      if(c.runningSince){ c.accumMs += Date.now() - c.runningSince; c.runningSince = 0; }
    }

    // ===== Màn hình Học & Vá lỗi (Learning & Remediation Flow) =====
    // Khi bấm vào 1 Tag màu Đỏ ở Trang chủ: khoá các phần khác (ẩn thanh
    // điều hướng + hồ sơ + chỉ số) và dẫn qua quy trình 3 bước khép kín:
    // 1. Video Nano (nếu Tag có videoUrl) → 2. Thẻ ghi nhớ Concept Card (nếu
    // Tag có conceptCard) → 3. Luyện tập tức thì (5 câu, dùng lại đúng pipeline
    // startNanoDrill/examSession có sẵn). Bước nào chưa có NỘI DUNG THẬT thì
    // tự động bỏ qua (không hiện màn hình trống) — không bịa video/thẻ ghi
    // nhớ giả, đúng nguyên tắc trung thực dữ liệu của toàn bộ ứng dụng.
    // remediation = null (không ở trong quy trình) | { nano, phase } với
    // phase ∈ 'video' | 'concept'. Khi bước 3 (luyện tập) bắt đầu,
    // remediation được đặt về null nhưng examSession.fromRemediation giữ
    // khoá điều hướng cho tới khi nộp bài xong.
    var remediationState = React.useState(null);
    var remediation = remediationState[0];
    var setRemediation = remediationState[1];

    // THÊM 1/10/2026 — VIDEO CHỮA ĐỀ GẮN MỐC THỜI GIAN (video-walkthrough.js).
    // Dưới lời giải mỗi câu hiện nút "🎥 Thầy chữa câu này…" nếu đề gốc của câu
    // đó có videoWalkthrough và câu đó có mốc. Tra theo mã câu hỏi (examId +
    // '_q' + index) NGAY LÚC HIỂN THỊ nên đúng ở mọi chế độ (thích ứng, Drill,
    // chẩn đoán, thi thử, luyện tương tự, sổ tay câu sai, đề được giao — kể cả
    // đề giao trước khi có video). Nút này đứng TRÊN các nút video khác.
    var wtModalState = React.useState(null);
    var wtModal = wtModalState[0];
    var setWtModal = wtModalState[1];
    React.useEffect(function(){
      if(!wtModal) return;
      function onKey(e){ if(e.key === 'Escape') setWtModal(null); }
      document.addEventListener('keydown', onKey);
      return function(){ document.removeEventListener('keydown', onKey); };
    }, [wtModal]);
    // THÊM 16/10/2026 — LƯỢT XEM VIDEO THẦY CHỮA của em (students/{id}/videoViews, xem opc-live-data.js):
    // nút "🎥 Thầy chữa câu này" hiện "✓ Đã xem", tab "🕓 Lịch sử" đếm số câu sai đã xem lại, và admin /
    // báo cáo phụ huynh đọc được. Chỉ ghi với tài khoản thật (student.isLive).
    var videoViewsState = React.useState({});
    var videoViews = videoViewsState[0];
    var setVideoViews = videoViewsState[1];
    var liveStudentId = (student && student.isLive) ? student.id : null;
    // THÊM 26/11/2026 — nút "Gói học / Đóng học phí" cạnh Đăng xuất: MỌI tài khoản (kể cả thầy tạo, Miễn phí, chưa có gói)
    // đều tự mở được trang /thanhtoan của mình để chọn gói và thanh toán (hoặc chia sẻ link cho phụ huynh)
    var myPayState = React.useState(null); var myPay = myPayState[0], setMyPay = myPayState[1];
    var payModalState = React.useState(false); var payModal = payModalState[0], setPayModal = payModalState[1];   // THÊM 26/11/2026 (lần 2) — hộp "Nâng cấp gói học"
    React.useEffect(function(){
      setMyPay(null);
      if(!liveStudentId || !window.OPC_LIVE || !window.OPC_LIVE.getMyPayLink) return;
      var alive = true, lastAt = 0;
      function load(){ lastAt = Date.now(); window.OPC_LIVE.getMyPayLink().then(function(r){ if(alive && r) setMyPay(r); }); }
      var t = setTimeout(load, 1200);
      // quay lại tab (vd vừa thanh toán xong ở trang /thanhtoan) → cập nhật nhãn Pro / gói (tối đa 1 lần mỗi 20 giây)
      function onVis(){ if(document.visibilityState === 'visible' && Date.now() - lastAt > 20000) load(); }
      document.addEventListener('visibilitychange', onVis);
      return function(){ alive = false; clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
    }, [liveStudentId]);
    React.useEffect(function(){
      setVideoViews({});
      if(!liveStudentId || !window.OPC_LIVE || !window.OPC_LIVE.loadVideoViews) return;
      var alive = true;
      window.OPC_LIVE.loadVideoViews(liveStudentId).then(function(m){ if(alive) setVideoViews(m || {}); });
      return function(){ alive = false; };
    }, [liveStudentId]);
    function onVideoProgress(ev){
      if(!liveStudentId || !ev || !ev.qId) return;
      setVideoViews(function(prev){
        var o = prev[ev.qId] || {};
        var n = Object.assign({}, prev);
        n[ev.qId] = Object.assign({}, o, { pct: Math.max(o.pct || 0, ev.pct || 0), completed: !!(o.completed || ev.completed) });
        return n;
      });
      if(window.OPC_LIVE && window.OPC_LIVE.recordVideoView) window.OPC_LIVE.recordVideoView(liveStudentId, ev);
    }
    function isVideoSeen(qId){
      var vv = videoViews[qId];
      return !!(vv && (vv.completed || (vv.pct || 0) >= 50));
    }
    // THÊM 1/10/2026 — HỘP THOẠI XÁC NHẬN TRONG ỨNG DỤNG (thay window.confirm).
    // Lý do: confirm() của trình duyệt bị chặn/không hiện ở nhiều nơi học sinh
    // hay dùng (trình duyệt nhúng Zalo/Messenger/TikTok, Safari/Chrome sau khi
    // chặn hộp thoại, ứng dụng web trên màn hình chính) — khi đó nó trả về "không"
    // ngay và bấm "Nộp bài" KHÔNG có phản ứng gì. Hộp thoại này là phần tử
    // React nên luôn hiện được. askConfirm(thôngBáo, hàmKhiĐồngÝ, nhãnNút).
    var confirmDlgState = React.useState(null);
    var confirmDlg = confirmDlgState[0];
    var setConfirmDlg = confirmDlgState[1];
    function askConfirm(message, onYes, yesLabel){
      setConfirmDlg({ message: message, onYes: onYes, yesLabel: yesLabel || 'Đồng ý' });
    }
    React.useEffect(function(){
      if(!confirmDlg) return;
      function onKey(e){ if(e.key === 'Escape') setConfirmDlg(null); }
      document.addEventListener('keydown', onKey);
      return function(){ document.removeEventListener('keydown', onKey); };
    }, [confirmDlg]);
    function renderConfirmDialog(){
      function yes(){
        var fn = confirmDlg && confirmDlg.onYes;
        setConfirmDlg(null);
        if(fn) fn();
      }
      return h('div', {
        role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Xác nhận',
        style: { position: 'fixed', inset: 0, zIndex: 100001, background: 'rgba(15,23,42,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }
      },
        h('div', { style: { width: '100%', maxWidth: '380px', background: 'var(--surface, #fff)', color: 'var(--ink, #0f172a)', borderRadius: '14px', padding: '20px', boxShadow: '0 20px 60px rgba(0,0,0,0.35)' } },
          h('p', { style: { margin: '0 0 18px', fontSize: '1rem', lineHeight: 1.55, fontWeight: 600 } }, confirmDlg.message),
          h('div', { style: { display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' } },
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: function(){ setConfirmDlg(null); } }, 'Hủy'),
            h('button', { type: 'button', className: 'btn btn-primary', autoFocus: true, onClick: yes }, confirmDlg.yesLabel)
          )
        )
      );
    }
    // wrong=true -> nút nổi bật (câu làm sai); false -> nút phụ (câu đúng, xem nếu muốn).
    function renderWalkthroughButton(q, wrong){
      var WT = window.OPC_WALKTHROUGH;
      var info = WT ? WT.forQuestion(q) : null;
      // THÊM 23/10/2026 — kèm nút "📺 Ôn lý thuyết" (bài giảng FaradayAI / video ứng dụng thực tế, faraday-extras.js)
      var lessonBtn = (window.OPC_FX && q) ? window.OPC_FX.lessonButton(h, q, wrong) : null;
      // THÊM 4/11/2026 — ✨ Lời giải động / bản thầy ghi bút của đúng câu này (kèm đáp án em chọn → nhảy tới đoạn "vì sao sai")
      var lgdBtn = (window.OPC_LGD && q && q.id) ? window.OPC_LGD.button(h, q, { wrong: wrong, chosen: userAnswers[q.id] }) : null;
      if(lgdBtn) lessonBtn = h(React.Fragment, null, lgdBtn, lessonBtn);
      if(!info) return lessonBtn;
      // SỬA 16/10/2026 — gắn onProgress để ghi em đã xem bao nhiêu; nút ghi rõ đã xem chưa
      var qIdV = info.examId + '_q' + info.index;
      var vv = videoViews[qIdV];
      var seenTxt = isVideoSeen(qIdV) ? ' · ✓ Đã xem' : ((vv && vv.pct) ? ' · đã xem ' + vv.pct + '%' : '');
      return h('div', { className: 'ps-wt-row', style: { margin: '0 0 12px' } },
        h('button', {
          type: 'button',
          className: 'btn ' + (wrong && !isVideoSeen(qIdV) ? 'btn-primary' : 'btn-secondary'),
          style: { fontSize: '0.86rem', textAlign: 'left', lineHeight: 1.45, whiteSpace: 'normal' },
          onClick: function(){ setWtModal(Object.assign({}, info, { onProgress: liveStudentId ? onVideoProgress : null })); }
        }, info.buttonText + seenTxt),
        lessonBtn
      );
    }

    // Sổ tay câu sai (Mistake Log) — giai đoạn thật: bắt đầu trống, chỉ nạp
    // từ lịch sử làm bài thật của học sinh sau khi đăng nhập (hydrateAndEnter).
    var mistakeLogState = React.useState([]);
    var mistakeLog = mistakeLogState[0];
    var setMistakeLog = mistakeLogState[1];

    // SỬA 25/9/2026: gắn lại "question" cho từng câu trong Sổ tay câu sai
    // mỗi khi ngân hàng đề (mới) nạp xong. Cần thiết vì ngân hàng đề giờ
    // chỉ bắt đầu tải SAU khi đăng nhập thành công (đổi để khớp
    // firestore.rules mới — "de_thi" không còn đọc công khai được nữa, xem
    // effect bankVersion ở trên), nên có thể hydrateAndEnter/nộp bài tính
    // xong mistakeLog TRƯỚC KHI ngân hàng đề nạp xong lần đầu — nếu không
    // gắn lại ở đây, "question" của các câu đó sẽ thiếu (undefined) cho tới
    // tận lần nộp bài kế tiếp, khiến "Luyện lại các câu sai ngay" âm thầm bỏ
    // sót đúng những câu vừa sai gần nhất.
    React.useEffect(function(){
      if(!bankIsLive) return;
      setMistakeLog(function(prev){
        if(!prev || !prev.length) return prev;
        var changed = false;
        var next = prev.map(function(m){
          if(m.question) return m;
          var q = window.PrepScholarEngine.QUESTION_BANK.filter(function(qq){ return qq.id === m.qId; })[0];
          if(!q) return m;
          changed = true;
          return Object.assign({}, m, { question: q });
        });
        return changed ? next : prev;
      });
    }, [bankVersion]);

    // Đề cá nhân hóa được giáo viên GIAO trực tiếp cho học sinh này (qua
    // panel "Tạo đề theo lộ trình cá nhân hóa" trong admin.html) — nạp độc
    // lập với lịch sử làm bài (attempts), xem hydrateAndEnter bên dưới.
    var assignedExamsState = React.useState([]);
    var assignedExams = assignedExamsState[0];
    var setAssignedExams = assignedExamsState[1];

    // Lịch sử làm bài thật (attempts) — GIỮ LẠI trong state (không chỉ dùng
    // tạm trong Promise ở hydrateAndEnter/handleSubmitExam như trước) để tab
    // "Đề được giao" so khớp assignedExamId ➔ đề nào đã hoàn thành, điểm bao
    // nhiêu, và dựng lại màn hình "Xem lại bài làm" (xem
    // startAssignedExamReview). Đã sắp xếp mới nhất trước (OPC_LIVE.loadAttempts).
    var attemptsState = React.useState([]);
    var attempts = attemptsState[0];
    var setAttempts = attemptsState[1];

    // FaradayAI (gia sư ảo cá nhân hoá) — trạng thái giải thích AI theo TỪNG câu
    // sai trong Sổ tay câu sai, key theo item.id: {loading, text, error}.
    // Gọi Vercel Serverless Function /api/ai-tutor (giữ API key Gemini ở
    // server, xem api/ai-tutor.js) — KHÔNG gọi thẳng Gemini từ trình duyệt.
    var aiTutorState = React.useState({});
    var aiTutor = aiTutorState[0];
    var setAiTutor = aiTutorState[1];

    function askAiTutor(item){
      var q = item.question;
      if(!q || !q.stem){
        setAiTutor(function(prev){
          var next = Object.assign({}, prev);
          next[item.id] = { loading: false, text: null, error: 'Không tìm thấy đủ nội dung câu hỏi để hỏi FaradayAI.' };
          return next;
        });
        return;
      }
      setAiTutor(function(prev){
        var next = Object.assign({}, prev);
        next[item.id] = { loading: true, text: (prev[item.id] && prev[item.id].text) || null, error: null };
        return next;
      });
      aiPost('/api/ai-tutor', {   // SỬA 2/12/2026 — kèm vé đăng nhập
          stem: q.stem,
          topicName: q.topicName,
          subtopic: q.subtopic,
          level: q.level,
          options: q.options || null,
          correctKey: q.correctKey || null,
          statements: q.statements || null,
          correctAnswer: (q.correctAnswer != null) ? q.correctAnswer : null,
          unit: q.unit || '',
          loiGiai: q.loiGiai || ''
      }).then(function(res){ return res.json().then(function(data){ return { ok: res.ok, data: data }; }); })
        .then(function(result){
          setAiTutor(function(prev){
            var next = Object.assign({}, prev);
            if(result.ok && result.data && result.data.explanation){
              next[item.id] = { loading: false, text: result.data.explanation, error: null };
            } else {
              next[item.id] = { loading: false, text: null, error: (result.data && result.data.error) || 'FaradayAI đang bận, thử lại sau.' };
            }
            return next;
          });
        }).catch(function(){
          setAiTutor(function(prev){
            var next = Object.assign({}, prev);
            next[item.id] = { loading: false, text: null, error: 'Không kết nối được tới FaradayAI — kiểm tra mạng và thử lại.' };
            return next;
          });
        });
    }

    // FaradayAI — Gợi ý học tập hôm nay (Trang chủ). Khác với
    // askAiTutor (giải thích 1 CÂU sai cụ thể), hàm này gửi TOÀN CẢNH mức
    // thành thạo hiện tại (5 nano-point yếu nhất + mastery theo chuyên đề +
    // vài câu sai gần nhất + điểm dự báo/mục tiêu) để AI "suy luận" ra nên
    // ưu tiên ôn phần nào hôm nay — thay cho việc phải có mô hình học máy
    // được huấn luyện riêng (xem trao đổi với thầy về độ tinh vi kỹ thuật
    // so với Squirrel AI). Gọi /api/ai-suggest (Vercel Serverless Function
    // riêng, giữ API key ở server giống api/ai-tutor.js).
    var aiSuggestState = React.useState({ loading: false, text: null, error: null, fetchedOnce: false });
    var aiSuggest = aiSuggestState[0];
    var setAiSuggest = aiSuggestState[1];

    function askAiSuggest(){
      if(!student) return;
      setAiSuggest(function(prev){ return Object.assign({}, prev, { loading: true, error: null, fetchedOnce: true }); });
      var weakest = (window.PrepScholarEngine && window.PrepScholarEngine.getWeakestNanoPoints)
        ? window.PrepScholarEngine.getWeakestNanoPoints(student.mastery, 5, student.nanoMastery, student.khoi)
        : [];
      aiPost('/api/ai-suggest', {   // SỬA 2/12/2026 — kèm vé đăng nhập
          weakestNano: weakest.map(function(n){ return { name: n.name, topicName: n.topicName, baiName: n.baiName, mastery: n.mastery }; }),
          chuDeMastery: student.mastery || {},
          recentMistakes: mistakeLog.slice(0, 5).map(function(m){ return { topicName: m.topicName, title: m.title }; }),
          predicted: (student.predicted != null) ? student.predicted : null,
          target: (student.target != null) ? student.target : null,
          mistakeCount: mistakeLog.length
      }).then(function(res){ return res.json().then(function(data){ return { ok: res.ok, data: data }; }); })
        .then(function(result){
          if(result.ok && result.data && result.data.suggestion){
            setAiSuggest({ loading: false, text: result.data.suggestion, error: null, fetchedOnce: true });
          } else {
            setAiSuggest({ loading: false, text: null, error: (result.data && result.data.error) || 'FaradayAI đang bận, thử lại sau.', fetchedOnce: true });
          }
        }).catch(function(){
          setAiSuggest({ loading: false, text: null, error: 'Không kết nối được tới FaradayAI — kiểm tra mạng và thử lại.', fetchedOnce: true });
        });
    }

    // Tự động xin gợi ý MỘT LẦN khi học sinh vào Trang chủ và đã có dữ liệu
    // Tag (tránh gọi AI liên tục mỗi lần re-render/đổi tab qua lại — học
    // sinh có thể bấm "🔄 Gợi ý mới" trong thẻ để xin lại bất cứ lúc nào).
    React.useEffect(function(){
      if(tab === 'home' && student && Object.keys(student.nanoMastery || {}).length > 0 && !aiSuggest.fetchedOnce && !aiSuggest.loading){
        askAiSuggest();
      }
    }, [tab, student && student.id]);

    // Nâng cấp CAT-lite (Luyện tập thích ứng) bằng AI — xem giải thích đầy
    // đủ trong api/ai-adaptive-priority.js. Chỉ gọi AI 1 LẦN lúc BẮT ĐẦU 1
    // lượt luyện (không gọi lại sau mỗi câu, để không làm chậm trải nghiệm
    // làm bài thời gian thực). Trong lúc chờ AI trả lời, lượt luyện vẫn bắt
    // đầu ngay bằng thuật toán rule-based cũ (pickAdaptiveQuestion không
    // truyền priorityOrder) — khi AI trả lời xong, các câu TIẾP THEO sẽ tự
    // dùng thứ tự ưu tiên mới. Nếu AI lỗi/không phản hồi, mọi thứ vẫn hoạt
    // động y như trước (fallback an toàn, xem pickAdaptiveQuestion).
    var aiAdaptiveState = React.useState({ priority: null, reason: null, loading: false });
    var aiAdaptive = aiAdaptiveState[0];
    var setAiAdaptive = aiAdaptiveState[1];

    function fetchAiAdaptivePriority(seedMastery){
      if(!window.PrepScholarEngine || !window.PrepScholarEngine.getWeakestNanoPoints || !student) return;
      var weakest = window.PrepScholarEngine.getWeakestNanoPoints(student.mastery, 15, seedMastery, student.khoi)
        .filter(function(n){ return n.mastery < window.PrepScholarEngine.MASTERY_GREEN_MIN; });
      if(weakest.length < 2) return; // quá ít Tag để việc sắp xếp lại có ý nghĩa
      setAiAdaptive({ priority: null, reason: null, loading: true });
      aiPost('/api/ai-adaptive-priority', {   // SỬA 2/12/2026 — kèm vé đăng nhập
          candidates: weakest.map(function(n){ return { id: n.id, name: n.name, topicName: n.topicName, baiName: n.baiName, mastery: n.mastery }; })
      }).then(function(res){ return res.json().then(function(data){ return { ok: res.ok, data: data }; }); })
        .then(function(result){
          if(result.ok && result.data && Array.isArray(result.data.priority) && result.data.priority.length){
            setAiAdaptive({ priority: result.data.priority, reason: result.data.reason || null, loading: false });
          } else {
            setAiAdaptive({ priority: null, reason: null, loading: false });
          }
        }).catch(function(){
          setAiAdaptive({ priority: null, reason: null, loading: false });
        });
    }

    // Đếm ngược thời gian khi đang làm bài.
    // SỬA 1/10/2026 — trước đây hết giờ gọi handleSubmitExam() BÊN TRONG hàm cập
    // nhật state và dùng bản handleSubmitExam bị "đóng băng" từ lúc bắt đầu bài
    // (effect chỉ phụ thuộc examSession) → tự nộp bằng userAnswers RỖNG: em đã làm
    // nhiều câu vẫn bị chấm 0 điểm và lưu answers rỗng. Nay đọc qua ref luôn trỏ
    // tới bản mới nhất (bài làm, hồ sơ, sổ câu sai hiện tại) và gọi ngoài updater.
    var submitRef = React.useRef(null);
    submitRef.current = handleSubmitExam;
    // THÊM 14/11/2026 — hết trần thời gian phiên Luyện tập thích ứng. Trả true = đã xử lý (không gọi nộp mặc định).
    // Chưa chấm câu nào thì không nộp gì, để em làm tiếp bình thường.
    var adaptiveTimeoutRef = React.useRef(null);
    adaptiveTimeoutRef.current = function(){
      if(!examSession || examSession.type !== 'adaptive') return false;
      var qs = adaptiveChecked ? examSession.questions : examSession.questions.slice(0, -1);
      if(qs.length) handleSubmitExam(qs);
      return true;
    };
    var timeLeftRef = React.useRef(timeLeft);
    timeLeftRef.current = timeLeft;
    React.useEffect(function(){
      if(!examSession || examSession.isSubmitted) return;
      var timer = setInterval(function(){
        if(timeLeftRef.current <= 1){
          clearInterval(timer);
          setTimeLeft(0);
          // SỬA 14/11/2026 — Luyện tập thích ứng hết trần thời gian phiên: chấm ĐÚNG các câu đã bấm "Kiểm tra" (như nút
          // "Dừng & chấm điểm"), không tính câu đang làm dở là bỏ trống.
          if(adaptiveTimeoutRef.current && adaptiveTimeoutRef.current()) return;
          if(submitRef.current) submitRef.current();
          return;
        }
        setTimeLeft(function(prev){ return prev > 1 ? prev - 1 : prev; });
      }, 1000);
      return function(){ clearInterval(timer); };
    }, [examSession]);

    // THÊM 14/11/2026 — chạy đồng hồ từng câu của Luyện tập thích ứng (xem adaptiveClockRef).
    React.useEffect(function(){
      if(!examSession || examSession.type !== 'adaptive' || examSession.isSubmitted || adaptiveChecked) return;
      var c = adaptiveClockRef.current;
      if(!c.runningSince && !document.hidden) c.runningSince = Date.now();
      function onVis(){
        if(document.hidden) adaptiveClockPause();
        else if(!adaptiveClockRef.current.runningSince) adaptiveClockRef.current.runningSince = Date.now();
      }
      document.addEventListener('visibilitychange', onVis);
      var t = setInterval(function(){ setAdaptiveElapsed(Math.floor(adaptiveClockMs() / 1000)); }, 1000);
      return function(){ clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
    }, [examSession, adaptiveChecked]);
    // Chống nộp 2 lần (bấm đúp, hoặc hết giờ đúng lúc đang bấm) → khỏi lưu trùng lượt.
    var submittedSessionRef = React.useRef(null);
    // THÊM 29/10/2026 — số lượt gợi mở Socratic theo từng câu của phiên hiện tại (ghi vào bài làm, trường hints)
    var socraticHintsRef = React.useRef({ key: '', map: {} });
    function socraticKey(){ return examSession ? ((examSession.clientId || '') + '|' + (examSession.title || '')) : ''; }
    function noteSocratic(qId, turns){
      var k = socraticKey();
      if(socraticHintsRef.current.key !== k) socraticHintsRef.current = { key: k, map: {} };
      socraticHintsRef.current.map[qId] = turns;
    }
    function socraticHintsOf(){ return socraticHintsRef.current.key === socraticKey() ? Object.assign({}, socraticHintsRef.current.map) : {}; }
    // THÊM 1/10/2026 — nếu lưu kết quả lên máy chủ thất bại (mất mạng, lỗi quyền...)
    // trước đây em KHÔNG hề biết, kết quả mất âm thầm. Nay hiện cảnh báo + nút "Lưu lại".
    var saveNoticeState = React.useState(null); // null | { studentId, record, busy }
    var saveNotice = saveNoticeState[0];
    var setSaveNotice = saveNoticeState[1];
    function retrySaveAttempt(){
      if(!saveNotice || saveNotice.busy || !window.OPC_LIVE) return;
      var sn = saveNotice;
      setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: true, err: sn.err, diag: sn.diag });
      window.OPC_LIVE.saveAttempt(sn.studentId, sn.record).then(function(res){
        if(res && res.ok){
          setSaveNotice(null);
          return window.OPC_LIVE.loadAttempts(sn.studentId).then(function(list){ applyAttemptsAndSync(sn.studentId, list || []); });
        }
        setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: false, err: res || null, diag: sn.diag });
      }).catch(function(){ setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: false, err: sn.err, diag: sn.diag }); });
    }
    // Chẩn đoán 1 chạm: em bấm, chụp màn hình gửi thầy -> biết ngay nguyên nhân thật.
    function runSaveDiagnosis(){
      if(!saveNotice || saveNotice.busy || !window.OPC_LIVE || !window.OPC_LIVE.diagnoseSave) return;
      var sn = saveNotice;
      setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: true, err: sn.err, diag: sn.diag });
      window.OPC_LIVE.diagnoseSave(sn.studentId).then(function(d){
        setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: false, err: sn.err, diag: d });
      }).catch(function(){ setSaveNotice({ studentId: sn.studentId, record: sn.record, busy: false, err: sn.err, diag: { read: 'lỗi', write: 'lỗi' } }); });
    }
    // Gợi ý nguyên nhân + cách xử lý theo mã lỗi (nói bằng lời học sinh hiểu được).
    function saveHint(notice){
      var e = (notice && notice.err) || {};
      var code = e.error || '';
      var wrongAcct = !!(e.authUid && notice.studentId && e.authUid !== notice.studentId);
      // SỬA 2/10/2026 — authUid rỗng nghĩa là phiên Firebase Auth đã mất (không phải lỗi Rules) dù
      // mã lỗi là permission-denied: hướng dẫn đăng nhập lại thay vì báo thầy sửa Rules.
      var sessionLost = !!(code && !e.authUid);
      if(wrongAcct || sessionLost || code === 'unauthenticated') return 'Phiên đăng nhập của em không còn đúng tài khoản. Bấm "Đăng xuất" rồi đăng nhập lại, bài này sẽ tự được lưu.';
      if(code === 'permission-denied') return 'Máy chủ từ chối quyền ghi bài của em. Em chụp màn hình này gửi thầy — thầy cần kiểm tra lại quy tắc bảo mật (Firestore Rules).';
      if(e.online === false || code === 'unavailable' || code === 'deadline-exceeded') return 'Mạng đang yếu hoặc mất kết nối. Bật lại mạng rồi bấm "Lưu lại".';
      if(code === 'invalid-argument') return 'Dữ liệu bài làm bị máy chủ từ chối. Em chụp màn hình này gửi thầy.';
      if(code === 'resource-exhausted') return 'Hệ thống đang quá tải. Em chờ vài phút rồi bấm "Lưu lại".';
      return 'Em kiểm tra mạng rồi bấm "Lưu lại". Nếu vẫn lỗi, chụp màn hình này gửi thầy.';
    }

    // Bắt đầu một bài Focused Drill
    function startDrill(topicKey, count){
      var questions = window.PrepScholarEngine.createFocusedDrill(topicKey, count || 5);
      if(!questions.length){
        alert('Ngân hàng đề chưa có câu hỏi nào cho chuyên đề "' + window.PrepScholarEngine.CHU_DE_MAP[topicKey].name + '" — thầy cô cần nạp thêm đề.');
        return;
      }
      var session = {
        type: 'drill',
        topicKey: topicKey,
        title: 'Luyện tập trọng tâm: ' + window.PrepScholarEngine.CHU_DE_MAP[topicKey].name,
        questions: questions,
        isSubmitted: false,
        initialTimeSec: questions.length * 120 // 2 phút mỗi câu — dùng để tính "Tính nhanh" (Radar 5 chiều) khi nộp bài
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(questions.length * 120); // 2 phút mỗi câu
      setScoreResult(null);
      setMasteryImpact(null);
    }

    // Luyện "5 bài tập" đúng 1 Tag (nano-point) — dùng cho khối remediation
    // màu Đỏ trên Trang chủ Học sinh.
    function startNanoDrill(nanoId, nanoName){
      var questions = window.PrepScholarEngine.createNanoDrill(nanoId, 5);
      if(!questions.length){
        var nanoObj = window.OPC_NANO && window.OPC_NANO.getNano ? window.OPC_NANO.getNano(nanoId) : null;
        if(nanoObj && window.PrepScholarEngine.isBaiLocked && window.PrepScholarEngine.isBaiLocked(nanoObj.baiKey)){
          alert('🔒 Bài chứa Tag này chưa được mở — chờ thầy cô mở bài.');
          return;
        }
        alert('Ngân hàng đề chưa có câu hỏi nào gắn Tag này — thầy cô cần nạp thêm đề.');
        return;
      }
      var session = { type: 'drill', title: 'Luyện Tag: ' + nanoName, questions: questions, isSubmitted: false, initialTimeSec: questions.length * 120 };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(questions.length * 120);
      setScoreResult(null);
      setMasteryImpact(null);
    }

    // THÊM 30/9/2026 — nút "Luyện thêm 3 câu tương tự" dưới lời giải câu sai.
    // SỬA 1/10/2026: GHI NHỚ màn hình kết quả gốc (parentReview) trước khi vào
    // luyện tương tự, để học sinh quay lại đúng bài vừa làm, tiếp tục với các
    // câu sai còn lại (vd sai câu 3, 6, 10: luyện xong câu 3 -> quay lại ->
    // luyện câu 6 -> quay lại -> câu 10). Câu nào đã luyện được đánh dấu ✓.
    // SỬA 1/10/2026 — \"LUYỆN ĐẾN KHI THÀNH THẠO\" (tinh thần IXL/Squirrel AI):
    //  - Số câu mỗi lượt theo dạng đề: Phần I 3 câu (đoán bừa vẫn 25% nên cần
    //    nhiều bằng chứng hơn), Phần II 1 câu (4 ý Đ/S), Phần III 1 câu (không
    //    đoán được) — xem SIMILAR_COUNT.
    //  - Đạt: Phần I đúng ≥ 2/3 câu; Phần II/III đúng hoàn toàn câu đó.
    //  - Chưa đạt: đọc lời giải -> \"Làm thêm 1 lượt\" (câu MỚI), tối đa
    //    MAX_SIMILAR_TRIES lượt cho mỗi câu sai gốc. Hết lượt vẫn chưa đạt ->
    //    dừng, ghi \"cần thầy hỗ trợ\" vào student_stats.helpNeeded để thầy
    //    thấy ngay trong bảng theo dõi (phần 30% con người của mô hình).
    // parentReview giữ màn kết quả GỐC + trạng thái từng câu sai:
    //   status[qid]: 'pass' | 'fail' | 'help'; tries[qid]: số lượt đã làm;
    //   used[qid]: id câu đã dùng (lượt sau ra câu mới).
    var SIMILAR_COUNT = { I: 3, II: 1, III: 1 };
    var MAX_SIMILAR_TRIES = 3;
    var parentReviewState = React.useState(null); var parentReview = parentReviewState[0], setParentReview = parentReviewState[1];
    var similarRecordedRef = React.useRef(null);

    function similarCountFor(q){ return SIMILAR_COUNT[q && q.part] || 1; }

    // origin: câu sai GỐC trong bài vừa làm (luôn quy về câu gốc, kể cả khi
    // bấm \"Làm thêm 1 lượt\" từ kết quả của 1 lượt luyện tương tự).
    function startSimilarDrill(origin){
      var fromSimilar = !!(examSession && examSession.isSimilarDrill);
      var pr;
      if(fromSimilar && parentReview){
        pr = parentReview;
      } else {
        var samePrev = parentReview && parentReview.session === examSession;
        pr = samePrev ? parentReview : { session: examSession, scoreResult: scoreResult, masteryImpact: masteryImpact, status: {}, tries: {}, used: {} };
      }
      var oid = origin.id;
      var tries = pr.tries[oid] || 0;
      // Đã đạt mà muốn luyện thêm -> bắt đầu chu kỳ mới; đang 'help' -> chặn.
      if(pr.status[oid] === 'help'){ alert('Dạng này thầy sẽ hỗ trợ trực tiếp — em luyện các câu sai khác trước nhé.'); return; }
      if(pr.status[oid] === 'pass') tries = 0;
      if(tries >= MAX_SIMILAR_TRIES){ return; }

      var questions = window.PrepScholarEngine.createSimilarDrill(origin, similarCountFor(origin), pr.used[oid] || []);
      if(!questions.length){
        alert('Ngân hàng đề chưa có câu cùng Phần và cùng dạng với câu này — thầy cô đang nạp thêm.');
        return;
      }
      var nextTries = Object.assign({}, pr.tries); nextTries[oid] = tries + 1;
      var nextUsed = Object.assign({}, pr.used); nextUsed[oid] = (pr.used[oid] || []).concat(questions.map(function(q){ return q.id; }));
      var nextStatus = Object.assign({}, pr.status); if(nextStatus[oid] === 'pass') delete nextStatus[oid];
      setParentReview(Object.assign({}, pr, { tries: nextTries, used: nextUsed, status: nextStatus, focusId: oid }));

      var srcItem = pr.scoreResult && pr.scoreResult.perQuestionResults ? pr.scoreResult.perQuestionResults.filter(function(it){ return it.question && it.question.id === oid; })[0] : null;
      var kind = origin.part === 'II' ? 'câu Đúng/Sai' : (origin.part === 'III' ? 'câu trả lời ngắn' : 'câu trắc nghiệm');
      var session = {
        type: 'drill', isSimilarDrill: true, originQ: origin, round: tries + 1,
        sourceLabel: 'Câu ' + (srcItem ? srcItem.idx : '') + ' của bài vừa làm',
        title: 'Luyện tương tự (lượt ' + (tries + 1) + '/' + MAX_SIMILAR_TRIES + '): ' + questions.length + ' ' + kind + ' — ' + (origin.subtopic || origin.topicName || 'cùng dạng'),
        questions: questions, isSubmitted: false, initialTimeSec: questions.length * (origin.part === 'I' ? 120 : 240)
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(session.initialTimeSec);
      setScoreResult(null);
      setMasteryImpact(null);
      try{ window.scrollTo(0, 0); }catch(e){}
    }

    // Kết quả 1 lượt luyện tương tự: đạt / chưa đạt / cần thầy hỗ trợ.
    function similarOutcome(session, result){
      if(!session || !result) return null;
      var total = result.totalQuestions || 0, right = result.correctCount || 0;
      var pass = total <= 1 ? (total === 1 && right === 1) : right >= Math.ceil(total * 2 / 3);
      if(pass) return 'pass';
      return (session.round || 1) >= MAX_SIMILAR_TRIES ? 'help' : 'fail';
    }

    // Ghi nhận kết quả ngay khi 1 lượt luyện tương tự được chấm xong (1 lần).
    React.useEffect(function(){
      if(!examSession || !examSession.isSimilarDrill || !examSession.isSubmitted || !scoreResult) return;
      if(similarRecordedRef.current === examSession) return;
      similarRecordedRef.current = examSession;
      var outcome = similarOutcome(examSession, scoreResult);
      var origin = examSession.originQ;
      if(!origin) return;
      setParentReview(function(pr){
        if(!pr) return pr;
        var st = Object.assign({}, pr.status); st[origin.id] = outcome;
        return Object.assign({}, pr, { status: st });
      });
      if(outcome === 'help' && student && student.id && window.OPC_LIVE && window.OPC_LIVE.saveStudentStats){
        var key = String(origin.nanoId || origin.baiKey || origin.id).replace(/[.\/~*\[\]]/g, '_');
        var entry = {};
        entry[key] = {
          name: origin.subtopic || origin.topicName || 'Dạng bài',
          topicName: origin.topicName || '', part: origin.part || '',
          nanoId: origin.nanoId || null, questionId: origin.id,
          tries: MAX_SIMILAR_TRIES, at: new Date().toISOString()
        };
        window.OPC_LIVE.saveStudentStats(student.id, { helpNeeded: entry });
      }
    }, [scoreResult, examSession]);

    function returnToParentReview(){
      if(!parentReview) return;
      if(examSession && !examSession.isSubmitted){
        askConfirm('Bài luyện tương tự chưa nộp sẽ bị bỏ dở. Quay lại kết quả bài trước?', returnToParentReviewNow, 'Quay lại');
        return;
      }
      returnToParentReviewNow();
    }
    function returnToParentReviewNow(){
      if(!parentReview) return;
      var focus = parentReview.focusId;
      setExamSession(parentReview.session);
      setScoreResult(parentReview.scoreResult);
      setMasteryImpact(parentReview.masteryImpact);
      setTimeout(function(){
        try{
          var el = document.getElementById('ps-sol-' + focus);
          if(el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); else window.scrollTo(0, 0);
        }catch(e){}
      }, 80);
    }
    // Câu sai gốc chưa \"xong\" (chưa đạt và chưa chuyển cho thầy).
    function remainingWrongCount(){
      if(!parentReview || !parentReview.scoreResult) return 0;
      return parentReview.scoreResult.perQuestionResults.filter(function(it){
        var st = it.question && parentReview.status[it.question.id];
        return !it.isFullCorrect && it.question && st !== 'pass' && st !== 'help';
      }).length;
    }

    // Bắt đầu làm 1 đề cá nhân hóa mà GIÁO VIÊN đã giao (từ admin.html) —
    // câu hỏi đã có sẵn trong ae.questions (đúng định dạng QUESTION_BANK,
    // xem toStudentQuestionShape trong admin.html), không cần tạo lại.
    // assignedExamId gắn vào session để attemptRecord lưu lại đề nào đã
    // được giao đã hoàn thành (xem handleSubmitExam).
    function startAssignedExam(ae){
      var questions = ae.questions || [];
      if(!questions.length){
        alert('Đề này chưa có câu hỏi nào.');
        return;
      }
      var session = {
        type: 'assigned',
        title: ae.title || 'Đề cá nhân hóa được giao',
        questions: questions,
        isSubmitted: false,
        initialTimeSec: ae.durationMin ? Number(ae.durationMin) * 60 : questions.length * 120, // SỬA 23/10/2026 — thi thử tháng có giờ làm bài riêng
        assignedExamId: ae.id,
        // THÊM 9/10/2026 — id bản ghi của phiên: lưu tiến độ "làm dở" (Phòng dạy của thầy xem trực tiếp) + nộp bài dùng chung 1 doc
        clientId: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        startedAtIso: new Date().toISOString()
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(ae.durationMin ? Number(ae.durationMin) * 60 : questions.length * 120);
      setScoreResult(null);
      setMasteryImpact(null);
    }
    // THÊM 23/10/2026 — cầu nối cho student-extras.js (banner "Thi thử tháng"): mở đúng đề được giao theo id
    React.useEffect(function(){
      window.OPC_APP_BRIDGE = {
        startAssigned: function(aeId){
          var ae = (assignedExams || []).filter(function(x){ return x.id === aeId; })[0];
          if(ae){ startAssignedExam(ae); return Promise.resolve(true); }
          if(!liveStudentId || !window.OPC_LIVE) return Promise.resolve(false);
          return window.OPC_LIVE.loadAssignedExams(liveStudentId, 40).then(function(list){
            setAssignedExams(list || []);
            var ae2 = (list || []).filter(function(x){ return x.id === aeId; })[0];
            if(ae2){ startAssignedExam(ae2); return true; } return false;
          });
        },
        inExam: function(){ return !!(examSession && !examSession.isSubmitted); }
      };
    });

    // "Xem lại bài làm" của MỘT đề được giao đã hoàn thành — KHÔNG tạo lượt
    // làm bài mới, chỉ dựng lại đúng màn hình KẾT QUẢ (đã dùng chung với lúc
    // vừa nộp bài) từ dữ liệu đã lưu: chấm lại bằng scoreExam(questions,
    // attempt.answers) — attempt.answers là object userAnswers gốc lúc nộp
    // bài (xem handleSubmitExam), nên kết quả tính ra giống hệt lúc đó, không
    // cần lưu lại câu hỏi. reviewOnly:true để màn hình KẾT QUẢ hiện đúng ngữ
    // cảnh "xem lại" (có thêm nút Làm lại) thay vì như vừa nộp bài xong.
    function startAssignedExamReview(ae, attempt){
      var questions = ae.questions || [];
      if(!questions.length || !attempt || !attempt.answers) return;
      var scored = window.PrepScholarEngine.scoreExam(questions, attempt.answers || {});
      setExamSession({
        type: 'assigned',
        title: ae.title || 'Đề cá nhân hóa được giao',
        questions: questions,
        isSubmitted: true,
        reviewOnly: true,
        assignedExamId: ae.id
      });
      setUserAnswers(attempt.answers || {});
      setScoreResult(scored);
      setMasteryImpact(null);
    }

    // ===== THÊM 16/10/2026 — TAB "🕓 LỊCH SỬ" CỦA HỌC SINH =====
    // Liệt kê MỌI lượt đã làm (thích ứng, trọng tâm, đầu vào, thi thử, sổ tay câu sai, đề được giao, bài giấy —
    // cả lượt làm dở) và mở lại đúng màn hình KẾT QUẢ (reviewOnly + fromHistory). Câu hỏi lấy từ đề được giao
    // (nếu là đề giao) hoặc tra trong toàn bộ ngân hàng đã nạp (PrepScholarEngine.getQuestionById).
    var HIST_TYPE_LABEL = { diagnostic: 'Kiểm tra đầu vào', adaptive: 'Luyện tập thích ứng', drill: 'Luyện trọng tâm', exam: 'Thi thử', mock: 'Thi thử', assigned: 'Đề được giao', mistakes: 'Sửa câu sai', paper: 'Bài làm giấy' };
    var histShowAllState = React.useState(false);
    var histShowAll = histShowAllState[0];
    var setHistShowAll = histShowAllState[1];
    var histNoticeState = React.useState(null);
    var histNotice = histNoticeState[0];
    var setHistNotice = histNoticeState[1];
    function histWhen(v){
      try{
        var d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null);
        if(!d || isNaN(d.getTime())) return '';
        return d.toLocaleDateString('vi-VN') + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      }catch(e){ return ''; }
    }
    function histQuestionIds(a){
      if(Array.isArray(a.questionIds) && a.questionIds.length){
        if(!a.partial) return a.questionIds.slice();
        // lượt làm dở: chỉ những câu đã chấm (có trong danh sách đúng/sai)
        var chk = {};
        (a.wrongQuestions || []).concat(a.rightQuestions || []).forEach(function(r){ if(r && r.qId) chk[r.qId] = 1; });
        var only = a.questionIds.filter(function(id){ return chk[id]; });
        return only.length ? only : a.questionIds.slice();
      }
      var seen = {}, out = [];
      Object.keys(a.answers || {}).concat((a.wrongQuestions || []).map(function(r){ return r && r.qId; }), (a.rightQuestions || []).map(function(r){ return r && r.qId; }))
        .forEach(function(id){ if(id && !seen[id]){ seen[id] = 1; out.push(id); } });
      return out;
    }
    function histQuestions(a){
      var aeId = a.assignedExamId || a.liveAssignedExamId || null;
      var ae = aeId ? assignedExams.filter(function(x){ return x.id === aeId; })[0] : null;
      var aeMap = {};
      if(ae) (ae.questions || []).forEach(function(q){ if(q && q.id) aeMap[q.id] = q; });
      var ids = histQuestionIds(a), qs = [], missing = 0;
      ids.forEach(function(id){
        var q = aeMap[id] || (window.PrepScholarEngine.getQuestionById ? window.PrepScholarEngine.getQuestionById(id) : null);
        if(q) qs.push(q); else missing++;
      });
      return { questions: qs, missing: missing, ae: ae };
    }
    function startHistoryReview(a){
      setHistNotice(null);
      if(!a || !a.answers){ setHistNotice('Lượt này được lưu từ trước nên không có đáp án em đã chọn — không xem lại chi tiết được.'); return; }
      var r = histQuestions(a);
      if(!r.questions.length){ setHistNotice('Các câu của lượt này không còn trong ngân hàng đề (thầy đã sửa/xoá đề) — không xem lại được.'); return; }
      var scored = window.PrepScholarEngine.scoreExam(r.questions, a.answers || {});
      setExamSession({
        type: a.type || 'drill',
        title: a.examTitle || (r.ae && r.ae.title) || HIST_TYPE_LABEL[a.type] || 'Lượt luyện tập',
        questions: r.questions,
        isSubmitted: true,
        reviewOnly: true,
        fromHistory: true,
        historyPartial: !!a.partial,
        historyMissing: r.missing,
        assignedExamId: (r.ae && a.assignedExamId) ? r.ae.id : null
      });
      setUserAnswers(a.answers || {});
      setScoreResult(scored);
      setMasteryImpact(null);
      try{ window.scrollTo(0, 0); }catch(e){}
    }
    // THÊM 1/12/2026 — "🖨 In / Lưu PDF" màn kết quả đang mở (vừa nộp hoặc xem lại từ Lịch sử). wrongOnly: chỉ in câu sai.
    function printResultPdf(wrongOnly){
      if(!window.OPC_PRINT || !examSession || !scoreResult) return;
      var items = scoreResult.perQuestionResults || [];
      var keyRows = items.filter(function(it){ return !wrongOnly || !it.isFullCorrect; }).map(function(it){
        var q = it.question || {}, mine = '', key = '';
        if(it.part === 'I'){ mine = it.userChoice === 'Chưa chọn' ? '' : it.userChoice; key = it.correctKey; }
        else if(it.part === 'II'){
          mine = window.OPC_PRINT.tfString(q.statements, function(st){ return (it.userStmts || {})[st.key]; });
          key = window.OPC_PRINT.tfString(q.statements, function(st){ return st.isTrue; });
        } else { mine = it.userAnswer == null ? '' : String(it.userAnswer); key = it.correctAnswer == null ? '' : String(it.correctAnswer).replace('.', ','); }
        return { n: it.idx, part: it.part, mine: mine, key: key, ok: !!it.isFullCorrect };
      });
      window.OPC_PRINT.print({
        target: document.getElementById('ps-result-print'),
        title: examSession.title || 'Bài làm',
        wrongOnly: !!wrongOnly,
        info: [['Học sinh', student && student.name], ['Lớp', (student && student.lop) || (window.OPC_CURRENT_STUDENT && window.OPC_CURRENT_STUDENT.lop)],
          ['Điểm', scoreResult.scaledScore10.toFixed(2) + '/10'], ['Đúng', scoreResult.correctCount + '/' + scoreResult.totalQuestions + ' câu']],
        keyRows: keyRows
      });
    }
    function renderHistoryTab(){
      var list = attempts.filter(function(a){ return a && a.type !== 'ping'; });
      if(!list.length){
        return h('div', { style: { textAlign: 'center', padding: '40px', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--line)' } },
          h('div', { style: { fontSize: '2.5rem', marginBottom: '10px' } }, '🕓'),
          h('h4', null, 'Em chưa có lượt luyện tập nào'),
          h('p', { style: { color: 'var(--muted)', fontSize: '0.85rem', marginTop: '4px' } }, 'Mỗi lần em làm bài (kể cả làm dở), lượt đó sẽ hiện ở đây để em xem lại.'));
      }
      var WT = window.OPC_WALKTHROUGH;
      var shown = histShowAll ? list : list.slice(0, 20);
      return h('div', null,
        h('p', { style: { color: 'var(--muted)', fontSize: '0.85rem', margin: '0 0 12px' } },
          'Các lượt em đã làm, mới nhất ở trên. Bấm "Xem lại" để xem từng câu, đáp án em chọn, lời giải và video thầy chữa.'),
        histNotice ? h('div', { role: 'alert', style: { marginBottom: '12px', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-2)', fontSize: '0.88rem' } }, histNotice) : null,
        shown.map(function(a){
          var wrongIds = (a.wrongQuestions || []).map(function(r){ return r && r.qId; }).filter(Boolean);
          var withVideo = WT ? wrongIds.filter(function(id){ return !!WT.forQuestion({ id: id }); }) : [];
          var seenN = withVideo.filter(isVideoSeen).length;
          var score = a.partial ? null : (typeof a.scaledScore10 === 'number' ? a.scaledScore10 : null);
          return h('div', { key: a.id, className: 'ps-solution-card ' + (a.partial ? '' : (score != null && score >= 8 ? 'correct' : '')), style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' } },
            h('div', { style: { minWidth: 0 } },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' } },
                h('span', { className: 'ps-q-badge' }, HIST_TYPE_LABEL[a.type] || 'Luyện tập'),
                a.examTitle ? h('b', { style: { fontSize: '0.92rem' } }, a.examTitle) : null,
                a.partial ? h('span', { className: 'ps-assigned-status pending' }, '⏸ Làm dở') :
                  (score != null ? h('span', { className: 'ps-assigned-status done' }, score.toFixed(2) + '/10') : null)),
              h('div', { style: { fontSize: '0.8rem', color: 'var(--ink-2)' } },
                histWhen(a.createdAt) + ' · Đúng ' + (a.correctCount != null ? a.correctCount : '—') + '/' + (a.totalQuestions != null ? a.totalQuestions : '—') + ' câu' +
                (withVideo.length ? ' · 🎥 đã xem lại ' + seenN + '/' + withVideo.length + ' câu sai có video thầy chữa' : ''))),
            h('button', { type: 'button', className: 'btn ' + (withVideo.length > seenN ? 'btn-primary' : 'btn-secondary'), disabled: !a.answers,
              title: a.answers ? '' : 'Lượt cũ không lưu đáp án — không xem lại chi tiết được',
              onClick: function(){ startHistoryReview(a); } }, '👁 Xem lại'));
        }),
        list.length > 20 ? h('button', { type: 'button', className: 'btn btn-secondary', style: { marginTop: '6px' }, onClick: function(){ setHistShowAll(!histShowAll); } },
          histShowAll ? 'Thu gọn' : 'Xem tất cả ' + list.length + ' lượt') : null);
    }

    // Bước 3 (Luyện tập tức thì) của quy trình Vá lỗi — giống startNanoDrill
    // nhưng gắn thêm fromRemediation:true để giữ khoá thanh điều hướng cho
    // tới khi nộp bài, và đặt tiêu đề đúng ngữ cảnh "vá lỗi" thay vì "luyện Tag".
    function startRemediationPractice(nano){
      var questions = window.PrepScholarEngine.createNanoDrill(nano.id, 5);
      if(!questions.length){
        alert('Ngân hàng đề chưa có câu hỏi nào gắn Tag này — thầy cô cần nạp thêm đề.');
        setRemediation(null);
        return;
      }
      var session = { type: 'drill', title: 'Vá lỗi kiến thức: ' + nano.name, questions: questions, isSubmitted: false, fromRemediation: true, initialTimeSec: questions.length * 120 };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(questions.length * 120);
      setScoreResult(null);
      setMasteryImpact(null);
      setRemediation(null);
    }

    // ============================================================
    // THÊM 6/10/2026 — THẺ "NHIỆM VỤ HÔM NAY" trên Trang chủ (kế hoạch tính trong buildDailyPlan, prepscholar.js).
    // Kèm 1 dòng mẹo "Thêm vào Màn hình chính" (chỉ hiện trên điện thoại/máy tính bảng khi chưa mở dạng app,
    // tắt được; nhớ lựa chọn bằng localStorage — lỗi/bị chặn thì chỉ hiện lại lần sau, không ảnh hưởng gì).
    // ============================================================
    function installTipText(){
      try{
        var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
        if(standalone) return null;
        if(window.localStorage && window.localStorage.getItem('faradayInstallTipDismissed') === '1') return null;
        var ua = navigator.userAgent || '';
        if(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Mẹo: bấm nút Chia sẻ trong Safari → "Thêm vào Màn hình chính" để mở FaradayAI như một app, không cần gõ địa chỉ.';
        if(/Android/.test(ua)) return 'Mẹo: bấm menu ⋮ của trình duyệt → "Thêm vào màn hình chính" (hoặc "Cài đặt ứng dụng") để mở FaradayAI như một app.';
      }catch(e){}
      return null;
    }
    function renderDailyMissionCard(redTags){
      // attempts chưa tải xong nhưng em đã có lịch sử -> chưa hiện (tránh nháy "Làm bài kiểm tra đầu vào" sai)
      if(!attempts.length && (student.completedExamsCount || 0) > 0) return null;
      var plan = window.PrepScholarEngine.buildDailyPlan({ redTags: redTags, mistakeLog: mistakeLog, attempts: attempts });
      var tip = installTipText();
      function run(task){
        if(task.key === 'diagnostic') startExam('diagnostic');
        else if(task.key === 'review') startMistakeDrill();
        else if(task.key === 'fix'){
          var nano = task.nanoId && window.OPC_NANO ? window.OPC_NANO.getNano(task.nanoId) : null;
          if(nano) startRemediation(nano); else startAdaptiveDrill(5);
        }
        else if(task.key === 'adaptive') startAdaptiveDrill(task.count);
      }
      return h('div', { className: 'ps-daily-card', style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '14px 16px', marginBottom: '16px' } },
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' } },
          h('div', null,
            h('div', { style: { fontWeight: 700, fontSize: '1rem' } }, '🎯 Bài thầy giao 10 phút mỗi ngày'), // SỬA 1/12/2026 — trước là "Nhiệm vụ hôm nay" (em quen làm đủ 100% khi là bài thầy giao)
            h('div', { style: { fontSize: '0.8rem', color: 'var(--ink-2)', marginTop: '2px' } },
              plan.allDone ? 'Em đã xong bài thầy giao hôm nay — giỏi lắm! 🎉' : ('Khoảng ' + plan.totalMinutes + ' phút · xong ' + plan.doneCount + '/' + plan.tasks.length + ' việc'))),
          plan.streakDays > 0 ? h('span', { title: 'Số ngày liên tiếp em có làm bài', style: { fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-strong, #8a5410)', background: 'color-mix(in srgb, var(--accent, #9e641a) 12%, transparent)', padding: '4px 10px', borderRadius: '999px' } }, '🔥 ' + plan.streakDays + ' ngày liên tiếp') : null),
        h('div', { style: { marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' } },
          plan.tasks.map(function(task){
            return h('div', { key: task.key, style: { display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 10px', border: '1px solid var(--line)', borderRadius: '10px', opacity: task.done ? 0.65 : 1 } },
              h('span', { style: { fontSize: '1.1rem', width: '22px', textAlign: 'center' } }, task.done ? '✅' : '⬜'),
              h('div', { style: { flex: 1, minWidth: 0 } },
                h('div', { style: { fontWeight: 600, fontSize: '0.9rem', textDecoration: task.done ? 'line-through' : 'none' } }, task.title),
                h('div', { style: { fontSize: '0.76rem', color: 'var(--muted)' } }, task.sub + ' · ~' + task.minutes + ' phút')),
              task.done ? null : h('button', { type: 'button', className: 'btn btn-primary', style: { fontSize: '0.8rem', padding: '6px 12px', whiteSpace: 'nowrap' }, onClick: function(){ run(task); } }, 'Làm ngay ➔'));
          })),
        tip ? h('div', { style: { marginTop: '10px', fontSize: '0.76rem', color: 'var(--ink-2)', display: 'flex', gap: '8px', alignItems: 'flex-start' } },
          h('span', { style: { flex: 1 } }, '📲 ' + tip),
          h('button', { type: 'button', 'aria-label': 'Tắt mẹo', style: { border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--muted)', fontSize: '0.9rem' },
            onClick: function(){ try{ window.localStorage.setItem('faradayInstallTipDismissed', '1'); }catch(e){} setInstallTipTick(function(v){ return v + 1; }); } }, '✕')) : null
      );
    }

    // Điểm vào quy trình Vá lỗi từ 1 Tag màu Đỏ — tự bỏ qua bước 1/2 nếu
    // Tag đó chưa có videoUrl/conceptCard thật (xem ghi chú ở nano-map.js).
    function startRemediation(nano){
      if(nano.videoUrl){ setRemediation({ nano: nano, phase: 'video' }); }
      else if(nano.conceptCard){ setRemediation({ nano: nano, phase: 'concept' }); }
      else { startRemediationPractice(nano); }
    }

    function remediationNext(){
      if(!remediation) return;
      var nano = remediation.nano;
      if(remediation.phase === 'video' && nano.conceptCard){ setRemediation({ nano: nano, phase: 'concept' }); }
      else { startRemediationPractice(nano); }
    }

    function remediationExit(){
      setRemediation(null);
    }

    // Màn hình khoá riêng cho bước 1 (Video) / bước 2 (Concept Card) của quy
    // trình Vá lỗi — bước 3 (luyện tập) tái dùng nguyên màn hình làm bài có
    // sẵn (examSession.type === 'drill'), không vẽ lại.
    function renderRemediationStep(rem){
      var nano = rem.nano;
      var bai = (window.OPC_NANO && window.OPC_NANO.getBai) ? window.OPC_NANO.getBai(nano.baiKey) : null;
      var chuDe = (bai && window.OPC_NANO.getChuDe) ? window.OPC_NANO.getChuDe(bai.chuDeKey) : null;
      var totalSteps = 1 + (nano.videoUrl ? 1 : 0) + (nano.conceptCard ? 1 : 0);
      var stepNo = rem.phase === 'video' ? 1 : (nano.videoUrl ? 2 : 1);

      return h('div', { className: 'ps-remediation-screen' },
        h('div', { className: 'ps-remediation-step-badge' },
          '🔒 Bước ' + stepNo + '/' + totalSteps + ' · ' + (rem.phase === 'video' ? 'Xem Video Nano' : 'Thẻ ghi nhớ (Concept Card)')),
        h('h3', { style: { fontFamily: 'Literata, serif', margin: '10px 0 2px' } }, nano.name),
        h('p', { style: { fontSize: '0.82rem', color: 'var(--muted)', marginBottom: '18px' } },
          (chuDe ? chuDe.name + ' · ' : '') + (bai ? bai.name : '')),

        rem.phase === 'video'
          ? h('div', { className: 'ps-remediation-card-block' },
              h('p', { style: { fontSize: '0.86rem', marginBottom: '14px' } }, 'Xem hết video ngắn (3-5 phút) rồi quay lại bấm nút bên dưới để tiếp tục.'),
              h('a', { href: nano.videoUrl, target: '_blank', rel: 'noopener noreferrer', className: 'btn btn-primary' }, '▶️ Mở Video Nano 3 phút')
            )
          : (function(){
              var card = nano.conceptCard || {};
              var rows = [];
              if(card.formula) rows.push(h('div', { key: 'f', className: 'ps-remediation-card-block' }, h('b', null, 'Công thức: '), renderLatexText(card.formula)));
              if(card.note) rows.push(h('div', { key: 'n', className: 'ps-remediation-card-block' }, h('b', null, 'Ghi nhớ: '), renderLatexText(card.note)));
              if(card.example) rows.push(h('div', { key: 'e', className: 'ps-remediation-card-block' }, h('b', null, 'Ví dụ mẫu: '), renderLatexText(card.example)));
              return rows.length ? rows : h('div', { className: 'ps-remediation-card-block' }, 'Thầy cô đang chuẩn bị nội dung thẻ ghi nhớ cho Tag này.');
            })(),

        h('div', { style: { marginTop: '22px', display: 'flex', gap: '10px', flexWrap: 'wrap' } },
          h('button', { type: 'button', className: 'btn btn-primary', onClick: remediationNext },
            (stepNo < totalSteps ? 'Tiếp tục ➔' : 'Bắt đầu luyện tập (5 câu) ➔')),
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: remediationExit }, 'Thoát')
        )
      );
    }

    // Thẻ Cấp độ/XP (gamification) trên Trang chủ — Cấp/XP suy từ khối
    // lượng luyện tập thật (window.PrepScholarEngine.computeLevelXP), danh
    // xưng "Chiến Binh ..." đổi theo "chương hiện tại" (chủ đề đầu chương
    // trình chưa đạt Xanh — getCurrentChuDe). "Xem nhật ký chẩn đoán" mở
    // đúng tab Bản đồ kiến thức (chưa có trang nhật ký lịch sử riêng).
    function renderLevelXPCard(stu){
      var lx = stu.levelXp || { totalXP: 0, level: 1, xpIntoLevel: 0, xpForNextLevel: 2000 };
      var chuDeInfo = window.PrepScholarEngine.CHU_DE_MAP[stu.currentChuDe] || {};
      var pct = Math.max(0, Math.min(100, Math.round((lx.xpIntoLevel / (lx.xpForNextLevel || 2000)) * 100)));
      return h('div', { className: 'ps-level-card' },
        h('div', { className: 'ps-level-top' },
          h('div', { className: 'ps-level-badge' }, 'Cấp ' + lx.level),
          h('div', { className: 'ps-level-titles' },
            h('div', { className: 'ps-level-title' }, chuDeInfo.warriorTitle || 'Chiến Binh FaradayAI'),
            h('div', { className: 'ps-level-xp-text' }, lx.xpIntoLevel + ' / ' + lx.xpForNextLevel + ' XP')
          )
        ),
        h('div', { className: 'ps-level-xp-bar' }, h('div', { className: 'ps-level-xp-fill', style: { width: pct + '%' } })),
        h('div', { className: 'ps-level-meta' },
          h('span', null, 'Chương hiện tại: ', h('b', null, chuDeInfo.name || '—')),
          h('button', { type: 'button', className: 'ps-level-log-link', onClick: function(){ setTab('map'); setExamSession(null); } }, 'Xem nhật ký chẩn đoán ›')
        )
      );
    }

    // Luyện lại cả 1 "Bài" — nút trên lưới 16 Bài của Trang chủ Học sinh.
    function startBaiDrill(baiKey, baiName){
      var questions = window.PrepScholarEngine.createBaiDrill(baiKey, 6);
      if(!questions.length){
        if(window.PrepScholarEngine.isBaiLocked && window.PrepScholarEngine.isBaiLocked(baiKey)){
          alert('🔒 Bài này chưa được mở — chờ thầy cô mở bài.');
          return;
        }
        alert('Ngân hàng đề chưa có câu hỏi nào cho Bài này — thầy cô cần nạp thêm đề.');
        return;
      }
      var session = { type: 'drill', title: 'Luyện Bài: ' + baiName, questions: questions, isSubmitted: false, initialTimeSec: questions.length * 120 };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(questions.length * 120);
      setScoreResult(null);
      setMasteryImpact(null);
    }

    // Bắt đầu một bài Kiểm tra Chẩn đoán hoặc Thi thử
    function startExam(type){
      var questions = [];
      var title = '';
      var timeSec = 1500;

      if(type === 'diagnostic'){
        questions = window.PrepScholarEngine.createDiagnosticExam();
        title = 'Bài kiểm tra đầu vào (Diagnostic Test) — 28 câu chuẩn cấu trúc 2025-2026';
        timeSec = 40 * 60;
      } else if(type === 'rolling'){
        // THÊM 28/9/2026 — Đề cuốn chiếu: 18 ABCD + 4 Đúng/Sai + 6 trả lời
        // ngắn, CHỈ từ chương đã mở. Thiếu câu phần nào thì báo rõ, KHÔNG
        // mượn câu chương khác.
        var rolling = window.PrepScholarEngine.createRollingExam();
        if(!rolling.ok){
          alert('Chưa tạo được Đề cuốn chiếu — ngân hàng đề của các chương đã mở (' + chapterNamesText(rolling.chapters) + ') chưa đủ câu:\n' +
            rolling.shortages.map(function(sh){ return '• ' + sh.label + ': thiếu ' + sh.missing + ' câu (cần ' + sh.need + ', hiện có ' + sh.have + ')'; }).join('\n') +
            '\n\nHệ thống không lấy câu của chương chưa mở để bù — báo thầy cô nạp thêm đề.');
          return;
        }
        questions = rolling.questions;
        title = 'Đề cuốn chiếu — ' + chapterNamesText(rolling.chapters);
        timeSec = 50 * 60;
      } else {
        if(!hasAllChapters){
          alert('Đề chuẩn BGD đầy đủ sẽ mở khi đã học đủ 4 chương.');
          return;
        }
        // SỬA 18/11/2026 — trước đây lấy CẢ ngân hàng (QUESTION_BANK.slice(0)) nên đề có hàng nghìn câu.
        // Nay bốc đúng cấu trúc Bộ 18 ABCD + 4 Đúng/Sai + 6 trả lời ngắn, phủ rộng nano, không cắt chùm.
        var mock = window.PrepScholarEngine.createRollingExam();
        if(!mock.ok){
          alert('Chưa tạo được Đề chuẩn BGD — ngân hàng đề chưa đủ câu:\n' +
            mock.shortages.map(function(sh){ return '• ' + sh.label + ': thiếu ' + sh.missing + ' câu (cần ' + sh.need + ', hiện có ' + sh.have + ')'; }).join('\n'));
          return;
        }
        questions = mock.questions;
        title = 'Đề thi thử chuẩn cấu trúc Bộ GD&ĐT 2025 - 2026';
        timeSec = 40 * 60;
      }

      var session = {
        type: type,
        title: title,
        questions: questions,
        isSubmitted: false,
        initialTimeSec: timeSec
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(timeSec);
      setScoreResult(null);
      setMasteryImpact(null);
    }

    // Bắt đầu làm lại các câu sai trong Mistake Log — SỬA 25/9/2026: chỉ lấy
    // các câu THẬT SỰ ĐANG ĐẾN/QUÁ HẠN (dueNow === true) theo đúng chu kỳ
    // giãn cách 1-3-7-14 ngày, không lấy toàn bộ mistakeLog (trước đây lấy
    // hết, kể cả câu còn đang "nghỉ" chưa tới hạn ôn — sai tinh thần Spaced
    // Repetition: ôn quá sớm không giúp ghi nhớ dài hạn tốt hơn).
    function startMistakeDrill(){
      var dueItems = mistakeLog.filter(function(m){ return m.dueNow; });
      var questions = dueItems.map(function(m){ return m.question; }).filter(Boolean);
      if(!questions.length){
        if(mistakeLog.length){
          alert('Hiện chưa có câu nào đến hạn ôn tập! Các câu sai gần đây vẫn đang trong chu kỳ giãn cách (1-3-7-14 ngày) — quay lại sau nhé.');
        } else {
          alert('Sổ tay câu sai hiện đang trống! Tuyệt vời, bạn đã giải quyết hết câu sai.');
        }
        return;
      }
      var session = {
        type: 'mistakes',
        title: 'Luyện lại Sổ tay câu sai (Spaced Repetition)',
        questions: questions,
        isSubmitted: false,
        initialTimeSec: questions.length * 150
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(questions.length * 150);
      setScoreResult(null);
      setMasteryImpact(null);
    }

    // Bắt đầu Luyện tập thích ứng thời gian thực (CAT-lite): chọn câu ĐẦU
    // TIÊN dựa trên mastery-theo-Tag hiện tại của học sinh (nanoMastery thật
    // nếu đã từng luyện, mức trung lập 50 cho Tag chưa từng kiểm tra).
    // SỬA 6/10/2026 — count (tuỳ chọn, SỐ): độ dài phiên (mặc định 12). "Nhiệm vụ hôm nay" và nút "5 câu" dùng 5 câu — hợp
    // với cách dạy theo cụm 5 câu. Hàm này cũng gắn trực tiếp vào onClick nên tham số đầu có thể là sự kiện chuột.
    function startAdaptiveDrill(count){
      var targetCount = (typeof count === 'number' && count > 0) ? count : ADAPTIVE_TARGET_COUNT;
      // THÊM 16/11/2026 — dữ liệu chưa tải xong (ngân hàng đề hoặc cấu hình chương mở/khoá): chưa chọn câu được.
      // Ghi nhớ yêu cầu, hiện "Đang tải…" rồi tự bắt đầu khi xong; nếu đã lỗi mạng thì tự tải lại luôn.
      if(!((bankIsLive || bankEmpty) && curriculum.loaded)){
        setPendingAdaptive({ count: (typeof count === 'number' && count > 0) ? count : null });
        if(bankFailed) setBankReloadTick(function(t){ return t + 1; });
        return;
      }
      var seedMastery = Object.assign({}, student.nanoMastery || {});
      var firstQ = window.PrepScholarEngine.pickAdaptiveQuestion(seedMastery, {});
      adaptiveRootRef.current = {};
      var firstInfo = window.PrepScholarEngine.getLastPickInfo && window.PrepScholarEngine.getLastPickInfo();
      if(firstQ && firstInfo && firstInfo.redirected) adaptiveRootRef.current[firstQ.id] = firstInfo;
      if(!firstQ){
        // SỬA 16/11/2026 — chỉ tới đây khi dữ liệu ĐÃ tải xong mà thật sự không có câu gắn nano trong các chương đang mở.
        alert('Các chương em đang học chưa có câu hỏi cho phần luyện thích ứng. Em thử "Thi thử & Chẩn đoán" hoặc "Sổ tay câu sai" trước, và báo thầy biết nhé.');
        return;
      }
      var session = {
        type: 'adaptive',
        title: 'Luyện tập thích ứng thời gian thực',
        questions: [firstQ],
        isSubmitted: false,
        targetCount: targetCount,
        clientId: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), // THÊM 7/10/2026 — id bản ghi của phiên (lưu tiến độ + nộp bài dùng chung)
        startedAtIso: new Date().toISOString(),
        // SỬA 14/11/2026 — trần phiên 3 phút/câu (trước 90 giây): giờ đây là LƯỚI AN TOÀN, không phải áp lực — thời gian
        // đọc lời giải + phân tích AI nằm trong đó. Tốc độ thật đo bằng đồng hồ TỪNG CÂU (adaptiveClockRef).
        initialTimeSec: targetCount * 180
      };
      setExamSession(session);
      setUserAnswers({});
      setFlagged({});
      setCurQIdx(0);
      setTimeLeft(targetCount * 180);
      adaptiveTimesRef.current = {};
      adaptiveLastSpeedRef.current = null;
      adaptiveClockStart(firstQ.id);
      setScoreResult(null);
      setMasteryImpact(null);
      setAdaptiveNanoMastery(seedMastery);
      setAdaptiveChecked(false);
      setAdaptiveLastResult(null);
      // Xin AI sắp xếp ưu tiên Tag cho các câu TIẾP THEO (không chặn câu đầu
      // tiên — câu đầu luôn dùng ngay thuật toán rule-based ở trên).
      fetchAiAdaptivePriority(seedMastery);
    }

    // THÊM 7/10/2026 — LƯU TIẾN ĐỘ LUYỆN THÍCH ỨNG SAU MỖI CÂU ĐÃ CHẤM. Trước đây chỉ lưu khi nộp (đủ số câu hoặc bấm "Dừng &
    // chấm điểm") nên em đóng trang giữa chừng là MẤT hết, admin cũng không thấy em đã làm gì. Nay mỗi câu chấm xong ghi bản
    // "làm dở" (partial:true) vào đúng doc students/{id}/attempts/{clientId}; khi nộp bài, bản ghi đầy đủ cùng clientId ghi đè.
    // Lỗi mạng: saveAttempt tự giữ bản ghi trên máy và lưu lại sau (xem opc-live-data.js) — không làm phiền em bằng cảnh báo.
    function saveAdaptiveProgress(sessQuestions, answersNow){
      if(!student || !student.isLive || !window.OPC_LIVE || !window.OPC_LIVE.saveAttempt) return;
      if(!examSession || !examSession.clientId || !sessQuestions || !sessQuestions.length) return;
      var scoredP = window.PrepScholarEngine.scoreExam(sessQuestions, answersNow);
      var lists = buildAttemptQuestionLists(scoredP);
      var rec = {
        clientId: examSession.clientId,
        createdAt: examSession.startedAtIso || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        type: 'adaptive',
        partial: true,
        targetCount: examSession.targetCount || null, // THÊM 7/10/2026 — để Phòng dạy online hiện tiến độ "câu 3/5"
        topicKey: null,
        assignedExamId: null,
        scaledScore10: scoredP.scaledScore10,
        correctCount: scoredP.correctCount,
        totalQuestions: scoredP.totalQuestions,
        topicStats: scoredP.topicStats,
        wrongQuestions: lists.wrongQuestions,
        rightQuestions: lists.rightQuestions,
        answers: answersNow,
        questionIds: sessQuestions.map(function(q){ return q.id; }),
        hints: socraticHintsOf() // THÊM 29/10/2026 — lượt gợi mở Socratic theo câu
      };
      var firstOfSession = sessQuestions.length === 1;
      window.OPC_LIVE.saveAttempt(student.id, rec).then(function(r){
        if(r && r.ok === false) console.warn('Chưa lưu được tiến độ luyện thích ứng (sẽ tự thử lại):', r.error);
        // lần chấm đầu tiên của phiên: đánh dấu "em vừa hoạt động" để admin/Hàng nhắc học không coi em là chưa làm bài
        if(firstOfSession && window.OPC_LIVE.touchActivity) window.OPC_LIVE.touchActivity(student.id);
      });
    }

    // THÊM 9/10/2026 — LƯU TIẾN ĐỘ ĐỀ THẦY GIAO khi em đang làm (để tab "🎓 Phòng dạy" của thầy thấy em đang ở câu mấy,
    // câu nào đã làm sai). Chỉ chấm các câu EM ĐÃ TRẢ LỜI; lưu chậm 2 giây sau lần chọn cuối (tránh ghi liên tục).
    // assignedExamId để null + liveAssignedExamId = id đề: bản dở KHÔNG bị coi là "đã làm đề giao" ở trang học sinh;
    // khi nộp bài, bản ghi đầy đủ cùng clientId ghi đè (assignedExamId thật).
    var assignedSaveTimerRef = React.useRef(0);
    function answeredOf(qs, answersNow){
      return (qs || []).filter(function(q){
        var ua = answersNow ? answersNow[q.id] : undefined;
        if(ua === undefined || ua === null || ua === '' || ua === 'Chưa chọn') return false;
        if(typeof ua === 'object') return Object.keys(ua).length > 0;
        return String(ua).trim() !== '';
      });
    }
    function saveAssignedProgress(sess, answersNow){
      if(!student || !student.isLive || !window.OPC_LIVE || !window.OPC_LIVE.saveAttempt) return;
      if(!sess || sess.type !== 'assigned' || sess.isSubmitted || sess.reviewOnly || !sess.clientId) return;
      var done = answeredOf(sess.questions, answersNow);
      if(!done.length) return;
      var scoredP = window.PrepScholarEngine.scoreExam(done, answersNow);
      var lists = buildAttemptQuestionLists(scoredP);
      var rec = {
        clientId: sess.clientId,
        createdAt: sess.startedAtIso || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        type: 'assigned',
        partial: true,
        targetCount: sess.questions.length,
        topicKey: null,
        assignedExamId: null,
        liveAssignedExamId: sess.assignedExamId || null,
        examTitle: sess.title || '',
        scaledScore10: scoredP.scaledScore10,
        correctCount: scoredP.correctCount,
        totalQuestions: scoredP.totalQuestions,
        topicStats: scoredP.topicStats,
        wrongQuestions: lists.wrongQuestions,
        rightQuestions: lists.rightQuestions,
        answers: answersNow,
        questionIds: sess.questions.map(function(q){ return q.id; })
      };
      window.OPC_LIVE.saveAttempt(student.id, rec).then(function(r){
        if(r && r.ok === false) console.warn('Chưa lưu được tiến độ đề được giao (sẽ tự thử lại):', r.error);
      });
    }
    React.useEffect(function(){
      if(!examSession || examSession.type !== 'assigned' || examSession.isSubmitted || examSession.reviewOnly) return;
      var sess = examSession, ans = userAnswers;
      if(assignedSaveTimerRef.current) clearTimeout(assignedSaveTimerRef.current);
      assignedSaveTimerRef.current = setTimeout(function(){
        assignedSaveTimerRef.current = 0;
        if(submittedSessionRef.current === sess) return; // đã nộp — bản nộp đầy đủ đã/đang ghi
        saveAssignedProgress(sess, ans);
      }, 2000);
      return function(){ if(assignedSaveTimerRef.current){ clearTimeout(assignedSaveTimerRef.current); assignedSaveTimerRef.current = 0; } };
    }, [userAnswers, examSession]);

    // Chấm NGAY câu hỏi thích ứng hiện tại (câu cuối cùng trong
    // examSession.questions) và cập nhật adaptiveNanoMastery tức thì — đây
    // chính là bước "thích ứng trong lúc làm bài" mà Diagnostic/Drill/Thi thử
    // không có (các chế độ đó chỉ cập nhật Mastery SAU KHI nộp cả bài).
    function handleCheckAdaptiveAnswer(){
      if(!examSession || examSession.type !== 'adaptive') return;
      var curQ = examSession.questions[examSession.questions.length - 1];
      if(!curQ || adaptiveChecked) return;
      var scored = window.PrepScholarEngine.scoreExam([curQ], userAnswers);
      var res = scored.perQuestionResults[0];
      if(!res) return;
      // THÊM 14/11/2026 — dừng đồng hồ câu này, so với thời gian chuẩn → tín hiệu tốc độ (chỉ chạy ngầm, không hiện cho em)
      adaptiveClockPause();
      var usedSec = Math.max(1, Math.round(adaptiveClockMs() / 1000));
      adaptiveTimesRef.current[curQ.id] = usedSec;
      setAdaptiveElapsed(usedSec);
      var speed = window.PrepScholarEngine.speedClassOf(usedSec, curQ);
      adaptiveLastSpeedRef.current = { qId: curQ.id, correct: !!res.isFullCorrect, speed: speed };
      setAdaptiveNanoMastery(function(prev){
        // SỬA 5/10/2026 — câu có 2-3 nano-point: cập nhật TẤT CẢ (bumpNanoMastery chia mức trừ khi sai)
        var ids = window.PrepScholarEngine.nanoIdsOf(curQ);
        if(!ids.length) return prev;
        var next = Object.assign({}, prev);
        ids.forEach(function(nid){
          var cur = (next[nid] != null) ? next[nid] : window.PrepScholarEngine.MASTERY_NEUTRAL_START;
          next[nid] = window.PrepScholarEngine.bumpNanoMastery(cur, res.isFullCorrect, curQ.level, ids.length, speed);
        });
        return next;
      });
      setAdaptiveLastResult(res);
      setAdaptiveChecked(true);
      saveAdaptiveProgress(examSession.questions, userAnswers);
    }

    // Chọn và nối thêm câu hỏi TIẾP THEO dựa trên adaptiveNanoMastery vừa cập
    // nhật — hoặc kết thúc lượt (đủ số câu mục tiêu, hoặc ngân hàng đề đã hết
    // câu khả dụng) bằng đúng luồng chấm/lưu/đồng bộ sẵn có (handleSubmitExam).
    function handleNextAdaptiveQuestion(){
      if(!examSession || examSession.type !== 'adaptive') return;
      if(examSession.questions.length >= (examSession.targetCount || ADAPTIVE_TARGET_COUNT)){
        handleSubmitExam();
        return;
      }
      var askedIds = {};
      examSession.questions.forEach(function(q){ askedIds[q.id] = true; });
      var lastQ = examSession.questions[examSession.questions.length - 1];
      var ls = adaptiveLastSpeedRef.current;
      var nextQ = window.PrepScholarEngine.pickAdaptiveQuestion(adaptiveNanoMastery, askedIds, aiAdaptive.priority,
        (ls && lastQ && ls.qId === lastQ.id) ? { lastQ: lastQ, lastCorrect: ls.correct, lastSpeed: ls.speed } : null);
      var nextInfo = window.PrepScholarEngine.getLastPickInfo && window.PrepScholarEngine.getLastPickInfo();
      if(nextQ && nextInfo && nextInfo.redirected) adaptiveRootRef.current[nextQ.id] = nextInfo;
      if(!nextQ){
        handleSubmitExam(); // Hết câu hỏi khả dụng — vẫn chấm/lưu bình thường với số câu đã làm
        return;
      }
      setExamSession(function(prev){
        return Object.assign({}, prev, { questions: prev.questions.concat([nextQ]) });
      });
      setCurQIdx(function(i){ return i + 1; });
      adaptiveClockStart(nextQ.id);
      setAdaptiveChecked(false);
      setAdaptiveLastResult(null);
    }

    // THÊM 1/10/2026 — phần "tải lại lịch sử -> tính lại mastery/sổ câu sai -> đẩy student_stats cho admin"
    // sau khi 1 lượt làm bài ĐÃ LƯU được. Tách ra để dùng chung cho: nộp bài lần đầu, bấm "Lưu lại", và
    // tự lưu bài tồn sau khi đăng nhập — nếu thiếu bước này, bài lưu muộn sẽ KHÔNG cập nhật student_stats
    // (admin vẫn không thấy em đã làm bài).
    function applyAttemptsAndSync(studentId, attempts){
      if(!attempts) return;
      setAttempts(attempts);
      var stats = window.PrepScholarEngine.computeStudentStatsFromAttempts(attempts, student && student.khoi);
      setStudent(function(prev){
        if(!prev || prev.id !== studentId) return prev;
        return Object.assign({}, prev, {
          mastery: Object.assign({}, prev.mastery, stats.mastery),
          predicted: stats.predicted, // SỬA 16/10/2026 — null = chưa đủ dữ liệu (không giữ số cũ)
          prediction: stats.prediction || null,
          nanoMastery: stats.nanoMastery,
          radar5: stats.radar5 || prev.radar5,
          levelXp: stats.levelXp || prev.levelXp,
          currentChuDe: stats.currentChuDe || prev.currentChuDe
        });
      });
      var withQ = stats.mistakeLog.map(function(m){
        return Object.assign({}, m, { question: window.PrepScholarEngine.QUESTION_BANK.filter(function(q){ return q.id === m.qId; })[0] });
      });
      setMistakeLog(withQ);
      // Hoàn thành đề được giao: dùng danh sách assignedExams đã có sẵn
      // trong state (tải lúc đăng nhập) — so khớp với attemptRecord vừa
      // lưu để cập nhật đúng số đã hoàn thành mỗi khi nộp bài.
      stats.assignedExamsTotal = assignedExams.length;
      stats.assignedExamsCompleted = assignedExams.filter(function(ae){
        return attempts.some(function(a){ return a.assignedExamId === ae.id; });
      }).length;
      syncStudentStats(studentId, stats);
    }

    // Nộp bài và chấm điểm
    // THÊM 7/10/2026 — dựng danh sách câu sai/câu đúng (kèm nanoId(s), mức, phần, có ảnh…) từ kết quả chấm — dùng CHUNG
    // cho bản ghi nộp bài (handleSubmitExam) và bản ghi tiến độ làm dở của luyện thích ứng (saveAdaptiveProgress).
    function buildAttemptQuestionLists(scored){
      // THÊM 14/11/2026 — Luyện tập thích ứng: lưu số giây LÀM từng câu (timeSec) để tính lại mastery có xét tốc độ
      var isAdaptive = examSession && examSession.type === 'adaptive';
      function timeOf(qId){ return isAdaptive ? (adaptiveTimesRef.current[qId] || 0) : 0; }
      var wrongQuestions = scored.perQuestionResults.filter(function(r){ return !r.isFullCorrect; }).map(function(r){
        var w = { qId: r.question.id, topicKey: r.question.topicKey, topicName: r.question.topicName, subtopic: r.question.subtopic, nanoId: r.question.nanoId || null, nanoIds: window.PrepScholarEngine.nanoIdsOf(r.question), baiKey: r.question.baiKey || null, level: r.question.level || null, part: r.question.part || null, hasImage: !!(r.question.images && r.question.images.length) };
        if(r.part === 'II' && r.correctSubCount != null) w.subOk = r.correctSubCount; // THÊM 16/10/2026 — số ý Đúng/Sai làm đúng (cho dự đoán điểm)
        if(timeOf(r.question.id)) w.timeSec = timeOf(r.question.id);
        return w;
      });
      var rightQuestions = scored.perQuestionResults.filter(function(r){ return r.isFullCorrect; }).map(function(r){
        var rq = { qId: r.question.id, topicKey: r.question.topicKey || null, nanoId: r.question.nanoId || null, nanoIds: window.PrepScholarEngine.nanoIdsOf(r.question), baiKey: r.question.baiKey || null, level: r.question.level || null, part: r.question.part || null, hasImage: !!(r.question.images && r.question.images.length) };
        if(timeOf(r.question.id)) rq.timeSec = timeOf(r.question.id);
        return rq;
      });
      return { wrongQuestions: wrongQuestions, rightQuestions: rightQuestions };
    }

    // SỬA 4/10/2026 — onlyQuestions (tuỳ chọn, MẢNG): chỉ chấm/lưu đúng các câu này. Dùng cho "Dừng & chấm
    // điểm" của luyện tập thích ứng: câu hiện tại CHƯA chấm không được tính (trước đây vẫn bị tính là câu bỏ
    // trống dù hộp thoại ghi "N-1 câu đã làm"). Hàm này cũng được gắn trực tiếp vào onClick nên tham số đầu có
    // thể là sự kiện chuột — chỉ nhận khi là mảng.
    function handleSubmitExam(onlyQuestions){
      if(!examSession || examSession.isSubmitted) return;
      if(submittedSessionRef.current === examSession) return; // đã nộp lượt này rồi
      var sessQuestions = (Array.isArray(onlyQuestions) && onlyQuestions.length) ? onlyQuestions : examSession.questions;
      var scored = window.PrepScholarEngine.scoreExam(sessQuestions, userAnswers);
      submittedSessionRef.current = examSession; // đặt SAU khi chấm xong để lỗi chấm (nếu có) không khoá nút
      setScoreResult(scored);
      setExamSession(function(prev){
        return Object.assign({}, prev, { isSubmitted: true, questions: sessQuestions });
      });

      // Tính toán cập nhật Mastery % theo PrepScholar
      var newMastery = Object.assign({}, student.mastery);
      var impactMsg = [];

      // Cập nhật Tag (nano-point) NGAY TẠI CHỖ theo đúng công thức Squirrel AI
      // (không cần đợi vòng lưu/tải lại Firestore): Đúng câu khó (M3/M4) +25 ·
      // Đúng câu dễ (M1/M2) +15 · Sai -20, khởi điểm trung lập 50, giới hạn
      // 0-100. Với học sinh thật, giá trị này sẽ được ghi đè ngay sau đó bằng
      // số liệu tính lại từ TOÀN BỘ lịch sử thật (cùng công thức) khi
      // OPC_LIVE.saveAttempt/loadAttempts hoàn tất — chỗ này chỉ để Trang chủ
      // cập nhật tức thì, không phải đợi mạng.
      var newNanoMastery = Object.assign({}, student.nanoMastery || {});
      scored.perQuestionResults.forEach(function(res){
        var q = res.question;
        var ids = window.PrepScholarEngine.nanoIdsOf(q); // SỬA 5/10/2026 — nhiều nano-point/câu
        ids.forEach(function(nanoId){
          var cur = (newNanoMastery[nanoId] != null) ? newNanoMastery[nanoId] : 50;
          var qSpeed = examSession.type === 'adaptive' ? window.PrepScholarEngine.speedClassOf(adaptiveTimesRef.current[q.id], q) : null;
          newNanoMastery[nanoId] = window.PrepScholarEngine.bumpNanoMastery(cur, res.isFullCorrect, q.level, ids.length, qSpeed);
        });
      });

      Object.keys(scored.topicStats).forEach(function(k){
        var stat = scored.topicStats[k];
        if(stat.total > 0){
          var curVal = newMastery[k] || 60;
          var pctRight = (stat.correct / stat.total) * 100;
          var change = Math.round((pctRight - curVal) * 0.25);
          var finalVal = Math.max(20, Math.min(98, curVal + change));
          newMastery[k] = finalVal;
          var delta = finalVal - curVal;
          if(delta !== 0){
            impactMsg.push(window.PrepScholarEngine.CHU_DE_MAP[k].name + ': ' + curVal + '% ➔ ' + finalVal + '% (' + (delta > 0 ? '+' : '') + delta + '%)');
          }
        }
      });

      // Tự động thêm các câu sai vào Sổ tay câu sai
      var newMistakes = mistakeLog.slice(0);
      scored.perQuestionResults.forEach(function(res){
        if(!res.isFullCorrect){
          var exists = newMistakes.some(function(m){ return m.qId === res.qId; });
          if(!exists){
            newMistakes.unshift({
              id: 'm_' + Date.now() + '_' + res.qId,
              qId: res.qId,
              topicKey: res.question.topicKey,
              topicName: res.question.topicName,
              title: res.question.subtopic || 'Câu sai cần luyện lại',
              reason: 'Cần củng cố phương pháp giải và ghi nhớ công thức',
              daysOverdue: 0,
              intervalDays: 1,
              question: res.question
            });
          }
        } else {
          // Nếu làm đúng trong chế độ sửa câu sai, tăng tier hoặc xoá khỏi log
          if(examSession.type === 'mistakes'){
            newMistakes = newMistakes.filter(function(m){ return m.qId !== res.qId; });
          }
        }
      });

      setMistakeLog(newMistakes);

      // Cập nhật lại học sinh — THÊM 25/9/2026: trung bình trên TOÀN BỘ chủ
      // đề trong CHU_DE_MAP (nay 7, gồm 3 chuyên đề), không cộng cứng đúng 4
      // chủ đề SGK cũ — nếu không, điểm dự đoán không bao giờ phản ánh đúng
      // phong độ chuyên đề của học sinh.
      var avgMasteryKeys = window.PrepScholarEngine.getTopicKeysForKhoi(student && student.khoi);
      var avgMastery = Math.round(avgMasteryKeys.reduce(function(s, k){ return s + (newMastery[k] != null ? newMastery[k] : 50); }, 0) / avgMasteryKeys.length);
      // SỬA 16/10/2026 — bỏ công thức "5 + mastery × 4,8" (số ước chừng); điểm dự đoán được tính lại ngay sau khi lưu bài
      // (applyAttemptsAndSync → computeStudentStatsFromAttempts → predictExamScore).

      setStudent(function(prev){
        return Object.assign({}, prev, {
          mastery: newMastery,
          nanoMastery: newNanoMastery
        });
      });

      if(impactMsg.length){
        setMasteryImpact(impactMsg.join(' · '));
      }

      // Học sinh đăng nhập thật: lưu kết quả lượt luyện này vào Firestore rồi
      // tính lại mastery/điểm dự đoán/Sổ tay câu sai từ TOÀN BỘ lịch sử thật
      // (ghi đè lên số liệu ước lượng tức thời ở trên ngay khi tải xong).
      if(student.isLive && window.OPC_LIVE && window.OPC_LIVE.saveAttempt){
        var studentId = student.id;
        // part/hasImage: THÊM từ 23/9/2026 để tính Radar năng lực 5 chiều
        // (Né bẫy TF ~ Phần II, Đồ thị ~ câu có ảnh) — suy trực tiếp từ dữ
        // liệu câu hỏi đã có sẵn (q.part, q.images), KHÔNG cần giáo viên gắn
        // nhãn thủ công gì thêm. Lượt làm bài TRƯỚC 23/9/2026 không có 2
        // trường này — computeRadar5 tự bỏ qua, không tính sai lệch.
        var lists = buildAttemptQuestionLists(scored);
        var wrongQuestions = lists.wrongQuestions, rightQuestions = lists.rightQuestions;
        // timeAllocatedSec/timeUsedSec: THÊM từ 23/9/2026 để tính chiều "Tính
        // nhanh" của Radar — examSession.initialTimeSec là ngân sách thời
        // gian lúc bắt đầu (xem các hàm start*), timeLeft là số giây còn lại
        // TẠI THỜI ĐIỂM nộp bài (state React, đọc trực tiếp — không phải
        // ước lượng). Lượt làm bài trước đó không có initialTimeSec —
        // computeRadar5 tự bỏ qua các lượt thiếu trường này.
        var attemptRecord = {
          // clientId + createdAt: THÊM 1/10/2026 — lưu lại nhiều lần vẫn chỉ ra 1 doc, và
          // giờ nộp bài được giữ nguyên dù lưu muộn (xem saveAttempt trong opc-live-data.js).
          // SỬA 7/10/2026 — luyện thích ứng đã có clientId từ lúc bắt đầu phiên (bản làm dở đã lưu cùng id) nên bản nộp bài GHI ĐÈ bản dở
          clientId: examSession.clientId || ('a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)),
          createdAt: new Date().toISOString(),
          targetCount: examSession.targetCount || null,
          type: examSession.type,
          topicKey: examSession.topicKey || null,
          assignedExamId: examSession.assignedExamId || null,
          examTitle: examSession.title || '', // THÊM 9/10/2026 — Phòng dạy hiện tên đề
          scaledScore10: scored.scaledScore10,
          correctCount: scored.correctCount,
          totalQuestions: scored.totalQuestions,
          topicStats: scored.topicStats,
          wrongQuestions: wrongQuestions,
          rightQuestions: rightQuestions,
          // answers: THÊM 24/9/2026 — lưu ĐÚNG object userAnswers (câu I: key
          // đã chọn, câu II: {stmtKey:true/false}, câu III: chuỗi số đã điền)
          // dùng nguyên để chấm lại. KHÔNG lưu lại câu hỏi (đã có sẵn trong
          // ngân hàng đề/ae.questions) — chỉ cần object này + danh sách câu
          // hỏi gốc là scoreExam() tính lại được y hệt lúc nộp bài, phục vụ
          // màn hình "Xem lại bài làm" của đề được giao (xem
          // startAssignedExamReview bên dưới). Lượt làm bài TRƯỚC 24/9/2026
          // không có trường này — UI tự ẩn nút "Xem lại", chỉ hiện điểm số.
          answers: userAnswers,
          // questionIds: THÊM 4/10/2026 — mã câu theo ĐÚNG THỨ TỰ hệ thống giao cho học sinh (luyện tập thích
          // ứng: câu 1, 2, 3… theo lúc được chọn). "answers" lưu dạng khoá-giá trị nên Firestore không giữ thứ
          // tự; trang admin dùng mảng này để dựng lại lịch sử theo đúng thứ tự khi xem lại bài làm. Lượt làm
          // trước ngày này không có trường này -> admin sắp theo đề gốc và ghi chú rõ.
          questionIds: sessQuestions.map(function(q){ return q.id; }),
          hints: socraticHintsOf(), // THÊM 29/10/2026 — lượt gợi mở Socratic theo câu
          timeAllocatedSec: (examSession.initialTimeSec != null) ? examSession.initialTimeSec : null,
          timeUsedSec: (examSession.initialTimeSec != null) ? Math.max(0, examSession.initialTimeSec - timeLeft) : null
        };
        setSaveNotice(null);
        window.OPC_LIVE.saveAttempt(studentId, attemptRecord).then(function(res){
          if(!res || !res.ok){ setSaveNotice({ studentId: studentId, record: attemptRecord, busy: false, err: res || null, diag: null }); return null; }
          return window.OPC_LIVE.loadAttempts(studentId);
        }).then(function(attempts){
          applyAttemptsAndSync(studentId, attempts);
        }).catch(function(err){ console.error('Lỗi lưu/tải lại lịch sử luyện tập:', err); });
      }
    }

    // Học sinh trả lời Phần I
    function handleAnswerPart1(qId, key){
      setUserAnswers(function(prev){
        var next = Object.assign({}, prev);
        next[qId] = key;
        return next;
      });
    }

    // Học sinh trả lời Phần II (Đúng/Sai)
    function handleAnswerPart2(qId, stmtKey, val){
      setUserAnswers(function(prev){
        var next = Object.assign({}, prev);
        var qMap = Object.assign({}, next[qId] || {});
        qMap[stmtKey] = val;
        next[qId] = qMap;
        return next;
      });
    }

    // Học sinh trả lời Phần III (Điền đáp số)
    function handleAnswerPart3(qId, val){
      setUserAnswers(function(prev){
        var next = Object.assign({}, prev);
        next[qId] = val;
        return next;
      });
    }

    // Đổi cờ câu hỏi
    function toggleFlag(qId){
      setFlagged(function(prev){
        var next = Object.assign({}, prev);
        next[qId] = !next[qId];
        return next;
      });
    }

    // ================= Màn hình đăng nhập =================
    // Chỉ vào thẳng giao diện luyện tập khi đã xác định xong trạng thái đăng
    // nhập ('in'). Khi đang dò phiên cũ ('checking') hoặc chưa đăng nhập
    // ('form'), hiện màn hình riêng — không hiện dữ liệu của học sinh khác.
    if(authState !== 'in'){
      if(authState === 'checking'){
        if(liveFailed){
          return h('div', { className: 'ps-wrapper', style: { maxWidth: '420px', margin: '0 auto', textAlign: 'center', padding: '40px 20px' } },
            h('div', { style: { fontSize: '2.2rem', marginBottom: '10px' } }, '⚠️'),
            h('p', { style: { color: 'var(--ink-2)', fontSize: '0.9rem', lineHeight: 1.6 } }, 'Không kết nối được tới máy chủ dữ liệu. Kiểm tra lại kết nối mạng rồi tải lại trang; nếu vẫn lỗi, báo thầy cô kiểm tra cấu hình Firebase.'),
            h('button', { type: 'button', className: 'btn btn-primary', style: { marginTop: '14px' }, onClick: function(){ window.location.reload(); } }, 'Tải lại trang'));
        }
        return h('div', { className: 'ps-wrapper', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '320px' } },
          h('p', { style: { color: 'var(--ink-2)', fontSize: '0.9rem' } }, 'Đang kiểm tra phiên đăng nhập…'));
      }
      return h('div', { className: 'ps-wrapper', style: { maxWidth: '420px', margin: '0 auto' } },
        h('div', { className: 'ps-login-card', style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '28px 26px', boxShadow: 'var(--shadow)' } },
          h('h3', { style: { marginBottom: '6px' } }, '⚡ Đăng nhập luyện thi PrepScholar'),
          h('p', { style: { fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.6, marginBottom: '18px' } },
            'Dùng đúng tên đăng nhập và mật khẩu thầy cô đã cấp khi thêm em vào hệ thống.'),
          h('form', { onSubmit: handleLoginSubmit },
            h('div', { className: 'sm-field', style: { marginBottom: '12px' } },
              h('label', null, 'Tên đăng nhập'),
              h('input', { type: 'text', autoCapitalize: 'off', autoCorrect: 'off', value: loginUser, onChange: function(e){ setLoginUser(e.target.value); }, placeholder: 'vd. vanan12' })),
            h('div', { className: 'sm-field', style: { marginBottom: '14px' } },
              h('label', null, 'Mật khẩu'),
              h('input', { type: 'password', value: loginPass, onChange: function(e){ setLoginPass(e.target.value); }, placeholder: '••••••' })),
            loginErr ? h('div', { className: 'banner warn', style: { marginBottom: '12px' } }, h('span', null, '⚠️'), h('div', null, loginErr,
              // THÊM 26/11/2026 — hết học thử / đang khoá: đóng học phí (em tự đóng hoặc chia sẻ link cho phụ huynh) — tiền vào là tự mở khoá
              loginPayUrl ? h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' } },
                h('a', { className: 'btn btn-primary', style: { fontSize: '0.85rem', textDecoration: 'none' }, href: loginPayUrl, target: '_blank', rel: 'noopener' }, '💳 Đóng học phí'),
                h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.85rem' }, title: 'Gửi link để phụ huynh/người thân thanh toán', onClick: function(){
                  var url = loginPayUrl, txt = 'Link đóng học phí FaradayAI: bấm link, chọn gói, app ngân hàng tự điền sẵn — chuyển khoản xong tài khoản tự kích hoạt:';
                  if(navigator.share){ navigator.share({ title: 'Học phí FaradayAI', text: txt, url: url }).catch(function(){}); return; }
                  (navigator.clipboard ? navigator.clipboard.writeText(txt + ' ' + url) : Promise.reject()).then(function(){ alert('Đã chép link thanh toán — dán vào Zalo để gửi.'); }, function(){ window.prompt('Chép link thanh toán:', url); });
                } }, '📤 Chia sẻ link')) : null)) : null,
            h('button', { type: 'submit', className: 'btn btn-primary', style: { width: '100%' }, disabled: loginBusy || !liveReady }, loginBusy ? 'Đang đăng nhập…' : (liveReady ? 'Đăng nhập' : 'Đang kết nối…'))
          ),
          h('p', { style: { fontSize: '0.74rem', color: 'var(--muted)', marginTop: '14px', lineHeight: 1.5 } },
            'Chưa có tài khoản? Liên hệ thầy cô để được cấp tên đăng nhập và mật khẩu.')
        )
      );
    }

    // student chỉ null khi chưa đăng nhập xong — authState !== 'in' đã chặn ở
    // trên nên tới đây luôn có hồ sơ thật; giữ 1 lưới an toàn tối thiểu.
    if(!student){
      return h('div', { className: 'ps-wrapper', style: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '320px' } },
        h('p', { style: { color: 'var(--ink-2)', fontSize: '0.9rem' } }, 'Đang tải hồ sơ học sinh…'));
    }

    // Tính overall mastery — THÊM 25/9/2026: như trên, trung bình trên TOÀN
    // BỘ chủ đề trong CHU_DE_MAP (nay 7, gồm 3 chuyên đề), không cộng cứng
    // đúng 4 chủ đề SGK cũ.
    var avgMasteryKeys = window.PrepScholarEngine.getTopicKeysForKhoi(student && student.khoi);
    var avgMastery = Math.round(avgMasteryKeys.reduce(function(s, k){ return s + (student.mastery[k] != null ? student.mastery[k] : 50); }, 0) / avgMasteryKeys.length);

    // Số đề được giao CHƯA làm — dùng để "làm nổi bật" tab Đề được giao (tab
    // đổi màu/nhấp nháy nhẹ) + hiện banner nhắc trên Trang chủ, để học sinh
    // không bỏ sót đề thầy cô vừa giao riêng cho mình.
    var pendingAssignedCount = assignedExams.filter(function(ae){
      return !attempts.some(function(a){ return a.assignedExamId === ae.id; });
    }).length;

    // Đang ở trong quy trình Vá lỗi khép kín (bước 1/2 chưa có examSession,
    // hoặc bước 3 đang làm bài chưa nộp) → khoá Hồ sơ + Chỉ số + Điều hướng,
    // chỉ để lại 1 thanh mỏng "Thoát" — đúng "tự động khóa các phần khác".
    var lockedMode = !!remediation || (examSession && examSession.fromRemediation && !examSession.isSubmitted);

    // THÊM 14/11/2026 — NĂNG LƯỢNG THÀNH THẠO cạnh tên tài khoản. Đang luyện thích ứng: dùng mastery chạy tức thì
    // (adaptiveNanoMastery) để thanh nhích lên/xuống ngay sau mỗi câu chấm; ngoài phiên dùng student.nanoMastery.
    var energySrc = (examSession && examSession.type === 'adaptive' && !examSession.isSubmitted) ? adaptiveNanoMastery : (student.nanoMastery || {});
    var energy = window.PrepScholarEngine.overallMastery(energySrc);
    // SỬA 26/11/2026 — thanh năng lượng chuyển XANH khi em đạt TRÊN 50% (trước: từ 80%); dưới 50% giữ như cũ
    var energyTier = energy.pct > 50 ? 'green' : (energy.pct >= window.PrepScholarEngine.MASTERY_YELLOW_MIN ? 'yellow' : 'red');
    // THÊM 26/11/2026 (lần 2) — nhãn gói cạnh tên: Pro (đã đóng tiền, tên đổi màu vàng kim) / Miễn phí / Học thử
    var payStateNow = myPay && myPay.gatewayOn ? myPay.state : '';
    var isPro = (payStateNow === 'ok' || payStateNow === 'due') && ['trial', 'free'].indexOf(myPay.cycle) < 0;
    var planBadge = !myPay ? null
      : isPro ? h('span', { title: 'Bản Pro · ' + (myPay.planName || '') + (myPay.paidUntil ? ' · đến ' + myPay.paidUntil.split('-').reverse().join('/') : ''),
          style: { display: 'inline-flex', alignItems: 'center', gap: '3px', marginLeft: '8px', padding: '2px 9px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 800, letterSpacing: '0.08em',
            color: '#2a1a02', background: 'linear-gradient(135deg,#f6d77d,#d49a2a 55%,#f3c95b)', boxShadow: '0 1px 4px rgba(168,106,28,.35)', verticalAlign: 'middle' } }, '👑 PRO')
      : (payStateNow === 'free' || payStateNow === 'none') ? h('span', { style: { marginLeft: '8px', padding: '2px 9px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 700, color: 'var(--ink-2)', background: 'var(--surface-2, #eceee5)', border: '1px solid var(--line, #dde1d5)', verticalAlign: 'middle' } }, 'Gói Miễn phí')
      : payStateNow === 'trial' ? h('span', { style: { marginLeft: '8px', padding: '2px 9px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent)', border: '1px solid var(--accent)', verticalAlign: 'middle' } }, 'Học thử')
      : payStateNow === 'trialEnd' ? h('span', { style: { marginLeft: '8px', padding: '2px 9px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 700, color: 'var(--critical, #d03b3b)', border: '1px solid currentColor', verticalAlign: 'middle' } }, 'Hết học thử')
      : null;
    // THÊM 26/11/2026 (lần 2) — hộp hỏi "Bạn có muốn nâng cấp gói học?" + các gói (bấm "Chọn gói này" → trang thanh toán đã chọn sẵn gói)
    function renderPayModal(){
      var close = function(){ setPayModal(false); };
      var groups = [], by = {};
      (myPay.options || []).forEach(function(o){ if(!by[o.plan]){ by[o.plan] = { plan: o.plan, items: [] }; groups.push(by[o.plan]); } by[o.plan].items.push(o); });
      var money = function(n){ return Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ'; };
      var share = function(){
        var url = myPay.url, txt = 'Link đóng học phí FaradayAI: bấm link, chọn gói, app ngân hàng tự điền sẵn — chuyển khoản xong tài khoản tự kích hoạt:';
        if(navigator.share){ navigator.share({ title: 'Học phí FaradayAI', text: txt, url: url }).catch(function(){}); return; }
        (navigator.clipboard ? navigator.clipboard.writeText(txt + ' ' + url) : Promise.reject()).then(function(){ alert('Đã chép link thanh toán — dán vào Zalo để gửi.'); }, function(){ window.prompt('Chép link thanh toán:', url); });
      };
      var pu = myPay.paidUntil ? myPay.paidUntil.split('-').reverse().join('/') : '';
      var title = isPro ? (groups.length ? '👑 Bạn đang dùng bản Pro — muốn nâng cấp hoặc gia hạn?' : '👑 Bạn đang dùng bản Pro')
        : (payStateNow === 'trialEnd' ? 'Đã hết học thử — chọn gói để học tiếp' : 'Bạn có muốn nâng cấp gói học?');
      var sub = isPro ? ((myPay.planName || 'Gói hiện tại') + (pu ? ' · học đến ' + pu : ''))
        : (payStateNow === 'free' || payStateNow === 'none') ? 'Em đang dùng Gói Miễn phí. Nâng cấp để mở toàn bộ tính năng — em tự đóng hoặc chia sẻ link cho phụ huynh.'
        : 'Chọn gói rồi thanh toán — chuyển khoản xong tài khoản tự kích hoạt, không cần chờ thầy.';
      return h('div', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, onClick: function(e){ if(e.target === e.currentTarget) close(); },
          style: { position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(10,12,16,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' } },
        h('div', { style: { background: 'var(--surface, #fff)', color: 'var(--ink, #12161c)', borderRadius: '18px', width: 'min(560px, 100%)', maxHeight: '90vh', overflow: 'auto', padding: '20px', boxShadow: '0 20px 60px rgba(0,0,0,.35)' } },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' } },
            h('div', null, h('h3', { style: { margin: '0 0 4px', fontSize: '1.15rem' } }, title), h('p', { style: { margin: 0, color: 'var(--ink-2, #4a5262)', fontSize: '0.88rem' } }, sub)),
            h('button', { type: 'button', 'aria-label': 'Đóng', onClick: close, style: { border: 0, background: 'none', fontSize: '1.4rem', cursor: 'pointer', color: 'var(--ink-2, #4a5262)', lineHeight: 1 } }, '×')),
          h('div', { style: { display: 'grid', gap: '10px', margin: '14px 0' } },
            groups.map(function(g){
              var o0 = g.items[0], full = g.items.filter(function(x){ return x.cycle === 'full'; })[0], month = g.items.filter(function(x){ return x.cycle === 'month'; })[0];
              var priceLine = month ? ('Từ ' + money(month.amount) + '/tháng' + (full ? ' · hoặc trọn khoá ' + money(full.amount) : '') + ' · có đóng theo quý')
                : (o0.upgrade ? 'Chỉ đóng phần chênh lệch ' + money(o0.amount) : money(o0.amount) + ' trọn khoá');
              return h('div', { key: g.plan, style: { border: '1.5px solid ' + (o0.featured ? 'var(--accent, #a86a1c)' : 'var(--line, #dde1d5)'), borderRadius: '14px', padding: '12px 14px', position: 'relative' } },
                o0.badge ? h('span', { style: { position: 'absolute', top: '-9px', right: '12px', background: 'var(--accent, #a86a1c)', color: '#fff', fontSize: '0.66rem', fontWeight: 800, padding: '2px 8px', borderRadius: '99px' } }, o0.badge) : null,
                h('div', { style: { fontWeight: 800 } }, (o0.upgrade ? 'Nâng cấp lên ' : '') + o0.name),
                h('div', { style: { fontWeight: 700, color: 'var(--accent, #a86a1c)', margin: '2px 0 6px' } }, priceLine),
                (o0.features || []).length ? h('ul', { style: { margin: '0 0 8px', paddingLeft: '18px', fontSize: '0.84rem', color: 'var(--ink-2, #4a5262)' } }, o0.features.slice(0, 4).map(function(f, i){ return h('li', { key: i }, f); })) : null,
                h('a', { className: 'btn btn-primary', href: myPay.url + '&goi=' + encodeURIComponent(g.plan), target: '_blank', rel: 'noopener', style: { textDecoration: 'none', fontSize: '0.86rem' }, onClick: function(){ setTimeout(close, 300); } }, 'Chọn gói này →'));
            })),
          !groups.length ? h('p', { style: { color: 'var(--ink-2, #4a5262)' } }, 'Hiện không có gói nào cần đóng thêm.') : null,
          h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
            groups.length ? h('button', { type: 'button', className: 'btn btn-secondary', onClick: share, title: 'Gửi link để phụ huynh/người thân thanh toán' }, '📤 Chia sẻ link cho phụ huynh') : null,
            h('button', { type: 'button', className: 'btn btn-secondary', onClick: close }, isPro ? 'Đóng' : 'Để sau'))));
    }
    var proNameStyle = isPro ? { background: 'linear-gradient(90deg,#9a5f12,#d49a2a 45%,#b8862b)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', WebkitTextFillColor: 'transparent' } : null;

    return h('div', { className: 'ps-wrapper', key: 'bank-' + bankVersion },
      // THÊM 16/11/2026 — báo rõ cho em biết bài luyện đang chờ tải dữ liệu, sẽ tự bắt đầu
      pendingAdaptive ? h('div', { className: 'banner', style: { marginBottom: '14px' } },
        h('span', null, '⏳'),
        h('div', null, bankFailed
          ? 'Mạng đang yếu nên chưa tải được đề. Em bấm "🔄 Tải lại" ở dưới (hoặc chuyển Wi-Fi) — bài luyện sẽ tự bắt đầu khi tải xong.'
          : 'Đang tải ngân hàng đề… bài luyện sẽ tự bắt đầu ngay khi tải xong, em không cần bấm lại.',
          ' ', h('button', { type: 'button', className: 'btn btn-secondary', style: { marginLeft: '6px', fontSize: '0.8rem' }, onClick: function(){ setPendingAdaptive(null); } }, 'Huỷ'))) : null,
      bankIsLive ? null : h('div', { className: 'banner warn', style: { marginBottom: '14px' } },
        h('span', null, 'ℹ️'),
        bankFailed
          ? h('div', null, 'Chưa tải được ngân hàng đề (mã: ' + ((window.OPC_LIVE.getLastBankError && window.OPC_LIVE.getLastBankError()) || 'không rõ') + '). ',
              h('button', { className: 'btn btn-secondary', style: { marginLeft: '6px' }, onClick: function(){ setBankReloadTick(function(t){ return t + 1; }); } }, '🔄 Tải lại'))
          : h('div', null, 'Đang tải ngân hàng đề thật từ Firestore… nếu chờ lâu mà vẫn thấy thông báo này, báo thầy cô kiểm tra lại đề đã nạp trong trang admin.')),

      // 1-3. Hồ sơ + Chỉ số + Điều hướng — ẨN khi đang khoá trong quy trình
      // Vá lỗi, thay bằng 1 thanh "Thoát" mỏng để học sinh không lạc sang
      // phần khác giữa chừng quy trình 3 bước.
      lockedMode
        ? h('div', { className: 'ps-lock-topbar', key: 'lockbar' },
            h('span', null, '🔒 Đang vá lỗi kiến thức' + (remediation ? ': ' + remediation.nano.name : (examSession ? ': ' + examSession.title : ''))),
            h('button', {
              type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.78rem', padding: '6px 12px' },
              onClick: function(){ setRemediation(null); setExamSession(null); setTab('home'); }
            }, 'Thoát ➔ Trang chủ')
          )
        : h('div', { key: 'chrome' },
      // 1. Profile Bar
      h('div', { className: 'ps-profile-bar' },
        h('div', { className: 'ps-student-picker' },
          h('div', { className: 'ps-avatar-badge' }, student.name.charAt(0)),
          h('div', { className: 'ps-student-meta' },
            h('h4', { style: { display: 'flex', alignItems: 'center', flexWrap: 'wrap' } }, h('span', { style: proNameStyle }, student.name), planBadge),
            h('div', {
              className: 'ps-energy ' + energyTier,
              title: energy.total ? ('Đã vững (Xanh) ' + energy.green + '/' + energy.total + ' nano-point') : 'Chưa có dữ liệu thành thạo',
              role: 'meter', 'aria-label': 'Năng lượng thành thạo', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': energy.pct
            },
              h('span', { className: 'ps-energy-label' }, '⚡ Năng lượng thành thạo'),
              h('span', { className: 'ps-energy-bar' }, h('span', { className: 'ps-energy-fill', style: { width: energy.pct + '%' } })),
              h('span', { className: 'ps-energy-val' }, energy.pct + '%')
            ),
            h('p', null, 'Tài khoản luyện thi cá nhân hóa · ' + student.email)
          )
        ),
        h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' } },
          (myPay && myPay.gatewayOn && myPay.url) ? h('button', {
            type: 'button',
            className: 'btn ' + (['trial', 'trialEnd', 'unpaid', 'due', 'overdue'].indexOf(myPay.state) > -1 ? 'btn-primary' : 'btn-secondary'),
            title: 'Xem gói học, nâng cấp và thanh toán', onClick: function(){ setPayModal(true); }
          }, ['trial', 'trialEnd', 'unpaid', 'due', 'overdue'].indexOf(myPay.state) > -1 ? '💳 Đóng học phí' : (isPro ? '👑 Gói Pro' : '💳 Gói học')) : null,
          h('button', { type: 'button', className: 'btn btn-secondary', onClick: handleLogout }, '🚪 Đăng xuất'))
      ),
      payModal && myPay ? renderPayModal() : null,

      // 2. PrepScholar Core Metrics Grid
      h('div', { className: 'ps-metrics-grid' },
        h('div', { className: 'ps-metric-card accent' },
          h('div', { className: 'ps-metric-label' }, 'Dự đoán điểm thi'),
          h('div', { className: 'ps-metric-val' },
            student.predicted != null ? student.predicted.toFixed(1) : '—',
            h('span', { style: { fontSize: '0.9rem', color: 'var(--muted)' } }, '/ 10.0')
          ),
          // SỬA 16/10/2026 — kèm khoảng điểm + độ tin cậy (predictExamScore trong prepscholar.js)
          h('div', { className: 'ps-metric-sub' }, predictionSub(student))
        ),
        h('div', { className: 'ps-metric-card good' },
          h('div', { className: 'ps-metric-label' }, 'Mục tiêu điểm số'),
          h('div', { className: 'ps-metric-val' },
            student.target.toFixed(1),
            h('span', { style: { fontSize: '0.9rem', color: 'var(--muted)' } }, '+')
          ),
          h('div', { className: 'ps-metric-sub' },
            student.predicted != null
              ? 'Còn thiếu ' + Math.max(0, (student.target - student.predicted)).toFixed(1) + ' điểm để đạt mục tiêu'
              : 'Do thầy cô đặt khi tạo tài khoản'
          )
        ),
        h('div', { className: 'ps-metric-card ' + (avgMastery < 50 ? 'critical' : (avgMastery < 75 ? 'warning' : 'good')) },
          h('div', { className: 'ps-metric-label' }, 'Độ thành thạo toàn diện'),
          h('div', { className: 'ps-metric-val' }, avgMastery + '%'),
          h('div', { className: 'ps-metric-sub' },
            (function(){
              if(avgMastery >= 75) return 'Đã đạt mức độ an toàn cao';
              var weakCount = Object.keys(student.mastery).filter(function(k){ return (student.mastery[k] || 0) < 75; }).length;
              return weakCount > 0 ? 'Cần củng cố thêm ' + weakCount + ' chuyên đề' : 'Đang trong ngưỡng cần cải thiện';
            })()
          )
        ),
        h('div', { className: 'ps-metric-card warning' },
          h('div', { className: 'ps-metric-label' }, 'Sổ tay câu sai đến hạn'),
          h('div', { className: 'ps-metric-val' },
            mistakeLog.length,
            h('span', { style: { fontSize: '0.9rem', color: 'var(--muted)' } }, 'câu')
          ),
          h('div', { className: 'ps-metric-sub' }, 'Chu kỳ lặp lại giãn cách 1-3-7 ngày')
        )
      ),

      // 3. Navigation Tabs
      h('div', { className: 'ps-nav-tabs' },
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'home' ? 'active' : ''),
          onClick: function(){ setTab('home'); setExamSession(null); }
        }, '🏠 Trang chủ'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (examSession && examSession.type === 'adaptive' && !examSession.isSubmitted ? 'active' : ''),
          title: 'Luyện tập thích ứng thời gian thực: hệ thống tự chọn câu tiếp theo ngay sau mỗi câu trả lời, dựa trên Mastery mới nhất — giống cách Squirrel AI vận hành thật (CAT-lite), khác với Drill/Thi thử (soạn sẵn 1 danh sách câu cố định).',
          onClick: function(){ setTab('home'); startAdaptiveDrill(); }
        }, '⚡ Luyện tập thích ứng'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'map' ? 'active' : ''),
          onClick: function(){ setTab('map'); setExamSession(null); }
        }, '🧬 Bản đồ kiến thức'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'drill' ? 'active' : ''),
          title: 'Luyện tập trọng tâm (Focused Drill): tự chọn 1 chuyên đề để luyện riêng, khác với Luyện tập thích ứng (hệ thống tự chọn câu).',
          onClick: function(){ setTab('drill'); setExamSession(null); }
        }, '🎯 Luyện tập trọng tâm'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'exam' ? 'active' : ''),
          onClick: function(){ setTab('exam'); setExamSession(null); }
        }, '⏱️ Thi thử & Chẩn đoán'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'mistakes' ? 'active' : ''),
          title: 'Sổ tay câu sai (Mistake Review): ôn lại đúng những câu đã làm sai, theo chu kỳ lặp lại giãn cách.',
          onClick: function(){ setTab('mistakes'); setExamSession(null); }
        },
          '🔄 Sổ tay câu sai',
          // SỬA 25/9/2026: hiện số câu THẬT SỰ đến hạn ôn (dueNow), không
          // phải tổng số câu từng làm sai — đúng tinh thần "cần ôn ngay".
          h('span', { className: 'ps-tab-badge' }, mistakeLog.filter(function(m){ return m.dueNow; }).length)
        ),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'assigned' ? 'active' : '') + (pendingAssignedCount ? ' has-pending' : ''),
          title: 'Các đề thầy cô đã giao riêng cho em, dựa trên lộ trình cá nhân hóa.',
          onClick: function(){ setTab('assigned'); setExamSession(null); }
        },
          '📋 Đề được giao',
          pendingAssignedCount ? h('span', { className: 'ps-tab-badge pending-pulse' }, pendingAssignedCount) :
            (assignedExams.length ? h('span', { className: 'ps-tab-badge' }, assignedExams.length) : null)
        ),
        // THÊM 16/10/2026 — Lịch sử mọi lượt làm bài
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'history' ? 'active' : ''),
          title: 'Tất cả các lượt em đã làm (kể cả làm dở) — xem lại từng câu, lời giải và video thầy chữa.',
          onClick: function(){ setTab('history'); setExamSession(null); setHistNotice(null); }
        }, '🕓 Lịch sử'),
        h('button', {
          type: 'button',
          className: 'ps-tab-btn ' + (tab === 'special' ? 'active' : ''),
          title: 'Luyện đề thi học sinh giỏi cấp tỉnh/thành phố và đội tuyển Olympic — thầy mở khoá theo nhu cầu.',
          onClick: function(){ setTab('special'); setExamSession(null); }
        }, (student && student.khoi && student.khoi !== 12)
          ? (((hasSpecial('hsg') || hasSpecial('olympic')) ? '🏆 ' : '🔒 ') + 'HSG & Olympic VL' + student.khoi) // THÊM 28/10/2026 — thay chỗ ĐGNL ở khối 10/11
          : ((hasSpecial('hsg') || hasSpecial('olympic') || hasSpecial('dgnl')) ? (hasSpecial('dgnl') ? '🎯 ĐGNL · HSG' : '🏆 HSG & Olympic') : '🔒 HSG & Olympic'))
      )
      ), // đóng div "chrome" (Hồ sơ + Chỉ số + Điều hướng, ẩn khi lockedMode)

      // 4. Main Body Content — nếu đang ở bước 1/2 Vá lỗi (video/concept)
      // thì hiện màn hình khoá riêng; ngược lại giữ nguyên nội dung theo
      // Tab & Exam State như trước (bước 3 Vá lỗi dùng lại đúng nhánh
      // examSession bên dưới, không có gì khác biệt với 1 bài Drill thường).
      remediation ? renderRemediationStep(remediation) : (
      examSession ? (
        // MÀN HÌNH ĐANG LÀM BÀI HOẶC XEM KẾT QUẢ
        examSession.isSubmitted && scoreResult ? (
          // KẾT QUẢ VÀ LỜI GIẢI CHI TIẾT
          h('div', { className: 'ps-exam-screen', id: 'ps-result-print' }, // SỬA 1/12/2026 — id để nút "🖨 In / Lưu PDF" tìm đúng phần cần in
            h('div', { className: 'ps-result-banner' },
              h('div', { style: { fontSize: '1rem', color: 'var(--muted)', fontWeight: 700, marginBottom: '6px' } },
                examSession.reviewOnly ? (examSession.historyPartial ? '👁 XEM LẠI LƯỢT LÀM DỞ (chỉ các câu đã chấm)' : '👁 XEM LẠI BÀI LÀM ĐÃ NỘP') : 'BÁO CÁO KẾT QUẢ THÍCH ỨNG PREPSCHOLAR'),
              (examSession.reviewOnly && examSession.historyMissing) ? h('div', { style: { fontSize: '0.8rem', color: 'var(--muted)', marginBottom: '4px' } },
                'Có ' + examSession.historyMissing + ' câu không còn trong ngân hàng đề nên không hiện lại được.') : null,
              h('div', { className: 'ps-result-score-val' }, scoreResult.scaledScore10.toFixed(2) + ' / 10'),
              h('div', { className: 'ps-result-sub' },
                'Đúng ' + scoreResult.correctCount + ' / ' + scoreResult.totalQuestions + ' câu · ' +
                'Điểm đạt được: ' + scoreResult.totalEarnedScore.toFixed(2) + ' / ' + scoreResult.totalMaxScore.toFixed(2)
              ),
              masteryImpact ? h('div', { className: 'ps-impact-pill' }, '⚡ Cập nhật năng lực: ' + masteryImpact) : null,
              (saveNotice && !examSession.reviewOnly) ? h('div', { role: 'alert', style: { margin: '12px auto 0', maxWidth: '520px', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--critical, #d03b3b)', background: 'color-mix(in srgb, var(--critical, #d03b3b) 10%, transparent)', color: 'var(--ink, #12161c)', fontSize: '0.88rem', lineHeight: 1.5, textAlign: 'left' } },
                h('div', { style: { fontWeight: 700, marginBottom: '6px' } }, '⚠️ Kết quả CHƯA được lưu lên hệ thống'),
                h('div', null, 'Em vẫn xem được điểm và lời giải ở đây, nhưng thầy cô chưa thấy bài này. ' + saveHint(saveNotice)),
                h('div', { style: { marginTop: '6px', fontSize: '0.78rem', color: 'var(--muted)', fontFamily: 'IBM Plex Mono, monospace' } },
                  'Mã lỗi: ' + ((saveNotice.err && saveNotice.err.error) || 'chưa rõ') +
                  (saveNotice.err && saveNotice.err.authUid ? ' · tài khoản: ' + (saveNotice.err.authUid === saveNotice.studentId ? 'khớp' : 'KHÔNG KHỚP') : '') +
                  (saveNotice.err && saveNotice.err.online === false ? ' · mất mạng' : '')),
                saveNotice.diag ? h('div', { style: { marginTop: '4px', fontSize: '0.78rem', color: 'var(--muted)', fontFamily: 'IBM Plex Mono, monospace' } },
                  'Chẩn đoán → đọc: ' + saveNotice.diag.read + ' · ghi: ' + saveNotice.diag.write +
                  ' · tài khoản: ' + (saveNotice.diag.authUid ? (saveNotice.diag.authUid === saveNotice.diag.studentId ? 'khớp' : 'KHÔNG KHỚP') : 'chưa đăng nhập') +
                  ' · chờ lưu: ' + saveNotice.diag.pending) : null,
                h('div', { style: { marginTop: '8px', display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                  h('button', { type: 'button', className: 'btn btn-primary', style: { fontSize: '0.85rem' }, disabled: saveNotice.busy, onClick: retrySaveAttempt }, saveNotice.busy ? 'Đang xử lý…' : '💾 Lưu lại'),
                  h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.85rem' }, disabled: saveNotice.busy, onClick: runSaveDiagnosis }, '🔍 Chẩn đoán'),
                  h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.85rem' }, onClick: handleLogout }, '🚪 Đăng xuất')
                )
              ) : null,
              (parentReview && parentReview.session === examSession) ? (function(){
                var wrongs = scoreResult.perQuestionResults.filter(function(it){ return !it.isFullCorrect; });
                var passN = wrongs.filter(function(it){ return it.question && parentReview.status[it.question.id] === 'pass'; }).length;
                var helpN = wrongs.filter(function(it){ return it.question && parentReview.status[it.question.id] === 'help'; }).length;
                var left = wrongs.length - passN - helpN;
                return wrongs.length ? h('div', { className: 'ps-impact-pill', style: { marginTop: '8px' } },
                  '🔁 Đã luyện đạt ' + passN + '/' + wrongs.length + ' câu sai' + (helpN ? ' · ' + helpN + ' câu chờ thầy hỗ trợ' : '') +
                  (left ? ' — kéo xuống các câu sai còn lại để luyện tiếp' : ' — hoàn thành!')) : null;
              })() : null,
              // Kết quả 1 lượt luyện tương tự: đạt / làm thêm lượt / chuyển thầy.
              (examSession.isSimilarDrill && examSession.originQ) ? (function(){
                var oc = similarOutcome(examSession, scoreResult);
                var round = examSession.round || 1;
                if(oc === 'pass') return h('div', { style: { marginTop: '12px', padding: '10px 14px', borderRadius: '10px', fontWeight: 700, color: 'var(--good)', background: 'color-mix(in srgb, var(--good) 12%, var(--surface))' } },
                  '✅ Đạt! Em đã làm đúng dạng này.' + (parentReview ? ' Quay lại để luyện các câu sai còn lại.' : ''));
                if(oc === 'help') return h('div', { style: { marginTop: '12px', padding: '10px 14px', borderRadius: '10px', fontWeight: 600, color: 'var(--critical)', background: 'color-mix(in srgb, var(--critical) 10%, var(--surface))', lineHeight: 1.55 } },
                  '🆘 Em đã luyện ' + MAX_SIMILAR_TRIES + ' lượt mà dạng này vẫn chưa vững — thầy đã nhận được thông báo và sẽ hỗ trợ em trực tiếp. Em đọc kỹ lời giải bên dưới rồi quay lại luyện các câu sai khác nhé.');
                return h('div', { style: { marginTop: '12px', padding: '10px 14px', borderRadius: '10px', background: 'var(--surface-2)', lineHeight: 1.55 } },
                  h('div', { style: { fontWeight: 600, marginBottom: '8px' } }, 'Chưa đạt ở lượt ' + round + '/' + MAX_SIMILAR_TRIES + '. Em đọc kỹ lời giải bên dưới, hiểu chỗ sai rồi làm thêm 1 lượt với câu mới.'),
                  h('button', { type: 'button', className: 'btn btn-primary', onClick: function(){ startSimilarDrill(examSession.originQ); } },
                    '🔁 Làm thêm 1 lượt (' + (round + 1) + '/' + MAX_SIMILAR_TRIES + ')'));
              })() : null,
              h('div', { style: { marginTop: '16px', display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' } },
                // SỬA 16/10/2026 — xem lại từ tab Lịch sử: chỉ có "Làm lại" khi là đề được giao còn tồn tại
                (examSession.reviewOnly && examSession.fromHistory && !examSession.assignedExamId) ? h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){ setExamSession(null); setTab('history'); }
                }, '🕓 Quay lại Lịch sử') :
                examSession.reviewOnly ? h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){
                    askConfirm('Làm lại đề này? Lượt làm mới sẽ được tính là 1 lượt luyện tập riêng, không thay lượt cũ.', function(){
                      var ae = assignedExams.filter(function(x){ return x.id === examSession.assignedExamId; })[0];
                      if(ae) startAssignedExam(ae);
                    }, 'Làm lại');
                  }
                }, '🔁 Làm lại đề này') :
                (examSession && examSession.isSimilarDrill && parentReview) ? h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: returnToParentReview
                }, '← Quay lại kết quả bài trước' + (remainingWrongCount() ? ' (còn ' + remainingWrongCount() + ' câu sai chưa luyện)' : '')) :
                (examSession && (examSession.type === 'diagnostic' || examSession.type === 'adaptive' || examSession.fromRemediation)) ? h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){ setExamSession(null); setTab('home'); }
                }, '🏠 Xem Trang chủ (kết quả phân loại Tag) ➔') : (examSession && examSession.type === 'assigned') ? h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){ setExamSession(null); setTab('assigned'); }
                }, '📋 Xem các đề được giao khác ➔') : h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){ setExamSession(null); setTab('drill'); }
                }, 'Tiếp tục bài Drill tiếp theo ➔'),
                h('button', {
                  type: 'button',
                  className: 'btn btn-secondary',
                  onClick: function(){
                    setExamSession(null);
                    setTab(examSession.reviewOnly ? (examSession.fromHistory ? (examSession.assignedExamId ? 'history' : 'mistakes') : 'assigned') : 'mistakes');
                  }
                }, examSession.reviewOnly
                  ? (examSession.fromHistory ? (examSession.assignedExamId ? '🕓 Quay lại Lịch sử' : 'Xem Sổ tay câu sai (' + mistakeLog.length + ')') : '📋 Quay lại Đề được giao')
                  : 'Xem Sổ tay câu sai (' + mistakeLog.length + ')')
              )
            ),

            // THÊM 1/12/2026 — In / Lưu PDF đáp án + lời giải (print-pdf.js) để em mang lên lớp xem lại
            window.OPC_PRINT ? h('div', { className: 'no-print', style: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', margin: '4px 0 14px' } },
              h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.86rem' }, onClick: function(){ printResultPdf(false); } }, '🖨 In / Lưu PDF cả bài'),
              scoreResult.perQuestionResults.some(function(it){ return !it.isFullCorrect; })
                ? h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.86rem' }, onClick: function(){ printResultPdf(true); } }, '🖨 Chỉ các câu sai') : null,
              h('span', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, 'Chọn "Lưu dưới dạng PDF" (iPhone/iPad: Chia sẻ → Lưu vào Tệp) hoặc in thẳng ra giấy.')) : null,
            h('h4', { style: { fontFamily: 'Literata, serif', fontSize: '1.2rem', marginBottom: '16px' } }, 'Phân tích chi tiết từng câu & Lời giải PrepScholar:'),

            // Danh sách lời giải chi tiết
            scoreResult.perQuestionResults.map(function(item, idx){
              var q = item.question;
              return h('div', { key: idx, id: 'ps-sol-' + q.id, className: 'ps-solution-card ' + (item.isFullCorrect ? 'correct' : 'wrong') },
                h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                    h('b', { style: { fontFamily: 'IBM Plex Mono, monospace', fontSize: '0.95rem' } }, 'Câu ' + item.idx + ':'),
                    h('span', { className: 'ps-q-badge' }, 'Phần ' + q.part),
                    h('span', { className: 'ps-q-badge level-' + q.level.toLowerCase() }, q.level),
                    h('span', { style: { fontSize: '0.8rem', color: 'var(--muted)' } }, q.topicName + ' · ' + q.subtopic)
                  ),
                  h('span', { style: { fontWeight: 700, fontSize: '0.85rem', color: item.isFullCorrect ? 'var(--good)' : 'var(--critical)' } },
                    item.isFullCorrect ? '✓ Đúng hoàn toàn (+' + item.maxPt + 'đ)' : '✗ Chưa chính xác (+' + item.earnedPt.toFixed(2) + '/' + item.maxPt + 'đ)'
                  )
                ),

                renderGroupPassage(q),
                h('div', { style: { marginTop: '10px', fontSize: '0.92rem', lineHeight: 1.6 } },
                  renderLatexText(q.stem)
                ),
                renderQuestionImages(q),
                renderAnswerReview(item, q),

                h('div', { className: 'ps-solution-body' },
                  renderWalkthroughButton(q, !item.isFullCorrect),
                  h('div', { style: { fontWeight: 700, color: 'var(--accent-strong)', marginBottom: '6px' } }, '💡 Lời giải chi tiết:'),
                  h('div', { style: { whiteSpace: 'pre-wrap' } }, renderLatexText(q.loiGiai)),
                  q.trapTip ? h('div', { className: 'ps-trap-tip' },
                    h('b', null, '⚠️ Bẫy thường gặp (PrepScholar Note): '),
                    q.trapTip
                  ) : null,
                  // THÊM 30/9/2026 — sai thì luyện lại NGAY đúng dạng đó (kiểu
                  // IXL), thay vì chỉ đọc lời giải rồi bỏ qua. Chỉ hiện khi
                  // ngân hàng thật sự còn câu cùng dạng (khỏi bấm vào nút rỗng).
                  (!item.isFullCorrect && !examSession.reviewOnly && !examSession.isSimilarDrill && window.PrepScholarEngine.countSimilar(q) > 0) ? h('div', { style: { marginTop: '12px' } },
                    (function(){
                      var mine = parentReview && parentReview.session === examSession;
                      var st = mine ? parentReview.status[q.id] : null;
                      var tries = mine ? (parentReview.tries[q.id] || 0) : 0;
                      var n = Math.min(similarCountFor(q), window.PrepScholarEngine.countSimilar(q));
                      var kind = q.part === 'II' ? ' Đúng/Sai' : (q.part === 'III' ? ' trả lời ngắn' : ' trắc nghiệm');
                      if(st === 'help') return h('span', { style: { fontSize: '0.84rem', fontWeight: 700, color: 'var(--critical)' } }, '🆘 Đã luyện ' + MAX_SIMILAR_TRIES + ' lượt — thầy sẽ hỗ trợ em dạng này');
                      if(st === 'pass') return [
                        h('span', { key: 's', style: { fontSize: '0.84rem', fontWeight: 700, color: 'var(--good)', marginRight: '10px' } }, '✅ Đã luyện đạt'),
                        h('button', { key: 'b', type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.8rem' }, onClick: function(){ startSimilarDrill(q); } }, 'Luyện thêm')
                      ];
                      var label = tries ? ('🔁 Làm tiếp lượt ' + (tries + 1) + '/' + MAX_SIMILAR_TRIES) : ('🔁 Luyện ' + n + ' câu' + kind + ' tương tự');
                      return [
                        h('button', { key: 'b', type: 'button', className: 'btn btn-primary', style: { fontSize: '0.86rem' }, onClick: function(){ startSimilarDrill(q); } }, label),
                        h('span', { key: 's', style: { marginLeft: '10px', fontSize: '0.78rem', color: 'var(--muted)' } }, tries ? 'Lượt trước chưa đạt — làm lại với câu mới' : 'Làm lại ngay khi vừa hiểu lời giải để nhớ lâu hơn')
                      ];
                    })()
                  ) : null
                )
              );
            })
          )
        ) : (
          examSession.type === 'adaptive' ? (
            // LUYỆN TẬP THÍCH ỨNG THỜI GIAN THỰC (CAT-lite, kiểu Squirrel AI
            // thật): 1 câu 1 lúc — không có ô điều hướng nhảy câu (câu tiếp
            // theo CHƯA tồn tại cho tới khi chấm xong câu này) và không có nút
            // "câu trước". Chấm NGAY rồi mới chọn câu kế tiếp dựa trên Mastery
            // vừa cập nhật, thay vì gộp cả bài rồi mới cập nhật 1 lần lúc nộp.
            (function(){
              var curQ = examSession.questions[examSession.questions.length - 1];
              if(!curQ) return null;
              var qNo = examSession.questions.length;
              var curTarget = examSession.targetCount || ADAPTIVE_TARGET_COUNT;
              var curTagMastery = adaptiveNanoMastery[curQ.nanoId];
              return h('div', { className: 'ps-exam-screen' },
                h('div', { className: 'ps-exam-header' },
                  h('div', { className: 'ps-exam-title-group' },
                    h('h3', null, '⚡ ' + examSession.title),
                    h('p', null, 'Câu ' + qNo + ' / ' + curTarget + ' · Hệ thống tự chọn câu tiếp theo ngay sau khi bạn trả lời'),
                    aiAdaptive.loading ? h('p', { className: 'ps-ai-adaptive-note' }, '🦉 FaradayAI đang phân tích để định hướng lộ trình…') : null,
                    !aiAdaptive.loading && aiAdaptive.reason ? h('p', { className: 'ps-ai-adaptive-note' }, '🦉 FaradayAI: ' + aiAdaptive.reason) : null,
                    // THÊM 6/10/2026 — minh bạch với em: vì sao câu này thuộc nano-point nền tảng
                    // (dùng targetId của lần chọn — câu nhiều nano-point có nano đầu tiên có thể khác nano nền tảng được nhắm tới)
                    adaptiveRootRef.current[curQ.id] ? h('p', { className: 'ps-ai-adaptive-note' },
                      adaptiveRootRef.current[curQ.id].reason === 'probe'
                        ? '🔎 Em đang yếu "' + nanoNameOf(adaptiveRootRef.current[curQ.id].requestedId) + '" — hệ thống kiểm tra thử nền tảng "' + nanoNameOf(adaptiveRootRef.current[curQ.id].targetId) + '" để tìm gốc lỗi.'
                        : '🧱 Em đang yếu "' + nanoNameOf(adaptiveRootRef.current[curQ.id].requestedId) + '" vì nền tảng "' + nanoNameOf(adaptiveRootRef.current[curQ.id].targetId) + '" chưa vững — luyện nền tảng trước.') : null
                  ),
                  h('div', { className: 'ps-adaptive-actions' },
                  // THÊM 14/11/2026 — đồng hồ LÀM câu hiện tại (đếm xuôi, không đỏ/nhấp nháy). Dừng khi đã chấm để em đọc lời giải thoải mái.
                  h('div', {
                    className: 'ps-exam-timer ps-adaptive-clock' + (adaptiveChecked ? ' paused' : ''),
                    title: adaptiveChecked ? 'Đồng hồ đã dừng — em cứ đọc lời giải thoải mái, thời gian đọc không bị tính.' : 'Thời gian làm câu này. Thời gian đọc lời giải sau khi chấm không bị tính.',
                    'aria-label': 'Thời gian làm câu: ' + formatTime(adaptiveElapsed)
                  },
                    h('span', { 'aria-hidden': 'true' }, adaptiveChecked ? '⏸' : '⏱️'),
                    h('span', null, formatTime(adaptiveElapsed)),
                    h('span', { className: 'ps-adaptive-clock-bench' }, 'chuẩn ~' + formatTime(window.PrepScholarEngine.benchmarkSec(curQ)))
                  ),
                  h('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    onClick: function(){
                      var doneCount = adaptiveChecked ? qNo : qNo - 1;
                      if(doneCount < 1){
                        askConfirm('Bạn chưa trả lời câu nào. Thoát luyện tập thích ứng (không lưu kết quả)?', function(){ setExamSession(null); }, 'Thoát');
                        return;
                      }
                      askConfirm('Dừng luyện tập thích ứng và chấm điểm với ' + doneCount + ' câu đã làm?', function(){
                        // câu hiện tại chưa bấm "Chấm" thì không tính (đúng như thông báo ở trên)
                        handleSubmitExam(adaptiveChecked ? examSession.questions : examSession.questions.slice(0, -1));
                      }, 'Chấm điểm');
                    }
                  }, 'Dừng & chấm điểm')
                  )
                ),

                h('div', { className: 'ps-q-meta-row' },
                  h('div', { className: 'ps-q-badges' },
                    h('span', { className: 'ps-q-badge' }, 'Phần ' + curQ.part),
                    h('span', { className: 'ps-q-badge level-' + String(curQ.level || 'M2').toLowerCase() }, curQ.level),
                    h('span', { style: { fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 } }, curQ.topicName + ' · ' + curQ.subtopic),
                    curTagMastery != null ? h('span', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, '· Tag đang ở ' + curTagMastery + '%') : null
                  )
                ),

                // THÊM 16/10/2026 — bút dạ quang tô dữ kiện + máy tính nổi (study-tools.js)
                studyWrap(examSession, curQ, [renderGroupPassage(curQ), h('div', { key: 'stem', className: 'ps-q-stem' }, renderLatexText(curQ.stem))]),
                renderQuestionImages(curQ),
                // THÊM 29/10/2026 — gợi mở Socratic khi em dừng lâu (ẩn sau khi đã chấm câu)
                h(SocraticCoach, { key: 'soc-' + curQ.id, q: curQ, show: !adaptiveChecked, answer: userAnswers[curQ.id], onUse: noteSocratic, idleMs: Math.round(window.PrepScholarEngine.benchmarkSec(curQ) * 1.5 * 1000) }),

                curQ.part === 'I' ? (
                  h('div', { className: 'ps-choice-list' },
                    (curQ.options || []).map(function(opt){
                      var isSel = (userAnswers[curQ.id] === opt.key);
                      var extraCls = adaptiveChecked ? (opt.key === curQ.correctKey ? ' correct-answer' : (isSel ? ' wrong-answer' : '')) : '';
                      return h('div', {
                        key: opt.key,
                        className: 'ps-choice-item ' + (isSel ? 'selected' : '') + extraCls,
                        onClick: function(){ if(!adaptiveChecked) handleAnswerPart1(curQ.id, opt.key); }
                      },
                        h('div', { className: 'ps-choice-key' }, opt.key),
                        h('div', null, renderLatexText(opt.text))
                      );
                    })
                  )
                ) : (curQ.part === 'II' ? (
                  h('table', { className: 'ps-stmt-table' },
                    h('tbody', null,
                      (curQ.statements || []).map(function(st){
                        var ansVal = (userAnswers[curQ.id] || {})[st.key];
                        return h('tr', { key: st.key, className: 'ps-stmt-row' },
                          h('td', { className: 'ps-stmt-text' },
                            h('span', { className: 'ps-stmt-key' }, st.key + ')'),
                            renderLatexText(st.text)
                          ),
                          h('td', { className: 'ps-stmt-actions' },
                            h('div', { className: 'ps-stmt-toggle' },
                              h('button', { type: 'button', disabled: adaptiveChecked, className: 'ps-stmt-btn ' + (ansVal === true ? 'active-true' : ''), onClick: function(){ handleAnswerPart2(curQ.id, st.key, true); } }, 'ĐÚNG'),
                              h('button', { type: 'button', disabled: adaptiveChecked, className: 'ps-stmt-btn ' + (ansVal === false ? 'active-false' : ''), onClick: function(){ handleAnswerPart2(curQ.id, st.key, false); } }, 'SAI')
                            )
                          )
                        );
                      })
                    )
                  )
                ) : (
                  h('div', { className: 'ps-short-box' },
                    h('div', { style: { fontSize: '0.85rem', color: 'var(--ink-2)' } }, 'Nhập đáp số (dạng số nguyên hoặc số thập phân):'),
                    h('div', { className: 'ps-short-input-row' },
                      h('input', {
                        type: 'text', className: 'ps-short-input', disabled: adaptiveChecked,
                        placeholder: 'Ví dụ: 2.5 hoặc 2,5', value: userAnswers[curQ.id] || '',
                        onChange: function(e){ handleAnswerPart3(curQ.id, e.target.value); }
                      }),
                      curQ.unit ? h('span', { className: 'ps-short-unit' }, curQ.unit) : null
                    )
                  )
                )),

                (adaptiveChecked && adaptiveLastResult) ? h('div', { className: 'ps-solution-card ' + (adaptiveLastResult.isFullCorrect ? 'correct' : 'wrong'), style: { marginTop: '16px' } },
                  h('div', { style: { fontWeight: 700, color: adaptiveLastResult.isFullCorrect ? 'var(--good)' : 'var(--critical)' } },
                    adaptiveLastResult.isFullCorrect ? '✓ Chính xác!' : '✗ Chưa chính xác'
                  ),
                  h('div', { className: 'ps-solution-body' },
                    renderWalkthroughButton(curQ, !adaptiveLastResult.isFullCorrect),
                    h('div', { style: { fontWeight: 700, color: 'var(--accent-strong)', marginBottom: '6px' } }, '💡 Lời giải chi tiết:'),
                    h('div', { style: { whiteSpace: 'pre-wrap' } }, renderLatexText(curQ.loiGiai))
                  )
                ) : null,

                h('div', { className: 'ps-exam-controls' },
                  !adaptiveChecked ? h('button', {
                    type: 'button', className: 'btn btn-primary', onClick: handleCheckAdaptiveAnswer
                  }, 'Kiểm tra đáp án') : h('button', {
                    type: 'button', className: 'btn btn-primary', onClick: handleNextAdaptiveQuestion
                  }, qNo >= curTarget ? 'Xem kết quả ➔' : 'Câu tiếp theo →')
                )
              );
            })()
          ) : (
          // ĐANG LÀM BÀI (ACTIVE TAKING EXAM)
          h('div', { className: 'ps-exam-screen' },
            (examSession.isSimilarDrill && parentReview) ? h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', padding: '8px 12px', marginBottom: '12px', borderRadius: '10px', background: 'var(--surface-2, #f8fafc)', fontSize: '0.84rem' } },
              h('span', null, '🔁 Đang luyện tương tự cho ' + (examSession.sourceLabel || 'câu sai') + '. Nộp bài xong em quay lại để luyện tiếp các câu sai khác.'),
              h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.78rem', padding: '5px 10px' }, onClick: returnToParentReview }, '← Quay lại kết quả bài trước')
            ) : null,
            h('div', { className: 'ps-exam-header' },
              h('div', { className: 'ps-exam-title-group' },
                h('h3', null, examSession.title),
                h('p', null, 'Câu ' + (curQIdx + 1) + ' / ' + examSession.questions.length + ' · Chọn câu trả lời và chuyển tiếp')
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '12px' } },
                h('div', { className: 'ps-exam-timer ' + (timeLeft < 180 ? 'urgent' : '') },
                  '⏱️ ' + formatTime(timeLeft)
                ),
                h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){
                    askConfirm('Bạn có chắc chắn muốn nộp bài để chấm điểm ngay?', function(){
                      handleSubmitExam();
                    }, 'Nộp bài');
                  }
                }, 'Nộp bài ➔')
              )
            ),

            // Question Navigator
            h('div', { className: 'ps-q-nav-grid' },
              examSession.questions.map(function(q, idx){
                var isAnswered = false;
                if(q.part === 'I') isAnswered = (userAnswers[q.id] !== undefined);
                else if(q.part === 'II') isAnswered = (userAnswers[q.id] && Object.keys(userAnswers[q.id]).length > 0);
                else if(q.part === 'III') isAnswered = (userAnswers[q.id] !== undefined && userAnswers[q.id] !== '');

                return h('button', {
                  key: idx,
                  type: 'button',
                  className: 'ps-q-nav-btn ' +
                    (idx === curQIdx ? 'current ' : '') +
                    (isAnswered ? 'answered ' : '') +
                    (flagged[q.id] ? 'flagged' : ''),
                  onClick: function(){ setCurQIdx(idx); }
                }, idx + 1);
              })
            ),

            // Question Body
            (function(){
              var curQ = examSession.questions[curQIdx];
              if(!curQ) return null;

              return h('div', { className: 'ps-question-box' },
                h('div', { className: 'ps-q-meta-row' },
                  h('div', { className: 'ps-q-badges' },
                    h('span', { className: 'ps-q-badge' }, 'Phần ' + curQ.part),
                    h('span', { className: 'ps-q-badge level-' + String(curQ.level || 'M2').toLowerCase() }, curQ.level),
                    h('span', { style: { fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 600 } }, curQ.topicName + ' · ' + curQ.subtopic)
                  ),
                  h('button', {
                    type: 'button',
                    className: 'btn btn-secondary',
                    style: { padding: '4px 10px', fontSize: '0.78rem' },
                    onClick: function(){ toggleFlag(curQ.id); }
                  }, flagged[curQ.id] ? '🚩 Đã cắm cờ' : '🏳️ Đánh dấu xem lại')
                ),

                // THÊM 16/10/2026 — bút dạ quang tô dữ kiện + máy tính nổi (study-tools.js)
                studyWrap(examSession, curQ, [renderGroupPassage(curQ), h('div', { key: 'stem', className: 'ps-q-stem' }, renderLatexText(curQ.stem))]),
                renderQuestionImages(curQ),
                // THÊM 29/10/2026 — gợi mở Socratic CHỈ ở luyện trọng tâm (type 'drill'), không dùng cho thi thử / đề giao / kiểm tra
                (examSession.type === 'drill') ? h(SocraticCoach, { key: 'soc-' + curQ.id, q: curQ, show: !examSession.isSubmitted, answer: userAnswers[curQ.id], onUse: noteSocratic }) : null,

                // Choice logic based on Part
                curQ.part === 'I' ? (
                  h('div', { className: 'ps-choice-list' },
                    (curQ.options || []).map(function(opt){
                      var isSel = (userAnswers[curQ.id] === opt.key);
                      return h('div', {
                        key: opt.key,
                        className: 'ps-choice-item ' + (isSel ? 'selected' : ''),
                        onClick: function(){ handleAnswerPart1(curQ.id, opt.key); }
                      },
                        h('div', { className: 'ps-choice-key' }, opt.key),
                        h('div', null, renderLatexText(opt.text))
                      );
                    })
                  )
                ) : (curQ.part === 'II' ? (
                  h('table', { className: 'ps-stmt-table' },
                    h('tbody', null,
                      (curQ.statements || []).map(function(st){
                        var ansVal = (userAnswers[curQ.id] || {})[st.key];
                        return h('tr', { key: st.key, className: 'ps-stmt-row' },
                          h('td', { className: 'ps-stmt-text' },
                            h('span', { className: 'ps-stmt-key' }, st.key + ')'),
                            renderLatexText(st.text)
                          ),
                          h('td', { className: 'ps-stmt-actions' },
                            h('div', { className: 'ps-stmt-toggle' },
                              h('button', {
                                type: 'button',
                                className: 'ps-stmt-btn ' + (ansVal === true ? 'active-true' : ''),
                                onClick: function(){ handleAnswerPart2(curQ.id, st.key, true); }
                              }, 'ĐÚNG'),
                              h('button', {
                                type: 'button',
                                className: 'ps-stmt-btn ' + (ansVal === false ? 'active-false' : ''),
                                onClick: function(){ handleAnswerPart2(curQ.id, st.key, false); }
                              }, 'SAI')
                            )
                          )
                        );
                      })
                    )
                  )
                ) : (
                  h('div', { className: 'ps-short-box' },
                    h('div', { style: { fontSize: '0.85rem', color: 'var(--ink-2)' } }, 'Nhập đáp số (dạng số nguyên hoặc số thập phân):'),
                    h('div', { className: 'ps-short-input-row' },
                      h('input', {
                        type: 'text',
                        className: 'ps-short-input',
                        placeholder: 'Ví dụ: 2.5 hoặc 2,5',
                        value: userAnswers[curQ.id] || '',
                        onChange: function(e){ handleAnswerPart3(curQ.id, e.target.value); }
                      }),
                      curQ.unit ? h('span', { className: 'ps-short-unit' }, curQ.unit) : null
                    )
                  )
                ))
              );
            })(),

            // Action Buttons
            h('div', { className: 'ps-exam-controls' },
              h('button', {
                type: 'button',
                className: 'btn btn-secondary',
                disabled: curQIdx === 0,
                onClick: function(){ setCurQIdx(function(i){ return Math.max(0, i - 1); }); }
              }, '← Câu trước'),
              h('button', {
                type: 'button',
                className: 'btn btn-primary',
                onClick: function(){
                  if(curQIdx < examSession.questions.length - 1){
                    setCurQIdx(function(i){ return i + 1; });
                  } else {
                    askConfirm('Bạn đang ở câu cuối cùng. Nộp bài ngay để chấm điểm?', function(){
                      handleSubmitExam();
                    }, 'Nộp bài');
                  }
                }
              }, curQIdx === examSession.questions.length - 1 ? 'Nộp bài & Chấm điểm ➔' : 'Câu tiếp theo →')
            )
          )
          )
        )
      ) : (
        // MÀN HÌNH TỔNG QUAN CÁC TAB
        (function(){
          if(tab === 'map'){
            // TAB "BẢN ĐỒ KIẾN THỨC" — phân rã mức nano, mô phỏng cơ chế Squirrel AI:
            // đo & hiển thị mức thành thạo tới từng đơn vị kiến thức nhỏ nhất,
            // để việc chẩn đoán điểm yếu không còn phụ thuộc vào kinh nghiệm
            // chấm bài của một giáo viên giỏi.
            var hasNanoMap = window.PrepScholarEngine.getKnowledgeMap;
            if(!hasNanoMap){
              return h('div', { style: { fontSize: '0.86rem', color: 'var(--muted)' } }, 'Chưa nạp được dữ liệu bản đồ kiến thức.');
            }
            var knowledgeMap = window.PrepScholarEngine.getKnowledgeMap(student.mastery, student.nanoMastery, student.khoi);
            var weakest = window.PrepScholarEngine.getWeakestNanoPoints(student.mastery, 5, student.nanoMastery, student.khoi);

            return h('div', null,
              h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '18px 20px', marginBottom: '18px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                  h('span', { style: { fontSize: '1.4rem' } }, '🧬'),
                  h('div', null,
                    h('h4', { style: { margin: 0, fontSize: '1.05rem', fontWeight: 700 } }, 'Kiến thức được phân rã đến mức nhỏ nhất (nano-point)'),
                    h('p', { style: { margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-2)', lineHeight: 1.55 } },
                      'Mỗi ô vuông bên dưới là một đơn vị kiến thức nhỏ nhất mà hệ thống đo riêng — không còn chấm chung theo cả chương. Ô đỏ = còn yếu, ô vàng = đang cải thiện, ô xanh = đã vững.'
                    )
                  )
                )
              ),

              weakest.length ? h('div', { style: { marginBottom: '18px' } },
                h('h3', { style: { fontFamily: 'Literata, serif', fontSize: '1.05rem', marginBottom: '4px' } }, '5 nano-point yếu nhất hiện tại'),
                h('p', { style: { fontSize: '0.8rem', color: 'var(--muted)', marginBottom: '10px' } }, 'Hệ thống tự xếp hạng dựa trên lịch sử làm bài thật — không cần giáo viên rà tay từng học sinh.'),
                h('div', { className: 'ps-nano-weak-list' },
                  weakest.map(function(n){
                    var cls = n.mastery < 50 ? 'critical' : (n.mastery < 75 ? 'warning' : 'good');
                    return h('div', { key: n.id, className: 'ps-nano-weak-row' },
                      h('div', { style: { flex: 1, minWidth: 0 } },
                        h('div', { className: 'ps-nano-weak-name' }, n.name),
                        h('div', { className: 'ps-nano-weak-sub' }, n.topicName + ' · ' + n.baiName)
                      ),
                      h('span', { className: 'ps-nano-weak-pct ' + cls }, n.mastery + '%'),
                      h('button', {
                        type: 'button',
                        className: 'btn btn-secondary ps-drill-btn',
                        onClick: function(){ setTab('drill'); startDrill(n.topicKey, 5); }
                      }, 'Luyện ngay')
                    );
                  })
                )
              ) : h('div', { style: { marginBottom: '18px', fontSize: '0.84rem', color: 'var(--muted)' } },
                  'Chưa có Tag nào được kiểm tra — làm Bài kiểm tra đầu vào hoặc Luyện tập thích ứng để bắt đầu đo mức thành thạo từng Tag.'
                ),

              h('div', { className: 'ps-nano-map' },
                knowledgeMap.map(function(t){
                  return h('div', { key: t.topicKey, className: 'ps-nano-topic' },
                    h('div', { className: 'ps-nano-topic-head' },
                      h('span', null, t.icon + ' ' + t.topicName),
                      h('span', { className: 'ps-nano-topic-mastery' }, t.mastery != null ? t.mastery + '%' : 'Chưa kiểm tra')
                    ),
                    h('div', { className: 'ps-nano-bai-grid' },
                      t.bais.map(function(b){
                        return h('div', { key: b.key, className: 'ps-nano-bai' },
                          h('div', { className: 'ps-nano-bai-name' }, b.name + ' · ' + (b.mastery != null ? b.mastery + '%' : 'Chưa kiểm tra')),
                          h('div', { className: 'ps-nano-tile-row' },
                            b.nanos.map(function(n){
                              var cls = !n.isReal ? 'untested' : (n.mastery < 50 ? 'crit' : (n.mastery < 75 ? 'warn' : 'good'));
                              return h('div', { key: n.id, className: 'ps-nano-tile ' + cls, title: n.name + ' — ' + (n.isReal ? (n.mastery + '%') : 'Chưa kiểm tra') });
                            })
                          )
                        );
                      })
                    )
                  );
                })
              )
            );
          } else if(tab === 'drill'){
            // TAB 1: LUYỆN TẬP TRỌNG TÂM
            return h('div', null,
              h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '18px 20px', marginBottom: '18px' } },
                (function(){
                  // Chuyên đề yếu nhất tính TỪ DỮ LIỆU THẬT của chính em này —
                  // không còn giả định cứng "Vật lí hạt nhân luôn yếu nhất".
                  // SỬA 28/9/2026: chỉ xét chủ đề thuộc chương ĐÃ MỞ.
                  var openKeys = window.PrepScholarEngine.getTopicKeysForKhoi(student.khoi).filter(function(k){ return window.PrepScholarEngine.isTopicUnlocked(k); });
                  if(!openKeys.length){
                    return h('p', { style: { margin: 0, fontSize: '0.86rem', color: 'var(--ink-2)' } }, '🔒 Chưa có chương nào được mở cho bạn — chờ thầy cô mở chương để bắt đầu luyện tập.');
                  }
                  var weakestKey = openKeys.reduce(function(worst, k){
                    var v = student.mastery[k] != null ? student.mastery[k] : 50;
                    var wv = student.mastery[worst] != null ? student.mastery[worst] : 50;
                    return v < wv ? k : worst;
                  }, openKeys[0]);
                  var weakestName = window.PrepScholarEngine.CHU_DE_MAP[weakestKey].name;
                  var weakestVal = student.mastery[weakestKey] != null ? student.mastery[weakestKey] : 50;
                  return h(React.Fragment, null,
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                      h('span', { style: { fontSize: '1.4rem' } }, '🎯'),
                      h('div', null,
                        h('h4', { style: { margin: 0, fontSize: '1.05rem', fontWeight: 700 } }, 'Khuyến nghị luyện tập'),
                        h('p', { style: { margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' } },
                          'Điểm yếu lớn nhất của bạn hiện tại là ',
                          h('b', { style: { color: 'var(--critical)' } }, weakestName + ' (' + weakestVal + '%)'),
                          '. Hệ thống đề xuất làm ngay 1 bài Drill 5 câu để nâng độ thành thạo.'
                        )
                      )
                    ),
                    h('div', { style: { marginTop: '12px' } },
                      h('button', {
                        type: 'button',
                        className: 'btn btn-primary',
                        onClick: function(){ startDrill(weakestKey, 5); }
                      }, 'Bắt đầu bài Drill: ' + weakestName + ' (5 câu) ➔')
                    )
                  );
                })()
              ),

              h('h3', { style: { fontFamily: 'Literata, serif', fontSize: '1.2rem', marginBottom: '8px' } }, 'Chọn chuyên đề để luyện tập tập trung:'),
              h('p', { style: { fontSize: '0.84rem', color: 'var(--muted)', marginBottom: '16px' } }, 'Hệ thống tự động điều phối độ khó (M1 - M4) theo năng lực hiện tại của bạn:'),

              h('div', { className: 'ps-topic-grid' },
                window.PrepScholarEngine.getTopicKeysForKhoi(student.khoi).map(function(key){
                  var t = window.PrepScholarEngine.CHU_DE_MAP[key];
                  var val = student.mastery[key] || 50;
                  var statusClass = val < 50 ? 'critical' : (val < 75 ? 'warning' : 'good');
                  var statusLabel = val < 50 ? '‼ Cần củng cố gấp' : (val < 75 ? '! Đang cải thiện' : '✓ Đã thuần thục');
                  // SỬA 25/9/2026 — chuyên đề chưa nạp câu hỏi nào thì khoá 2
                  // nút Drill lại (thay vì để học sinh bấm rồi mới báo lỗi,
                  // hoặc tệ hơn — trước đây còn âm thầm đưa nhầm câu hỏi của
                  // chuyên đề khác vào, xem createFocusedDrill).
                  var hasQuestions = window.PrepScholarEngine.getQuestionsByTopic(key).length > 0;
                  // THÊM 28/9/2026 — chương chưa mở: ổ khoá + khoá nút Drill
                  // (QUESTION_BANK đã loại sẵn câu chương khoá, nên hasQuestions
                  // cũng false — ở đây chỉ để báo đúng lí do cho học sinh).
                  var topicLocked = !window.PrepScholarEngine.isTopicUnlocked(key);
                  var topicChuong = window.OPC_CURRICULUM ? window.OPC_CURRICULUM.TOPIC_TO_CHUONG[key] : null;

                  return h('div', { key: key, className: 'ps-topic-card', style: topicLocked ? { opacity: 0.7 } : null },
                    h('div', null,
                      h('div', { className: 'ps-topic-card-top' },
                        h('div', { className: 'ps-topic-title' }, (topicLocked ? '🔒 ' : '') + t.icon + ' ' + t.name),
                        topicLocked
                          ? h('span', { className: 'ps-topic-status-badge', style: { color: 'var(--muted)' } }, topicChuong ? '🔒 Chương ' + topicChuong + ' chưa mở' : '🔒 Chưa mở')
                          : h('span', { className: 'ps-topic-status-badge ' + statusClass }, statusLabel)
                      ),
                      h('div', { className: 'ps-meter-bar' },
                        h('div', { className: 'ps-meter-fill ' + statusClass, style: { width: val + '%' } })
                      ),
                      h('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--muted)', fontFamily: 'IBM Plex Mono, monospace' } },
                        h('span', null, 'Độ vững: ' + val + '%'),
                        h('span', null, 'Mục tiêu: ' + window.PrepScholarEngine.MASTERY_GREEN_MIN + '%+ (Xanh)')
                      )
                    ),

                    h('div', { className: 'ps-topic-card-actions' },
                      h('span', { style: { fontSize: '0.8rem', color: hasQuestions ? 'var(--ink-2)' : 'var(--muted)' } },
                        topicLocked
                          ? (topicChuong ? '🔒 Chương đang khoá — chờ thầy cô mở' : '🔒 Ngoài 4 chương đang học')
                          : (hasQuestions ? 'Bộ câu hỏi chuẩn 2025' : 'Chưa có câu hỏi — thầy cô đang nạp đề')),
                      h('div', { style: { display: 'flex', gap: '8px' } },
                        h('button', {
                          type: 'button',
                          className: 'btn btn-secondary ps-drill-btn',
                          disabled: !hasQuestions,
                          style: hasQuestions ? null : { opacity: 0.45, cursor: 'not-allowed' },
                          onClick: function(){ startDrill(key, 5); }
                        }, 'Drill 5 câu'),
                        h('button', {
                          type: 'button',
                          className: 'btn btn-primary ps-drill-btn',
                          disabled: !hasQuestions,
                          style: hasQuestions ? null : { opacity: 0.45, cursor: 'not-allowed' },
                          onClick: function(){ startDrill(key, 10); }
                        }, 'Drill 10 câu ➔')
                      )
                    )
                  );
                })
              )
            );
          } else if(tab === 'exam'){
            // TAB 2: KIỂM TRA & THI THỬ
            return h('div', null,
              h('div', { className: 'ps-topic-grid' },
                h('div', { className: 'ps-topic-card' },
                  h('div', null,
                    h('div', { className: 'ps-topic-title' }, '🎯 Bài kiểm tra đầu vào (Diagnostic Test)'),
                    h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: '8px' } },
                      'Đúng cấu trúc đề thi THPT 2025-2026: Phần I 18 câu, Phần II 4 câu, Phần III 6 câu (28 câu) — phủ rộng nhất có thể trong 48 Tag kiến thức. Sau khi nộp bài, Trang chủ sẽ tự phân loại Xanh/Vàng/Đỏ và khoá phần đã vững.'
                    ),
                    h('div', { style: { marginTop: '12px', fontSize: '0.8rem', color: 'var(--muted)' } },
                      '⏱️ Thời gian: 40 phút · 28 câu hỏi (Phần I, II, III)'
                    )
                  ),
                  h('div', { className: 'ps-topic-card-actions' },
                    h('span', { style: { fontSize: '0.8rem', color: 'var(--good)', fontWeight: 700 } }, '✓ Khuyến nghị đầu vào'),
                    h('button', {
                      type: 'button',
                      className: 'btn btn-primary',
                      onClick: function(){ startExam('diagnostic'); }
                    }, 'Vào làm bài chẩn đoán ➔')
                  )
                ),

                // THÊM 28/9/2026 — Đề cuốn chiếu: đúng cấu trúc 18/4/6 nhưng chỉ
                // lấy câu từ chương đã mở; hiện trước số câu còn thiếu từng phần.
                (function(){
                  var shortages = window.PrepScholarEngine.getRollingExamShortages();
                  var canStart = unlockedChapters.length > 0 && !shortages.length;
                  return h('div', { className: 'ps-topic-card' },
                    h('div', null,
                      h('div', { className: 'ps-topic-title' }, '📚 Đề cuốn chiếu (theo chương đã học)'),
                      h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: '8px' } },
                        'Giữ đúng cấu trúc đề thi: 18 câu ABCD + 4 câu Đúng/Sai + 6 câu trả lời ngắn, nhưng CHỈ lấy câu thuộc các chương bạn đã được mở: ',
                        h('b', null, chapterNamesText(unlockedChapters)), '.'
                      ),
                      shortages.length && unlockedChapters.length ? h('div', { style: { marginTop: '10px', fontSize: '0.8rem', color: 'var(--warning)', lineHeight: 1.6 } },
                        h('div', { style: { fontWeight: 700 } }, '⚠️ Ngân hàng đề các chương đã mở chưa đủ câu:'),
                        shortages.map(function(sh){
                          return h('div', { key: sh.part }, '• ' + sh.label + ': thiếu ' + sh.missing + ' câu (cần ' + sh.need + ', hiện có ' + sh.have + ')');
                        }),
                        h('div', { style: { color: 'var(--muted)' } }, 'Hệ thống không lấy câu của chương chưa mở để bù.')
                      ) : null,
                      h('div', { style: { marginTop: '12px', fontSize: '0.8rem', color: 'var(--muted)' } },
                        '⏱️ Thời gian: 50 phút · 28 câu hỏi (Phần I, II, III)'
                      )
                    ),
                    h('div', { className: 'ps-topic-card-actions' },
                      h('span', { style: { fontSize: '0.8rem', color: 'var(--good)', fontWeight: 700 } }, '✓ Học tới đâu thi tới đó'),
                      h('button', {
                        type: 'button',
                        className: 'btn btn-primary',
                        disabled: !canStart,
                        style: canStart ? null : { opacity: 0.45, cursor: 'not-allowed' },
                        onClick: function(){ startExam('rolling'); }
                      }, 'Vào làm đề cuốn chiếu ➔')
                    )
                  );
                })(),

                h('div', { className: 'ps-topic-card', style: (student.khoi && student.khoi !== 12) ? { display: 'none' } : (hasAllChapters ? null : { opacity: 0.7 }) }, // SỬA 28/10/2026 — đề chuẩn BGD chỉ dành cho khối 12
                  h('div', null,
                    h('div', { className: 'ps-topic-title' }, (hasAllChapters ? '' : '🔒 ') + '⏱️ Đề chuẩn BGD đầy đủ'),
                    h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', lineHeight: 1.6, marginTop: '8px' } },
                      'Mô phỏng 100% không khí phòng thi thật với đồng hồ đếm ngược, cấu trúc 3 phần chính thức: Trắc nghiệm 4 lựa chọn, Đúng/Sai 4 lệnh, và Trả lời ngắn số học.'
                    ),
                    h('div', { style: { marginTop: '12px', fontSize: '0.8rem', color: 'var(--muted)' } },
                      '⏱️ Thời gian: 40 phút · Đầy đủ lời giải chi tiết'
                    )
                  ),
                  h('div', { className: 'ps-topic-card-actions' },
                    hasAllChapters
                      ? h('span', { style: { fontSize: '0.8rem', color: 'var(--accent-strong)', fontWeight: 700 } }, '⭐ Thực chiến điểm cao')
                      : h('span', { style: { fontSize: '0.8rem', color: 'var(--muted)', fontWeight: 700 } }, '🔒 Mở khi đã học đủ 4 chương'),
                    h('button', {
                      type: 'button',
                      className: 'btn btn-primary',
                      disabled: !hasAllChapters,
                      style: hasAllChapters ? null : { opacity: 0.45, cursor: 'not-allowed' },
                      onClick: function(){ startExam('mock'); }
                    }, hasAllChapters ? 'Vào thi thử chuẩn Bộ ➔' : '🔒 Đang khoá')
                  )
                )
              )
            );
          } else if(tab === 'mistakes'){
            // TAB 3: SỔ TAY CÂU SAI & LẶP LẠI GIÃN CÁCH — SỬA 25/9/2026: tách
            // rõ 2 nhóm "Đến hạn ôn tập" (dueNow === true, hiện đầy đủ như cũ
            // — có nút hỏi AI) và "Sắp tới hạn" (dueNow === false — chỉ hiện
            // gọn để học sinh biết còn bao lâu nữa, KHÔNG hiện nhầm "Đến hạn
            // ôn tập hôm nay" như trước đây). Trước đây daysOverdue bị kẹp về
            // 0 nên mọi câu (kể cả còn 13 ngày nữa mới tới hạn) đều hiện sai
            // là "Đến hạn ôn tập hôm nay" — nay dùng đúng cờ dueNow.
            var dueMistakes = mistakeLog.filter(function(m){ return m.dueNow; });
            var upcomingMistakes = mistakeLog.filter(function(m){ return !m.dueNow; });
            function renderMistakeCard(item, idx){
              var ai = aiTutor[item.id];
              return h('div', { key: idx, className: 'ps-solution-card wrong' },
                h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                    h('span', { className: 'ps-q-badge' }, item.topicName),
                    h('b', { style: { fontSize: '0.95rem' } }, item.title)
                  ),
                  h('span', { style: { fontSize: '0.78rem', color: 'var(--critical)', fontWeight: 700, background: 'color-mix(in srgb, var(--critical) 12%, transparent)', padding: '3px 8px', borderRadius: '5px' } },
                    item.daysOverdue > 0 ? '‼ Quá hạn ' + item.daysOverdue + ' ngày' : '! Đến hạn ôn tập hôm nay'
                  )
                ),
                h('p', { style: { fontSize: '0.86rem', color: 'var(--ink-2)', margin: '8px 0 4px' } },
                  h('b', null, 'Nguyên nhân sai lầm: '), item.reason
                ),
                h('div', { style: { fontSize: '0.76rem', color: 'var(--muted)', fontFamily: 'IBM Plex Mono, monospace', marginBottom: '10px' } },
                  'Chu kỳ giãn cách: ' + item.intervalDays + ' ngày'
                ),
                renderWalkthroughButton({ id: item.qId, examTitle: item.question && item.question.examTitle }, true),
                h('button', {
                  type: 'button',
                  className: 'ps-ai-tutor-trigger' + ((ai && ai.loading) ? ' loading' : ''),
                  disabled: !!(ai && ai.loading),
                  onClick: function(){ askAiTutor(item); }
                },
                  h('span', { className: 'ps-ai-tutor-trigger-avatar' }, '🦉'),
                  h('span', { className: 'ps-ai-tutor-trigger-text' },
                    h('b', null, (ai && ai.loading) ? 'FaradayAI đang soạn câu trả lời…' : 'Hỏi FaradayAI'),
                    !(ai && ai.loading) ? h('span', { className: 'ps-ai-tutor-trigger-sub' }, 'Giải thích lại vì sao bạn làm sai') : null
                  )
                ),
                ai && ai.loading ? h('div', { className: 'ps-ai-tutor-card typing' },
                  h('span', { className: 'ps-ai-tutor-avatar sm' }, '🦉'),
                  h('span', { className: 'ps-ai-tutor-dots' }, h('span'), h('span'), h('span')),
                  h('span', { className: 'ps-ai-tutor-typing-text' }, 'FaradayAI đang soạn câu trả lời…')
                ) : null,
                ai && !ai.loading && ai.error ? h('div', { className: 'ps-ai-tutor-card error' },
                  h('span', { className: 'ps-ai-tutor-card-icon' }, '⚠️'),
                  h('span', null, ai.error)
                ) : null,
                ai && !ai.loading && ai.text ? h('div', { className: 'ps-ai-tutor-card' },
                  h('div', { className: 'ps-ai-tutor-card-head' },
                    h('span', { className: 'ps-ai-tutor-avatar' }, '🦉'),
                    h('div', null,
                      h('div', { className: 'ps-ai-tutor-name' }, 'FaradayAI'),
                      h('div', { className: 'ps-ai-tutor-tag' }, 'Gia sư ảo cá nhân hoá')
                    )
                  ),
                  h('p', { className: 'ps-ai-tutor-text' }, ai.text),
                  h('div', { className: 'ps-ai-tutor-disclaimer' }, '✦ Nội dung do AI tạo ra, có thể có sai sót — nên đối chiếu lại với lời giải hoặc hỏi thêm thầy cô.')
                ) : null
              );
            }
            function renderUpcomingRow(item, idx){
              var daysLeft = Math.max(1, item.intervalDays - item.daysSince);
              return h('div', { key: idx, style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '10px', padding: '10px 14px', marginBottom: '8px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                  h('span', { className: 'ps-q-badge' }, item.topicName),
                  h('span', { style: { fontSize: '0.88rem' } }, item.title)
                ),
                h('span', { style: { fontSize: '0.76rem', color: 'var(--ink-2)', fontWeight: 600 } },
                  '🕒 Còn ' + daysLeft + ' ngày nữa đến hạn'
                )
              );
            }
            return h('div', null,
              h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '18px 20px', marginBottom: '18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' } },
                h('div', null,
                  h('h4', { style: { margin: 0, fontSize: '1.05rem', fontWeight: 700 } }, 'Hệ thống lặp lại giãn cách (Adaptive Spaced Repetition)'),
                  h('p', { style: { margin: '4px 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' } },
                    'Mọi câu bạn trả lời sai sẽ được xếp vào chu kỳ ôn tập: 1 ngày ➔ 3 ngày ➔ 7 ngày ➔ 14 ngày cho đến khi bạn thuần thục hoàn toàn!'
                  )
                ),
                h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: startMistakeDrill
                }, '⚡ Luyện lại các câu sai ngay ➔')
              ),

              !mistakeLog.length ? (
                h('div', { style: { textAlign: 'center', padding: '40px', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--line)' } },
                  h('div', { style: { fontSize: '2.5rem', marginBottom: '10px' } }, '🎉'),
                  h('h4', null, 'Bạn không còn câu sai nào cần ôn tập!'),
                  h('p', { style: { color: 'var(--muted)', fontSize: '0.85rem', marginTop: '4px' } }, 'Hãy làm thêm một bài Drill hoặc Thi thử để tiếp tục bứt phá điểm số.')
                )
              ) : h('div', null,
                !dueMistakes.length ? (
                  h('div', { style: { textAlign: 'center', padding: '28px', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--line)', marginBottom: upcomingMistakes.length ? '18px' : 0 } },
                    h('div', { style: { fontSize: '2rem', marginBottom: '8px' } }, '👍'),
                    h('h4', { style: { margin: 0 } }, 'Chưa có câu nào đến hạn ôn tập ngay bây giờ'),
                    h('p', { style: { color: 'var(--muted)', fontSize: '0.85rem', marginTop: '4px' } }, 'Các câu sai gần đây vẫn đang trong chu kỳ giãn cách — xem danh sách "Sắp tới hạn" bên dưới.')
                  )
                ) : dueMistakes.map(renderMistakeCard),
                upcomingMistakes.length ? h('div', { style: { marginTop: '20px' } },
                  h('h5', { style: { fontSize: '0.9rem', color: 'var(--ink-2)', marginBottom: '10px' } }, 'Sắp tới hạn (' + upcomingMistakes.length + ' câu — đang trong chu kỳ giãn cách, chưa cần ôn ngay)'),
                  upcomingMistakes.map(renderUpcomingRow)
                ) : null
              )
            );
          } else if(tab === 'assigned'){
            // TAB "ĐỀ ĐƯỢC GIAO" — các đề cá nhân hóa thầy cô giao trực tiếp
            // (xem OPC.assignedExams.save trong admin.html + loadAssignedExams
            // trong opc-live-data.js). Câu hỏi đã sẵn đúng định dạng
            // QUESTION_BANK nên bấm vào là làm bài ngay, không cần tải file.
            return h('div', null,
              !assignedExams.length ? (
                h('div', { style: { textAlign: 'center', padding: '40px', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--line)' } },
                  h('div', { style: { fontSize: '2.5rem', marginBottom: '10px' } }, '📋'),
                  h('h4', null, 'Chưa có đề nào được giao'),
                  h('p', { style: { color: 'var(--muted)', fontSize: '0.85rem', marginTop: '4px' } }, 'Khi thầy cô tạo đề theo lộ trình cá nhân hóa cho em, đề sẽ xuất hiện ở đây.')
                )
              ) : (
                // Đề CHƯA làm lên trước, đề ĐÃ làm xuống dưới — để đề cần làm
                // luôn dễ thấy nhất thay vì lẫn giữa các đề đã xong.
                assignedExams.slice().sort(function(a, b){
                  var aDone = attempts.some(function(x){ return x.assignedExamId === a.id; }) ? 1 : 0;
                  var bDone = attempts.some(function(x){ return x.assignedExamId === b.id; }) ? 1 : 0;
                  return aDone - bDone;
                }).map(function(ae){
                  var GOAL_LABEL = {
                    foundation: 'Củng cố nền tảng',
                    breakthrough: 'Bứt phá điểm số',
                    advanced: 'Nâng cao (9-10)',
                    moet_standard: 'Chuẩn cấu trúc Bộ GD'
                  };
                  var createdLabel = '';
                  try{
                    var d = ae.createdAt && ae.createdAt.toDate ? ae.createdAt.toDate() : (ae.createdAt ? new Date(ae.createdAt) : null);
                    if(d && !isNaN(d.getTime())) createdLabel = d.toLocaleDateString('vi-VN');
                  }catch(e){}
                  // aeAttempts đã sắp mới nhất trước (OPC_LIVE.loadAttempts) —
                  // aeAttempts[0] là lượt làm gần nhất của đúng đề này.
                  var aeAttempts = attempts.filter(function(a){ return a.assignedExamId === ae.id; });
                  var latest = aeAttempts[0] || null;
                  var hasReviewDetail = !!(latest && latest.answers && Object.keys(latest.answers).length);
                  return h('div', { key: ae.id, className: 'ps-solution-card ps-assigned-card ' + (latest ? 'done' : 'pending'), style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' } },
                    h('div', null,
                      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' } },
                        h('span', { className: 'ps-q-badge' }, GOAL_LABEL[ae.goalProfile] || 'Cá nhân hóa'),
                        h('b', { style: { fontSize: '0.95rem' } }, ae.title || 'Đề cá nhân hóa'),
                        latest ? h('span', { className: 'ps-assigned-status done' }, '✅ Đã hoàn thành · ' + latest.scaledScore10.toFixed(2) + '/10') : h('span', { className: 'ps-assigned-status pending' }, '⏳ Chưa làm')
                      ),
                      h('div', { style: { fontSize: '0.8rem', color: 'var(--ink-2)' } },
                        (ae.totalQuestions || (ae.questions || []).length) + ' câu' + (createdLabel ? ' · Giao ngày ' + createdLabel : '')
                      )
                    ),
                    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                      !latest ? h('button', {
                        type: 'button',
                        className: 'btn btn-primary',
                        onClick: function(){ setTab('assigned'); startAssignedExam(ae); }
                      }, 'Bắt đầu làm đề ➔') : [
                        hasReviewDetail ? h('button', {
                          key: 'review',
                          type: 'button',
                          className: 'btn btn-primary',
                          onClick: function(){ setTab('assigned'); startAssignedExamReview(ae, latest); }
                        }, '👁 Xem lại bài làm') : null,
                        h('button', {
                          key: 'redo',
                          type: 'button',
                          className: hasReviewDetail ? 'btn btn-secondary' : 'btn btn-primary',
                          onClick: function(){
                            askConfirm('Làm lại đề "' + (ae.title || 'Đề cá nhân hóa') + '"? Lượt làm mới sẽ được tính là 1 lượt luyện tập riêng, không thay lượt cũ.', function(){
                              setTab('assigned'); startAssignedExam(ae);
                            }, 'Làm lại');
                          }
                        }, '🔁 Làm lại')
                      ]
                    )
                  );
                })
              )
            );
          } else if(tab === 'history'){
            return renderHistoryTab();
          } else if(tab === 'special'){
            return renderSpecialTab();
          } else {
            // TAB "TRANG CHỦ" (Personal Dashboard) — đúng luồng giáo viên yêu
            // cầu: [Diagnostic Test] -> [Chấm điểm & cập nhật Tag] -> [Phân
            // loại Xanh/Vàng/Đỏ] -> [Trang chủ: khoá bài Xanh, đẩy remediation
            // Đỏ lên đầu]. Dữ liệu lấy từ student.nanoMastery thật (tính từ
            // lịch sử làm bài qua computeStudentStatsFromAttempts).
            var nanoMastery = student.nanoMastery || {};
            var hasAnyTag = Object.keys(nanoMastery).length > 0;

            if(!hasAnyTag){
              return h('div', { style: { textAlign: 'center', padding: '48px 24px', background: 'var(--surface)', borderRadius: '14px', border: '1px solid var(--line)' } },
                h('div', { style: { fontSize: '2.6rem', marginBottom: '10px' } }, '🧭'),
                h('h3', { style: { marginBottom: '8px' } }, 'Bắt đầu với Bài kiểm tra đầu vào'),
                h('p', { style: { color: 'var(--ink-2)', fontSize: '0.88rem', maxWidth: '480px', margin: '0 auto 18px', lineHeight: 1.6 } },
                  'Làm 28 câu (đúng cấu trúc đề thi THPT 2025-2026) để hệ thống chấm và phân loại từng Tag kiến thức (Xanh/Vàng/Đỏ) — Trang chủ sẽ tự khoá phần đã vững và đẩy phần cần luyện ngay lên đầu.'
                ),
                h('button', {
                  type: 'button',
                  className: 'btn btn-primary',
                  onClick: function(){ startExam('diagnostic'); }
                }, 'Làm bài kiểm tra đầu vào (28 câu) ➔')
              );
            }

            var baiStatus = window.PrepScholarEngine.buildBaiMasteryStatus(nanoMastery);
            // SỬA 28/9/2026: chỉ đẩy lên "Cần luyện ngay" các Tag thuộc chương đã mở.
            var redTags = window.PrepScholarEngine.getRedTags(nanoMastery, 50).filter(function(n){
              return window.PrepScholarEngine.isTopicUnlocked(n.chuDeKey)
                && !(window.PrepScholarEngine.isBaiLocked && window.PrepScholarEngine.isBaiLocked(n.baiKey)); // THÊM 28/10/2026 — bỏ Tag thuộc bài đang khoá
            }).slice(0, 5);
            var STATUS_META = {
              green: { label: '🔒 Đã vững — tạm khoá', color: 'var(--good)', bg: 'color-mix(in srgb, var(--good) 10%, transparent)' },
              yellow: { label: 'Cần luyện thêm', color: 'var(--warning)', bg: 'color-mix(in srgb, var(--warning) 10%, transparent)' },
              red: { label: '‼ Mất gốc — ưu tiên', color: 'var(--critical)', bg: 'color-mix(in srgb, var(--critical) 10%, transparent)' },
              unknown: { label: 'Chưa kiểm tra', color: 'var(--muted)', bg: 'var(--surface-2)' }
            };
            var greenCount = baiStatus.filter(function(b){ return b.status === 'green'; }).length;

            return h('div', null,
              // Banner nhắc "Đề được giao" chưa làm — làm nổi bật ngay trên
              // Trang chủ (thầy phản ánh mục này trước đây dễ bị bỏ sót vì
              // chỉ có 1 số nhỏ trên tab). Chỉ hiện khi có ít nhất 1 đề CHƯA
              // làm; bấm vào chuyển thẳng sang tab "Đề được giao".
              pendingAssignedCount > 0 ? h('div', { className: 'ps-assigned-banner', onClick: function(){ setTab('assigned'); } },
                h('span', { className: 'ps-assigned-banner-icon' }, '📋'),
                h('div', { className: 'ps-assigned-banner-text' },
                  h('b', null, pendingAssignedCount === 1 ? 'Thầy cô vừa giao cho em 1 đề luyện tập cá nhân hóa' : 'Thầy cô vừa giao cho em ' + pendingAssignedCount + ' đề luyện tập cá nhân hóa'),
                  h('span', null, 'Bấm để xem và làm ngay ➔')
                )
              ) : null,

              // Thẻ Cấp độ/XP + Dự báo điểm THPT + Radar năng lực 5 chiều —
              // theo đúng thiết kế thầy gửi. 5 chiều Radar SUY RA TỰ ĐỘNG từ
              // dữ liệu làm bài thật (xem computeRadar5 trong prepscholar.js),
              // không cần giáo viên gắn nhãn gì thêm; chiều nào chưa đủ dữ
              // liệu hiện "Chưa đủ dữ liệu" thay vì số bịa.
              renderDailyMissionCard(redTags),

              h('div', { className: 'ps-hero-grid' },
                renderLevelXPCard(student),
                h('div', { className: 'ps-metric-card accent ps-hero-forecast' },
                  h('div', { className: 'ps-metric-label' }, '🎯 Dự báo điểm THPT'),
                  h('div', { className: 'ps-metric-val' },
                    student.predicted != null ? student.predicted.toFixed(1) : '—',
                    h('span', { style: { fontSize: '0.9rem', color: 'var(--muted)' } }, '/ 10.0')
                  ),
                  h('div', { className: 'ps-metric-sub' }, predictionSub(student)),
                  // THÊM 16/10/2026 — em đang mất điểm ở đâu (theo mô hình dự đoán)
                  (student.prediction && student.prediction.tips && student.prediction.tips.length)
                    ? h('ul', { style: { margin: '6px 0 0', paddingLeft: '18px', fontSize: '0.78rem', lineHeight: 1.45, color: 'var(--ink-2)' } },
                        student.prediction.tips.map(function(t, i){ return h('li', { key: i }, t); }))
                    : null
                )
              ),
              h('div', { className: 'ps-radar-card' },
                h('div', { className: 'ps-radar-card-head' },
                  h('h4', { style: { margin: 0, fontSize: '0.98rem', fontWeight: 700 } }, '🧭 Radar năng lực 5 chiều'),
                  h('p', { style: { margin: '2px 0 0', fontSize: '0.78rem', color: 'var(--ink-2)' } }, 'Đối sánh học sinh vs Mặt bằng chung FaradayAI')
                ),
                renderRadarChart(student.radar5, peerRadar5)
              ),

              h('div', { className: 'ps-ai-suggest-card' },
                h('div', { className: 'ps-ai-suggest-head' },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                    h('span', { className: 'ps-ai-tutor-avatar' }, '🦉'),
                    h('div', null,
                      h('div', { className: 'ps-ai-tutor-name' }, 'FaradayAI gợi ý hôm nay'),
                      h('div', { className: 'ps-ai-tutor-tag' }, 'Dựa trên lịch sử làm bài gần đây của em')
                    )
                  ),
                  h('button', {
                    type: 'button',
                    className: 'ps-ai-suggest-refresh',
                    disabled: aiSuggest.loading,
                    onClick: askAiSuggest
                  }, aiSuggest.loading ? '⏳' : '🔄 Gợi ý mới')
                ),
                aiSuggest.loading ? h('div', { className: 'ps-ai-tutor-card typing', style: { marginTop: '12px' } },
                  h('span', { className: 'ps-ai-tutor-avatar sm' }, '🦉'),
                  h('span', { className: 'ps-ai-tutor-dots' }, h('span'), h('span'), h('span')),
                  h('span', { className: 'ps-ai-tutor-typing-text' }, 'FaradayAI đang phân tích lịch sử làm bài…')
                ) : null,
                !aiSuggest.loading && aiSuggest.error ? h('div', { className: 'ps-ai-tutor-card error', style: { marginTop: '12px' } },
                  h('span', { className: 'ps-ai-tutor-card-icon' }, '⚠️'),
                  h('span', null, aiSuggest.error)
                ) : null,
                !aiSuggest.loading && aiSuggest.text ? h('p', { className: 'ps-ai-tutor-text', style: { marginTop: '12px' } }, aiSuggest.text) : null,
                !aiSuggest.loading && aiSuggest.text ? h('div', { className: 'ps-ai-tutor-disclaimer' }, '✦ Gợi ý do AI tạo ra dựa trên dữ liệu làm bài — không thay thế hướng dẫn của thầy cô.') : null,
                !aiSuggest.loading && !aiSuggest.error && !aiSuggest.text ? h('p', { className: 'ps-ai-tutor-text', style: { marginTop: '12px', color: 'var(--muted)' } }, 'Bấm "Gợi ý mới" để FaradayAI phân tích và đề xuất phần nên ôn hôm nay.') : null
              ),

              h('div', { style: { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '14px', padding: '18px 20px', marginBottom: '18px' } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'space-between' } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } },
                    h('span', { style: { fontSize: '1.4rem' } }, '🏠'),
                    h('div', null,
                      h('h4', { style: { margin: 0, fontSize: '1.05rem', fontWeight: 700 } }, 'Trang chủ học tập cá nhân hoá'),
                      h('p', { style: { margin: '3px 0 0', fontSize: '0.84rem', color: 'var(--ink-2)' } },
                        'Đã khoá ' + greenCount + ' / 16 Bài (đạt Xanh ≥80%) · ' + redTags.length + ' Tag đang ở mức Đỏ cần luyện ngay'
                      )
                    )
                  ),
                  h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
                    h('button', { type: 'button', className: 'btn btn-primary', style: { fontSize: '0.8rem' }, onClick: startAdaptiveDrill }, '⚡ Luyện tập thích ứng ngay'),
                    h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.8rem' }, title: 'Một cụm 5 câu (~7 phút)', onClick: function(){ startAdaptiveDrill(5); } }, '⚡ 5 câu'),
                    h('button', { type: 'button', className: 'btn btn-secondary', style: { fontSize: '0.8rem' }, onClick: function(){ startExam('diagnostic'); } }, '🔁 Làm lại kiểm tra đầu vào')
                  )
                )
              ),

              redTags.length ? h('div', { style: { marginBottom: '20px' } },
                h('h3', { style: { fontFamily: 'Literata, serif', fontSize: '1.05rem', marginBottom: '4px' } }, '🚨 Cần luyện ngay (Tag màu Đỏ)'),
                h('p', { style: { fontSize: '0.8rem', color: 'var(--muted)', marginBottom: '10px' } }, 'Hệ thống tự đẩy lên đầu — không cần chờ giáo viên rà tay.'),
                h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
                  redTags.map(function(n){
                    return h('div', { key: n.id, style: { background: 'var(--surface)', border: '1px solid var(--critical)', borderRadius: '12px', padding: '14px 16px' } },
                      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' } },
                        h('div', { style: { flex: 1, minWidth: '200px' } },
                          h('div', { style: { fontWeight: 700, fontSize: '0.92rem' } }, n.name),
                          h('div', { style: { fontSize: '0.78rem', color: 'var(--muted)', marginTop: '2px' } }, n.chuDeName + ' · ' + n.baiName),
                          // THÊM 6/10/2026 — GỐC LỖI theo quan hệ tiên quyết giữa các nano-point
                          n.rootCause ? h('div', { style: { fontSize: '0.78rem', marginTop: '6px', color: 'var(--ink-2)' } },
                            n.rootCause.reason === 'probe'
                              ? '🔎 Nên kiểm tra nền tảng: ' + n.rootCause.name + ' (chưa kiểm tra)'
                              : '🧱 Gốc lỗi có thể là nền tảng: ' + n.rootCause.name + (n.rootCause.mastery != null ? ' (đang ' + Math.round(n.rootCause.mastery) + '%)' : '')) : null
                        ),
                        h('span', { style: { fontSize: '0.78rem', fontWeight: 700, color: 'var(--critical)', background: 'color-mix(in srgb, var(--critical) 12%, transparent)', padding: '3px 8px', borderRadius: '5px', whiteSpace: 'nowrap' } }, n.mastery + '%')
                      ),
                      h('div', { style: { fontSize: '0.76rem', color: 'var(--muted)', marginTop: '10px' } },
                        (n.videoUrl ? '▶️ Có Video Nano 3 phút' : '▶️ Video Nano 3 phút — thầy cô đang chuẩn bị nội dung') +
                        ' · ' + (n.conceptCard ? '📋 Có Thẻ ghi nhớ' : '📋 Thẻ ghi nhớ — thầy cô đang chuẩn bị nội dung')
                      ),
                      h('div', { style: { marginTop: '10px' } },
                        h('button', {
                          type: 'button',
                          className: 'btn btn-primary',
                          style: { fontSize: '0.8rem', padding: '6px 12px' },
                          onClick: function(){ startRemediation(n); }
                        }, (n.videoUrl || n.conceptCard) ? '🔒 Bắt đầu Vá lỗi (Video → Thẻ ghi nhớ → 5 bài tập) ➔' : '5 bài tập luyện Tag này ➔'),
                        n.rootCause ? h('button', {
                          type: 'button',
                          className: 'btn btn-secondary',
                          style: { fontSize: '0.8rem', padding: '6px 12px', marginLeft: '8px' },
                          onClick: function(){ startRemediation(window.OPC_NANO.getNano(n.rootCause.id) || n); }
                        }, '🧱 Luyện nền tảng trước ➔') : null
                      )
                    );
                  })
                )
              ) : h('div', { style: { marginBottom: '20px', padding: '14px 16px', background: 'var(--surface)', border: '1px solid var(--good)', borderRadius: '12px', fontSize: '0.86rem', color: 'var(--ink-2)' } },
                '✅ Hiện không có Tag nào ở mức Đỏ — tiếp tục duy trì phong độ!'
              ),

              h('h3', { style: { fontFamily: 'Literata, serif', fontSize: '1.05rem', marginBottom: '10px' } }, '16 Bài học · tự động khoá khi đạt Xanh'),
              h('div', { className: 'ps-topic-grid' },
                baiStatus.map(function(b){
                  var meta = STATUS_META[b.status];
                  var chapterClosed = !window.PrepScholarEngine.isTopicUnlocked(b.chuDeKey); // THÊM 28/9/2026
                  var lessonClosed = !chapterClosed && !!(window.PrepScholarEngine.isBaiLocked && window.PrepScholarEngine.isBaiLocked(b.key)); // THÊM 28/10/2026 — bài bị thầy cô khoá
                  var baiLocked = chapterClosed || lessonClosed;
                  return h('div', { key: b.key, className: 'ps-topic-card', style: { opacity: (b.status === 'green' || baiLocked) ? 0.7 : 1 } },
                    h('div', null,
                      h('div', { className: 'ps-topic-card-top' },
                        h('div', { className: 'ps-topic-title', style: { fontSize: '0.92rem' } }, (baiLocked ? '🔒 ' : '') + b.chuDeIcon + ' ' + b.name),
                        h('span', { style: { fontSize: '0.72rem', fontWeight: 700, color: meta.color, background: meta.bg, padding: '3px 8px', borderRadius: '999px', whiteSpace: 'nowrap' } }, meta.label)
                      ),
                      h('div', { style: { fontSize: '0.78rem', color: 'var(--muted)', marginTop: '4px' } },
                        b.mastery != null ? ('Trung bình các Tag: ' + b.mastery + '% (' + b.testedCount + '/' + b.totalCount + ' Tag đã kiểm tra)') : ('Chưa có Tag nào trong bài này được kiểm tra')
                      )
                    ),
                    h('div', { className: 'ps-topic-card-actions' },
                      h('span', { style: { fontSize: '0.78rem', color: 'var(--ink-2)' } }, b.chuDeName),
                      baiLocked
                        ? h('span', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, lessonClosed ? '🔒 Bài chưa mở — chờ thầy cô mở' : '🔒 Chương chưa mở')
                        : b.status === 'green'
                        ? h('span', { style: { fontSize: '0.78rem', color: 'var(--muted)' } }, 'Có thể ôn lại tuỳ chọn')
                        : h('button', {
                            type: 'button',
                            className: 'btn btn-secondary ps-drill-btn',
                            onClick: function(){ startBaiDrill(b.key, b.name); }
                          }, 'Luyện bài này ➔')
                    )
                  );
                })
              )
            );
          }
        })()
      )
      ), // đóng ternary "remediation ? renderRemediationStep(...) : ( examSession ? ... )"
      // Modal phát đoạn video chữa đề (xem renderWalkthroughButton).
      (wtModal && window.OPC_WALKTHROUGH) ? window.OPC_WALKTHROUGH.renderModal(h, wtModal, function(){ setWtModal(null); }) : null,
      // Hộp thoại xác nhận (Nộp bài, Dừng & chấm điểm, Làm lại...) — xem askConfirm.
      confirmDlg ? renderConfirmDialog() : null
    );
  }

  // Khởi động gắn vào DOM khi trang load
  function init(){
    var rootEl = document.getElementById('prepscholar-app-root');
    if(rootEl && ReactDOM){
      ReactDOM.render(h(PrepScholarApp), rootEl);
    }
  }

  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(window);
