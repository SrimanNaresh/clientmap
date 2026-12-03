/* ClientMap · Personal Projects — single-page app (no build step) */
'use strict';

// ------------------------------------------------------------ helpers
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = $('#view');
let CFG = null, ME = null, cleanup = null;

const COMPANY = {
  name: 'Thangam Info tech',
  address: ['5/97/322,Maasakthi Nagar,', 'Serayam palayam,Vellanai patti village,', 'SS kulam block,Coimbatore-641048'],
  mobiles: '9843998950 / 7908908367',
  site: 'https://www.thangaminfotech.com/',
};
const CAT = {
  pharmacy: { label: 'Pharmacy', color: '#16a34a' },
  clinic: { label: 'Clinic', color: '#2563eb' },
  lab: { label: 'Lab', color: '#9333ea' },
};
const VISIT_STATUSES = ['Visited', 'Follow-up', 'Interested', 'Demo given', 'Converted', 'Not interested', 'Closed'];
const CLOSED = ['Converted', 'Not interested', 'Closed'];

let ROUTE_SEQ = 0;
async function api(method, url, body) {
  const seq = ROUTE_SEQ;
  const opt = { method, headers: {}, credentials: 'same-origin' };
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const r = await fetch(url, opt);
  if (r.status === 401 && !url.includes('/auth/')) { showLogin(); throw new Error('Please sign in again'); }
  let data = null;
  try { data = await r.json(); } catch { /* empty body */ }
  if (!r.ok) {
    let d = data && data.detail;
    if (Array.isArray(d)) d = d.map(x => `${(x.loc || []).slice(-1)[0]}: ${x.msg}`).join(', ');
    throw new Error(d || `Request failed (${r.status})`);
  }
  // a page load that finished after the user navigated elsewhere must not render
  if (method === 'GET' && seq !== ROUTE_SEQ) throw Object.assign(new Error('stale'), { stale: true });
  return data;
}

