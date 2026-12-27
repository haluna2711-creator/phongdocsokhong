// Decor theo mùa: con trỏ chuột + hiệu ứng rơi trên header.
// christmas = người tuyết + tuyết; halloween = bí ngô + lá vàng;
// tet = bánh chưng + hoa đào và bao lì xì.
// Chỉ được app.js tải khi admin bật một chủ đề.
(() => {
  const theme = document.currentScript.dataset.theme;
  const halloween = theme === 'halloween';
  const tet = theme === 'tet';
  // Con trỏ người tuyết (SVG nhúng sẵn, điểm bấm ở đỉnh mũ).
  // Link, nút và ô nhập chữ vẫn giữ con trỏ bàn tay / chữ I như cũ.
  const snowman = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">'
    + '<g fill="#fff" stroke="#345" stroke-width="1"><circle cx="16" cy="23.5" r="7.5"/><circle cx="16" cy="12" r="5.5"/></g>'
    + '<path fill="#c33" d="M12 1h8v5h2v2H10V6h2zM10 16h12v3H10z"/>'
    + '<path fill="#f80" d="M16 12l7 1.5-7 1z"/>'
    + '<g fill="#222"><circle cx="14" cy="10.5" r="1"/><circle cx="18" cy="10.5" r="1"/><circle cx="16" cy="22" r="1"/><circle cx="16" cy="26" r="1"/></g></svg>';
  const pumpkin = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">'
    + '<path fill="#4a7c2a" d="M14 9l1-8 5 1-2 3v4z"/>'
    + '<g fill="#f47b16" stroke="#8a3b00"><ellipse cx="9.5" cy="19" rx="7.5" ry="10"/><ellipse cx="22.5" cy="19" rx="7.5" ry="10"/><ellipse cx="16" cy="19" rx="8" ry="11"/></g>'
    + '<path fill="#2a1200" d="M9 17l3-4 2 4zM18 17l2-4 3 4zM8 22l4 2 2-2 2 3 2-3 2 2 4-2q-3 7-8 7t-8-7z"/></svg>';
  // Bánh chưng: lá dong xanh, buộc lạt 2 ngang 2 dọc
  const banhChung = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">'
    + '<rect x="3" y="3" width="26" height="26" rx="3" fill="#3f7d2c" stroke="#173d10" stroke-width="1.5"/>'
    + '<path fill="none" stroke="#66a344" d="M4 10l6-6M4 28L28 4M22 28l6-6"/>'
    + '<path fill="none" stroke="#f1d58a" stroke-width="2" d="M11.5 3v26M20.5 3v26M3 11.5h26M3 20.5h26"/></svg>';
  const cursor = tet ? banhChung : halloween ? pumpkin : snowman;
  const style = document.createElement('style');
  style.textContent = `html{cursor:url("data:image/svg+xml,${encodeURIComponent(cursor)}") 16 ${tet ? 3 : 1},auto}`;
  document.head.appendChild(style);

  const header = document.getElementById('header');
  if (!header || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:2';
  header.appendChild(cv);
  const ctx = cv.getContext('2d');
  let w = 0, h = 0, flakes = [], raf = 0, last = 0, onScreen = true;

  // Vẽ sẵn hình một lần, sau đó chỉ sao chép lại (rất nhẹ)
  function makeSprite(draw) {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    g.translate(16, 16);
    draw(g);
    return c;
  }
  const leaf = color => makeSprite(g => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, -14);
    g.quadraticCurveTo(13, -4, 0, 10);
    g.quadraticCurveTo(-13, -4, 0, -14);
    g.fill();
    g.strokeStyle = '#8a5a00'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 15); g.stroke();   // gân và cuống
  });
  const snow = () => makeSprite(g => {
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      g.moveTo(0, 0); g.lineTo(0, -14);
      g.moveTo(-4, -13); g.lineTo(0, -9); g.lineTo(4, -13);   // nhánh nhỏ
      g.rotate(Math.PI / 3);
    }
    g.stroke();
  });
  // Hoa đào 5 cánh, nhụy hồng đậm
  const blossom = color => makeSprite(g => {
    g.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-7, -3, -11, -17, 0, -13);   // đầu cánh hơi khuyết
      g.bezierCurveTo(11, -17, 7, -3, 0, 0);
      g.fill();
      g.rotate(Math.PI * 2 / 5);
    }
    g.fillStyle = '#c2185b';
    g.beginPath(); g.arc(0, 0, 3.5, 0, Math.PI * 2); g.fill();
  });
  // Bao lì xì đỏ, nắp và đồng tiền vàng
  const liXi = () => makeSprite(g => {
    g.fillStyle = '#d61f26';
    g.fillRect(-10, -15, 20, 30);
    g.strokeStyle = '#ffd54a'; g.lineWidth = 1.5;
    g.strokeRect(-10, -15, 20, 30);
    g.beginPath(); g.moveTo(-10, -9); g.quadraticCurveTo(0, 0, 10, -9); g.stroke();
    g.fillStyle = '#ffd54a';
    g.beginPath(); g.arc(0, 3, 5.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#d61f26';
    g.fillRect(-2, 1, 4, 4);
  });
  // Lặp hoa đào trong mảng để hoa rơi nhiều hơn lì xì
  const sprites = tet ? [blossom('#ff8fb1'), liXi(), blossom('#ffb3c9')]
    : halloween ? ['#f5c518', '#e8a010', '#d9741a'].map(leaf) : [snow()];

  const flake = () => ({
    x: Math.random() * w, y: Math.random() * h,
    r: (tet ? 7 : halloween ? 5 : 3) + Math.random() * 4,   // nửa kích thước (px)
    img: sprites[Math.floor(Math.random() * sprites.length)],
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
    ctx.globalAlpha = tet || halloween ? 0.9 : 0.75;
    for (const f of flakes) {
      f.y += f.v * step;
      f.p += step;
      f.x += Math.sin(f.p) * 8 * step;
      if (f.y > h + f.r) { f.y = -f.r; f.x = Math.random() * w; }
      const a = tet ? Math.sin(f.p) * 0.6 : halloween ? Math.sin(f.p) * 1.2 : f.p * 0.5;   // hoa, lì xì, lá lắc; tuyết xoay
      const c = Math.cos(a) * dpr, n = Math.sin(a) * dpr;
      ctx.setTransform(c, n, -n, c, f.x * dpr, f.y * dpr);
      ctx.drawImage(f.img, -f.r, -f.r, f.r * 2, f.r * 2);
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
