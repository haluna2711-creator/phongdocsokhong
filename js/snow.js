// Tuyết rơi trên header. Chỉ được app.js tải khi admin bật.
(() => {
  const header = document.getElementById('header');
  if (!header) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2';
  header.appendChild(cv);
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, flakes = [], raf = 0, last = 0, onScreen = true;

  const flake = () => ({
    x: Math.random() * w, y: Math.random() * h,
    r: 0.8 + Math.random() * 1.8,
    v: 12 + Math.random() * 22,      // px mỗi giây
    p: Math.random() * 6.28,         // pha đung đưa
  });

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = header.clientWidth; h = header.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mobile = w <= 768;
    flakes = Array.from({ length: mobile ? 18 : Math.min(60, Math.round(w / 28)) }, flake);
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    const dt = (t - last) / 1000;
    if (dt < 1 / 31) return;         // giới hạn ~30 khung/giây cho đỡ tốn pin
    last = t;
    const step = Math.min(dt, 0.1);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath();
    for (const f of flakes) {
      f.y += f.v * step;
      f.p += step;
      f.x += Math.sin(f.p) * 8 * step;
      if (f.y > h + f.r) { f.y = -f.r; f.x = Math.random() * w; }
      ctx.moveTo(f.x + f.r, f.y);
      ctx.arc(f.x, f.y, f.r, 0, 6.29);
    }
    ctx.fill();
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
