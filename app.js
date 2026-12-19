import { analyzeDocument, toMarkdown } from './pipeline.js';

const $ = (id) => document.getElementById(id);
const KEY_STORE = 'verity.gemini.key';
const LANG_STORE = 'verity.lang';

/* ---------------- i18n ---------------- */
const I18N = {
  en: {
    dir: 'ltr', tag: 'document intelligence', key: 'API key', langBtn: 'العربية',
    h1: 'Four agents read your document, then check its numbers.',
    sub: 'Upload an invoice, receipt or contract. A router classifies it, an extractor pulls the fields, a verifier runs the arithmetic and the IBAN checksum with real tools, and an analyst tells you whether to trust it. The whole trace is on screen.',
    keyLabel: 'Gemini API key', save: 'Save',
    keyHint: "Stays in this browser (localStorage) and is sent only to Google's Gemini API. Get a free key at aistudio.google.com/apikey. Nothing about your document leaves the browser except the document itself, sent to Gemini for analysis.",
    dropTitle: 'Drop a PDF, a photo of a document, or plain text',
    dropSub: 'or tap to choose a file · up to 12 MB',
    samplesLabel: 'No document handy?',
    sBad: 'Invoice with an error', sClean: 'Clean invoice', sReceipt: 'Receipt (text)',
    sExample: 'See a finished report →', change: 'Change',
    run: 'Analyze document', runNoKey: 'Add your Gemini key to start', runNoFile: 'Choose a document', runBusy: 'Analyzing…',
    working: 'working', queued: 'queued', failed: 'failed',
    vClear: 'Clear to process', vReview: 'Needs a human look', vReject: 'Do not process',
    confidence: 'confidence', sensitive: 'sensitive',
    hWhat: 'What this document is', hFlagged: 'What the agents flagged', hChecks: 'Checks the verifier ran',
    hFacts: 'Key facts', hNext: 'What to do next', hNot: 'What was not verified', total: 'Total on the document',
    calls: 'model calls', tokens: 'tokens in / out', tools: 'tool calls', secs: 's end to end',
    dlMd: 'Download report (.md)', dlJson: 'Download trace (.json)',
    errTitle: 'Run stopped.', noChecks: 'No checks were returned.',
    foot: 'Built for the agentic AI workshop · Gemini free tier · no server of ours sees your file',
    steps: [
      ['Router', 'Classifies the document and flags whether it holds sensitive data.'],
      ['Extractor', 'Pulls the fields into a structured record, quoting the source for each fact.'],
      ['Verifier', 'Runs the arithmetic, the dates and the IBAN checksum with real tools, not mental maths.'],
      ['Analyst', 'Weighs every check and writes the verdict a person can act on.'],
    ],
  },
  ar: {
    dir: 'rtl', tag: 'ذكاء المستندات', key: 'مفتاح API', langBtn: 'English',
    h1: 'أربعة وكلاء يقرأون مستندك، ثم يراجعون أرقامه.',
    sub: 'ارفع فاتورة أو إيصالاً أو عقداً. وكيل يصنّف المستند، ووكيل يستخرج الحقول، ووكيل يتحقق بالحساب ورقم الآيبان بأدوات حقيقية، ووكيل يعطيك الحكم. كل الخطوات ظاهرة أمامك.',
    keyLabel: 'مفتاح Gemini', save: 'حفظ',
    keyHint: 'المفتاح يبقى في هذا المتصفح فقط ويُرسل إلى Gemini من جوجل. تقدر تجيب مفتاح مجاني من aistudio.google.com/apikey. لا يمر مستندك على أي سيرفر تابع لنا.',
    dropTitle: 'أفلت ملف PDF أو صورة مستند أو نصاً',
    dropSub: 'أو اضغط لاختيار ملف · حتى ١٢ ميجابايت',
    samplesLabel: 'مش لاقي مستند؟',
    sBad: 'فاتورة فيها خطأ', sClean: 'فاتورة سليمة', sReceipt: 'إيصال نصي',
    sExample: 'شوف تقرير جاهز', change: 'تغيير',
    run: 'حلّل المستند', runNoKey: 'أضف مفتاح Gemini للبدء', runNoFile: 'اختر مستنداً', runBusy: 'جاري التحليل…',
    working: 'يعمل', queued: 'في الانتظار', failed: 'فشل',
    vClear: 'جاهز للمعالجة', vReview: 'يحتاج مراجعة بشرية', vReject: 'لا تعالجه',
    confidence: 'الثقة', sensitive: 'حساس',
    hWhat: 'ما هذا المستند', hFlagged: 'ما رصده الوكلاء', hChecks: 'الفحوص التي أجراها المدقق',
    hFacts: 'الحقائق الأساسية', hNext: 'الخطوات التالية', hNot: 'ما لم يتم التحقق منه', total: 'الإجمالي في المستند',
    calls: 'نداءات الموديل', tokens: 'توكن داخلة / خارجة', tools: 'نداءات أدوات', secs: 'ثانية من البداية للنهاية',
    dlMd: 'تنزيل التقرير (.md)', dlJson: 'تنزيل التتبع (.json)',
    errTitle: 'توقف التشغيل.', noChecks: 'لم تُرجع أي فحوص.',
    foot: 'بُني لورشة الوكلاء الأذكياء · الطبقة المجانية من Gemini · ملفك لا يمر على أي سيرفر لنا',
    steps: [
      ['الموجّه', 'يصنّف المستند ويحدد إن كان يحتوي بيانات حساسة.'],
      ['المستخرِج', 'يحوّل المستند إلى سجل منظّم مع اقتباس المصدر لكل حقيقة.'],
      ['المُدقّق', 'يشغّل الحساب والتواريخ ورقم الآيبان بأدوات حقيقية، لا حساباً ذهنياً.'],
      ['المحلّل', 'يوازن كل فحص ويكتب الحكم الذي يمكن التصرف بناءً عليه.'],
    ],
  },
};

