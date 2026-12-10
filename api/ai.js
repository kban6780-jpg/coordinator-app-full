// POST /api/ai — بوابة الخادم الوحيدة نحو نماذج الذكاء الحقيقي.
// المفاتيح: متغيرات بيئة Vercel أولًا، أو مفاتيح العميل المُلصقة داخل التطبيق (clientKeys) تُستخدم فورًا ولا تُخزَّن ولا تُسجَّل ولا تُعاد أبدًا.
// سلسلة المزودين (الأول المتاح يجيب، وعند فشله يُجرَّب التالي تلقائيًا):
//   1) Google Gemini   — GEMINI_API_KEY (اختياري: GEMINI_MODEL، الافتراضي gemini-2.5-flash)
//   2) Groq            — GROQ_API_KEY (اختياري: GROQ_MODEL، الافتراضي openai/gpt-oss-120b) — مجاني بلا بطاقة
//   3) OpenRouter      — OPENROUTER_API_KEY (اختياري: OPENROUTER_MODEL، الافتراضي openrouter/free) — نماذج :free مجانية
// عند غياب كل المفاتيح أو فشل كل المزودين: خطأ صريح — لا نتائج تجريبية مزيفة.
// الذاكرة (Zep): إن أُرسل userUuid وكانت الذاكرة مهيأة، تُسترجع سياق سابق قبل التنفيذ (best-effort).

const MAX_PROMPT = 8000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

function safeModel(m, fallback) {
  const v = String(m || fallback || '').trim();
  return /^[a-z0-9.\-_/:]+$/i.test(v) ? v : fallback;
}

function cleanKey(v) {
  return String(v || '').replace(/\s+/g, '').slice(0, 500);
}

function providers(data) {
  const list = [];
  const client = (data && data.clientKeys && typeof data.clientKeys === 'object') ? data.clientKeys : {};
  const gemKey = cleanKey(client.gemini) || cleanKey(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
  if (gemKey) list.push({ name: 'Google Gemini', type: 'gemini', key: gemKey, model: safeModel(client.geminiModel || data.model || process.env.GEMINI_MODEL, 'gemini-2.5-flash') });
  const groqKey = cleanKey(client.groq) || cleanKey(process.env.GROQ_API_KEY);
  if (groqKey) list.push({ name: 'Groq', type: 'openai', key: groqKey, base: 'https://api.groq.com/openai/v1', model: safeModel(client.groqModel || process.env.GROQ_MODEL, 'openai/gpt-oss-120b') });
  const orKey = cleanKey(client.openrouter) || cleanKey(process.env.OPENROUTER_API_KEY);
  if (orKey) list.push({ name: 'OpenRouter', type: 'openai', key: orKey, base: 'https://openrouter.ai/api/v1', model: safeModel(client.openrouterModel || process.env.OPENROUTER_MODEL, 'openrouter/free') });
  return list;
}

async function callGemini(p, prompt) {
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(p.model) + ':generateContent?key=' + encodeURIComponent(p.key);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error('رفض المزوّد الطلب (HTTP ' + r.status + '). تحقق من المفتاح والنموذج.');
    const d = await r.json().catch(() => null);
    const text = d && d.candidates && d.candidates[0] && d.candidates[0].content
      ? (d.candidates[0].content.parts || []).map((x) => x.text || '').join('')
      : '';
    if (!text.trim()) throw new Error('لم يرجع النموذج أي نص.');
    return text.trim();
  } finally { clearTimeout(t); }
}

async function callOpenAI(p, prompt) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(p.base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + p.key },
      body: JSON.stringify({
        model: p.model,
        messages: [
          { role: 'system', content: 'أنت مساعد ضمن نظام مدير التنسيق الذكي AI. أجب بالعربية باختصار ووضوح، وابدأ بالنتيجة المباشرة.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.4,
        max_tokens: 2048,
      }),
      signal: ctrl.signal,
    });
    if (!r.ok) throw new Error('رفض المزوّد الطلب (HTTP ' + r.status + '). تحقق من المفتاح والنموذج.');
    const d = await r.json().catch(() => null);
    const text = d && d.choices && d.choices[0] && d.choices[0].message ? String(d.choices[0].message.content || '') : '';
    if (!text.trim()) throw new Error('لم يرجع النموذج أي نص.');
    return text.trim();
  } finally { clearTimeout(t); }
}

async function recallMemory(prompt, userUuid, zepKey) {
  if (!userUuid || !UUID_RE.test(userUuid) || !zepKey) return '';
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const mr = await fetch('https://api.getzep.com/api/v4/graphs/' + encodeURIComponent(userUuid) + '/search/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Api-Key ' + zepKey },
      body: JSON.stringify({ query: prompt.slice(0, 200), page_size: 3 }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!mr.ok) return '';
    const md = await mr.json().catch(() => null);
    const items = (md && md.items ? md.items : []).map((e) => (e && e.content ? String(e.content) : '')).filter(Boolean).slice(0, 3);
    return items.length ? '\n\nذاكرة سابقة عن هذا المستخدم:\n- ' + items.join('\n- ') : '';
  } catch { return ''; }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, error: 'الطريقة غير مدعومة. استعمل POST.' });
  }

  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
  req.on('end', async () => {
    let data;
    try { data = JSON.parse(body || '{}'); } catch { return send(res, 400, { ok: false, error: 'جسم الطلب ليس JSON صالحًا.' }); }

    const prompt = String(data.prompt || '').trim();
    if (!prompt) return send(res, 400, { ok: false, error: 'النص (prompt) مطلوب.' });
    if (prompt.length > MAX_PROMPT) return send(res, 400, { ok: false, error: 'النص طويل جدًا (الحد 8000 حرف).' });

    const list = providers(data);
    if (!list.length) {
      return send(res, 503, {
        ok: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'الذكاء غير مهيأ بعد: الصق مفتاحًا واحدًا على الأقل في بطاقة «مفاتيح API داخل التطبيق» (من تبويب المساعدين) أو اضبطه في متغيرات بيئة Vercel.',
      });
    }

    const zepKey = cleanKey((data.clientKeys && data.clientKeys.zep) || process.env.ZEP_API_KEY) || '';
    const memoryContext = await recallMemory(prompt, String(data.userUuid || ''), zepKey);
    const fullPrompt = prompt + memoryContext;

    let lastErr = '';
    for (const p of list) {
      try {
        const text = p.type === 'gemini' ? await callGemini(p, fullPrompt) : await callOpenAI(p, fullPrompt);
        return send(res, 200, { ok: true, text, model: p.name + ' / ' + p.model, provider: p.name });
      } catch (e) {
        lastErr = p.name + ': ' + (e && e.message ? e.message : 'خطأ شبكة');
      }
    }
    return send(res, 502, { ok: false, code: 'AI_UPSTREAM_ERROR', error: 'فشلت كل المزودين المتاحين (' + list.length + '). آخر خطأ: ' + lastErr });
  });
};
