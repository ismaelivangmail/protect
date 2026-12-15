// Usuarios y contraseñas (guardadas con scrypt, nunca en texto plano).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const USERS_FILE = path.join(DATA_DIR, 'usuarios.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

export function loadUsers() {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

export function saveUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600 });
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function checkPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(password, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

// Middleware de autenticación básica (la usan el navegador y OwnTracks).
// Limita intentos fallidos por IP para frenar ataques de fuerza bruta.
const fails = new Map();

export function basicAuth(req, res, next) {
  const ip = req.ip;
  const f = fails.get(ip);
  if (f && f.count >= 10 && Date.now() - f.last < 15 * 60 * 1000) {
    return res.status(429).send('Demasiados intentos. Espera 15 minutos.');
  }

  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');
  if (scheme === 'Basic' && encoded) {
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    const i = decoded.indexOf(':');
    const user = decoded.slice(0, i).trim().toLowerCase();
    const pass = decoded.slice(i + 1);
    const users = loadUsers();
    if (users[user] && checkPassword(pass, users[user].password)) {
      fails.delete(ip);
      req.user = user;
      req.profile = users[user];
      return next();
    }
    fails.set(ip, { count: (f?.count || 0) + 1, last: Date.now() });
  }

  res.set('WWW-Authenticate', 'Basic realm="Protect", charset="UTF-8"');
  res.status(401).send('Necesitas iniciar sesión.');
}
