// GET /api/status — فحص حالة إعداد الذكاء الحقيقي والذاكرة (لا يكشف أي مفتاح أبدًا)
module.exports = (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.statusCode = 405;
    return res.end(JSON.stringify({ ok: false, error: 'الطريقة غير مدعومة. استعمل GET.' }));
  }
  const gemKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const groqKey = process.env.GROQ_API_KEY || '';
  const orKey = process.env.OPENROUTER_API_KEY || '';
  const zepKey = process.env.ZEP_API_KEY || '';

  const providers = [
    { name: 'Google Gemini', configured: gemKey.length > 0, model: process.env.GEMINI_MODEL || 'gemini-2.5-flash' },
    { name: 'Groq', configured: groqKey.length > 0, model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b' },
    { name: 'OpenRouter', configured: orKey.length > 0, model: process.env.OPENROUTER_MODEL || 'openrouter/free' },
  ];
  const ready = providers.filter((p) => p.configured);
  const first = ready[0] || providers[0];

  res.statusCode = 200;
  res.end(JSON.stringify({
    ok: true,
    configured: ready.length > 0,
    provider: first.name,
    model: first.model,
    providers,
    memory: {
      configured: zepKey.length > 0,
      provider: 'Zep',
      note: zepKey.length > 0
        ? 'الذاكرة مهيأة على الخادم عبر Zep. تُحفظ الملاحظات والنتائج وتُسترجع قبل كل تنفيذ.'
        : 'الذاكرة غير مهيأة بعد: ضع ZEP_API_KEY في Vercel → Settings → Environment Variables ثم أعد النشر.',
    },
    note: ready.length > 0
      ? 'الذكاء الحقيقي مهيأ على الخادم عبر: ' + ready.map((p) => p.name).join('، ') + ' — الترتيب: Gemini ثم Groq ثم OpenRouter، وعند فشل الأول يُجرَّب التالي تلقائيًا. المفاتيح في متغيرات البيئة ولا تظهر في المتصفح.'
      : 'الذكاء غير مهيأ بعد: ضع GEMINI_API_KEY (أو GROQ_API_KEY / OPENROUTER_API_KEY) في Vercel → Settings → Environment Variables ثم أعد النشر. لن تُعاد نتائج تجريبية مزيفة.',
  }));
};
