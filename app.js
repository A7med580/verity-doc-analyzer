import { analyzeDocument, toMarkdown, MODEL_CHAIN } from './pipeline.js';

const $ = (id) => document.getElementById(id);
const KEY_STORE = 'verity.gemini.key';

const STEPS = [
  { id: 'router', n: '01', title: 'Router', desc: 'Classifies the document and flags whether it holds sensitive data.' },
  { id: 'extractor', n: '02', title: 'Extractor', desc: 'Pulls the fields into a structured record, quoting the source for each fact.' },
  { id: 'verifier', n: '03', title: 'Verifier', desc: 'Runs the arithmetic, the dates and the IBAN checksum with real tools, not mental maths.' },
  { id: 'analyst', n: '04', title: 'Analyst', desc: 'Weighs every check and writes the verdict a person can act on.' },
];

let currentFile = null;
let running = false;
let lastResult = null;

/* ---------- key ---------- */
const keyInput = $('apiKey');
try {
  const saved = localStorage.getItem(KEY_STORE);
  if (saved) keyInput.value = saved;
} catch (_) {}
if (!keyInput.value) {
  $('keyPanel').hidden = false;
}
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

/* ---------- file selection ---------- */
const drop = $('drop');
const fileInput = $('file');
drop.addEventListener('click', () => fileInput.click());
drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => {
  e.preventDefault();
  drop.classList.remove('over');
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
    } finally {
      btn.disabled = false;
    }
  });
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
  $('run').disabled = !currentFile || !hasKey || running;
  if (!hasKey) $('run').textContent = 'Add your Gemini key to start';
  else if (!currentFile) $('run').textContent = 'Choose a document';
  else if (running) $('run').textContent = 'Analyzing…';
  else $('run').textContent = 'Analyze document';
}
keyInput.addEventListener('input', syncRun);

/* ---------- pipeline view ---------- */
function renderSteps() {
  const wrap = $('steps');
  wrap.innerHTML = STEPS.map((s) => `
    <div class="step" id="step-${s.id}" data-status="idle">
      <div class="idx">${s.n}</div>
      <div>
        <div class="title"><span class="dot"></span>${s.title}</div>
        <div class="desc">${s.desc}</div>
      </div>
      <div class="meta" id="meta-${s.id}">queued</div>
    </div>`).join('');
}

function stepEl(id) { return $('step-' + id); }
function metaEl(id) { return $('meta-' + id); }

function onEvent(e) {
  if (e.type === 'done') return;
  const el = stepEl(e.step);
  if (!el) return;
  if (e.status === 'running') {
    el.dataset.status = 'running';
    metaEl(e.step).textContent = 'working';
  } else if (e.status === 'done') {
    el.dataset.status = 'done';
    metaEl(e.step).textContent = (e.ms / 1000).toFixed(1) + 's';
  } else if (e.status === 'error') {
    el.dataset.status = 'error';
    metaEl(e.step).textContent = 'failed';
  } else if (e.status === 'tool') {
    const box = el.querySelector('.tools') || el.appendChild(Object.assign(document.createElement('div'), { className: 'tools' }));
    const line = document.createElement('div');
    line.className = 'tool';
    const result = e.result && e.result.ok === false ? 'error: ' + e.result.error : JSON.stringify(e.result.result);
    line.innerHTML = `<b>${escapeHtml(e.tool)}</b>(${escapeHtml(compact(e.input))}) → ${escapeHtml(truncate(result, 90))}`;
    box.appendChild(line);
  } else if (e.status === 'note') {
    const n = document.createElement('div');
    n.className = 'note';
    n.textContent = e.note;
    el.appendChild(n);
  }
}

function compact(o) {
  return Object.values(o || {}).map((v) => String(v)).join(', ');
}
function truncate(s, n) { return s.length > n ? s.slice(0, n) + '…' : s; }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- run ---------- */
$('run').addEventListener('click', async () => {
  if (running || !currentFile) return;
  const apiKey = keyInput.value.trim();
  if (!apiKey) { $('keyPanel').hidden = false; keyInput.focus(); return; }

  running = true;
  lastResult = null;
  syncRun();
  $('error').hidden = true;
  $('report').hidden = true;
  $('pipeline').hidden = false;
  renderSteps();
  $('pipeline').scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    const result = await analyzeDocument({ file: currentFile, apiKey, onEvent });
    lastResult = result;
    renderReport(result);
  } catch (err) {
    showError(err.message || String(err));
  } finally {
    running = false;
    syncRun();
  }
});

function showError(msg) {
  const box = $('error');
  box.hidden = false;
  box.innerHTML = `<b>Run stopped.</b> ${escapeHtml(msg)}`;
}

/* ---------- report ---------- */
const VERDICT = {
  clear: 'Clear to process',
  review: 'Needs a human look',
  reject: 'Do not process',
};

