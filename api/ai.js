// POST /api/ai — بوابة الخادم الوحيدة نحو Gemini.
// المفتاح يُقرأ من متغيرات بيئة Vercel (GEMINI_API_KEY) ولا يغادر الخادم أبدًا.
// عند غياب المفتاح أو فشل الشبكة: خطأ صريح — لا نتائج تجريبية مزيفة.

const MAX_PROMPT = 8000;

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, error: 'الطريقة غير مدعومة. استعمل POST.' });
  }

  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!key) {
    return send(res, 503, {
      ok: false,
      code: 'AI_NOT_CONFIGURED',
      error: 'الذكاء الحقيقي غير مهيأ: لم يُضبط GEMINI_API_KEY في متغيرات بيئة Vercel بعد.',
    });
  }

  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
  req.on('end', async () => {
    let data;
    try { data = JSON.parse(body || '{}'); } catch { return send(res, 400, { ok: false, error: 'جسم الطلب ليس JSON صالحًا.' }); }

    const prompt = String(data.prompt || '').trim();
    if (!prompt) return send(res, 400, { ok: false, error: 'النص (prompt) مطلوب.' });
    if (prompt.length > MAX_PROMPT) return send(res, 400, { ok: false, error: 'النص طويل جدًا (الحد 8000 حرف).' });

    const model = String(data.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash');
    const safeModel = /^[a-z0-9.\-_]+$/i.test(model) ? model : 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(key)}`;

    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
        }),
      });
      if (!r.ok) {
        const t = await r.text().catch(() => '');
        return send(res, 502, { ok: false, code: 'AI_UPSTREAM_ERROR', error: `رفض المزوّد الطلب (HTTP ${r.status}). تحقق من المفتاح والنموذج.`, detail: t.slice(0, 300) });
      }
      const d = await r.json().catch(() => null);
      const text = d && d.candidates && d.candidates[0] && d.candidates[0].content
        ? (d.candidates[0].content.parts || []).map((p) => p.text || '').join('')
        : '';
      if (!text.trim()) return send(res, 502, { ok: false, code: 'AI_EMPTY_RESPONSE', error: 'لم يرجع النموذج أي نص. أعد المحاولة.' });
      return send(res, 200, { ok: true, text: text.trim(), model: safeModel });
    } catch (e) {
      return send(res, 502, { ok: false, code: 'AI_NETWORK_ERROR', error: 'تعذر الاتصال بخدمة الذكاء: ' + (e && e.message ? e.message : 'خطأ شبكة') });
    }
  });
};