let toastTimer;
function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = 'toast', 2800);
}
function modal(html) {
  $('#modalCard').innerHTML = html; $('#modal').hidden = false;
  const f = $('#modalCard input,#modalCard textarea,#modalCard select'); if (f) setTimeout(() => f.focus(), 30);
  return $('#modalCard');
}
function closeModal() { $('#modal').hidden = true; $('#modalCard').innerHTML = ''; }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
function confirmBox(msg, okLabel = 'Delete') {
  return new Promise(res => {
    const c = modal(`<h3>Please confirm</h3><p>${esc(msg)}</p><div class="modal-actions"><button class="btn" data-x>Cancel</button><button class="btn primary" data-ok>${esc(okLabel)}</button></div>`);
    c.querySelector('[data-x]').onclick = () => { closeModal(); res(false); };
    c.querySelector('[data-ok]').onclick = () => { closeModal(); res(true); };
  });
}
function promptBox(title, value = '', label = 'Name') {
  return new Promise(res => {
    const c = modal(`<h3>${esc(title)}</h3><form><label>${esc(label)}<input name="v" value="${esc(value)}" required></label>
      <div class="modal-actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">OK</button></div></form>`);
    c.querySelector('[data-x]').onclick = () => { closeModal(); res(null); };
    c.querySelector('form').onsubmit = e => { e.preventDefault(); const v = e.target.v.value.trim(); closeModal(); res(v || null); };
  });
}
const title = t => { document.title = `${t} · Personal Projects`; };
const money = n => (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const pad = n => String(n).padStart(2, '0');
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const parseISO = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmtDate = s => { if (!s) return ''; const d = parseISO(s); return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtShort = d => `${DAY[d.getDay()]} ${pad(d.getDate())} ${MON[d.getMonth()]}`;
const km = m => m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
function hashColor(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `hsl(${h % 360} 55% 42%)`; }
function hostOf(u) { try { return new URL(u).hostname; } catch { return ''; } }

// ------------------------------------------------------------ auth / shell
function showLogin() { $('#shell').hidden = true; $('#login').hidden = false; }
async function boot() {
  try {
    ME = await api('GET', '/api/auth/me');
    CFG = await api('GET', '/api/config');
  } catch { showLogin(); return; }
  $('#login').hidden = true; $('#shell').hidden = false;
  const nm = ME.username, ini = (nm.trim()[0] || 'U').toUpperCase();
  ['#userName', '#userName2'].forEach(s => $(s).textContent = nm);
  ['#avatar', '#avatar2'].forEach(s => $(s).textContent = ini);
  NAV.setUser(nm);
  router();
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target; $('#loginErr').textContent = '';
  try {
    await api('POST', '/api/auth/login', { username: f.username.value, password: f.password.value });
    f.password.value = ''; boot();
  } catch (err) { $('#loginErr').textContent = err.message; }
});
const userPop = $('#userPop'), userBtn = $('#userBtn');
const setPop = open => { userPop.hidden = !open; userBtn.setAttribute('aria-expanded', open); };
userBtn.addEventListener('click', e => { e.stopPropagation(); setPop(userPop.hidden); });
document.addEventListener('click', e => { if (!userPop.hidden && !userPop.contains(e.target)) setPop(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') setPop(false); });
$$('[data-logout]').forEach(b => b.addEventListener('click', async () => {
  if (!await confirmBox('Do you want to logout?', 'Logout')) return;
  setPop(false); closeDrawer();
  await api('POST', '/api/auth/logout').catch(() => {});
  location.hash = '#/'; showLogin();
}));
const closeDrawer = () => NAV.close();

const ROUTES = {
  '': dashboard, projects, customers, share, route: routeView, near: nearView, area: areaView, plan: planView, visits, visit: visitForm,
  followups, invoice: invoiceView, invoices, password: passwordView, voice: voiceView,
};
async function router() {
  if ($('#shell').hidden) return;
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = ROUTES[parts[0]] ? parts[0] : '';
  closeDrawer(); closeModal(); setPop(false);
  view.innerHTML = '<div class="empty">Loading…</div>';
  window.scrollTo(0, 0);
  const mine = ++ROUTE_SEQ;
  try { await ROUTES[name](...parts.slice(1)); }
  catch (e) { if (!e.stale && mine === ROUTE_SEQ) view.innerHTML = `<div class="card"><p class="err">${esc(e.message)}</p></div>`; }
}
window.addEventListener('hashchange', router);

// ------------------------------------------------------------ dashboard
function projCard(p) {
  const host = hostOf(p.websiteUrl);
  const icon = `<div class="pc-icon" style="background:${hashColor(p.name)}">${esc(p.name.trim()[0] || '?').toUpperCase()}${host ? `<img alt="" loading="lazy" src="https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(host)}" onerror="this.remove()">` : ''}</div>`;
  return `<div class="proj-card">
    <div class="pc-row">${icon}<div class="pc-name" title="${esc(p.name)}">${esc(p.name)}</div></div>
    <div>${p.websiteUrl ? `<a class="pc-link" href="${esc(p.websiteUrl)}" target="_blank" rel="noopener">${esc(p.websiteUrl.replace(/^https?:\/\//, ''))}</a>` : '<span class="pc-link muted">No website</span>'}</div>
    <div class="pc-row pc-att">${p.hasAttachment
      ? `<span title="${esc(p.attachmentName)}">${esc(p.attachmentName)}</span><button class="att-btn" data-open="${p.id}" title="Open attachment" aria-label="Open attachment">&#128206;</button>`
      : '<span class="muted">No attachment</span>'}</div>
  </div>`;
}
function bindAttachments(root) {
  $$('[data-open]', root).forEach(b => b.onclick = () => window.open(`/api/projects/${b.dataset.open}/attachment`, '_blank', 'noopener'));
}
async function dashboard() {
  title('Dashboard');
  const ps = await api('GET', '/api/projects');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">My Projects (${ps.length})</h2><a class="btn primary" href="#/projects">+ Add project</a></div>
    ${ps.length ? `<div class="proj-grid">${ps.map(projCard).join('')}</div>` : '<div class="card empty">No projects yet. Add one from Project Master.</div>'}`;
  bindAttachments(view);
}

// ------------------------------------------------------------ project master
async function projects() {
  title('Project Master');
  const ps = await api('GET', '/api/projects');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Project Master</h2><button class="btn primary" id="add">+ Add project</button></div>
  <div class="card table-wrap" style="padding:0">${ps.length ? `<table class="list stack"><thead><tr><th>Project</th><th>Website</th><th>Attachment</th><th></th></tr></thead><tbody>
  ${ps.map(p => `<tr><td data-l="Project"><b>${esc(p.name)}</b></td>
    <td data-l="Website">${p.websiteUrl ? `<a href="${esc(p.websiteUrl)}" target="_blank" rel="noopener">${esc(p.websiteUrl)}</a>` : '<span class="muted">—</span>'}</td>
    <td data-l="Attachment">${p.hasAttachment ? `<a href="#" data-open="${p.id}">&#128206; ${esc(p.attachmentName)}</a>` : '<span class="muted">—</span>'}</td>
    <td class="actions"><div class="row-actions"><button class="btn sm" data-edit="${p.id}">Edit</button><button class="btn sm danger" data-del="${p.id}">Delete</button></div></td></tr>`).join('')}
  </tbody></table>` : '<div class="empty">No projects yet.</div>'}</div>`;
  $$('[data-open]').forEach(a => a.onclick = e => { e.preventDefault(); window.open(`/api/projects/${a.dataset.open}/attachment`, '_blank', 'noopener'); });
  $('#add').onclick = () => projectForm();
  $$('[data-edit]').forEach(b => b.onclick = () => projectForm(ps.find(p => p.id == b.dataset.edit)));
  $$('[data-del]').forEach(b => b.onclick = async () => {
    const p = ps.find(x => x.id == b.dataset.del);
    if (!await confirmBox(`Delete project "${p.name}" and its attachment?`)) return;
    try { await api('DELETE', `/api/projects/${p.id}`); toast('Project deleted'); projects(); } catch (e) { toast(e.message, true); }
  });
}
function projectForm(p) {
  const c = modal(`<h3>${p ? 'Edit project' : 'Add project'}</h3>
  <form class="grid">
    <label>Project name *<input name="name" required value="${esc(p?.name)}"></label>
    <label>Website URL<input name="websiteUrl" inputmode="url" placeholder="https://" value="${esc(p?.websiteUrl)}"></label>
    ${p?.hasAttachment ? `<div class="chip">&#128206; ${esc(p.attachmentName)}</div>
      <label style="display:flex;gap:.5rem;align-items:center;font-weight:500"><input type="checkbox" name="removeAttachment"> Remove current attachment</label>` : ''}
    <label>${p?.hasAttachment ? 'Replace attachment' : 'Attachment (optional, e.g. demo PPT)'}<input type="file" name="file"></label>
    <p class="muted" style="margin:0;font-size:.82rem">Attachments are private. They are only shared through 24-hour links from Project Share.</p>
    <div class="modal-actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Save</button></div>
  </form>`);
  c.querySelector('[data-x]').onclick = closeModal;
  c.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, fd = new FormData();
    fd.append('name', f.name.value); fd.append('websiteUrl', f.websiteUrl.value);
    if (f.file.files[0]) fd.append('file', f.file.files[0]);
    if (f.removeAttachment?.checked) fd.append('removeAttachment', '1');
    const btn = f.querySelector('.primary'); btn.disabled = true; btn.textContent = 'Saving…';
    try { await api(p ? 'PUT' : 'POST', p ? `/api/projects/${p.id}` : '/api/projects', fd); closeModal(); toast('Project saved'); projects(); }
    catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Save'; }
  };
}

// ------------------------------------------------------------ customer master
// End date for a contract of `months` starting on `start` (yyyy-mm-dd): 01-01 + 12 months → 31-12.
function endAfterMonths(start, months) {
  const s = parseISO(start);
  const day = s.getDate(), e = new Date(s.getFullYear(), s.getMonth() + months, 1);
  const last = new Date(e.getFullYear(), e.getMonth() + 1, 0).getDate();
  // Same day next period minus one; if that month is too short (31 Jan + 1 month), end on its last day.
  if (day > last) e.setDate(last); else e.setDate(day - 1);
  return `${e.getFullYear()}-${pad(e.getMonth() + 1)}-${pad(e.getDate())}`;
}
function endAfterDays(start, days) {
  const e = parseISO(start); e.setDate(e.getDate() + days - 1);
  return `${e.getFullYear()}-${pad(e.getMonth() + 1)}-${pad(e.getDate())}`;
}
// End date from a start date and a duration: uses its Months, else reads the name ("18 Months", "2 Years", "15 Days", "1 Week").
function endFromDuration(start, dur) {
  if (!start || !dur) return '';
  if (dur.months) return endAfterMonths(start, dur.months);
  const m = /(\d+)\s*(day|week|month|year|yr)/i.exec(dur.name || '');
  if (!m) return '';
  const n = Number(m[1]), unit = m[2].toLowerCase();
  if (!n) return '';
  if (unit === 'day') return endAfterDays(start, n);
  if (unit === 'week') return endAfterDays(start, n * 7);
  return endAfterMonths(start, unit === 'month' ? n : n * 12);
}
const extUrl = u => /^https?:\/\//i.test(u) ? u : `https://${u}`;
async function customers() {
  title('Customer Master');
  const cs = await api('GET', '/api/customers');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Customer Master</h2><input id="q" placeholder="Search…" style="max-width:240px"><button class="btn primary" id="add">+ Add customer</button></div>
  <div class="card table-wrap" style="padding:0" id="tbl"></div>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    const rows = cs.filter(c => !q || [c.name, c.mobile, c.contactPerson, c.url, c.address].some(x => (x || '').toLowerCase().includes(q)));
    const dash = '<span class="muted">—</span>';
    $('#tbl').innerHTML = rows.length ? `<table class="list stack"><thead><tr><th>Name</th><th>Contact person</th><th>Mobile</th><th>Address</th><th>URL</th><th>Period</th><th>Duration</th><th></th></tr></thead><tbody>
    ${rows.map(c => `<tr><td data-l="Name"><b>${esc(c.name)}</b></td>
    <td data-l="Contact">${esc(c.contactPerson) || dash}</td>
    <td data-l="Mobile"><a href="tel:${esc(c.mobile)}">${esc(c.mobile)}</a></td>
    <td data-l="Address" style="white-space:pre-line;max-width:260px">${esc(c.address) || dash}</td>
    <td data-l="URL">${c.url ? `<a href="${esc(extUrl(c.url))}" target="_blank" rel="noopener">${esc(c.url.replace(/^https?:\/\//i, ''))}</a>` : dash}</td>
    <td data-l="Period">${c.startDate || c.endDate ? `${fmtDate(c.startDate) || '…'} → ${fmtDate(c.endDate) || '…'}` : dash}</td>
    <td data-l="Duration">${esc(c.duration) || dash}</td>
    <td class="actions"><div class="row-actions"><button class="btn sm" data-edit="${c.id}">Edit</button><button class="btn sm danger" data-del="${c.id}">Delete</button></div></td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">No customers.</div>';
    $$('[data-edit]').forEach(b => b.onclick = () => customerForm(cs.find(c => c.id == b.dataset.edit)));
    $$('[data-del]').forEach(b => b.onclick = async () => {
      const c = cs.find(x => x.id == b.dataset.del);
      if (!await confirmBox(`Delete customer "${c.name}"?`)) return;
      try { await api('DELETE', `/api/customers/${c.id}`); toast('Customer deleted'); customers(); } catch (e) { toast(e.message, true); }
    });
  };
  $('#q').oninput = draw; draw();
  $('#add').onclick = () => customerForm();
}
async function customerForm(c, after) {
  let durs;
  try { durs = await api('GET', '/api/durations'); } catch (e) { return toast(e.message, true); }
  const m = modal(`<h3>${c?.id ? 'Edit customer' : 'Add customer'}</h3><form class="grid">
    <label>Customer name *<input name="name" required value="${esc(c?.name)}"></label>
    <div class="form-2">
      <label>Contact person<input name="contactPerson" value="${esc(c?.contactPerson)}" placeholder="Person to contact"></label>
      <label>Mobile number *<input name="mobile" type="tel" inputmode="tel" required value="${esc(c?.mobile)}" placeholder="10-digit mobile"></label>
    </div>
    <label>Address<textarea name="address" rows="2" placeholder="Door no, street, area, city, PIN">${esc(c?.address)}</textarea></label>
    <label>URL<input name="url" type="text" inputmode="url" autocomplete="url" value="${esc(c?.url)}" placeholder="https://example.com"></label>
    <div class="form-2">
      <label>Start date<input name="startDate" type="date" value="${esc(c?.startDate || '')}"></label>
      <div class="dur-field">
        <label>Duration<select name="duration"></select></label>
        <button type="button" class="btn" data-mgr aria-expanded="false" title="Add, edit or delete durations">Manage</button>
      </div>
    </div>
    <label>End date <span class="muted end-hint">— calculated from Start date + Duration</span><input name="endDate" type="date" value="${esc(c?.endDate || '')}"></label>
    <div class="dur-mgr" hidden>
      <div class="dur-mgr-head"><b>Duration values</b><span class="muted">Months fill the End date from the Start date</span></div>
      <div class="dur-list"></div>
      <div class="dur-row dur-add"><input data-n placeholder="New duration, e.g. 18 Months"><input data-m type="number" min="1" max="600" inputmode="numeric" placeholder="Months"><button type="button" class="btn sm primary" data-add>Add</button></div>
    </div>
    <div class="modal-actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Save</button></div></form>`);
  const f = m.querySelector('form'), el = f.elements;
  const sel = el.duration, mgr = m.querySelector('.dur-mgr'), list = m.querySelector('.dur-list');
  const durOf = name => durs.find(d => d.name === name) || (name ? { name } : null);
  const fillSelect = value => {
    const opts = durs.map(d => d.name);
    if (value && !opts.includes(value)) opts.push(value);   // keep an old value that is no longer in the list
    sel.innerHTML = `<option value="">— Select duration —</option>` + opts.map(n => `<option${n === value ? ' selected' : ''}>${esc(n)}</option>`).join('');
  };
  // Start date + Duration → End date (recalculated whenever either changes; still editable by hand).
  const fillEnd = () => {
    const end = endFromDuration(el.startDate.value, durOf(sel.value));
    if (end) el.endDate.value = end;
    el.endDate.min = el.startDate.value || '';
  };
  sel.onchange = fillEnd;
  el.startDate.oninput = fillEnd;
  el.endDate.min = el.startDate.value || '';
  fillSelect(c?.duration || '');

  const drawList = () => {
    list.innerHTML = durs.length ? durs.map(d => `<div class="dur-row" data-id="${d.id}">
      <input data-n value="${esc(d.name)}" aria-label="Duration name"><input data-m type="number" min="1" max="600" inputmode="numeric" value="${d.months ?? ''}" placeholder="Months" aria-label="Months">
      <button type="button" class="btn sm" data-save>Save</button><button type="button" class="btn sm danger" data-del>Delete</button></div>`).join('')
      : '<div class="muted" style="padding:.4rem 0">No durations yet — add one below.</div>';
  };
  const readRow = row => {
    const name = row.querySelector('[data-n]').value.trim(), mv = row.querySelector('[data-m]').value;
    if (!name) { toast('Enter a duration name', true); return null; }
    return { name, months: mv ? Number(mv) : null };
  };
  list.onclick = async e => {
    const row = e.target.closest('.dur-row'); if (!row) return;
    const d = durs.find(x => x.id == row.dataset.id);
    if (e.target.matches('[data-save]')) {
      const body = readRow(row); if (!body) return;
      try {
        const saved = await api('PUT', `/api/durations/${d.id}`, body);
        if (sel.value === d.name) sel.dataset.keep = saved.name;
        Object.assign(d, saved); toast('Duration updated');
        fillSelect(sel.dataset.keep || sel.value); delete sel.dataset.keep; fillEnd(); drawList();
      } catch (err) { toast(err.message, true); }
    } else if (e.target.matches('[data-del]')) {
      const b = e.target;   // second click confirms (the modal is in use by this form)
      if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Confirm?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 3000); return; }
      try {
        await api('DELETE', `/api/durations/${d.id}`);
        durs = durs.filter(x => x !== d); toast('Duration deleted');
        fillSelect(sel.value); drawList();
      } catch (err) { toast(err.message, true); }
    }
  };
  const addRow = m.querySelector('.dur-add');
  const addDur = async () => {
    const body = readRow(addRow); if (!body) return;
    try {
      const saved = await api('POST', '/api/durations', body);
      durs.push(saved); addRow.querySelector('[data-n]').value = ''; addRow.querySelector('[data-m]').value = '';
      toast('Duration added'); fillSelect(saved.name); fillEnd(); drawList();
    } catch (err) { toast(err.message, true); }
  };
  m.querySelector('[data-add]').onclick = addDur;
  addRow.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addDur(); } };
  list.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.closest('.dur-row')?.querySelector('[data-save]').click(); } };
  m.querySelector('[data-mgr]').onclick = e => {
    mgr.hidden = !mgr.hidden; e.currentTarget.setAttribute('aria-expanded', !mgr.hidden);
    e.currentTarget.textContent = mgr.hidden ? 'Manage' : 'Done';
    if (!mgr.hidden) { drawList(); addRow.querySelector('[data-n]').focus(); }
  };
  m.querySelector('[data-x]').onclick = closeModal;
  f.onsubmit = async e => {
    e.preventDefault();
    if (el.startDate.value && el.endDate.value && el.endDate.value < el.startDate.value) return toast('End date cannot be before start date', true);
    const body = {
      name: el.name.value, mobile: el.mobile.value, url: el.url.value.trim(), contactPerson: el.contactPerson.value.trim(), address: el.address.value.trim(),
      startDate: el.startDate.value || null, endDate: el.endDate.value || null, duration: sel.value,
    };
    try {
      const saved = await api(c?.id ? 'PUT' : 'POST', c?.id ? `/api/customers/${c.id}` : '/api/customers', body);
      closeModal(); toast('Customer saved'); after ? after(saved) : customers();
    } catch (err) { toast(err.message, true); }
  };
}

// ------------------------------------------------------------ project share
async function share() {
  title('Project Share');
  const [cs, ps] = await Promise.all([api('GET', '/api/customers'), api('GET', '/api/projects')]);
  view.innerHTML = `<h2>Project Share</h2>
  <div class="grid share-grid">
    <div class="card grid">
      <div style="display:flex;gap:.5rem;align-items:end">
        <label style="flex:1">Customer *<select id="cust"><option value="">— Select customer —</option>${cs.map(c => `<option value="${c.id}">${esc(c.name)} · ${esc(c.mobile)}</option>`).join('')}</select></label>
        <button class="btn" id="newCust" title="Add customer">+ New</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center"><b>Projects</b><label style="display:flex;gap:.4rem;align-items:center;font-weight:500"><input type="checkbox" id="all"> Select all</label></div>
      <div class="pick-list">${ps.length ? ps.map(p => `<label class="pick"><input type="checkbox" data-p="${p.id}">
        <div><div class="pick-name">${esc(p.name)}</div><div class="muted pick-url">${esc(p.websiteUrl || 'No website')}</div>
        ${p.hasAttachment ? `<div class="sub"><input type="checkbox" data-att="${p.id}"> Include attachment: <i>${esc(p.attachmentName)}</i></div>` : ''}</div></label>`).join('') : '<div class="empty">No projects. Add them in Project Master.</div>'}</div>
      <button class="btn wa block" id="send">&#128172; Send via WhatsApp</button>
      <p class="muted" style="margin:0;font-size:.82rem">Attachment links expire after 24 hours. Sender mobile ${esc(CFG.senderMobile)} is included in the message.</p>
    </div>
    <div class="card grid" id="out"><b>Message preview</b><div class="muted">Select a customer and projects, then tap Send.</div></div>
  </div>`;
  $('#newCust').onclick = () => customerForm(null, () => share());
  $('#all').onchange = e => $$('[data-p]').forEach(c => c.checked = e.target.checked);
  $$('[data-att]').forEach(a => a.onchange = () => { if (a.checked) $(`[data-p="${a.dataset.att}"]`).checked = true; });
  $('#send').onclick = async () => {
    const customerId = Number($('#cust').value);
    const items = $$('[data-p]').filter(c => c.checked).map(c => ({ projectId: Number(c.dataset.p), includeAttachment: !!$(`[data-att="${c.dataset.p}"]`)?.checked }));
    if (!customerId) return toast('Select a customer', true);
    if (!items.length) return toast('Select at least one project', true);
    const win = window.open('', '_blank');
    try {
      const r = await api('POST', '/api/share', { customerId, items });
      $('#out').innerHTML = `<b>Message preview</b><div class="msg-preview">${esc(r.message)}</div>
        <a class="btn wa" href="${esc(r.whatsappUrl)}" target="_blank" rel="noopener">Open WhatsApp again</a>
        <button class="btn" id="copyMsg">Copy message</button>`;
      $('#copyMsg').onclick = () => navigator.clipboard.writeText(r.message).then(() => toast('Copied'));
      if (win) win.location.href = r.whatsappUrl; else location.href = r.whatsappUrl;
    } catch (e) { if (win) win.close(); toast(e.message, true); }
  };
}

// ------------------------------------------------------------ client route
let mapsPromise = null, routeState = null;
function loadMaps() {
  if (window.google?.maps?.Map) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  if (!CFG.mapsBrowserKey) return Promise.reject(new Error('Google Maps browser key is not configured on the server.'));
  mapsPromise = new Promise((res, rej) => {
    window.__gmInit = () => res();
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CFG.mapsBrowserKey)}&libraries=geometry,marker&callback=__gmInit&loading=async&region=IN`;
    s.async = true; s.onerror = () => { mapsPromise = null; rej(new Error('Google Maps failed to load')); };
    document.head.appendChild(s);
  });
  return mapsPromise;
}
// ------------------------------------------------------------ near me (pharmacies / labs around the current location)
let nearState = null;
const NEAR_DEFAULT_KM = 2;   // Near Me distance when none is selected   // kept while the app is open, so going back shows the last results
const normName = s => String(s || '').toLowerCase().replace(/[^a-z0-9஀-௿]+/g, ' ').trim();
// one colour per category: first two keep the old pharmacy green / lab purple
const CAT_COLORS = ['#16a34a', '#9333ea', '#2563eb', '#ea580c', '#0891b2', '#db2777', '#ca8a04', '#4f46e5'];
const catColor = id => { const i = (nearState?.cats || areaState?.cats || []).findIndex(c => c.id === id); return i < 0 ? '#64748b' : CAT_COLORS[i % CAT_COLORS.length]; };
async function nearView() {
  title('Near Me');
  const st = nearState || { loc: null, catId: 'all', km: null, data: null, filter: '' };
  nearState = st;
  try { [st.cats, st.kms] = await Promise.all([api('GET', '/api/lookups/near_cat'), api('GET', '/api/lookups/near_km')]); }
  catch (e) { view.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Near Me</h2></div>
  <div class="card grid nm-form">
    <div class="nm-loc">
      <button type="button" class="btn" id="nmLocate"><svg class="ic"><use href="#i-locate"/></svg>Get current location</button>
      <div class="nm-loc-txt" id="nmLocTxt"></div>
    </div>
    <div class="nm-row">
      <div class="nm-pick"><label>Category <span class="lw-opt">(optional)</span><select id="nmCat"></select></label><button type="button" class="btn" data-mgr="cat" aria-expanded="false">Manage</button></div>
      <div class="nm-pick"><label>Within <span class="lw-opt">(optional)</span><select id="nmRad"></select></label><button type="button" class="btn" data-mgr="km" aria-expanded="false">Manage</button></div>
      <button type="button" class="btn primary nm-go" id="nmGo"><svg class="ic"><use href="#i-search"/></svg>Search</button>
    </div>
    <div class="lk-panel" id="lkCat" hidden></div>
    <div class="lk-panel" id="lkKm" hidden></div>
    ${CFG.routeProvider === 'osm' ? '<p class="muted nm-note">Using free OpenStreetMap data, so phone numbers and opening hours are often missing.</p>' : ''}
  </div>
  <div id="nmRes"></div>`;
  const locTxt = $('#nmLocTxt'), go = $('#nmGo'), catSel = $('#nmCat'), kmSel = $('#nmRad');
  const fillSelects = () => {
    if (st.catId !== 'all' && !st.cats.some(c => c.id === st.catId)) st.catId = 'all';
    if (st.km != null && !st.kms.some(k => Number(k.value) === st.km)) st.km = null;
    // "Select …" placeholders: no category = all categories, no distance = NEAR_DEFAULT_KM
    catSel.innerHTML = `<option value="all">Select category</option>` + st.cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    kmSel.innerHTML = `<option value="">Select distance</option>` + st.kms.map(k => `<option value="${esc(k.value)}">${esc(k.name)}</option>`).join('');
    catSel.value = String(st.catId); kmSel.value = st.km == null ? '' : String(st.km);
  };
  fillSelects();
  catSel.onchange = () => { st.catId = catSel.value === 'all' ? 'all' : Number(catSel.value); };
  kmSel.onchange = () => { st.km = kmSel.value === '' ? null : Number(kmSel.value); };

  // Manage panels: add / edit / delete categories and distances inline (keeps the form as it is)
  const LK = {
    cat: { kind: 'near_cat', box: $('#lkCat'), list: () => st.cats, title: 'Categories', hint: 'Search words are what is looked up, e.g. “dental clinic dentist”.',
      row: c => `<input data-n value="${esc(c?.name || '')}" placeholder="Name, e.g. Dental" aria-label="Category name"><input data-v value="${esc(c?.value || '')}" placeholder="Search words (optional)" aria-label="Search words">`,
      read: r => ({ name: r.querySelector('[data-n]').value.trim(), value: r.querySelector('[data-v]').value.trim() }) },
    km: { kind: 'near_km', box: $('#lkKm'), list: () => st.kms, title: 'Distances', hint: 'Distance in km, between 0.1 and 50.',
      row: k => `<input data-v type="number" min="0.1" max="50" step="0.1" inputmode="decimal" value="${esc(k?.value || '')}" placeholder="km, e.g. 3" aria-label="Distance in km">`,
      read: r => ({ name: '', value: r.querySelector('[data-v]').value.trim() }) },
  };
  const drawLk = key => {
    const L = LK[key], items = L.list();
    L.box.innerHTML = `<div class="lk-head"><b>${L.title}</b><span class="muted">${L.hint}</span></div>
      <div class="lk-list">${items.map(it => `<div class="lk-row lk-${key}" data-id="${it.id}">${L.row(it)}<button type="button" class="btn sm" data-save>Save</button><button type="button" class="btn sm danger" data-del>Delete</button></div>`).join('')}</div>
      <div class="lk-row lk-${key} lk-add">${L.row(null)}<button type="button" class="btn sm primary" data-add>Add</button></div>`;
  };
  const reload = async key => {
    const fresh = await api('GET', `/api/lookups/${LK[key].kind}`);
    if (key === 'cat') st.cats = fresh; else st.kms = fresh;
    fillSelects(); drawLk(key);
  };
  Object.keys(LK).forEach(key => {
    const L = LK[key];
    L.box.onclick = async e => {
      const row = e.target.closest('.lk-row'); if (!row) return;
      try {
        if (e.target.matches('[data-add]')) {
          const body = L.read(row); if (!body.name && !body.value) return toast('Enter a value first', true);
          const it = await api('POST', `/api/lookups/${L.kind}`, body); await reload(key);
          if (key === 'cat') st.catId = it.id; else st.km = Number(it.value);
          fillSelects(); toast('Added');
        } else if (e.target.matches('[data-save]')) {
          await api('PUT', `/api/lookups/${L.kind}/${row.dataset.id}`, L.read(row)); await reload(key); toast('Updated');
        } else if (e.target.matches('[data-del]')) {
          const b = e.target;   // second tap confirms
          if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Confirm?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; } }, 3000); return; }
          await api('DELETE', `/api/lookups/${L.kind}/${row.dataset.id}`); await reload(key); toast('Deleted');
        }
      } catch (err) { toast(err.message, true); }
    };
    L.box.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.closest('.lk-row').querySelector('[data-add],[data-save]').click(); } };
  });
  $$('[data-mgr]').forEach(b => b.onclick = () => {
    const key = b.dataset.mgr, L = LK[key], open = L.box.hidden;
    Object.entries(LK).forEach(([k, o]) => { o.box.hidden = true; const mb = $(`[data-mgr="${k}"]`); mb.textContent = 'Manage'; mb.setAttribute('aria-expanded', 'false'); });
    if (open) { drawLk(key); L.box.hidden = false; b.textContent = 'Done'; b.setAttribute('aria-expanded', 'true'); L.box.querySelector('.lk-add input')?.focus(); }
  });
  const showLoc = () => {
    const rough = st.loc && st.loc.acc > 1000;   // computers without GPS guess from the internet connection
    locTxt.className = 'nm-loc-txt' + (st.loc ? (rough ? ' warn' : ' ok') : '');
    locTxt.textContent = !st.loc ? 'Tap “Get current location” first.'
      : rough ? `Approximate location only (±${km(st.loc.acc)}). This device has no GPS fix, so results may be from the wrong area. For accurate results use your phone with location / GPS on.`
      : `Location found: ${st.loc.lat.toFixed(5)}, ${st.loc.lng.toFixed(5)} (±${Math.round(st.loc.acc)} m)`;
  };
  showLoc();
  // names already in Customer Master, so saved places show "Saved"
  api('GET', '/api/customers').then(cs => { st.saved = new Set(cs.map(c => normName(c.name))); if (st.data) drawNear(); }).catch(() => {});
  // places already in Plan to Visit show "Planned" and are not selectable again
  api('GET', '/api/plan').then(ps => { st.planned = new Set(ps.flatMap(p => [p.placeId, planKey(p)]).filter(Boolean)); if (st.data) drawNear(); }).catch(() => {});

  const locate = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share your location.'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => reject(new Error(e.code === 1 ? 'Location access was denied. Allow location for this site in your browser settings, then try again.'
        : e.code === 3 ? 'Getting your location took too long. Move to an open area and try again.'
        : 'Your location is not available right now. Turn on GPS / location services and try again.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  });
  $('#nmLocate').onclick = async () => {
    const b = $('#nmLocate'); b.disabled = true; locTxt.className = 'nm-loc-txt'; locTxt.textContent = 'Finding your location…';
    try { st.loc = await locate(); showLoc(); }
    catch (e) { locTxt.className = 'nm-loc-txt err'; locTxt.textContent = e.message; }
    finally { b.disabled = false; }
  };

  go.onclick = async () => {
    if (!st.loc) {   // no location yet: get it first, then search
      go.disabled = true; locTxt.className = 'nm-loc-txt'; locTxt.textContent = 'Finding your location…';
      try { st.loc = await locate(); showLoc(); } catch (e) { locTxt.className = 'nm-loc-txt err'; locTxt.textContent = e.message; go.disabled = false; return; }
    }
    go.disabled = true; go.lastChild.textContent = 'Searching…';
    $('#nmRes').innerHTML = '<div class="card empty">Searching nearby…</div>';
    try {
      st.data = await api('POST', '/api/nearby', { lat: st.loc.lat, lng: st.loc.lng, categoryIds: st.catId === 'all' ? [] : [st.catId], radiusKm: st.km ?? NEAR_DEFAULT_KM });
      st.searchedLabel = st.catId === 'all' ? 'places' : (st.cats.find(c => c.id === st.catId)?.name || 'places');
      st.filter = ''; st.sel = new Set(); drawNear();
    } catch (e) { $('#nmRes').innerHTML = ''; toast(e.message, true); }
    finally { go.disabled = false; go.lastChild.textContent = 'Search'; }
  };
  if (st.data) drawNear();
}
const planKey = p => `${normName(p.name)}|${normName(p.address)}`;
const isPlanned = (p, st = nearState) => !!(st?.planned && (st.planned.has(p.id) || st.planned.has(planKey(p))));
function drawNear(st = nearState) {
  const d = st.data, res = $('#nmRes'); if (!res) return;
  st.sel ||= new Set();
  const counts = d.places.reduce((a, p) => (a[p.categoryName] = (a[p.categoryName] || 0) + 1, a), {});
  const summary = Object.entries(counts).map(([c, n]) => `${esc(c)}: ${n}`).join(' · ');
  if (!d.places.length) { res.innerHTML = `<div class="card empty">No ${esc(st.searchedLabel || 'places')} found within ${km(d.radiusM)}${st.keyword && !st.searchedLabel?.includes(st.keyword) ? ` matching “${esc(st.keyword)}”` : ''}. Try a wider distance${st.keyword ? ' or another search word' : ''}.${d.provider === 'osm' && CFG.routeProvider === 'google' ? '<br><span class="muted">Google search is not available right now (the Google key is not allowed to use Places API), so only the free OpenStreetMap data was searched. It has few shops for many towns.</span>' : ''}</div>`; return; }
  res.innerHTML = `<div class="nm-bar"><b>${d.places.length} place${d.places.length === 1 ? '' : 's'} within ${km(d.radiusM)}</b><span class="muted">${summary}</span>
      <input id="nmQ" placeholder="Filter by name or area…" value="${esc(st.filter)}"></div>
    ${d.provider === 'osm' && CFG.routeProvider === 'google' ? '<p class="nm-note nm-warn">Showing free OpenStreetMap data only, which lists far fewer shops than Google Maps. Google search is off because the server Google key is not allowed to use <b>Places API (New)</b>. Allow it on the key in Google Cloud to get every place Google shows.</p>' : ''}
    <div class="nm-bulk" id="nmBulk"></div>
    <div class="nm-list" id="nmList"></div>`;
  let rows = [];
  // bulk bar: select all (shown rows) + add the selected places to Plan to Visit
  const drawBulk = () => {
    const pickable = rows.filter(p => !isPlanned(p, st));
    const n = [...st.sel].filter(id => d.places.some(p => p.id === id && !isPlanned(p, st))).length;
    const all = pickable.length > 0 && pickable.every(p => st.sel.has(p.id));
    $('#nmBulk').innerHTML = `<label class="nm-all"><input type="checkbox" id="nmAll" ${all ? 'checked' : ''} ${pickable.length ? '' : 'disabled'}>
        Select all${pickable.length ? ` (${pickable.length})` : ''}</label>
      <span class="muted nm-cnt">${n ? `${n} selected` : 'Tick places to plan a visit'}</span>
      <label class="nm-date">Visit on<input type="date" id="nmPlanDate" value="${esc(st.planDate || '')}"></label>
      <button type="button" class="btn primary sm" id="nmAddPlan" ${n ? '' : 'disabled'}><svg class="ic"><use href="#i-cal"/></svg>Add ${n || ''} to Plan to Visit</button>
      <a class="btn sm" href="#/plan">Open plan</a>`;
    st.onChange?.();
    const box = $('#nmAll'); box.indeterminate = !all && pickable.some(p => st.sel.has(p.id));
    box.onchange = () => { pickable.forEach(p => box.checked ? st.sel.add(p.id) : st.sel.delete(p.id)); draw(); };
    $('#nmPlanDate').onchange = e => { st.planDate = e.target.value; };
    $('#nmAddPlan').onclick = async e => {
      const b = e.currentTarget, items = d.places.filter(p => st.sel.has(p.id) && !isPlanned(p, st));
      if (!items.length) return;
      b.disabled = true;
      try {
        const r = await api('POST', '/api/plan/bulk', {
          planDate: st.planDate || null,
          items: items.map(p => ({ placeId: p.id, name: p.name, category: p.categoryName, address: p.address, phone: p.phone,
            lat: p.lat, lng: p.lng, mapsUrl: p.mapsUrl, rating: p.rating, ratingCount: p.ratingCount })),
        });
        st.planned ||= new Set(); items.forEach(p => { st.planned.add(p.id); st.planned.add(planKey(p)); st.sel.delete(p.id); });
        toast(`${r.added} added to Plan to Visit${r.skipped ? ` · ${r.skipped} already there` : ''}`);
        draw();
      } catch (err) { toast(err.message, true); b.disabled = false; }
    };
  };
  const draw = () => {
    const q = st.filter.toLowerCase();
    rows = d.places.filter(p => !q || `${p.name} ${p.address}`.toLowerCase().includes(q));
    const dir = p => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
    $('#nmList').innerHTML = rows.length ? rows.map((p, i) => `<article class="nm-card${st.sel.has(p.id) ? ' sel' : ''}">
        <div class="nm-top">${isPlanned(p, st) ? '<span class="nm-n done" title="In Plan to Visit">✓</span>'
          : `<label class="nm-pickbox" title="Select"><input type="checkbox" data-pick="${esc(p.id)}" ${st.sel.has(p.id) ? 'checked' : ''} aria-label="Select ${esc(p.name)}"><span>${i + 1}</span></label>`}<div class="nm-main"><b>${esc(p.name)}</b>
          <div class="nm-meta"><span class="nm-cat" style="--c:${catColor(p.category)}">${esc(p.categoryName)}</span><span>${km(p.distanceM)} away</span>
          ${p.openNow === true ? '<span class="nm-open">Open now</span>' : p.openNow === false ? '<span class="nm-closed">Closed now</span>' : ''}
          ${p.rating ? `<span>★ ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (${p.ratingCount})` : ''}</span>` : ''}</div></div></div>
        <div class="nm-addr">${esc(p.address) || '<span class="muted">Address not listed</span>'}</div>
        ${p.phone ? `<div class="nm-phone"><a href="tel:${esc(p.phone.replace(/\s+/g, ''))}">${esc(p.phone)}</a></div>` : ''}
        <div class="nm-acts">${p.phone ? `<a class="btn sm" href="tel:${esc(p.phone.replace(/\s+/g, ''))}">Call</a>` : ''}
          <a class="btn sm primary" href="${dir(p)}" target="_blank" rel="noopener">Directions</a>
          <a class="btn sm" href="${esc(p.mapsUrl)}" target="_blank" rel="noopener" data-ll="${p.lat},${p.lng}">View on map</a>
          ${isPlanned(p, st) ? '<span class="nm-saved nm-planned">✓ Planned</span>' : ''}
          ${st.saved?.has(normName(p.name)) ? '<span class="nm-saved">✓ Saved</span>'
            : `<button type="button" class="btn sm nm-save" data-save="${esc(p.id)}"><svg class="ic"><use href="#i-plus"/></svg>Save</button>`}</div>
      </article>`).join('') : '<div class="card empty">No places match the filter.</div>';
    // Save → Customer Master: the customer form opens pre-filled so missing details (e.g. mobile) can be added
    $$('[data-save]', $('#nmList')).forEach(b => b.onclick = () => {
      const p = d.places.find(x => x.id === b.dataset.save); if (!p) return;
      customerForm({ name: p.name, mobile: (p.phone || '').replace(/[^\d+]/g, ''), address: p.address || '' }, saved => {
        (st.saved ||= new Set()).add(normName(saved.name)); draw();
      });
    });
    $$('[data-pick]', $('#nmList')).forEach(c => c.onchange = () => {
      c.checked ? st.sel.add(c.dataset.pick) : st.sel.delete(c.dataset.pick);
      c.closest('.nm-card').classList.toggle('sel', c.checked); drawBulk();
    });
    drawBulk();
  };
  $('#nmQ').oninput = e => { st.filter = e.target.value; draw(); };
  st.redraw = draw;
  draw();
}

// ------------------------------------------------------------ location wise (places around a typed location)
let areaState = null;
const AREA_ANY_KM = 10;   // "Any distance" on Location wise   // kept while the app is open, like Near Me
async function areaView() {
  title('Location wise');
  const st = areaState || { text: '', place: '', keyword: '', data: null, filter: '' };
  areaState = st;
  try { st.cats = await api('GET', '/api/lookups/near_cat'); }   // only for the category colours on results
  catch (e) { view.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Location wise</h2></div>
  <form class="card grid lw-form" id="lwForm" autocomplete="off">
    <label for="lwPlace">Location</label>
    <div class="lw-row">
      <div class="lw-place">
        <input id="lwPlace" required maxlength="200" placeholder="e.g. Sulur bus stand near Pharmacy" value="${esc(st.text || '')}"
          role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="lwSug">
        <ul class="lw-sug" id="lwSug" role="listbox" hidden></ul></div>
      <button type="submit" class="btn primary nm-go" id="lwGo"><svg class="ic"><use href="#i-search"/></svg>Search</button>
    </div>
  </form>
  <div id="lwMap"></div>
  <div id="nmRes"></div>`;
  const go = $('#lwGo');
  // Map panel: "Plan map" = our results as pins (Add to Plan / Add to trip / Round trip);
  // "Google Maps" = Google's own map for the same search (view only, no API key needed)
  const showMap = q => {
    st.mapQ = q;
    const tab = st.mapTab || 'plan';
    $('#lwMap').innerHTML = `<div class="card lw-map">
      <div class="lw-map-head">
        <div class="lw-tabs" role="tablist">
          <button type="button" role="tab" data-tab="plan" aria-selected="${tab === 'plan'}">Plan map</button>
          <button type="button" role="tab" data-tab="google" aria-selected="${tab === 'google'}">Google Maps</button></div>
        <span class="muted lw-q">${esc(q)}</span>
        <button type="button" class="btn sm primary" id="lwTrip"><svg class="ic"><use href="#i-route"/></svg>Round trip</button>
        <a class="btn sm" href="https://www.google.com/maps/search/${encodeURIComponent(q)}" target="_blank" rel="noopener">Open in Google Maps</a></div>
      <div class="lw-trip" id="lwTripBox" hidden></div>
      <div class="lw-canvas" id="lwCanvas" ${tab === 'plan' ? '' : 'hidden'}><div class="empty">Searching…</div></div>
      <div class="lw-canvas" id="lwGcanvas" hidden></div>
      <iframe id="lwGmap" title="Google Maps: ${esc(q)}" ${tab === 'google' ? '' : 'hidden'} loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen
        src="https://www.google.com/maps?q=${encodeURIComponent(q)}&hl=en&output=embed"></iframe>
      <div class="lw-gplan" id="lwGPlan" ${tab === 'google' ? '' : 'hidden'}></div></div>`;
    $$('[data-tab]', $('#lwMap')).forEach(b => b.onclick = () => {
      st.mapTab = b.dataset.tab;
      $$('[data-tab]', $('#lwMap')).forEach(x => x.setAttribute('aria-selected', String(x === b)));
      showTab();
    });
    const showTab = () => {
      const g = st.mapTab === 'google', live = g && !!GT?.el?.isConnected;
      $('#lwCanvas').hidden = g; $('#lwGcanvas').hidden = !live; $('#lwGmap').hidden = $('#lwGPlan').hidden = !g || live;
      if (!g) areaMapRefit(); else { drawGPlan(); drawGoogleTab(); }
    };
    st.showTab = showTab;
    $('#lwTrip').onclick = () => { $('[data-tab="plan"]', $('#lwMap')).click(); buildTrip(); };
  };
  if (st.mapQ) { showMap(st.mapQ); if (st.data) { drawAreaMap(); st.showTab(); } }
  // "View on map" on a result card -> open that pin on the Plan map instead of a new tab
  $('#nmRes').addEventListener('click', e => {
    const a = e.target.closest('[data-ll]'); if (!a || !$('#lwCanvas')) return;
    e.preventDefault();
    const p = st.data?.places.find(x => `${x.lat},${x.lng}` === a.dataset.ll); if (!p) return;
    if (st.mapTab === 'google') $('[data-tab="plan"]', $('#lwMap')).click();
    areaMapFocus(p);
    $('#lwMap').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // Location suggestions while typing (like Google Maps)
  const placeIn = $('#lwPlace'), sugBox = $('#lwSug');
  let sugs = [], active = -1, timer = 0, seq = 0;
  // one box like Google Maps: "Sulur bus stand near Pharmacy", "Pharmacy near Sulur", "Apollo in Attur" → place + what to look for
  const KIND_WORDS = /\b(pharma\w*|medicals?|chemists?|drugs?|labs?|laborator\w*|diagnos\w*|scans?|clinics?|hospitals?|doctors?|dent\w*|shops?|stores?|hotels?|restaurants?|banks?|atms?|schools?|colleges?|petrol|bunks?)\b/i;
  const isKind = w => KIND_WORDS.test(w) || (st.cats || []).some(c => normName(w).includes(normName(c.name).replace(/s$/, '')));
  const parse = text => {
    const t = text.replace(/\s+/g, ' ').trim();
    let m = t.match(/^(.+?)\s+(?:in|at)\s+(.+)$/i);   // "Apollo in Attur" — always <what> in <place>
    if (m) return { place: m[2], keyword: m[1] };
    m = t.match(/^(.+?)\s+(?:near\s*by|nearby|near|around)\s+(.+)$/i);
    if (!m) return { place: t, keyword: '' };
    // "<place> near <kind>" (Sulur bus stand near Pharmacy) unless only the first part is a kind (Pharmacy near Sulur)
    return isKind(m[1]) && !isKind(m[2]) ? { place: m[2], keyword: m[1] } : { place: m[1], keyword: m[2] };
  };
  const closeSug = () => { sugBox.hidden = true; placeIn.setAttribute('aria-expanded', 'false'); active = -1; };
  const drawSug = () => {
    if (!sugs.length) return closeSug();
    sugBox.innerHTML = sugs.map((g, i) => `<li role="option" id="lwSug${i}" data-i="${i}" class="${i === active ? 'on' : ''}" aria-selected="${i === active}">
      <svg class="ic"><use href="#i-pin"/></svg><span><b>${esc(g.name)}</b> <span class="muted">${esc(g.detail)}</span></span></li>`).join('');
    sugBox.hidden = false; placeIn.setAttribute('aria-expanded', 'true');
    placeIn.setAttribute('aria-activedescendant', active >= 0 ? `lwSug${active}` : '');
  };
  const pickSug = i => {
    const g = sugs[i]; if (!g) return;
    const { keyword } = parse(placeIn.value);
    st.place = [g.name, g.detail].filter(Boolean).join(', ');
    placeIn.value = keyword ? `${st.place} near ${keyword}` : st.place;
    st.pick = { lat: g.lat, lng: g.lng, text: st.place };
    sugs = []; closeSug();
  };
  placeIn.oninput = () => {
    clearTimeout(timer); st.pick = null;
    const { place } = parse(placeIn.value);
    if (place.length < 3) { sugs = []; return closeSug(); }
    timer = setTimeout(async () => {
      const my = ++seq;
      try { const r = await api('GET', `/api/places/suggest?q=${encodeURIComponent(place)}`); if (my !== seq) return; sugs = r; active = -1; drawSug(); }
      catch { if (my === seq) { sugs = []; closeSug(); } }
    }, 300);
  };
  placeIn.onkeydown = e => {
    if (sugBox.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + sugs.length) % sugs.length; drawSug(); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pickSug(active); }
    else if (e.key === 'Escape') closeSug();
  };
  sugBox.onmousedown = e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pickSug(Number(li.dataset.i)); } };
  placeIn.onblur = () => setTimeout(closeSug, 150);

  api('GET', '/api/customers').then(cs => { st.saved = new Set(cs.map(c => normName(c.name))); if (st.data) drawNear(st); }).catch(() => {});
  loadPlanRows(st).then(() => { if (st.data) { drawNear(st); drawGPlan(); } }).catch(() => {});

  // no category / distance on this screen: all categories (or only the Search word when one is typed), up to AREA_ANY_KM
  $('#lwForm').onsubmit = async e => {
    e.preventDefault();
    closeSug(); clearTimeout(timer); seq++;
    st.text = placeIn.value.trim();
    ({ place: st.place, keyword: st.keyword } = parse(st.text));
    if (!st.place) return toast('Enter a location', true);
    const at = st.pick && st.pick.text === st.place ? { lat: st.pick.lat, lng: st.pick.lng } : { place: st.place };
    AM = null; showMap(st.keyword ? `${st.keyword} near ${st.place}` : st.place);
    go.disabled = true; go.lastChild.textContent = 'Searching…';
    $('#nmRes').innerHTML = `<div class="card empty">Searching ${st.keyword ? `“${esc(st.keyword)}” ` : ''}around ${esc(st.place)}…</div>`;
    try {
      st.data = await api('POST', '/api/nearby', { ...at, keyword: st.keyword || null, categoryIds: [], radiusKm: AREA_ANY_KM });
      st.searchedLabel = st.keyword ? `“${st.keyword}”` : 'places';
      st.filter = ''; st.sel = new Set(); st.trip = []; st.gPick = ''; GT = null; drawNear(st); drawAreaMap(); st.showTab?.();
    } catch (err) {
      $('#nmRes').innerHTML = ''; toast(err.message, true); drawGPlan(err.message);
      if ($('#lwCanvas')) $('#lwCanvas').innerHTML = `<div class="empty">${esc(err.message)}</div>`;
    }
    finally { go.disabled = false; go.lastChild.textContent = 'Search'; }
  };
  st.onChange = () => areaMapPins();
  if (st.data) drawNear(st);
}

