// Mini-site de pré-inscription — serveur Node sans framework.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const config = require('./config');
const openDb = require('./db');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const PUBLIC = path.join(__dirname, 'public');
const IS_PROD = process.env.NODE_ENV === 'production';

if (!ADMIN_PASSWORD) console.warn('⚠  ADMIN_PASSWORD non défini : la page /admin est désactivée.');

// ── Utilitaires ────────────────────────────────────────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' };

function send(res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...extra });
  res.end(data);
}
function sendFile(res, file, extra = {}) {
  fs.readFile(path.join(PUBLIC, file), (err, buf) => {
    if (err) return send(res, 404, 'Introuvable', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream', extra);
  });
}
function readJson(req, limit = 20_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

// Normalise un numéro pour repérer les doublons : 06 12 34 56 78 = +33 6 12 34 56 78
function normPhone(raw) {
  let d = String(raw).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('33') && d.length === 11) d = '0' + d.slice(2);
  if (d.startsWith('330') && d.length === 12) d = d.slice(2);
  return d;
}

// ── Limitation simple des requêtes (par IP) ───────────────────
const hits = new Map();
function limited(req, key, max, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const k = key + ip; const now = Date.now();
  const h = (hits.get(k) || []).filter(t => now - t < windowMs);
  h.push(now); hits.set(k, h);
  return h.length > max;
}
setInterval(() => hits.clear(), 60 * 60 * 1000).unref();

// ── Session admin (cookie signé) ──────────────────────────────
const SECRET = crypto.createHash('sha256').update('admin|' + ADMIN_PASSWORD + '|' + (process.env.SESSION_SECRET || '')).digest();
function makeSession() {
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  const sig = crypto.createHmac('sha256', SECRET).update(String(exp)).digest('hex');
  return `${exp}.${sig}`;
}
function isAdmin(req) {
  if (!ADMIN_PASSWORD) return false;
  const m = /(?:^|;\s*)adm=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const good = crypto.createHmac('sha256', SECRET).update(exp).digest('hex');
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
const cookieFlags = `Path=/; HttpOnly; SameSite=Strict${IS_PROD ? '; Secure' : ''}`;

// ── Validation d'une inscription ──────────────────────────────
function validate(b) {
  const errors = [];
  const prestaIds = new Set(config.prestations.map(p => p.id));
  const dispoIds = new Set(config.dispos.map(d => d.id));
  const prestations = Array.isArray(b.prestations) ? [...new Set(b.prestations.filter(p => prestaIds.has(p)))] : [];
  const dispos = Array.isArray(b.dispos) ? [...new Set(b.dispos.filter(d => dispoIds.has(d)))] : [];
  let ville = clean(b.ville, 60);
  if (ville === 'Autre' && config.villeAutre) ville = clean(b.villeAutre, 60);
  else if (!config.villes.includes(ville)) ville = '';
  const statut = ['deja', 'nouvelle'].includes(b.statut) ? b.statut : '';
  const prenom = clean(b.prenom, 40);
  const telephone = clean(b.telephone, 30);
  const telephone_norm = normPhone(telephone);
  const instagram = clean(b.instagram, 40).replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');

  if (!prestations.length) errors.push('Choisis au moins une prestation.');
  if (!ville) errors.push('Indique ta ville.');
  if (!statut) errors.push('Dis-moi si tu es déjà cliente.');
  if (!dispos.length) errors.push('Choisis au moins une dispo.');
  if (!prenom) errors.push('Ton prénom est obligatoire.');
  if (telephone_norm.length < 9 || telephone_norm.length > 15) errors.push('Ton numéro ne semble pas valide.');
  if (b.consentement !== true) errors.push('Coche la case pour accepter d\'être recontactée.');

  return {
    errors,
    data: { prenom, telephone, telephone_norm, instagram, prestations, dispos, ville, statut_cliente: statut, message: clean(b.message, 500) },
  };
}

// ── CSV ───────────────────────────────────────────────────────
function toCsv(rows) {
  const pT = Object.fromEntries(config.prestations.map(p => [p.id, p.titre]));
  const dT = Object.fromEntries(config.dispos.map(d => [d.id, d.titre]));
  const esc = v => {
    let s = String(v ?? '');
    // évite l'injection de formules dans Excel (sans abîmer « +33… » ni « @pseudo »)
    if (/^[=\t\r]/.test(s) || (/^[+\-@]/.test(s) && !/^\+?[\d\s().-]+$/.test(s) && !/^@[\w.]+$/.test(s))) s = "'" + s;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Date', 'Prénom', 'Téléphone', 'Instagram', 'Prestations', 'Ville', 'Cliente', 'Dispos', 'Petit mot'];
  const lines = rows.map(r => [
    new Date(r.created_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }),
    r.prenom, r.telephone, r.instagram ? '@' + r.instagram : '',
    r.prestations.map(p => pT[p] || p).join(', '), r.ville,
    r.statut_cliente === 'deja' ? 'Déjà cliente' : 'Nouvelle cliente',
    r.dispos.map(d => dT[d] || d).join(', '), r.message,
  ].map(esc).join(';'));
  return '﻿' + [head.join(';'), ...lines].join('\r\n'); // BOM + « ; » pour Excel en français
}

// ── Routeur ───────────────────────────────────────────────────
async function main() {
  const db = await openDb();
  console.log(`Base de données : ${db.kind}`);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.replace(/\/+$/, '') || '/';
    try {
      // Pages
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) return sendFile(res, 'index.html', { 'Cache-Control': 'no-cache' });
      if (req.method === 'GET' && p === '/admin') return sendFile(res, 'admin.html', { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
      if (req.method === 'GET' && p === '/supprimer') return sendFile(res, 'supprimer.html', { 'X-Robots-Tag': 'noindex' });
      if (req.method === 'GET' && p === '/confidentialite') return sendFile(res, 'confidentialite.html');
      if (req.method === 'GET' && p === '/favicon.ico') return sendFile(res, 'favicon.png', { 'Cache-Control': 'no-cache' });
      if (req.method === 'GET' && /^\/(style\.css|star\.svg|favicon\.svg|fond\.jpg|logo\.png|favicon\.png|apple-touch-icon\.png)$/.test(p)) return sendFile(res, p.slice(1), { 'Cache-Control': 'no-cache' });
      if (req.method === 'GET' && p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /admin\nDisallow: /supprimer\n', 'text/plain');

      // API publique
      if (req.method === 'GET' && p === '/api/config') return send(res, 200, config);

      if (req.method === 'POST' && p === '/api/inscription') {
        if (limited(req, 'ins', 30, 10 * 60 * 1000)) return send(res, 429, { error: 'Trop de tentatives, réessaie dans quelques minutes.' });
        const body = await readJson(req);
        if (body.website) return send(res, 200, { ok: true, token: '' }); // pot de miel anti-robots
        const { errors, data } = validate(body);
        if (errors.length) return send(res, 400, { error: errors[0] });
        data.delete_token = crypto.randomBytes(18).toString('base64url');
        try {
          await db.insert(data);
        } catch (e) {
          if (e.duplicate) return send(res, 409, { error: 'Ce numéro est déjà sur la liste. Tu es déjà inscrite, pas besoin de recommencer.' });
          throw e;
        }
        return send(res, 201, { ok: true, token: data.delete_token });
      }

      if (req.method === 'POST' && p === '/api/supprimer') {
        if (limited(req, 'del', 20, 10 * 60 * 1000)) return send(res, 429, { error: 'Trop de tentatives.' });
        const { token } = await readJson(req);
        if (typeof token !== 'string' || token.length < 10) return send(res, 400, { error: 'Lien invalide.' });
        const n = await db.deleteByToken(token);
        return send(res, 200, { ok: true, deleted: n > 0 });
      }

      // API admin
      if (req.method === 'POST' && p === '/api/admin/login') {
        if (limited(req, 'login', 8, 15 * 60 * 1000)) return send(res, 429, { error: 'Trop d\'essais. Attends 15 minutes.' });
        const { password } = await readJson(req);
        if (!ADMIN_PASSWORD) return send(res, 503, { error: 'Définis ADMIN_PASSWORD sur le serveur pour activer l\'admin.' });
        const a = crypto.createHash('sha256').update(String(password || '')).digest();
        const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
        if (!crypto.timingSafeEqual(a, b)) return send(res, 401, { error: 'Mot de passe incorrect.' });
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `adm=${makeSession()}; Max-Age=604800; ${cookieFlags}` });
      }
      if (req.method === 'POST' && p === '/api/admin/logout') {
        return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `adm=; Max-Age=0; ${cookieFlags}` });
      }
      if (p.startsWith('/api/admin/')) {
        if (!isAdmin(req)) return send(res, 401, { error: 'Non connectée.' });
        if (req.method === 'GET' && p === '/api/admin/inscriptions') {
          const rows = (await db.all()).map(({ delete_token, telephone_norm, ...r }) => r);
          return send(res, 200, { config, rows }, undefined, { 'Cache-Control': 'no-store' });
        }
        if (req.method === 'GET' && p === '/api/admin/export.csv') {
          const day = new Date().toISOString().slice(0, 10);
          return send(res, 200, toCsv(await db.all()), 'text/csv; charset=utf-8', {
            'Content-Disposition': `attachment; filename="inscriptions-${day}.csv"`, 'Cache-Control': 'no-store',
          });
        }
        if (req.method === 'DELETE' && /^\/api\/admin\/inscriptions\/\d+$/.test(p)) {
          const n = await db.deleteById(Number(p.split('/').pop()));
          return send(res, 200, { ok: true, deleted: n > 0 });
        }
      }

      send(res, 404, 'Page introuvable', 'text/plain; charset=utf-8');
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 500, { error: 'Oups, petit souci technique. Réessaie dans un instant.' });
    }
  });

  server.listen(PORT, () => console.log(`Prêt sur http://localhost:${PORT}  (admin : /admin)`));
}

main().catch(e => { console.error(e); process.exit(1); });