let lang = 'en';
try { lang = localStorage.getItem(LANG_STORE) || 'en'; } catch (_) {}
try {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'ar' || q === 'en') lang = q;
} catch (_) {}
const t = (k) => I18N[lang][k];
let currentFile = null;
let running = false;
let lastResult = null;

function applyLang() {
  const d = I18N[lang];
  document.documentElement.lang = lang;
  document.documentElement.dir = d.dir;
  document.title = lang === 'ar' ? 'Verity — أربعة وكلاء يقرأون مستندك' : 'Verity — four agents read your document';
  const set = (id, val) => { const el = $(id); if (el) el.textContent = val; };
  set('brandTag', d.tag);
  set('keyToggle', d.key);
  set('langBtn', d.langBtn);
  set('heroH1', d.h1);
  set('heroSub', d.sub);
  set('keyLabel', d.keyLabel);
  set('keySave', d.save);
  set('keyHint', d.keyHint);
  set('dropTitle', d.dropTitle);
  set('dropSub', d.dropSub);
  set('samplesLabel', d.samplesLabel);
  set('sBad', d.sBad); set('sClean', d.sClean); set('sReceipt', d.sReceipt);
  set('showExample', d.sExample);
  set('clearFile', d.change);
  set('foot', d.foot);
  document.querySelectorAll('[data-step]').forEach(() => {});
  if (!$('pipeline').hidden) renderSteps();
  if (lastResult) renderReport(lastResult);
  syncRun();
}

$('langBtn').addEventListener('click', () => {
  lang = lang === 'ar' ? 'en' : 'ar';
  try { localStorage.setItem(LANG_STORE, lang); } catch (_) {}
  applyLang();
});

/* ---------------- key ---------------- */
const keyInput = $('apiKey');
try { const saved = localStorage.getItem(KEY_STORE); if (saved) keyInput.value = saved; } catch (_) {}
if (!keyInput.value) $('keyPanel').hidden = false;
$('keyToggle').addEventListener('click', () => {
  const p = $('keyPanel');
  p.hidden = !p.hidden;
  if (!p.hidden) keyInput.focus();
});
$('keySave').addEventListener('click', () => {
  try { localStorage.setItem(KEY_STORE, keyInput.value.trim()); } catch (_) {}
  $('keyPanel').hidden = true;
  syncRun();
});
keyInput.addEventListener('input', syncRun);

/* ---------------- file ---------------- */
const drop = $('drop');
const fileInput = $('file');
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault(); drop.classList.remove('over');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) setFile(f);
});
fileInput.addEventListener('change', () => { if (fileInput.files[0]) setFile(fileInput.files[0]); });