// ---------- Location wise map: Google map when the browser key works here, else the free OpenStreetMap map
let AM = null;   // map adapter: same calls for Google and OpenStreetMap
const tripOf = st => (st.trip || []).map(id => st.data.places.find(p => p.id === id)).filter(Boolean);
const pinHtml = (txt, bg, big) => {
  const s = big ? 30 : 24;
  return `<div style="background:${bg};color:#fff;width:${s}px;height:${s}px;border-radius:50%;display:grid;place-items:center;font:700 ${big ? 13 : 11}px system-ui;border:${big ? 3 : 2}px solid ${big ? '#111827' : '#fff'};box-shadow:0 1px 4px rgba(0,0,0,.45);cursor:pointer">${txt}</div>`;
};
async function drawAreaMap(forceFree) {
  const st = areaState, box = $('#lwCanvas'); if (!st?.data || !box) return;
  box.innerHTML = '';
  const el = document.createElement('div'); el.className = 'lw-canvas-map'; box.appendChild(el);
  const c = st.data.center;
  if (CFG.mapsBrowserKey && !googleFailed && !forceFree) {
    try {
      await loadMaps();
      const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
      const map = new google.maps.Map(el, { center: c, zoom: 14, mapId: CFG.mapId || 'DEMO_MAP_ID', gestureHandling: 'greedy', streetViewControl: false, mapTypeControl: true, fullscreenControl: true });
      const info = new google.maps.InfoWindow();
      AM = {
        kind: 'google', map, markers: {}, line: null,
        marker(pos, html, title, onClick, z) {
          const d = document.createElement('div'); d.innerHTML = html;
          const m = new AdvancedMarkerElement({ map, position: { lat: pos.lat, lng: pos.lng }, content: d.firstElementChild, title, zIndex: z || 1 });
          if (onClick) m.addListener('click', onClick);
          return { remove: () => { m.map = null; }, m };
        },
        popup(h, node) { info.setContent(node); info.open({ map, anchor: h.m }); },
        closePopup() { info.close(); },
        path(pts) {
          if (this.line) this.line.setMap(null);
          this.line = pts ? new google.maps.Polyline({ path: pts.map(p => ({ lat: p.lat, lng: p.lng })), map, strokeColor: '#1d6fb8', strokeOpacity: .9, strokeWeight: 4 }) : null;
        },
        fit(pts) {
          if (pts.length < 2) { map.setCenter(pts[0] || c); map.setZoom(15); return; }
          const b = new google.maps.LatLngBounds(); pts.forEach(p => b.extend({ lat: p.lat, lng: p.lng })); map.fitBounds(b, 50);
        },
        focus(p) { map.panTo({ lat: p.lat, lng: p.lng }); map.setZoom(17); },
      };
      areaMapPins(true);
      return;
    } catch { /* fall through to the free map */ }
  }
  try { await loadLeaflet(); } catch (e) { box.innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (!el.isConnected) return;
  const map = L.map(el);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  map.setView([c.lat, c.lng], 14);
  AM = {
    kind: 'osm', map, markers: {}, line: null,
    marker(pos, html, title, onClick, z) {
      const m = L.marker([pos.lat, pos.lng], { title, zIndexOffset: (z || 1) * 100,
        icon: L.divIcon({ className: '', html, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] }) }).addTo(map);
      if (onClick) m.on('click', onClick);
      return { remove: () => m.remove(), m };
    },
    popup(h, node) { L.popup({ maxWidth: 290 }).setLatLng(h.m.getLatLng()).setContent(node).openOn(map); },
    closePopup() { map.closePopup(); },
    path(pts) {
      if (this.line) this.line.remove();
      this.line = pts ? L.polyline(pts.map(p => [p.lat, p.lng]), { color: '#1d6fb8', weight: 4, opacity: .9, dashArray: '8 6' }).addTo(map) : null;
    },
    fit(pts) {
      if (pts.length < 2) { const p = pts[0] || c; map.setView([p.lat, p.lng], 15); return; }
      map.fitBounds(pts.map(p => [p.lat, p.lng]), { padding: [40, 40] });
    },
    focus(p) { map.setView([p.lat, p.lng], 17); },
  };
  setTimeout(() => map.invalidateSize(), 50);
  areaMapPins(true);
}
// draw / redraw every pin (at most 80): start point, places (category colour, green = planned), trip stops numbered in visiting order
function areaMapPins(fit) {
  const st = areaState; if (!AM || !st?.data || !$('#lwCanvas')) return;
  Object.values(AM.markers).forEach(h => h.remove()); AM.markers = {};
  const c = st.data.center, trip = tripOf(st);
  AM.markers.__start = AM.marker(c, pinHtml('A', '#111827', true), `Start: ${st.place}`, null, 99);
  st.data.places.forEach((p, i) => {
    const t = trip.indexOf(p);
    const bg = t >= 0 ? '#1d6fb8' : isPlanned(p, st) ? '#16a34a' : catColor(p.category);
    AM.markers[p.id] = AM.marker(p, pinHtml(t >= 0 ? t + 1 : i + 1, bg, t >= 0 || st.sel?.has(p.id)), p.name, () => areaMapPopup(p), t >= 0 ? 50 : 2);
  });
  AM.path(trip.length ? [c, ...trip, c] : null);
  const tb = $('#lwTrip'); if (tb) tb.lastChild.textContent = trip.length ? `Round trip (${trip.length})` : 'Round trip';
  if (fit) AM.fit([c, ...st.data.places]);
  drawTripBox();
}
// Google Maps tab: Google's card can't be changed, so pick the place you clicked here and plan it
function drawGPlan(error) {
  const st = areaState, box = $('#lwGPlan'); if (!st || !box || box.hidden) return;
  if (!st.data) { box.innerHTML = `<div class="muted">${esc(error || 'Searching…')}</div>`; return; }
  const ps = [...st.data.places].sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));
  if (!ps.length) { box.innerHTML = '<div class="muted">No places found to plan.</div>'; return; }
  const p = ps.find(x => x.id === st.gPick);
  box.innerHTML = `<label for="lwGPick"><b>Plan a place from this map</b> <span class="muted">Pick the place you clicked on the Google map</span></label>
    <select id="lwGPick"><option value="">Choose a place…</option>${ps.map(x => `<option value="${esc(x.id)}" ${x.id === st.gPick ? 'selected' : ''}>${isPlanned(x, st) ? '✓ ' : ''}${esc(x.name)} · ${km(x.distanceM)}${x.address ? ` · ${esc(x.address.slice(0, 60))}` : ''}</option>`).join('')}</select>
    <div id="lwGPlanForm"></div>`;
  $('#lwGPick').onchange = e => { st.gPick = e.target.value; drawGPlan(); };
  if (p) {
    const info = document.createElement('div'); info.className = 'lw-gplan-info';
    info.innerHTML = `<b>${esc(p.name)}</b> <span class="muted">${esc(p.categoryName)} · ${km(p.distanceM)} from start${p.rating ? ` · ★ ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (${p.ratingCount})` : ''}` : ''}</span>
      <div class="muted">${esc(p.address || 'Address not listed')}</div>`;
    $('#lwGPlanForm').append(info, planDetailsForm(p, st, () => { st.redraw?.(); areaMapPins(); gTabPins(); drawGPlan(); }));
  }
}
function areaMapRefit() { if (AM?.kind === 'osm') setTimeout(() => AM.map.invalidateSize(), 30); }
function areaMapFocus(p) { if (!AM) return; AM.focus(p); areaMapPopup(p); }
// pop-up card for one place: details, trip / directions, and the Plan details form.
// opts.trip = show "Add to trip" (search results only); opts.refresh() redraws whichever map shows it
function placeCard(p, st, opts = {}) {
  const inTrip = (st.trip || []).includes(p.id);
  const node = document.createElement('div'); node.className = 'lw-pop';
  const meta = [p.categoryName, p.distanceM != null ? `${km(p.distanceM)} from start` : '',
    p.rating ? `★ ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (${p.ratingCount})` : ''}` : ''].filter(Boolean).join(' · ');
  node.innerHTML = `<b class="lw-pop-name">${esc(p.name)}</b>
    ${meta ? `<div class="muted">${esc(meta)}</div>` : ''}
    <div class="lw-pop-addr">${esc(p.address) || '<span class="muted">Address not listed</span>'}</div>
    ${p.phone ? `<div><a href="tel:${esc(p.phone.replace(/\s+/g, ''))}">${esc(p.phone)}</a></div>` : ''}
    <div class="lw-pop-acts">
      ${opts.trip ? `<button type="button" class="btn sm" data-a="trip">${inTrip ? 'Remove from trip' : '+ Add to trip'}</button>` : ''}
      <a class="btn sm" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}" target="_blank" rel="noopener">Directions</a></div>`;
  node.appendChild(planDetailsForm(p, st, () => { st.redraw?.(); areaMapPins(); gTabPins(); drawGPlan(); opts.refresh?.(); }));
  node.onclick = e => {
    const b = e.target.closest('[data-a="trip"]'); if (!b) return;
    st.trip = inTrip ? st.trip.filter(id => id !== p.id) : [...(st.trip || []), p.id];
    st.trip = orderTrip(st.data.center, tripOf(st)).map(x => x.id);
    areaMapPins(); gTabPins(); opts.refresh?.();
  };
  return node;
}
function areaMapPopup(p) {
  const st = areaState, h = AM?.markers[p.id]; if (!h) return;
  const node = placeCard(p, st, { trip: true, refresh: () => areaMapPopup(p) });
  // keep map drags / wheel from stealing clicks and typing inside the form (Leaflet)
  if (AM.kind === 'osm') { L.DomEvent.disableClickPropagation(node); L.DomEvent.disableScrollPropagation(node); }
  AM.popup(h, node);
}

