/* ════════════════════════════════════
   POPUP CẢNH BÁO 18+
   Dùng: AgeGate.check(novel) — chỉ hiện khi novel.age_warning === true.
   Độc giả bấm xác nhận → nhớ 30 ngày trên trình duyệt (localStorage).
   ════════════════════════════════════ */
(function () {
  var KEY = 'pds0_age_ok';
  var TTL = 30 * 24 * 60 * 60 * 1000; // 30 ngày
  var shown = false;

  function confirmed() {
    try {
      var t = Number(localStorage.getItem(KEY));
      return t > 0 && Date.now() - t < TTL;
    } catch (e) { return false; }
  }
  function remember() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }

  function injectCss() {
    if (document.getElementById('age-gate-css')) return;
    var css = '' +
      '#ageGate{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;' +
        'background:rgba(6,6,6,.88);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);animation:agFade .25s ease}' +
      '#ageGate .ag-box{width:100%;max-width:440px;text-align:center;padding:36px 30px 28px;border-radius:6px;' +
        'background:linear-gradient(180deg,#171717,#101010);border:1px solid rgba(248,219,143,.3);' +
        'box-shadow:0 24px 80px rgba(0,0,0,.7),0 0 0 1px rgba(248,219,143,.06) inset;animation:agPop .3s cubic-bezier(.2,.9,.3,1.2)}' +
      '#ageGate .ag-badge{width:84px;height:84px;margin:0 auto 20px;border-radius:50%;display:flex;align-items:center;justify-content:center;' +
        'font-family:"Vollkorn",serif;font-weight:700;font-size:30px;letter-spacing:-.02em;color:#E8837E;' +
        'border:2px solid #E8837E;background:rgba(232,131,126,.08);box-shadow:0 0 28px rgba(232,131,126,.18)}' +
      '#ageGate h2{font-family:"Vollkorn",serif;font-weight:700;font-size:22px;color:#F8DB8F;margin-bottom:12px;line-height:1.3}' +
      '#ageGate p{font-family:"EB Garamond","Be Vietnam Pro",serif;font-size:16px;line-height:1.65;color:rgba(245,240,232,.72);margin-bottom:6px}' +
      '#ageGate .ag-terms{margin-top:14px;padding:12px 14px;border-radius:5px;font-size:14.5px;text-align:left;' +
        'background:rgba(248,219,143,.05);border:1px solid rgba(248,219,143,.16)}' +
      '#ageGate .ag-terms b{color:#F8DB8F;font-weight:600}' +
      '#ageGate .ag-novel{color:#F5F0E8;font-style:italic}' +
      '#ageGate .ag-actions{display:flex;flex-direction:column;gap:10px;margin-top:26px}' +
      '#ageGate button{font-family:"Vollkorn",serif;font-weight:600;font-size:14px;letter-spacing:.04em;padding:13px 18px;border-radius:5px;cursor:pointer;' +
        'transition:background .15s,transform .1s,border-color .15s}' +
      '#ageGate button:active{transform:translateY(1px)}' +
      '#ageGate .ag-yes{border:none;color:#0A0A0A;background:linear-gradient(135deg,#F8DB8F,#FFD166)}' +
      '#ageGate .ag-yes:hover{background:linear-gradient(135deg,#FFD166,#FFB800)}' +
      '#ageGate .ag-no{background:transparent;color:rgba(245,240,232,.7);border:1px solid rgba(248,219,143,.3)}' +
      '#ageGate .ag-no:hover{border-color:#F8DB8F;color:#F5F0E8}' +
      '#ageGate button:focus-visible{outline:2px solid #F8DB8F;outline-offset:2px}' +
      '#ageGate .ag-note{margin-top:16px;font-size:12.5px;color:rgba(245,240,232,.38)}' +
      'html.ag-lock,html.ag-lock body{overflow:hidden!important}' +
      '@keyframes agFade{from{opacity:0}to{opacity:1}}' +
      '@keyframes agPop{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:none}}' +
      '@media(max-width:480px){#ageGate .ag-box{padding:30px 20px 22px}#ageGate h2{font-size:19px}}';
    var st = document.createElement('style');
    st.id = 'age-gate-css';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function show(novel) {
    if (shown || document.getElementById('ageGate')) return;
    shown = true;
    injectCss();

    var el = document.createElement('div');
    el.id = 'ageGate';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'agTitle');
    el.setAttribute('aria-describedby', 'agDesc');
    el.innerHTML =
      '<div class="ag-box">' +
        '<div class="ag-badge" aria-hidden="true">18+</div>' +
        '<h2 id="agTitle">Nội dung dành cho người trưởng thành</h2>' +
        '<p id="agDesc">' + (novel && novel.title ? '<span class="ag-novel">' + esc(novel.title) + '</span> c' : 'C') +
          'ó thể chứa nội dung nhạy cảm, chỉ phù hợp với độc giả từ <b>đủ 18 tuổi</b> trở lên.</p>' +
        '<p class="ag-terms">Bằng việc bấm “Tiếp tục”, bạn <b>xác nhận đã đủ 18 tuổi</b>, tự nguyện đọc nội dung này và ' +
          '<b>chấp nhận mọi nội dung nhạy cảm</b> có trong truyện. Bạn tự chịu trách nhiệm về lựa chọn của mình; ' +
          'Phòng Đọc Số 0 không chịu trách nhiệm nếu người chưa đủ tuổi cố tình truy cập.</p>' +
        '<div class="ag-actions">' +
          '<button type="button" class="ag-yes" id="agYes">Tôi đã đủ 18 tuổi — Tiếp tục</button>' +
          '<button type="button" class="ag-no" id="agNo">Tôi chưa đủ 18 — Rời khỏi</button>' +
        '</div>' +
        '<div class="ag-note">Lựa chọn của bạn được ghi nhớ trong 30 ngày.</div>' +
      '</div>';
    document.body.appendChild(el);
    document.documentElement.classList.add('ag-lock');

    var yes = document.getElementById('agYes'), no = document.getElementById('agNo');
    yes.focus();

    yes.addEventListener('click', function () {
      remember();
      el.remove();
      document.documentElement.classList.remove('ag-lock');
      document.removeEventListener('keydown', trap, true);
      shown = false;
    });
    no.addEventListener('click', function () { window.location.replace('/'); });

    // Không cho đóng bằng Esc / click nền; giữ focus trong popup
    function trap(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); }
      if (e.key === 'Tab') {
        e.preventDefault();
        (document.activeElement === yes ? no : yes).focus();
      }
    }
    document.addEventListener('keydown', trap, true);
  }

  window.AgeGate = {
    check: function (novel) {
      if (novel && novel.age_warning === true && !confirmed()) show(novel);
    }
  };
})();
