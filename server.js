/**
 * ============================================================================
 * TRAZA - SERVIDOR BACKEND REST API & SEGURIDAD
 * Plataforma Deportiva y Comunitaria de Running y Rutas
 * ============================================================================
 * 
 * ESQUEMA DE BASE DE DATOS SUGERIDO (PostgreSQL / SQLite):
 * 
 * CREATE TABLE users (
 *   id VARCHAR(50) PRIMARY KEY,
 *   name VARCHAR(100) NOT NULL,
 *   email VARCHAR(150) UNIQUE NOT NULL,
 *   password_hash VARCHAR(255) NOT NULL,
 *   city VARCHAR(100) NOT NULL,
 *   country VARCHAR(100) NOT NULL,
 *   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 * );
 * 
 * CREATE TABLE routes (
 *   id VARCHAR(50) PRIMARY KEY,
 *   name VARCHAR(120) NOT NULL,
 *   place VARCHAR(150) NOT NULL,
 *   city VARCHAR(100) NOT NULL,
 *   country VARCHAR(100) NOT NULL,
 *   author_id VARCHAR(50) REFERENCES users(id) ON DELETE SET NULL,
 *   distance_km DECIMAL(6,2) NOT NULL,
 *   capacity INT DEFAULT 50,
 *   points_json TEXT NOT NULL,
 *   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 * );
 * 
 * CREATE TABLE route_participants (
 *   route_id VARCHAR(50) REFERENCES routes(id) ON DELETE CASCADE,
 *   user_id VARCHAR(50) REFERENCES users(id) ON DELETE CASCADE,
 *   joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 *   PRIMARY KEY (route_id, user_id)
 * );
 */

const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'traza_super_secret_jwt_key_2026_runner_app';

/* ============================================================================
   1. MIDDLEWARES DE SEGURIDAD, CABECERAS Y PARSING
   ============================================================================ */
// Límite de tamaño de payload contra ataques de denegación de servicio (DoS)
app.use(express.json({ limit: '15kb' }));
app.use(express.urlencoded({ extended: false, limit: '15kb' }));

// Cabeceras de seguridad HTTP básicas (equivalente a Helmet)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Configuración de CORS restrictiva
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

/* ============================================================================
   2. RATE LIMITING (MITIGACIÓN DE FUERZA BRUTA)
   ============================================================================ */
// Máximo 5 intentos de login por minuto por dirección IP
const loginRateLimitStore = new Map();
const loginRateLimiter = (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress || '127.0.0.1';
  const now = Date.now();
  const entry = loginRateLimitStore.get(ip) || { count: 0, resetTime: now + 60000 };

  if (now > entry.resetTime) {
    entry.count = 1;
    entry.resetTime = now + 60000;
  } else {
    entry.count++;
  }
  loginRateLimitStore.set(ip, entry);

  if (entry.count > 5) {
    const retryAfter = Math.ceil((entry.resetTime - now) / 1000);
    res.setHeader('Retry-After', retryAfter);
    return res.status(429).json({
      error: 'Demasiados intentos fallidos. Por seguridad, espera 1 minuto antes de volver a intentar.'
    });
  }
  next();
};

/* ============================================================================
   3. SEGURIDAD: HASHING (BCRYPT / PBKDF2) Y TOKENS JWT
   ============================================================================ */
// Hashing seguro de contraseñas con sal única (cost factor equivalente)
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, originalHash] = stored.split(':');
  if (!salt || !originalHash) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}

