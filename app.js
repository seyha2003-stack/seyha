const state = {
  settings: {},
  media: [],
  events: [],
  monks: [],
  donations: [],
  posts: [],
  analytics: { totalPageViews: 0, uniqueVisitors: 0, todayViews: 0, mediaViews: {} },
  isAdmin: false,
  mediaFilterType: 'all',
  mediaFilterCategory: 'all',
  mediaSearch: ''
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function getShareBaseUrl() {
  const pub = (state.settings.publicBaseUrl || '').trim().replace(/\/+$/, '');
  return pub || window.location.origin;
}

function shareUrlOnFacebook(path) {
  const target = `${getShareBaseUrl()}${path}`;
  const fbShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(target)}`;
  window.open(fbShare, '_blank', 'noopener,noreferrer,width=680,height=520');
}

function copyShareLink(path) {
  const target = `${getShareBaseUrl()}${path}`;
  navigator.clipboard?.writeText(target).then(
    () => showToast(`បានចម្លងតំណ៖ ${target}`),
    () => showToast(target)
  );
}

function getYoutubeEmbed(url) {
  if (!url) return null;
  const m1 = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
  return m1 ? `https://www.youtube.com/embed/${m1[1]}` : null;
}

function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

async function apiJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'មានបញ្ហាក្នុងការតភ្ជាប់');
  return data;
}

