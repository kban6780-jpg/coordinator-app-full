// GET /api/status — فحص حالة إعداد الذكاء الحقيقي (لا يكشف المفتاح أبدًا)
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error: 'الطريقة غير مدعومة. استعمل GET.' }));
  }
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  res.statusCode = 200;
  res.end(JSON.stringify({
    ok: true,
    configured: key.length > 0,
    provider: 'Google Gemini',
    model,
    note: key.length > 0
      ? 'الذكاء الحقيقي مهيأ على الخادم. المفتاح محفوظ في متغيرات البيئة ولا يظهر في المتصفح.'
      : 'الذكاء غير مهيأ بعد: ضع GEMINI_API_KEY في Vercel → Settings → Environment Variables ثم أعد النشر. لن تُعاد نتائج تجريبية مزيفة.',
  }));
};