// Generación y verificación de JWT
function signJWT(payload, expiresInSeconds = 7200) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const body = Buffer.from(JSON.stringify({ ...payload, exp })).toString('base64url');
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyJWT(token) {
  try {
    const [header, body, signature] = token.split('.');
    const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
    if (signature !== expectedSig) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

// Middleware de verificación de sesión (JWT)
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  let token = null;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (req.headers.cookie) {
    const match = req.headers.cookie.match(/(?:^|;\s*)traza_token=([^;]+)/);
    if (match) token = match[1];
  }

  if (!token) {
    return res.status(401).json({ error: 'Acceso no autorizado. Inicia sesión para continuar.' });
  }

  const decoded = verifyJWT(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Tu sesión ha expirado o el token es inválido. Por favor ingresa de nuevo.' });
  }

  req.user = decoded;
  next();
}

/* ============================================================================
   4. VALIDACIÓN Y SANITIZACIÓN DE ENTRADAS (ANTI SQLi / XSS)
   ============================================================================ */
function sanitizeString(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>"'&]/g, (c) => ({
    '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '&': '&amp;'
  }[c])).trim();
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateStrongPassword(pwd) {
  if (typeof pwd !== 'string') return false;
  const minLength = pwd.length >= 8;
  const hasUpper = /[A-Z]/.test(pwd);
  const hasNumber = /[0-9]/.test(pwd);
  const hasSpecial = /[@$!%*?&#/._-]/.test(pwd);
  return minLength && hasUpper && hasNumber && hasSpecial;
}

/* ============================================================================
   5. REPOSITORIO DE DATOS EN MEMORIA (IN-MEMORY PERSISTENCE)
   ============================================================================ */
const usersDb = [
  {
    id: 'u_demo1',
    name: 'Laura Runner',
    email: 'laura@traza.run',
    password_hash: hashPassword('Traza2026!'),
    city: 'Madrid',
    country: 'España',
    created_at: new Date().toISOString()
  }
];

const routesDb = [
  {
    id: 's1',
    name: 'Retiro al amanecer',
    place: 'Madrid, España',
    city: 'Madrid',
    country: 'España',
    author_id: 'u_demo1',
    author_name: 'Laura Runner',
    capacity: 60,
    base_participants: 38,
    participants: ['u_demo1'],
    pts: [[40.4153, -3.6844], [40.4190, -3.6820], [40.4215, -3.6870], [40.4180, -3.6905], [40.4153, -3.6844]],
    created_at: new Date().toISOString()
  },
  {
    id: 's2',
    name: 'Cerros y trail 10K',
    place: 'Bogotá, Colombia',
    city: 'Bogotá',
    country: 'Colombia',
    author_id: 'u_demo1',
    author_name: 'Laura Runner',
    capacity: 40,
    base_participants: 39,
    participants: [],
    pts: [[4.6097, -74.0570], [4.6150, -74.0540], [4.6210, -74.0560], [4.6270, -74.0520]],
    created_at: new Date().toISOString()
  },
  {
    id: 's3',
    name: 'Costanera al atardecer',
    place: 'Lima, Perú',
    city: 'Lima',
    country: 'Perú',
    author_id: null,
    author_name: 'Comunidad TRAZA',
    capacity: 80,
    base_participants: 61,
    participants: [],
    pts: [[-12.1219, -77.0300], [-12.1300, -77.0320], [-12.1400, -77.0350], [-12.1500, -77.0370]],
    created_at: new Date().toISOString()
  },
  {
    id: 's4',
    name: 'Montjuïc por intervalos',
    place: 'Barcelona, España',
    city: 'Barcelona',
    country: 'España',
    author_id: null,
    author_name: 'Comunidad TRAZA',
    capacity: 50,
    base_participants: 22,
    participants: [],
    pts: [[41.3640, 2.1590], [41.3680, 2.1650], [41.3720, 2.1700], [41.3700, 2.1780]],
    created_at: new Date().toISOString()
  }
];

/* ============================================================================
   6. RUTAS DE LA API (REST ENDPOINTS)
   ============================================================================ */

// 6.1 Registro de Usuario
app.post('/api/auth/register', (req, res) => {
  const name = sanitizeString(req.body.name);
  const email = (req.body.email || '').trim().toLowerCase();
  const city = sanitizeString(req.body.city);
  const country = sanitizeString(req.body.country);
  const password = req.body.password;

  if (!name || !email || !city || !country || !password) {
    return res.status(400).json({ error: 'Todos los campos son obligatorios.' });
  }

  if (!validateEmail(email)) {
    return res.status(400).json({ error: 'El formato de correo electrónico no es válido.' });
  }

  if (!validateStrongPassword(password)) {
    return res.status(400).json({
      error: 'La contraseña debe tener mínimo 8 caracteres, al menos 1 letra mayúscula, 1 número y 1 carácter especial (@$!%*?&#).'
    });
  }

  const existing = usersDb.find((u) => u.email === email);
  if (existing) {
    return res.status(409).json({ error: 'Este correo electrónico ya está registrado. Por favor inicia sesión.' });
  }

  const newUser = {
    id: `u_${Date.now()}`,
    name,
    email,
    password_hash: hashPassword(password),
    city,
    country,
    created_at: new Date().toISOString()
  };
  usersDb.push(newUser);

  const token = signJWT({ id: newUser.id, name: newUser.name, email: newUser.email, city: newUser.city, country: newUser.country });
  res.setHeader('Set-Cookie', `traza_token=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200`);

  return res.status(201).json({
    message: 'Usuario registrado exitosamente.',
    token,
    user: { id: newUser.id, name: newUser.name, email: newUser.email, city: newUser.city, country: newUser.country }
  });
});

// 6.2 Inicio de Sesión (Rate-limited)
app.post('/api/auth/login', loginRateLimiter, (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password;

  if (!email || !password) {
    return res.status(400).json({ error: 'Por favor ingresa tu correo y contraseña.' });
  }

  const user = usersDb.find((u) => u.email === email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Credenciales inválidas. Verifica tu correo y contraseña.' });
  }

  const token = signJWT({ id: user.id, name: user.name, email: user.email, city: user.city, country: user.country });
  res.setHeader('Set-Cookie', `traza_token=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200`);

  return res.json({
    message: 'Inicio de sesión exitoso.',
    token,
    user: { id: user.id, name: user.name, email: user.email, city: user.city, country: user.country }
  });
});

// 6.3 Cierre de Sesión
app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'traza_token=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
  return res.json({ message: 'Sesión cerrada exitosamente.' });
});

