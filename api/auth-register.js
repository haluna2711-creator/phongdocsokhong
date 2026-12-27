// ════════════════════════════════════
// PHÒNG ĐỌC SỐ 0 — Auth Gate API (Supabase)
// Dùng bởi js/auth.js: GET /api/auth-register?action=register&email=...
//                       GET /api/auth-register?action=verify&email=...&code=...
//                       GET /api/auth-register?action=gate-status   (public)
// Dùng bởi admin/settings.html:
//                       GET  /api/auth-register?action=gate-set&open=true|false  (chỉ admin)
//                       GET  /api/auth-register?action=announcement-get          (public)
//                       POST /api/auth-register?action=announcement-set  body:{text} (chỉ admin)
//
// LƯU Ý: các action gate-status/gate-set được gộp CHUNG vào file này (thay vì
// tạo file api/registration-gate.js riêng) để không vượt quá giới hạn 12
// Serverless Functions/deployment của Vercel Hobby plan.
//
// Bảng Supabase "readers" (đúng theo schema hiện tại của bạn):
//   - id             uuid, primary key, default gen_random_uuid()
//   - email          text, unique, not null
//   - access_code    text, not null (mã truy cập, ví dụ 8 ký tự)
//   - disabled       boolean, not null, default false
//   - created_at     timestamptz, not null, default now()
//   - last_login_at  timestamptz, nullable — CẦN THÊM MỚI bằng lệnh:
//       alter table public.readers add column if not exists last_login_at timestamptz;
//     Cập nhật mỗi lần verify thành công, dùng bởi api/cron-lock-inactive.js
//     để tự khoá tài khoản không đăng nhập trong 2 năm (nếu NULL thì tính
//     theo created_at, tức là chưa từng đăng nhập lần nào kể từ lúc đăng ký).
//
// Biến môi trường cần thiết trên Vercel:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  — xem api/_lib/supabaseAdmin.js
//   MAIL_SENDER_URL   — URL /exec của gas/MailSender.gs
//   MAIL_SENDER_KEY   — phải trùng với Script Property "MAIL_KEY" trong Apps Script
// ════════════════════════════════════

const { getSupabaseAdmin } = require('./_lib/supabaseAdmin');
const { requireAdmin } = require('./_lib/auth');
const {
  isValidEmailFormat,
  getDomain,
  isDisposableDomain,
  domainCanReceiveMail,
  getClientIp,
  checkRateLimit,
  recordSend,
} = require('./_lib/emailGuard');

// Bỏ các ký tự dễ nhầm lẫn khi đọc mã qua email (0/O, 1/I).
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function genCode(len = 8) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

