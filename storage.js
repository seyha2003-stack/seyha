const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const MEDIA_DIR = path.join(UPLOADS_DIR, 'media');
const LOGO_DIR = path.join(UPLOADS_DIR, 'logo');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function ensureDirs() {
  for (const dir of [DATA_DIR, UPLOADS_DIR, MEDIA_DIR, LOGO_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function hashPasscode(passcode, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(passcode), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPasscode(passcode, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, originalHash] = stored.split(':');
  const candidate = crypto.scryptSync(String(passcode), salt, 64);
  const original = Buffer.from(originalHash, 'hex');
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

function createInitialDb() {
  return {
    settings: {
      pagodaName: 'វត្តសុវណ្ណារាម (គំរូ)',
      pagodaSubtitle: 'មជ្ឈមណ្ឌលព្រះពុទ្ធសាសនា វប្បធម៌ និងសប្បុរសធម៌',
      abbotName: 'ព្រះតេជគុណ ព្រះគ្រូចៅអធិការ',
      address: 'ភូមិសុវណ្ណ ឃុំរុងរឿង ស្រុកសុខសាន្ត ខេត្តសៀមរាប',
      phone: '012 345 678 / 098 765 432',
      telegram: 'https://t.me/',
      facebookPageUrl: 'https://www.facebook.com/facebook',
      facebookAppId: '',
      publicBaseUrl: '',
      logoUrl: '/default-logo.svg',
      bannerNote: 'សូមស្វាគមន៍ពុទ្ធបរិស័ទ និងសប្បុរសជនទាំងអស់មកកាន់គេហទំព័រផ្លូវការរបស់វត្ត',
      donationInfo: 'ABA Bank: 000 123 456 (Wat Sovannaram) | ACLEDA: 012 345 678',
      adminPasscodeHash: hashPasscode('1234')
    },
    media: [
      {
        id: 'med-welcome-1',
        type: 'photo',
        title: 'ទិដ្ឋភាពព្រះវិហារ និងទីធ្លាវត្ត',
        description: 'ទីធ្លាវត្តអារាមដ៏ស្ងប់ស្ងាត់ សម្រាប់ពុទ្ធបរិស័ទមកធ្វើបុណ្យទាន និងសមាធិ។',
        category: 'ទូទៅ',
        url: '/default-temple-cover.svg',
        thumbnailUrl: '/default-temple-cover.svg',
        externalUrl: '',
        mimeType: 'image/svg+xml',
        size: 0,
        createdAt: new Date().toISOString()
      }
    ],
    events: [
      {
        id: 'evt-1',
        title: 'ពិធីបុណ្យកឋិនទានសាមគ្គី',
        date: '2026-11-05',
        time: '07:30 - 11:30 ព្រឹក',
        location: 'ឧបដ្ឋានសាលា វត្តសុវណ្ណារាម',
        description: 'សូមគោរពអញ្ជើញពុទ្ធបរិស័ទជិតឆ្ងាយ ចូលរួមអនុមោទនាបុណ្យកឋិនទានសាមគ្គី ដើម្បីប្រមូលបច្ច័យកសាងសមិទ្ធផលនានាក្នុងវត្ត។',
        createdAt: new Date().toISOString()
      },
      {
        id: 'evt-2',
        title: 'កម្មវិធីស្តាប់ព្រះធម៌ទេសនា និងសមាធិថ្ងៃសីល',
        date: '2026-12-15',
        time: '18:00 - 20:00 ល្ងាច',
        location: 'ព្រះវិហារ',
        description: 'កម្មវិធីស្វាធ្យាយធម៌ នមស្ការព្រះរតនត្រ័យ និងអប់រំចិត្តរៀងរាល់ថ្ងៃឧបោសថសីល។',
        createdAt: new Date().toISOString()
      }
    ],
    monks: [
      {
        id: 'mnk-1',
        name: 'ព្រះគ្រូ សុវណ្ណបញ្ញា',
        role: 'ព្រះចៅអធិការវត្ត',
        type: 'ព្រះសង្ឃ',
        vassa: '១៨ វស្សា',
        phone: '012 345 678',
        note: 'ទទួលបន្ទុកដឹកនាំកិច្ចការសាសនា និងការកសាងវត្ត'
      },
      {
        id: 'mnk-2',
        name: 'ភិក្ខុ ចន្ទសិរី',
        role: 'ព្រះគ្រូសូត្រស្តាំ / គ្រប់គ្រងប្រព័ន្ធផ្សព្វផ្សាយ',
        type: 'ព្រះសង្ឃ',
        vassa: '៨ វស្សា',
        phone: '098 111 222',
        note: 'រៀបចំរូបភាព វីដេអូ និងការផ្សព្វផ្សាយលើ Facebook វត្ត'
      },
      {
        id: 'mnk-3',
        name: 'លោកអាចារ្យ សុខ វិបុល',
        role: 'ប្រធានគណៈកម្មការអាចារ្យវត្ត',
        type: 'គណៈកម្មការ',
        vassa: '-',
        phone: '017 888 999',
        note: 'សម្របសម្រួលពិធីបុណ្យ និងបញ្ជីបច្ច័យសប្បុរសធម៌'
      }
    ],
    donations: [
      {
        id: 'don-1',
        kind: 'income',
        donorName: 'លោក ហេង សុខា និងក្រុមគ្រួសារ',
        purpose: 'បច្ច័យកសាងកុដិ និងទឹកភ្លើង',
        amount: 200000,
        currency: 'KHR',
        date: '2026-12-01',
        note: 'ប្រគេនផ្ទាល់ដល់គណៈកម្មការ'
      },
      {
        id: 'don-2',
        kind: 'income',
        donorName: 'អ្នកស្រី ចាន់ ម៉ាលី (តាមរយៈ ABA)',
        purpose: 'បច្ច័យចង្ហាន់ប្រចាំថ្ងៃ',
        amount: 50,
        currency: 'USD',
        date: '2026-12-05',
        note: 'ឧទ្ទិសកុសលជូនមាតាបិតា'
      },
      {
        id: 'don-3',
        kind: 'expense',
        donorName: 'គណៈកម្មការវត្ត',
        purpose: 'ទូទាត់ថ្លៃអគ្គិសនី និងទឹកស្អាតប្រចាំខែ',
        amount: 150000,
        currency: 'KHR',
        date: '2026-12-06',
        note: 'មានវិក្កយបត្រត្រឹមត្រូវ'
      }
    ],
    posts: [
      {
        id: 'pst-1',
        title: 'សេចក្តីជូនដំណឹង ស្តីពីការប្រមូលផ្តុំរូបភាព និងវីដេអូប្រវត្តិវត្ត',
        body: 'គណៈកម្មការវត្តសូមថ្លែងអំណរគុណដល់ពុទ្ធបរិស័ទដែលបានចូលរួមថតរូបភាព និងវីដេអូសកម្មភាពបុណ្យទាននានា។ លោកអ្នកអាចទស្សនា និងចែករំលែកបន្តទៅកាន់ Facebook ដើម្បីផ្សព្វផ្សាយពុទ្ធសាសនា និងទាក់ទាញសទ្ធាជ្រះថ្លាពីសប្បុរសជនជិតឆ្ងាយ។',
        author: 'គណៈកម្មការផ្សព្វផ្សាយវត្ត',
        imageUrl: '/default-temple-cover.svg',
        createdAt: new Date().toISOString()
      }
    ],
    analytics: {
      totalPageViews: 0,
      uniqueVisitors: 0,
      todayDate: new Date().toISOString().slice(0, 10),
      todayViews: 0,
      mediaViews: {}
    }
  };
}

function normalizeAnalytics(db) {
  const today = new Date().toISOString().slice(0, 10);
  if (!db.analytics) {
    db.analytics = {
      totalPageViews: 0,
      uniqueVisitors: 0,
      todayDate: today,
      todayViews: 0,
      mediaViews: {}
    };
  }
  if (db.analytics.todayDate !== today) {
    db.analytics.todayDate = today;
    db.analytics.todayViews = 0;
  }
  if (!db.analytics.mediaViews || typeof db.analytics.mediaViews !== 'object') {
    db.analytics.mediaViews = {};
  }
  return db.analytics;
}

function readDb() {
  ensureDirs();
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    writeDb(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const db = JSON.parse(raw);
  normalizeAnalytics(db);
  return db;
}

function writeDb(db) {
  ensureDirs();
  const tempPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_FILE);
}

function publicSettings(settings) {
  const { adminPasscodeHash, ...rest } = settings;
  return rest;
}

module.exports = {
  DATA_DIR,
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
};
