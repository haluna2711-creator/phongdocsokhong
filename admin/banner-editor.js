// ── Chỉnh 3 ảnh nền đầu trang chủ (dùng trong admin/settings.html) ──
// Mỗi nền: { url, x, y, zoom }. url rỗng = dùng nền vũ trụ mặc định.
let BANNERS = [0, 1, 2].map(() => ({ url: '', x: 50, y: 50, zoom: 1 }));
let BANNER_IDX = 0;
let BANNERS_ON = true;

// Thêm tham số thu nhỏ (rộng tối đa 1600px) cho link từ các nguồn hỗ trợ.
// Nguồn khác giữ nguyên link. Tỉ lệ ảnh không đổi nên vị trí đã căn vẫn đúng.
function optimizeImageUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname;
    if (host === 'images.pexels.com') {
      u.searchParams.set('auto', 'compress');
      u.searchParams.set('cs', 'tinysrgb');
      u.searchParams.set('w', '1600');
    } else if (host === 'images.unsplash.com') {
      u.searchParams.set('auto', 'format');
      u.searchParams.set('q', '75');
      u.searchParams.set('w', '1600');
    } else if (host.endsWith('.files.wordpress.com')) {
      u.searchParams.set('w', '1600');
    } else if (host.endsWith('.blogspot.com') || host === 'blogger.googleusercontent.com') {
      u.pathname = u.pathname.replace(/\/s\d+\/(?=[^/]+$)/, '/s1600/');
    } else {
      return url;
    }
    return u.toString();
  } catch (_) {
    return url;
  }
}

async function loadBanners() {
  const r = await api('/api/auth-register?action=banners-get&all=1');
  BANNERS_ON = r.enabled !== false;
  if (r.banners && r.banners.length) BANNERS = BANNERS.map((b, i) => ({ ...b, ...r.banners[i] }));
}

function bannerCardHtml() {
  return `
    <div class="card">
      <h2>Ảnh nền đầu trang chủ</h2>
      <p class="hint" style="margin-bottom:14px">
        Dán link ảnh, rồi kéo ảnh trong khung để căn. Nên dùng ảnh ngang, rộng từ 1600px.
        Để trống link sẽ dùng lại nền mặc định.
      </p>
      <div class="gate-row" style="margin-bottom:16px">
        <span class="gate-status ${BANNERS_ON ? 'is-open' : 'is-closed'}" id="bnState">${BANNERS_ON ? '● Đang dùng ảnh của bạn' : '● Đang dùng nền mặc định'}</span>
        <label class="switch">
          <input type="checkbox" id="bnOn" aria-label="Hiển thị ảnh nền của tôi" ${BANNERS_ON ? 'checked' : ''}/>
          <span class="slider"></span>
        </label>
      </div>
      <div class="bn-tabs">
        ${[0, 1, 2].map(i => `<button type="button" class="chip-toggle" data-bn="${i}">Nền ${i + 1}</button>`).join('')}
      </div>
      <div class="field"><label for="bnUrl">Link ảnh (https://...)</label><input type="text" id="bnUrl"/></div>
      <div class="hint" id="bnStatus"></div>
      <label>Máy tính</label>
      <div class="bn-frame bn-desktop"><img alt=""/></div>
      <label>Điện thoại</label>
      <div class="bn-frame bn-mobile"><img alt=""/></div>
      <div class="field"><label for="bnZoom">Phóng to</label><input type="range" id="bnZoom" min="1" max="3" step="0.01" style="width:100%"/></div>
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn" id="bnReset">Đặt lại vị trí</button>
        <button type="button" class="btn btn-gold" id="bnSave">Lưu 3 ảnh nền</button>
      </div>
    </div>`;
}

