const crypto = require('crypto');
const { signSession, setSessionCookie } = require('./_lib/auth');
const { getSupabaseAdmin } = require('./_lib/supabaseAdmin');

// Chống dò mật khẩu: tối đa MAX_FAILS lần thử sai trong WINDOW_MIN phút cho mỗi IP.
// Cần bảng "login_attempts" trên Supabase (chạy file login_attempts.sql 1 lần).
const MAX_FAILS = 5;
const WINDOW_MIN = 15;

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();

// Vercel tự ghi đè các header này nên người gọi không giả mạo được IP.
function clientIp(req) {
  const fwd = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '';
  return String(fwd).split(',')[0].trim() || 'unknown';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, reason: 'method_not_allowed' });
  }

  const { password } = req.body || {};
  const expected = process.env.ADMIN_PASSWORD;

  if (!expected) {
    return res.status(500).json({ ok: false, reason: 'server_not_configured' });
  }
  if (!password) {
    return res.status(401).json({ ok: false, reason: 'wrong_password' });
  }

  try {
    const db = getSupabaseAdmin();
    // Lưu mã băm thay vì IP thật.
    const ipHash = sha(clientIp(req)).toString('hex');
    const since = new Date(Date.now() - WINDOW_MIN * 60 * 1000).toISOString();

    const countRecent = async () => {
      const { count, error } = await db.from('login_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('ip_hash', ipHash).gte('created_at', since);
      if (error) throw error;
      return count || 0;
    };

    const blocked = () => {
      res.setHeader('Retry-After', String(WINDOW_MIN * 60));
      return res.status(429).json({ ok: false, reason: 'too_many_attempts' });
    };

    if (await countRecent() >= MAX_FAILS) return blocked();

    // Ghi lượt thử TRƯỚC khi so mật khẩu, để gửi nhiều request cùng lúc không lách được.
    const { error: insErr } = await db.from('login_attempts').insert({ ip_hash: ipHash });
    if (insErr) throw insErr;
    if (await countRecent() > MAX_FAILS) return blocked();

    // So sánh thời gian cố định, tránh lộ thông tin qua tốc độ phản hồi.
    if (!crypto.timingSafeEqual(sha(password), sha(expected))) {
      return res.status(401).json({ ok: false, reason: 'wrong_password' });
    }

    // Đúng mật khẩu → xoá lịch sử của IP này.
    await db.from('login_attempts').delete().eq('ip_hash', ipHash);
    setSessionCookie(res, signSession());
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('admin-login:', err.message);
    // Không kiểm tra được giới hạn thì không cho đăng nhập.
    return res.status(500).json({ ok: false, reason: 'login_unavailable' });
  }
};