function renderReport(result) {
  const { route, extraction, verification, analysis, usage } = result;
  const v = ['clear', 'review', 'reject'].includes(analysis.verdict) ? analysis.verdict : 'review';

  const findings = (analysis.findings || []).map((f) => `
    <li class="finding" data-s="${escapeHtml(f.severity || 'info')}">
      <div class="ft">${escapeHtml(f.title || '')}</div>
      <div class="fd">${escapeHtml(f.detail || '')}</div>
      ${f.evidence ? `<div class="fe">“${escapeHtml(truncate(f.evidence, 220))}”</div>` : ''}
    </li>`).join('');

  const checkIcon = { pass: ['ok', '✓'], fail: ['bad', '✗'], unknown: ['unk', '?'] };
  const checks = (verification.checks || []).map((c) => {
    const [cls, mark] = checkIcon[c.status] || checkIcon.unknown;
    return `<tr><td class="${cls}">${mark}</td><td><b>${escapeHtml(c.question || c.id || '')}</b><br><span style="color:#5b6572">${escapeHtml(c.detail || '')}</span></td></tr>`;
  }).join('');

  const facts = (extraction.key_facts || []).map((k) => `
    <div class="fact"><div class="k">${escapeHtml(k.label || '')}</div><div class="v">${escapeHtml(k.value || '—')}</div></div>`).join('');

  const amounts = extraction.amounts && (extraction.amounts.total || extraction.amounts.subtotal)
    ? `<div class="fact"><div class="k">Total on the document</div><div class="v">${escapeHtml([extraction.amounts.currency, extraction.amounts.total].filter(Boolean).join(' '))}</div></div>`
    : '';

  const actions = (analysis.next_actions || []).map((a) => `<li>${escapeHtml(a)}</li>`).join('');
  const notVerified = (analysis.not_verified || []).map((a) => `<li>${escapeHtml(a)}</li>`).join('');

  $('report').innerHTML = `
    <div class="verdict" data-v="${v}">
      <div class="vlabel">${VERDICT[v]}</div>
      <div class="headline">${escapeHtml(analysis.headline || '')}</div>
    </div>
    <div class="paper">
      <div class="docmeta">
        <span class="pill type">${escapeHtml(route.doc_type || 'document')}</span>
        <span class="pill">confidence ${Math.round((Number(route.confidence) || 0) * 100)}%</span>
        ${route.language ? `<span class="pill">${escapeHtml(route.language)}</span>` : ''}
        ${route.sensitive ? '<span class="pill">sensitive</span>' : ''}
      </div>

      <h2>What this document is</h2>
      <p>${escapeHtml(analysis.summary || '')}</p>

      ${findings ? `<h2>What the agents flagged</h2><ul class="findings">${findings}</ul>` : ''}

      <h2>Checks the verifier ran</h2>
      <table class="checks">${checks || '<tr><td class="unk">?</td><td>No checks were returned.</td></tr>'}</table>

      <h2>Key facts</h2>
      <div class="facts">${amounts}${facts}</div>

      ${actions ? `<h2>What to do next</h2><ul class="actions">${actions}</ul>` : ''}
      ${notVerified ? `<h2>What was not verified</h2><ul class="notv">${notVerified}</ul>` : ''}
    </div>
    <div class="runstat">
      <span>${usage.calls} model calls</span>
      <span>${usage.promptTokens} tokens in / ${usage.outputTokens} out</span>
      <span>${(verification.tool_calls || []).length} tool calls</span>
      <span>${(usage.ms / 1000).toFixed(1)}s end to end</span>
      <span>${escapeHtml((usage.models || []).join(', '))}</span>
    </div>
    <div class="repobtns">
      <button class="ghost" type="button" id="dlMd">Download report (.md)</button>
      <button class="ghost" type="button" id="dlJson">Download trace (.json)</button>
    </div>`;
  $('report').hidden = false;

  $('dlMd').addEventListener('click', () => download(`verity-${slug((currentFile && currentFile.name) || 'document')}.md`, toMarkdown(result), 'text/markdown'));
  $('dlJson').addEventListener('click', () => download(`verity-${slug((currentFile && currentFile.name) || 'document')}-trace.json`, JSON.stringify(result.runLog, null, 2), 'application/json'));
  $('report').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('showExample').addEventListener('click', async () => {
  try {
    const res = await fetch('samples/example-run.json');
    if (!res.ok) throw new Error('example run not found');
    const run = await res.json();
    $('error').hidden = true;
    $('pipeline').hidden = true;
    verityRenderFromSaved(run);
  } catch (e) { showError('Could not load the saved report: ' + e.message); }
});

function verityRenderFromSaved(run) {
  lastResult = run;
  renderReport(run);
}

function slug(s) { return String(s).replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase(); }

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

window.verityRender = renderReport; // used by the demo/tests to re-render a saved run
syncRun();
console.log('Verity ready · model chain:', MODEL_CHAIN.join(' → '));
