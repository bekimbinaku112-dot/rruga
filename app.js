/* Rruga — shpërndarja e porosive.
   Gjithçka ruhet vetëm në këtë telefon (localStorage). Çelësat dërgohen vetëm te Google (Gemini) dhe OpenRouteService. */
(() => {
'use strict';
const VERSION = '1.0.3';

/* ---------------- Ndihmës ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const deacc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pad2 = n => String(n).padStart(2, '0');
const num = v => {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let t = String(v ?? '').trim().replace(/\s|€/g, '');
  if (!t) return null;
  if (/,\d{1,2}$/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
  const n = parseFloat(t); return isFinite(n) ? n : null;
};
const fmtEur = v => v == null ? '—' : (Math.round(v * 100) / 100).toFixed(2) + '\u00a0€';
const fmtKm = km => km == null || !isFinite(km) ? '—' : (km < 10 ? km.toFixed(1) : String(Math.round(km))) + '\u00a0km';
const fmtDur = sec => { if (sec == null || !isFinite(sec)) return '—'; const m = Math.round(sec / 60); return m < 60 ? m + '\u00a0min' : Math.floor(m / 60) + '\u00a0orë ' + pad2(m % 60) + '\u00a0min'; };
const fmtDurShort = sec => { if (sec == null || !isFinite(sec)) return '—'; const m = Math.round(sec / 60); return m < 60 ? m + '\u00a0min' : Math.floor(m / 60) + ':' + pad2(m % 60) + '\u00a0h'; };
const hhmm = sec => { if (sec == null || !isFinite(sec)) return '—'; sec = ((Math.round(sec) % 86400) + 86400) % 86400; return pad2(Math.floor(sec / 3600)) + ':' + pad2(Math.floor(sec % 3600 / 60)); };
const secOf = ms => { const d = new Date(ms); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds(); };
const nowSec = () => secOf(Date.now());
const parseHM = s => { const m = String(s || '').trim().match(/^(\d{1,2})(?:[:.](\d{2}))?$/); if (!m || +m[1] > 23 || +(m[2] || 0) > 59) return null; return (+m[1]) * 3600 + (+(m[2] || 0)) * 60; };
const normHM = s => { const v = parseHM(s); return v == null ? '' : hhmm(v); };
const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const DAYS = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
const MONTHS = ['janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor'];
const fmtDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); const dt = new Date(y, m - 1, d); return DAYS[dt.getDay()] + ', ' + d + ' ' + MONTHS[m - 1]; };
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const BB = { s: 41.8, n: 43.3, w: 19.9, e: 21.9 };
const inKosovo = (lat, lng) => isFinite(lat) && isFinite(lng) && lat >= BB.s && lat <= BB.n && lng >= BB.w && lng <= BB.e;
function hav(a, b) {
  const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}
const approxKm = (a, b) => hav(a, b) * 1.32;
const approxDur = (a, b) => { const km = approxKm(a, b); const v = km > 15 ? 72 : km > 4 ? 45 : 26; return km / v * 3600; };
function lev(a, b) {
  if (a === b) return 0; if (!a.length) return b.length; if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
const getCss = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || '#1652F0';

/* ---------------- Ikonat ---------------- */
const ICONS = {
  today: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>',
  chart: '<path d="M4 20V11M10 20V5M16 20v-8M21 20H3"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.8M12 18.7v2.8M4.6 4.6l2 2M17.4 17.4l2 2M2.5 12h2.8M18.7 12h2.8M4.6 19.4l2-2M17.4 6.6l2-2"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  nav: '<path d="M3.5 11 20.5 3.5 13 20.5l-2-7.5-7.5-2z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  phone: '<path d="M5 3.5h3.5l2 5-2.4 1.6a11 11 0 0 0 5.8 5.8l1.6-2.4 5 2V19a1.5 1.5 0 0 1-1.5 1.5A16.5 16.5 0 0 1 3.5 5 1.5 1.5 0 0 1 5 3.5z"/>',
  chat: '<path d="M4 20.5 5.4 16A8.5 8.5 0 1 1 8.6 19L4 20.5z"/>',
  skip: '<path d="m6 5 9 7-9 7V5zM18 5v14"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  spark: '<path d="M12 3.5 13.8 9 19 10.8 13.8 12.6 12 18l-1.8-5.4L5 10.8 10.2 9 12 3.5zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  box: '<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5"/>',
  flag: '<path d="M5.5 21V4M5.5 4h11l-2 4 2 4h-11"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  warn: '<path d="M12 3.5 2.5 20h19L12 3.5zM12 10v4.5M12 17.2v.3"/>',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

/* ---------------- Qytetet e Kosovës ---------------- */
const CITIES = [
  ['Prishtinë', 42.6629, 21.1655, 'prishtina,pristina,prishtine,prishtin'],
  ['Prizren', 42.2139, 20.7397, 'prizreni,prizeren,prizern,prizrem'],
  ['Pejë', 42.6593, 20.2887, 'peja,peje,pec'],
  ['Gjakovë', 42.3803, 20.4308, 'gjakova,gjakove,djakovica'],
  ['Ferizaj', 42.3702, 21.1553, 'ferizaji,urosevac'],
  ['Gjilan', 42.4604, 21.4699, 'gjilani,gnjilane'],
  ['Mitrovicë', 42.8914, 20.8660, 'mitrovica,mitrovice'],
  ['Fushë Kosovë', 42.6375, 21.0960, 'fushe kosova,fushekosove,fushkosova,fushekosova,kosovo polje'],
  ['Suharekë', 42.3586, 20.8253, 'suhareka,suhareke,therande,theranda,suva reka'],
  ['Rahovec', 42.3994, 20.6547, 'rahoveci,orahovac'],
  ['Malishevë', 42.4822, 20.7458, 'malisheva,malisheve'],
  ['Drenas', 42.6253, 20.8935, 'drenasi,gllogoc,gllogovc,glogovac'],
  ['Skenderaj', 42.7467, 20.7889, 'skenderaji,srbica'],
  ['Vushtrri', 42.8231, 20.9675, 'vushtrria,vucitrn'],
  ['Podujevë', 42.9106, 21.1931, 'podujeva,podujeve'],
  ['Lipjan', 42.5217, 21.1258, 'lipjani,lipljan'],
  ['Obiliq', 42.6869, 21.0703, 'obiliqi,obilic'],
  ['Kaçanik', 42.2319, 21.2594, 'kacanik,kacaniku'],
  ['Shtime', 42.4331, 21.0397, 'shtimja,stimlje'],
  ['Dragash', 42.0611, 20.6528, 'dragashi'],
  ['Istog', 42.7808, 20.4875, 'istogu'],
  ['Klinë', 42.6211, 20.5778, 'klina,kline'],
  ['Deçan', 42.5403, 20.2878, 'decan,decani'],
  ['Viti', 42.3214, 21.3581, 'vitia,vitina'],
  ['Kamenicë', 42.5781, 21.5803, 'kamenica,kamenice'],
  ['Hani i Elezit', 42.1500, 21.2967, 'hani elezit,hani i elezit'],
  ['Shtërpcë', 42.2394, 21.0272, 'shterpce,strpce'],
  ['Mamushë', 42.3125, 20.7272, 'mamusha'],
  ['Junik', 42.4756, 20.2775, 'juniku'],
  ['Graçanicë', 42.6008, 21.1931, 'gracanica,gracanice'],
  ['Zveçan', 42.9075, 20.8403, 'zvecan'],
  ['Leposaviq', 43.1033, 20.8028, 'leposavic'],
  ['Zubin Potok', 42.9144, 20.6897, 'zubin potok'],
  ['Novobërdë', 42.6156, 21.4336, 'novoberde,novo brdo'],
].map(([name, lat, lng, al]) => ({ name, lat, lng, keys: [deacc(name), ...al.split(',')].map(k => deacc(k).replace(/[^a-z]/g, '')).filter(Boolean) }));
const CITY_KEYS = [...new Set(CITIES.flatMap(c => c.keys).filter(k => k.length >= 5))];
const titleCase = s => String(s || '').toLowerCase().replace(/(^|[\s-])\S/g, m => m.toUpperCase());
function canonCity(s) {
  const d = deacc(s).replace(/[^a-z]/g, ''); if (!d) return '';
  let best = '', bd = 9;
  for (const c of CITIES) for (const k of c.keys) {
    if (k === d) return c.name;
    const tol = d.length >= 8 ? 2 : d.length >= 5 ? 1 : 0;
    const dist = lev(k, d); if (dist <= tol && dist < bd) { bd = dist; best = c.name; }
  }
  return best || titleCase(String(s).trim());
}
const cityInfo = name => CITIES.find(c => c.name === canonCity(name)) || null;
function detectCity(text) {
  const toks = deacc(text).split(/[^a-z]+/).filter(t => t.length >= 4);
  for (const t of toks) for (const c of CITIES) for (const k of c.keys)
    if (k.length >= 5 && (k === t || (t.length >= 6 && lev(k, t) <= 1))) return c.name;
  return '';
}

/* ---------------- Emrat: pastrimi dhe ngjashmëria ---------------- */
const STOP = new Set(['e', 'i', 'te', 'rr', 'rruga', 'njesia', 'njesi', 'pn', 'nr', 'dhe', 'and', 'the', 'ortaku', 'ortaket', 'op', 'llc', 'shpk', 'sha', 'ltd', 'doo', 'ntp']);
function normName(s) {
  const t = deacc(s)
    .replace(/\bnjesi(a)?\s*\d+\b/g, ' ')
    .replace(/\bsh\.?\s*p\.?\s*k\.?(?![a-z])/g, ' ')
    .replace(/\bl\.?\s*l\.?\s*c\.?(?![a-z])/g, ' ')
    .replace(/\bd\.?\s*o\.?\s*o\.?(?![a-z])/g, ' ')
    .replace(/\bn\.?\s*t\.?\s*p\.?(?![a-z])/g, ' ')
    .replace(/\bo\.\s*p\.?(?![a-z])/g, ' ')
    .replace(/\bsh\.\s*a\.?(?![a-z])/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ');
  return t.split(' ').filter(w => w && !STOP.has(w) && !(w.length >= 5 && CITY_KEYS.some(k => k === w || (w.length >= 6 && lev(k, w) <= 1))));
}
function tokSim(a, b) {
  const A = [...new Set(a)], B = [...new Set(b)]; if (!A.length || !B.length) return 0;
  let inter = 0;
  for (const x of A) {
    if (B.includes(x)) { inter++; continue; }
    if (x.length >= 4 && B.some(y => y.length >= 4 && lev(x, y) <= 1)) inter += 0.8;
  }
  return 2 * inter / (A.length + B.length);
}
function triSim(a, b) {
  const grams = s => { const m = new Map(), p = '  ' + s + ' '; for (let i = 0; i < p.length - 2; i++) { const k = p.slice(i, i + 3); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = grams(a.join(' ')), B = grams(b.join(' '));
  let inter = 0, tot = 0;
  for (const [k, v] of A) { if (B.has(k)) inter += Math.min(v, B.get(k)); tot += v; }
  for (const v of B.values()) tot += v;
  return tot ? 2 * inter / tot : 0;
}
function nameSim(sa, sb) {
  const a = normName(sa), b = normName(sb); if (!a.length || !b.length) return 0;
  if (a.join(' ') === b.join(' ')) return 1;
  const da = a.filter(t => /\d/.test(t)).join(' '), db = b.filter(t => /\d/.test(t)).join(' ');
  let s = Math.max(tokSim(a, b), triSim(a, b));
  if (da && db && da !== db) return Math.min(s, 0.2);
  if (!!da !== !!db) s = Math.min(s, 0.6);
  return s;
}
function cleanQuery(t) {
  let s = String(t || '')
    .replace(/\bsh\.?\s*p\.?\s*k\.?/gi, ' ').replace(/\bl\.?\s*l\.?\s*c\.?/gi, ' ').replace(/\bo\.\s*p\.?/gi, ' ')
    .replace(/\bnj[eë]si[a]?\s*\d+/gi, ' ').replace(/[()&"]/g, ' ').replace(/[-–,]+/g, ' ');
  s = s.split(/\s+/).filter(w => { const d = deacc(w).replace(/[^a-z]/g, ''); return w && !(d.length >= 5 && CITY_KEYS.some(k => k === d || (d.length >= 6 && lev(k, d) <= 1))); }).join(' ');
  return s.trim();
}
const isAddressLike = s => /(^|[^a-z])(rr|rruga|rruge|sheshi|lagja|lagje|lagjja|bulevardi|blv|pn|p\.n)([^a-z]|$)/.test(deacc(s));

/* ---------------- Ruajtja ---------------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('rr.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rr.' + k, JSON.stringify(v)); return true; } catch { toast('Ruajtja dështoi — memoria e shfletuesit është plot?', 'err'); return false; } },
  del(k) { try { localStorage.removeItem('rr.' + k); } catch { /* */ } },
};
const DEFAULTS = {
  geminiKey: '', geminiModel: '', models: [], orsKey: '', aiWeb: true,
  depot: { name: 'Fushë Kosovë', lat: 42.6375, lng: 21.0960 },
  returnToDepot: true, serviceMin: 8, nav: 'google',
  waText: 'Përshëndetje! Jam rrugës me porosinë tuaj. Arrij për rreth {min} minuta.',
};
let S = Object.assign({}, DEFAULTS, store.get('settings', {}));
S.depot = Object.assign({}, DEFAULTS.depot, S.depot || {});
let BOOK = store.get('book', []);
let DAY = store.get('day', null);
let LOG = store.get('log', []);
const saveS = () => store.set('settings', S);
const saveBook = () => store.set('book', BOOK);
const saveDay = () => { if (DAY) store.set('day', DAY); else store.del('day'); };
const saveLog = () => store.set('log', LOG);
const byId = id => DAY?.stops?.find(s => s.id === id) || null;
const newDay = () => { DAY = { date: todayISO(), lines: [], stops: [], route: null, printedTotal: null, listDate: '' }; saveDay(); };

/* ---------------- UI: njoftime, fletë, pritje ---------------- */
let toastTimer;
function toast(msg, type = '', action) {
  const el = $('#toast'); if (!el) return;
  el.className = 'toast on ' + type;
  el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button class="tbtn">${esc(action.label)}</button>` : '');
  if (action) el.querySelector('.tbtn').onclick = () => { el.className = 'toast'; action.run(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = 'toast'; }, action ? 6500 : 3400);
}
function busy(text) {
  let el = $('#busy');
  if (!el) { el = document.createElement('div'); el.id = 'busy'; el.className = 'busy'; document.body.appendChild(el); }
  el.innerHTML = `<div class="busy-card" role="status"><div class="spin"></div><p>${esc(text)}</p></div>`; el.hidden = false;
}
function unbusy() { const el = $('#busy'); if (el) el.hidden = true; }
let sheetCleanup = null;
function openSheet(title, html, mount) {
  closeSheet();
  $('#sheet-title').textContent = title; $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false; document.body.classList.add('noscroll');
  $('.sheet-card').scrollTop = 0;
  sheetCleanup = mount ? mount($('#sheet-body')) : null;
}
function closeSheet() {
  const f = sheetCleanup; sheetCleanup = null;
  if (typeof f === 'function') { try { f(); } catch (e) { console.warn(e); } }
  $('#sheet').hidden = true; $('#sheet-body').innerHTML = ''; document.body.classList.remove('noscroll');
}
function ask(title, text, okLabel = 'Po', cancelLabel = 'Anulo', danger = false) {
  return new Promise(res => {
    let answered = false;
    openSheet(title, `<p class="lead">${esc(text)}</p><div class="row end"><button class="btn" data-a="no">${esc(cancelLabel)}</button><button class="btn ${danger ? 'danger' : 'pri'}" data-a="yes">${esc(okLabel)}</button></div>`, body => {
      body.querySelector('[data-a=yes]').onclick = () => { answered = true; closeSheet(); res(true); };
      body.querySelector('[data-a=no]').onclick = () => closeSheet();
      return () => { if (!answered) res(false); };
    });
  });
}
function errText(e) {
  const m = String(e?.message || e || 'Gabim i panjohur');
  if (e?.attempts?.length && e?.status === 408) return 'Modelet e Gemini nuk u përgjigjën në kohë — zakonisht janë të mbingarkuara për pak minuta. Provo përsëri.';
  if (e?.status === 503 || /high demand|overloaded|UNAVAILABLE/i.test(m)) return 'Modelet e Gemini janë të mbingarkuara për momentin (te Google). Provo përsëri pas 1–2 minutash.';
  if (e?.status === 429 || /quota|RESOURCE_EXHAUSTED|rate limit/i.test(m)) return 'U arrit kufiri falas i Gemini për momentin. Provo pas 1–2 minutash ose zgjidh një model tjetër te Cilësimet.';
  if (e?.status === 404 || /is not found|not supported for generateContent/i.test(m)) return S.geminiModel ? `Modeli "${S.geminiModel}" nuk punon me këtë çelës. Te Cilësimet zgjidh “Automatik”.` : 'Asnjë model i Gemini nuk u gjet për këtë çelës. Te Cilësimet shtyp butonin e modeleve.';
  if ((e?.status === 400 && /API key/i.test(m)) || e?.status === 401 || (e?.status === 403 && /key|permission/i.test(m))) return 'Çelësi nuk pranohet. Kontrolloje te Cilësimet.';
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'S’ka lidhje me internetin.';
  return m;
}
function showError(title, e, retry) {
  const det = e?.attempts?.length ? `<div class="note warn">${ic('warn')}<div><b>Modelet që u provuan:</b><br>${e.attempts.map(esc).join('<br>')}</div></div>` : '';
  openSheet(title, `<p class="lead">${esc(errText(e))}</p>${det}<div class="row end mt"><button class="btn" data-a="c">Mbyll</button>${retry ? '<button class="btn pri" data-a="r">Provo përsëri</button>' : ''}</div>`, body => {
    body.querySelector('[data-a=c]').onclick = closeSheet;
    if (retry) body.querySelector('[data-a=r]').onclick = () => { closeSheet(); retry(); };
  });
}
function openUrl(u) {
  if (/^https?:/i.test(u)) { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); }
  else location.href = u;
}
async function shareOrDownload(blob, name) {
  try {
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

/* ---------------- Rrjeti ---------------- */
async function fetchJSON(url, opts = {}, ms = 20000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    const txt = await r.text(); let data = null;
    try { data = txt ? JSON.parse(txt) : null; } catch { data = null; }
    if (!r.ok) {
      const em = data?.error?.message || (typeof data?.error === 'string' ? data.error : '') || data?.message || ('HTTP ' + r.status);
      const err = new Error(String(em)); err.status = r.status; throw err;
    }
    return data;
  } catch (e) {
    if (e.name === 'AbortError') { const t = new Error('Koha mbaroi — interneti është i dobët ose shërbimi nuk po përgjigjet.'); t.status = 408; throw t; }
    throw e;
  } finally { clearTimeout(t); }
}

/* ---------------- Gemini (AI) ---------------- */
function parseLooseJSON(t) {
  const s = String(t).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(s); } catch { /* */ }
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* */ } }
  const c = s.indexOf('['), d = s.lastIndexOf(']');
  if (c >= 0 && d > c) { try { return { rreshtat: JSON.parse(s.slice(c, d + 1)) }; } catch { /* */ } }
  throw new Error('Përgjigja e AI-së nuk u kuptua. Provo përsëri ose me një foto më të qartë.');
}
/* Modelet provohen me radhë: nëse njëri është i zënë (503), pa kuotë (429) ose s'ekziston (404), kalohet te tjetri. */
const MODEL_PREF = ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.7-flash', 'gemini-3.1-flash-lite', 'gemini-3.5-flash'];
let LAST_USED = '';
function modelChain() {
  const avail = S.models?.length ? new Set(S.models) : null, chain = [];
  const add = m => { if (m && !chain.includes(m) && (!avail || avail.has(m))) chain.push(m); };
  if (S.geminiModel) chain.push(S.geminiModel.replace(/^models\//, ''));
  add(S.lastModel); MODEL_PREF.forEach(add);
  if (!chain.length) chain.push('gemini-flash-latest');
  return chain.slice(0, 6);
}
let modelsTried = false;
async function ensureModels() {
  if (S.models?.length || modelsTried || !S.geminiKey) return;
  modelsTried = true;
  try { S.models = await listModels(); saveS(); } catch (e) { if ([400, 401, 403].includes(e.status)) throw e; }
}
async function gemini(parts, { json = true, web = false, timeout = 45000 } = {}) {
  if (!S.geminiKey) throw new Error('Mungon çelësi i Gemini. Vendose te Cilësimet.');
  const body = { contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.1 } };
  if (json && !web) body.generationConfig.responseMimeType = 'application/json';
  if (web) body.tools = [{ google_search: {} }];
  await ensureModels();
  let last; const tried = [];
  for (const model of modelChain()) {
    for (let attempt = 0; attempt < 1; attempt++) {
      try {
        const data = await fetchJSON(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': S.geminiKey }, body: JSON.stringify(body),
        }, timeout);
        const cand = data?.candidates?.[0];
        const text = (cand?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (!text) throw new Error('Gemini nuk ktheu përgjigje (' + (cand?.finishReason || data?.promptFeedback?.blockReason || 'bosh') + ').');
        LAST_USED = model; if (S.lastModel !== model) { S.lastModel = model; saveS(); }
        return json ? parseLooseJSON(text) : text;
      } catch (e) {
        last = e;
        tried.push(model + ': ' + (e.status === 503 ? 'i zënë (503)' : e.status === 408 ? 'nuk u përgjigj' : e.status === 429 ? 'pa kuotë (429)' : e.status === 404 ? 's’ekziston (404)' : (e.status || '') + ' ' + String(e.message).slice(0, 60)));
      }
    }
    if (![404, 408, 429, 500, 502, 503, 504].includes(last?.status)) { last.attempts = tried; throw last; }
  }
  if (last) last.attempts = tried;
  throw last;
}
async function listModels() {
  const d = await fetchJSON('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': S.geminiKey } }, 12000);
  return (d?.models || [])
    .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace(/^models\//, ''))
    .filter(id => !/(tts|image|live|embed|aqa|audio|veo|imagen|robotics|computer|learnlm|gemma|native|nano|lyria|antigravity|deep-research|transcribe|customtools)/i.test(id));
}
function pickDefaultModel(ids) {
  for (const p of [/^gemini-flash-latest$/, /^gemini-flash-lite-latest$/, /hydrogen/, /flash(?!-lite)/, /flash-lite/, /^gemini/]) {
    const f = ids.find(id => p.test(id)); if (f) return f;
  }
  return ids[0] || '';
}
function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Fotoja nuk u hap. Provo një foto JPG ose PNG.')); i.src = src; });
}
async function prepImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImg(url);
    const max = 2000, w = img.naturalWidth, h = img.naturalHeight, sc = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return { mime: 'image/jpeg', b64: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}
const LIST_PROMPT = `Kjo është foto e një liste shpërndarjeje mallrash (p.sh. "Lista e mallrave për ditë") nga Kosova.
Lexo ÇDO rresht dërgese dhe kthe VETËM JSON në këtë formë:
{"data":"DD/MM/YYYY ose null","total":numër ose null,"rreshtat":[{"nr":numër ose null,"fatura":"numri i faturës","marresi":"emri i marrësit (rreshti i parë)","njesia":"rreshti i dytë nën marrësin (njësia/pika ose adresa), bosh nëse s'ka","qyteti":"qyteti nga kolona Qytet","vlera":numër}]}
Rregulla:
- Kopjo tekstin saktësisht si në letër. Mos shpik rreshta dhe mos i bashko rreshtat.
- "vlera" me pikë dhjetore, p.sh. 108.80.
- Nëse emri i qytetit është ngjitur me emrin e marrësit (p.sh. "...O.P.-PrizrePRIZREN"), vendose emrin te "marresi" dhe qytetin te "qyteti".
- "total" = shuma "Total" në fund të listës, nëse duket në këtë foto; përndryshe null.
- Injoro kolonat "Përshkrim" dhe "Bruto".`;
async function readListImage(img) {
  return gemini([{ text: LIST_PROMPT }, { inlineData: { mimeType: img.mime, data: img.b64 } }], { json: true, timeout: 50000 });
}
async function askAI(s) {
  const prompt = `Jam shofer shpërndarjeje në Kosovë dhe duhet të gjej vendin e saktë të këtij klienti:
- Marrësi (emri juridik): ${s.company || s.title}
- Pika / njësia: ${s.title}${s.address ? `\n- Adresa në listë: ${s.address}` : ''}
- Qyteti: ${s.city || 'i panjohur'}
Thuaj çfarë biznesi është (emri tregtar që përdoret në tabelë ose në Google Maps), llojin, adresën e mundshme dhe disa kërkime të shkurtra për hartë.
Kthe VETËM JSON: {"emri_tregtar":"","lloji":"","adresa":"","telefoni":"","lat":null,"lng":null,"kerkime":["",""],"besueshmeria":"e lartë|mesatare|e ulët","shpjegim":"1–2 fjali në shqip"}
Rregulla: mos shpik koordinata ose numra telefoni — vendosi vetëm nëse i gjen me siguri, përndryshe null ose bosh. "kerkime" = 2–4 kërkime të shkurtra (emri tregtar + qyteti, rruga + qyteti).`;
  let web = !!S.aiWeb, res;
  try { res = await gemini([{ text: prompt }], { json: true, web, timeout: 35000 }); }
  catch (e) {
    if (web && ![401, 403, 429].includes(e.status)) { web = false; res = await gemini([{ text: prompt }], { json: true, web: false, timeout: 35000 }); }
    else throw e;
  }
  res = res && typeof res === 'object' ? res : {};
  res._web = web; return res;
}

/* ---------------- Harta: kërkimi i vendeve ---------------- */
let nomLast = 0;
async function nominatim(q) {
  const wait = nomLast + 1100 - Date.now(); if (wait > 0) await sleep(wait); nomLast = Date.now();
  const u = new URL('https://nominatim.openstreetmap.org/search');
  u.searchParams.set('format', 'jsonv2'); u.searchParams.set('q', q); u.searchParams.set('limit', '8');
  u.searchParams.set('viewbox', `${BB.w},${BB.n},${BB.e},${BB.s}`); u.searchParams.set('bounded', '1'); u.searchParams.set('accept-language', 'sq,en');
  return fetchJSON(u.toString(), {}, 15000);
}
const AREA_TYPES = new Set(['city', 'town', 'municipality', 'county', 'state', 'country', 'region', 'district', 'administrative']);
async function geoSearch(q, cityName) {
  q = String(q || '').trim(); if (!q) return [];
  const c = cityInfo(cityName), out = [], jobs = [];
  if (S.orsKey) jobs.push((async () => {
    const u = new URL('https://api.openrouteservice.org/geocode/search');
    u.searchParams.set('api_key', S.orsKey); u.searchParams.set('text', q); u.searchParams.set('size', '8');
    u.searchParams.set('boundary.rect.min_lon', BB.w); u.searchParams.set('boundary.rect.max_lon', BB.e);
    u.searchParams.set('boundary.rect.min_lat', BB.s); u.searchParams.set('boundary.rect.max_lat', BB.n);
    if (c) { u.searchParams.set('focus.point.lat', c.lat); u.searchParams.set('focus.point.lon', c.lng); }
    const r = await fetchJSON(u.toString(), {}, 15000);
    for (const f of r?.features || []) {
      const p = f.properties || {};
      if (['locality', 'localadmin', 'county', 'region', 'macroregion', 'country', 'macrocounty'].includes(p.layer)) continue;
      out.push({ name: p.name || '', label: p.label || '', lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], src: 'ORS' });
    }
  })().catch(e => console.warn('ORS geocode', e)));
  jobs.push((async () => {
    const r = await nominatim(q);
    for (const p of r || []) {
      if (AREA_TYPES.has(p.addresstype) || (p.category === 'boundary')) continue;
      out.push({ name: p.name || String(p.display_name || '').split(',')[0], label: p.display_name || '', lat: +p.lat, lng: +p.lon, src: 'OSM' });
    }
  })().catch(e => console.warn('Nominatim', e)));
  await Promise.all(jobs);
  const res = [];
  for (const r of out) {
    if (!inKosovo(r.lat, r.lng) || res.some(x => hav(x, r) < 0.04)) continue;
    r.dist = c ? hav(c, r) : null; r.score = nameSim(q, r.name || r.label);
    res.push(r);
  }
  res.sort((a, b) => (b.score - a.score) || ((a.dist ?? 0) - (b.dist ?? 0)));
  return res.slice(0, 8);
}
const shortLabel = s => String(s || '').split(',').slice(1, 3).join(',').trim();
function parseCoords(input) {
  const s = String(input || '').trim(); if (!s) return null;
  const pats = [/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /[?&](?:q|ll|query|destination|daddr|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i, /(-?\d{1,2}\.\d{3,})\s*[,;\s]\s*(-?\d{1,3}\.\d{3,})/];
  for (const p of pats) { const m = s.match(p); if (m) { const lat = +m[1], lng = +m[2]; if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng }; } }
  const d = s.match(/(\d+)°\s*(\d+)['’′]\s*([\d.]+)["”″]?\s*([NS])[\s,]*(\d+)°\s*(\d+)['’′]\s*([\d.]+)["”″]?\s*([EW])/i);
  if (d) {
    const lat = (+d[1] + d[2] / 60 + d[3] / 3600) * (/s/i.test(d[4]) ? -1 : 1), lng = (+d[5] + d[6] / 60 + d[7] / 3600) * (/w/i.test(d[8]) ? -1 : 1);
    return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
  }
  return null;
}
const gmSearchUrl = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/* ---------------- Rruga: distancat dhe renditja ---------------- */
async function getMatrix(points) {
  const n = points.length;
  if (S.orsKey && n <= 59) {
    try {
      const r = await fetchJSON('https://api.openrouteservice.org/v2/matrix/driving-car', {
        method: 'POST', headers: { Authorization: S.orsKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ locations: points.map(p => [p.lng, p.lat]), metrics: ['duration', 'distance'], units: 'km' }),
      }, 25000);
      if (r?.durations?.length === n) {
        const dur = r.durations, km = r.distances || points.map(() => []);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          if (dur[i][j] == null) dur[i][j] = i === j ? 0 : approxDur(points[i], points[j]);
          if (km[i][j] == null) km[i][j] = i === j ? 0 : approxKm(points[i], points[j]);
        }
        return { dur, km, method: 'ors' };
      }
    } catch (e) { console.warn('ORS matrix', e); toast('OpenRouteService nuk u përgjigj — po përdor distanca të përafërta.', 'warn'); }
  }
  const dur = [], km = [];
  for (let i = 0; i < n; i++) { dur.push([]); km.push([]); for (let j = 0; j < n; j++) { km[i][j] = i === j ? 0 : approxKm(points[i], points[j]); dur[i][j] = i === j ? 0 : approxDur(points[i], points[j]); } }
  return { dur, km, method: 'approx' };
}
async function getGeometry(points) {
  if (!S.orsKey || points.length < 2 || points.length > 50) return null;
  try {
    const r = await fetchJSON('https://api.openrouteservice.org/v2/directions/driving-car/geojson', {
      method: 'POST', headers: { Authorization: S.orsKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ coordinates: points.map(p => [p.lng, p.lat]), radiuses: points.map(() => 2000), instructions: false }),
    }, 30000);
    let c = r?.features?.[0]?.geometry?.coordinates; if (!c?.length) return null;
    const step = Math.ceil(c.length / 3000); if (step > 1) c = c.filter((_, i) => i % step === 0 || i === c.length - 1);
    return c.map(([lng, lat]) => [+lat.toFixed(5), +lng.toFixed(5)]);
  } catch (e) { console.warn('ORS directions', e); return null; }
}
function heldKarp(D, n, endCost) {
  const N = 1 << n, dp = new Float64Array(N * n).fill(Infinity), par = new Int8Array(N * n).fill(-1);
  for (let i = 0; i < n; i++) dp[(1 << i) * n + i] = D[0][i + 1];
  for (let m = 1; m < N; m++) for (let i = 0; i < n; i++) {
    if (!(m & (1 << i))) continue; const v = dp[m * n + i]; if (v === Infinity) continue;
    for (let j = 0; j < n; j++) {
      if (m & (1 << j)) continue; const m2 = m | (1 << j), c = v + D[i + 1][j + 1];
      if (c < dp[m2 * n + j]) { dp[m2 * n + j] = c; par[m2 * n + j] = i; }
    }
  }
  const full = N - 1; let best = Infinity, last = -1;
  for (let i = 0; i < n; i++) { const c = dp[full * n + i] + endCost(i + 1); if (c < best) { best = c; last = i; } }
  const seq = []; let m = full, i = last;
  while (i !== -1) { seq.push(i + 1); const p = par[m * n + i]; m &= ~(1 << i); i = p; }
  return seq.reverse();
}
function nearestSeq(D, n) {
  const left = new Set(Array.from({ length: n }, (_, i) => i + 1)), seq = []; let cur = 0;
  while (left.size) { let b = -1, bc = Infinity; for (const j of left) if (D[cur][j] < bc) { bc = D[cur][j]; b = j; } seq.push(b); left.delete(b); cur = b; }
  return seq;
}
/* Kostoja = koha e plotë: vozitja + pritja deri sa të hapet lokali + koha në ndalesë + kthimi. */
function solveRoute(D, { endCost, svc, opens, t0 }) {
  const n = D.length - 1;
  const cost = seq => { let t = t0, prev = 0; for (const s of seq) { t += D[prev][s]; const o = opens[s]; if (o != null && t < o) t = o; t += svc; prev = s; } return t - t0 + endCost(prev); };
  if (n <= 0) return { seq: [], cost: endCost(0) };
  const improve = seq0 => {
    let seq = seq0.slice(), c = cost(seq), better = true, guard = 0;
    while (better && guard++ < 100) {
      better = false;
      for (let i = 0; i < seq.length - 1; i++) for (let k = i + 1; k < seq.length; k++) {
        const s2 = seq.slice(0, i).concat(seq.slice(i, k + 1).reverse(), seq.slice(k + 1)), c2 = cost(s2);
        if (c2 < c - 0.5) { seq = s2; c = c2; better = true; }
      }
      for (let len = 1; len <= 3; len++) for (let i = 0; i + len <= seq.length; i++) {
        const seg = seq.slice(i, i + len), rest = seq.slice(0, i).concat(seq.slice(i + len));
        for (let j = 0; j <= rest.length; j++) {
          if (j === i) continue;
          const s2 = rest.slice(0, j).concat(seg, rest.slice(j)), c2 = cost(s2);
          if (c2 < c - 0.5) { seq = s2; c = c2; better = true; break; }
        }
      }
    }
    return { seq, cost: c };
  };
  const all = Array.from({ length: n }, (_, i) => i + 1), starts = [];
  if (n <= 13) starts.push(heldKarp(D, n, endCost));
  starts.push(nearestSeq(D, n));
  let seed = 20261203; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let r = 0; r < (n <= 13 ? 6 : 30); r++) { const a = all.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } starts.push(a); }
  let best = null; for (const s0 of starts) { const r = improve(s0); if (!best || r.cost < best.cost) best = r; }
  return best;
}

/* ---------------- GPS dhe ekrani ndezur ---------------- */
let HERE = null, watchId = null, wakeLock = null;
function getPos(timeout = 15000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Ky telefon nuk e lejon vendndodhjen.'));
    navigator.geolocation.getCurrentPosition(p => { HERE = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; res(HERE); },
      e => rej(new Error(e.code === 1 ? 'Leja për vendndodhjen u refuzua. Lejoje te cilësimet e telefonit për shfletuesin.' : 'Vendndodhja nuk u gjet. Provo përsëri në vend të hapur.')),
      { enableHighAccuracy: true, timeout, maximumAge: 15000 });
  });
}
function startWatch() {
  if (watchId != null || !navigator.geolocation) return;
  watchId = navigator.geolocation.watchPosition(p => { HERE = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, t: Date.now() }; onMove(); }, () => { /* */ }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
}
function stopWatch() { if (watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId); watchId = null; }
const distText = d => d < 1 ? Math.round(d * 1000) + ' m larg' : d.toFixed(1).replace('.', ',') + ' km larg';
function onMove() {
  const n = nextStop(), el = $('#next-dist');
  if (n && el && HERE) { const d = hav(HERE, n); el.textContent = d < 0.15 ? 'Je te vendi' : distText(d); $('#next-card')?.classList.toggle('near', d < 0.15); }
  if (MAP) updateMeMarker();
}
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* disa telefona nuk e lejojnë */ }
}

/* ---------------- Libri i adresave ---------------- */
function bookCandidates(s) {
  const res = [];
  for (const e of BOOK) {
    let best = 0;
    for (const en of [e.name, ...(e.aliases || [])]) best = Math.max(best, nameSim(s.title, en));
    if (e.city && s.city && canonCity(e.city) !== canonCity(s.city)) best *= 0.5;
    if (best >= 0.45) res.push({ e, score: best });
  }
  return res.sort((a, b) => b.score - a.score);
}
function applyEntry(s, e) { Object.assign(s, { lat: e.lat, lng: e.lng, bookId: e.id, verified: !!e.verified, phone: e.phone || s.phone || '', opens: e.opens || '', notes: e.notes || '' }); }
function autoMatch(s) {
  if (s.lat != null && s.bookId && BOOK.some(b => b.id === s.bookId)) return;
  const c = bookCandidates(s);
  s.cands = c.slice(0, 4).map(x => ({ bookId: x.e.id, score: Math.round(x.score * 100) / 100 }));
  if (c[0] && c[0].score >= 0.86) applyEntry(s, c[0].e);
}
function linkEntry(s, e) {
  e.aliases = e.aliases || [];
  if (nameSim(s.title, e.name) < 0.86 && !e.aliases.some(a => nameSim(a, s.title) >= 0.95)) e.aliases.push(s.title);
  applyEntry(s, e); saveBook(); markDirty(); saveDay();
}
function readExtras(body) {
  if (!body) return {};
  const g = sel => { const el = body.querySelector(sel); return el ? el.value.trim() : null; };
  const out = {}, phone = g('#ls-phone'), opens = g('#ls-opens'), notes = g('#ls-notes');
  if (phone != null) out.phone = phone;
  if (opens != null) out.opens = normHM(opens);
  if (notes != null) out.notes = notes;
  return out;
}
function saveLocation(s, p, opt = {}) {
  if (!inKosovo(p.lat, p.lng)) { toast('Kjo pikë del jashtë Kosovës — kontrolloje.', 'err'); return false; }
  const x = readExtras($('#sheet-body'));
  let e = s.bookId ? BOOK.find(b => b.id === s.bookId) : null;
  if (!e) { e = { id: uid(), name: s.title, aliases: [], company: s.company || '', address: s.address || '', city: s.city || '', created: Date.now(), visits: 0 }; BOOK.push(e); }
  Object.assign(e, { lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6), verified: !!opt.verified, updated: Date.now() });
  if (x.phone != null) e.phone = x.phone || e.phone || opt.phone || ''; else if (opt.phone && !e.phone) e.phone = opt.phone;
  if (x.opens != null) e.opens = x.opens; if (x.notes != null) e.notes = x.notes;
  saveBook(); applyEntry(s, e); markDirty(); saveDay();
  return true;
}
function markDirty() { if (DAY?.route) DAY.route.dirty = true; }
function normEntry(x) {
  return { id: x.id || uid(), name: String(x.name), aliases: Array.isArray(x.aliases) ? x.aliases.map(String) : [], company: x.company || '', address: x.address || '', city: canonCity(x.city || ''), lat: +x.lat, lng: +x.lng, phone: x.phone || '', opens: normHM(x.opens || ''), notes: x.notes || '', verified: !!x.verified, visits: +x.visits || 0, lastVisit: x.lastVisit || null, created: x.created || Date.now() };
}

/* ---------------- Dita: lista → ndalesat ---------------- */
function cleanLine(r) {
  if (!r || typeof r !== 'object') return null;
  const marresi = String(r.marresi ?? r.recipient ?? '').trim(), njesia = String(r.njesia ?? r.unit ?? '').trim();
  if (!marresi && !njesia) return null;
  const nr = parseInt(r.nr, 10);
  return { id: uid(), nr: isFinite(nr) ? nr : null, fatura: String(r.fatura ?? r.invoice ?? '').trim(), marresi, njesia, qyteti: canonCity(r.qyteti || r.city || '') || detectCity(marresi + ' ' + njesia), vlera: num(r.vlera ?? r.value) };
}
function makeTitle(l) {
  const m = (l.marresi || '').trim(), n = (l.njesia || '').trim();
  if (!n) return { title: m, sub: '', company: m, address: '' };
  if (!m) return { title: n, sub: '', company: '', address: '' };
  if (isAddressLike(n)) return { title: m, sub: n, company: m, address: n };
  if (normName(n).join(' ') === normName(m).join(' ')) return { title: m, sub: '', company: m, address: '' };
  return { title: n, sub: m, company: m, address: '' };
}
function buildStops() {
  const groups = new Map();
  for (const l of DAY.lines) {
    const t = makeTitle(l), city = canonCity(l.qyteti || detectCity(t.title + ' ' + t.sub));
    const key = normName(t.title).join(' ') + '|' + city;
    let g = groups.get(key);
    if (!g) { g = { id: uid(), key, ...t, city, invoices: [], total: 0, status: 'pending' }; groups.set(key, g); }
    g.invoices.push({ fatura: l.fatura, vlera: l.vlera, nr: l.nr }); g.total += l.vlera || 0;
  }
  const prev = new Map((DAY.stops || []).map(s => [s.key, s]));
  DAY.stops = [...groups.values()].map(s => { const p = prev.get(s.key); if (p && p.lat != null) Object.assign(s, { lat: p.lat, lng: p.lng, bookId: p.bookId, verified: p.verified, phone: p.phone, opens: p.opens, notes: p.notes }); return s; });
  DAY.stops.forEach(autoMatch);
  DAY.route = null; saveDay(); render();
  const miss = DAY.stops.filter(s => s.lat == null).length;
  toast(`${DAY.stops.length} ndalesa · ${DAY.stops.length - miss} u gjetën në libër`, miss ? 'warn' : 'ok');
  if (miss) prefetchCandidates();
}
let prefetching = false;
async function prefetchCandidates() {
  if (prefetching) return; prefetching = true;
  try {
    for (const s of DAY?.stops || []) {
      if (!DAY || s.lat != null || s.geo) continue;
      try { s.geo = await geoSearch(cleanQuery(s.title) + ' ' + (s.city || ''), s.city); } catch { s.geo = []; }
      saveDay(); if (VIEW === 'sot' && phase() === 'locate' && $('#sheet').hidden) renderSot();
    }
  } finally { prefetching = false; }
}
function phase() {
  if (!DAY) return 'start';
  if (DAY.route) return 'route';
  if (DAY.stops?.length) return 'locate';
  if (DAY.lines?.length) return 'review';
  return 'start';
}
async function handleImages(fileList) {
  const files = Array.from(fileList || []).filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp)$/i.test(f.name));
  if (!files.length) return;
  if (!S.geminiKey) { toast('Për leximin e fotos vendos çelësin e Gemini te Cilësimet.', 'err'); show('cil'); return; }
  if (!DAY) newDay();
  let added = 0;
  for (let i = 0; i < files.length; i++) {
    busy(files.length > 1 ? `Po lexoj listën… (foto ${i + 1} nga ${files.length})` : 'Po lexoj listën…');
    try {
      const res = await readListImage(await prepImage(files[i]));
      const rows = (res.rreshtat || res.rows || res.lines || []).map(cleanLine).filter(Boolean);
      for (const r of rows) { if (r.fatura && DAY.lines.some(l => l.fatura && l.fatura === r.fatura)) continue; DAY.lines.push(r); added++; }
      const t = num(res.total); if (t != null) DAY.printedTotal = t;
      if (res.data && res.data !== 'null') DAY.listDate = String(res.data);
      saveDay();
    } catch (e) { unbusy(); render(); showError('Leximi i fotos dështoi', e, () => handleImages(files.slice(i))); return; }
  }
  unbusy();
  DAY.lines.sort((a, b) => (a.nr ?? 999) - (b.nr ?? 999)); saveDay(); render();
  toast(added ? `U lexuan ${added} rreshta. Kontrolloji.` : 'Nuk u gjet asnjë rresht i ri në foto.', added ? 'ok' : 'warn');
}

/* ---------------- Optimizimi ---------------- */
async function optimize(fromHere = false) {
  if (!DAY) return;
  const located = DAY.stops.filter(s => s.lat != null), missing = DAY.stops.length - located.length;
  if (!located.length) return toast('Asnjë ndalesë s’ka lokacion ende.', 'warn');
  if (missing && !DAY.route && !(await ask('Disa ndalesa pa lokacion', `${missing} ndalesa nuk kanë ende lokacion dhe do të mbeten jashtë rrugës. Mund t'i gjesh më vonë dhe ta rendisësh sërish.`, 'Vazhdo'))) return;
  const keep = DAY.route ? DAY.route.order.filter(id => { const s = byId(id); return s && s.status !== 'pending'; }) : [];
  const pending = located.filter(s => !s.status || s.status === 'pending');
  const depot = { lat: S.depot.lat, lng: S.depot.lng };
  let start = depot, startIsDepot = true;
  if (fromHere) {
    busy('Po marr vendndodhjen…');
    try { const p = await getPos(10000); start = { lat: p.lat, lng: p.lng }; startIsDepot = false; }
    catch { const last = keep.map(byId).filter(s => s && s.status === 'done').pop(); if (last) { start = { lat: last.lat, lng: last.lng }; startIsDepot = false; } toast('GPS nuk u gjet — po nis nga ndalesa e fundit.', 'warn'); }
  }
  busy('Po llogaris rrugën më të shkurtër…');
  try {
    const ret = !!S.returnToDepot, pts = [start, ...pending.map(s => ({ lat: s.lat, lng: s.lng }))];
    let endIdx = null; if (ret) { if (startIsDepot) endIdx = 0; else { pts.push(depot); endIdx = pts.length - 1; } }
    const M = await getMatrix(pts), n = pending.length, D = [];
    for (let i = 0; i <= n; i++) D.push(M.dur[i].slice(0, n + 1));
    const opens = [null, ...pending.map(s => parseHM(s.opens))], t0 = nowSec(), svc = (+S.serviceMin || 0) * 60;
    const sol = solveRoute(D, { endCost: i => endIdx == null ? 0 : M.dur[i][endIdx], svc, opens, t0 });
    const ids = ['START', ...pending.map(s => s.id)]; if (endIdx != null && !startIsDepot) ids.push('END');
    DAY.route = {
      order: [...keep, ...sol.seq.map(i => pending[i - 1].id)], eta: {}, t0, start, startIsDepot, ret,
      method: M.method, mat: { ids, dur: M.dur.map(r => r.map(v => Math.round(v))), km: M.km.map(r => r.map(v => Math.round(v * 100) / 100)) },
      computedAt: Date.now(), geometry: null, started: keep.some(id => byId(id)?.status === 'done'), dirty: false,
    };
    recomputeETA(); saveDay();
    const gpts = [start, ...sol.seq.map(i => pending[i - 1]), ...(ret ? [depot] : [])];
    DAY.route.geometry = await getGeometry(gpts); saveDay();
  } catch (e) { unbusy(); showError('Rruga nuk u llogarit', e, () => optimize(fromHere)); return; }
  unbusy(); render(); window.scrollTo(0, 0);
  toast(DAY.route.method === 'ors' ? 'Rruga u rendit me distancat reale.' : 'Rruga u rendit (distanca të përafërta).', 'ok');
}
function recomputeETA() {
  const R = DAY?.route; if (!R) return;
  const ids = R.mat?.ids || [];
  const pt = id => id === 'START' ? R.start : id === 'END' ? S.depot : byId(id);
  const ix = id => { let k = ids.indexOf(id); if (k < 0 && id === 'END' && R.startIsDepot) k = 0; return k; };
  const leg = (a, b, which) => { const i = ix(a), j = ix(b); const m = R.mat?.[which]; if (i >= 0 && j >= 0 && m?.[i]?.[j] != null) return m[i][j]; const pa = pt(a), pb = pt(b); return pa && pb ? (which === 'dur' ? approxDur(pa, pb) : approxKm(pa, pb)) : 0; };
  const svc = (+S.serviceMin || 0) * 60;
  let t = R.t0, prev = 'START', km = 0, drive = 0, first = true; R.eta = {};
  for (const id of R.order) {
    const s = byId(id); if (!s || s.status === 'skipped' || s.lat == null) continue;
    km += leg(prev, id, 'km'); drive += leg(prev, id, 'dur');
    if (s.status === 'done') { t = secOf(s.doneAt); prev = id; continue; }
    if (first && R.started) t = Math.max(t, nowSec());
    first = false;
    t += leg(prev, id, 'dur'); const o = parseHM(s.opens); if (o != null && t < o) t = o;
    R.eta[id] = t; t += svc; prev = id;
  }
  if (R.ret) { km += leg(prev, 'END', 'km'); drive += leg(prev, 'END', 'dur'); t += leg(prev, 'END', 'dur'); }
  R.km = km; R.drive = drive; R.end = t;
}
async function refreshGeometry() {
  const R = DAY?.route; if (!R || !S.orsKey) return;
  const pts = [R.start, ...R.order.map(byId).filter(s => s && s.status !== 'skipped' && s.lat != null), ...(R.ret ? [S.depot] : [])];
  const g = await getGeometry(pts); if (DAY?.route === R) { R.geometry = g; saveDay(); if (VIEW === 'harta') drawMap(false); }
}
const nextStop = () => { const R = DAY?.route; if (!R) return null; for (const id of R.order) { const s = byId(id); if (s && s.status === 'pending' && s.lat != null) return s; } return null; };

/* ---------------- Veprimet gjatë rrugës ---------------- */
function openNav(s, app = S.nav) {
  if (!s || s.lat == null) return toast('Kjo ndalesë s’ka lokacion.', 'err');
  const ll = `${s.lat},${s.lng}`;
  if (app === 'waze') return openUrl(`https://waze.com/ul?ll=${ll}&navigate=yes`);
  if (app === 'apple') return openUrl(`https://maps.apple.com/?daddr=${ll}&dirflg=d`);
  openUrl(`https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=driving&dir_action=navigate`);
}
function openGroup() {
  const R = DAY?.route; if (!R) return;
  const list = R.order.map(byId).filter(s => s && s.status === 'pending' && s.lat != null); if (!list.length) return;
  const chunk = list.slice(0, 9), dest = chunk[chunk.length - 1], wps = chunk.slice(0, -1).map(p => `${p.lat},${p.lng}`).join('|');
  openUrl(`https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving${wps ? '&waypoints=' + encodeURIComponent(wps) : ''}`);
  toast(`Google Maps u hap me ${chunk.length} ndalesat e radhës.${list.length > 9 ? ' Pastaj kthehu këtu për të tjerat.' : ''}`);
}
const telNum = p => String(p || '').replace(/[^\d+]/g, '');
function waNum(p) { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('0')) d = '383' + d.slice(1); if (d.length <= 9 && !d.startsWith('383')) d = '383' + d; return d; }
function waLink(s) {
  const eta = DAY?.route?.eta?.[s.id]; const min = Math.max(5, Math.min(180, eta != null ? Math.round((eta - nowSec()) / 60) : 15));
  const text = String(S.waText || '').replace(/\{min\}/g, min).replace(/\{emri\}/g, s.title);
  return `https://wa.me/${waNum(s.phone)}?text=${encodeURIComponent(text)}`;
}
async function markDone(id) {
  const s = byId(id); if (!s || !DAY.route) return;
  const before = s.status; s.status = 'done'; s.doneAt = Date.now(); DAY.route.started = true;
  const e = s.bookId ? BOOK.find(b => b.id === s.bookId) : null;
  if (e) { e.visits = (e.visits || 0) + 1; e.lastVisit = s.doneAt; e.verified = true; s.verified = true; saveBook(); }
  recomputeETA(); saveDay(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
  const nx = nextStop();
  toast(nx ? `U dorëzua. Tjetra: ${nx.title}` : 'Edhe ndalesa e fundit u dorëzua!', 'ok', { label: 'Zhbëj', run: () => {
    s.status = before || 'pending'; delete s.doneAt; if (e) { e.visits = Math.max(0, (e.visits || 1) - 1); saveBook(); } recomputeETA(); saveDay(); render();
  } });
  if (e && HERE && Date.now() - HERE.t < 120000 && HERE.acc < 100) {
    const d = hav(HERE, e);
    if (d > 0.25 && d < 3 && await ask('Ta përditësoj vendin?', `Je ${d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km'} larg pikës së ruajtur për “${s.title}”. Ta ruaj vendin ku je tani si vendin e saktë?`, 'Po, ruaje', 'Jo')) {
      e.lat = +HERE.lat.toFixed(6); e.lng = +HERE.lng.toFixed(6); e.verified = true; s.lat = e.lat; s.lng = e.lng; saveBook(); saveDay(); toast('Vendi u përditësua në libër.', 'ok');
    }
  }
}
function setStatus(id, status) {
  const s = byId(id); if (!s) return; const before = s.status; s.status = status; if (status === 'pending') delete s.doneAt;
  recomputeETA(); saveDay(); render();
  if (status === 'skipped') toast('Ndalesa u kalua.', '', { label: 'Zhbëj', run: () => { s.status = before; recomputeETA(); saveDay(); render(); } });
}
function moveStop(id, dir) {
  const R = DAY.route, i = R.order.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= R.order.length) return;
  if (byId(R.order[j])?.status === 'done') return toast('Nuk mund të vendoset para një ndalese të kryer.', 'warn');
  [R.order[i], R.order[j]] = [R.order[j], R.order[i]]; recomputeETA(); R.geometry = null; saveDay(); render(); refreshGeometry();
}
async function closeDay() {
  if (!DAY) return;
  const st = DAY.stops || [], done = st.filter(s => s.status === 'done'), rest = st.length - done.length;
  if (!(await ask('Ta mbyll ditën?', `${done.length} nga ${st.length} ndalesa janë dorëzuar.${rest ? ` ${rest} të tjera shënohen si të padorëzuara në ditar.` : ''}`, 'Mbyll ditën'))) return;
  const times = done.map(s => s.doneAt).filter(Boolean).sort((a, b) => a - b);
  LOG.unshift({ id: uid(), date: DAY.date, listDate: DAY.listDate || '', stops: st.length, done: done.length, invoices: st.reduce((a, s) => a + s.invoices.length, 0) || DAY.lines.length, total: st.reduce((a, s) => a + s.total, 0), totalDone: done.reduce((a, s) => a + s.total, 0), km: DAY.route?.km ?? null, drive: DAY.route?.drive ?? null, start: times[0] || null, end: times[times.length - 1] || null, missed: st.filter(s => s.status !== 'done').map(s => s.title) });
  saveLog(); DAY = null; saveDay(); stopWatch(); keepAwake(false); render(); toast('Dita u ruajt në ditar.', 'ok');
}
async function discardDay() {
  if (!(await ask('Ta fshij listën e ditës?', 'Rreshtat dhe rruga e sotme fshihen. Libri i adresave mbetet i paprekur.', 'Fshije', 'Anulo', true))) return;
  DAY = null; saveDay(); stopWatch(); keepAwake(false); render();
}

/* ---------------- Pamjet ---------------- */
let VIEW = 'sot';
function show(v) {
  VIEW = v;
  $$('.view').forEach(x => x.classList.toggle('on', x.id === 'v-' + v));
  $$('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  window.scrollTo(0, 0); render();
  if (v === 'harta') setTimeout(() => { ensureMap(); MAP.invalidateSize(); drawMap(true); }, 40);
}
function render() {
  renderTop();
  if (VIEW === 'sot') renderSot(); else if (VIEW === 'libri') renderBook(); else if (VIEW === 'ditari') renderLog(); else if (VIEW === 'cil') renderSettings(); else if (VIEW === 'harta') drawMap(false);
}
function renderTop() {
  const t = $('#topinfo'); if (!t) return;
  if (DAY?.route) { const o = DAY.route.order.map(byId).filter(Boolean); t.textContent = `${o.filter(s => s.status === 'done').length}/${o.length} dorëzuar`; }
  else t.textContent = '';
}
const stat = (v, l) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
function renderSot() {
  const el = $('#v-sot'), p = phase();
  let html = '';
  if (DAY && DAY.date !== todayISO() && p !== 'start') html += `<div class="note warn">${ic('warn')}<div>Lista e <b>${esc(fmtDate(DAY.date))}</b> është ende e hapur. <a href="#" data-act="closeDay">Mbyll ditën</a> ose vazhdo me të.</div></div>`;
  html += p === 'start' ? viewStart() : p === 'review' ? viewReview() : p === 'locate' ? viewLocate() : viewRoute();
  el.innerHTML = html;
  if (p === 'route' && nextStop()) { startWatch(); keepAwake(true); }
}
function viewStart() {
  const steps = [
    { done: !!S.geminiKey, t: 'Çelësi i Gemini', d: 'Për leximin e fotos dhe asistentin AI', attrs: 'data-act="go" data-v="cil"', btn: 'Vendose' },
    { done: BOOK.length > 0, t: 'Libri i adresave', d: 'Importo skedarin fillestar (.json)', attrs: 'data-act="bookImport"', btn: 'Importo' },
    { done: !!S.orsKey, t: 'Distancat reale në rrugë', d: 'Opsionale · OpenRouteService', attrs: 'data-act="go" data-v="cil"', btn: 'Vendose' },
  ];
  const n = steps.filter(x => x.done).length;
  const setup = (S.geminiKey && BOOK.length) ? '' : `<div class="card mt"><div class="cardh"><h3>Përgatitja</h3><span class="chip">${n} nga 3</span></div>${steps.map(x => `<div class="srow ${x.done ? 'done' : ''}"><span class="num ${x.done ? 'done' : 'pend'}">${ic(x.done ? 'check' : 'plus')}</span><div class="st"><b>${x.t}</b><small class="muted">${x.d}</small></div>${x.done ? '' : `<button class="btn sm" ${x.attrs}>${x.btn}</button>`}</div>`).join('')}</div>`;
  return `<div class="hello"><p class="muted">${esc(fmtDate(todayISO()))}</p><h1>Lista e ditës</h1></div>
  <div class="card hero">
    <button class="btn pri big wide" data-act="pick" data-src="cam">${ic('camera')} Fotografo listën</button>
    <div class="grid2 mt"><button class="btn" data-act="pick" data-src="gal">${ic('image')} Nga galeria</button><button class="btn" data-act="addLine">${ic('plus')} Me dorë</button></div>
  </div>${setup}`;
}
function viewReview() {
  const L = DAY.lines, sum = L.reduce((a, l) => a + (l.vlera || 0), 0), pt = DAY.printedTotal;
  const diff = pt != null ? Math.round((sum - pt) * 100) / 100 : null;
  const check = pt == null ? `<span class="chip">Totali në letër s’u lexua</span>` : Math.abs(diff) < 0.01 ? `<span class="chip ok">${ic('check')} Totali përputhet</span>` : `<span class="chip bad">${ic('warn')} Diferencë ${fmtEur(diff)}</span>`;
  return `<div class="hello"><p class="muted">${esc(fmtDate(DAY.date))}${DAY.listDate ? ' · lista ' + esc(DAY.listDate) : ''}</p><h1>Kontrollo listën</h1></div>
  <div class="card"><div class="sumline"><div><b>${L.length}</b> fatura · <b>${fmtEur(sum)}</b>${pt != null ? ` <small class="muted">(në letër ${fmtEur(pt)})</small>` : ''}</div>${check}</div>
  <div class="lines">${L.map((l, i) => `<div class="line" data-act="editLine" data-id="${l.id}"><span class="ln">${l.nr ?? i + 1}</span><div class="lt"><b>${esc(l.marresi || l.njesia)}</b>${l.njesia && l.njesia !== l.marresi ? `<small>${esc(l.njesia)}</small>` : ''}<small class="muted">${esc(l.qyteti || 'Pa qytet')} · Fat. ${esc(l.fatura || '—')}</small></div><span class="lv">${fmtEur(l.vlera)}</span></div>`).join('')}</div>
  <div class="row mt"><button class="btn sm" data-act="pick" data-src="cam">${ic('camera')} Faqe tjetër</button><button class="btn sm" data-act="pick" data-src="gal">${ic('image')} Galeria</button><button class="btn sm" data-act="addLine">${ic('plus')} Rresht</button></div></div>
  <button class="btn pri big wide mt" data-act="buildStops">Vazhdo: gjej adresat</button>
  <button class="btn ghost wide mt" data-act="discardDay">Fshi listën dhe fillo nga e para</button>`;
}
function stopState(s) { return s.lat == null ? 'missing' : s.verified ? 'ok' : 'check'; }
function stopRowLocate(s) {
  const st = stopState(s), sug = (s.cands?.length || 0) + (s.geo?.length || 0);
  const chip = st === 'ok' ? `<span class="chip ok">Në libër</span>` : st === 'check' ? `<span class="chip warn">Pa konfirmuar</span>` : `<span class="chip bad">${sug ? sug + (sug === 1 ? ' sugjerim' : ' sugjerime') : 'Mungon'}</span>`;
  return `<div class="stop" data-act="locate" data-id="${s.id}"><span class="num ${st === 'missing' ? 'none' : st === 'ok' ? 'done' : ''}">${ic(st === 'missing' ? 'pin' : 'check')}</span><div class="st"><b>${esc(s.title)}</b><small>${esc(s.city || 'Pa qytet')} · ${s.invoices.length} fat. · ${fmtEur(s.total)}</small>${s.sub ? `<small class="muted">${esc(s.sub)}</small>` : ''}</div><div class="sr">${chip}</div></div>`;
}
function viewLocate() {
  const st = DAY.stops, ok = st.filter(s => s.lat != null).length;
  return `<div class="hello"><p class="muted">${esc(fmtDate(DAY.date))}</p><h1>Adresat</h1></div>
  <div class="card"><div class="sumline"><div><b>${ok}</b> nga <b>${st.length}</b> ndalesa kanë lokacion</div>${ok === st.length ? `<span class="chip ok">${ic('check')} Gati</span>` : `<span class="chip warn">${st.length - ok} mungojnë</span>`}</div>
  <div class="stops">${st.map(stopRowLocate).join('')}</div>
  ${ok < st.length ? `<p class="hint">Prek një ndalesë pa lokacion: zgjidh sugjerimin, pyet asistentin AI, ose vendose vetë në hartë. Vendi ruhet në libër dhe herën tjetër gjendet vetë.</p>` : ''}</div>
  <button class="btn pri big wide mt" data-act="optimize" ${ok ? '' : 'disabled'}>${ic('route')} Rendit rrugën</button>
  <button class="btn ghost wide mt" data-act="backToLines">← Kthehu te lista</button>`;
}
function nextCard(s, i, n) {
  const eta = DAY.route.eta[s.id], d = HERE ? hav(HERE, s) : null;
  const tags = [];
  if (s.opens) tags.push(`<span class="chip">${ic('clock')} Hapet ${esc(s.opens)}</span>`);
  if (!s.verified) tags.push(`<span class="chip warn">Vendi pa konfirmuar</span>`);
  if (s.notes) tags.push(`<span class="chip">${esc(s.notes)}</span>`);
  return `<div class="card next ${d != null && d < 0.15 ? 'near' : ''}" id="next-card">
  <div class="nhead"><span class="num big">${i}</span><div><small class="muted">Ndalesa ${i} nga ${n}${eta != null ? ' · mbërritja rreth ' + hhmm(eta) : ''}</small><h2>${esc(s.title)}</h2>${s.sub ? `<p class="muted s">${esc(s.sub)}</p>` : ''}<p class="s">${esc(s.city || '')} · ${s.invoices.length} fatura · <b>${fmtEur(s.total)}</b></p></div></div>
  ${tags.length ? `<div class="tags">${tags.join('')}</div>` : ''}
  <p class="dist" id="next-dist">${d != null ? (d < 0.15 ? 'Je te vendi' : distText(d)) : ''}</p>
  <div class="grid2"><button class="btn pri big" data-act="nav" data-id="${s.id}">${ic('nav')} Navigo</button><button class="btn okb big" data-act="done" data-id="${s.id}">${ic('check')} Dorëzuar</button></div>
  <div class="acts">${s.phone ? `<a class="btn sm" href="tel:${esc(telNum(s.phone))}">${ic('phone')} Thirr</a><button class="btn sm" data-act="wa" data-id="${s.id}">${ic('chat')} WhatsApp</button>` : ''}<button class="btn sm" data-act="navAlt" data-id="${s.id}">${ic('nav')} ${S.nav === 'waze' ? 'Google Maps' : 'Waze'}</button><button class="btn sm" data-act="skip" data-id="${s.id}">${ic('skip')} Kalo</button><button class="btn sm" data-act="locate" data-id="${s.id}">${ic('pin')} Vendi</button><button class="btn sm" data-act="invoices" data-id="${s.id}">Faturat</button></div></div>`;
}
function stopRowRoute(s, i, isNext) {
  const cls = s.status === 'done' ? 'done' : s.status === 'skipped' ? 'skip' : '', eta = DAY.route.eta[s.id];
  const right = s.status === 'done' ? 'U dorëzua ' + hhmm(secOf(s.doneAt)) : s.status === 'skipped' ? 'Kaluar' : (eta != null ? '~' + hhmm(eta) : '');
  return `<div class="stop ${isNext ? 'cur' : ''} ${cls}" data-act="stopMenu" data-id="${s.id}"><span class="num ${cls}">${s.status === 'done' ? ic('check') : i}</span><div class="st"><b>${esc(s.title)}</b><small>${esc(s.city || '')} · ${s.invoices.length} fat. · ${fmtEur(s.total)}</small></div><div class="sr"><small>${esc(right)}</small></div></div>`;
}
function viewRoute() {
  const R = DAY.route, order = R.order.map(byId).filter(Boolean), unrouted = DAY.stops.filter(s => !R.order.includes(s.id));
  const nx = nextStop(), doneN = order.filter(s => s.status === 'done').length;
  const doneEur = DAY.stops.filter(s => s.status === 'done').reduce((a, s) => a + s.total, 0);
  const idx = s => R.order.indexOf(s.id) + 1;
  let h = `<div class="hello"><p class="muted">${esc(fmtDate(DAY.date))}</p><h1>${nx ? 'Ndalesa e radhës' : 'Rruga mbaroi'}</h1></div>`;
  if (R.dirty) h += `<div class="note warn">${ic('refresh')}<div>Ke ndryshuar adresa. <a href="#" data-act="reopt">Rendit sërish</a> për rrugën më të mirë.</div></div>`;
  h += nx ? nextCard(nx, idx(nx), order.length) : `<div class="card done-card">${ic('flag')}<h2>Të gjitha ndalesat u kryen</h2><p class="muted">${doneN} të dorëzuara · ${fmtEur(doneEur)}</p><button class="btn pri big wide" data-act="closeDay">Mbyll ditën</button></div>`;
  h += `<div class="stats card">${stat(doneN + '/' + order.length, 'ndalesa')}${stat(fmtKm(R.km), 'gjithsej')}${stat(fmtDurShort(R.drive), 'vozitje')}${stat(hhmm(R.end), R.ret ? 'kthimi' : 'mbarimi')}</div>`;
  if (R.method !== 'ors') h += `<p class="hint">Kohët janë vlerësime me distanca të përafërta. Me çelësin e OpenRouteService bëhen distanca reale në rrugë.</p>`;
  h += `<div class="card mt"><div class="cardh"><h3>Rruga e plotë</h3><button class="btn sm" data-act="loading">${ic('box')} Ngarkimi</button></div><div class="stops">${order.map(s => stopRowRoute(s, idx(s), s === nx)).join('')}</div>${unrouted.length ? `<h4 class="mt">Pa lokacion (${unrouted.length})</h4><div class="stops">${unrouted.map(stopRowLocate).join('')}</div>` : ''}</div>`;
  h += `<div class="grid2 mt"><button class="btn" data-act="reopt">${ic('refresh')} Rendit nga këtu</button><button class="btn" data-act="group">${ic('map')} Grupi në Maps</button></div>
  <button class="btn ghost wide mt" data-act="closeDay">Mbyll ditën</button>`;
  return h;
}

/* ---------------- Fletët: rreshtat, vendi, ndalesa ---------------- */
function openLineForm(id) {
  if (!DAY) newDay();
  const l = id ? DAY.lines.find(x => x.id === id) : { marresi: '', njesia: '', qyteti: '', vlera: null, fatura: '' };
  if (!l) return;
  openSheet(id ? 'Ndrysho rreshtin' : 'Shto ndalesë', `<form id="lf">
  <label class="f" for="lf-m">Marrësi</label><input id="lf-m" name="marresi" value="${esc(l.marresi)}" required autocomplete="off">
  <label class="f" for="lf-n">Njësia ose adresa (rreshti i dytë, opsional)</label><input id="lf-n" name="njesia" value="${esc(l.njesia)}" autocomplete="off">
  <div class="grid2"><div><label class="f" for="lf-c">Qyteti</label><input id="lf-c" name="qyteti" list="cities" value="${esc(l.qyteti)}" autocomplete="off"></div><div><label class="f" for="lf-v">Vlera (€)</label><input id="lf-v" name="vlera" inputmode="decimal" value="${l.vlera ?? ''}"></div></div>
  <label class="f" for="lf-f">Nr. i faturës</label><input id="lf-f" name="fatura" value="${esc(l.fatura)}" autocomplete="off">
  <div class="row end mt">${id ? '<button type="button" class="btn danger" data-a="del">Fshi</button>' : ''}<button class="btn pri" type="submit">Ruaj</button></div></form>`, body => {
    const f = body.querySelector('#lf');
    f.onsubmit = ev => {
      ev.preventDefault(); const fd = new FormData(f);
      const v = { marresi: String(fd.get('marresi')).trim(), njesia: String(fd.get('njesia')).trim(), qyteti: canonCity(fd.get('qyteti')), vlera: num(fd.get('vlera')), fatura: String(fd.get('fatura')).trim() };
      if (!v.marresi) return;
      if (id) Object.assign(l, v); else DAY.lines.push({ id: uid(), nr: DAY.lines.length + 1, ...v });
      if (DAY.stops?.length && !id) { /* shtuar pas ndërtimit: rindërto */ DAY.stops = DAY.stops; }
      saveDay(); closeSheet(); render();
    };
    const del = body.querySelector('[data-a=del]');
    if (del) del.onclick = () => { DAY.lines = DAY.lines.filter(x => x.id !== id); saveDay(); closeSheet(); render(); };
  });
}
function miniMap(el, center, zoom, onTap) {
  el.hidden = false;
  const m = L.map(el, { zoomControl: true, attributionControl: true }).setView([center.lat, center.lng], zoom);
  tiles().addTo(m);
  let mk = null;
  const set = ll => { if (mk) mk.setLatLng(ll); else { mk = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="pinmk"></div>', iconSize: [26, 26], iconAnchor: [13, 30] }), draggable: true }).addTo(m); mk.on('dragend', () => onTap && onTap(mk.getLatLng())); } };
  m.on('click', ev => { set(ev.latlng); onTap && onTap(ev.latlng); });
  setTimeout(() => m.invalidateSize(), 80);
  return { map: m, set, get: () => mk && mk.getLatLng() };
}
function openLocate(id) {
  const s = byId(id); if (!s) return;
  const q = (cleanQuery(s.title) + ' ' + (s.city || '')).trim();
  openSheet('Gjej vendin', `<div class="ls-head"><b>${esc(s.title)}</b>${s.sub ? `<small>${esc(s.sub)}</small>` : ''}<small class="muted">${esc(s.city || 'Pa qytet')} · ${s.invoices.length} fatura · ${fmtEur(s.total)}</small></div>
  ${s.lat != null ? `<div class="note ok">${ic('check')}<div>Ka lokacion${s.verified ? '' : ' (pa konfirmuar)'}. Mund ta ndryshosh këtu poshtë.</div></div>` : ''}
  <div id="ls-book"></div>
  <div id="ls-res" class="res"></div>
  <div class="grid2 mt"><button class="btn pri" id="ls-ai">${ic('spark')} Pyet AI-në</button><a class="btn" href="${esc(gmSearchUrl(q))}" target="_blank" rel="noopener">${ic('map')} Google Maps</a></div>
  <div id="ls-ai-out"></div>
  <div class="grid2 mt"><button class="btn" id="ls-gps">${ic('target')} Jam këtu</button><button class="btn" id="ls-pick">${ic('pin')} Në hartë</button></div>
  <div id="ls-map" class="minimap" hidden></div>
  <details class="mt"><summary>Kërko me emër tjetër · ngjit koordinatat</summary>
    <label class="f" for="ls-q">Kërko në hartë</label>
    <div class="srch"><input id="ls-q" value="${esc(q)}" enterkeyhint="search" autocomplete="off"><button class="btn pri" id="ls-go" aria-label="Kërko">${ic('search')}</button></div>
    <label class="f" for="ls-paste">Ngjit koordinatat nga Google Maps</label>
    <div class="srch"><input id="ls-paste" placeholder="p.sh. 42.2191, 20.7310" autocomplete="off"><button class="btn" id="ls-paste-ok">Ruaj</button></div>
    <p class="hint">Në Google Maps mbaj gishtin mbi vend → kopjo numrat që dalin lart → ngjiti këtu.</p>
  </details>
  <details class="mt" ${s.phone || s.opens || s.notes ? 'open' : ''}><summary>Të dhëna shtesë</summary>
    <label class="f" for="ls-phone">Telefoni</label><input id="ls-phone" inputmode="tel" value="${esc(s.phone || '')}" autocomplete="off">
    <label class="f" for="ls-opens">Hapet në (p.sh. 10:00)</label><input id="ls-opens" value="${esc(s.opens || '')}" placeholder="—" autocomplete="off">
    <label class="f" for="ls-notes">Shënim për shoferin</label><input id="ls-notes" value="${esc(s.notes || '')}" placeholder="p.sh. shkarko nga mbrapa" autocomplete="off">
  </details>`, body => {
    let mm = null;
    const finish = msg => { toast(msg + ' — u ruajt në libër.', 'ok'); closeSheet(); render(); if (DAY?.route?.dirty && !DAY.route.order.includes(s.id)) toast('Shtyp “Rendit nga këtu” për ta futur në rrugë.'); };
    const preview = p => { if (!mm) mm = miniMap(body.querySelector('#ls-map'), p, 16, null); mm.map.setView([p.lat, p.lng], 16); mm.set(L.latLng(p.lat, p.lng)); };
    const renderResults = (list, el) => {
      el.innerHTML = list.length ? `<label class="f">Sugjerime nga harta — prek emrin për ta parë</label>` + list.map((r, k) => `<div class="res-row"><div class="st" data-k="${k}"><b>${esc(r.name || r.label || 'Pikë')}</b><small class="muted">${esc(shortLabel(r.label) || r.label || '')}${r.dist != null ? ' · ' + fmtKm(r.dist) + ' nga qendra' : ''} · ${esc(r.src)}</small></div><button class="btn sm" data-pick="${k}">Zgjidh</button></div>`).join('') : '<p class="empty">Asnjë rezultat. Provo një emër tjetër, asistentin AI ose Google Maps.</p>';
      el.onclick = ev => {
        const pk = ev.target.closest('[data-pick]'), pv = ev.target.closest('[data-k]');
        if (pk) { const r = list[+pk.dataset.pick]; if (saveLocation(s, r, { verified: false })) finish('U zgjodh ' + (r.name || 'vendi')); }
        else if (pv) preview(list[+pv.dataset.k]);
      };
    };
    const bc = (s.cands || []).map(c => ({ e: BOOK.find(b => b.id === c.bookId), score: c.score })).filter(x => x.e && x.e.id !== s.bookId);
    if (bc.length) {
      const el = body.querySelector('#ls-book');
      el.innerHTML = `<label class="f">Mos është ky nga libri?</label>` + bc.map((x, k) => `<div class="res-row"><div class="st"><b>${esc(x.e.name)}</b><small class="muted">${esc(x.e.city || '')} · ${Math.round(x.score * 100)}% ngjashmëri</small></div><button class="btn sm pri" data-bk="${k}">Ky është</button></div>`).join('');
      el.onclick = ev => { const b = ev.target.closest('[data-bk]'); if (!b) return; linkEntry(s, bc[+b.dataset.bk].e); finish('U lidh me ' + bc[+b.dataset.bk].e.name); };
    }
    const resEl = body.querySelector('#ls-res');
    if (s.geo?.length) renderResults(s.geo, resEl);
    else if (Array.isArray(s.geo) && !bc.length) resEl.innerHTML = '<p class="empty">Harta falas (OpenStreetMap) nuk e njeh këtë emër. Provo “Pyet AI-në”, Google Maps, ose ruaje me GPS kur të jesh te vendi.</p>';
    const run = async () => {
      const v = body.querySelector('#ls-q').value.trim(); if (!v) return;
      resEl.innerHTML = '<p class="empty">Po kërkoj…</p>'; resEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      try { const r = await geoSearch(v, s.city); if (body.isConnected) renderResults(r, resEl); } catch (e) { resEl.innerHTML = `<p class="empty">${esc(errText(e))}</p>`; }
    };
    body.querySelector('#ls-go').onclick = run;
    body.querySelector('#ls-q').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
    body.querySelector('#ls-ai').onclick = async ev => {
      const btn = ev.currentTarget, out = body.querySelector('#ls-ai-out');
      if (!S.geminiKey) return toast('Vendos çelësin e Gemini te Cilësimet.', 'err');
      btn.disabled = true; out.innerHTML = '<p class="empty">Asistenti po kërkon…</p>';
      try {
        const a = await askAI(s); if (!body.isConnected) return;
        const cands = [], la = num(a.lat), lo = num(a.lng);
        if (la != null && lo != null && inKosovo(la, lo)) cands.push({ name: (a.emri_tregtar || s.title) + ' (nga AI)', label: a.adresa || '', lat: la, lng: lo, src: 'AI' });
        const ph = body.querySelector('#ls-phone'); if (a.telefoni && ph && !ph.value) ph.value = a.telefoni;
        const conf = String(a.besueshmeria || ''), confCls = /lart/i.test(conf) ? 'ok' : /ul/i.test(conf) ? 'bad' : 'warn';
        out.innerHTML = `<div class="ai"><p><b>${esc(a.emri_tregtar || 'Nuk u identifikua')}</b>${a.lloji ? ' · ' + esc(a.lloji) : ''}</p>${a.adresa ? `<p class="s">${esc(a.adresa)}</p>` : ''}${a.shpjegim ? `<p class="s muted">${esc(a.shpjegim)}</p>` : ''}<div class="tags"><span class="chip ${confCls}">Besueshmëria: ${esc(conf || '—')}</span><span class="chip">${a._web ? 'me kërkim në internet' : 'pa kërkim në internet'}</span></div></div><div id="ls-ai-res" class="res"><p class="empty">Po kërkoj në hartë…</p></div>`;
        const qs = (Array.isArray(a.kerkime) ? a.kerkime : []).filter(Boolean).slice(0, 3);
        for (const qq of qs) { try { for (const x of await geoSearch(qq, s.city)) if (!cands.some(c => hav(c, x) < 0.05)) cands.push(x); } catch { /* */ } }
        if (qs[0]) body.querySelector('#ls-q').value = qs[0];
        if (body.isConnected) renderResults(cands, body.querySelector('#ls-ai-res'));
      } catch (e) { out.innerHTML = `<p class="empty">${esc(errText(e))}</p>`; }
      finally { btn.disabled = false; }
    };
    body.querySelector('#ls-pick').onclick = () => {
      const c = s.lat != null ? s : (cityInfo(s.city) || S.depot);
      if (!mm) mm = miniMap(body.querySelector('#ls-map'), c, s.lat != null ? 16 : 14, null);
      if (s.lat != null) mm.set(L.latLng(s.lat, s.lng));
      if (!body.querySelector('#ls-save-pin')) {
        const b = document.createElement('button'); b.id = 'ls-save-pin'; b.className = 'btn pri wide mt'; b.textContent = 'Ruaj pikën e zgjedhur';
        body.querySelector('#ls-map').after(b);
        b.onclick = () => { const p = mm.get(); if (!p) return toast('Prek hartën për ta vendosur pikën.', 'warn'); if (saveLocation(s, { lat: p.lat, lng: p.lng }, { verified: true })) finish('Pika u ruajt'); };
      }
      toast('Prek vendin në hartë, pastaj “Ruaj pikën”.');
      setTimeout(() => body.querySelector('#ls-map').scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    };
    body.querySelector('#ls-paste-ok').onclick = () => {
      const v = body.querySelector('#ls-paste').value;
      if (/goo\.gl|maps\.app/i.test(v)) return toast('Linku i shkurtër nuk lexohet. Mbaj gishtin mbi vend në Google Maps dhe kopjo numrat.', 'warn');
      const p = parseCoords(v); if (!p) return toast('Nuk i dallova koordinatat. Shembull: 42.2191, 20.7310', 'err');
      if (saveLocation(s, p, { verified: true })) finish('Koordinatat u ruajtën');
    };
    body.querySelector('#ls-gps').onclick = async () => {
      busy('Po marr vendndodhjen…');
      try {
        const p = await getPos(); unbusy();
        if (p.acc > 80) toast(`Saktësia e GPS-it ±${Math.round(p.acc)} m.`, 'warn');
        if (saveLocation(s, p, { verified: true })) finish('Vendi u ruajt me GPS');
      } catch (e) { unbusy(); toast(e.message, 'err'); }
    };
    return () => {
      if (s.lat != null) {
        const x = readExtras(body); Object.assign(s, x);
        const e = BOOK.find(b => b.id === s.bookId); if (e) { Object.assign(e, x); saveBook(); }
        saveDay();
      }
      if (mm) mm.map.remove();
    };
  });
}
function invoiceTable(s) {
  return `<table class="inv"><thead><tr><th>Fatura</th><th class="r">Vlera</th></tr></thead><tbody>${s.invoices.map(i => `<tr><td>${esc(i.fatura || '—')}</td><td class="r">${fmtEur(i.vlera)}</td></tr>`).join('')}<tr class="tot"><td>Gjithsej</td><td class="r">${fmtEur(s.total)}</td></tr></tbody></table>`;
}
function openStopMenu(id) {
  const s = byId(id); if (!s) return; const R = DAY.route, i = R.order.indexOf(id) + 1;
  openSheet(i ? `Ndalesa ${i}` : 'Ndalesa', `<div class="ls-head"><b>${esc(s.title)}</b>${s.sub ? `<small>${esc(s.sub)}</small>` : ''}<small class="muted">${esc(s.city || '')}${s.phone ? ' · ' + esc(s.phone) : ''}${s.opens ? ' · hapet ' + esc(s.opens) : ''}</small></div>
  ${s.notes ? `<div class="note">${ic('pin')}<div>${esc(s.notes)}</div></div>` : ''}
  ${invoiceTable(s)}
  <div class="grid2 mt"><button class="btn pri" data-act="nav" data-id="${id}">${ic('nav')} Navigo</button>${s.status === 'done' ? '<button class="btn" data-a="undo">Rikthe si pa dorëzuar</button>' : `<button class="btn okb" data-a="done">${ic('check')} Dorëzuar</button>`}</div>
  <div class="grid2 mt">${s.status === 'skipped' ? '<button class="btn" data-a="unskip">Aktivizo përsëri</button>' : s.status === 'pending' ? `<button class="btn" data-a="skip">${ic('skip')} Kalo</button>` : '<span></span>'}<button class="btn" data-a="loc">${ic('pin')} Vendi</button></div>
  ${s.status === 'pending' ? `<div class="grid2 mt"><button class="btn" data-a="up">${ic('up')} Më herët</button><button class="btn" data-a="down">${ic('down')} Më vonë</button></div>` : ''}`, body => {
    body.addEventListener('click', ev => {
      const a = ev.target.closest('[data-a]')?.dataset.a; if (!a) return;
      closeSheet();
      if (a === 'done') markDone(id); else if (a === 'undo' || a === 'unskip') setStatus(id, 'pending'); else if (a === 'skip') setStatus(id, 'skipped');
      else if (a === 'loc') openLocate(id); else if (a === 'up') moveStop(id, -1); else if (a === 'down') moveStop(id, 1);
    });
  });
}
function showLoading() {
  const R = DAY.route, list = R.order.map(byId).filter(s => s && s.status === 'pending'), rev = list.slice().reverse();
  openSheet('Renditja e ngarkimit', `<p class="lead">Ngarko nga lart poshtë: e para hyn më thellë në automjet, e fundit mbetet te dera.</p><div class="stops">${rev.map((s, k) => `<div class="stop"><span class="num">${R.order.indexOf(s.id) + 1}</span><div class="st"><b>${esc(s.title)}</b><small>${s.invoices.length} fatura · ${fmtEur(s.total)}${k === 0 ? ' · ngarkoje të parën' : k === rev.length - 1 ? ' · te dera' : ''}</small></div></div>`).join('')}</div>`);
}

/* ---------------- Harta ---------------- */
let MAP = null, mapLayers = null, meMarker = null;
function tiles() { return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, crossOrigin: true, attribution: '© OpenStreetMap' }); }
function ensureMap() {
  if (MAP) return;
  MAP = L.map('map', { zoomControl: false, attributionControl: false }).setView([42.58, 20.9], 9);
  tiles().addTo(MAP); L.control.zoom({ position: 'topleft' }).addTo(MAP);
  L.control.attribution({ prefix: '<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>' }).addTo(MAP);
  mapLayers = L.layerGroup().addTo(MAP);
}
function updateMeMarker() {
  if (!MAP || !HERE) return;
  if (!meMarker) meMarker = L.marker([HERE.lat, HERE.lng], { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false, zIndexOffset: 2000 }).addTo(MAP);
  else meMarker.setLatLng([HERE.lat, HERE.lng]);
}
function drawMap(fit) {
  if (!MAP) return;
  mapLayers.clearLayers();
  const pts = [], dep = S.depot, accent = getCss('--accent');
  L.marker([dep.lat, dep.lng], { icon: L.divIcon({ className: '', html: `<div class="mk depot">${ic('flag')}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }) }).bindTooltip('Nisja: ' + esc(dep.name)).addTo(mapLayers);
  pts.push([dep.lat, dep.lng]);
  let nx = null;
  if (DAY) {
    const R = DAY.route, order = R ? R.order.map(byId).filter(Boolean) : DAY.stops.filter(s => s.lat != null);
    nx = R ? nextStop() : null;
    if (R?.geometry?.length) L.polyline(R.geometry, { color: accent, weight: 5, opacity: 0.85 }).addTo(mapLayers);
    else if (R) L.polyline([[R.start.lat, R.start.lng], ...order.filter(s => s.status !== 'skipped' && s.lat != null).map(s => [s.lat, s.lng]), ...(R.ret ? [[dep.lat, dep.lng]] : [])], { color: accent, weight: 3, opacity: 0.7, dashArray: '6 8' }).addTo(mapLayers);
    order.forEach((s, k) => {
      if (s.lat == null) return;
      const cls = s.status === 'done' ? 'done' : s.status === 'skipped' ? 'skip' : s === nx ? 'cur' : '';
      L.marker([s.lat, s.lng], { icon: L.divIcon({ className: '', html: `<div class="mk ${cls}">${R ? k + 1 : '•'}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: s === nx ? 1000 : 0 })
        .bindPopup(`<b>${esc(s.title)}</b><br>${esc(s.city || '')} · ${fmtEur(s.total)}<br><button class="btn sm pri" data-act="nav" data-id="${s.id}">Navigo</button>`).addTo(mapLayers);
      pts.push([s.lat, s.lng]);
    });
  }
  updateMeMarker();
  if (fit && pts.length > 1) MAP.fitBounds(pts, { padding: [50, 50], maxZoom: 15 });
  const card = $('#mapcard');
  if (nx) { const i = DAY.route.order.indexOf(nx.id) + 1, eta = DAY.route.eta[nx.id]; card.innerHTML = `<div class="mc"><span class="num">${i}</span><div class="st"><b>${esc(nx.title)}</b><small>${esc(nx.city || '')}${eta != null ? ' · ~' + hhmm(eta) : ''}</small></div><button class="btn pri" data-act="nav" data-id="${nx.id}">${ic('nav')} Navigo</button></div>`; }
  else card.innerHTML = `<div class="mc"><div class="st"><b>${DAY?.route ? 'Të gjitha ndalesat u kryen' : 'Ende pa rrugë sot'}</b><small>${DAY?.route ? 'Mbyll ditën te “Sot”.' : 'Fotografo listën te “Sot” dhe rendit rrugën.'}</small></div></div>`;
}

/* ---------------- Libri ---------------- */
let bookQ = '';
function renderBook() {
  $('#v-libri').innerHTML = `<div class="hello"><h1>Libri i adresave</h1><p class="muted">${BOOK.length} vende · plotësohet çdo ditë që punon</p></div>
  <div class="srch"><input id="bk-q" placeholder="Kërko emër ose qytet" value="${esc(bookQ)}" autocomplete="off" aria-label="Kërko në libër"><button class="btn pri" data-act="bookAdd" aria-label="Shto vend">${ic('plus')}</button></div>
  <div id="bk-list" class="card mt"></div>
  <div class="grid2 mt"><button class="btn" data-act="bookExport">${ic('download')} Eksporto</button><button class="btn" data-act="bookImport">${ic('upload')} Importo</button></div>
  <p class="hint">Eksporto herë pas here si kopje rezervë (p.sh. ruaje në Google Drive). Me “Importo” e kthen në çdo telefon.</p>`;
  $('#bk-q').oninput = e => { bookQ = e.target.value; renderBookList(); };
  renderBookList();
}
function renderBookList() {
  const q = deacc(bookQ).trim();
  const list = BOOK.filter(b => !q || deacc([b.name, ...(b.aliases || []), b.city, b.company].join(' ')).includes(q))
    .sort((a, b) => (b.visits || 0) - (a.visits || 0) || a.name.localeCompare(b.name));
  $('#bk-list').innerHTML = list.length ? list.map(b => `<div class="stop" data-act="bookEdit" data-id="${b.id}"><span class="num ${b.verified ? 'done' : 'none'}">${ic(b.verified ? 'check' : 'pin')}</span><div class="st"><b>${esc(b.name)}</b><small>${esc(b.city || '—')}${b.visits ? ' · ' + b.visits + ' dorëzime' : ''}${b.opens ? ' · hapet ' + esc(b.opens) : ''}</small>${b.notes ? `<small class="muted">${esc(b.notes)}</small>` : ''}</div><div class="sr">${b.verified ? '' : '<span class="chip warn">Pa konfirmuar</span>'}</div></div>`).join('')
    : `<p class="empty">${BOOK.length ? 'Asnjë rezultat.' : 'Ende bosh. Çdo vend që gjen ruhet këtu dhe herën tjetër gjendet vetë.'}</p>`;
}
function openBookEdit(id) {
  const e = id ? BOOK.find(b => b.id === id) : { name: '', aliases: [], city: '', lat: null, lng: null, phone: '', opens: '', notes: '', verified: true };
  if (!e) return;
  openSheet(id ? 'Ndrysho vendin' : 'Vend i ri', `<form id="be">
  <label class="f" for="be-n">Emri (si del në listë)</label><input id="be-n" name="name" value="${esc(e.name)}" required autocomplete="off">
  <label class="f" for="be-a">Emra të tjerë (me presje)</label><input id="be-a" name="aliases" value="${esc((e.aliases || []).join(', '))}" placeholder="p.sh. Domino's, Family DPZ" autocomplete="off">
  <div class="grid2"><div><label class="f" for="be-c">Qyteti</label><input id="be-c" name="city" list="cities" value="${esc(e.city)}" autocomplete="off"></div><div><label class="f" for="be-o">Hapet në</label><input id="be-o" name="opens" value="${esc(e.opens || '')}" placeholder="—" autocomplete="off"></div></div>
  <label class="f" for="be-p">Telefoni</label><input id="be-p" name="phone" inputmode="tel" value="${esc(e.phone || '')}" autocomplete="off">
  <label class="f" for="be-t">Shënim për shoferin</label><input id="be-t" name="notes" value="${esc(e.notes || '')}" autocomplete="off">
  <label class="f" for="be-x">Koordinatat</label><input id="be-x" name="coords" value="${e.lat != null ? e.lat + ', ' + e.lng : ''}" placeholder="Prek hartën ose ngjit koordinatat" autocomplete="off">
  <div id="be-map" class="minimap"></div>
  <div class="grid2 mt"><button type="button" class="btn" id="be-gps">${ic('target')} GPS</button><a class="btn" id="be-gm" target="_blank" rel="noopener" href="#">${ic('map')} Google Maps</a></div>
  <label class="chk"><input type="checkbox" name="verified" ${e.verified ? 'checked' : ''}> Vendi është konfirmuar</label>
  <div class="row end mt">${id ? '<button type="button" class="btn danger" id="be-del">Fshi</button>' : ''}<button class="btn pri" type="submit">Ruaj</button></div></form>`, body => {
    const f = body.querySelector('#be'), cx = body.querySelector('#be-x');
    const c0 = e.lat != null ? e : (cityInfo(e.city) || S.depot);
    const mm = miniMap(body.querySelector('#be-map'), c0, e.lat != null ? 16 : 12, ll => { cx.value = ll.lat.toFixed(6) + ', ' + ll.lng.toFixed(6); });
    if (e.lat != null) mm.set(L.latLng(e.lat, e.lng));
    cx.onchange = () => { const p = parseCoords(cx.value); if (p) { mm.set(L.latLng(p.lat, p.lng)); mm.map.setView([p.lat, p.lng], 16); } };
    const gm = body.querySelector('#be-gm'), upd = () => { gm.href = gmSearchUrl((cleanQuery(f.name.value) + ' ' + f.city.value).trim()); };
    upd(); f.name.oninput = upd; f.city.oninput = upd;
    body.querySelector('#be-gps').onclick = async () => { try { const p = await getPos(); cx.value = p.lat.toFixed(6) + ', ' + p.lng.toFixed(6); mm.set(L.latLng(p.lat, p.lng)); mm.map.setView([p.lat, p.lng], 17); } catch (err) { toast(err.message, 'err'); } };
    f.onsubmit = ev => {
      ev.preventDefault();
      const p = parseCoords(cx.value); if (!p) return toast('Vendos pikën në hartë ose koordinatat.', 'err');
      if (!inKosovo(p.lat, p.lng)) return toast('Pika del jashtë Kosovës.', 'err');
      const v = { name: f.name.value.trim(), aliases: f.aliases.value.split(',').map(x => x.trim()).filter(Boolean), city: canonCity(f.city.value), opens: normHM(f.opens.value), phone: f.phone.value.trim(), notes: f.notes.value.trim(), lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), verified: f.verified.checked, updated: Date.now() };
      if (!v.name) return;
      if (id) Object.assign(e, v); else BOOK.push({ id: uid(), visits: 0, created: Date.now(), company: '', address: '', ...v });
      saveBook();
      if (DAY?.stops?.length) { for (const s of DAY.stops) { if (s.bookId === id) applyEntry(s, e); else if (s.lat == null) autoMatch(s); } saveDay(); }
      closeSheet(); render(); toast('U ruajt.', 'ok');
    };
    const del = body.querySelector('#be-del');
    if (del) del.onclick = async () => {
      if (!(await ask('Ta fshij këtë vend?', `“${e.name}” fshihet nga libri.`, 'Fshije', 'Anulo', true))) return;
      BOOK = BOOK.filter(b => b.id !== id); saveBook(); render();
    };
    return () => mm.map.remove();
  });
}
function exportBook() {
  const data = { app: 'rruga', version: VERSION, exported: new Date().toISOString(), book: BOOK };
  shareOrDownload(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), `rruga-libri-${todayISO()}.json`);
}
async function importBook(file) {
  if (!file) return;
  try {
    const data = JSON.parse(await file.text()), arr = Array.isArray(data) ? data : (data.book || data.libri || []);
    let add = 0, upd = 0;
    for (const x of arr) {
      if (!x || !x.name || !inKosovo(+x.lat, +x.lng)) continue;
      const e = normEntry(x);
      const ex = BOOK.find(b => b.id === e.id) || BOOK.find(b => canonCity(b.city) === canonCity(e.city) && nameSim(b.name, e.name) >= 0.95);
      if (ex) { Object.assign(ex, { ...e, id: ex.id, visits: Math.max(ex.visits || 0, e.visits || 0) }); upd++; } else { BOOK.push(e); add++; }
    }
    saveBook();
    if (DAY?.stops?.length) { DAY.stops.forEach(autoMatch); saveDay(); }
    render(); toast(`Importi: ${add} vende të reja, ${upd} të përditësuara.`, 'ok');
  } catch (e) { toast('Skedari nuk u lexua: ' + e.message, 'err'); }
}

/* ---------------- Ditari ---------------- */
function renderLog() {
  const ym = todayISO().slice(0, 7), month = LOG.filter(d => d.date.startsWith(ym)), sum = k => month.reduce((a, d) => a + (+d[k] || 0), 0);
  $('#v-ditari').innerHTML = `<div class="hello"><h1>Ditari</h1><p class="muted">${MONTHS[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</p></div>
  <div class="stats card">${stat(String(month.length), 'ditë pune')}${stat(String(sum('done')), 'dorëzime')}${stat(fmtKm(sum('km')), 'rrugë')}${stat(Math.round(sum('totalDone')) + ' €', 'mallra')}</div>
  <div class="card mt">${LOG.length ? LOG.map(d => `<div class="stop" data-act="logItem" data-id="${d.id}"><span class="num ${d.done === d.stops ? 'done' : ''}">${+d.date.slice(8)}</span><div class="st"><b>${esc(fmtDate(d.date))}</b><small>${d.done}/${d.stops} ndalesa · ${fmtEur(d.totalDone)} · ${fmtKm(d.km)}</small></div><div class="sr"><small>${d.start ? hhmm(secOf(d.start)) + '–' + hhmm(secOf(d.end)) : ''}</small></div></div>`).join('') : '<p class="empty">Ende asnjë ditë e mbyllur. Kur mbaron shpërndarjen, shtyp “Mbyll ditën”.</p>'}</div>
  ${LOG.length ? `<button class="btn wide mt" data-act="logExport">${ic('download')} Eksporto për Excel (CSV)</button>` : ''}`;
}
function openLogItem(id) {
  const d = LOG.find(x => x.id === id); if (!d) return;
  openSheet(fmtDate(d.date), `<div class="stats">${stat(d.done + '/' + d.stops, 'ndalesa')}${stat(fmtKm(d.km), 'rrugë')}${stat(fmtDurShort(d.drive), 'vozitje')}${stat(fmtEur(d.totalDone), 'dorëzuar')}</div>
  <p class="s mt">${d.invoices} fatura · totali i listës ${fmtEur(d.total)}${d.start ? ` · nga ${hhmm(secOf(d.start))} deri ${hhmm(secOf(d.end))}` : ''}</p>
  ${d.missed?.length ? `<div class="note warn">${ic('warn')}<div><b>Pa u dorëzuar:</b> ${esc(d.missed.join(', '))}</div></div>` : ''}
  <div class="row end mt"><button class="btn danger" data-a="del">Fshi nga ditari</button></div>`, body => {
    body.querySelector('[data-a=del]').onclick = () => { LOG = LOG.filter(x => x.id !== id); saveLog(); closeSheet(); render(); };
  });
}
function exportLog() {
  const head = ['Data', 'Data e listës', 'Ndalesa', 'Dorëzuar', 'Fatura', 'Totali €', 'Dorëzuar €', 'Km', 'Vozitje (min)', 'Fillimi', 'Mbarimi', 'Pa dorëzuar'];
  const cell = v => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const rows = LOG.map(d => [d.date, d.listDate, d.stops, d.done, d.invoices, (d.total || 0).toFixed(2), (d.totalDone || 0).toFixed(2), d.km != null ? d.km.toFixed(1) : '', d.drive != null ? Math.round(d.drive / 60) : '', d.start ? hhmm(secOf(d.start)) : '', d.end ? hhmm(secOf(d.end)) : '', (d.missed || []).join(', ')].map(cell).join(';'));
  shareOrDownload(new Blob(['﻿' + [head.join(';'), ...rows].join('\r\n')], { type: 'text/csv' }), `rruga-ditari-${todayISO()}.csv`);
}

/* ---------------- Cilësimet ---------------- */
function renderSettings() {
  const models = [...new Set([...(S.models || []), S.geminiModel].filter(Boolean))];
  $('#v-cil').innerHTML = `<div class="hello"><h1>Cilësimet</h1></div>
  <div class="card"><h3>Asistenti AI (Gemini)</h3><p class="hint">Lexon foton e listës dhe ndihmon me adresat. Çelësin e merr falas te aistudio.google.com → “Get API key”.</p>
    <label class="f" for="st-gk">Çelësi i Gemini</label><div class="srch"><input id="st-gk" type="password" autocomplete="off" value="${esc(S.geminiKey)}" placeholder="AQ.… ose AIza…"><button class="btn" data-act="toggleVis" data-for="st-gk">Shfaq</button></div>
    <label class="f" for="st-gm">Modeli</label><div class="srch"><select id="st-gm"><option value="">Automatik — zgjedh vetë modelin e lirë</option>${models.map(m => `<option value="${esc(m)}" ${m === S.geminiModel ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select><button class="btn" data-act="loadModels" aria-label="Ngarko modelet">${ic('refresh')}</button></div>
    <label class="chk"><input type="checkbox" id="st-web" ${S.aiWeb ? 'checked' : ''}> Lejo AI-në të kërkojë në internet për adresat (kur çelësi e lejon)</label>
    <button class="btn wide mt" data-act="testGemini">Testo çelësin e Gemini</button></div>
  <div class="card mt"><h3>Distancat në rrugë (OpenRouteService)</h3><p class="hint">Për kilometra dhe kohë reale. Çelësi falas: openrouteservice.org → Sign up → API Keys.</p>
    <label class="f" for="st-ok">Çelësi i OpenRouteService</label><div class="srch"><input id="st-ok" type="password" autocomplete="off" value="${esc(S.orsKey)}"><button class="btn" data-act="toggleVis" data-for="st-ok">Shfaq</button></div>
    <button class="btn wide mt" data-act="testOrs">Testo çelësin e OpenRouteService</button></div>
  <div class="card mt"><h3>Nisja (depoja)</h3>
    <label class="f" for="st-dname">Emri</label><input id="st-dname" value="${esc(S.depot.name)}" autocomplete="off">
    <p class="hint">${S.depot.lat.toFixed(5)}, ${S.depot.lng.toFixed(5)}</p>
    <div class="grid2 mt"><button class="btn" data-act="depotGPS">${ic('target')} Ku jam tani</button><button class="btn" data-act="depotMap">${ic('pin')} Në hartë</button></div>
    <label class="chk"><input type="checkbox" id="st-ret" ${S.returnToDepot ? 'checked' : ''}> Kthehem te nisja në fund të ditës</label>
    <label class="f" for="st-svc">Koha mesatare në çdo ndalesë (minuta)</label><input id="st-svc" type="number" min="0" max="60" inputmode="numeric" value="${esc(S.serviceMin)}"></div>
  <div class="card mt"><h3>Navigimi</h3>
    <label class="f" for="st-nav">App-i i navigimit</label><select id="st-nav"><option value="google">Google Maps</option><option value="waze">Waze</option><option value="apple">Apple Maps (iPhone)</option></select>
    <label class="f" for="st-wa">Mesazhi për WhatsApp</label><textarea id="st-wa" rows="3">${esc(S.waText)}</textarea><p class="hint">{min} zëvendësohet vetë me minutat deri te klienti.</p></div>
  <div class="card mt"><h3>Të dhënat</h3><p class="hint">Gjithçka ruhet vetëm në këtë telefon. Çelësat dërgohen vetëm te Google dhe OpenRouteService. Bëj eksport të librit herë pas here.</p>
    <button class="btn danger wide mt" data-act="wipe">Fshi të gjitha të dhënat</button></div>
  <p class="ver">Rruga v${VERSION}</p>`;
  const el = $('#v-cil'), on = (id, fn) => { const x = el.querySelector('#' + id); if (x) x.addEventListener('change', () => { fn(x); saveS(); }); };
  on('st-gk', x => { const k = x.value.replace(/\s+/g, ''); x.value = k; if (k !== S.geminiKey) { S.geminiKey = k; S.models = []; S.lastModel = ''; modelsTried = false; saveS(); ensureModels().then(() => { if (VIEW === 'cil') renderSettings(); toast('Çelësi u ruajt.', 'ok'); }).catch(e => toast(errText(e), 'err')); } });
  on('st-gm', x => { S.geminiModel = x.value; });
  on('st-web', x => { S.aiWeb = x.checked; });
  on('st-ok', x => { S.orsKey = x.value.replace(/\s+/g, ''); x.value = S.orsKey; });
  on('st-dname', x => { S.depot.name = x.value.trim() || 'Nisja'; });
  on('st-ret', x => { S.returnToDepot = x.checked; });
  on('st-svc', x => { S.serviceMin = Math.max(0, Math.min(60, parseInt(x.value, 10) || 0)); x.value = S.serviceMin; });
  on('st-nav', x => { S.nav = x.value; });
  on('st-wa', x => { S.waText = x.value; });
  el.querySelector('#st-nav').value = S.nav;
}
function syncKeys() { const g = $('#st-gk'), o = $('#st-ok'); if (g) { const k = g.value.replace(/\s+/g, ''); if (k !== S.geminiKey) { S.models = []; S.lastModel = ''; modelsTried = false; } S.geminiKey = k; } if (o) S.orsKey = o.value.replace(/\s+/g, ''); saveS(); }
async function loadModels() {
  syncKeys(); if (!S.geminiKey) return toast('Vendos fillimisht çelësin e Gemini.', 'err');
  busy('Po ngarkoj modelet…');
  try { const ids = await listModels(); S.models = ids; if (S.geminiModel && !ids.includes(S.geminiModel)) S.geminiModel = ''; saveS(); unbusy(); renderSettings(); toast(`${ids.length} modele. Zgjedhja: ${S.geminiModel || 'automatike'}.`, 'ok'); }
  catch (e) { unbusy(); toast(errText(e), 'err'); }
}
async function testGemini() {
  syncKeys(); if (!S.geminiKey) return toast('Vendos fillimisht çelësin e Gemini.', 'err');
  busy('Po testoj Gemini…');
  try {
    if (!S.models?.length) { try { S.models = await listModels(); saveS(); } catch { /* */ } }
    const r = await gemini([{ text: 'Përgjigju vetëm me JSON: {"ok":true}' }], { json: true, timeout: 15000 });
    unbusy(); renderSettings(); toast(`Gemini punon (${LAST_USED || S.geminiModel || 'automatik'}).`, 'ok');
  } catch (e) { unbusy(); showError('Testi i Gemini dështoi', e); }
}
async function testOrs() {
  syncKeys(); if (!S.orsKey) return toast('Vendos fillimisht çelësin e OpenRouteService.', 'err');
  busy('Po testoj OpenRouteService…');
  try {
    const r = await fetchJSON('https://api.openrouteservice.org/v2/matrix/driving-car', { method: 'POST', headers: { Authorization: S.orsKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ locations: [[21.1655, 42.6629], [20.7397, 42.2139]], metrics: ['distance', 'duration'], units: 'km' }) }, 20000);
    unbusy(); toast(`Punon: Prishtinë → Prizren ${fmtKm(r.distances[0][1])}, ${fmtDur(r.durations[0][1])}.`, 'ok');
  } catch (e) { unbusy(); showError('Testi i OpenRouteService dështoi', e); }
}
async function depotGPS() {
  busy('Po marr vendndodhjen…');
  try { const p = await getPos(); S.depot = { name: S.depot.name || 'Nisja', lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }; saveS(); unbusy(); renderSettings(); toast('Nisja u ruajt.', 'ok'); }
  catch (e) { unbusy(); toast(e.message, 'err'); }
}
function depotMap() {
  openSheet('Zgjidh nisjen', `<p class="hint">Prek hartën te vendi ku nisesh çdo ditë (depoja).</p><div id="dp-map" class="minimap" style="height:340px"></div><button class="btn pri wide mt" id="dp-ok">Ruaj nisjen</button>`, body => {
    const mm = miniMap(body.querySelector('#dp-map'), S.depot, 14, null); mm.set(L.latLng(S.depot.lat, S.depot.lng));
    body.querySelector('#dp-ok').onclick = () => { const p = mm.get(); if (!p || !inKosovo(p.lat, p.lng)) return toast('Zgjidh një pikë në Kosovë.', 'err'); S.depot = { ...S.depot, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }; saveS(); closeSheet(); renderSettings(); toast('Nisja u ruajt.', 'ok'); };
    return () => mm.map.remove();
  });
}
async function wipe() {
  if (!(await ask('Të fshihen të gjitha?', 'Fshihen cilësimet, çelësat, libri i adresave, lista e sotme dhe ditari. Ky veprim nuk kthehet.', 'Fshi gjithçka', 'Anulo', true))) return;
  ['settings', 'book', 'day', 'log'].forEach(k => store.del(k)); location.reload();
}

/* ---------------- Veprimet ---------------- */
const ACT = {
  go: d => show(d.v),
  pick: d => $(d.src === 'cam' ? '#f-cam' : '#f-gal').click(),
  addLine: () => openLineForm(null),
  editLine: d => openLineForm(d.id),
  buildStops: () => { if (DAY?.lines?.length) buildStops(); },
  discardDay,
  backToLines: () => { if (!DAY) return; DAY.stops = []; DAY.route = null; saveDay(); render(); },
  locate: d => openLocate(d.id),
  optimize: () => optimize(false),
  reopt: () => optimize(true),
  nav: d => openNav(byId(d.id)),
  navAlt: d => openNav(byId(d.id), S.nav === 'waze' ? 'google' : 'waze'),
  done: d => markDone(d.id),
  skip: d => setStatus(d.id, 'skipped'),
  wa: d => { const s = byId(d.id); if (s?.phone) openUrl(waLink(s)); },
  invoices: d => { const s = byId(d.id); if (s) openSheet('Faturat', `<div class="ls-head"><b>${esc(s.title)}</b></div>${invoiceTable(s)}`); },
  stopMenu: d => openStopMenu(d.id),
  loading: showLoading,
  group: openGroup,
  closeDay,
  mapFit: () => { ensureMap(); drawMap(true); },
  mapMe: async () => { try { const p = await getPos(); ensureMap(); updateMeMarker(); MAP.setView([p.lat, p.lng], 15); } catch (e) { toast(e.message, 'err'); } },
  bookAdd: () => openBookEdit(null),
  bookEdit: d => openBookEdit(d.id),
  bookExport: exportBook,
  bookImport: () => $('#f-imp').click(),
  logItem: d => openLogItem(d.id),
  logExport: exportLog,
  loadModels, testGemini, testOrs, depotGPS, depotMap, wipe,
  toggleVis: (d, b) => { const i = $('#' + d.for); if (!i) return; i.type = i.type === 'password' ? 'text' : 'password'; b.textContent = i.type === 'password' ? 'Shfaq' : 'Fshih'; },
};
function onAct(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const f = ACT[b.dataset.act]; if (!f) return;
  e.preventDefault(); f(b.dataset, b, e);
}

/* ---------------- Nisja ---------------- */
function init() {
  $('#cities').innerHTML = CITIES.map(c => `<option value="${esc(c.name)}"></option>`).join('');
  $$('[data-ic]').forEach(el => el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic)));
  $$('.tabs button').forEach(b => { b.onclick = () => show(b.dataset.v); });
  $('#f-cam').onchange = e => { handleImages(e.target.files); e.target.value = ''; };
  $('#f-gal').onchange = e => { handleImages(e.target.files); e.target.value = ''; };
  $('#f-imp').onchange = e => { importBook(e.target.files[0]); e.target.value = ''; };
  $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
  $('#sheet-close').onclick = closeSheet;
  document.addEventListener('click', onAct);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && DAY?.route && nextStop()) { keepAwake(true); recomputeETA(); if (VIEW === 'sot' && $('#sheet').hidden) renderSot(); } });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { /* */ });
  show('sot');
}
window.Rruga = { normName, nameSim, canonCity, detectCity, parseCoords, solveRoute, heldKarp, makeTitle, cleanLine, cleanQuery, isAddressLike, parseLooseJSON, waNum, version: VERSION };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
