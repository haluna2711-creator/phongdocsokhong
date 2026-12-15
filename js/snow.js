// Giáng sinh: con trỏ người tuyết + tuyết rơi trên header. Chỉ được app.js tải khi admin bật.
(() => {
  // Con trỏ người tuyết (SVG nhúng sẵn, điểm bấm ở đỉnh mũ).
  // Link, nút và ô nhập chữ vẫn giữ con trỏ bàn tay / chữ I như cũ.
  const snowman = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">'
    + '<g fill="#fff" stroke="#345" stroke-width="1"><circle cx="16" cy="23.5" r="7.5"/><circle cx="16" cy="12" r="5.5"/></g>'
    + '<path fill="#c33" d="M12 1h8v5h2v2H10V6h2zM10 16h12v3H10z"/>'
    + '<path fill="#f80" d="M16 12l7 1.5-7 1z"/>'
    + '<g fill="#222"><circle cx="14" cy="10.5" r="1"/><circle cx="18" cy="10.5" r="1"/><circle cx="16" cy="22" r="1"/><circle cx="16" cy="26" r="1"/></g></svg>';
  const style = document.createElement('style');
  style.textContent = `html{cursor:url("data:image/svg+xml,${encodeURIComponent(snowman)}") 16 1,auto}`;
  document.head.appendChild(style);

  const header = document.getElementById('header');
  if (!header || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2';
  header.appendChild(cv);
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, flakes = [], raf = 0, last = 0, onScreen = true;

  // Vẽ bông tuyết 6 cánh một lần, sau đó chỉ sao chép lại (rất nhẹ)
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 32;
  const g = sprite.getContext('2d');
  g.translate(16, 16);
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.moveTo(0, 0); g.lineTo(0, -14);
    g.moveTo(-4, -13); g.lineTo(0, -9); g.lineTo(4, -13);   // nhánh nhỏ
    g.rotate(Math.PI / 3);
  }
  g.stroke();

  const flake = () => ({
    x: Math.random() * w, y: Math.random() * h,
    r: 3 + Math.random() * 4,        // nửa kích thước bông (px)
    v: 12 + Math.random() * 22,      // px mỗi giây
    p: Math.random() * 6.28,         // pha đung đưa
  });

  let dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = header.clientWidth; h = header.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mobile = w <= 768;
    flakes = Array.from({ length: mobile ? 14 : Math.min(40, Math.round(w / 45)) }, flake);
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = (t - last) / 1000;
    if (dt < 1 / 31) return;         // giới hạn ~30 khung/giây cho đỡ tốn pin
    last = t;
    const step = Math.min(dt, 0.1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.75;
    for (const f of flakes) {
      f.y += f.v * step;
      f.p += step;
      f.x += Math.sin(f.p) * 8 * step;
      if (f.y > h + f.r) { f.y = -f.r; f.x = Math.random() * w; }
      const a = f.p * 0.5;           // xoay chậm
      const c = Math.cos(a) * dpr, n = Math.sin(a) * dpr;
      ctx.setTransform(c, n, -n, c, f.x * dpr, f.y * dpr);
      ctx.drawImage(sprite, -f.r, -f.r, f.r * 2, f.r * 2);
    }
  }

  // Chỉ chạy khi header đang nhìn thấy và tab đang mở
  function sync() {
    const run = onScreen && !document.hidden;
    if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  new ResizeObserver(resize).observe(header);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; sync(); }).observe(header);
  document.addEventListener('visibilitychange', sync);
})();