// ---------- Google Maps tab: a real Google map (when the browser key works here) with the search results as pins.
// Clicking a pin, or any shop / clinic Google shows on the map, opens the same card with Plan details.
// Without a working key the tab falls back to Google's embedded map + the "Plan a place from this map" panel.
let GT = null;
async function drawGoogleTab() {
  const st = areaState, box = $('#lwGcanvas'); if (!st?.data || !box) return;
  if (!CFG.mapsBrowserKey || googleFailed) return gTabFallback();
  if (GT?.el?.isConnected && GT.data === st.data) return;
  box.innerHTML = ''; box.hidden = st.mapTab !== 'google';
  const el = document.createElement('div'); el.className = 'lw-canvas-map'; box.appendChild(el);
  try {
    await loadMaps();
    const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
    if (!el.isConnected || googleFailed) return;
    const c = st.data.center;
    const map = new google.maps.Map(el, { center: c, zoom: 14, mapId: CFG.mapId || 'DEMO_MAP_ID', gestureHandling: 'greedy',
      clickableIcons: true, streetViewControl: false, mapTypeControl: true, fullscreenControl: true });
    const info = new google.maps.InfoWindow();
    GT = { el, map, info, data: st.data, markers: {}, AdvancedMarkerElement };
    const open = (p, anchor) => {
      const node = placeCard(p, st, { trip: st.data.places.includes(p), refresh: () => open(p, anchor) });
      info.setContent(node);
      if (anchor) info.open({ map, anchor }); else { info.setPosition({ lat: p.lat, lng: p.lng }); info.open({ map }); }
    };
    GT.open = open;
    // Google's own place icons: show our card instead of Google's
    map.addListener('click', async e => {
      if (!e.placeId) return;
      e.stop();
      const mine = st.data.places.find(x => x.id === e.placeId);
      if (mine) return open(mine, GT.markers[mine.id]);
      const at = e.latLng ? { lat: e.latLng.lat(), lng: e.latLng.lng() } : c;
      info.setContent('<div class="lw-pop muted">Loading…</div>'); info.setPosition(at); info.open({ map });
      try { open(await googlePlace(e.placeId, st)); }
      catch {
        const node = document.createElement('div'); node.className = 'lw-pop';
        node.innerHTML = `<span class="muted">Couldn't load this place's details.</span>
          <a class="btn sm" href="https://www.google.com/maps/search/?api=1&query=${at.lat},${at.lng}&query_place_id=${encodeURIComponent(e.placeId)}" target="_blank" rel="noopener">Open in Google Maps</a>`;
        info.setContent(node);
      }
    });
    gTabPins(true);
    st.showTab?.();
  } catch { gTabFallback(); }
}
// a place Google shows on the map (not one of our results) -> the same shape as a search result
async function googlePlace(placeId, st) {
  const { Place } = await google.maps.importLibrary('places');
  const pl = new Place({ id: placeId });
  await pl.fetchFields({ fields: ['displayName', 'formattedAddress', 'location', 'nationalPhoneNumber', 'rating', 'userRatingCount', 'googleMapsURI', 'primaryTypeDisplayName'] });
  const lat = pl.location.lat(), lng = pl.location.lng();
  return { id: placeId, name: pl.displayName || 'Place', categoryName: pl.primaryTypeDisplayName || '', address: pl.formattedAddress || '',
    phone: pl.nationalPhoneNumber || '', lat, lng, rating: pl.rating, ratingCount: pl.userRatingCount, mapsUrl: pl.googleMapsURI,
    distanceM: geoDist(st.data.center, { lat, lng }) };
}
function gTabPins(fit) {
  const st = areaState; if (!GT?.el?.isConnected || !st?.data || GT.data !== st.data) return;
  Object.values(GT.markers).forEach(m => { m.map = null; }); GT.markers = {};
  const trip = tripOf(st), mk = (pos, html, title, z) => {
    const d = document.createElement('div'); d.innerHTML = html;
    return new GT.AdvancedMarkerElement({ map: GT.map, position: { lat: pos.lat, lng: pos.lng }, content: d.firstElementChild, title, zIndex: z });
  };
  GT.markers.__start = mk(st.data.center, pinHtml('A', '#111827', true), `Start: ${st.place}`, 99);
  st.data.places.forEach((p, i) => {
    const t = trip.indexOf(p);
    const m = mk(p, pinHtml(t >= 0 ? t + 1 : i + 1, t >= 0 ? '#1d6fb8' : isPlanned(p, st) ? '#16a34a' : catColor(p.category), t >= 0), p.name, t >= 0 ? 50 : 2);
    m.addListener('click', () => GT.open(p, m));
    GT.markers[p.id] = m;
  });
  if (fit) {
    const pts = [st.data.center, ...st.data.places];
    if (pts.length < 2) { GT.map.setCenter(st.data.center); GT.map.setZoom(15); }
    else { const b = new google.maps.LatLngBounds(); pts.forEach(p => b.extend({ lat: p.lat, lng: p.lng })); GT.map.fitBounds(b, 50); }
  }
}
function gTabFallback() {
  GT = null;
  const box = $('#lwGcanvas'); if (box) { box.innerHTML = ''; box.hidden = true; }
  if (areaState?.mapTab === 'google') { if ($('#lwGmap')) $('#lwGmap').hidden = false; if ($('#lwGPlan')) $('#lwGPlan').hidden = false; drawGPlan(); }
}
async function addToPlan(st, items, extra = {}) {
  const r = await api('POST', '/api/plan/bulk', {
    planDate: extra.planDate || st.planDate || null,
    items: items.map(p => ({ placeId: p.id, name: p.name, category: p.categoryName, address: p.address, phone: p.phone,
      lat: p.lat, lng: p.lng, mapsUrl: p.mapsUrl, rating: p.rating, ratingCount: p.ratingCount, notes: extra.notes || null })),
  });
  st.planned ||= new Set(); items.forEach(p => { st.planned.add(p.id); st.planned.add(planKey(p)); st.sel?.delete(p.id); });
  toast(r.added ? `${r.added} added to Plan to Visit${r.skipped ? ` · ${r.skipped} already there` : ''}` : 'Already in Plan to Visit');
  await loadPlanRows(st).catch(() => {});
  return r;
}
// Plan to Visit rows by place id and by name+address, so a map place can show its plan details
async function loadPlanRows(st) {
  const ps = await api('GET', '/api/plan');
  st.planned = new Set(ps.flatMap(p => [p.placeId, planKey(p)]).filter(Boolean));
  st.planRows = new Map();
  ps.forEach(r => { if (r.placeId) st.planRows.set(r.placeId, r); st.planRows.set(planKey(r), r); });
  return ps;
}
const planRowOf = (p, st) => st.planRows?.get(p.id) || st.planRows?.get(planKey(p)) || null;
// Plan details for one place: visit date + notes to add it, or status / date / notes when it is already planned.
// Used in the Plan map pop-up and in the panel under the Google map. onDone() runs after a save.
function planDetailsForm(p, st, onDone) {
  const r = planRowOf(p, st), planned = isPlanned(p, st);
  const node = document.createElement('form'); node.className = 'lw-plan'; node.autocomplete = 'off';
  const uid = `lwp${Math.random().toString(36).slice(2, 8)}`;
  const dateVal = r ? (r.planDate || '').slice(0, 10) : (st.planDate || '');
  node.innerHTML = `
    <div class="lw-plan-head"><b>Plan details</b>${r ? `<span class="chip ${r.status === 'Visited' ? 'ok' : r.status === 'Skipped' ? '' : 'warn'}">${esc(r.status)}</span>`
      : planned ? '<span class="nm-saved nm-planned">✓ Planned</span>' : ''}</div>
    <div class="lw-plan-row">
      <label for="${uid}d">Visit date</label><input type="date" id="${uid}d" name="d" value="${esc(dateVal)}">
      ${r ? `<label for="${uid}s">Status</label><select id="${uid}s" name="s">${PLAN_STATUSES.map(s => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
    </div>
    <label for="${uid}n">Notes</label>
    <textarea id="${uid}n" name="n" rows="2" maxlength="2000" placeholder="Who to meet, what to bring…">${esc(r?.notes || '')}</textarea>
    <div class="lw-pop-acts">
      ${planned && !r ? '<span class="muted">Already in Plan to Visit</span>'
        : `<button type="submit" class="btn sm primary"><svg class="ic"><use href="#i-cal"/></svg>${r ? 'Save plan' : 'Add to Plan'}</button>`}
      ${planned ? '<a class="btn sm" href="#/plan">Open plan</a>' : ''}</div>`;
  node.onsubmit = async e => {
    e.preventDefault();
    const b = node.querySelector('[type=submit]'); if (!b) return;
    const d = node.elements.d.value, n = node.elements.n.value.trim();
    b.disabled = true;
    try {
      if (r) {
        await api('PATCH', `/api/plan/${r.id}`, { status: node.elements.s.value, notes: n, ...(d ? { planDate: d } : { clearPlanDate: true }) });
        await loadPlanRows(st); toast('Plan saved');
      } else await addToPlan(st, [p], { planDate: d || null, notes: n });
      onDone?.();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  };
  return node;
}
const PLAN_STATUSES = ['Planned', 'Visited', 'Skipped'];
// round trip: from the start, always go to the nearest stop not visited yet, then back to the start
function orderTrip(start, stops) {
  const left = [...stops], out = []; let at = start;
  while (left.length) {
    let bi = 0; left.forEach((p, i) => { if (geoDist(at, p) < geoDist(at, left[bi])) bi = i; });
    at = left.splice(bi, 1)[0]; out.push(at);
  }
  return out;
}
function buildTrip() {
  const st = areaState; if (!st?.data) return toast('Search first', true);
  if (!(st.trip || []).length) {
    const ticked = st.data.places.filter(p => st.sel?.has(p.id));
    if (!ticked.length) { drawTripBox(true); return; }
    st.trip = orderTrip(st.data.center, ticked).map(p => p.id);
  }
  areaMapPins(); if (AM) AM.fit([st.data.center, ...tripOf(st)]);
  $('#lwTripBox')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function drawTripBox(hint) {
  const st = areaState, box = $('#lwTripBox'); if (!box) return;
  const trip = tripOf(st);
  if (!trip.length) {
    box.hidden = !hint;
    box.innerHTML = hint ? '<span class="muted">Add stops first: click a pin and choose “+ Add to trip”, or tick places in the list below, then press Round trip.</span>' : '';
    return;
  }
  const c = st.data.center, legs = []; let at = c;
  trip.forEach(p => { legs.push(geoDist(at, p)); at = p; }); legs.push(geoDist(at, c));
  const total = legs.reduce((a, b) => a + b, 0);
  const ll = p => `${p.lat},${p.lng}`, shown = trip.slice(0, 9);
  const gUrl = `https://www.google.com/maps/dir/?api=1&origin=${ll(c)}&destination=${ll(c)}&travelmode=driving&waypoints=${encodeURIComponent(shown.map(ll).join('|'))}`;
  const notPlanned = trip.filter(p => !isPlanned(p, st));
  box.hidden = false;
  box.innerHTML = `<div class="lw-trip-head"><b>Round trip · ${trip.length} stop${trip.length === 1 ? '' : 's'} · about ${km(total)}</b>
      <span class="muted">straight-line distance, nearest stop first, back to the start</span></div>
    <ol class="lw-trip-list"><li class="lw-trip-a"><b>A</b> Start: ${esc(st.place)}</li>
      ${trip.map((p, i) => `<li><b>${i + 1}</b> ${esc(p.name)} <span class="muted">+${km(legs[i])}</span>${isPlanned(p, st) ? ' <span class="nm-saved nm-planned">✓ Planned</span>' : ''}
        <button type="button" class="lw-x" data-rm="${esc(p.id)}" aria-label="Remove ${esc(p.name)} from trip">×</button></li>`).join('')}
      <li class="lw-trip-a"><b>A</b> Back to start <span class="muted">+${km(legs[legs.length - 1])}</span></li></ol>
    ${trip.length > 9 ? '<p class="muted">Google Maps directions take up to 9 stops at a time, so the link opens the first 9.</p>' : ''}
    <div class="lw-trip-acts">
      <a class="btn sm primary" href="${gUrl}" target="_blank" rel="noopener"><svg class="ic"><use href="#i-route"/></svg>Start trip in Google Maps</a>
      <label class="nm-date">Visit on<input type="date" id="lwTripDate" value="${esc(st.planDate || '')}"></label>
      <button type="button" class="btn sm" id="lwTripPlan" ${notPlanned.length ? '' : 'disabled'}><svg class="ic"><use href="#i-cal"/></svg>Add ${notPlanned.length || ''} to Plan to Visit</button>
      <button type="button" class="btn sm" id="lwTripClear">Clear trip</button></div>`;
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { st.trip = st.trip.filter(id => id !== b.dataset.rm); areaMapPins(); });
  $('#lwTripDate').onchange = e => { st.planDate = e.target.value; const d = $('#nmPlanDate'); if (d) d.value = st.planDate; };
  $('#lwTripPlan').onclick = async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await addToPlan(st, notPlanned); st.redraw?.(); areaMapPins(); } catch (err) { toast(err.message, true); b.disabled = false; }
  };
  $('#lwTripClear').onclick = () => { st.trip = []; AM?.closePopup(); areaMapPins(); };
}

