// Protect — servidor privado de ubicación familiar.
// Recibe ubicaciones de la app OwnTracks (en segundo plano) o del navegador,
// las guarda SOLO en este servidor y las muestra en un mapa a la familia.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { basicAuth, loadUsers, DATA_DIR } from './auth.js';

const PORT = Number(process.env.PORT || 8080);
// Días de historial que se guardan (0 = no guardar historial, solo la última ubicación).
const HISTORY_DAYS = Number(process.env.HISTORIAL_DIAS ?? 7);

const LATEST_FILE = path.join(DATA_DIR, 'ubicaciones.json');
const HISTORY_DIR = path.join(DATA_DIR, 'historial');
fs.mkdirSync(HISTORY_DIR, { recursive: true });

let latest = {};
try {
  latest = JSON.parse(fs.readFileSync(LATEST_FILE, 'utf8'));
} catch {}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function record(user, p) {
  const lat = num(p.lat);
  const lon = num(p.lon);
  if (lat === undefined || lon === undefined || Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
  const point = {
    lat,
    lon,
    acc: num(p.acc),
    batt: num(p.batt),
    vel: num(p.vel),
    tst: num(p.tst) || Math.floor(Date.now() / 1000),
    src: p.src === 'web' ? 'web' : 'app',
  };
  // Ignora puntos más viejos que el último guardado (OwnTracks a veces reenvía en lote).
  if (!latest[user] || point.tst >= latest[user].tst) {
    latest[user] = point;
    fs.writeFileSync(LATEST_FILE, JSON.stringify(latest), { mode: 0o600 });
  }
  if (HISTORY_DAYS > 0) {
    fs.appendFileSync(path.join(HISTORY_DIR, `${user}.jsonl`), JSON.stringify(point) + '\n', { mode: 0o600 });
  }
  return true;
}

// Borra historial más viejo que HISTORIAL_DIAS, una vez por hora.
function pruneHistory() {
  const cutoff = Date.now() / 1000 - HISTORY_DAYS * 86400;
  for (const f of fs.readdirSync(HISTORY_DIR)) {
    const file = path.join(HISTORY_DIR, f);
    if (HISTORY_DAYS <= 0) { fs.rmSync(file); continue; }
    const kept = fs
      .readFileSync(file, 'utf8')
      .split('\n')
      .filter((l) => {
        try { return l && JSON.parse(l).tst >= cutoff; } catch { return false; }
      });
    fs.writeFileSync(file, kept.length ? kept.join('\n') + '\n' : '', { mode: 0o600 });
  }
}
pruneHistory();
setInterval(pruneHistory, 60 * 60 * 1000);

function familyList() {
  const users = loadUsers();
  return Object.entries(users).map(([id, u]) => ({
    id,
    name: u.name,
    color: u.color,
    ...(latest[id] || {}),
  }));
}

const app = express();
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store',
  });
  next();
});
app.use(express.json({ limit: '1mb' }));

app.get('/salud', (req, res) => res.json({ ok: true }));

// Todo lo demás requiere usuario y contraseña.
app.use(basicAuth);

// --- OwnTracks (modo HTTP) ---
// La app envía su ubicación; respondemos con la ubicación del resto de la familia
// para que también aparezcan dentro de la app OwnTracks.
app.post('/owntracks', (req, res) => {
  const msgs = Array.isArray(req.body) ? req.body : [req.body];
  for (const m of msgs) if (m && m._type === 'location') record(req.user, m);

  const out = [];
  for (const f of familyList()) {
    if (f.id === req.user || f.lat === undefined) continue;
    const topic = `owntracks/${f.id}/telefono`;
    out.push({ _type: 'card', name: f.name, tid: f.id.slice(0, 2), topic });
    out.push({
      _type: 'location', topic, tid: f.id.slice(0, 2),
      lat: f.lat, lon: f.lon, tst: f.tst,
      ...(f.acc !== undefined && { acc: Math.round(f.acc) }),
      ...(f.batt !== undefined && { batt: Math.round(f.batt) }),
    });
  }
  res.json(out);
});

// --- API para el mapa web ---
app.get('/api/yo', (req, res) => res.json({ id: req.user, name: req.profile.name, color: req.profile.color }));

app.get('/api/familia', (req, res) => res.json(familyList()));

app.post('/api/ubicacion', (req, res) => {
  const ok = record(req.user, { ...req.body, src: 'web', tst: undefined });
  res.status(ok ? 204 : 400).end();
});

app.get('/api/historial/:id', (req, res) => {
  const id = String(req.params.id).toLowerCase();
  if (!loadUsers()[id]) return res.status(404).json([]);
  const hours = Math.min(Number(req.query.horas) || 24, HISTORY_DAYS * 24);
  const since = Date.now() / 1000 - hours * 3600;
  const file = path.join(HISTORY_DIR, `${id}.jsonl`);
  if (!fs.existsSync(file)) return res.json([]);
  const points = fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } })
    .filter((p) => p.tst >= since)
    .sort((a, b) => a.tst - b.tst)
    .map(({ lat, lon, tst }) => ({ lat, lon, tst }));
  res.json(points);
});

app.use('/leaflet', express.static(path.resolve('node_modules/leaflet/dist')));
app.use(express.static(path.resolve('public')));

app.listen(PORT, () => {
  const n = Object.keys(loadUsers()).length;
  console.log(`Protect escuchando en el puerto ${PORT} — ${n} integrante(s).`);
  if (!n) console.log("Agrega a alguien con: node usuarios.js agregar mama 'UnaClaveLarga123' \"Mamá\"");
});
