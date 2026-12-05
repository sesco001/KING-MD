require('dotenv').config();
const path = require('path');
const chalk = require('chalk');

// Import owner from set.js (Goes up one folder to find it)
let set;
try {
    set = require('../set');
} catch (e) {
    set = { owner: [] }; 
}

// ================= DEFAULT BOT SETTINGS =================
const defaultSettings = {
  antilink: 'on',
  antilinkall: 'off',
  autobioText: 'KING M 𝚁𝙴𝙿𝚁𝙴𝚂𝙴𝙽𝚃𝚂 SHARP📌',
  autobio: 'on',
  antidelete: 'on',
  antitag: 'on',
  antibot: 'off',
  anticall: 'off',
  antistatus: 'off', 
  antiforeign: 'off',
  badword: 'off',
  chatbot: 'off',
  welcomegoodbye: 'off',
  autoread: 'off',
  mode: 'public',
  prefix: '.',
  autolike: 'on',
  autoview: 'on',
  wapresence: 'online',
  antiedit: 'private',
  antisticker: 'off',
  menuTitle: "KING MD VIP",
  antigroupmention: 'off',
  autolike_emojis: 'default',
  antimention: 'off',
  antiforward: 'off',
  autoreact: 'off'
};

// ================= MODE DETECTION =================
// If DATABASE_URL exists, use Postgres (Heroku/Render). 
// If NOT, use SQLite (Panel/VPS) and sync owner from set.js.
const usePostgres = !!process.env.DATABASE_URL;

let initializeDatabase, getSettings, updateSetting, addSudoOwner, removeSudoOwner, getSudoOwners, isSudoOwner, addBadword, removeBadword, getBadwords, saveViewOnceMedia, getViewOnceMedia;

