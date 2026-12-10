// GET /api/status — فحص حالة إعداد الذكاء الحقيقي والذاكرة على الخادم فقط (لا يكشف أي مفتاح أبدًا)
// مفاتيح التطبيق المحلية تظهر في الواجهة بدمج حالة الخادم مع الحقول المحلية — هذا الـ endpoint لا يعرفها.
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
        : 'الذاكرة غير مهيأة على الخادم: الصق مفتاح Zep في بطاقة «مفاتيح API داخل التطبيق» (تبويب المساعدين) أو اضبط ZEP_API_KEY في Vercel → Settings → Environment Variables ثم أعد النشر.',
    },
    wabi: {
      configured: ready.length > 0,
      provider: 'Wabi مباشر',
      note: ready.length > 0
        ? 'قناة Wabi مباشرة مهيأة على الخادم — تكلم مع Wabi من تبويب «🟢 Wabi مباشرة»: محادثة، تحويل الردود إلى مهام، وحفظ في الذاكرة.'
        : 'قناة Wabi مباشرة جاهزة لكن غير مهيأة: الصق مفتاحًا في بطاقة «مفاتيح API داخل التطبيق» ثم تكلم مع Wabi من تبويبه.',
    },
    note: ready.length > 0
      ? 'الذكاء الحقيقي مهيأ على الخادم عبر: ' + ready.map((p) => p.name).join('، ') + ' — الترتيب: Gemini ثم Groq ثم OpenRouter، وعند فشل الأول يُجرَّب التالي تلقائيًا. هذا الرد عن الخادم فقط؛ مفاتيح جهازك الملصقة داخل التطبيق تُدمج في الواجهة.'
      : 'الذكاء غير مهيأ على الخادم بعد: الصق مفتاحًا في بطاقة «مفاتيح API داخل التطبيق» (الأسرع) أو اضبط GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY في Vercel → Settings → Environment Variables ثم أعد النشر. لن تُعاد نتائج تجريبية مزيفة.',
  }));
};