async function sendCodeEmail(email, code) {
  const base = process.env.MAIL_SENDER_URL;
  const key = process.env.MAIL_SENDER_KEY;
  if (!base) throw new Error('Thiếu biến môi trường MAIL_SENDER_URL.');
  if (!key) throw new Error('Thiếu biến môi trường MAIL_SENDER_KEY.');

  const qs = new URLSearchParams({ action: 'sendCode', key, email, code });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  let r, data;
  try {
    r = await fetch(`${base}?${qs.toString()}`, { signal: controller.signal });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Apps Script phản hồi quá chậm.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
  try {
    data = await r.json();
  } catch (_) {
    throw new Error('Apps Script không trả về JSON hợp lệ (kiểm tra quyền deployment: "Anyone").');
  }
  if (!data.ok) throw new Error(data.error || 'Gửi email thất bại.');
}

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

module.exports = async function handler(req, res) {
  try {
    const action = String(req.query.action || '').trim();
    const db = getSupabaseAdmin();

    // ── Trạng thái cổng đăng ký: public, không cần email/đăng nhập ──
    // Gọi bởi js/auth.js để biết cổng đang mở hay đang bị admin khoá.
    if (action === 'gate-status') {
      const { data, error } = await db
        .from('app_settings')
        .select('value')
        .eq('key', 'registration_open')
        .maybeSingle();
      if (error) return res.status(200).json({ ok: true, open: true });
      const open = data ? data.value !== false : true;
      // Chỉ để hiện gợi ý (việc khoá do server kiểm tra lúc đăng ký), nên cache được
      if (!req.query.fresh) res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(200).json({ ok: true, open });
    }

    // ── Khoá / mở cổng đăng ký: CHỈ admin ──
    // Gọi bởi admin/settings.html. Dùng GET với query ?open=true|false để
    // dùng chung được với 1 file API duy nhất (tránh tạo thêm Serverless
    // Function mới — Vercel Hobby giới hạn tối đa 12 function/deployment).
    if (action === 'gate-set') {
      if (!requireAdmin(req, res)) return;
      const openRaw = String(req.query.open || '').trim();
      if (openRaw !== 'true' && openRaw !== 'false') {
        return res.status(400).json({ ok: false, reason: 'missing_open' });
      }
      const open = openRaw === 'true';
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'registration_open', value: open, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, open });
    }

    // ── Dòng thông báo chạy (marquee) trên trang chủ: public, không cần đăng nhập ──
    // Gọi bởi js/app.js (initAnnouncement) để lấy nội dung admin đã nhập.
    if (action === 'announcement-get') {
      const { data, error } = await db
        .from('app_settings')
        .select('value')
        .eq('key', 'announcement_text')
        .maybeSingle();
      if (error) return res.status(200).json({ ok: true, text: '' });
      const text = data && typeof data.value === 'string' ? data.value : '';
      return res.status(200).json({ ok: true, text });
    }

    // ── Cập nhật nội dung dòng thông báo: CHỈ admin ──
    // Gọi bởi admin/settings.html. Dùng POST + body { text } để tránh giới
    // hạn độ dài query string nếu admin nhập thông báo dài.
    if (action === 'announcement-set') {
      if (!requireAdmin(req, res)) return;
      const body = req.body || {};
      const text = String(body.text || '').trim().slice(0, 500);
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'announcement_text', value: text, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, text });
    }

    // ── 3 ảnh nền đầu trang chủ: đọc public, lưu CHỈ admin ──
    // ── Gộp cấu hình trang cho độc giả: 1 lần gọi, 1 truy vấn, CDN cache 60 giây ──
    if (action === 'site-get') {
      const { data, error } = await db
        .from('app_settings')
        .select('key, value')
        .in('key', ['hero_banners', 'hero_banners_on', 'decor_theme', 'snow_enabled', 'footer_text', 'announcement_text']);
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      const get = (k) => (data.find((row) => row.key === k) || {}).value;
      const list = get('hero_banners');
      const banners = get('hero_banners_on') !== false && Array.isArray(list)
        ? list.map((b) => ({ ...b, url: b.url ? optimizeImageUrl(b.url) : '' }))
        : [];
      const text = get('announcement_text');
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=60');
      return res.status(200).json({
        ok: true,
        banners,
        theme: get('decor_theme') || (get('snow_enabled') === true ? 'christmas' : 'none'),
        footer: get('footer_text') || null,
        text: typeof text === 'string' ? text : '',
      });
    }

    if (action === 'banners-get') {
      const { data, error } = await db
        .from('app_settings')
        .select('key, value')
        .in('key', ['hero_banners', 'hero_banners_on']);
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      const get = (k) => (data.find((row) => row.key === k) || {}).value;
      const list = get('hero_banners');
      const enabled = get('hero_banners_on') !== false;
      const saved = Array.isArray(list) ? list : [];
      // Link đã lưu từ trước cũng được thu nhỏ, không cần lưu lại
      const banners = saved.map((b) => ({ ...b, url: b.url ? optimizeImageUrl(b.url) : '' }));
      // Đang tắt: trang chủ nhận danh sách rỗng nên dùng nền mặc định; admin (all=1) vẫn thấy link đã lưu
      return res.status(200).json({ ok: true, enabled, banners: enabled || req.query.all ? banners : [] });
    }

    if (action === 'banners-toggle') {
      if (!requireAdmin(req, res)) return;
      const enabled = req.query.on === 'true';
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'hero_banners_on', value: enabled, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, enabled });
    }

    if (action === 'banners-set') {
      if (!requireAdmin(req, res)) return;
      const list = req.body && req.body.banners;
      if (req.method !== 'POST' || !Array.isArray(list) || list.length !== 3) {
        return res.status(400).json({ ok: false, reason: 'invalid_banners' });
      }
      const num = (v, min, max, def) =>
        Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : def;
      const banners = list.map((b) => {
        const url = String((b && b.url) || '').trim().slice(0, 1000);
        return {
          url: /^https:\/\//i.test(url) ? optimizeImageUrl(url) : '',
          x: num(b && b.x, 0, 100, 50),
          y: num(b && b.y, 0, 100, 50),
          zoom: num(b && b.zoom, 1, 3, 1),
        };
      });
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'hero_banners', value: banners, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, banners });
    }

    // ── Chủ đề decor (none / christmas / halloween / tet): đọc public, đổi CHỈ admin ──
    if (action === 'decor-get') {
      const { data, error } = await db
        .from('app_settings')
        .select('key, value')
        .in('key', ['decor_theme', 'snow_enabled']);
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      const get = (k) => (data.find((row) => row.key === k) || {}).value;
      // Chưa lưu chủ đề lần nào thì giữ theo công tắc tuyết cũ
      const theme = get('decor_theme') || (get('snow_enabled') === true ? 'christmas' : 'none');
      // CDN giữ 60 giây để không gọi DB ở mỗi lượt xem (admin thêm ?fresh=1)
      if (!req.query.fresh) res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(200).json({ ok: true, theme });
    }

    if (action === 'decor-set') {
      if (!requireAdmin(req, res)) return;
      const theme = String(req.query.theme || '');
      if (!['none', 'christmas', 'halloween', 'tet'].includes(theme)) {
        return res.status(400).json({ ok: false, reason: 'invalid_theme' });
      }
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'decor_theme', value: theme, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, theme });
    }

    // ── 2 dòng chữ chân trang: đọc public, lưu CHỈ admin ──
    if (action === 'footer-get') {
      const { data, error } = await db
        .from('app_settings')
        .select('value')
        .eq('key', 'footer_text')
        .maybeSingle();
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      if (!req.query.fresh) res.setHeader('Cache-Control', 'public, s-maxage=60');
      return res.status(200).json({ ok: true, footer: data ? data.value : null });
    }

    if (action === 'footer-set') {
      if (!requireAdmin(req, res)) return;
      if (req.method !== 'POST') return res.status(405).json({ ok: false, reason: 'method_not_allowed' });
      const body = req.body || {};
      const clean = (v) => String(v || '').trim().slice(0, 200);
      const footer = { line1: clean(body.line1), line2: clean(body.line2) };
      const { error } = await db
        .from('app_settings')
        .upsert(
          { key: 'footer_text', value: footer, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      return res.status(200).json({ ok: true, footer });
    }

    const email = String(req.query.email || '').trim().toLowerCase();

    // Check định dạng CHẶT (không chỉ "có dấu @"). Áp dụng cho mọi action
    // dùng email (register + verify) để tránh truy vấn DB với rác đầu vào.
    if (!email || !isValidEmailFormat(email)) {
      return res.status(200).json({ ok: false, reason: 'invalid_email' });
    }

    // ── Đăng ký: tạo mã mới, gửi email ──
    if (action === 'register') {
      // Luôn kiểm tra email đã có sẵn trong bảng "readers" TRƯỚC — người đã
      // đăng ký từ trước đó (đã có access_code) không bị ảnh hưởng bởi việc
      // khoá cổng, họ vẫn được báo "already_registered" như bình thường để
      // front-end chuyển họ sang bước đăng nhập (action=verify).
      const { data: existing, error: selErr } = await db
        .from('readers')
        .select('id, disabled')
        .eq('email', email)
        .maybeSingle();
      if (selErr) return res.status(500).json({ ok: false, reason: selErr.message });

      if (existing) {
        if (existing.disabled) {
          return res.status(200).json({ ok: false, reason: 'account_disabled' });
        }
        return res.status(200).json({ ok: false, reason: 'already_registered' });
      }

      // Email này CHƯA từng đăng ký → đây là người đăng ký mới. Chỉ ở
      // trường hợp này mới kiểm tra cổng đăng ký có đang bị admin khoá
      // không (/admin/settings.html). Người đã đăng ký (nhánh ở trên) luôn
      // được đăng nhập bình thường dù cổng đang khoá.
      const { data: gate, error: gateErr } = await db
        .from('app_settings')
        .select('value')
        .eq('key', 'registration_open')
        .maybeSingle();
      const registrationOpen = gateErr ? true : (gate ? gate.value !== false : true);
      if (!registrationOpen) {
        return res.status(200).json({ ok: false, reason: 'registration_closed' });
      }

      // ── Chặn gửi email "vô tội vạ" ──
      // 1) Email rác / dùng 1 lần (mailinator, 10minutemail, yopmail, ...):
      //    không phải chủ nhân thật, không có giá trị để liên hệ lâu dài.
      const domain = getDomain(email);
      if (isDisposableDomain(domain)) {
        return res.status(200).json({ ok: false, reason: 'disposable_email' });
      }

      // 2) Domain không tồn tại / không nhận được mail (không có MX/A/AAAA):
      //    chặn trước khi tốn 1 lượt gửi mail chắc chắn bounce.
      const canReceive = await domainCanReceiveMail(domain);
      if (!canReceive) {
        return res.status(200).json({ ok: false, reason: 'domain_not_found' });
      }

      // 3) Rate limit theo email cụ thể + theo IP nguồn: chặn "bom mail" 1
      //    hộp thư hoặc script tự động thử hàng loạt email khác nhau.
      const ip = getClientIp(req);
      const rl = await checkRateLimit(db, email, ip);
      if (!rl.allowed) {
        return res.status(200).json({ ok: false, reason: rl.reason });
      }

      const code = genCode();
      const { error: insErr } = await db
        .from('readers')
        .insert({ email, access_code: code, disabled: false });
      if (insErr) return res.status(500).json({ ok: false, reason: insErr.message });

      try {
        await sendCodeEmail(email, code);
        await recordSend(db, email, ip);
      } catch (mailErr) {
        // Đã lưu email+mã ở DB nhưng gửi mail thất bại — báo lỗi rõ ràng
        // thay vì để front-end hiểu nhầm là lỗi mạng.
        return res.status(502).json({ ok: false, reason: 'mail_failed', detail: mailErr.message });
      }

      return res.status(200).json({ ok: true });
    }

    // ── Xác thực: kiểm tra email + mã ──
    if (action === 'verify') {
      const code = String(req.query.code || '').trim().toUpperCase();
      if (!code) return res.status(200).json({ ok: false, reason: 'invalid_code' });

      const { data: reader, error } = await db
        .from('readers')
        .select('id, access_code, disabled')
        .eq('email', email)
        .maybeSingle();
      if (error) return res.status(500).json({ ok: false, reason: error.message });
      if (!reader) return res.status(200).json({ ok: false, reason: 'email_not_found' });
      if (reader.disabled) return res.status(200).json({ ok: false, reason: 'account_disabled' });
      if (String(reader.access_code).toUpperCase() !== code) {
        return res.status(200).json({ ok: false, reason: 'wrong_code' });
      }

      // Đăng nhập thành công → cập nhật mốc hoạt động gần nhất. Không chặn
      // response nếu update lỗi (không quan trọng bằng việc cho vào được).
      await db
        .from('readers')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', reader.id);

      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, reason: 'unknown_action' });
  } catch (err) {
    return res.status(500).json({ ok: false, reason: err.message });
  }
};
