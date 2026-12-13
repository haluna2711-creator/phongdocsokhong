const crypto = require('crypto');
const { getSupabaseAdmin } = require('./supabaseAdmin');

// Giới hạn tần suất theo IP, lưu trong bảng "rate_limits" (chạy rate_limits.sql 1 lần).
// Trả về true nếu được phép. Nếu bảng/DB lỗi thì VẪN cho qua để không chặn độc giả thật.
async function allow(req, name, max, windowSec) {
  try {
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown')
      .split(',')[0].trim();
    const key = crypto.createHash('sha256').update(`${name}|${ip}`).digest('hex');
    const since = new Date(Date.now() - windowSec * 1000).toISOString();
    const db = getSupabaseAdmin();

    const count = async () => {
      const r = await db.from('rate_limits')
        .select('id', { count: 'exact', head: true })
        .eq('key', key).gte('created_at', since);
      if (r.error) throw r.error;
      return r.count || 0;
    };

    if (await count() >= max) return false;
    const { error } = await db.from('rate_limits').insert({ key });
    if (error) throw error;
    // Đếm lại sau khi ghi để nhiều request gửi cùng lúc không lách được.
    return (await count()) <= max;
  } catch (err) {
    console.error('rateLimit:', err.message);
    return true;
  }
}

module.exports = { allow };
