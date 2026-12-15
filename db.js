// Base de données : PostgreSQL si DATABASE_URL est défini (hébergement),
// sinon SQLite intégré à Node (fichier local data/inscriptions.db).
const path = require('node:path');
const fs = require('node:fs');

const COLS = `prenom, telephone, telephone_norm, instagram, prestations, ville, statut_cliente, dispos, message, delete_token`;
// Même numéro : on remplace l'ancienne inscription par la nouvelle (pas de doublon, pas d'erreur).
const UPSERT = 'ON CONFLICT (telephone_norm) DO UPDATE SET ' +
  COLS.split(',').map(c => c.trim()).filter(c => c !== 'telephone_norm').map(c => `${c} = excluded.${c}`).join(', ');

function rowOut(r) {
  return {
    ...r,
    prestations: JSON.parse(r.prestations || '[]'),
    dispos: JSON.parse(r.dispos || '[]'),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

function vals(i) {
  return [i.prenom, i.telephone, i.telephone_norm, i.instagram, JSON.stringify(i.prestations),
    i.ville, i.statut_cliente, JSON.stringify(i.dispos), i.message, i.delete_token];
}

async function createPg(url) {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: url,
    // URL interne (même hébergeur) : pas de SSL. URL externe : mettre PGSSL=true.
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined,
  });
  await pool.query(`CREATE TABLE IF NOT EXISTS inscriptions (
    id SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    prenom TEXT NOT NULL, telephone TEXT NOT NULL, telephone_norm TEXT NOT NULL UNIQUE,
    instagram TEXT, prestations TEXT NOT NULL, ville TEXT NOT NULL, statut_cliente TEXT NOT NULL,
    dispos TEXT NOT NULL, message TEXT, delete_token TEXT NOT NULL UNIQUE)`);
  return {
    kind: 'postgres',
    async insert(i) {
      try {
        const r = await pool.query(
          `INSERT INTO inscriptions (${COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ${UPSERT}, created_at = now() RETURNING id, created_at`, vals(i));
        return r.rows[0];
      } catch (e) {
        if (e.code === '23505') { const err = new Error('duplicate'); err.duplicate = true; throw err; }
        throw e;
      }
    },
    async deleteByToken(t) { return (await pool.query('DELETE FROM inscriptions WHERE delete_token=$1', [t])).rowCount; },
    async deleteById(id) { return (await pool.query('DELETE FROM inscriptions WHERE id=$1', [id])).rowCount; },
    async all() { return (await pool.query('SELECT * FROM inscriptions ORDER BY created_at DESC')).rows.map(rowOut); },
  };
}

function createSqlite(file) {
  // Masque l'avertissement « ExperimentalWarning » de node:sqlite
  const emit = process.emitWarning;
  process.emitWarning = (w, ...a) => (String(w).includes('SQLite') ? undefined : emit.call(process, w, ...a));
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS inscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
    prenom TEXT NOT NULL, telephone TEXT NOT NULL, telephone_norm TEXT NOT NULL UNIQUE,
    instagram TEXT, prestations TEXT NOT NULL, ville TEXT NOT NULL, statut_cliente TEXT NOT NULL,
    dispos TEXT NOT NULL, message TEXT, delete_token TEXT NOT NULL UNIQUE)`);
  const ins = db.prepare(`INSERT INTO inscriptions (${COLS}) VALUES (?,?,?,?,?,?,?,?,?,?) ${UPSERT}, created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') RETURNING id, created_at`);
  return {
    kind: 'sqlite',
    async insert(i) {
      try { return ins.get(...vals(i)); } catch (e) {
        if (/UNIQUE/.test(e.message)) { const err = new Error('duplicate'); err.duplicate = true; throw err; }
        throw e;
      }
    },
    async deleteByToken(t) { return Number(db.prepare('DELETE FROM inscriptions WHERE delete_token=?').run(t).changes); },
    async deleteById(id) { return Number(db.prepare('DELETE FROM inscriptions WHERE id=?').run(id).changes); },
    async all() { return db.prepare('SELECT * FROM inscriptions ORDER BY created_at DESC').all().map(r => rowOut({ ...r })); },
  };
}

module.exports = async function openDb() {
  if (process.env.DATABASE_URL) return createPg(process.env.DATABASE_URL);
  return createSqlite(process.env.SQLITE_FILE || path.join(__dirname, 'data', 'inscriptions.db'));
};