// ------------------------------------------------------------ plan to visit (places saved from Near Me)
// straight-line distance in metres between two {lat, lng}
function geoDist(a, b) {
  const R = 6371000, rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function getLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser cannot share your location.'));
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => reject(new Error(e.code === 1 ? 'Location access was denied. Allow location for this site in your browser settings, then try again.'
        : e.code === 3 ? 'Getting your location took too long. Move to an open area and try again.'
        : 'Your location is not available right now. Turn on GPS / location services and try again.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  });
}
let visitPrefill = null;   // set by "Log visit" so the new-visit form opens pre-filled
const PLAN_ST = ['Planned', 'Visited', 'Skipped'];
// distance groups on Plan to Visit: [up to km, label]
const PV_BANDS = [[1, 'Within 1 km'], [3, '1 – 3 km'], [5, '3 – 5 km'], [10, '5 – 10 km'], [20, '10 – 20 km'], [Infinity, 'Over 20 km']];
const planState = { status: 'Planned', q: '', sel: new Set() };
async function planView() {
  title('Plan to Visit');
  const st = planState;
  let list = await api('GET', '/api/plan');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Plan to Visit</h2><a class="btn" href="#/near"><svg class="ic"><use href="#i-locate"/></svg>Add from Near Me</a></div>
    <div class="pv-tabs" id="pvTabs" role="tablist"></div>
    <div class="card nm-loc pv-loc"><button type="button" class="btn" id="pvLocate"><svg class="ic"><use href="#i-locate"/></svg>Get current location</button>
      <div class="nm-loc-txt" id="pvLocTxt"></div></div>
    <div class="toolbar pv-tools"><input id="pvQ" class="grow" placeholder="Filter by name, area or category…" value="${esc(st.q)}">
      <div class="pv-mode" role="group" aria-label="View"><button type="button" data-mode="list">List</button><button type="button" data-mode="cards">Cards</button></div></div>
    <div class="nm-bulk" id="pvBulk"></div>
    <div id="pvList"></div>`;
  try { st.mode ||= localStorage.getItem('pvMode') || 'list'; } catch { st.mode ||= 'list'; }
  const drawMode = () => $$('[data-mode]').forEach(b => { b.classList.toggle('on', b.dataset.mode === st.mode); b.setAttribute('aria-pressed', b.dataset.mode === st.mode); });
  $$('[data-mode]').forEach(b => b.onclick = () => { st.mode = b.dataset.mode; try { localStorage.setItem('pvMode', st.mode); } catch { /* ignore */ } drawMode(); draw(); });
  drawMode();
  const today = CFG.today || isoToday();
  // current location: shared with Near Me, so a location found there is reused here
  st.loc ||= nearState?.loc || null;
  const from = () => st.loc ? `&origin=${st.loc.lat},${st.loc.lng}` : '';
  const distOf = p => st.loc && p.lat != null ? geoDist(st.loc, p) : null;
  const dir = p => `https://www.google.com/maps/dir/?api=1${from()}&destination=${p.lat != null ? `${p.lat},${p.lng}` : encodeURIComponent(`${p.name} ${p.address || ''}`)}`;
  const showLoc = () => {
    const t = $('#pvLocTxt'), rough = st.loc && st.loc.acc > 1000;
    t.className = 'nm-loc-txt' + (st.loc ? (rough ? ' warn' : ' ok') : '');
    t.textContent = !st.loc ? 'Get your location to see how far each place is and sort nearest first.'
      : rough ? `Approximate location only (±${km(st.loc.acc)}). Distances may be off; use your phone with GPS on for accurate results.`
      : `Location found: ${st.loc.lat.toFixed(5)}, ${st.loc.lng.toFixed(5)} (±${Math.round(st.loc.acc)} m) · grouped by distance, nearest first`;
  };
  showLoc();
  $('#pvLocate').onclick = async () => {
    const b = $('#pvLocate'), t = $('#pvLocTxt'); b.disabled = true; t.className = 'nm-loc-txt'; t.textContent = 'Finding your location…';
    try { st.loc = await getLocation(); if (nearState) nearState.loc = st.loc; showLoc(); draw(); }
    catch (e) { t.className = 'nm-loc-txt err'; t.textContent = e.message; }
    finally { b.disabled = false; }
  };
  const tel = p => esc((p.phone || '').replace(/\s+/g, ''));
  let rows = [];
  const reload = async () => { list = await api('GET', '/api/plan'); st.sel = new Set([...st.sel].filter(id => list.some(p => p.id === id))); draw(); };
  const drawTabs = () => {
    const n = s => list.filter(p => p.status === s).length;
    $('#pvTabs').innerHTML = [...PLAN_ST, 'All'].map(s => `<button type="button" role="tab" class="pv-tab${st.status === s ? ' on' : ''}" data-tab="${s}" aria-selected="${st.status === s}">${s}<span>${s === 'All' ? list.length : n(s)}</span></button>`).join('');
    $$('[data-tab]').forEach(b => b.onclick = () => { st.status = b.dataset.tab; st.sel.clear(); draw(); });
  };
  const drawBulk = () => {
    const n = rows.filter(p => st.sel.has(p.id)).length, all = rows.length > 0 && n === rows.length;
    const mv = s => st.status !== s ? `<button type="button" class="btn sm" data-bulk="${s}" ${n ? '' : 'disabled'}>Mark ${s.toLowerCase()}</button>` : '';
    $('#pvBulk').innerHTML = rows.length ? `<label class="nm-all"><input type="checkbox" id="pvAll" ${all ? 'checked' : ''}>Select all (${rows.length})</label>
      <span class="muted nm-cnt">${n ? `${n} selected` : 'Tick places for bulk actions'}</span>
      <button type="button" class="btn primary sm" id="pvRoute" ${n ? '' : 'disabled'} title="Opens Google Maps with the selected places as stops (up to 10)"><svg class="ic"><use href="#i-route"/></svg>Route</button>
      ${PLAN_ST.map(mv).join('')}
      <button type="button" class="btn sm danger" id="pvDel" ${n ? '' : 'disabled'}>Remove</button>` : '';
    if (!rows.length) return;
    const box = $('#pvAll'); box.indeterminate = n > 0 && !all;
    box.onchange = () => { rows.forEach(p => box.checked ? st.sel.add(p.id) : st.sel.delete(p.id)); draw(); };
    const ids = () => rows.filter(p => st.sel.has(p.id)).map(p => p.id);
    $$('[data-bulk]').forEach(b => b.onclick = async () => {
      try { await api('POST', '/api/plan/bulk-status', { ids: ids(), status: b.dataset.bulk }); toast(`${ids().length} marked ${b.dataset.bulk.toLowerCase()}`); st.sel.clear(); reload(); }
      catch (e) { toast(e.message, true); }
    });
    $('#pvDel').onclick = async () => {
      const k = ids().length;
      if (!await confirmBox(`Remove ${k} place${k === 1 ? '' : 's'} from Plan to Visit?`, 'Remove')) return;
      try { await api('POST', '/api/plan/bulk-delete', { ids: ids() }); toast('Removed'); st.sel.clear(); reload(); } catch (e) { toast(e.message, true); }
    };
    $('#pvRoute').onclick = () => {
      let left = rows.filter(p => st.sel.has(p.id) && p.lat != null);
      if (!left.length) return toast('Selected places have no map location', true);
      // from the current location, always go to the nearest remaining stop next
      const pts = [];
      if (st.loc) { let cur = st.loc; while (left.length && pts.length < 10) { left.sort((a, b) => geoDist(cur, a) - geoDist(cur, b)); cur = left.shift(); pts.push(cur); } }
      else pts.push(...left.slice(0, 10));
      const ll = p => `${p.lat},${p.lng}`, last = pts[pts.length - 1], mid = pts.slice(0, -1);
      window.open(`https://www.google.com/maps/dir/?api=1${from()}&destination=${ll(last)}${mid.length ? `&waypoints=${encodeURIComponent(mid.map(ll).join('|'))}` : ''}&travelmode=driving`, '_blank', 'noopener');
      if (st.sel.size > 10) toast('Google Maps takes up to 10 stops; the first 10 were used');
    };
  };
  const draw = () => {
    drawTabs();
    const q = st.q.toLowerCase();
    rows = list.filter(p => (st.status === 'All' || p.status === st.status) && (!q || `${p.name} ${p.address || ''} ${p.category || ''}`.toLowerCase().includes(q)));
    if (st.loc) rows = rows.map(p => [p, distOf(p) ?? Infinity]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
    // with a location, group into distance bands from where the user is now
    const groups = [];
    if (st.loc) {
      const band = m => m == null ? 'No map location' : PV_BANDS.find(b => m <= b[0] * 1000)[1];
      rows.forEach(p => { const k = band(distOf(p)), g = groups.find(x => x.label === k); g ? g.items.push(p) : groups.push({ label: k, items: [p] }); });
    } else groups.push({ label: '', items: rows });
    const meta = p => {
      const d = p.planDate ? String(p.planDate).slice(0, 10) : '', late = p.status === 'Planned' && d && d < today;
      return { d, m: distOf(p), chip: `<span class="chip ${p.status === 'Visited' ? 'ok' : p.status === 'Skipped' ? '' : late ? 'overdue' : 'warn'}">${esc(p.status)}${d ? ` · ${fmtDate(d)}` : ''}${late ? ' · Overdue' : ''}</span>` };
    };
    const pick = p => `<input type="checkbox" data-pick="${p.id}" ${st.sel.has(p.id) ? 'checked' : ''} aria-label="Select ${esc(p.name)}">`;
    const acts = p => `${p.phone ? `<a class="btn sm" href="tel:${tel(p)}">Call</a>` : ''}
          <a class="btn sm primary" href="${dir(p)}" target="_blank" rel="noopener">Directions</a>
          ${p.status === 'Visited' && p.visitId ? `<a class="btn sm" href="#/visit/${p.visitId}">View visit</a>` : `<button type="button" class="btn sm" data-log="${p.id}">Log visit</button>`}
          ${p.status === 'Planned' ? `<button type="button" class="btn sm" data-st="${p.id}" data-to="Visited">Mark visited</button>`
            : `<button type="button" class="btn sm" data-st="${p.id}" data-to="Planned">Back to planned</button>`}
          <button type="button" class="btn sm danger" data-del="${p.id}">Remove</button>`;
    let n = 0;
    const listRow = p => { const { d, m, chip } = meta(p); n++;
      return `<tr class="pv-item${st.sel.has(p.id) ? ' sel' : ''}">
        <td class="pv-ck">${pick(p)}</td>
        <td data-l="Place"><div class="pv-name"><span class="pv-no">${n}</span><b>${esc(p.name)}</b></div>
          <div class="nm-meta">${p.category ? `<span class="nm-cat" style="--c:${hashColor(p.category)}">${esc(p.category)}</span>` : ''}${p.rating ? `<span>★ ${Number(p.rating).toFixed(1)}</span>` : ''}</div>
          <div class="pv-addr">${esc(p.address) || '<span class="muted">Address not listed</span>'}</div></td>
        <td data-l="Distance" class="pv-dist">${m != null ? km(m) : '<span class="muted">—</span>'}</td>
        <td data-l="Phone">${p.phone ? `<a href="tel:${tel(p)}">${esc(p.phone)}</a>` : '<span class="muted">—</span>'}</td>
        <td data-l="Status">${chip}<input type="date" class="pv-dt" data-date="${p.id}" value="${esc(d)}" aria-label="Visit on"></td>
        <td class="actions"><div class="row-actions">${acts(p)}</div></td></tr>`; };
    const card = p => { const { d, m, chip } = meta(p);
      return `<article class="nm-card pv-item${st.sel.has(p.id) ? ' sel' : ''}">
        <div class="nm-top"><label class="nm-pickbox" title="Select">${pick(p)}</label>
          <div class="nm-main"><b>${esc(p.name)}</b>
          <div class="nm-meta">${p.category ? `<span class="nm-cat" style="--c:${hashColor(p.category)}">${esc(p.category)}</span>` : ''}
            ${m != null ? `<span class="pv-dist">${km(m)} away</span>` : ''}
            ${chip}
            ${p.rating ? `<span>★ ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (${p.ratingCount})` : ''}</span>` : ''}</div></div></div>
        <div class="nm-addr">${esc(p.address) || '<span class="muted">Address not listed</span>'}</div>
        ${p.phone ? `<div class="nm-phone"><a href="tel:${tel(p)}">${esc(p.phone)}</a></div>` : ''}
        <label class="pv-date">Visit on<input type="date" data-date="${p.id}" value="${esc(d)}"></label>
        <div class="nm-acts">${acts(p)}</div>
      </article>`; };
    const head = (g, i) => {
      if (!g.label) return '';
      const on = g.items.filter(p => st.sel.has(p.id)).length;
      return `<div class="pv-ghead"><label><input type="checkbox" data-grp="${i}" ${on && on === g.items.length ? 'checked' : ''} aria-label="Select all in ${esc(g.label)}"><b>${esc(g.label)}</b></label><span class="muted">${g.items.length} place${g.items.length === 1 ? '' : 's'}</span></div>`;
    };
    $('#pvList').innerHTML = rows.length ? groups.map((g, i) => `<section class="pv-group">${head(g, i)}${st.mode === 'list'
        ? `<div class="card table-wrap pv-table" style="padding:0"><table class="list stack"><thead><tr><th class="pv-ck"></th><th>Place</th><th>Distance</th><th>Phone</th><th>Status · Visit on</th><th></th></tr></thead><tbody>${g.items.map(listRow).join('')}</tbody></table></div>`
        : `<div class="nm-list">${g.items.map(card).join('')}</div>`}</section>`).join('')
      : `<div class="card empty">${list.length ? 'No places here.' : 'Nothing planned yet. Open <a href="#/near">Near Me</a>, tick places and choose “Add to Plan to Visit”.'}</div>`;
    const L = $('#pvList'), byId = id => list.find(p => p.id === Number(id));
    $$('[data-pick]', L).forEach(c => c.onchange = () => {
      const id = Number(c.dataset.pick); c.checked ? st.sel.add(id) : st.sel.delete(id);
      c.closest('.pv-item').classList.toggle('sel', c.checked); drawBulk();
      const sec = c.closest('.pv-group'), gb = sec?.querySelector('[data-grp]');
      if (gb) { const g = groups[gb.dataset.grp], on = g.items.filter(p => st.sel.has(p.id)).length; gb.checked = on === g.items.length; gb.indeterminate = on > 0 && on < g.items.length; }
    });
    $$('[data-grp]', L).forEach(gb => {
      const g = groups[gb.dataset.grp], on = g.items.filter(p => st.sel.has(p.id)).length;
      gb.indeterminate = on > 0 && on < g.items.length;
      gb.onchange = () => { g.items.forEach(p => gb.checked ? st.sel.add(p.id) : st.sel.delete(p.id)); draw(); };
    });
    $$('[data-date]', L).forEach(i => i.onchange = async () => {
      try { await api('PATCH', `/api/plan/${i.dataset.date}`, i.value ? { planDate: i.value } : { clearPlanDate: true }); toast('Date saved'); reload(); }
      catch (e) { toast(e.message, true); }
    });
    $$('[data-st]', L).forEach(b => b.onclick = async () => {
      try { await api('PATCH', `/api/plan/${b.dataset.st}`, { status: b.dataset.to }); toast(`Marked ${b.dataset.to.toLowerCase()}`); reload(); }
      catch (e) { toast(e.message, true); }
    });
    $$('[data-del]', L).forEach(b => b.onclick = async () => {
      const p = byId(b.dataset.del);
      if (!await confirmBox(`Remove "${p.name}" from Plan to Visit?`, 'Remove')) return;
      try { await api('POST', '/api/plan/bulk-delete', { ids: [p.id] }); toast('Removed'); reload(); } catch (e) { toast(e.message, true); }
    });
    $$('[data-log]', L).forEach(b => b.onclick = () => {
      const p = byId(b.dataset.log);
      visitPrefill = { planId: p.id, clinicName: p.name, latitude: p.lat, longitude: p.lng, locationText: p.address || '' };
      location.hash = '#/visit/new';
    });
    drawBulk();
  };
  let t;
  $('#pvQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; draw(); }, 150); };
  draw();
}

async function routeView() {
  title('Client Route');
  const st = routeState?.form || { origin: '', destination: '', category: 'all' };
  view.innerHTML = `<div class="card">
    <form class="route-form" id="rf">
      <label class="from">From<input name="origin" required placeholder="Start location" value="${esc(st.origin)}"></label>
      <button type="button" class="btn swap" id="swap" title="Swap locations" aria-label="Swap locations">&#8646;</button>
      <label class="to">To<input name="destination" required placeholder="Destination" value="${esc(st.destination)}"></label>
      <label class="cat">Category<select name="category">
        <option value="all">All categories</option><option value="pharmacy">Pharmacy</option><option value="clinic">Clinic</option><option value="lab">Lab</option></select></label>
      <button class="btn primary go" id="go">&#128269; Search</button>
    </form>
    ${CFG.routeProvider === 'osm' ? '<p class="muted" style="margin:.6rem 0 0;font-size:.82rem">Using free OpenStreetMap data. A search takes about 15 seconds.</p>' : ''}
  </div>
  <div id="rres"></div>`;
  const f = $('#rf'); f.category.value = st.category;
  $('#swap').onclick = () => { const a = f.origin.value; f.origin.value = f.destination.value; f.destination.value = a; };
  f.onsubmit = async e => {
    e.preventDefault();
    const form = { origin: f.origin.value.trim(), destination: f.destination.value.trim(), category: f.category.value };
    const btn = $('#go'); btn.disabled = true; btn.textContent = 'Searching…';
    try {
      const data = await api('POST', '/api/route/search', form);
      routeState = { form, data };
      await drawRoute();
      if (data.warning) toast(data.warning, true);
    } catch (err) { toast(err.message, true); }
    finally { btn.disabled = false; btn.innerHTML = '&#128269; Search'; }
  };
  if (routeState?.data) drawRoute().catch(e => toast(e.message, true));
}
async function drawRoute() {
  const { data, form } = routeState;
  const cats = [...new Set(data.places.map(p => p.category))];
  const gmUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(data.origin)}&destination=${encodeURIComponent(data.destination)}&travelmode=driving`;
  const dur = parseInt(data.duration) || 0;
  $('#rres').innerHTML = `<div class="toolbar" style="margin-top:12px">
      <div class="grow"><b>${km(data.distanceM)}</b> · ${Math.floor(dur / 3600) ? Math.floor(dur / 3600) + ' h ' : ''}${Math.round(dur % 3600 / 60)} min · ${data.places.length} places within 2 km</div>
      <button class="btn" id="full">&#128506; Full route</button>
      <a class="btn" href="${esc(gmUrl)}" target="_blank" rel="noopener">Open in Google Maps</a>
    </div>
    <div class="cat-filters">${cats.map(c => `<label><input type="checkbox" data-cat="${c}" checked><span class="dot" style="background:${CAT[c].color}"></span>${CAT[c].label} (${data.places.filter(p => p.category === c).length})</label>`).join('')}</div>
    <div class="route-layout"><div id="map"></div><div class="biz-list" id="biz"></div></div>`;
  $('#biz').innerHTML = data.places.length ? data.places.map(p => `<div class="biz" data-cat="${p.category}" data-seq="${p.seq}">
      <div class="num" style="background:${CAT[p.category].color}">${p.seq}</div>
      <div><div class="name">${esc(p.name)}</div><div class="addr">${esc(p.address)}</div>
      <div class="dist">${km(p.fromStartM)} from start · ${km(p.offRouteM)} off route · <span style="color:${CAT[p.category].color}">${CAT[p.category].label}</span></div>
      <div class="row-actions"><button class="btn sm" data-show="${p.seq}">Show on map</button>
      <a class="btn sm" target="_blank" rel="noopener" href="${esc(p.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`)}">Open in Google Maps</a></div></div></div>`).join('')
    : '<div class="card empty">No businesses found within 2 km of this route.</div>';

  if (!CFG.mapsBrowserKey || googleFailed) return drawLeaflet(data);
  try { await loadMaps(); }
  catch (e) { $('#map').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const { AdvancedMarkerElement } = await google.maps.importLibrary('marker');
  const map = new google.maps.Map($('#map'), { mapId: CFG.mapId || 'DEMO_MAP_ID', gestureHandling: 'greedy', streetViewControl: false, mapTypeControl: true, fullscreenControl: true });
  const path = google.maps.geometry.encoding.decodePath(data.polyline);
  new google.maps.Polyline({ path, map, strokeColor: '#1d6fb8', strokeOpacity: .9, strokeWeight: 5 });
  const bounds = new google.maps.LatLngBounds(); path.forEach(p => bounds.extend(p));
  const fit = () => map.fitBounds(bounds, 40); fit();
  const pin = (txt, bg, size = 26) => { const d = document.createElement('div'); d.textContent = txt; d.style.cssText = `background:${bg};color:#fff;width:${size}px;height:${size}px;border-radius:50%;display:grid;place-items:center;font:700 12px system-ui;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)`; return d; };
  const info = new google.maps.InfoWindow();
  const ll = o => ({ lat: o.latitude, lng: o.longitude });
  new AdvancedMarkerElement({ map, position: ll(data.start), content: pin('A', '#111827', 32), title: `Start: ${data.origin}`, zIndex: 999 });
  new AdvancedMarkerElement({ map, position: ll(data.end), content: pin('B', '#dc2626', 32), title: `End: ${data.destination}`, zIndex: 999 });
  const markers = {};
  data.places.forEach(p => {
    const m = new AdvancedMarkerElement({ map, position: { lat: p.lat, lng: p.lng }, content: pin(p.seq, CAT[p.category].color), title: `${p.seq}. ${p.name}` });
    m.addListener('click', () => openInfo(p));
    markers[p.seq] = m;
  });
  function openInfo(p) {
    info.setContent(`<div style="max-width:240px"><b>${p.seq}. ${esc(p.name)}</b><br><small>${esc(p.address)}</small><br><small>${km(p.fromStartM)} from start · ${km(p.offRouteM)} off route</small></div>`);
    info.open({ map, anchor: markers[p.seq] });
  }
  $('#full').onclick = () => { info.close(); fit(); };
  $$('[data-show]').forEach(b => b.onclick = () => {
    const p = data.places.find(x => x.seq == b.dataset.show);
    map.panTo({ lat: p.lat, lng: p.lng }); map.setZoom(16); openInfo(p);
    if (window.innerWidth < 1100) $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $$('[data-cat]', $('.cat-filters')).forEach(cb => cb.onchange = () => {
    const on = new Set($$('.cat-filters [data-cat]').filter(x => x.checked).map(x => x.dataset.cat));
    data.places.forEach(p => { markers[p.seq].map = on.has(p.category) ? map : null; });
    $$('.biz').forEach(el => el.hidden = !on.has(el.dataset.cat));
  });
  void form;
}

// If Google rejects the key in this browser (restriction, billing, quota), switch to the free map.
let googleFailed = false;
window.gm_authFailure = () => {
  googleFailed = true;
  if ($('#lwCanvas') && areaState?.data) { drawAreaMap(true); gTabFallback(); }
  const old = $('#map');
  if (old && routeState?.data) {
    const fresh = document.createElement('div'); fresh.id = 'map'; old.replaceWith(fresh);
    drawLeaflet(routeState.data);
    toast('Google map unavailable, showing OpenStreetMap instead');
  }
};

// OpenStreetMap / Leaflet map (used when no Google browser key is configured)
let leafletPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet';
    css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    s.onload = () => res(); s.onerror = () => { leafletPromise = null; rej(new Error('Map failed to load')); };
    document.head.appendChild(s);
  });
  return leafletPromise;
}
function decodePolyline(str) {
  const pts = []; let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const k of [0, 1]) {
      let shift = 0, result = 0, b;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (k === 0) lat += d; else lng += d;
    }
    pts.push([lat / 1e5, lng / 1e5]);
  }
  return pts;
}
async function drawLeaflet(data) {
  try { await loadLeaflet(); } catch (e) { $('#map').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  const map = L.map($('#map'), { zoomControl: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
  const line = L.polyline(decodePolyline(data.polyline), { color: '#1d6fb8', weight: 5, opacity: .9 }).addTo(map);
  const fit = () => map.fitBounds(line.getBounds(), { padding: [30, 30] }); fit();
  const pin = (txt, bg, size = 26) => L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2],
    html: `<div style="background:${bg};color:#fff;width:${size}px;height:${size}px;border-radius:50%;display:grid;place-items:center;font:700 12px system-ui;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">${txt}</div>` });
  L.marker([data.start.latitude, data.start.longitude], { icon: pin('A', '#111827', 32), zIndexOffset: 1000, title: `Start: ${data.origin}` }).addTo(map);
  L.marker([data.end.latitude, data.end.longitude], { icon: pin('B', '#dc2626', 32), zIndexOffset: 1000, title: `End: ${data.destination}` }).addTo(map);
  const markers = {};
  data.places.forEach(p => {
    markers[p.seq] = L.marker([p.lat, p.lng], { icon: pin(p.seq, CAT[p.category].color), title: `${p.seq}. ${p.name}` })
      .bindPopup(`<b>${p.seq}. ${esc(p.name)}</b><br><small>${esc(p.address)}</small><br><small>${km(p.fromStartM)} from start · ${km(p.offRouteM)} off route</small>`)
      .addTo(map);
  });
  $('#full').onclick = () => { map.closePopup(); fit(); };
  $$('[data-show]').forEach(b => b.onclick = () => {
    const p = data.places.find(x => x.seq == b.dataset.show);
    if (window.innerWidth < 1100) $('#map').scrollIntoView({ behavior: 'smooth', block: 'center' });
    map.setView([p.lat, p.lng], 16); markers[p.seq].openPopup();
  });
  $$('[data-cat]', $('.cat-filters')).forEach(cb => cb.onchange = () => {
    const on = new Set($$('.cat-filters [data-cat]').filter(x => x.checked).map(x => x.dataset.cat));
    data.places.forEach(p => { if (on.has(p.category)) markers[p.seq].addTo(map); else markers[p.seq].remove(); });
    $$('.biz').forEach(el => el.hidden = !on.has(el.dataset.cat));
  });
  setTimeout(() => map.invalidateSize(), 200);
}

// ------------------------------------------------------------ visits
function statusChip(v) {
  const cls = CLOSED.includes(v.status) ? (v.status === 'Converted' ? 'ok' : '') : 'warn';
  return `<span class="chip ${cls}">${esc(v.status)}</span>`;
}
async function visits() {
  title('Visits');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Visits</h2><a class="btn primary" href="#/visit/new">+ New visit</a></div>
  <div class="toolbar"><input id="q" class="grow" placeholder="Search clinic, doctor, notes…"><select id="st" style="max-width:190px"><option value="">All statuses</option>${VISIT_STATUSES.map(s => `<option>${s}</option>`).join('')}</select></div>
  <div id="vl" class="visit-grid"></div>`;
  let list = [];
  const draw = () => {
    const st = $('#st').value;
    const rows = list.filter(v => !st || v.status === st);
    $('#vl').innerHTML = rows.length ? rows.map(v => `<div class="visit-card">
      <div class="top"><div><b>${esc(v.clinicName)}</b>${v.doctorName ? `<div class="meta">Dr. ${esc(v.doctorName)}</div>` : ''}</div>${statusChip(v)}</div>
      <div class="meta">Visited ${fmtDate(v.visitDate)}${v.personMet ? ` · Met ${esc(v.personMet)}` : ''}${v.imageCount ? ` · &#128247; ${v.imageCount}` : ''}${v.latitude ? ' · &#128205;' : ''}</div>
      ${v.followUpDate ? `<div><span class="chip ${v.overdue ? 'overdue' : ''}">Follow-up ${fmtDate(v.followUpDate)}${v.overdue ? ' · Overdue' : ''}</span></div>` : ''}
      ${v.notes ? `<div class="meta" style="white-space:pre-line;max-height:4.4em;overflow:hidden">${esc(v.notes)}</div>` : ''}
      <div class="row-actions"><a class="btn sm" href="#/visit/${v.id}">Edit</a><button class="btn sm danger" data-del="${v.id}">Delete</button></div></div>`).join('')
      : '<div class="card empty" style="grid-column:1/-1">No visits found.</div>';
    $$('[data-del]').forEach(b => b.onclick = async () => {
      if (!await confirmBox('Delete this visit? It will be removed from lists and reports.')) return;
      try { await api('DELETE', `/api/visits/${b.dataset.del}`); toast('Visit deleted'); load(); } catch (e) { toast(e.message, true); }
    });
  };
  let t;
  const load = async () => { list = await api('GET', `/api/visits?q=${encodeURIComponent($('#q').value)}`); draw(); };
  $('#q').oninput = () => { clearTimeout(t); t = setTimeout(load, 300); };
  $('#st').onchange = draw;
  await load();
}

function toPoints(text) {
  const parts = String(text)
    .split(/\n+|(?<=[.!?।])\s+|\s*\b(?:next point|new point)\b\s*|\s*(?:அடுத்து|அடுத்த பாயிண்ட்|அடுத்த பாய்ண்ட்)\s*/i)
    .map(s => (s || '').replace(/^\s*(?:[•\-*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  return parts.map(s => `• ${s}`).join('\n');
}

async function visitForm(id) {
  const isNew = !id || id === 'new';
  title(isNew ? 'New visit' : 'Edit visit');
  const [v, clinics] = await Promise.all([
    isNew ? Promise.resolve({ visitDate: CFG.today || isoToday(), status: 'Visited', images: [], ...(visitPrefill || {}) }) : api('GET', `/api/visits/${id}`),
    api('GET', '/api/clinics').catch(() => []),
  ]);
  const planId = isNew ? visitPrefill?.planId : null; visitPrefill = null;
  const pending = []; // File objects to upload after save
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  view.innerHTML = `<div class="toolbar"><a class="btn" href="#/visits">&#8592; Visit list</a><h2 class="grow" style="margin:0">${isNew ? 'New visit' : 'Edit visit'}</h2></div>
  <form id="vf" class="card grid">
    <div class="form-grid">
      <label>Clinic name *<input name="clinicName" required list="clinicList" value="${esc(v.clinicName)}"></label>
      <datalist id="clinicList">${clinics.map(c => `<option value="${esc(c.name)}">`).join('')}</datalist>
      <label>Doctor name<input name="doctorName" value="${esc(v.doctorName)}"></label>
      <label>Visit date *<input type="date" name="visitDate" required value="${esc(String(v.visitDate || '').slice(0, 10))}"></label>
      <label>Follow-up date<input type="date" name="followUpDate" value="${esc(String(v.followUpDate || '').slice(0, 10))}"></label>
      <label>Referral doctor<input name="referralDoctor" value="${esc(v.referralDoctor)}"></label>
      <label>Person met<input name="personMet" value="${esc(v.personMet)}"></label>
      <label>Status<select name="status">${VISIT_STATUSES.map(s => `<option ${s === v.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    </div>
    <div>
      <label>Notes<textarea name="notes" id="notes" rows="6">${esc(v.notes)}</textarea></label>
      <div class="voice-bar">
        <select id="vlang" style="width:auto"><option value="en-IN">English</option><option value="ta-IN">தமிழ் (Tamil)</option></select>
        <button type="button" class="btn sm" id="mic" ${SR ? '' : 'disabled title="Voice input is not supported in this browser (use Chrome)"'}>&#127908; Start voice</button>
        <button type="button" class="btn sm" id="toTa">அ Convert to Tamil</button>
        <button type="button" class="btn sm" id="pts">&#8226; Point form</button>
        <button type="button" class="btn sm" id="undo" hidden>&#8630; Undo</button>
        <span id="micState" class="muted" style="font-size:.82rem"></span>
      </div>
    </div>
    <div>
      <label>Location</label>
      <div class="voice-bar">
        <button type="button" class="btn sm" id="loc">&#128205; Capture location</button>
        <span id="locTxt" class="muted" style="font-size:.85rem"></span>
      </div>
      <input name="locationText" placeholder="Location description / landmark (optional)" value="${esc(v.locationText)}" style="margin-top:.4rem">
    </div>
    <div>
      <label>Images</label>
      <div class="voice-bar">
        <label class="btn sm" style="font-weight:500">&#128247; Take photo<input type="file" accept="image/*" capture="environment" id="cam" hidden></label>
        <label class="btn sm" style="font-weight:500">&#128444; Choose images<input type="file" accept="image/*" multiple id="pick" hidden></label>
      </div>
      <div class="thumbs" id="thumbs"></div>
    </div>
    <div class="row-actions" style="justify-content:flex-end">
      ${isNew ? '' : '<button type="button" class="btn danger" id="del">Delete</button>'}
      <a class="btn" href="#/visits">Cancel</a>
      <button class="btn primary" id="save">Save visit</button>
    </div>
  </form>`;
  const f = $('#vf'), notes = $('#notes');
  let lat = v.latitude, lng = v.longitude, undoText = null;
  const showLoc = () => { $('#locTxt').innerHTML = lat != null ? `${lat.toFixed(6)}, ${lng.toFixed(6)} · <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener">view</a> · <a href="#" id="clrLoc">clear</a>` : 'Not captured';
    const c = $('#clrLoc'); if (c) c.onclick = e => { e.preventDefault(); lat = lng = null; showLoc(); }; };
  showLoc();
  $('#loc').onclick = () => {
    if (!navigator.geolocation) return toast('Location not supported', true);
    $('#locTxt').textContent = 'Getting location…';
    navigator.geolocation.getCurrentPosition(p => { lat = p.coords.latitude; lng = p.coords.longitude; showLoc(); toast('Location captured'); },
      err => { showLoc(); toast('Could not get location: ' + err.message, true); }, { enableHighAccuracy: true, timeout: 20000 });
  };
  // images
  const drawThumbs = () => {
    $('#thumbs').innerHTML = (v.images || []).map(i => `<div class="thumb"><img src="/api/visit-images/${i.id}" alt="" data-full="/api/visit-images/${i.id}"><button type="button" data-rmi="${i.id}" title="Remove">&times;</button></div>`).join('')
      + pending.map((p, k) => `<div class="thumb"><img src="${p.url}" alt=""><button type="button" data-rmp="${k}" title="Remove">&times;</button></div>`).join('');
    $$('[data-full]').forEach(im => im.onclick = () => window.open(im.dataset.full, '_blank'));
    $$('[data-rmp]').forEach(b => b.onclick = () => { URL.revokeObjectURL(pending[b.dataset.rmp].url); pending.splice(b.dataset.rmp, 1); drawThumbs(); });
    $$('[data-rmi]').forEach(b => b.onclick = async () => {
      if (!await confirmBox('Remove this image?', 'Remove')) return;
      await api('DELETE', `/api/visit-images/${b.dataset.rmi}`); v.images = v.images.filter(i => i.id != b.dataset.rmi); drawThumbs();
    });
  };
  const addFiles = list => { [...list].forEach(file => pending.push({ file, url: URL.createObjectURL(file) })); drawThumbs(); };
  $('#cam').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  $('#pick').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
  drawThumbs();
  // voice
  let rec = null, listening = false;
  const setUndo = prev => { undoText = prev; $('#undo').hidden = false; };
  $('#undo').onclick = () => { if (undoText != null) { notes.value = undoText; undoText = null; $('#undo').hidden = true; } };
  $('#mic').onclick = () => {
    if (listening) { listening = false; rec && rec.stop(); return; }
    rec = new SR(); rec.lang = $('#vlang').value; rec.continuous = true; rec.interimResults = true;
    let base = notes.value, committed = '';
    const join = (a, b) => a && b ? (/\s$/.test(a) ? a + b : a + ' ' + b) : (a || b);
    rec.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) committed = join(committed, t); else interim = join(interim, t);
      }
      notes.value = join(base, join(committed, interim));
    };
    rec.onerror = e => { if (e.error !== 'no-speech') { toast('Voice error: ' + e.error, true); listening = false; } };
    rec.onend = () => {
      if (listening) { base = notes.value; committed = ''; try { rec.start(); } catch { listening = false; } }
      if (!listening) { $('#mic').classList.remove('rec'); $('#mic').innerHTML = '&#127908; Start voice'; $('#micState').textContent = ''; }
    };
    listening = true; rec.start();
    $('#mic').classList.add('rec'); $('#mic').innerHTML = '&#9632; Stop';
    $('#micState').textContent = `Listening (${$('#vlang').selectedOptions[0].text})…`;
  };
  cleanup = () => { listening = false; try { rec && rec.stop(); } catch { /* ignore */ } pending.forEach(p => URL.revokeObjectURL(p.url)); };
  $('#toTa').onclick = async () => {
    if (!notes.value.trim()) return toast('Notes are empty', true);
    const btn = $('#toTa'); btn.disabled = true;
    try { const r = await api('POST', '/api/translate', { text: notes.value, target: 'ta' }); setUndo(notes.value); notes.value = r.text; toast('Converted to Tamil'); }
    catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
  };
  $('#pts').onclick = () => { if (!notes.value.trim()) return; setUndo(notes.value); notes.value = toPoints(notes.value); };
  if (!isNew) $('#del').onclick = async () => {
    if (!await confirmBox('Delete this visit?')) return;
    await api('DELETE', `/api/visits/${id}`); toast('Visit deleted'); location.hash = '#/visits';
  };
  f.onsubmit = async e => {
    e.preventDefault();
    if (listening) { listening = false; rec.stop(); }
    const body = {
      clinicName: f.clinicName.value, doctorName: f.doctorName.value, visitDate: f.visitDate.value, followUpDate: f.followUpDate.value || null,
      referralDoctor: f.referralDoctor.value, personMet: f.personMet.value, notes: notes.value, status: f.status.value,
      latitude: lat ?? null, longitude: lng ?? null, locationText: f.locationText.value,
    };
    const btn = $('#save'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const r = await api(isNew ? 'POST' : 'PUT', isNew ? '/api/visits' : `/api/visits/${id}`, body);
      if (pending.length) {
        const fd = new FormData(); pending.forEach(p => fd.append('files', p.file, p.file.name || 'photo.jpg'));
        await api('POST', `/api/visits/${r.id}/images`, fd);
      }
      if (planId) await api('PATCH', `/api/plan/${planId}`, { status: 'Visited', visitId: r.id }).catch(() => {});
      toast('Visit saved'); location.hash = planId ? '#/plan' : '#/visits';
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.textContent = 'Save visit'; }
  };
}

