// ── UTC Clock ────────────────────────────────────────────────────────────────
function updateClock() {
  const now = new Date();
  const h = String(now.getUTCHours()).padStart(2, '0');
  const m = String(now.getUTCMinutes()).padStart(2, '0');
  const s = String(now.getUTCSeconds()).padStart(2, '0');
  document.getElementById('utc-time').textContent = `${h}:${m}:${s}`;
}
setInterval(updateClock, 1000);
updateClock();

// ── State ────────────────────────────────────────────────────────────────────
let launches = [];
let heroInterval = null;

// ── API ──────────────────────────────────────────────────────────────────────
const API_URL      = 'https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=15&format=json';
const API_URL_FREE = 'https://fdo.rocketlaunch.live/json/launches/next/5';

async function fetchLaunches() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.results || []).filter(l => l.net);
  } catch (e) {
    console.warn('Primary API failed, trying fallback…', e);
    return fetchFallback();
  }
}

async function fetchFallback() {
  try {
    const res = await fetch(API_URL_FREE);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return (data.result || []).map(l => ({
      id: l.id,
      name: l.name || 'Unknown Mission',
      net: l.t0 ? l.t0 + 'Z' : null,
      status: { abbrev: l.launch_description?.includes('GO') ? 'Go' : 'TBD' },
      rocket: { configuration: { name: l.vehicle?.name || 'Unknown Rocket', manufacturer: { name: l.provider?.name || '' } } },
      pad: { name: l.pad?.name || 'Unknown Pad', location: { name: l.pad?.location?.name || '' } },
    })).filter(l => l.net);
  } catch (e2) {
    console.error('Fallback API also failed:', e2);
    return null;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function formatDateTime(iso) {
  if (!iso) return 'TBD';
  const d = new Date(iso);
  if (isNaN(d)) return 'TBD';
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${String(d.getUTCDate()).padStart(2,'0')} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} — ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')} UTC`;
}

function getCountdownParts(iso) {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (isNaN(target)) return null;
  const diff = target - Date.now();
  const abs  = Math.abs(diff);
  return {
    d: Math.floor(abs / 86400000),
    h: Math.floor((abs % 86400000) / 3600000),
    m: Math.floor((abs % 3600000) / 60000),
    s: Math.floor((abs % 60000) / 1000),
    neg: diff < 0,
    diff,
  };
}

function pad2(n) { return String(n).padStart(2, '0'); }

function countdownString(parts) {
  if (!parts) return 'TBD';
  const prefix = parts.neg ? 'T+' : 'T-';
  if (parts.d > 0) return `${prefix}${parts.d}d ${pad2(parts.h)}h ${pad2(parts.m)}m`;
  return `${prefix}${pad2(parts.h)}:${pad2(parts.m)}:${pad2(parts.s)}`;
}

function statusInfo(launch) {
  const abbrev = (launch.status?.abbrev || '').toLowerCase();
  if (abbrev === 'go')              return { cls: 'status-go',   label: 'GO' };
  if (abbrev === 'tbd' || abbrev === 'tbc') return { cls: 'status-tbd', label: abbrev.toUpperCase() };
  if (abbrev === 'hold')            return { cls: 'status-hold', label: 'HOLD' };
  const name = (launch.status?.name || '').toLowerCase();
  if (name.includes('go'))   return { cls: 'status-go',   label: 'GO' };
  if (name.includes('hold')) return { cls: 'status-hold', label: 'HOLD' };
  return { cls: 'status-tbd', label: 'TBD' };
}

function rocketName(l)   { return l.rocket?.configuration?.name || 'Unknown Rocket'; }
function providerName(l) { return l.rocket?.configuration?.manufacturer?.name || l.launch_service_provider?.name || ''; }
function padName(l) {
  const pad = l.pad?.name || '';
  const loc = l.pad?.location?.name || '';
  return (loc && loc !== pad) ? `${pad}, ${loc}` : (pad || 'Unknown Pad');
}

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ── Hero ─────────────────────────────────────────────────────────────────────
function renderHero(launch) {
  const st   = statusInfo(launch);
  const hero = document.getElementById('hero-content');
  hero.innerHTML = `
    <div class="hero-grid">
      <div>
        <div class="hero-mission">
          ${escHtml(launch.name)}
          <span class="status-badge ${st.cls}">${st.label}</span>
        </div>
        <div class="hero-details">
          <div class="hero-detail"><span class="icon">🚀</span><strong>${escHtml(rocketName(launch))}</strong></div>
          <div class="hero-detail"><span class="icon">📍</span><strong>${escHtml(padName(launch))}</strong></div>
          <div class="hero-detail"><span class="icon">📅</span><strong>${formatDateTime(launch.net)}</strong></div>
        </div>
      </div>
      <div class="countdown-box" id="hero-countdown"></div>
    </div>`;
  updateHeroCountdown(launch.net);
  if (heroInterval) clearInterval(heroInterval);
  heroInterval = setInterval(() => updateHeroCountdown(launch.net), 1000);
}

function updateHeroCountdown(net) {
  const box = document.getElementById('hero-countdown');
  if (!box) return;
  const parts = getCountdownParts(net);
  if (!parts) {
    box.classList.add('countdown-tbd');
    box.innerHTML = `<div class="countdown-unit" style="grid-column:1/-1"><span class="countdown-value">TBD</span><span class="countdown-label">Date</span></div>`;
    return;
  }
  parts.neg ? box.classList.add('countdown-negative') : box.classList.remove('countdown-negative');
  box.innerHTML = `
    <div class="countdown-unit"><span class="countdown-value">${String(parts.d).padStart(2,'0')}</span><span class="countdown-label">Days</span></div>
    <div class="countdown-unit"><span class="countdown-value">${pad2(parts.h)}</span><span class="countdown-label">Hours</span></div>
    <div class="countdown-unit"><span class="countdown-value">${pad2(parts.m)}</span><span class="countdown-label">Mins</span></div>
    <div class="countdown-unit"><span class="countdown-value">${pad2(parts.s)}</span><span class="countdown-label">Secs</span></div>`;
}

// ── Cards ─────────────────────────────────────────────────────────────────────
function renderCards(list) {
  const grid = document.getElementById('launches-grid');
  grid.innerHTML = list.slice(1).map((l, i) => cardHtml(l, i + 2)).join('');
  document.getElementById('launch-count').textContent =
    `${list.length} upcoming launch${list.length !== 1 ? 'es' : ''}`;
}

function cardHtml(launch, num) {
  const st    = statusInfo(launch);
  const parts = getCountdownParts(launch.net);
  let cdCls   = 'card-countdown';
  if (parts && !parts.neg) {
    if (parts.diff < 3600000)       cdCls += ' very-soon';
    else if (parts.diff < 86400000) cdCls += ' soon';
  }
  return `
    <div class="launch-card">
      <div class="card-header">
        <div class="card-number">#${String(num).padStart(2,'0')}</div>
        <div class="card-mission">${escHtml(launch.name)}</div>
        <span class="status-badge ${st.cls}" style="flex-shrink:0">${st.label}</span>
      </div>
      <div class="card-meta">
        <div class="card-row"><span class="icon">🚀</span><span class="label">Rocket</span><span class="value">${escHtml(rocketName(launch))}</span></div>
        <div class="card-row"><span class="icon">📍</span><span class="label">Pad</span><span class="value">${escHtml(padName(launch))}</span></div>
        ${providerName(launch) ? `<div class="card-row"><span class="icon">🏢</span><span class="label">Provider</span><span class="value">${escHtml(providerName(launch))}</span></div>` : ''}
      </div>
      <div class="card-footer">
        <span class="card-datetime">${formatDateTime(launch.net)}</span>
        <span class="${cdCls}" data-net="${launch.net || ''}">${countdownString(parts)}</span>
      </div>
    </div>`;
}

// Live tick for card countdowns
setInterval(() => {
  document.querySelectorAll('.card-countdown[data-net]').forEach(el => {
    const parts = getCountdownParts(el.getAttribute('data-net'));
    el.textContent = countdownString(parts);
    el.className = 'card-countdown';
    if (parts && !parts.neg) {
      if (parts.diff < 3600000)       el.classList.add('very-soon');
      else if (parts.diff < 86400000) el.classList.add('soon');
    }
  });
}, 1000);

// ── Error ─────────────────────────────────────────────────────────────────────
function showError(container, msg) {
  container.innerHTML = `
    <div class="error-state">
      <div class="error-icon">⚠️</div>
      <div class="error-title">Telemetry Unavailable</div>
      <div class="error-msg">${escHtml(msg)}</div>
      <button class="retry-btn" onclick="init()">Retry Connection</button>
    </div>`;
}

// ── Init ──────────────────────────────────────────────────────────────────────
async function init() {
  const hero = document.getElementById('hero-content');
  const grid = document.getElementById('launches-grid');

  hero.innerHTML = `
    <div class="loader">
      <div class="loader-rocket">🚀</div>
      <div class="loader-text">Acquiring telemetry...</div>
      <div class="loader-bar"><div class="loader-bar-inner"></div></div>
    </div>`;
  grid.innerHTML = '';
  document.getElementById('launch-count').textContent = 'Loading...';

  const data = await fetchLaunches();

  if (!data || data.length === 0) {
    showError(hero, 'Could not reach launch data APIs. This may be a rate-limit or CORS issue. Try again in a few minutes.');
    document.getElementById('launch-count').textContent = '—';
    return;
  }

  launches = data;
  renderHero(launches[0]);
  renderCards(launches);
}

init();
setInterval(init, 5 * 60 * 1000); // refresh every 5 minutes
