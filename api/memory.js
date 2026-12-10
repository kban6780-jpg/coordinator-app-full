// POST /api/memory — ذاكرة طويلة الأمد عبر Zep.
// المفتاح: ZEP_API_KEY من البيئة، أو مفتاح العميل المُلصق داخل التطبيق (clientKeys.zep) — يُستخدم فورًا ولا يُخزَّن ولا يُسجَّل.
// body: { action: 'ensure'|'add'|'search', text?, query?, userUuid? }
//   ensure -> { ok:true, userUuid }           (ينشئ مستخدم ذاكرة عند الحاجة)
//   add    -> { ok:true, userUuid }           (يحفظ نصًا في الذاكرة)
//   search -> { ok:true, userUuid, items:[] } (يسترجع ذاكرة ذات صلة)
// userUuid ليس سرًا: معرّف مستخدم Zep يُخزَّن في المتصفح (localStorage) ويُعاد إرساله.
// عند غياب المفتاح أو فشل الشبكة/المزوّد: خطأ صريح — لا نتائج مزيفة.

const ZEP_BASE = 'https://api.getzep.com/api/v4';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TEXT = 4000;

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function zepPost(path, body, key) {
  return fetch(ZEP_BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Api-Key ' + key },
    body: JSON.stringify(body || {}),
  });
}

// يعيد graphUuid المعتمد: الم supplied إن صالح، وإلا ينشئ مستخدم ذاكرة جديدًا.
async function ensureGraph(key, userUuid) {
  if (userUuid && UUID_RE.test(String(userUuid))) {
    return { graphUuid: String(userUuid), created: false };
  }
  const r = await zepPost('/users', {}, key);
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    if (r.status === 401) return { error: ['MEMORY_AUTH_ERROR', 'مفتاح ZEP مرفوض. تحقق من المفتاح الملصق في التطبيق أو من ZEP_API_KEY في Vercel.'] };
    return { error: ['MEMORY_UPSTREAM_ERROR', 'رفضت خدمة الذاكرة إنشاء المستخدم (HTTP ' + r.status + ').', t.slice(0, 300)] };
  }
  const d = await r.json().catch(() => null);
  const uuid = d && (d.uuid || d.uuid_);
  if (!uuid) return { error: ['MEMORY_UPSTREAM_ERROR', 'لم ترجع خدمة الذاكرة معرّف مستخدم. أعد المحاولة.'] };
  return { graphUuid: d.graph_uuid || uuid, created: true };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, error: 'الطريقة غير مدعومة. استعمل POST.' });
  }

  let body = '';
  req.on('data', (c) => { body += c; if (body.length > 24000) req.destroy(); });
  req.on('end', async () => {
    let data;
    try { data = JSON.parse(body || '{}'); } catch { return send(res, 400, { ok: false, error: 'جسم الطلب ليس JSON صالحًا.' }); }

    const client = (data && data.clientKeys && typeof data.clientKeys === 'object') ? data.clientKeys : {};
    const key = String((client && client.zep) || process.env.ZEP_API_KEY || '').replace(/\s+/g, '').slice(0, 500);
    if (!key) {
      return send(res, 503, {
        ok: false,
        code: 'MEMORY_NOT_CONFIGURED',
        error: 'الذاكرة غير مهيأة: الصق مفتاح Zep في بطاقة «مفاتيح API داخل التطبيق» (تبويب المساعدين) أو اضبط ZEP_API_KEY في متغيرات بيئة Vercel.',
      });
    }

    const action = String(data.action || '');
    if (!['ensure', 'add', 'search'].includes(action)) {
      return send(res, 400, { ok: false, error: 'action يجب أن تكون: ensure أو add أو search.' });
    }

    let text = '';
    if (action === 'add') {
      text = String(data.text || '').trim();
      if (!text) return send(res, 400, { ok: false, error: 'النص (text) مطلوب للحفظ.' });
      if (text.length > MAX_TEXT) return send(res, 400, { ok: false, error: 'النص طويل جدًا (الحد 4000 حرف).' });
    }
    let query = '';
    if (action === 'search') {
      query = String(data.query || '').trim();
      if (!query) return send(res, 400, { ok: false, error: 'الاستعلام (query) مطلوب للاسترجاع.' });
      if (query.length > MAX_TEXT) return send(res, 400, { ok: false, error: 'الاستعلام طويل جدًا (الحد 4000 حرف).' });
    }

    try {
      const g = await ensureGraph(key, data.userUuid);
      if (g.error) return send(res, 502, { ok: false, code: g.error[0], error: g.error[1], detail: g.error[2] || undefined });

      if (action === 'ensure') {
        return send(res, 200, { ok: true, userUuid: g.graphUuid, created: g.created });
      }

      if (action === 'add') {
        const r = await zepPost('/graphs/' + encodeURIComponent(g.graphUuid) + '/episodes', {
          data: text, type: 'text', source_description: 'مدير التنسيق الذكي AI',
        }, key);
        if (!r.ok) {
          const t = await r.text().catch(() => '');
          if (r.status === 401) return send(res, 502, { ok: false, code: 'MEMORY_AUTH_ERROR', error: 'مفتاح ZEP مرفوض. تحقق من المفتاح الملصق في التطبيق أو من ZEP_API_KEY في Vercel.' });
          return send(res, 502, { ok: false, code: 'MEMORY_UPSTREAM_ERROR', error: 'رفضت خدمة الذاكرة الحفظ (HTTP ' + r.status + ').', detail: t.slice(0, 300) });
        }
        return send(res, 200, { ok: true, userUuid: g.graphUuid });
      }

      // search
      const r = await zepPost('/graphs/' + encodeURIComponent(g.graphUuid) + '/search/episodes', {
        query, page_size: 5,
      }, key);
      if (!r.ok) {
        const t = await r.text().catch(() => '');
        if (r.status === 401) return send(res, 502, { ok: false, code: 'MEMORY_AUTH_ERROR', error: 'مفتاح ZEP مرفوض. تحقق من المفتاح الملصق في التطبيق أو من ZEP_API_KEY في Vercel.' });
        return send(res, 502, { ok: false, code: 'MEMORY_UPSTREAM_ERROR', error: 'رفضت خدمة الذاكرة البحث (HTTP ' + r.status + ').', detail: t.slice(0, 300) });
      }
      const d = await r.json().catch(() => null);
      const items = (d && d.items ? d.items : [])
        .map((e) => (e && e.content ? String(e.content) : ''))
        .filter(Boolean)
        .slice(0, 5);
      return send(res, 200, { ok: true, userUuid: g.graphUuid, items });
    } catch (e) {
      return send(res, 502, { ok: false, code: 'MEMORY_NETWORK_ERROR', error: 'تعذر الاتصال بخدمة الذاكرة: ' + (e && e.message ? e.message : 'خطأ شبكة') });
    }
  });
};