// ------------------------------------------------------------ follow-up reports
async function followups() {
  title('Follow-up Reports');
  const { today, visits: list } = await api('GET', '/api/visits/followups');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Follow-up Reports</h2>
    <label style="display:flex;gap:.4rem;align-items:center;font-weight:500"><input type="checkbox" id="closed"> Include closed</label></div><div id="fr"></div>`;
  const row = v => `<div class="fu-row ${v.overdue ? 'overdue' : ''}">
    <div><b>${esc(v.clinicName)}</b>${v.doctorName ? ` · Dr. ${esc(v.doctorName)}` : ''}<div class="muted" style="font-size:.82rem">Visited ${fmtDate(v.visitDate)}${v.personMet ? ` · Met ${esc(v.personMet)}` : ''}</div></div>
    <div class="row-actions" style="align-items:center"><span class="chip ${v.overdue ? 'overdue' : ''}">&#128197; ${fmtShort(parseISO(v.followUpDate))}${v.overdue ? ' · Overdue' : ''}</span>${statusChip(v)}<a class="btn sm" href="#/visit/${v.id}">Open</a></div></div>`;
  const draw = () => {
    const rows = list.filter(v => $('#closed').checked || !CLOSED.includes(v.status));
    const overdue = rows.filter(v => v.overdue);
    const months = new Map();
    rows.forEach(v => {
      const d = parseISO(v.followUpDate);
      const mk = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      const mon = new Date(d); mon.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const wk = toISO(mon);
      if (!months.has(mk)) months.set(mk, new Map());
      const m = months.get(mk); if (!m.has(wk)) m.set(wk, []); m.get(wk).push(v);
    });
    let html = `<div class="card" style="margin-bottom:12px"><h3 style="color:var(--danger)">Overdue (${overdue.length})</h3>${overdue.length ? overdue.map(row).join('') : '<div class="muted">Nothing overdue. Today is ' + fmtDate(today) + '.</div>'}</div>`;
    if (!rows.length) html += '<div class="card empty">No follow-ups scheduled.</div>';
    for (const [mk, weeks] of months) {
      const [y, m] = mk.split('-').map(Number);
      const count = [...weeks.values()].reduce((a, w) => a + w.length, 0);
      html += `<div class="card month" style="margin-bottom:12px"><h3>${MON[m - 1]} ${y} <span class="muted" style="font-size:.85rem;font-weight:400">· ${count} follow-up${count > 1 ? 's' : ''}</span></h3>`;
      for (const [wk, vs] of [...weeks].sort()) {
        const s = parseISO(wk), e = new Date(s); e.setDate(s.getDate() + 6);
        html += `<div class="week"><h4>Week: ${fmtShort(s)} – ${fmtShort(e)}</h4>${vs.map(row).join('')}</div>`;
      }
      html += '</div>';
    }
    $('#fr').innerHTML = html;
  };
  $('#closed').onchange = draw; draw();
}

