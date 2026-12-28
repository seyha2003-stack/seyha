const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const {
  UPLOADS_DIR,
  MEDIA_DIR,
  LOGO_DIR,
  ensureDirs,
  readDb,
  writeDb,
  hashPasscode,
  verifyPasscode,
  publicSettings,
  normalizeAnalytics
} = require('./lib/storage');
const { parseMultipart } = require('./lib/multipart');

const PORT = Number(process.env.PORT || 3080);
const PUBLIC_DIR = path.join(__dirname, 'public');
const sessions = new Map();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.ogg': 'video/ogg'
};

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const result = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function isAuthenticated(req) {
  const cookies = parseCookies(req);
  const token = cookies.pagoda_session;
  if (!token) return false;
  const session = sessions.get(token);
  if (!session) return false;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('error', reject);
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
  });
}

function sanitizeExt(filename, mimeType) {
  const extFromName = path.extname(filename || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
  if (extFromName && extFromName.length <= 6) return extFromName;
  const fallback = Object.entries(MIME_TYPES).find(([, mime]) => mime.startsWith(mimeType));
  return fallback ? fallback[0] : '.bin';
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveOrigin(req, settings) {
  if (settings.publicBaseUrl && settings.publicBaseUrl.trim()) {
    return settings.publicBaseUrl.trim().replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || 'http';
  const host = req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function buildOpenGraphTags(req, pathname, db) {
  const settings = db.settings;
  const origin = resolveOrigin(req, settings);

  let title = settings.pagodaName;
  let description = settings.pagodaSubtitle || settings.bannerNote;
  let imageUrl = settings.logoUrl || '/default-temple-cover.svg';
  let type = 'website';
  let videoUrl = '';

  if (pathname.startsWith('/media/')) {
    const id = pathname.slice('/media/'.length);
    const item = db.media.find((m) => m.id === id);
    if (item) {
      title = `${item.title} - ${settings.pagodaName}`;
      description = item.description || settings.pagodaSubtitle;
      if (item.type === 'photo') {
        imageUrl = item.url;
      } else if (item.type === 'video') {
        type = 'video.other';
        imageUrl = item.thumbnailUrl || settings.logoUrl || '/default-temple-cover.svg';
        if (item.url && item.url.startsWith('/')) {
          videoUrl = `${origin}${item.url}`;
        }
      }
    }
  } else if (pathname.startsWith('/event/')) {
    const id = pathname.slice('/event/'.length);
    const ev = db.events.find((e) => e.id === id);
    if (ev) {
      title = `${ev.title} (${ev.date}) - ${settings.pagodaName}`;
      description = ev.description || `${ev.time} • ${ev.location}`;
    }
  } else if (pathname.startsWith('/post/')) {
    const id = pathname.slice('/post/'.length);
    const post = db.posts.find((p) => p.id === id);
    if (post) {
      title = `${post.title} - ${settings.pagodaName}`;
      description = post.body.slice(0, 200);
      if (post.imageUrl) imageUrl = post.imageUrl;
    }
  }

  const absoluteImage = imageUrl.startsWith('http') ? imageUrl : `${origin}${imageUrl}`;
  const absoluteUrl = `${origin}${pathname}`;

  const tags = [
    `<title>${escapeHtml(title)}</title>`,
    `<link rel="icon" href="${escapeHtml(settings.logoUrl || '/default-logo.svg')}" />`,
    `<meta property="og:site_name" content="${escapeHtml(settings.pagodaName)}" />`,
    `<meta property="og:type" content="${escapeHtml(type)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(absoluteUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(absoluteImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(absoluteImage)}" />`
  ];

  if (videoUrl) {
    tags.push(`<meta property="og:video" content="${escapeHtml(videoUrl)}" />`);
    tags.push(`<meta property="og:video:type" content="video/mp4" />`);
  }
  if (settings.facebookAppId && settings.facebookAppId.trim()) {
    tags.push(`<meta property="fb:app_id" content="${escapeHtml(settings.facebookAppId.trim())}" />`);
  }

  return tags.join('\n  ');
}

function serveFileWithRanges(req, res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (Number.isNaN(start) || start >= stat.size || end >= stat.size || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes'
  });
  fs.createReadStream(filePath).pipe(res);
}

function safeResolve(baseDir, reqSubpath) {
  const cleaned = path.normalize(reqSubpath).replace(/^(\.\.(\/|\\|$))+/, '');
  const full = path.join(baseDir, cleaned);
  if (!full.startsWith(baseDir)) return null;
  return full;
}

function removeUploadedFileIfOwned(urlPath) {
  if (!urlPath || !urlPath.startsWith('/uploads/')) return;
  const rel = urlPath.slice('/uploads/'.length);
  const full = safeResolve(UPLOADS_DIR, rel);
  if (full && fs.existsSync(full)) {
    try {
      fs.unlinkSync(full);
    } catch {
      // ignore cleanup failure
    }
  }
}

async function handleApi(req, res, pathname) {
  const admin = isAuthenticated(req);

  if (req.method === 'GET' && pathname === '/api/bootstrap') {
    const db = readDb();
    return sendJson(res, 200, {
      settings: publicSettings(db.settings),
      media: db.media,
      events: db.events,
      monks: db.monks,
      donations: db.donations,
      posts: db.posts,
      analytics: db.analytics,
      isAdmin: admin
    });
  }

  if (req.method === 'POST' && pathname === '/api/analytics/visit') {
    const cookies = parseCookies(req);
    const db = readDb();
    const analytics = normalizeAnalytics(db);
    analytics.totalPageViews += 1;
    analytics.todayViews += 1;

    const extraHeaders = {};
    if (!cookies.pagoda_vid) {
      const vid = crypto.randomBytes(12).toString('hex');
      analytics.uniqueVisitors += 1;
      extraHeaders['Set-Cookie'] = `pagoda_vid=${vid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`;
    }
    writeDb(db);
    return sendJson(res, 200, { analytics }, extraHeaders);
  }

  if (req.method === 'POST' && pathname.startsWith('/api/analytics/media/')) {
    const id = pathname.slice('/api/analytics/media/'.length);
    const db = readDb();
    const analytics = normalizeAnalytics(db);
    if (db.media.some((m) => m.id === id)) {
      analytics.mediaViews[id] = (analytics.mediaViews[id] || 0) + 1;
      writeDb(db);
    }
    return sendJson(res, 200, { views: analytics.mediaViews[id] || 0, analytics });
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const db = readDb();
    if (!verifyPasscode(body.passcode || '', db.settings.adminPasscodeHash)) {
      return sendJson(res, 401, { error: 'លេខសម្ងាត់មិនត្រឹមត្រូវទេ' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, { expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
    return sendJson(
      res,
      200,
      { ok: true, isAdmin: true },
      { 'Set-Cookie': `pagoda_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` }
    );
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const cookies = parseCookies(req);
    if (cookies.pagoda_session) sessions.delete(cookies.pagoda_session);
    return sendJson(
      res,
      200,
      { ok: true, isAdmin: false },
      { 'Set-Cookie': 'pagoda_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' }
    );
  }

  if (!admin) {
    return sendJson(res, 403, { error: 'សូមចូលគណនីអ្នកគ្រប់គ្រង (Admin Login) ជាមុនសិន' });
  }

  if (req.method === 'PUT' && pathname === '/api/settings') {
    const body = await readJsonBody(req);
    const db = readDb();
    const editableKeys = [
      'pagodaName',
      'pagodaSubtitle',
      'abbotName',
      'address',
      'phone',
      'telegram',
      'facebookPageUrl',
      'facebookAppId',
      'publicBaseUrl',
      'bannerNote',
      'donationInfo'
    ];
    for (const key of editableKeys) {
      if (typeof body[key] === 'string') {
        db.settings[key] = body[key].trim();
      }
    }
    if (body.newPasscode && String(body.newPasscode).trim().length >= 4) {
      db.settings.adminPasscodeHash = hashPasscode(String(body.newPasscode).trim());
    }
    writeDb(db);
    return sendJson(res, 200, { settings: publicSettings(db.settings) });
  }

  if (req.method === 'POST' && pathname === '/api/logo') {
    const { files } = await parseMultipart(req, 15 * 1024 * 1024);
    const file = files[0];
    if (!file || !file.mimeType.startsWith('image/')) {
      return sendJson(res, 400, { error: 'សូមជ្រើសរើសឯកសាររូបភាពសម្រាប់ Logo (PNG, JPG, SVG, WebP)' });
    }
    const ext = sanitizeExt(file.originalFilename, file.mimeType);
    const filename = `logo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
    const dest = path.join(LOGO_DIR, filename);
    fs.writeFileSync(dest, file.data);

    const db = readDb();
    removeUploadedFileIfOwned(db.settings.logoUrl);
    db.settings.logoUrl = `/uploads/logo/${filename}`;
    writeDb(db);
    return sendJson(res, 200, { logoUrl: db.settings.logoUrl, settings: publicSettings(db.settings) });
  }

  if (req.method === 'POST' && pathname === '/api/media') {
    const contentType = req.headers['content-type'] || '';
    const db = readDb();

    if (contentType.includes('multipart/form-data')) {
      const { fields, files } = await parseMultipart(req);
      const file = files[0];
      if (!file) {
        return sendJson(res, 400, { error: 'សូមជ្រើសរើសឯកសាររូបភាព ឬវីដេអូ' });
      }
      const isVideo = file.mimeType.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.originalFilename);
      const isImage = file.mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.originalFilename);
      if (!isVideo && !isImage) {
        return sendJson(res, 400, { error: 'គាំទ្រតែឯកសាររូបភាព (JPG/PNG/WebP) និងវីដេអូ (MP4/WebM/MOV) ប៉ុណ្ណោះ' });
      }

      const ext = sanitizeExt(file.originalFilename, file.mimeType);
      const filename = `media-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.join(MEDIA_DIR, filename), file.data);

      const item = {
        id: `med-${crypto.randomUUID().slice(0, 8)}`,
        type: isVideo ? 'video' : 'photo',
        title: (fields.title || file.originalFilename || 'ឯកសារថ្មី').trim(),
        description: (fields.description || '').trim(),
        category: (fields.category || 'ទូទៅ').trim(),
        url: `/uploads/media/${filename}`,
        thumbnailUrl: isVideo ? db.settings.logoUrl : `/uploads/media/${filename}`,
        externalUrl: '',
        mimeType: file.mimeType,
        size: file.data.length,
        createdAt: new Date().toISOString()
      };
      db.media.unshift(item);
      writeDb(db);
      return sendJson(res, 201, { item });
    }

    const body = await readJsonBody(req);
    if (!body.externalUrl || !body.title) {
      return sendJson(res, 400, { error: 'សូមបញ្ចូលចំណងជើង និងតំណភ្ជាប់វីដេអូ/រូបភាព' });
    }
    const item = {
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      type: body.type === 'photo' ? 'photo' : 'video',
      title: String(body.title).trim(),
      description: String(body.description || '').trim(),
      category: String(body.category || 'ទូទៅ').trim(),
      url: String(body.externalUrl).trim(),
      thumbnailUrl: db.settings.logoUrl,
      externalUrl: String(body.externalUrl).trim(),
      mimeType: 'external/link',
      size: 0,
      createdAt: new Date().toISOString()
    };
    db.media.unshift(item);
    writeDb(db);
    return sendJson(res, 201, { item });
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/media/')) {
    const id = pathname.slice('/api/media/'.length);
    const db = readDb();
    const target = db.media.find((m) => m.id === id);
    if (!target) return sendJson(res, 404, { error: 'រកមិនឃើញឯកសារ' });
    removeUploadedFileIfOwned(target.url);
    db.media = db.media.filter((m) => m.id !== id);
    writeDb(db);
    return sendJson(res, 200, { ok: true });
  }

  // Generic CRUD for events, monks, donations, posts
  const collections = {
    '/api/events': { key: 'events', prefix: 'evt' },
    '/api/monks': { key: 'monks', prefix: 'mnk' },
    '/api/donations': { key: 'donations', prefix: 'don' },
    '/api/posts': { key: 'posts', prefix: 'pst' }
  };

  for (const [route, meta] of Object.entries(collections)) {
    if (req.method === 'POST' && pathname === route) {
      const body = await readJsonBody(req);
      const db = readDb();
      const entry = {
        id: `${meta.prefix}-${crypto.randomUUID().slice(0, 8)}`,
        ...body,
        createdAt: new Date().toISOString()
      };
      if (meta.key === 'donations') {
        entry.amount = Number(entry.amount) || 0;
      }
      db[meta.key].unshift(entry);
      writeDb(db);
      return sendJson(res, 201, { item: entry });
    }
    if (req.method === 'DELETE' && pathname.startsWith(`${route}/`)) {
      const id = pathname.slice(`${route}/`.length);
      const db = readDb();
      db[meta.key] = db[meta.key].filter((x) => x.id !== id);
      writeDb(db);
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: 'API endpoint not found' });
}

function serveAppShell(req, res, pathname) {
  const indexPath = path.join(PUBLIC_DIR, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  const db = readDb();
  const ogTags = buildOpenGraphTags(req, pathname, db);
  html = html.replace('<!-- OG_META_PLACEHOLDER -->', ogTags);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

ensureDirs();

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, pathname);
    }

    if (pathname.startsWith('/uploads/')) {
      const rel = pathname.slice('/uploads/'.length);
      const filePath = safeResolve(UPLOADS_DIR, rel);
      if (!filePath) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      return serveFileWithRanges(req, res, filePath);
    }

    // Check static assets in public/
    if (pathname !== '/' && pathname !== '/index.html') {
      const staticPath = safeResolve(PUBLIC_DIR, pathname.slice(1));
      if (staticPath && fs.existsSync(staticPath) && fs.statSync(staticPath).isFile()) {
        return serveFileWithRanges(req, res, staticPath);
      }
    }

    // SPA / Shareable routes with Open Graph metadata
    return serveAppShell(req, res, pathname);
  } catch (err) {
    console.error('Server error:', err);
    if (!res.headersSent) {
      sendJson(res, 500, { error: err.message || 'Internal Server Error' });
    }
  }
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Pagoda Management Web running at http://localhost:${PORT}`);
  });
}

module.exports = { server, buildOpenGraphTags };