document.querySelectorAll('[data-sample]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const name = btn.dataset.sample;
    btn.disabled = true;
    try {
      const res = await fetch('samples/' + name);
      if (!res.ok) throw new Error('sample not found');
      const blob = await res.blob();
      const type = name.endsWith('.pdf') ? 'application/pdf' : 'text/plain';
      setFile(new File([blob], name, { type }));
    } catch (e) {
      showError('Could not load that sample: ' + e.message);
    } finally { btn.disabled = false; }
  });
});

$('showExample').addEventListener('click', async () => {
  try {
    const res = await fetch('samples/example-run.json');
    if (!res.ok) throw new Error('example run not found');
    const run = await res.json();
    $('error').hidden = true;
    $('pipeline').hidden = true;
    lastResult = run;
    renderReport(run);
  } catch (e) { showError('Could not load the saved report: ' + e.message); }
});

function setFile(f) {
  currentFile = f;
  $('fileName').textContent = `${f.name} · ${(f.size / 1024).toFixed(0)} KB`;
  $('fileInfo').hidden = false;
  $('report').hidden = true;
  $('pipeline').hidden = true;
  $('error').hidden = true;
  syncRun();
}

$('clearFile').addEventListener('click', () => {
  currentFile = null;
  fileInput.value = '';
  $('fileInfo').hidden = true;
  $('report').hidden = true;
  $('pipeline').hidden = true;
  syncRun();
});

function syncRun() {
  const hasKey = keyInput.value.trim().length > 10;
  const btn = $('run');
  btn.disabled = !currentFile || !hasKey || running;
  btn.textContent = !hasKey ? t('runNoKey') : !currentFile ? t('runNoFile') : running ? t('runBusy') : t('run');
}

/* ---------------- trace ---------------- */
const STEP_IDS = ['router', 'extractor', 'verifier', 'analyst'];
const STEP_NUM = ['01', '02', '03', '04'];

function renderSteps() {
  $('steps').innerHTML = STEP_IDS.map((id, i) => `
    <div class="step" id="step-${id}" data-status="idle">
      <div class="idx">${STEP_NUM[i]}</div>
      <div>
        <div class="title"><span class="dot"></span>${t('steps')[i][0]}</div>
        <div class="desc">${t('steps')[i][1]}</div>
      </div>
      <div class="meta" id="meta-${id}">${t('queued')}</div>
    </div>`).join('');
}

function onEvent(e) {
  if (e.type === 'done') return;
  const el = $('step-' + e.step);
  if (!el) return;
  if (e.status === 'running') { el.dataset.status = 'running'; $('meta-' + e.step).textContent = t('working'); }
  else if (e.status === 'done') { el.dataset.status = 'done'; $('meta-' + e.step).textContent = (e.ms / 1000).toFixed(1) + 's'; }
  else if (e.status === 'error') { el.dataset.status = 'error'; $('meta-' + e.step).textContent = t('failed'); }
  else if (e.status === 'tool') {
    const box = el.querySelector('.tools') || el.appendChild(Object.assign(document.createElement('div'), { className: 'tools' }));
    const line = document.createElement('div');
    line.className = 'tool';
    const result = e.result && e.result.ok === false ? 'error: ' + e.result.error : JSON.stringify(e.result.result);
    line.innerHTML = `<b>${esc(e.tool)}</b>(${esc(compact(e.input))}) → ${esc(trunc(result, 90))}`;
    box.appendChild(line);
  } else if (e.status === 'note') {
    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = e.note;
    el.appendChild(n);
  }
}

const compact = (o) => Object.values(o || {}).map(String).join(', ');
const trunc = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------- run ---------------- */
$('run').addEventListener('click', async () => {
  if (running || !currentFile) return;
  const apiKey = keyInput.value.trim();
  if (!apiKey) { $('keyPanel').hidden = false; keyInput.focus(); return; }
  running = true; lastResult = null; syncRun();
  $('error').hidden = true; $('report').hidden = true; $('pipeline').hidden = false;
  renderSteps();
  $('pipeline').scrollIntoView({ behavior: 'smooth', block: 'start' });
  try {
    const result = await analyzeDocument({ file: currentFile, apiKey, lang, onEvent });
    lastResult = result;
    renderReport(result);
  } catch (err) {
    showError(err.message || String(err));
  } finally { running = false; syncRun(); }
});

function showError(msg) {
  const box = $('error');
  box.hidden = false;
  box.innerHTML = `<b>${esc(t('errTitle'))}</b> ${esc(msg)}`;
}