// ------------------------------------------------------------ invoice
let INV = null; // current invoice draft
const newRow = (pkg) => ({ pkgId: pkg?.id ?? null, name: pkg?.name ?? '', checked: false, billingType: 'One time', amount: 0, discount: 0, taxPercent: 18, amc: 0 });
function calcRow(r) {
  const amount = r2(r.amount), discount = r2(r.discount);
  const tax = r2((amount - discount) * (Number(r.taxPercent) || 0) / 100);
  return { amount, discount, tax, final: r2(amount - discount + tax), amc: r2(r.amc) };
}
function totals(rows) {
  return rows.filter(r => r.checked).map(calcRow).reduce((t, c) => ({
    amount: t.amount + c.amount, discount: t.discount + c.discount, tax: t.tax + c.tax, final: t.final + c.final, amc: t.amc + c.amc,
  }), { amount: 0, discount: 0, tax: 0, final: 0, amc: 0 });
}
function letterheadHTML(inv) {
  const rows = inv.rows.filter(r => r.checked);
  const t = totals(inv.rows);
  const c = inv.clinic || {};
  return `<div class="a4">
    <div class="lh-head">
      <div class="lh-left">
        <div class="lh-brand"><img src="/static/img/logo.png" alt=""><div class="cname">${esc(COMPANY.name)}</div></div>
        <div class="lh-addr">${COMPANY.address.map(a => `<div>${esc(a)}</div>`).join('')}<div>Mobile: ${esc(COMPANY.mobiles)}</div></div>
      </div>
      <div class="lh-right">
        <div class="bt">Bill To</div>
        <div class="bn">${esc(c.name || '—')}</div>
        ${c.address ? `<div class="ba">${esc(c.address)}</div>` : ''}
        ${c.mobile ? `<div>Mobile: ${esc(c.mobile)}</div>` : ''}
      </div>
    </div>
    <div class="lh-date"><b>Date:</b> ${fmtDate(inv.billDate)}</div>
    <div class="lh-title">Package Details</div>
    <table class="lh-table"><thead><tr><th>#</th><th>Package</th><th>Billing</th><th class="r">Amount (₹)</th><th class="r">Discount (₹)</th><th class="r">Tax (₹)</th><th class="r">Final Amount (₹)</th><th class="r">AMC (₹)</th></tr></thead>
    <tbody>${rows.length ? rows.map((r, i) => { const k = calcRow(r); return `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.billingType)}</td><td class="r">${money(k.amount)}</td><td class="r">${money(k.discount)}</td><td class="r">${money(k.tax)}</td><td class="r">${money(k.final)}</td><td class="r">${money(k.amc)}</td></tr>`; }).join('')
      : '<tr><td colspan="8" style="text-align:center;color:#888">No packages selected</td></tr>'}</tbody>
    <tfoot><tr><td></td><td colspan="2">Total</td><td class="r">${money(t.amount)}</td><td class="r">${money(t.discount)}</td><td class="r">${money(t.tax)}</td><td class="r">${money(t.final)}</td><td class="r">${money(t.amc)}</td></tr></tfoot></table>
    <div class="lh-spacer"></div>
    <div class="lh-foot">${esc(COMPANY.site)}</div>
  </div>`;
}
function printLetterhead(inv) {
  let root = $('#printRoot');
  if (!root) { root = document.createElement('div'); root.id = 'printRoot'; document.body.appendChild(root); }
  root.innerHTML = $('#a4src') ? $('#a4src').innerHTML : letterheadHTML(inv);
  const old = document.title;
  document.title = `Invoice - ${(inv.clinic?.name || 'Clinic').replace(/[\\/:*?"<>|]/g, '')} - ${fmtDate(inv.billDate)}`;
  const img = root.querySelector('img');
  const go = () => { window.print(); setTimeout(() => { document.title = old; root.innerHTML = ''; }, 500); };
  if (img && !img.complete) { img.onload = go; img.onerror = go; } else go();
}
async function invoiceView(id, action) {
  title('Invoice');
  const [pkgs, clinics, custs] = await Promise.all([api('GET', '/api/packages'), api('GET', '/api/clinics'), api('GET', '/api/customers')]);
  // Bill To choices: Customer Master entries first, then saved clinics.
  const custEntry = c => ({ id: null, customerId: c.id, kind: 'Customer', name: c.name, mobile: c.mobile, contactPerson: c.contactPerson, url: c.url,
    duration: c.duration, startDate: c.startDate, endDate: c.endDate, custAddress: c.address,
    // printed under the name on the invoice: contact person, then the address
    address: [c.contactPerson && `Kind Attn: ${c.contactPerson}`, c.address].filter(Boolean).join('\n') });
  const billTo = () => [...custs.map(custEntry), ...clinics.map(c => ({ ...c, kind: 'Clinic' }))];
  if (id) {
    const inv = await api('GET', `/api/invoices/${id}`);
    const rows = pkgs.map(newRow);
    inv.items.forEach(it => {
      let r = rows.find(x => x.name.toLowerCase() === it.packageName.toLowerCase() && !x.checked);
      if (!r) { r = newRow(); r.name = it.packageName; rows.push(r); }
      Object.assign(r, { checked: true, billingType: it.billingType, amount: Number(it.amount), discount: Number(it.discount), taxPercent: Number(it.taxPercent), amc: Number(it.amcAmount) });
    });
    INV = { id: inv.id, clinic: { id: inv.clinicId, name: inv.clinicName, address: inv.clinicAddress, mobile: inv.clinicMobile }, billDate: String(inv.billDate).slice(0, 10), rows };
  } else if (!INV || INV.id) {
    INV = { id: null, clinic: null, billDate: CFG.today || isoToday(), rows: pkgs.map(newRow) };
  } else {
    // keep the draft; sync with current package catalogue
    pkgs.forEach(p => { const r = INV.rows.find(x => x.pkgId === p.id); if (r) r.name = p.name; else INV.rows.push(newRow(p)); });
    INV.rows = INV.rows.filter(r => r.pkgId == null || pkgs.some(p => p.id === r.pkgId));
  }
  const inv = INV;
  title(inv.id ? `Edit invoice #${inv.id}` : 'Invoice');
  view.innerHTML = `<div class="toolbar"><h2 class="grow" style="margin:0">${inv.id ? `Edit invoice #${inv.id}` : 'New invoice'}</h2>
    <a class="btn" href="#/invoices">Saved Invoices</a></div>
  <div class="inv-layout">
    <div class="card grid" style="align-content:start">
      <div class="form-grid">
        <div class="full">
          <label>Bill To — customer / clinic *</label>
          <div class="billto-row">
            <div class="picker"><input id="cq" autocomplete="off" placeholder="Search customer or clinic by name, mobile, contact person…" value="${esc(inv.clinic?.name)}"><div class="picker-list" id="cl" hidden></div></div>
            <button type="button" class="btn" id="addClinic">+ Add customer</button>
            <button type="button" class="btn" id="editClinic" ${inv.clinic?.id || inv.clinic?.customerId ? '' : 'hidden'}>Edit</button>
          </div>
          <div id="csel" class="muted" style="font-size:.85rem;margin-top:.3rem;white-space:pre-line"></div>
        </div>
        <label>Bill Date *<input type="date" id="bdate" value="${esc(inv.billDate)}"></label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center"><b>Packages</b><button type="button" class="btn sm" id="addPkg">+ Add package</button></div>
      <div class="table-wrap"><table class="pkg-table"><thead><tr><th></th><th>Package</th><th>Billing</th><th class="num">Amount ₹</th><th class="num">Discount ₹</th><th class="num">Tax %</th><th class="num">Tax ₹</th><th class="num">Final ₹</th><th class="num">AMC ₹</th><th></th></tr></thead>
      <tbody id="pk"></tbody><tfoot id="pkt"></tfoot></table></div>
      <div class="row-actions" style="justify-content:flex-end">
        <button type="button" class="btn" id="newInv">New invoice</button>
        <button type="button" class="btn" id="print">&#128424; Print / Save as PDF</button>
        <button type="button" class="btn primary" id="saveInv">${inv.id ? 'Update invoice' : 'Save invoice'}</button>
      </div>
    </div>
    <div><div class="a4-wrap" id="a4wrap"><div class="a4-scale" id="a4src"></div></div></div>
  </div>`;

  const preview = () => {
    $('#a4src').innerHTML = letterheadHTML(inv);
    const t = totals(inv.rows);
    $('#pkt').innerHTML = `<tr><td class="c-chk"></td><td colspan="2" class="c-name">Total</td><td class="num" data-l="Amount ₹">${money(t.amount)}</td><td class="num" data-l="Discount ₹">${money(t.discount)}</td><td class="c-hide"></td><td class="num" data-l="Tax ₹">${money(t.tax)}</td><td class="num" data-l="Final ₹">${money(t.final)}</td><td class="num" data-l="AMC ₹">${money(t.amc)}</td><td class="c-hide"></td></tr>`;
    scale();
  };
  const scale = () => {
    const wrap = $('#a4wrap'), el = $('#a4src'); if (!wrap || !el) return;
    const a4 = el.firstElementChild; if (!a4) return;
    const s = Math.min(1, (wrap.clientWidth - 24) / a4.offsetWidth);
    el.style.transform = `scale(${s})`; el.style.height = `${a4.offsetHeight * s}px`; el.style.width = `${a4.offsetWidth}px`;
  };
  window.addEventListener('resize', scale);
  cleanup = () => window.removeEventListener('resize', scale);

  const drawRows = () => {
    $('#pk').innerHTML = inv.rows.map((r, i) => { const k = calcRow(r); return `<tr data-i="${i}">
      <td class="c-chk"><input type="checkbox" data-f="checked" ${r.checked ? 'checked' : ''} aria-label="Select"></td>
      <td class="c-name"><input data-f="name" value="${esc(r.name)}" style="min-width:150px" aria-label="Package name"></td>
      <td data-l="Billing"><select data-f="billingType">${CFG.billingTypes.map(b => `<option ${b === r.billingType ? 'selected' : ''}>${b}</option>`).join('')}</select></td>
      <td class="num" data-l="Amount ₹"><input class="n" data-f="amount" type="number" min="0" step="0.01" inputmode="decimal" value="${r.amount || ''}" placeholder="0"></td>
      <td class="num" data-l="Discount ₹"><input class="n" data-f="discount" type="number" min="0" step="0.01" inputmode="decimal" value="${r.discount || ''}" placeholder="0"></td>
      <td class="num" data-l="Tax %"><input class="n" data-f="taxPercent" type="number" min="0" step="0.01" inputmode="decimal" value="${r.taxPercent ?? ''}" style="width:70px"></td>
      <td class="num" data-l="Tax ₹" data-o="tax">${money(k.tax)}</td><td class="num" data-l="Final ₹" data-o="final">${money(k.final)}</td>
      <td class="num" data-l="AMC ₹"><input class="n" data-f="amc" type="number" min="0" step="0.01" inputmode="decimal" value="${r.amc || ''}" placeholder="0"></td>
      <td class="c-rm"><button type="button" class="btn sm danger" data-rm="${i}" title="Remove package">&times;</button></td></tr>`; }).join('');
    $$('#pk tr').forEach(tr => {
      const r = inv.rows[tr.dataset.i];
      $$('[data-f]', tr).forEach(inp => {
        const f = inp.dataset.f;
        inp.addEventListener(inp.type === 'checkbox' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
          if (f === 'checked') r.checked = inp.checked;
          else {
            r[f] = inp.type === 'number' ? (inp.value === '' ? 0 : Number(inp.value)) : inp.value;
            if (!r.checked) { r.checked = true; $('[data-f="checked"]', tr).checked = true; }
          }
          const k = calcRow(r); $('[data-o="tax"]', tr).textContent = money(k.tax); $('[data-o="final"]', tr).textContent = money(k.final);
          preview();
        });
      });
      $('[data-f="name"]', tr).addEventListener('change', async e => {
        const name = e.target.value.trim();
        if (!name) { e.target.value = r.name || ''; return; }
        if (r.pkgId) { try { await api('PUT', `/api/packages/${r.pkgId}`, { name }); toast('Package renamed'); } catch (err) { toast(err.message, true); } }
      });
    });
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      const r = inv.rows[b.dataset.rm];
      if (!await confirmBox(`Remove package "${r.name}"${r.pkgId ? ' from your package list' : ''}?`, 'Remove')) return;
      if (r.pkgId) { try { await api('DELETE', `/api/packages/${r.pkgId}`); } catch (e) { return toast(e.message, true); } }
      inv.rows.splice(b.dataset.rm, 1); drawRows(); preview();
    });
  };
  $('#addPkg').onclick = async () => {
    const name = await promptBox('Add package', '', 'Package name'); if (!name) return;
    try { const p = await api('POST', '/api/packages', { name }); inv.rows.push(newRow(p)); drawRows(); preview(); } catch (e) { toast(e.message, true); }
  };

  // clinic picker
  const showSel = () => {
    const c = inv.clinic;
    const lines = c?.customerId
      ? [c.contactPerson && `Contact person: ${c.contactPerson}`, c.custAddress && `Address: ${c.custAddress}`, c.mobile && `Mobile: ${c.mobile}`, c.url && `URL: ${c.url}`,
         (c.startDate || c.endDate) && `Period: ${fmtDate(c.startDate) || '…'} → ${fmtDate(c.endDate) || '…'}${c.duration ? ` (${c.duration})` : ''}`]
      : [c?.address, c?.mobile && `Mobile: ${c.mobile}`];
    $('#csel').textContent = c?.name ? lines.filter(Boolean).join('\n') || (c.id ? '' : 'Not in Customer Master — use “Add customer” to save details.') : '';
    $('#editClinic').hidden = !(c?.id || c?.customerId);
  };
  const cq = $('#cq'), cl = $('#cl');
  let hl = -1, matches = [];
  const drawList = () => {
    const q = cq.value.trim().toLowerCase();
    matches = billTo().filter(c => !q || [c.name, c.mobile, c.address, c.contactPerson].some(x => (x || '').toLowerCase().includes(q))).slice(0, 50);
    cl.innerHTML = matches.map((c, i) => `<div data-ci="${i}" class="${i === hl ? 'hl' : ''}"><b>${esc(c.name)} <span class="chip" style="font-size:.7em;font-weight:500">${c.kind}</span></b><small>${esc((c.customerId ? [c.contactPerson, c.mobile, c.custAddress] : [c.mobile, c.address]).filter(Boolean).join(' · '))}</small></div>`).join('')
      + `<div data-add style="color:var(--brand2)">+ Add customer${q ? ` “${esc(cq.value.trim())}”` : ''}</div>`;
    cl.hidden = false;
    $$('[data-ci]', cl).forEach(d => d.onmousedown = e => { e.preventDefault(); pick(matches[d.dataset.ci]); });
    $('[data-add]', cl).onmousedown = e => { e.preventDefault(); cl.hidden = true; addCustomer(cq.value.trim()); };
  };
  // Add or edit a Customer Master entry from here, then use it as Bill To.
  const saveCust = saved => {
    const i = custs.findIndex(x => x.id === saved.id); if (i >= 0) custs[i] = saved; else custs.push(saved);
    custs.sort((a, b) => a.name.localeCompare(b.name));
    pick(custEntry(saved));
  };
  const addCustomer = name => customerForm(name ? { name } : null, saveCust);
  const pick = c => { inv.clinic = { ...c }; cq.value = c.name; cl.hidden = true; showSel(); preview(); };
  cq.onfocus = () => { hl = -1; drawList(); };
  cq.oninput = () => { hl = -1; inv.clinic = cq.value.trim() ? { id: null, name: cq.value.trim(), address: '', mobile: '' } : null; drawList(); showSel(); preview(); };
  cq.onblur = () => setTimeout(() => cl.hidden = true, 150);
  cq.onkeydown = e => {
    if (e.key === 'ArrowDown') { hl = Math.min(hl + 1, matches.length - 1); drawList(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { hl = Math.max(hl - 1, 0); drawList(); e.preventDefault(); }
    else if (e.key === 'Enter' && hl >= 0) { pick(matches[hl]); e.preventDefault(); }
    else if (e.key === 'Escape') cl.hidden = true;
  };
  const clinicForm = c => {
    const m = modal(`<h3>${c?.id ? 'Edit clinic' : 'Add clinic'}</h3><form class="grid">
      <label>Clinic / client name *<input name="name" required value="${esc(c?.name)}"></label>
      <label>Address<textarea name="address" rows="3">${esc(c?.address)}</textarea></label>
      <label>Mobile number<input name="mobile" type="tel" inputmode="tel" value="${esc(c?.mobile)}"></label>
      <div class="modal-actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">Save clinic</button></div></form>`);
    m.querySelector('[data-x]').onclick = closeModal;
    m.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const body = { name: e.target.name.value, address: e.target.address.value, mobile: e.target.mobile.value };
      try {
        const saved = await api(c?.id ? 'PUT' : 'POST', c?.id ? `/api/clinics/${c.id}` : '/api/clinics', body);
        const i = clinics.findIndex(x => x.id === saved.id); if (i >= 0) clinics[i] = saved; else clinics.push(saved);
        clinics.sort((a, b) => a.name.localeCompare(b.name));
        closeModal(); pick(saved); toast('Clinic saved');
      } catch (err) { toast(err.message, true); }
    };
  };
  $('#addClinic').onclick = () => addCustomer(inv.clinic && !inv.clinic.id && !inv.clinic.customerId ? inv.clinic.name : '');
  $('#editClinic').onclick = () => {
    const c = inv.clinic;
    if (c?.customerId) { const cu = custs.find(x => x.id === c.customerId); if (cu) customerForm(cu, saveCust); }
    else clinicForm(clinics.find(x => x.id === c?.id) || c);
  };
  $('#bdate').onchange = e => { inv.billDate = e.target.value; preview(); };

  $('#newInv').onclick = () => { INV = null; if (location.hash === '#/invoice') router(); else location.hash = '#/invoice'; };
  $('#print').onclick = () => printLetterhead(inv);
  $('#saveInv').onclick = async () => {
    const items = inv.rows.filter(r => r.checked).map(r => ({ packageName: r.name || 'Package', billingType: r.billingType, amount: r2(r.amount), discount: r2(r.discount), taxPercent: Number(r.taxPercent) || 0, amcAmount: r2(r.amc) }));
    if (!inv.clinic?.name) return toast('Select a clinic', true);
    if (!inv.billDate) return toast('Enter the bill date', true);
    if (!items.length) return toast('Select at least one package', true);
    const body = { clinicId: inv.clinic.id || null, clinicName: inv.clinic.name, clinicAddress: inv.clinic.address || '', clinicMobile: inv.clinic.mobile || '', billDate: inv.billDate, items };
    const btn = $('#saveInv'); btn.disabled = true;
    try {
      const saved = await api(inv.id ? 'PUT' : 'POST', inv.id ? `/api/invoices/${inv.id}` : '/api/invoices', body);
      toast(inv.id ? 'Invoice updated' : 'Invoice saved');
      inv.id = saved.id; location.hash = `#/invoice/${saved.id}`;
    } catch (e) { toast(e.message, true); } finally { btn.disabled = false; }
  };
  drawRows(); showSel(); preview();
  const img = $('#a4src img'); if (img && !img.complete) img.onload = scale;
  if (action === 'print') setTimeout(() => printLetterhead(inv), 300);
}

