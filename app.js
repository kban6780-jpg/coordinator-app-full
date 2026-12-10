const LS_TASKS='ai_coord_tasks_v3', LS_AGENTS='ai_coord_agents_v3', LS_LOG='ai_coord_log_v3', LS_ZEP='ai_coord_zep_graph_v3', LS_KEYS='ai_coord_api_keys_v3', LS_WABI='ai_coord_wabi_history_v1';
// مفاتيح API: تُحفظ محليًا في جهاز Karim فقط (localStorage) — لا تطلع للمستودع ولا يعرفها أحد سواه.
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
function load(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}
function save(k,v){localStorage.setItem(k,JSON.stringify(v))}
function loadKeys(){return load(LS_KEYS,{gemini:'',groq:'',openrouter:'',zep:'',geminiModel:'',groqModel:'',openrouterModel:''})}
function getClientKeys(){
 const k=loadKeys(); const out={};
 ['gemini','groq','openrouter','zep','geminiModel','groqModel','openrouterModel'].forEach(f=>{const v=String(k[f]||'').trim(); if(v) out[f]=v});
 return out;
}
function fillKeysUI(){
 const k=loadKeys();
 $('keyGemini').value=k.gemini||''; $('keyGroq').value=k.groq||''; $('keyOpenrouter').value=k.openrouter||''; $('keyZep').value=k.zep||'';
 $('modelGemini').value=k.geminiModel||''; $('modelGroq').value=k.groqModel||''; $('modelOpenrouter').value=k.openrouterModel||'';
 refreshKeysStatus();
}
function refreshKeysStatus(){
 const k=getClientKeys(); const n=['gemini','groq','openrouter','zep'].filter(f=>k[f]).length;
 $('keysStatus').textContent = n
  ? `✅ ${n} مفتاح محفوظ في هذا الجهاز (آخر 4 أرقام: ${['gemini','groq','openrouter','zep'].filter(f=>k[f]).map(f=>'…'+k[f].slice(-4)).join('، ')}) — يبقى في جهازك فقط.`
  : 'لم يُحفظ أي مفتاح في جهازك بعد.';
 $('keysStatus').className='note'+(n?' ok':'');
}
$('btnSaveKeys').addEventListener('click', ()=>{
 const k={gemini:$('keyGemini').value.trim(),groq:$('keyGroq').value.trim(),openrouter:$('keyOpenrouter').value.trim(),zep:$('keyZep').value.trim(),geminiModel:$('modelGemini').value.trim(),groqModel:$('modelGroq').value.trim(),openrouterModel:$('modelOpenrouter').value.trim()};
 save(LS_KEYS,k); refreshKeysStatus();
 $('keysStatus').textContent='✅ تم الحفظ في هذا الجهاز. اضغط «فحص الحالة» أو جرّب تنفيذ مهمة.';
 $('keysStatus').className='note ok';
 addLog('حُفظت مفاتيح API محليًا في الجهاز (4 خانات)');
 checkServer(); checkMemory();
});
$('btnClearKeys').addEventListener('click', ()=>{
 if(!confirm('مسح كل المفاتيح من هذا الجهاز؟')) return;
 save(LS_KEYS,{gemini:'',groq:'',openrouter:'',zep:'',geminiModel:'',groqModel:'',openrouterModel:''});
 fillKeysUI(); addLog('مُسحت المفاتيح من الجهاز'); checkServer(); checkMemory();
});
function now(){const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`}
const DEFAULT_AGENTS=[
 {id:'search',name:'بحث وتحقق',type:'بحث وتحقق',connected:true,desc:'متصل عبر خادم التطبيق: يرسل المهمة إلى نموذج الذكاء على الخادم ويعيد نتيجة حقيقية. بلا مفتاح على الخادم يرجع فشلًا صريحًا.',capability:'بحث وتحقق'},
 {id:'code',name:'برمجة/تطبيقات',type:'برمجة/تطبيقات',connected:true,desc:'متصل عبر خادم التطبيق: مساعدة في كتابة الكود وخطط البناء. لبناء ونشر ملفات خارجية استعمل الوكيل الرئيسي في الرئيسية.',capability:'برمجة/تطبيقات'},
 {id:'analyze',name:'تحليل ملفات/صور/بيانات',type:'تحليل',connected:true,desc:'متصل عبر خادم التطبيق: تحليل النصوص والبيانات المدخلة وتلخيصها.',capability:'تحليل ملفات/صور/بيانات'},
 {id:'biz',name:'أعمال/مشاريع/تكاليف',type:'أعمال',connected:true,desc:'متصل عبر خادم التطبيق: تقديرات التكلفة والربح والخطط. لا بيانات بنكية حقيقية.',capability:'أعمال/مشاريع/تكاليف'},
 {id:'web',name:'تنفيذ ويب',type:'تنفيذ ويب',connected:false,desc:'غير متصل: يحتاج إذن نشر وصلاحيات خارجية. لا ينشر تلقائيًا أبدًا.',capability:'تنفيذ ويب'},
 {id:'marketing',name:'تسويق',type:'تسويق',connected:true,desc:'متصل عبر خادم التطبيق: توليد مسودات تسويقية. لا نشر دون موافقتك.',capability:'تسويق'},
 {id:'verify',name:'تحقق',type:'تحقق',connected:true,desc:'متصل عبر خادم التطبيق: مراجعة اكتمال النتائج قبل التسليم.',capability:'تحقق'}
];
function agents(){let a=load(LS_AGENTS,null); if(!a){a=DEFAULT_AGENTS; save(LS_AGENTS,a)} return a}
function tasks(){return load(LS_TASKS,[])}
function setTasks(t){save(LS_TASKS,t)}
function logs(){return load(LS_LOG,[])}
function addLog(msg){let l=logs(); l.unshift({time:now(),msg}); save(LS_LOG,l.slice(0,300)); renderLog()}
// مُكيَّف من TextNormalizer.kt في مستودع mudir-agent: تطبيع النص العربي والدارج
// لتوحيد صور الكلمة + مطابقة كلمات مفتاحية — هنا لاختيار المساعد الأنسب من عنوان المهمة.
function normalizeArabic(s){
 let t=String(s||'').trim().toLowerCase();
 t=t.replace(/[ً-ْٰـ]/g,'');
 t=t.replace(/[\u0640]+/g,'');
 t=t.replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي');
 t=t.replace(/[؟!\u200f\u200e\u202a-\u202e]/g,'').replace(/\s+/g,' ');
 return t;
}
function containsAnyArabic(text,arr){ const n=normalizeArabic(text); return arr.some(k=>n.includes(normalizeArabic(k))); }
function matchAssistant(title){
 const t=normalizeArabic(title);
 if(containsAnyArabic(t,['تحقق','راجع','مراجعه','صحيح','غلط','تاكد','تأكد','ادقق','دقق'])) return 'تحقق';
 if(containsAnyArabic(t,['تسويق','اعلان','نشر','منشور','فيسبوك','يوتيوب','تيك توك','انستا','ريلز','facebook','youtube','tiktok'])) return 'تسويق';
 if(containsAnyArabic(t,['مشروع','تكلفه','ميزانيه','ربح','خساره','دخل','سعر','تسعير','دفع','اشتري','بيع'])) return 'أعمال/مشاريع/تكاليف';
 if(containsAnyArabic(t,['برمجه','برمج','تطبيق','كود','بني','ابني','موقع','site','app','code','خطا','اصحح'])) return 'برمجة/تطبيقات';
 if(containsAnyArabic(t,['ابحث','بحث','لخص','ملخص','قارن','مقارنه','خبر','الانترنت','ايش','وش','من هو','ما هو','فسر'])) return 'بحث وتحقق';
 if(containsAnyArabic(t,['ملف','صوره','صوره','صورة','بيانات','جدول','اكسل','excel','pdf','وثيقه'])) return 'تحليل ملفات/صور/بيانات';
 if(containsAnyArabic(t,['نفذ','ابعت','راسل','اتصل','حجز'])) return 'تنفيذ ويب';
 return '';
}
function suggest(type,title){
 if(type){ if(type.includes('برمجة')) return 'برمجة/تطبيقات'; if(type.includes('بحث')) return 'بحث وتحقق'; if(type.includes('تحليل')) return 'تحليل ملفات/صور/بيانات'; if(type.includes('أعمال')) return 'أعمال/مشاريع/تكاليف'; if(type.includes('تسويق')) return 'تسويق'; if(type.includes('تحقق')) return 'تحقق'; if(type.includes('تنفيذ ويب')) return 'تنفيذ ويب'; }
 if(title){ const m=matchAssistant(title); if(m) return m; }
 return 'بحث وتحقق';
}
function seed(){
 if(tasks().length===0){
  const t=[{id:'t_'+Date.now(),name:'اختبار مسار كامل عبر المدير',type:'بحث',priority:'عالية',sensitive:false,approved:true,assistant:'بحث وتحقق',status:'انتظار',result:'',error:'',attempts:0,createdAt:Date.now()}];
  setTasks(t); addLog('أُنشئت مهمة اختبار المسار — نفذها لترى نتيجة ذكاء حقيقية من الخادم');
 }
}
async function checkServer(){
 $('connStatus').textContent='جارٍ فحص حالة الخادم…';
 try{
  const r=await fetch('/api/status',{cache:'no-store'});
  const d=await r.json();
  const lk=getClientKeys();
  const localMap={'Google Gemini':!!lk.gemini,'Groq':!!lk.groq,'OpenRouter':!!lk.openrouter};
  const plist=$('providerList');
  plist.innerHTML=(d.providers||[]).map(p=>{
   const local=!!localMap[p.name];
   const dot=(p.configured||local)?'🟢':'🔴';
   const src=(p.configured&&local)?' (خادم + جهازك)':(p.configured?' (خادم)':(local?' (جهازك)':''));
   return `<div class="agent"><strong>${escapeHtml(p.name)}</strong> <span>${dot}</span><p>النموذج: ${escapeHtml(p.model)}${src}</p></div>`;
  }).join('');
  const localReady=Object.values(localMap).some(Boolean);
  const anyReady=d.configured||localReady;
  if(anyReady){
   $('connStatus').textContent=`🟢 الذكاء مفعّل (${d.configured?d.provider+' على الخادم':'مفاتيح جهازك الملصقة'}${localReady&&d.configured?' + جهازك':''})`;
   $('serverStatus').textContent=d.configured
    ? 'الحالة: ✅ مهيأ بالخادم'+(localReady?' + مفاتيح ملصقة في جهازك (تُستخدم أولًا عند وجودها).':'')+' جرّب تنفيذ مهمة.'
    : 'الحالة: ✅ مهيأ بمفاتيح جهازك الملصقة — انسخ مفتاحًا واحدًا على الأقل ثم جرّب تنفيذ مهمة.';
   $('serverStatus').className='note ok';
  }else{
   $('connStatus').textContent='🟡 الذكاء غير مهيأ بعد — الصق مفتاحًا في بطاقة «مفاتيح API داخل التطبيق»';
   $('serverStatus').textContent='الحالة: لم يُضبط أي مفتاح بعد. الصق مفتاحًا واحدًا على الأقل في بطاقة «مفاتيح API داخل التطبيق» أعلاه (الأسرع — بلا Vercel) ثم اضغط «حفظ المفاتيح».';
   $('serverStatus').className='note err';
  }
  addLog('فحص الحالة: '+(anyReady?'مهيأ':'غير مهيأ'));
 }catch(e){
  $('connStatus').textContent='🔴 تعذر الوصول إلى خادم التطبيق';
  $('serverStatus').textContent='الحالة: تعذر الاتصال بـ /api/status — تأكد أنك تفتح النسخة المنشورة (HTTPS) وليس ملفًا محليًا.';
  $('serverStatus').className='note err';
 }
}
function zepId(){return load(LS_ZEP,'')}
function setZepId(v){save(LS_ZEP,v)}
let memoryReady=false;
async function memPost(body){
 const r=await fetch('/api/memory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body, clientKeys:getClientKeys()})});
 let d=null; try{d=await r.json()}catch{}
 if(!r.ok||!d||!d.ok){const e=new Error((d&&d.error)||('HTTP '+r.status)); e.code=(d&&d.code)||'HTTP_ERROR'; throw e}
 if(d.userUuid) setZepId(d.userUuid);
 return d;
}
async function checkMemory(){
 $('memStatus').textContent='جارٍ فحص الذاكرة…';
 try{
  await memPost({action:'ensure', userUuid: zepId()||undefined});
  memoryReady=true;
  $('memStatus').textContent='الحالة: ✅ الذاكرة مهيأة (Zep) — الملاحظات ونتائج المهام تُحفظ وتُسترجع قبل كل تنفيذ.';
  $('memStatus').className='note ok';
 }catch(e){
  memoryReady=false;
  if(e.code==='MEMORY_NOT_CONFIGURED'){
   $('memStatus').textContent='الحالة: الذاكرة غير مهيأة بعد — الصق مفتاح Zep في بطاقة «مفاتيح API داخل التطبيق» أعلاه ثم اضغط «حفظ المفاتيح».';
  }else{
   $('memStatus').textContent='الحالة: تعذر فحص الذاكرة: '+e.message;
  }
  $('memStatus').className='note err';
 }
}
async function memAdd(text, silent){
 if(!text||!text.trim()) return;
 try{
  await memPost({action:'add', text, userUuid: zepId()||undefined});
  memoryReady=true;
  if(!silent){$('memResult').innerHTML='<p>✅ حُفظت في الذاكرة.</p>'; $('memNote').value='';}
  addLog('حُفظت ملاحظة في الذاكرة');
 }catch(e){
  if(!silent) $('memResult').innerHTML='<p>❌ تعذر الحفظ: '+escapeHtml(e.message)+'</p>';
 }
}
async function memSearch(){
 const q=$('memQuery').value.trim(); if(!q) return;
 $('memResult').innerHTML='<p>جارٍ البحث في الذاكرة…</p>';
 try{
  const d=await memPost({action:'search', query:q, userUuid: zepId()||undefined});
  const items=d.items||[];
  $('memResult').innerHTML=items.length?items.map(i=>`<div class="result-box">${escapeHtml(i)}</div>`).join(''):'<p>لا نتائج في الذاكرة بعد.</p>';
 }catch(e){ $('memResult').innerHTML='<p>❌ '+escapeHtml(e.message)+'</p>'; }
}
async function callServerAI(prompt){
 const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt, userUuid: zepId()||undefined, clientKeys:getClientKeys()})});
 let d=null; try{d=await r.json()}catch{}
 if(!r.ok||!d||!d.ok){
  const err=new Error((d&&d.error)||('HTTP '+r.status));
  err.code=(d&&d.code)||'HTTP_ERROR';
  throw err;
 }
 return d;
}
function renderStats(){
 let t=tasks();
 $('sWaiting').textContent=t.filter(x=>x.status==='انتظار').length;
 $('sRunning').textContent=t.filter(x=>x.status==='قيد التنفيذ').length;
 $('sDone').textContent=t.filter(x=>x.status==='مكتملة').length;
 $('sFailed').textContent=t.filter(x=>x.status==='فاشلة').length;
 $('counts').textContent=`${t.length} مهمة`;
}
function badgeCls(s){return s==='انتظار'?'badge-waiting':s==='قيد التنفيذ'?'badge-running':s==='مكتملة'?'badge-done':'badge-failed'}
function renderTasks(){
 let q=($('searchTasks').value||'').trim(); let f=$('filterStatus').value;
 let t=tasks().filter(x=>(!f||x.status===f)&&(!q||x.name.includes(q)));
 $('taskList').innerHTML=t.length?t.map(x=>`<div class="task"><strong>${escapeHtml(x.name)}</strong><div class="meta"><span class="${badgeCls(x.status)}">${x.status}</span><span>${x.type}</span><span>${x.priority}</span><span>🤖 ${x.assistant}</span><span>حساس: ${x.sensitive?'نعم':'لا'} • موافق: ${x.approved?'نعم':'لا'}</span><span>محاولات: ${x.attempts||0}</span></div>${x.result?`<p>✅ النتيجة:</p><div class="result-box">${escapeHtml(x.result)}</div>`:''}${x.error?`<p>❌ ${escapeHtml(x.error)}</p>`:''}<div class="actions">${x.sensitive&&!x.approved?`<button onclick="approveTask('${x.id}')">✅ موافقة</button>`:''}${x.status==='انتظار'?`<button onclick="runTask('${x.id}')">▶️ تنفيذ</button>`:''}${x.status==='فاشلة'?`<button onclick="retryTask('${x.id}')">🔁 بديل</button>`:''}<button onclick="taskToWabi('${x.id}')">📩 نسخ توكن → Wabi</button><button onclick="delTask('${x.id}')">🗑️ حذف</button></div></div>`).join(''):'<p>لا توجد مهام مطابقة</p>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderAgents(){
 $('agentList').innerHTML=agents().map(a=>`<div class="agent"><strong>${escapeHtml(a.name)}</strong> <span>${a.connected?'🟢 متصل عبر الخادم':'🔴 يحتاج إعداد'}</span><p>${escapeHtml(a.desc)}</p><p>التخصص: ${escapeHtml(a.type)}</p></div>`).join('');
}
function renderLog(){
 let l=logs();
 $('logList').innerHTML=l.length?l.map(x=>`<p>🕒 ${x.time} — ${escapeHtml(x.msg)}</p>`).join(''):'<p>السجل فارغ</p>';
}
function buildPrompt(x){
 return `أنت المساعد "${x.assistant}" ضمن نظام مدير التنسيق الذكي. المهمة: ${x.name}\nنوع المهمة: ${x.type} — الأولوية: ${x.priority}.\nنفّذ المهمة باختصار ووضوح بالعربية: ابدأ بالتيجة المباشرة، ثم الخطوات أو التفاصيل الضرورية فقط. لا تدّعِ نشرًا أو دفعًا أو تنفيذًا خارجيًا لم يحدث.`;
}
async function runTask(id){
 let t=tasks(); let x=t.find(v=>v.id===id); if(!x) return;
 if(x.sensitive && !x.approved){alert('المهمة حساسة — وافق أولاً'); return}
 x.status='قيد التنفيذ'; x.error=''; x.attempts=(x.attempts||0)+1; setTasks(t); renderAll();
 try{
  const d=await callServerAI(buildPrompt(x));
  x.result=d.text; x.status='مكتملة';
  if(memoryReady) memAdd(`مهمة "${x.name}" → ${x.assistant}: ${d.text.slice(0,400)}`, true);
  addLog(`مكتملة "${x.name}" → ${x.assistant} | عبر ${d.model}`);
 }catch(e){
  x.result=''; x.status='فاشلة'; x.error=e.message;
  addLog(`فاشلة "${x.name}" → ${x.assistant} | ${e.message}`);
 }
 setTasks(t); renderAll();
}
function approveTask(id){let t=tasks();let x=t.find(v=>v.id===id); if(x){x.approved=true; x.status='انتظار'; setTasks(t); addLog(`موافقة على "${x.name}" — بانتظار التنفيذ`); renderAll(); runTask(id);}}
function retryTask(id){
 let t=tasks();let x=t.find(v=>v.id===id); if(!x) return;
 const alts=agents().filter(a=>a.connected&&a.name!==x.assistant);
 if(!alts.length){alert('لا يوجد مساعد بديل متصل'); return}
 x.assistant=alts[0].name; x.error=''; x.status='انتظار'; setTasks(t);
 addLog(`إعادة بـ "${alts[0].name}" بديلًا لـ "${x.name}"`);
 renderAll(); runTask(id);
}
function delTask(id){let t=tasks(); t=t.filter(v=>v.id!==id); setTasks(t); addLog('حُذفت مهمة'); renderAll()}
window.approveTask=approveTask; window.runTask=runTask; window.retryTask=retryTask; window.delTask=delTask;
function renderAll(){renderStats(); renderTasks(); renderAgents(); renderLog();}
$('btnSend').addEventListener('click', ()=>{
 const name=$('cmdInput').value.trim(); if(!name){alert('اكتب الأمر أولاً');return}
 const type=$('cmdType').value, pri=$('cmdPriority').value, sens=$('cmdSensitive').checked;
 const dup=tasks().find(x=>x.name.trim()===name&&(x.status==='انتظار'||x.status==='قيد التنفيذ'));
 if(dup){alert('هذه المهمة موجودة أصلًا (منع التكرار): '+dup.name); return}
 const assistant=suggest(type,cmd);
 const task={id:'t_'+Date.now(),name,type,priority:pri,sensitive:sens,approved:!sens,assistant,status:'انتظار',result:'',error:'',attempts:0,createdAt:Date.now()};
 let t=tasks(); t.unshift(task); setTasks(t);
 addLog(`مهمة جديدة "${name}" → ${assistant} | أولوية ${pri} | حساس: ${sens?'نعم (بانتظار الموافقة)':'لا'}`);
 $('cmdInput').value=''; renderAll();
 if(sens){alert('مهمة حساسة: بانتظار موافقتك من لوحة المهام'); document.querySelector('[data-tab="tasks"]').click();}
 else{document.querySelector('[data-tab="tasks"]').click(); runTask(task.id);}
});
$('btnCheckServer').addEventListener('click', checkServer);
$('btnCheckMemory').addEventListener('click', checkMemory);
$('btnMemSave').addEventListener('click', ()=>memAdd($('memNote').value));
$('btnMemSearch').addEventListener('click', memSearch);
$('searchTasks').addEventListener('input', renderTasks);
$('filterStatus').addEventListener('change', renderTasks);
$('btnAddAgent').addEventListener('click', ()=>{ if(!$('newAgentApprove').checked){alert('أولاً فعّل موافقتك على إضافة المساعد'); return} const n=$('newAgentName').value.trim(); if(!n) return; let a=agents(); a.push({id:'a_'+Date.now(),name:n,type:$('newAgentType').value,connected:false,desc:'أُضيف بموافقتك لكنه غير متصل — يحتاج إعدادًا خارجيًا.',capability:'custom'}); save(LS_AGENTS,a); addLog(`أُضيف مساعد جديد "${n}" (غير متصل)`); $('newAgentName').value=''; renderAgents(); });
$('btnExport').addEventListener('click', ()=>{const blob=new Blob([JSON.stringify({tasks:tasks(),agents:agents(),logs:logs()},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='coordinator-export-v3.json';a.click();});
$('btnClearLog').addEventListener('click', ()=>{if(confirm('مسح السجل؟')){save(LS_LOG,[]); renderLog()}});
document.querySelectorAll('.tabs button').forEach(b=>b.addEventListener('click', ()=>{document.querySelectorAll('.tabs button').forEach(x=>x.classList.remove('active')); document.querySelectorAll('.panel').forEach(x=>x.classList.remove('active')); b.classList.add('active'); $('tab-'+b.dataset.tab).classList.add('active');}));
// ---------- تواصل مع Wabi مباشرة (v3.4) ----------
function wabiHistory(){return load(LS_WABI,[])}
function setWabiHistory(h){save(LS_WABI,h.slice(-30))}
function renderWabi(){
 const el=$('wabiChat'); if(!el) return;
 const h=wabiHistory();
 el.innerHTML=h.length?h.map((m,i)=>`<div class="msg ${m.role}"><div class="who">${m.role==='user'?'🧑 أنت':'🟢 Wabi'}</div><div>${escapeHtml(m.content)}</div>${m.role==='assistant'?`<div class="acts"><button onclick="wabiToTask(${i})">📋 حوّل إلى مهمة</button><button onclick="wabiToMemory(${i})">💾 حفظ في الذاكرة</button></div>`:''}</div>`).join(''):'<p class="note">ابدأ المحادثة: اكتب رسالة أو اضغط أحد الأوامر السريعة أعلاه.</p>';
 el.scrollTop=el.scrollHeight;
}
async function checkWabi(){
 const el=$('wabiStatus'); if(!el) return;
 el.textContent='جارٍ فحص قناة Wabi…';
 try{
  const r=await fetch('/api/wabi',{cache:'no-store'});
  const d=await r.json();
  const lk=getClientKeys();
  const localReady=!!(lk.gemini||lk.groq||lk.openrouter);
  if(d.ok&&(d.configured||localReady)){
   el.textContent='الحالة: ✅ قناة Wabi مباشرة مهيأة ('+(d.configured?'خادم':'مفاتيح جهازك')+(d.configured&&localReady?' + جهازك':'')+') — تكلم مع Wabi الآن.';
   el.className='note ok';
  }else{
   el.textContent='الحالة: القناة جاهزة لكن غير مهيأة — الصق مفتاحًا في بطاقة «مفاتيح API داخل التطبيق» (تبويب المساعدون) ثم اضغط «حفظ المفاتيح» و«فحص قناة Wabi».';
   el.className='note err';
  }
 }catch(e){
  el.textContent='الحالة: تعذر فحص قناة Wabi — تأكد أنك تفتح النسخة المنشورة HTTPS.';
  el.className='note err';
 }
}
async function sendWabi(textOverride){
 const inp=$('wabiInput');
 const msg=(textOverride!==undefined?String(textOverride):inp.value).trim();
 if(!msg){alert('اكتب رسالة أولاً');return}
 if(inp) inp.value='';
 let h=wabiHistory();
 h.push({role:'user',content:msg}); setWabiHistory(h); renderWabi();
 let el=$('wabiChat');
 const busy=document.createElement('div'); busy.className='msg assistant'; busy.dataset.busy='1'; busy.innerHTML='<div class="who">🟢 Wabi</div><div>يحوّل…</div>'; el.appendChild(busy); el.scrollTop=el.scrollHeight;
 const hist=h.slice(-9).map(m=>({role:m.role, content:m.content.slice(0,2000)}));
 try{
  const r=await fetch('/api/wabi',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:msg, history:hist, userUuid:zepId()||undefined, clientKeys:getClientKeys()})});
  let d=null; try{d=await r.json()}catch{}
  if(!r.ok||!d||!d.ok){const e=new Error((d&&d.error)||('HTTP '+r.status)); e.code=(d&&d.code)||'HTTP_ERROR'; throw e}
  busy.remove();
  h.push({role:'assistant',content:d.text}); setWabiHistory(h); renderWabi();
  addLog('تواصل مع Wabi ← عبر '+d.model);
 }catch(e){
  busy.remove();
  const h2=wabiHistory();
  h2.push({role:'assistant',content:'❌ تعذر الرد: '+e.message+(e.code==='AI_NOT_CONFIGURED'?' — الصق مفتاحًا في بطاقة المفاتيح (تبويب المساعدون).':'' )});
  setWabiHistory(h2); renderWabi();
 }
}
function wabiToTask(i){
 const h=wabiHistory(); const m=h[i]; if(!m) return;
 const name='من Wabi: '+m.content.slice(0,120).replace(/\n/g,' ');
 const assistant=suggest('تنسيق عام');
 const task={id:'t_'+Date.now(),name,type:'تنسيق عام',priority:'متوسطة',sensitive:false,approved:true,assistant,status:'انتظار',result:m.content,error:'',attempts:0,createdAt:Date.now()};
 let t=tasks(); t.unshift(task); setTasks(t);
 addLog('حُوّلت رسالة Wabi إلى مهمة تنسيق');
 renderAll();
 alert('أُنشئت مهمة في تبويب المهام من رد Wabi');
 document.querySelector('[data-tab="tasks"]').click();
}
async function wabiToMemory(i){
 const h=wabiHistory(); const m=h[i]; if(!m) return;
 await memAdd('محادثة مع Wabi: '+m.content.slice(0,1000), false);
}
window.wabiToTask=wabiToTask; window.wabiToMemory=wabiToMemory;
if($('btnWabiSend')) $('btnWabiSend').addEventListener('click', ()=>sendWabi());
if($('btnWabiCheck')) $('btnWabiCheck').addEventListener('click', checkWabi);
if($('btnWabiClear')) $('btnWabiClear').addEventListener('click', ()=>{ if(confirm('مسح محادثة Wabi في جهازك؟')){ setWabiHistory([]); renderWabi(); }});
document.querySelectorAll('.skill').forEach(b=>b.addEventListener('click', ()=>sendWabi(b.dataset.skill||'')));
if($('wabiInput')) $('wabiInput').addEventListener('keydown', (e)=>{ if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){ e.preventDefault(); sendWabi(); }});

// ---------- 📩 توكن إلى Wabi (v3.5) ----------
// التوكن نص منسّق قابل للنسخ، ليس مفتاح API ولا سرًا.
// الصيغة: WABI-TASK:v1:<base64url JSON>.<checksum8>  |  WABI-RESULT:v1:<base64url JSON>.<checksum8>
function tokenChecksum(str){
  let h=0x811c9dc5;
  for(let i=0;i<str.length;i++){ h^=str.charCodeAt(i); h=Math.imul(h,0x01000193)>>>0; }
  return h.toString(16).padStart(8,'0');
}
function b64urlEncode(str){
  const bytes=new TextEncoder().encode(str);
  let bin=''; bytes.forEach(b=>{ bin+=String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function b64urlDecode(b64){
  const bin=atob(b64.replace(/-/g,'+').replace(/_/g,'/'));
  const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function makeWabiToken(prefix,obj){
  const payload=b64urlEncode(JSON.stringify(obj));
  return prefix+':v1:'+payload+'.'+tokenChecksum(payload);
}
function parseWabiToken(text,expectedPrefix){
  const t=String(text||'').trim();
  const m=t.match(/^(WABI-(?:TASK|RESULT)):v1:([A-Za-z0-9_-]+)\.([0-9a-f]{8})$/);
  if(!m) throw new Error('صيغة التوكن غير صالحة — يجب أن تبدأ بـ '+expectedPrefix+':v1:');
  if(m[1]!==expectedPrefix) throw new Error('نوع التوكن لا يطابق المطلوب ('+expectedPrefix+').');
  if(tokenChecksum(m[2])!==m[3]) throw new Error('التحقق (checksum) فشل — التوكن تالف أو ناقص.');
  let obj;
  try{ obj=JSON.parse(b64urlDecode(m[2])); }catch{ throw new Error('بيانات التوكن ليست JSON صالحة.'); }
  if(!obj||obj.v!==1) throw new Error('إصدار التوكن غير مدعوم.');
  return obj;
}
async function copyTextToClipboard(text){
  try{
    if(navigator.clipboard&&navigator.clipboard.writeText){ await navigator.clipboard.writeText(text); return true; }
    throw new Error('no clipboard api');
  }catch{
    const ta=document.createElement('textarea');
    ta.value=text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.focus(); ta.select();
    let ok=false; try{ ok=document.execCommand('copy'); }catch{}
    ta.remove(); return ok;
  }
}
function showToken(token,statusMsg,copied){
  const out=$('tokenOut'); if(out) out.value=token;
  const st=$('tokenStatus');
  if(st){ st.textContent=statusMsg||('✅ وُلّد التوكن '+(copied?'ونُسخ إلى الحافظة':'— انسخه يدويًا من الخانة أدناه')+'. الصقه عند Wabi.'); st.className='note ok'; }
}

// ---------- 🔗 رابط محادثة Wabi (اختياري، يُحفظ في جهازك فقط) ----------
const WABI_URL_KEY='wabiChatUrl';
function getWabiChatUrl(){ try{ return (localStorage.getItem(WABI_URL_KEY)||'').trim(); }catch{ return ''; } }
function setWabiChatUrl(u){ try{ localStorage.setItem(WABI_URL_KEY,u||''); }catch{} }

// ---------- 📩 زر ذكي واحد: يولّد + ينسخ + يفتح Wabi جاهزًا للصق (v3.6) ----------
async function smartSendToken(token,label){
  showToken(token,null,false);
  const copied=await copyTextToClipboard(token);
  addLog('وُلّد توكن إلى Wabi: "'+label+'"'+(copied?' (نُسخ للحافظة)':''));
  const url=getWabiChatUrl();
  let opened=false;
  if(url){ try{ const w=window.open(url,'_blank','noopener'); opened=!!w; }catch{} }
  if(!url && navigator.share){
    try{ await navigator.share({title:'توكن مهمة إلى Wabi',text:token}); }catch{}
  }
  const st=$('tokenStatus');
  if(st){
    st.textContent=(copied?'✅ نُسخ التوكن للحافظة':'⚠️ النسخ التلقائي لم ينجح — انسخ التوكن من الخانة أدناه')
      +(url?(opened?' — فُتحت Wabi في تبويب جديد: الصق التوكن هناك.':' — اضغط «↗ افتح Wabi» والصق التوكن هناك.')
            :' — الصق التوكن في محادثة Wabi (أو الصق رابطها مرة واحدة لفتحها تلقائيًا).');
    st.className='note ok';
  }
  const ob=$('btnOpenWabi'); if(ob) ob.style.display=url?'':'none';
  return copied;
}
async function taskToWabi(id){
  let t=tasks(); const x=t.find(v=>v.id===id); if(!x) return;
  const obj={v:1,kind:'task',id:x.id,title:x.name,type:x.type,priority:x.priority,sensitive:!!x.sensitive,assistant:x.assistant,createdAt:new Date().toISOString(),source:'coordinator-app-full v3.6'};
  const token=makeWabiToken('WABI-TASK',obj);
  document.querySelector('[data-tab="wabi"]').click();
  await smartSendToken(token,x.name);
}
async function makeGeneralToken(){
  const title=($('cmdInput')&&$('cmdInput').value.trim())||($('wabiInput')&&$('wabiInput').value.trim())||'مهمة من التطبيق';
  const type=($('cmdType')&&$('cmdType').value)||'تنسيق عام';
  const priority=($('cmdPriority')&&$('cmdPriority').value)||'متوسطة';
  const sensitive=!!($('cmdSensitive')&&$('cmdSensitive').checked);
  const obj={v:1,kind:'task',id:'',title,type,priority,sensitive,assistant:suggest(type,title),createdAt:new Date().toISOString(),source:'coordinator-app-full v3.6'};
  const token=makeWabiToken('WABI-TASK',obj);
  await smartSendToken(token,title);
}
async function shareToken(){
  const token=($('tokenOut')&&$('tokenOut').value.trim())||'';
  if(!token){alert('ولّد التوكن أولاً بالضغط على «أنشئ توكن مهمة إلى Wabi»'); return}
  if(navigator.share){
    try{ await navigator.share({title:'توكن مهمة إلى Wabi',text:token}); }catch{}
  }else{
    const ok=await copyTextToClipboard(token);
    showToken(token, ok?'نُسخ التوكن إلى الحافظة (المشاركة غير متاحة في هذا المتصفح).':'انسخ التوكن يدويًا من الخانة.', ok);
  }
}
async function importWabiResult(){
  const inp=$('tokenResultInput'); const raw=inp?inp.value:'';
  let obj;
  try{ obj=parseWabiToken(raw,'WABI-RESULT'); }
  catch(e){ const st=$('tokenStatus'); if(st){st.textContent='❌ '+e.message; st.className='note err';} alert(e.message); return; }
  const resultText=String(obj.result||'').trim();
  if(!resultText){ const st=$('tokenStatus'); if(st){st.textContent='❌ التوكن لا يحمل نتيجة (result فارغة).'; st.className='note err';} return; }
  let t=tasks(); const tid=obj.taskId||obj.id||'';
  let x=tid?t.find(v=>v.id===tid):null;
  if(x){
    x.result=resultText; x.status='مكتملة'; x.error='';
  }else{
    x={id:'t_'+Date.now(),name:String(obj.title||'نتيجة من Wabi'),type:String(obj.type||'تنسيق عام'),priority:String(obj.priority||'متوسطة'),sensitive:false,approved:true,assistant:String(obj.assistant||'بحث وتحقق'),status:'مكتملة',result:resultText,error:'',attempts:0,createdAt:Date.now()};
    t.unshift(x);
  }
  setTasks(t);
  if(memoryReady||zepId()) memAdd('نتيجة Wabi للمهمة "'+x.name+'": '+resultText.slice(0,400), true);
  addLog('استُوردت نتيجة WABI-RESULT وسُجّلت في: "'+x.name+'"');
  if(inp) inp.value='';
  renderAll();
  const st=$('tokenStatus'); if(st){st.textContent='✅ سُجّلت النتيجة في المهمة "'+x.name+'" (مكتملة) وحُفظت في الذاكرة إن توفرت.'; st.className='note ok';}
  alert('سُجّلت نتيجة Wabi في المهمة: '+x.name);
}
window.taskToWabi=taskToWabi; window.makeGeneralToken=makeGeneralToken; window.shareToken=shareToken; window.importWabiResult=importWabiResult;
window.__wabiToken={makeWabiToken,parseWabiToken,tokenChecksum,b64urlEncode,b64urlDecode,smartSendToken,getWabiChatUrl,setWabiChatUrl};
if($('btnMakeToken')) $('btnMakeToken').addEventListener('click', makeGeneralToken);
if($('btnSaveWabiUrl')) $('btnSaveWabiUrl').addEventListener('click', ()=>{
  const inp=$('wabiChatUrlInput'); const u=inp?inp.value.trim():'';
  setWabiChatUrl(u);
  const st=$('wabiUrlStatus'); if(st){ st.textContent=u?'✅ حُفظ رابط Wabi في جهازك — الزر سيفتحها تلقائيًا بعد النسخ.':'تم مسح الرابط.'; st.className='note ok'; }
  const ob=$('btnOpenWabi'); if(ob) ob.style.display=u?'':'none';
});
if($('btnOpenWabi')) $('btnOpenWabi').addEventListener('click', ()=>{ const u=getWabiChatUrl(); if(u) window.open(u,'_blank','noopener'); });
(function(){ const inp=$('wabiChatUrlInput'); if(inp) inp.value=getWabiChatUrl(); const ob=$('btnOpenWabi'); if(ob) ob.style.display=getWabiChatUrl()?'':'none'; })();
if($('btnShareToken')) $('btnShareToken').addEventListener('click', shareToken);
if($('btnImportResult')) $('btnImportResult').addEventListener('click', importWabiResult);

// قائمة «⋯»: السجل مخفي من التنقّل الرئيسي لتبسيط الواجهة (البيانات باقية كاملة)
(function(){
 const more=$('btnMore'), menu=$('moreMenu');
 if(!more||!menu) return;
 more.addEventListener('click',(e)=>{ e.stopPropagation(); menu.classList.toggle('hidden'); });
 document.addEventListener('click',(e)=>{ if(!menu.contains(e.target)&&e.target!==more) menu.classList.add('hidden'); });
 menu.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>menu.classList.add('hidden')));
})();

seed(); renderAll(); fillKeysUI(); checkServer(); checkMemory(); renderWabi(); checkWabi();
if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(()=>{})}
