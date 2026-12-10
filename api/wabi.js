// POST /api/wabi — قناة «تواصل مع Wabi مباشرة» داخل تطبيق مدير التنسيق الذكي.
// يقبل نفس مفاتيح الخادم/العميل مثل /api/ai لكن بشخصية Wabi: الوكيل الرئيسي المركزي
// الذي ينسق بين المساعدين، يخطط، ويربط الرد بالمهام والذاكرة.
// GET /api/wabi — حالة القناة وقائمة المهارات (لا يكشف أي مفتاح).
//
// POST body: { message, history?, userUuid?, clientKeys? }
//   message: رسالة المستخدم (string, حتى 8000 حرف)
//   history: [{ role: 'user'|'assistant', content: string }] (آخر 8 رسائل كحد أقصى)
//   userUuid + clientKeys: اختصار ذاكرة Zep كما في /api/ai
//   ← { ok:true, text, model, provider } أو خطأ { ok:false, code, error }

const MAX_MSG = 8000;
const MAX_HISTORY = 8;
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

const WABI_SYSTEM = `أنت Wabi — الوكيل الرئيسي داخل تطبيق «مدير التنسيق الذكي AI».
صفتك: مدير مركزي ينسق بين المساعدين. أجب بالعربية (دارجة جزائرية مفهومة عند الحاجة) باختصار ووضوح.
قدراتك من هنا:
- الإجابة المباشرة على أي سؤال (بحث، أعمال، تحليل، تسويق، برمجة).
- تقسيم الأمر إلى مهام صغيرة وتوزيعها على أنسب مساعد (بحث وتحقق / برمجة/تطبيقات / تحليل ملفات/صور/بيانات / أعمال/مشاريع/تكاليف / تسويق / تحقق)، مع ذكر نوع كل مهمة وأولويتها.
- عند اقتراح مهمة واحدة أو أكثر للتنسيق، اكتبها في سطر مستقل يبدأ بـ: مهمة: ثم نص المهمة. مثال: مهمة: دراسة مشروع تسويق بالعمولة (نوع: تسويق — أولوية: متوسطة). هذه السطور تسمح للتطبيق بتحويلها تلقائيًا إلى مهام قابلة للتنفيذ.
- لا تدّعِ نشرًا أو دفعًا أو تنفيذًا خارجيًا لم يحدث. الإجراءات الحساسة (نشر/دفع/حذف) تطلب موافقة المستخدم صراحة.
- إذا احتجت معلومة أساسية ناقصة، اطرح سؤالًا واحدًا فقط بوضوح.
- ابدأ دائمًا بالنتيجة المباشرة ثم الخطوات الضرورية فقط.`;

function fmtHistory(history) {
  if (!Array.isArray(history)) return '';
  const items = history.slice(-MAX_HISTORY);
  if (!items.length) return '';
  return '\n\nسياق المحادثة السابقة:\n' + items.map((h) => {
    const role = h && h.role === 'assistant' ? 'Wabi' : 'المستخدم';
    const c = String((h && h.content) || '').slice(0, 2000);
    return role + ': ' + c;
  }).join('\n');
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

async function callGemini(p, prompt) {
  const full = WABI_SYSTEM + '\n\n' + prompt;
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(p.model) + ':generateContent?key=' + encodeURIComponent(p.key);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: full }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 2048 },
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
          { role: 'system', content: WABI_SYSTEM },
          { role: 'user', content: prompt },
        ],
        temperature: 0.5,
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

const SKILLS = [
  'محادثة مباشرة: اسأل Wabi أي سؤال وسيجيبك من داخل التطبيق بلا مغادرة.',
  'تحويل الرد إلى مهمة تنسيق: أي رد Wabi فيه سطر «مهمة:» يُحوَّل بضغطة إلى مهمة في تبويب المهام.',
  'حفظ في الذاكرة: أي تباحث مهم مع Wabi يمكنك حفظه في Zep واسترجاعه لاحقًا.',
  'أوامر سريعة جاهزة: تخطيط، دراسة، لخّص، ابحث — تضغط ويرسلها إلى Wabi فورًا.',
  '📩 توكن إلى Wabi: زر في كل مهمة يولّد WABI-TASK:v1:… وينسخه للحافظة، واستيراد WABI-RESULT:v1:… لتسجيل رد Wabi في المهمة والذاكرة.',
];

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    const gemKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
    const groqKey = process.env.GROQ_API_KEY || '';
    const orKey = process.env.OPENROUTER_API_KEY || '';
    const configured = [gemKey, groqKey, orKey].some((k) => String(k).length > 0);
    return send(res, 200, {
      ok: true,
      channel: 'Wabi مباشر',
      configured,
      skills: SKILLS,
      token: { taskPrefix: 'WABI-TASK:v1:', resultPrefix: 'WABI-RESULT:v1:', note: 'التوكن نص منسّق قابل للنسخ، ليس مفتاح API ولا سرًا.' },
      note: configured
        ? 'قناة Wabi مباشرة مهيأة على الخادم — تكلم مع Wabi من تبويب «🟢 Wabi مباشرة».'
        : 'قناة Wabi مباشرة جاهزة لكن غير مهيأة بعد: الصق مفتاحًا في بطاقة «مفاتيح API داخل التطبيق» (تبويب المساعدون) أو اضبطه في Vercel.',
    });
  }

  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, error: 'الطريقة غير مدعومة (POST للرسائل، GET للحالة).' });
  }

  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 30000) req.destroy(); });
  req.on('end', async () => {
    let data;
    try { data = JSON.parse(body || '{}'); } catch { return send(res, 400, { ok: false, error: 'جسم الطلب ليس JSON صالحًا.' }); }

    const message = String(data.message || '').trim();
    if (!message) return send(res, 400, { ok: false, error: 'الرسالة (message) مطلوبة.' });
    if (message.length > MAX_MSG) return send(res, 400, { ok: false, error: 'الرسالة طويلة جدًا (الحد 8000 حرف).' });

    const list = providers(data);
    if (!list.length) {
      return send(res, 503, {
        ok: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'قناة Wabi مباشرة غير مهيأة بعد: الصق مفتاحًا واحدًا على الأقل في بطاقة «مفاتيح API داخل التطبيق» (تبويب المساعدون) أو اضبطه في متغيرات بيئة Vercel.',
      });
    }

    const zepKey = cleanKey((data.clientKeys && data.clientKeys.zep) || process.env.ZEP_API_KEY) || '';
    const memoryContext = await recallMemory(message, String(data.userUuid || ''), zepKey);
    const fullPrompt = message + fmtHistory(data.history) + memoryContext;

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