/* ---------------- report ---------------- */
function renderReport(result) {
  const { route, extraction, verification, analysis, usage } = result;
  const v = ['clear', 'review', 'reject'].includes(analysis.verdict) ? analysis.verdict : 'review';
  const vLabel = { clear: t('vClear'), review: t('vReview'), reject: t('vReject') }[v];

  const findings = (analysis.findings || []).map((f) => `
    <li class="finding" data-s="${esc(f.severity || 'info')}">
      <div class="ft">${esc(f.title || '')}</div>
      <div class="fd">${esc(f.detail || '')}</div>
      ${f.evidence ? `<div class="fe">“${esc(trunc(f.evidence, 220))}”</div>` : ''}
    </li>`).join('');

  const icon = { pass: ['ok', '✓'], fail: ['bad', '✗'], unknown: ['unk', '?'] };
  const checks = (verification.checks || []).map((c) => {
    const [cls, mark] = icon[c.status] || icon.unknown;
    return `<tr><td class="${cls}">${mark}</td><td><b>${esc(c.question || c.id || '')}</b><br><span class="cd">${esc(c.detail || '')}</span></td></tr>`;
  }).join('');

  const facts = (extraction.key_facts || []).map((k) => `
    <div class="fact"><div class="k">${esc(k.label || '')}</div><div class="v">${esc(k.value || '—')}</div></div>`).join('');

  const amounts = extraction.amounts && (extraction.amounts.total || extraction.amounts.subtotal)
    ? `<div class="fact"><div class="k">${t('total')}</div><div class="v">${esc([extraction.amounts.currency, extraction.amounts.total].filter(Boolean).join(' '))}</div></div>` : '';

  const actions = (analysis.next_actions || []).map((a) => `<li>${esc(a)}</li>`).join('');
  const notV = (analysis.not_verified || []).map((a) => `<li>${esc(a)}</li>`).join('');

  $('report').innerHTML = `
    <div class="verdict" data-v="${v}">
      <div class="vlabel">${vLabel}</div>
      <div class="headline">${esc(analysis.headline || '')}</div>
    </div>
    <div class="paper">
      <div class="docmeta">
        <span class="pill type">${esc(route.doc_type || 'document')}</span>
        <span class="pill">${t('confidence')} ${Math.round((Number(route.confidence) || 0) * 100)}%</span>
        ${route.language ? `<span class="pill">${esc(route.language)}</span>` : ''}
        ${route.sensitive ? `<span class="pill">${t('sensitive')}</span>` : ''}
      </div>
      <h2>${t('hWhat')}</h2>
      <p>${esc(analysis.summary || '')}</p>
      ${findings ? `<h2>${t('hFlagged')}</h2><ul class="findings">${findings}</ul>` : ''}
      <h2>${t('hChecks')}</h2>
      <table class="checks">${checks || `<tr><td class="unk">?</td><td>${t('noChecks')}</td></tr>`}</table>
      <h2>${t('hFacts')}</h2>
      <div class="facts">${amounts}${facts}</div>
      ${actions ? `<h2>${t('hNext')}</h2><ul class="actions">${actions}</ul>` : ''}
      ${notV ? `<h2>${t('hNot')}</h2><ul class="notv">${notV}</ul>` : ''}
    </div>
    <div class="runstat">
      <span>${usage.calls} ${t('calls')}</span>
      <span>${usage.promptTokens} / ${usage.outputTokens} ${t('tokens')}</span>
      <span>${(verification.tool_calls || []).length} ${t('tools')}</span>
      <span>${(usage.ms / 1000).toFixed(1)}${t('secs')}</span>
      <span>${esc((usage.models || []).join(', '))}</span>
    </div>
    <div class="repobtns">
      <button class="ghost" type="button" id="dlMd">${t('dlMd')}</button>
      <button class="ghost" type="button" id="dlJson">${t('dlJson')}</button>
    </div>`;
  $('report').hidden = false;
  $('dlMd').addEventListener('click', () => download(`verity-${slug((currentFile && currentFile.name) || 'document')}.md`, toMarkdown(result), 'text/markdown'));
  $('dlJson').addEventListener('click', () => download(`verity-${slug((currentFile && currentFile.name) || 'document')}-trace.json`, JSON.stringify(result.runLog || result, null, 2), 'application/json'));
  $('report').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const slug = (s) => String(s).replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

window.verityRender = renderReport;
applyLang();