function switchSection(sectionId) {
  document.querySelectorAll('.page-section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));

  const targetSec = document.getElementById(`sec-${sectionId}`);
  const targetBtn = document.querySelector(`.nav-btn[data-section="${sectionId}"]`);
  if (targetSec) targetSec.classList.add('active');
  if (targetBtn) targetBtn.classList.add('active');
  document.getElementById('mainNav').classList.remove('open');
}

function switchAdminTab(tabName) {
  document.querySelectorAll('.admin-tab').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.admin-panel').forEach((p) => p.classList.remove('active'));
  document.querySelector(`.admin-tab[data-admin-tab="${tabName}"]`)?.classList.add('active');
  document.getElementById(`atab-${tabName}`)?.classList.add('active');
  if (tabName === 'facebook') {
    refreshFacebookTools();
  }
}

function renderBranding() {
  const s = state.settings;
  const logo = s.logoUrl || '/default-logo.svg';

  document.getElementById('navLogo').src = logo;
  document.getElementById('heroLogo').src = logo;
  document.getElementById('footerLogo').src = logo;
  document.getElementById('settingsLogoPreview').src = logo;
  const splashLogo = document.getElementById('splashLogo');
  const splashTitle = document.getElementById('splashTitle');
  if (splashLogo) splashLogo.src = logo;
  if (splashTitle) splashTitle.textContent = s.pagodaName || 'វត្តអារាម';

  const tickerText = `☸ សូមស្វាគមន៍មកកាន់ ${s.pagodaName || 'វត្តអារាម'} • ${s.bannerNote || ''} • 💳 ${s.donationInfo || ''} • 📞 ${s.phone || ''} ☸`;
  const t1 = document.getElementById('tickerText1');
  const t2 = document.getElementById('tickerText2');
  if (t1) t1.textContent = tickerText;
  if (t2) t2.textContent = tickerText;

  document.getElementById('navPagodaName').textContent = s.pagodaName || 'វត្តអារាម';
  document.getElementById('navPagodaSub').textContent = s.pagodaSubtitle || '';
  document.getElementById('heroTitle').textContent = s.pagodaName || 'វត្តអារាម';
  document.getElementById('heroSubtitle').textContent = s.pagodaSubtitle || '';
  document.getElementById('heroBannerNote').textContent = s.bannerNote || '';
  document.getElementById('heroAbbot').textContent = s.abbotName || '-';
  document.getElementById('heroAddress').textContent = s.address || '-';
  document.getElementById('heroPhone').textContent = s.phone || '-';
  document.getElementById('heroDonationInfo').textContent = s.donationInfo || '-';

  document.getElementById('footerName').textContent = s.pagodaName || '';
  document.getElementById('footerAddress').textContent = s.address || '';
  document.getElementById('footerPhone').textContent = s.phone || '';

  const fbUrl = s.facebookPageUrl || 'https://www.facebook.com';
  document.getElementById('openFbPageBtn').href = fbUrl;
  document.getElementById('sidebarFbLink').href = fbUrl;
  document.getElementById('footerFbLink').href = fbUrl;

  const embedBox = document.getElementById('fbEmbedContainer');
  if (s.facebookPageUrl && s.facebookPageUrl.includes('facebook.com')) {
    const pluginSrc = `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(
      s.facebookPageUrl
    )}&tabs=timeline&width=340&height=340&small_header=true&adapt_container_width=true&hide_cover=false&show_facepile=true`;
    embedBox.innerHTML = `<iframe src="${pluginSrc}" height="340" scrolling="no" allowfullscreen="true" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" loading="lazy"></iframe>`;
  } else {
    embedBox.innerHTML = '';
  }

  // Populate Settings form
  const form = document.getElementById('settingsForm');
  if (form) {
    for (const key of [
      'pagodaName',
      'pagodaSubtitle',
      'abbotName',
      'address',
      'phone',
      'donationInfo',
      'bannerNote',
      'facebookPageUrl',
      'publicBaseUrl'
    ]) {
      if (form.elements[key]) {
        form.elements[key].value = s[key] || '';
      }
    }
  }
}

function renderPosts() {
  const container = document.getElementById('homePostsList');
  if (!state.posts.length) {
    container.innerHTML = '<div class="card muted">មិនទាន់មានសេចក្តីជូនដំណឹងនៅឡើយទេ។</div>';
    return;
  }
  container.innerHTML = state.posts
    .map(
      (p) => `
    <article class="card">
      <div class="media-cat">${esc(p.author || 'គណៈកម្មការវត្ត')} • ${esc((p.createdAt || '').slice(0, 10))}</div>
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.body)}</p>
      <div class="media-actions mt-sm">
        <button class="btn btn-fb btn-sm" onclick="shareUrlOnFacebook('/post/${esc(p.id)}')">📘 Share ទៅ Facebook</button>
        <button class="btn btn-outline btn-sm" onclick="copyShareLink('/post/${esc(p.id)}')">🔗 ចម្លងតំណ</button>
      </div>
    </article>`
    )
    .join('');
}

function renderAnalytics() {
  const a = state.analytics || {};
  const total = formatNumber(a.totalPageViews || 0);
  const uniq = formatNumber(a.uniqueVisitors || 0);
  const today = formatNumber(a.todayViews || 0);

  const elTotal = document.getElementById('statTotalViews');
  const elUniq = document.getElementById('statUniqueVisitors');
  const elToday = document.getElementById('statTodayViews');
  const elFooter = document.getElementById('footerViews');
  if (elTotal) elTotal.textContent = total;
  if (elUniq) elUniq.textContent = uniq;
  if (elToday) elToday.textContent = today;
  if (elFooter) elFooter.textContent = total;

  const adminBar = document.getElementById('adminAnalyticsBar');
  if (adminBar) {
    const mediaViewsTotal = Object.values(a.mediaViews || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
    adminBar.innerHTML = `
      <div class="stat-card">
        <div class="muted small">👁 ចំនួនចូលមើលវេបសាយសរុប</div>
        <div class="stat-value">${total} ដង</div>
      </div>
      <div class="stat-card">
        <div class="muted small">👤 ចំនួនអ្នកទស្សនា (Unique Visitors)</div>
        <div class="stat-value">${uniq} នាក់</div>
      </div>
      <div class="stat-card">
        <div class="muted small">📅 ចូលមើលថ្ងៃនេះ</div>
        <div class="stat-value">${today} ដង</div>
      </div>
      <div class="stat-card">
        <div class="muted small">🎬 ចំនួនចុចមើលរូបភាព/វីដេអូសរុប</div>
        <div class="stat-value">${formatNumber(mediaViewsTotal)} ដង</div>
      </div>
    `;
  }
}

function renderMediaCard(m) {
  const yt = getYoutubeEmbed(m.url);
  let thumbHtml = '';
  if (m.type === 'photo') {
    thumbHtml = `<img src="${esc(m.url)}" alt="${esc(m.title)}" loading="lazy" />`;
  } else if (yt) {
    thumbHtml = `<img src="${esc(state.settings.logoUrl || '/default-temple-cover.svg')}" alt="${esc(m.title)}" />`;
  } else if (m.externalUrl) {
    thumbHtml = `<img src="${esc(state.settings.logoUrl || '/default-temple-cover.svg')}" alt="${esc(m.title)}" />`;
  } else {
    thumbHtml = `<video src="${esc(m.url)}" muted preload="metadata"></video>`;
  }
  const views = (state.analytics?.mediaViews || {})[m.id] || 0;

  return `
  <div class="media-card">
    <div class="media-thumb-wrap" onclick="openMediaModal('${esc(m.id)}')">
      ${thumbHtml}
      <span class="media-type-badge">${m.type === 'video' ? '▶ វីដេអូ' : '🖼 រូបភាព'}</span>
      <span class="media-views-badge">👁 ${formatNumber(views)}</span>
    </div>
    <div class="media-body">
      <div>
        <span class="media-cat">${esc(m.category || 'ទូទៅ')}</span>
        <h4>${esc(m.title)}</h4>
        ${m.description ? `<p class="muted small">${esc(m.description)}</p>` : ''}
      </div>
      <div class="media-actions">
        <button class="btn btn-gold btn-sm" onclick="openMediaModal('${esc(m.id)}')">បើកមើល</button>
        <button class="btn btn-fb btn-sm" onclick="shareUrlOnFacebook('/media/${esc(m.id)}')">📘 Share</button>
      </div>
    </div>
  </div>`;
}

function renderMedia() {
  const homeGrid = document.getElementById('homeMediaGrid');
  homeGrid.innerHTML = state.media.slice(0, 4).map(renderMediaCard).join('') || '<p class="muted">មិនទាន់មានរូបភាព ឬវីដេអូ។</p>';

  const filtered = state.media.filter((m) => {
    if (state.mediaFilterType !== 'all' && m.type !== state.mediaFilterType) return false;
    if (state.mediaFilterCategory !== 'all' && m.category !== state.mediaFilterCategory) return false;
    if (state.mediaSearch) {
      const q = state.mediaSearch.toLowerCase();
      const hay = `${m.title} ${m.description} ${m.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const archiveGrid = document.getElementById('mediaArchiveGrid');
  archiveGrid.innerHTML = filtered.length
    ? filtered.map(renderMediaCard).join('')
    : '<div class="card muted">រកមិនឃើញរូបភាព ឬវីដេអូតាមលក្ខខណ្ឌនេះទេ។</div>';
}

function openMediaModal(id) {
  const m = state.media.find((x) => x.id === id);
  if (!m) return;

  apiJson(`/api/analytics/media/${encodeURIComponent(id)}`, { method: 'POST' })
    .then((res) => {
      if (res.analytics) {
        state.analytics = res.analytics;
        renderAnalytics();
        renderMedia();
      }
      const badge = document.getElementById('modalMediaViews');
      if (badge) badge.textContent = `👁 បានចូលមើល ${formatNumber(res.views)} ដង`;
    })
    .catch(() => {});

  const yt = getYoutubeEmbed(m.url);
  let playerHtml = '';
  if (m.type === 'photo') {
    playerHtml = `<img src="${esc(m.url)}" alt="${esc(m.title)}" class="modal-media-el" />`;
  } else if (yt) {
    playerHtml = `<iframe src="${esc(yt)}" class="modal-media-el" style="height:420px;border:none;" allowfullscreen></iframe>`;
  } else if (m.externalUrl) {
    playerHtml = `<div class="card"><p>វីដេអូខាងក្រៅ៖</p><a href="${esc(m.externalUrl)}" target="_blank" rel="noopener" class="btn btn-fb">បើកទស្សនានៅតំណដើម ↗</a></div>`;
  } else {
    playerHtml = `<video src="${esc(m.url)}" controls autoplay class="modal-media-el"></video>`;
  }

  const currentViews = (state.analytics?.mediaViews || {})[m.id] || 0;
  document.getElementById('modalBody').innerHTML = `
    ${playerHtml}
    <div class="mt-sm">
      <span class="media-cat">${esc(m.category)}</span>
      <span id="modalMediaViews" class="media-cat">👁 បានចូលមើល ${formatNumber(currentViews)} ដង</span>
      <h2>${esc(m.title)}</h2>
      <p class="muted">${esc(m.description || '')}</p>
      <div class="media-actions mt-sm">
        <button class="btn btn-fb" onclick="shareUrlOnFacebook('/media/${esc(m.id)}')">📘 ចែករំលែកទៅ Facebook</button>
        <button class="btn btn-outline" onclick="copyShareLink('/media/${esc(m.id)}')">🔗 ចម្លងតំណ</button>
        ${!m.externalUrl ? `<a href="${esc(m.url)}" download class="btn btn-gold">⬇ ទាញយកឯកសារ</a>` : ''}
      </div>
    </div>
  `;
  document.getElementById('mediaModal').classList.remove('hidden');
}

function closeMediaModal() {
  document.getElementById('modalBody').innerHTML = '';
  document.getElementById('mediaModal').classList.add('hidden');
}

function renderEvents() {
  const homeEvents = document.getElementById('homeEventsList');
  homeEvents.innerHTML =
    state.events
      .slice(0, 4)
      .map(
        (e) => `
      <div class="mini-item">
        <div class="event-date-pill">${esc(e.date)}</div>
        <div><strong>${esc(e.title)}</strong></div>
        <div class="muted small">${esc(e.time || '')} • ${esc(e.location || '')}</div>
      </div>`
      )
      .join('') || '<div class="muted small">មិនទាន់មានកម្មវិធីបុណ្យ។</div>';

  const fullList = document.getElementById('eventsList');
  fullList.innerHTML =
    state.events
      .map(
        (e) => `
      <div class="card">
        <span class="event-date-pill">📅 ${esc(e.date)}</span>
        <h3>${esc(e.title)}</h3>
        <p class="muted small">⏰ ${esc(e.time || '-')} | 📍 ${esc(e.location || '-')}</p>
        <p>${esc(e.description || '')}</p>
        <div class="media-actions mt-sm">
          <button class="btn btn-fb btn-sm" onclick="shareUrlOnFacebook('/event/${esc(e.id)}')">📘 Share ទៅ Facebook</button>
          <button class="btn btn-outline btn-sm" onclick="copyShareLink('/event/${esc(e.id)}')">🔗 ចម្លងតំណ</button>
        </div>
      </div>`
      )
      .join('') || '<div class="card muted">មិនទាន់មានកម្មវិធីបុណ្យ។</div>';
}

function renderMonks() {
  const container = document.getElementById('monksList');
  container.innerHTML =
    state.monks
      .map(
        (m) => `
      <div class="card">
        <span class="media-cat">${esc(m.type || 'ព្រះសង្ឃ')}</span>
        <h3>${esc(m.name)}</h3>
        <p><strong>តួនាទី៖</strong> ${esc(m.role)}</p>
        ${m.vassa && m.vassa !== '-' ? `<p class="small"><strong>វស្សា៖</strong> ${esc(m.vassa)}</p>` : ''}
        ${m.phone ? `<p class="small"><strong>ទូរស័ព្ទ៖</strong> ${esc(m.phone)}</p>` : ''}
        ${m.note ? `<p class="muted small">${esc(m.note)}</p>` : ''}
      </div>`
      )
      .join('') || '<div class="card muted">មិនទាន់មានទិន្នន័យព្រះសង្ឃ និងគណៈកម្មការ។</div>';
}

function renderDonations() {
  let inKhr = 0, outKhr = 0, inUsd = 0, outUsd = 0;
  for (const d of state.donations) {
    const amt = Number(d.amount) || 0;
    if (d.currency === 'USD') {
      if (d.kind === 'expense') outUsd += amt;
      else inUsd += amt;
    } else {
      if (d.kind === 'expense') outKhr += amt;
      else inKhr += amt;
    }
  }

  document.getElementById('donationStats').innerHTML = `
    <div class="stat-card">
      <div class="muted small">ចំណូលបច្ច័យសរុប (រៀល)</div>
      <div class="stat-value">${formatNumber(inKhr)} ៛</div>
    </div>
    <div class="stat-card">
      <div class="muted small">ចំណាយសរុប (រៀល)</div>
      <div class="stat-value">${formatNumber(outKhr)} ៛</div>
    </div>
    <div class="stat-card">
      <div class="muted small">សមតុល្យនៅសល់ (រៀល)</div>
      <div class="stat-value">${formatNumber(inKhr - outKhr)} ៛</div>
    </div>
    <div class="stat-card">
      <div class="muted small">សមតុល្យនៅសល់ (ដុល្លារ)</div>
      <div class="stat-value">$${formatNumber(inUsd - outUsd)}</div>
      <div class="muted small">ចំណូល $${formatNumber(inUsd)} / ចំណាយ $${formatNumber(outUsd)}</div>
    </div>
  `;

  const tbody = document.getElementById('donationsTableBody');
  tbody.innerHTML =
    state.donations
      .map(
        (d) => `
      <tr>
        <td>${esc(d.date)}</td>
        <td><span class="${d.kind === 'expense' ? 'badge-out' : 'badge-in'}">${d.kind === 'expense' ? 'ចំណាយ' : 'ចំណូល'}</span></td>
        <td>${esc(d.donorName)}</td>
        <td>${esc(d.purpose)}</td>
        <td><strong>${formatNumber(d.amount)} ${d.currency === 'USD' ? '$' : '៛'}</strong></td>
        <td class="muted small">${esc(d.note || '')}</td>
      </tr>`
      )
      .join('') || '<tr><td colspan="6" class="muted">មិនទាន់មានកំណត់ត្រា។</td></tr>';
}

function renderAdminState() {
  const loginCard = document.getElementById('adminLoginCard');
  const dash = document.getElementById('adminDashboard');
  const navLabel = document.getElementById('adminNavLabel');

  if (state.isAdmin) {
    loginCard.classList.add('hidden');
    dash.classList.remove('hidden');
    navLabel.textContent = '✓ គ្រប់គ្រង & Facebook';
    renderAdminLists();
  } else {
    loginCard.classList.remove('hidden');
    dash.classList.add('hidden');
    navLabel.textContent = 'គ្រប់គ្រង & Facebook';
  }
}

function renderAdminLists() {
  document.getElementById('adminMediaList').innerHTML =
    state.media
      .map(
        (m) => `
      <div class="admin-row">
        <div><strong>${m.type === 'video' ? '🎬' : '🖼'} ${esc(m.title)}</strong> <span class="muted small">(${esc(m.category)})</span></div>
        <button class="btn btn-danger" onclick="deleteItem('/api/media/${esc(m.id)}')">លុប</button>
      </div>`
      )
      .join('') || '<div class="muted small">ទទេ</div>';

  document.getElementById('adminPostsList').innerHTML =
    state.posts
      .map(
        (p) => `
      <div class="admin-row">
        <div><strong>${esc(p.title)}</strong></div>
        <button class="btn btn-danger" onclick="deleteItem('/api/posts/${esc(p.id)}')">លុប</button>
      </div>`
      )
      .join('') || '<div class="muted small">ទទេ</div>';

  document.getElementById('adminEventsList').innerHTML =
    state.events
      .map(
        (e) => `
      <div class="admin-row">
        <div><strong>${esc(e.title)}</strong> <span class="muted small">(${esc(e.date)})</span></div>
        <button class="btn btn-danger" onclick="deleteItem('/api/events/${esc(e.id)}')">លុប</button>
      </div>`
      )
      .join('') || '<div class="muted small">ទទេ</div>';

  document.getElementById('adminMonksList').innerHTML =
    state.monks
      .map(
        (m) => `
      <div class="admin-row">
        <div><strong>${esc(m.name)}</strong> <span class="muted small">(${esc(m.role)})</span></div>
        <button class="btn btn-danger" onclick="deleteItem('/api/monks/${esc(m.id)}')">លុប</button>
      </div>`
      )
      .join('') || '<div class="muted small">ទទេ</div>';

  document.getElementById('adminDonationsList').innerHTML =
    state.donations
      .map(
        (d) => `
      <div class="admin-row">
        <div><strong>${esc(d.donorName)}</strong> - ${formatNumber(d.amount)} ${d.currency === 'USD' ? '$' : '៛'}</div>
        <button class="btn btn-danger" onclick="deleteItem('/api/donations/${esc(d.id)}')">លុប</button>
      </div>`
      )
      .join('') || '<div class="muted small">ទទេ</div>';
}

async function deleteItem(endpoint) {
  if (!confirm('តើអ្នកពិតជាចង់លុបទិន្នន័យនេះមែនទេ?')) return;
  try {
    await apiJson(endpoint, { method: 'DELETE' });
    showToast('បានលុបដោយជោគជ័យ');
    await loadBootstrap();
  } catch (err) {
    showToast(err.message);
  }
}

/* FACEBOOK HUB TOOLS */
function refreshFacebookTools() {
  const photos = state.media.filter((m) => m.type === 'photo');
  const photoSelect = document.getElementById('fbPhotoSelect');
  photoSelect.innerHTML = photos.length
    ? photos.map((p) => `<option value="${esc(p.url)}">${esc(p.title)}</option>`).join('')
    : '<option value="/default-temple-cover.svg">រូបភាពគំរូវត្ត</option>';

  const capSelect = document.getElementById('fbCaptionSource');
  const options = [
    `<option value="pagoda">ព័ត៌មានទូទៅរបស់វត្ត</option>`,
    ...state.events.map((e) => `<option value="event:${esc(e.id)}">កម្មវិធីបុណ្យ៖ ${esc(e.title)}</option>`),
    ...state.posts.map((p) => `<option value="post:${esc(p.id)}">សេចក្តីជូនដំណឹង៖ ${esc(p.title)}</option>`)
  ];
  capSelect.innerHTML = options.join('');

  drawBrandedCanvas();
  generateFbCaption();
}

function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function drawBrandedCanvas() {
  const canvas = document.getElementById('brandedCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const photoUrl = document.getElementById('fbPhotoSelect').value || '/default-temple-cover.svg';
  const logoUrl = state.settings.logoUrl || '/default-logo.svg';
  const pos = document.getElementById('fbLogoPosSelect').value;
  const caption = document.getElementById('fbOverlayCaption').value.trim();

  try {
    const [photo, logo] = await Promise.all([loadImg(photoUrl), loadImg(logoUrl)]);
    const W = 1200;
    const H = 800;
    canvas.width = W;
    canvas.height = H;

    // Cover-crop photo into 1200x800
    const scale = Math.max(W / photo.width, H / photo.height);
    const dw = photo.width * scale;
    const dh = photo.height * scale;
    ctx.fillStyle = '#1b0b09';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(photo, (W - dw) / 2, (H - dh) / 2, dw, dh);

    // Subtle gold frame
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, W - 10, H - 10);

    // Bottom caption strip
    if (caption || state.settings.pagodaName) {
      const grad = ctx.createLinearGradient(0, H - 170, 0, H);
      grad.addColorStop(0, 'rgba(30, 8, 6, 0)');
      grad.addColorStop(1, 'rgba(30, 8, 6, 0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, H - 170, W, 170);

      ctx.fillStyle = '#f6d365';
      ctx.font = 'bold 34px "Noto Sans Khmer", sans-serif';
      ctx.fillText(caption || state.settings.pagodaName, 36, H - 64);

      ctx.fillStyle = '#ffffff';
      ctx.font = '24px "Noto Sans Khmer", sans-serif';
      ctx.fillText(`${state.settings.pagodaName || ''} • ${state.settings.phone || ''}`, 36, H - 26);
    }

    // Circular Logo Badge
    const size = 136;
    const margin = 32;
    let lx = W - size - margin;
    let ly = margin;
    if (pos === 'top-left') {
      lx = margin;
      ly = margin;
    } else if (pos === 'bottom-right') {
      lx = W - size - margin;
      ly = H - size - margin;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(lx + size / 2, ly + size / 2, size / 2 + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#f0c954';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(lx + size / 2, ly + size / 2, size / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(lx, ly, size, size);
    ctx.drawImage(logo, lx, ly, size, size);
    ctx.restore();
  } catch {
    // ignore load failures while switching
  }
}

function generateFbCaption() {
  const val = document.getElementById('fbCaptionSource').value;
  const s = state.settings;
  let text = '';

  if (val.startsWith('event:')) {
    const ev = state.events.find((x) => x.id === val.slice(6));
    if (ev) {
      text = `☸ ${s.pagodaName}\n📅 កម្មវិធីបុណ្យ៖ ${ev.title}\n🗓 កាលបរិច្ឆេទ៖ ${ev.date}\n⏰ ពេលវេលា៖ ${ev.time || '-'}\n📍 ទីតាំង៖ ${ev.location || s.address}\n\n${ev.description || ''}\n\n🙏 សូមអនុមោទនាបុណ្យកុសល!\n💳 ចូលរួមបច្ច័យ៖ ${s.donationInfo}\n🌐 មើលព័ត៌មានលម្អិត៖ ${getShareBaseUrl()}/event/${ev.id}\n#វត្តអារាម #ព្រះពុទ្ធសាសនា #បុណ្យប្រពៃណី`;
    }
  } else if (val.startsWith('post:')) {
    const p = state.posts.find((x) => x.id === val.slice(5));
    if (p) {
      text = `📢 ${p.title}\n🏛 ${s.pagodaName}\n\n${p.body}\n\n📞 ទំនាក់ទំនង៖ ${s.phone}\n🌐 តំណវេបសាយ៖ ${getShareBaseUrl()}/post/${p.id}\n#វត្តអារាម #សប្បុរសធម៌`;
    }
  } else {
    text = `☸ សូមស្វាគមន៍មកកាន់ ${s.pagodaName}\n${s.pagodaSubtitle}\n\n📍 អាសយដ្ឋាន៖ ${s.address}\n📞 ទំនាក់ទំនង៖ ${s.phone}\n💳 ប្រគេនបច្ច័យតាមធនាគារ៖ ${s.donationInfo}\n\n🌐 ទស្សនារូបភាព វីដេអូ និងបញ្ជីបច្ច័យតម្លាភាព៖ ${getShareBaseUrl()}\n#ព្រះពុទ្ធសាសនា #វប្បធម៌ខ្មែរ`;
  }

  document.getElementById('fbGeneratedCaption').value = text;
}

async function loadBootstrap() {
  const data = await apiJson('/api/bootstrap');
  state.settings = data.settings || {};
  state.media = data.media || [];
  state.events = data.events || [];
  state.monks = data.monks || [];
  state.donations = data.donations || [];
  state.posts = data.posts || [];
  state.analytics = data.analytics || state.analytics;
  state.isAdmin = Boolean(data.isAdmin);

  renderBranding();
  renderAnalytics();
  renderPosts();
  renderMedia();
  renderEvents();
  renderMonks();
  renderDonations();
  renderAdminState();
}

function handleInitialDeepLink() {
  const path = window.location.pathname;
  if (path.startsWith('/media/')) {
    const id = path.slice('/media/'.length);
    switchSection('media');
    openMediaModal(id);
  } else if (path.startsWith('/event/')) {
    switchSection('events');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  // Navigation
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });
  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.goto));
  });
  document.getElementById('mobileMenuBtn').addEventListener('click', () => {
    document.getElementById('mainNav').classList.toggle('open');
  });

  document.getElementById('shareHomeFbBtn').addEventListener('click', () => shareUrlOnFacebook('/'));
  document.getElementById('quickUploadBtn').addEventListener('click', () => {
    switchSection('admin');
    switchAdminTab('upload');
  });

  // Media filters
  document.querySelectorAll('[data-media-type]').forEach((chip) => {
    chip.addEventListener('click', () => {
      document.querySelectorAll('[data-media-type]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      state.mediaFilterType = chip.dataset.mediaType;
      renderMedia();
    });
  });
  document.getElementById('mediaCategoryFilter').addEventListener('change', (e) => {
    state.mediaFilterCategory = e.target.value;
    renderMedia();
  });
  document.getElementById('mediaSearchInput').addEventListener('input', (e) => {
    state.mediaSearch = e.target.value.trim();
    renderMedia();
  });

  // Modal close
  document.getElementById('closeModalBtn').addEventListener('click', closeMediaModal);
  document.getElementById('modalBackdrop').addEventListener('click', closeMediaModal);

  // Admin tabs
  document.querySelectorAll('.admin-tab').forEach((t) => {
    t.addEventListener('click', () => switchAdminTab(t.dataset.adminTab));
  });

  // Login / Logout
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const passcode = document.getElementById('loginPasscode').value;
      await apiJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ passcode })
      });
      document.getElementById('loginPasscode').value = '';
      showToast('ចូលគណនីអ្នកគ្រប់គ្រងបានជោគជ័យ');
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await apiJson('/api/auth/logout', { method: 'POST' });
    showToast('បានចាកចេញ');
    await loadBootstrap();
  });

  // Upload Photo/Video file
  document.getElementById('uploadMediaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('uploadMediaSubmitBtn');
    const file = document.getElementById('mediaFileInput').files[0];
    if (!file) return;

    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', document.getElementById('mediaTitleInput').value);
    fd.append('category', document.getElementById('mediaCategoryInput').value);
    fd.append('description', document.getElementById('mediaDescInput').value);

    btn.disabled = true;
    btn.textContent = 'កំពុងរក្សាទុក...';
    try {
      const res = await fetch('/api/media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'បង្ហោះមិនបានជោគជ័យ');
      e.target.reset();
      showToast('រក្សាទុករូបភាព/វីដេអូបានជោគជ័យ!');
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'រក្សាទុកឯកសារ';
    }
  });

  // External Video/Image URL
  document.getElementById('externalMediaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiJson('/api/media', {
        method: 'POST',
        body: JSON.stringify({
          type: document.getElementById('extTypeInput').value,
          title: document.getElementById('extTitleInput').value,
          externalUrl: document.getElementById('extUrlInput').value,
          category: document.getElementById('extCategoryInput').value,
          description: document.getElementById('extDescInput').value
        })
      });
      e.target.reset();
      showToast('បានបន្ថែមតំណភ្ជាប់ជោគជ័យ');
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Upload Custom Logo
  document.getElementById('logoUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('logoFileInput').files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      const res = await fetch('/api/logo', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'ប្តូរ Logo មិនបានជោគជ័យ');
      e.target.reset();
      showToast('បានដាក់ Logo ថ្មីជោគជ័យ!');
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Save Pagoda Settings
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = Object.fromEntries(fd.entries());
    try {
      await apiJson('/api/settings', { method: 'PUT', body: JSON.stringify(payload) });
      e.target.elements.newPasscode.value = '';
      showToast('បានរក្សាទុកព័ត៌មានវត្តជោគជ័យ');
      await loadBootstrap();
    } catch (err) {
      showToast(err.message);
    }
  });

  // CRUD Forms
  const bindCrudForm = (formId, endpoint) => {
    document.getElementById(formId).addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(e.target).entries());
      try {
        await apiJson(endpoint, { method: 'POST', body: JSON.stringify(payload) });
        e.target.reset();
        showToast('បានរក្សាទុកទិន្នន័យ');
        await loadBootstrap();
      } catch (err) {
        showToast(err.message);
      }
    });
  };
  bindCrudForm('addPostForm', '/api/posts');
  bindCrudForm('addEventForm', '/api/events');
  bindCrudForm('addMonkForm', '/api/monks');
  bindCrudForm('addDonationForm', '/api/donations');

  // Facebook Hub events
  ['fbPhotoSelect', 'fbLogoPosSelect', 'fbOverlayCaption'].forEach((id) => {
    document.getElementById(id).addEventListener('input', drawBrandedCanvas);
    document.getElementById(id).addEventListener('change', drawBrandedCanvas);
  });
  document.getElementById('fbCaptionSource').addEventListener('change', generateFbCaption);
  document.getElementById('copyFbCaptionBtn').addEventListener('click', () => {
    const txt = document.getElementById('fbGeneratedCaption').value;
    navigator.clipboard?.writeText(txt).then(() => showToast('បានចម្លងខ្លឹមសារសម្រាប់ Facebook!'));
  });
  document.getElementById('shareCustomFbBtn').addEventListener('click', () => shareUrlOnFacebook('/'));
  document.getElementById('downloadBrandedPngBtn').addEventListener('click', () => {
    const canvas = document.getElementById('brandedCanvas');
    const a = document.createElement('a');
    a.download = `wat-facebook-post-${Date.now()}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });

  await loadBootstrap();
  apiJson('/api/analytics/visit', { method: 'POST' })
    .then((res) => {
      if (res.analytics) {
        state.analytics = res.analytics;
        renderAnalytics();
      }
    })
    .catch(() => {});
  handleInitialDeepLink();
  setupInteractiveAnimations();
});

function setupInteractiveAnimations() {
  const splash = document.getElementById('welcomeSplash');
  if (splash) {
    const hideSplash = () => splash.classList.add('fade-out');
    splash.addEventListener('click', hideSplash);
    setTimeout(hideSplash, 1450);
  }

  const triggerLogoEffects = (imgEl, event) => {
    if (!imgEl) return;
    imgEl.classList.remove('is-spinning');
    void imgEl.offsetWidth;
    imgEl.classList.add('is-spinning');

    const rect = imgEl.getBoundingClientRect();
    const cx = event?.clientX || rect.left + rect.width / 2;
    const cy = event?.clientY || rect.top + rect.height / 2;
    const symbols = ['☸', '✨', '🪷', '✦'];

    for (let i = 0; i < 8; i++) {
      const span = document.createElement('span');
      span.className = 'logo-sparkle';
      span.textContent = symbols[i % symbols.length];
      const offsetX = (Math.random() - 0.5) * 90;
      const offsetY = (Math.random() - 0.5) * 40;
      span.style.left = `${cx + offsetX}px`;
      span.style.top = `${cy + offsetY}px`;
      span.style.setProperty('--dx', `${(Math.random() - 0.5) * 90}px`);
      document.body.appendChild(span);
      setTimeout(() => span.remove(), 1200);
    }
  };

  const heroStage = document.getElementById('heroLogoStage');
  const heroLogo = document.getElementById('heroLogo');
  if (heroStage && heroLogo) {
    heroStage.addEventListener('click', (e) => triggerLogoEffects(heroLogo, e));
  }

  const navLogo = document.getElementById('navLogo');
  if (navLogo) {
    navLogo.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      triggerLogoEffects(navLogo, e);
      switchSection('home');
    });
  }

  const footerLogo = document.getElementById('footerLogo');
  if (footerLogo) {
    footerLogo.addEventListener('click', (e) => triggerLogoEffects(footerLogo, e));
  }
}
