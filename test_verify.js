const assert = require('assert');
const { Readable, Writable } = require('stream');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const storage = require('./lib/storage');
const { parseMultipart } = require('./lib/multipart');
const { server } = require('./server');

function dispatch(method, url, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = new Readable({ read() {} });
    req.method = method;
    req.url = url;
    req.headers = { host: 'wat.example.org', ...headers };
    if (body) {
      req.push(Buffer.isBuffer(body) ? body : Buffer.from(body));
    }
    req.push(null);

    const chunks = [];
    const resHeaders = {};
    const res = new Writable({
      write(chunk, encoding, cb) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
        cb();
      }
    });
    res.statusCode = 200;
    res.headersSent = false;
    res.setHeader = (k, v) => { resHeaders[k.toLowerCase()] = v; };
    res.getHeader = (k) => resHeaders[k.toLowerCase()];
    res.writeHead = (status, hdrs = {}) => {
      res.statusCode = status;
      res.headersSent = true;
      for (const [k, v] of Object.entries(hdrs)) {
        resHeaders[k.toLowerCase()] = v;
      }
    };
    res.on('finish', () => {
      resolve({
        status: res.statusCode,
        headers: resHeaders,
        body: Buffer.concat(chunks)
      });
    });
    res.on('error', reject);

    server.emit('request', req, res);
  });
}

async function main() {
  // 1. Storage & auth hashing
  const db = storage.readDb();
  assert(db.settings && db.settings.pagodaName, 'Missing pagodaName');
  assert(storage.verifyPasscode('1234', db.settings.adminPasscodeHash), 'Default passcode 1234 failed');
  assert(!storage.verifyPasscode('9999', db.settings.adminPasscodeHash), 'Wrong passcode should fail');
  console.log('1. storage.js OK');

  // 2. Home HTML & Open Graph tags
  const homeRes = await dispatch('GET', '/');
  assert.strictEqual(homeRes.status, 200);
  const homeHtml = homeRes.body.toString('utf8');
  assert(homeHtml.includes('og:title') && homeHtml.includes('og:image'), 'Missing OG tags on /');
  console.log('2. Home HTML + Open Graph tags OK');

  // 3. Bootstrap API & Auth protection
  const bootRes = await dispatch('GET', '/api/bootstrap');
  const boot = JSON.parse(bootRes.body.toString('utf8'));
  assert.strictEqual(boot.isAdmin, false);
  assert(boot.events.length >= 1 && boot.monks.length >= 1);

  const unauthRes = await dispatch('POST', '/api/events', {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Unauthorized' })
  });
  assert.strictEqual(unauthRes.status, 403);

  const badLogin = await dispatch('POST', '/api/auth/login', {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ passcode: '0000' })
  });
  assert.strictEqual(badLogin.status, 401);

  const loginRes = await dispatch('POST', '/api/auth/login', {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ passcode: '1234' })
  });
  assert.strictEqual(loginRes.status, 200);
  const cookie = loginRes.headers['set-cookie'].split(';')[0];
  console.log('3. Bootstrap + Auth guard + Login OK');

  // 4. Multipart Video upload + Range 206 + Dynamic OG /media/:id + Delete
  const fakeMp4 = Buffer.from('00000018667479706d703432000000006d70343269736f6d000000086d646174', 'hex');
  const boundary = '----TestBoundary98765';
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nវីដេអូសាកល្បង\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="category"\r\n\r\nបុណ្យប្រពៃណី\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="ceremony.mp4"\r\nContent-Type: video/mp4\r\n\r\n`),
    fakeMp4,
    Buffer.from(`\r\n--${boundary}--\r\n`)
  ]);

  const uploadRes = await dispatch('POST', '/api/media', {
    headers: {
      cookie,
      'content-type': `multipart/form-data; boundary=${boundary}`
    },
    body: payload
  });
  assert.strictEqual(uploadRes.status, 201);
  const uploaded = JSON.parse(uploadRes.body.toString('utf8')).item;
  assert.strictEqual(uploaded.type, 'video');
  assert.strictEqual(uploaded.title, 'វីដេអូសាកល្បង');

  const rangeRes = await dispatch('GET', uploaded.url, { headers: { range: 'bytes=0-15' } });
  assert.strictEqual(rangeRes.status, 206);
  assert.strictEqual(rangeRes.body.length, 16);
  assert(rangeRes.body.equals(fakeMp4.slice(0, 16)));

  const ogMediaRes = await dispatch('GET', `/media/${uploaded.id}`);
  const ogMediaHtml = ogMediaRes.body.toString('utf8');
  assert(ogMediaHtml.includes('og:video') && ogMediaHtml.includes('វីដេអូសាកល្បង'));

  const delRes = await dispatch('DELETE', `/api/media/${uploaded.id}`, { headers: { cookie } });
  assert.strictEqual(delRes.status, 200);
  console.log('4. Multipart Video upload, 206 Range streaming, /media/:id OG tags, & cleanup OK');

  // 5. Client JS syntax check
  new vm.Script(fs.readFileSync(path.join(__dirname, 'public', 'app.js'), 'utf8'));
  console.log('5. public/app.js syntax OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