// ------------------------------------------------------------ saved invoices
async function invoices() {
  title('Saved Invoices');
  const list = await api('GET', '/api/invoices');
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Saved Invoices</h2><input id="q" placeholder="Search clinic…" style="max-width:240px"><a class="btn primary" href="#/invoice" id="newInv">+ New invoice</a></div>
  <div class="card table-wrap" style="padding:0" id="tbl"></div>`;
  $('#newInv').onclick = () => { INV = null; };
  const draw = () => {
    const q = $('#q').value.toLowerCase();
    const rows = list.filter(i => !q || i.clinicName.toLowerCase().includes(q));
    $('#tbl').innerHTML = rows.length ? `<table class="list stack"><thead><tr><th>Date</th><th>Clinic</th><th>Packages</th><th style="text-align:right">Final ₹</th><th style="text-align:right">AMC ₹</th><th></th></tr></thead><tbody>
      ${rows.map(i => `<tr><td data-l="Date">${fmtDate(i.billDate)}</td><td data-l="Clinic"><b>${esc(i.clinicName)}</b>${i.clinicMobile ? `<div class="muted" style="font-size:.82rem">${esc(i.clinicMobile)}</div>` : ''}</td>
      <td data-l="Packages">${(i.packages || []).map(p => `<span class="chip">${esc(p)}</span>`).join(' ')}</td>
      <td data-l="Final ₹" style="text-align:right">${money(i.totalFinal)}</td><td data-l="AMC ₹" style="text-align:right">${money(i.totalAmc)}</td>
      <td class="actions"><div class="row-actions"><a class="btn sm" href="#/invoice/${i.id}">Edit</a><a class="btn sm" href="#/invoice/${i.id}/print">Print</a><button class="btn sm danger" data-del="${i.id}">Delete</button></div></td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">No saved invoices.</div>';
    $$('[data-del]').forEach(b => b.onclick = async () => {
      const i = list.find(x => x.id == b.dataset.del);
      if (!await confirmBox(`Delete invoice for "${i.clinicName}" dated ${fmtDate(i.billDate)}?`)) return;
      try { await api('DELETE', `/api/invoices/${i.id}`); if (INV?.id === i.id) INV = null; toast('Invoice deleted'); invoices(); } catch (e) { toast(e.message, true); }
    });
  };
  $('#q').oninput = draw; draw();
}

// ------------------------------------------------------------ change password
async function passwordView() {
  title('Change password');
  view.innerHTML = `<form class="card grid" style="max-width:420px" id="pf"><h2>Change password</h2>
    <label>Current password<input type="password" name="current" required autocomplete="current-password"></label>
    <label>New password (min 8 chars)<input type="password" name="new" required minlength="8" autocomplete="new-password"></label>
    <label>Confirm new password<input type="password" name="confirm" required minlength="8" autocomplete="new-password"></label>
    <button class="btn primary">Update password</button></form>`;
  $('#pf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.new.value !== f.confirm.value) return toast('Passwords do not match', true);
    try { await api('POST', '/api/auth/change-password', { current: f.current.value, new: f.new.value }); toast('Password updated'); f.reset(); }
    catch (err) { toast(err.message, true); }
  };
}

// ------------------------------------------------------------ voice to text (Tamil)
const TAMIL_PROMPT = 'Convert the provided English speech or text into natural, accurate Tamil. Preserve the original meaning and tone. Keep each sentence as a separate bullet point, retain names and numbers, and output only the Tamil translation.';
// One sentence per bullet line; existing bullet markers are replaced.
const toBullets = text => String(text || '').split(/(?<=[.!?।])\s+|\n+/)
  .map(s => s.replace(/^\s*(?:[•\-*·▪●]|\d+[.)])\s*/, '').trim()).filter(Boolean).map(s => `• ${s}`).join('\n');

async function voiceView() {
  title('Voice to Text');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  view.innerHTML = `<div class="toolbar"><h2 class="grow">Voice to Text</h2></div>
  <div class="vt-msg" id="vtMsg" role="status" aria-live="polite" hidden></div>
  <div class="vt-grid">
    <section class="card grid vt-rec" aria-labelledby="vtRecH">
      <div class="vt-head"><b id="vtRecH">Record speech</b>
        <label class="vt-lang">Spoken language<select id="vtLang"><option value="ta-IN">Tamil (தமிழ்)</option><option value="en-IN">English</option></select></label></div>
      <div class="vt-ctrls">
        <button type="button" class="btn primary vt-start" id="vtStart"><svg class="ic"><use href="#i-mic"/></svg>Start</button>
        <button type="button" class="btn danger vt-stop" id="vtStop" disabled><svg class="ic"><use href="#i-stop"/></svg>Stop</button>
        <div class="vt-state" id="vtState" data-s="idle"><i></i><span id="vtStateTxt">Ready</span><b id="vtTimer">00:00</b></div>
      </div>
      <div class="vt-live muted" id="vtLive" hidden></div>
      ${SR ? '' : '<p class="vt-msg err">Voice recording isn’t supported in this browser. Use Chrome, Edge or Safari, or type English text below.</p>'}
      <label>Transcript<textarea id="vtTranscript" rows="7" placeholder="Your speech appears here after you press Stop. You can edit it."></textarea></label>
      <div class="row-actions"><button type="button" class="btn" id="vtTrTranscript">Translate transcript</button></div>
    </section>
    <section class="card grid" aria-labelledby="vtEnH">
      <b id="vtEnH">Type or paste English text</b>
      <label class="sr-only" for="vtEnglish">English text</label>
      <textarea id="vtEnglish" rows="6" placeholder="Type or paste English text here…"></textarea>
      <div class="row-actions"><button type="button" class="btn primary" id="vtTrEnglish">Translate to Tamil</button></div>
    </section>
    <section class="card grid vt-out" aria-labelledby="vtTaH">
      <div class="vt-head"><b id="vtTaH">Tamil Translation</b>
        <div class="row-actions"><button type="button" class="btn sm" id="vtCopy">Copy</button><button type="button" class="btn sm" id="vtPrompt">Download Prompt</button></div></div>
      <label class="sr-only" for="vtTamil">Tamil Translation</label>
      <textarea id="vtTamil" rows="9" lang="ta" placeholder="The Tamil translation appears here. You can edit it."></textarea>
    </section>
  </div>`;

  const startBtn = $('#vtStart'), stopBtn = $('#vtStop'), state = $('#vtState'), stateTxt = $('#vtStateTxt'), timerEl = $('#vtTimer');
  const live = $('#vtLive'), msgEl = $('#vtMsg'), transcript = $('#vtTranscript'), tamil = $('#vtTamil');
  const msg = (text, kind = '') => { msgEl.hidden = !text; msgEl.textContent = text || ''; msgEl.className = `vt-msg ${kind}`; };
  const setState = (s, text) => { state.dataset.s = s; stateTxt.textContent = text; };

  let rec = null, stream = null, recording = false, finals = [], t0 = 0, tick = null, busy = false;
  const fmt = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
  const stopMedia = () => { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } clearInterval(tick); tick = null; };

  const translate = async (text, label) => {
    if (busy) return;
    if (!text.trim()) return msg('Enter or record some text first.', 'err');
    busy = true; [$('#vtTrTranscript'), $('#vtTrEnglish')].forEach(b => b.disabled = true);
    msg(`Translating ${label} to Tamil…`, 'busy');
    try {
      const r = await api('POST', '/api/voice/translate', { text });
      tamil.value = r.translation; msg('Translation ready. You can edit it.', 'ok');
    } catch (e) { msg(`Translation failed: ${e.message}`, 'err'); }
    finally { busy = false; [$('#vtTrTranscript'), $('#vtTrEnglish')].forEach(b => b.disabled = false); }
  };

  const finish = () => {
    stopMedia(); rec = null;
    startBtn.disabled = false; stopBtn.disabled = true; live.hidden = true; $('#vtLang').disabled = false;
    const text = finals.join('\n').trim();
    if (!text) { setState('idle', 'Ready'); return msg('No speech was detected. Check your microphone and try again, speaking a little louder.', 'err'); }
    setState('done', 'Transcribed');
    transcript.value = toBullets(text);
    if ($('#vtLang').value.startsWith('ta')) { tamil.value = transcript.value; msg('Transcript ready. The speech was already in Tamil, so it is copied to the Tamil Translation.', 'ok'); }
    else translate(transcript.value, 'the transcript');
  };

  const start = async () => {
    if (!SR) return msg('Voice recording isn’t supported in this browser. Use Chrome, Edge or Safari.', 'err');
    msg('Asking for microphone permission…', 'busy');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      setState('idle', 'Ready');
      return msg(e.name === 'NotAllowedError' || e.name === 'SecurityError'
        ? 'Microphone access was denied. Allow the microphone for this site in your browser settings, then press Start again.'
        : e.name === 'NotFoundError' ? 'No microphone was found on this device.' : `Could not start the microphone: ${e.message}`, 'err');
    }
    finals = []; recording = true; msg('');
    rec = new SR(); rec.lang = $('#vtLang').value; rec.continuous = true; rec.interimResults = true;
    rec.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals.push(r[0].transcript.trim()); else interim += r[0].transcript;
      }
      live.hidden = !interim; live.textContent = interim ? `Hearing: ${interim}` : '';
    };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      recording = false;
      msg(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Microphone access was denied. Allow the microphone for this site, then press Start again.'
        : e.error === 'network' ? 'Speech recognition needs an internet connection. Check your connection and try again.'
        : `Speech recognition stopped: ${e.error}`, 'err');
    };
    // Browsers end recognition after a pause; keep listening until Stop is pressed.
    rec.onend = () => { if (recording) { try { rec.start(); return; } catch { /* fall through */ } } finish(); };
    try { rec.start(); } catch (e) { recording = false; stopMedia(); return msg(`Could not start recording: ${e.message}`, 'err'); }
    t0 = Date.now(); timerEl.textContent = '00:00'; tick = setInterval(() => timerEl.textContent = fmt(Date.now() - t0), 500);
    startBtn.disabled = true; stopBtn.disabled = false; $('#vtLang').disabled = true;
    setState('rec', 'Recording…');
  };
  const stop = () => {
    if (!rec) return;
    recording = false; stopBtn.disabled = true; setState('busy', 'Transcribing…'); msg('Transcribing your speech…', 'busy');
    try { rec.stop(); } catch { finish(); }
  };

  startBtn.onclick = start; stopBtn.onclick = stop;
  $('#vtTrTranscript').onclick = () => translate(transcript.value, 'the transcript');
  $('#vtTrEnglish').onclick = () => translate($('#vtEnglish').value, 'your text');
  $('#vtCopy').onclick = async () => {
    if (!tamil.value.trim()) return msg('There is no translation to copy yet.', 'err');
    try { await navigator.clipboard.writeText(tamil.value); toast('Tamil translation copied'); } catch { tamil.select(); toast('Press Ctrl+C to copy'); }
  };
  $('#vtPrompt').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([TAMIL_PROMPT + '\n'], { type: 'text/plain;charset=utf-8' }));
    a.download = 'tamil-translation-prompt.txt'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  // leaving the screen stops the microphone
  cleanup = () => { recording = false; if (rec) { rec.onend = null; try { rec.abort(); } catch { /* ignore */ } } stopMedia(); };
}

boot();