if (usePostgres) {
  // ==========================================================
  // 🟦 OPTION A: POSTGRESQL (Heroku / Render)
  // ==========================================================
  console.log(chalk.cyan('[KING-M] ') + chalk.white('Database Mode: PostgreSQL (Cloud)'));
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  initializeDatabase = async function() {
    const client = await pool.connect();
    try {
      await client.query(`CREATE TABLE IF NOT EXISTS bot_settings (id SERIAL PRIMARY KEY, key TEXT UNIQUE NOT NULL, value TEXT NOT NULL);`);
      await client.query(`CREATE TABLE IF NOT EXISTS sudo_owners (id SERIAL PRIMARY KEY, number TEXT UNIQUE NOT NULL);`);
      await client.query(`CREATE TABLE IF NOT EXISTS badwords (id SERIAL PRIMARY KEY, word TEXT UNIQUE NOT NULL);`);
      await client.query(`CREATE TABLE IF NOT EXISTS view_once_media (id SERIAL PRIMARY KEY, chat_id TEXT NOT NULL, message_id TEXT NOT NULL, type TEXT NOT NULL, caption TEXT DEFAULT '', mimetype TEXT DEFAULT '', ptt BOOLEAN DEFAULT FALSE, media BYTEA NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW(), UNIQUE(chat_id, message_id));`);

      for (const [key, value] of Object.entries(defaultSettings)) {
        await client.query(`INSERT INTO bot_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING;`, [key, value]);
      }
      console.log(chalk.green('[KING-M] ') + chalk.white('PostgreSQL initialized'));
    } catch (err) { console.log(chalk.red('[ERROR] ') + chalk.white('PG Init: ' + err)); } finally { client.release(); }
  };

  // ... (Postgres functions) ...
  getSettings = async function() { const client = await pool.connect(); try { const res = await client.query(`SELECT key, value FROM bot_settings`); const settings = {}; res.rows.forEach(row => settings[row.key] = row.value); return { ...defaultSettings, ...settings }; } catch (err) { return defaultSettings; } finally { client.release(); } };
  updateSetting = async function(key, value) { const client = await pool.connect(); try { await client.query(`INSERT INTO bot_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [key, value]); return true; } catch (err) { return false; } finally { client.release(); } };
  addSudoOwner = async function(number) { const client = await pool.connect(); try { await client.query(`INSERT INTO sudo_owners (number) VALUES ($1) ON CONFLICT DO NOTHING`, [number]); return true; } catch (err) { return false; } finally { client.release(); } };
  removeSudoOwner = async function(number) { const client = await pool.connect(); try { await client.query(`DELETE FROM sudo_owners WHERE number = $1`, [number]); return true; } catch (err) { return false; } finally { client.release(); } };
  getSudoOwners = async function() { const client = await pool.connect(); try { const res = await client.query(`SELECT number FROM sudo_owners`); return res.rows.map(r => r.number); } catch (err) { return []; } finally { client.release(); } };
  isSudoOwner = async function(number) { const client = await pool.connect(); try { const res = await client.query(`SELECT 1 FROM sudo_owners WHERE number = $1`, [number]); return res.rowCount > 0; } catch (err) { return false; } finally { client.release(); } };
  addBadword = async function(word) { const client = await pool.connect(); try { await client.query(`INSERT INTO badwords (word) VALUES ($1) ON CONFLICT DO NOTHING`, [word.toLowerCase()]); return true; } catch (err) { return false; } finally { client.release(); } };
  removeBadword = async function(word) { const client = await pool.connect(); try { await client.query(`DELETE FROM badwords WHERE word = $1`, [word.toLowerCase()]); return true; } catch (err) { return false; } finally { client.release(); } };
  getBadwords = async function() { const client = await pool.connect(); try { const res = await client.query(`SELECT word FROM badwords`); return res.rows.map(r => r.word); } catch (err) { return []; } finally { client.release(); } };
  saveViewOnceMedia = async function(data) { const client = await pool.connect(); try { await client.query(`INSERT INTO view_once_media (chat_id, message_id, type, caption, mimetype, ptt, media) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (chat_id, message_id) DO UPDATE SET type = EXCLUDED.type, caption = EXCLUDED.caption, mimetype = EXCLUDED.mimetype, ptt = EXCLUDED.ptt, media = EXCLUDED.media, created_at = NOW()`, [data.chatId, data.messageId, data.type, data.caption || '', data.mimetype || '', Boolean(data.ptt), data.buffer]); return true; } catch (err) { console.error('[VIEW-ONCE CACHE] PostgreSQL save failed:', err.message); return false; } finally { client.release(); } };
  getViewOnceMedia = async function(chatId, messageId) { const client = await pool.connect(); try { const res = await client.query(`SELECT type, caption, mimetype, ptt, media FROM view_once_media WHERE chat_id = $1 AND message_id = $2 LIMIT 1`, [chatId, messageId]); if (!res.rows[0]) return null; return { ...res.rows[0], buffer: Buffer.from(res.rows[0].media) }; } catch (err) { console.error('[VIEW-ONCE CACHE] PostgreSQL read failed:', err.message); return null; } finally { client.release(); } };

} else {
  // ==========================================================
  // 🟩 OPTION B: SQLITE3 (Panel / VPS / Local)
  // ==========================================================
  console.log(chalk.cyan('[KING-M] ') + chalk.white('Database Mode: SQLite (Local)'));
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.resolve(__dirname, 'database.db');
  const db = new sqlite3.Database(dbPath);

  function query(sql, params = []) {
    return new Promise((resolve, reject) => {
      if (sql.trim().toUpperCase().startsWith('SELECT')) {
        db.all(sql, params, (err, rows) => { if (err) reject(err); else resolve(rows); });
      } else {
        db.run(sql, params, function(err) { if (err) reject(err); else resolve(this); });
      }
    });
  }

  initializeDatabase = async function() {
    try {
      await query(`CREATE TABLE IF NOT EXISTS bot_settings (id INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT UNIQUE NOT NULL, value TEXT NOT NULL);`);
      await query(`CREATE TABLE IF NOT EXISTS sudo_owners (id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT UNIQUE NOT NULL);`);
      await query(`CREATE TABLE IF NOT EXISTS badwords (id INTEGER PRIMARY KEY AUTOINCREMENT, word TEXT UNIQUE NOT NULL);`);
      await query(`CREATE TABLE IF NOT EXISTS view_once_media (id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id TEXT NOT NULL, message_id TEXT NOT NULL, type TEXT NOT NULL, caption TEXT DEFAULT '', mimetype TEXT DEFAULT '', ptt INTEGER DEFAULT 0, media BLOB NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(chat_id, message_id));`);

      // 1. Sync Default Settings
      for (const [key, value] of Object.entries(defaultSettings)) {
        await query(`INSERT OR IGNORE INTO bot_settings (key, value) VALUES (?, ?)`, [key, value]);
      }

      // 2. 👑 AUTO-SYNC OWNER FROM SET.JS 👑
      if (set.owner && Array.isArray(set.owner)) {
        for (const num of set.owner) {
          if (num) {
            await query(`INSERT OR IGNORE INTO sudo_owners (number) VALUES (?)`, [num.trim()]);
          }
        }
        console.log(chalk.green('[KING-M] ') + chalk.white(`Auto-synced ${set.owner.length} owner(s) from set.js`));
      }

      console.log(chalk.green('[KING-M] ') + chalk.white('SQLite initialized'));
    } catch (err) { console.log(chalk.red('[ERROR] ') + chalk.white('SQLite Init: ' + err)); }
  };

  // ... (SQLite functions) ...
  getSettings = async function() { try { const rows = await query(`SELECT key, value FROM bot_settings`); const settings = {}; rows.forEach(row => settings[row.key] = row.value); return { ...defaultSettings, ...settings }; } catch (err) { return defaultSettings; } };
  updateSetting = async function(key, value) { try { await query(`INSERT INTO bot_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`, [key, value]); return true; } catch (err) { return false; } };
  addSudoOwner = async function(number) { try { await query(`INSERT OR IGNORE INTO sudo_owners (number) VALUES (?)`, [number]); return true; } catch (err) { return false; } };
  removeSudoOwner = async function(number) { try { await query(`DELETE FROM sudo_owners WHERE number = ?`, [number]); return true; } catch (err) { return false; } };
  getSudoOwners = async function() { try { const rows = await query(`SELECT number FROM sudo_owners`); return rows.map(r => r.number); } catch (err) { return []; } };
  isSudoOwner = async function(number) { try { const rows = await query(`SELECT 1 FROM sudo_owners WHERE number = ?`, [number]); return rows.length > 0; } catch (err) { return false; } };
  addBadword = async function(word) { try { await query(`INSERT OR IGNORE INTO badwords (word) VALUES (?)`, [word.toLowerCase()]); return true; } catch (err) { return false; } };
  removeBadword = async function(word) { try { await query(`DELETE FROM badwords WHERE word = ?`, [word.toLowerCase()]); return true; } catch (err) { return false; } };
  getBadwords = async function() { try { const rows = await query(`SELECT word FROM badwords`); return rows.map(r => r.word); } catch (err) { return []; } };
  saveViewOnceMedia = async function(data) { try { await query(`INSERT INTO view_once_media (chat_id, message_id, type, caption, mimetype, ptt, media) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(chat_id, message_id) DO UPDATE SET type = excluded.type, caption = excluded.caption, mimetype = excluded.mimetype, ptt = excluded.ptt, media = excluded.media, created_at = CURRENT_TIMESTAMP`, [data.chatId, data.messageId, data.type, data.caption || '', data.mimetype || '', data.ptt ? 1 : 0, data.buffer]); return true; } catch (err) { console.error('[VIEW-ONCE CACHE] SQLite save failed:', err.message); return false; } };
  getViewOnceMedia = async function(chatId, messageId) { try { const rows = await query(`SELECT type, caption, mimetype, ptt, media FROM view_once_media WHERE chat_id = ? AND message_id = ? LIMIT 1`, [chatId, messageId]); if (!rows[0]) return null; return { ...rows[0], buffer: Buffer.isBuffer(rows[0].media) ? rows[0].media : Buffer.from(rows[0].media) }; } catch (err) { console.error('[VIEW-ONCE CACHE] SQLite read failed:', err.message); return null; } };
}

module.exports = {
  initializeDatabase,
  getSettings,
  updateSetting,
  addSudoOwner,
  removeSudoOwner,
  getSudoOwners,
  isSudoOwner,
  addBadword,
  removeBadword,
  getBadwords,
  saveViewOnceMedia,
  getViewOnceMedia
};