function initBannerEditor() {
  const $ = id => document.getElementById(id);
  const frames = [...document.querySelectorAll('.bn-frame')];
  const tabs = [...document.querySelectorAll('[data-bn]')];
  const cur = () => BANNERS[BANNER_IDX];
  const clamp = v => Math.min(100, Math.max(0, v));

  function paint() {
    const b = cur();
    frames.forEach(f => {
      const img = f.firstElementChild;
      img.style.objectPosition = img.style.transformOrigin = `${b.x}% ${b.y}%`;
      img.style.transform = `scale(${b.zoom})`;
    });
  }

  function loadImage() {
    const url = cur().url;
    $('bnStatus').textContent = url ? 'Đang tải ảnh...' : 'Đang dùng nền mặc định.';
    frames.forEach(f => {
      const img = f.firstElementChild;
      img.style.display = 'none';
      img.onload = () => { img.style.display = 'block'; $('bnStatus').textContent = ''; };
      img.onerror = () => {
        $('bnStatus').textContent = 'Không tải được ảnh. Hãy dùng link trực tiếp tới file ảnh (thường kết thúc bằng .jpg, .png, .webp).';
      };
      if (url) img.src = url; else img.removeAttribute('src');
    });
    paint();
  }

  function select(i) {
    BANNER_IDX = i;
    tabs.forEach((t, k) => t.classList.toggle('active', k === i));
    $('bnUrl').value = cur().url;
    $('bnZoom').value = cur().zoom;
    loadImage();
  }

  tabs.forEach(t => t.addEventListener('click', () => select(+t.dataset.bn)));
  $('bnUrl').addEventListener('input', e => {
    const url = optimizeImageUrl(e.target.value.trim());
    // Chỉ viết lại ô nhập khi dán, để không làm nhảy con trỏ lúc đang gõ tay
    if (e.inputType === 'insertFromPaste') e.target.value = url;
    Object.assign(cur(), { url, x: 50, y: 50, zoom: 1 });
    $('bnZoom').value = 1;
    loadImage();
  });
  $('bnZoom').addEventListener('input', e => { cur().zoom = +e.target.value; paint(); });
  $('bnReset').addEventListener('click', () => {
    Object.assign(cur(), { x: 50, y: 50, zoom: 1 });
    $('bnZoom').value = 1;
    paint();
  });

  // Kéo ảnh bằng chuột hoặc ngón tay
  frames.forEach(frame => {
    let last = null;
    frame.addEventListener('pointerdown', e => {
      if (!cur().url) return;
      last = { x: e.clientX, y: e.clientY };
      frame.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    frame.addEventListener('pointermove', e => {
      const img = frame.firstElementChild;
      if (!last || !img.naturalWidth) return;
      const b = cur();
      const W = frame.clientWidth, H = frame.clientHeight;
      const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * b.zoom;
      const overX = img.naturalWidth * s - W, overY = img.naturalHeight * s - H;
      if (overX > 1) b.x = clamp(b.x - (e.clientX - last.x) / overX * 100);
      if (overY > 1) b.y = clamp(b.y - (e.clientY - last.y) / overY * 100);
      last = { x: e.clientX, y: e.clientY };
      paint();
    });
    ['pointerup', 'pointercancel'].forEach(n => frame.addEventListener(n, () => { last = null; }));
  });

  $('bnSave').addEventListener('click', async () => {
    const btn = $('bnSave');
    const bad = BANNERS.findIndex(b => b.url && !/^https:\/\//i.test(b.url));
    if (bad > -1) return toast(`Nền ${bad + 1}: link phải bắt đầu bằng https://`, 'err');
    btn.disabled = true;
    try {
      await api('/api/auth-register?action=banners-set', { method: 'POST', body: { banners: BANNERS } });
      toast('Đã lưu ảnh nền', 'ok');
    } catch (err) {
      toast('Lỗi: ' + err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  });

  $('bnOn').addEventListener('change', async e => {
    const input = e.target;
    input.disabled = true;
    try {
      ({ enabled: BANNERS_ON } = await api(`/api/auth-register?action=banners-toggle&on=${input.checked}`));
      toast(BANNERS_ON ? 'Đã hiển thị ảnh nền của bạn' : 'Đã quay về nền mặc định', 'ok');
    } catch (err) {
      toast('Lỗi: ' + err.message, 'err');
    }
    input.checked = BANNERS_ON;
    input.disabled = false;
    $('bnState').textContent = BANNERS_ON ? '● Đang dùng ảnh của bạn' : '● Đang dùng nền mặc định';
    $('bnState').className = 'gate-status ' + (BANNERS_ON ? 'is-open' : 'is-closed');
  });

  select(BANNER_IDX);
}