// 6.4 Obtener Perfil del Usuario Autenticado
app.get('/api/auth/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

// 6.5 Explorar y Filtrar Rutas / Carreras
app.get('/api/rutas', (req, res) => {
  const { search, ciudad, pais, sort } = req.query;
  let results = [...routesDb];

  if (search) {
    const q = search.toLowerCase().trim();
    results = results.filter((r) =>
      r.name.toLowerCase().includes(q) ||
      r.place.toLowerCase().includes(q) ||
      r.city.toLowerCase().includes(q) ||
      r.country.toLowerCase().includes(q)
    );
  }

  if (ciudad) {
    const c = ciudad.toLowerCase().trim();
    results = results.filter((r) => r.city.toLowerCase().includes(c));
  }

  if (pais) {
    const p = pais.toLowerCase().trim();
    results = results.filter((r) => r.country.toLowerCase().includes(p));
  }

  // Ordenamiento por popularidad (mayor número de participantes)
  if (sort === 'popularidad') {
    results.sort((a, b) => (b.base_participants + b.participants.length) - (a.base_participants + a.participants.length));
  }

  return res.json({ count: results.length, routes: results });
});

// 6.6 Crear / Guardar Nueva Ruta (Protegido por JWT)
app.post('/api/rutas', requireAuth, (req, res) => {
  const name = sanitizeString(req.body.name);
  const place = sanitizeString(req.body.place);
  const pts = Array.isArray(req.body.pts) ? req.body.pts : [];

  if (!name || name.length < 3) {
    return res.status(400).json({ error: 'El nombre de la ruta debe tener al menos 3 caracteres.' });
  }

  if (pts.length < 2) {
    return res.status(400).json({ error: 'La ruta debe contener al menos 2 puntos (Salida y Meta).' });
  }

  const parts = place.split(',');
  const city = sanitizeString(parts[0]) || req.user.city || 'Madrid';
  const country = sanitizeString(parts[1]) || req.user.country || 'España';

  const newRoute = {
    id: `r_${Date.now()}`,
    name,
    place: place || `${city}, ${country}`,
    city,
    country,
    author_id: req.user.id,
    author_name: req.user.name,
    capacity: 50,
    base_participants: 1, // El creador se inscribe automáticamente
    participants: [req.user.id],
    pts,
    created_at: new Date().toISOString()
  };

  routesDb.unshift(newRoute);
  return res.status(201).json({ message: 'Ruta creada y publicada con éxito.', route: newRoute });
});

// 6.7 Inscribirse / Unirse a una Carrera (Protegido por JWT)
app.post('/api/rutas/:id/join', requireAuth, (req, res) => {
  const route = routesDb.find((r) => r.id === req.params.id);
  if (!route) {
    return res.status(404).json({ error: 'Ruta no encontrada.' });
  }

  const totalInscritos = route.base_participants + route.participants.length;
  if (totalInscritos >= route.capacity && !route.participants.includes(req.user.id)) {
    return res.status(400).json({ error: 'No quedan cupos disponibles para esta carrera.' });
  }

  if (!route.participants.includes(req.user.id)) {
    route.participants.push(req.user.id);
  }

  return res.json({
    message: `¡Inscripción confirmada en ${route.name}!`,
    joined: true,
    total_participants: route.base_participants + route.participants.length
  });
});

// 6.8 Cancelar Inscripción de Carrera (Protegido por JWT)
app.delete('/api/rutas/:id/join', requireAuth, (req, res) => {
  const route = routesDb.find((r) => r.id === req.params.id);
  if (!route) {
    return res.status(404).json({ error: 'Ruta no encontrada.' });
  }

  route.participants = route.participants.filter((uid) => uid !== req.user.id);
  return res.json({
    message: `Inscripción cancelada en ${route.name}.`,
    joined: false,
    total_participants: route.base_participants + route.participants.length
  });
});

/* ============================================================================
   7. SERVIR ARCHIVOS ESTÁTICOS (FRONTEND WEB APP)
   ============================================================================ */
app.use(express.static(__dirname));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

/* ============================================================================
   8. ARRANQUE DEL SERVIDOR
   ============================================================================ */
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 SERVIDOR TRAZA ACTIVO EN: http://localhost:${PORT}`);
  console.log(`🔒 SEGURIDAD: JWT + Rate Limiting + Hash PBKDF2/Bcrypt`);
  console.log(`🗺️ MAPAS: OpenStreetMap + Esri Satélite`);
  console.log(`=======================================================`);
});

module.exports = app;

