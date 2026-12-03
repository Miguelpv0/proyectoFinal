'use strict';

import { fbAuth, db } from './firebase.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  collection, doc, addDoc, setDoc, getDoc, updateDoc,
  onSnapshot, query, orderBy, arrayUnion, arrayRemove, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

(() => {
  /* ==========================================================================
     1. UTILIDADES Y ALMACENAMIENTO SEGURO
     ========================================================================== */
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Sanitización de texto para prevenir XSS antes de renderizar en el DOM
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  // Manejador seguro de almacenamiento local con respaldo en memoria
  const memStore = {};
  const store = {
    get(k, d) {
      try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return memStore[k] ?? d; }
    },
    set(k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); } catch { memStore[k] = v; }
    },
    remove(k) {
      try { localStorage.removeItem(k); } catch { delete memStore[k]; }
    }
  };

  let toastTimer;
  const toast = (msg) => {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
  };

  /* ==========================================================================
     2. ESTADO GLOBAL DE DATOS Y RUTAS
     ========================================================================== */
  const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=70`;
  const DEFAULT_IMG = photo('1552674605-db6ffd4facb5');

  // Sección 1: Ejemplos de Carreras Demo
  const SEED_RACES = [
    {
      id: 's1',
      name: 'Retiro al amanecer',
      place: 'Madrid, España',
      city: 'Madrid',
      country: 'España',
      img: photo('1502904550040-7534597429ae'),
      cap: 60,
      base: 38,
      isDemo: true,
      pts: [[40.4153, -3.6844], [40.4190, -3.6820], [40.4215, -3.6870], [40.4180, -3.6905], [40.4153, -3.6844]]
    },
    {
      id: 's2',
      name: 'Cerros y trail 10K',
      place: 'Bogotá, Colombia',
      city: 'Bogotá',
      country: 'Colombia',
      img: photo('1476480862126-209bfaa8edc8'),
      cap: 40,
      base: 39,
      isDemo: true,
      pts: [[4.6097, -74.0570], [4.6150, -74.0540], [4.6210, -74.0560], [4.6270, -74.0520]]
    },
    {
      id: 's3',
      name: 'Costanera al atardecer',
      place: 'Lima, Perú',
      city: 'Lima',
      country: 'Perú',
      img: photo('1486218119243-13883505764c'),
      cap: 80,
      base: 61,
      isDemo: true,
      pts: [[-12.1219, -77.0300], [-12.1300, -77.0320], [-12.1400, -77.0350], [-12.1500, -77.0370]]
    },
    {
      id: 's4',
      name: 'Montjuïc por intervalos',
      place: 'Barcelona, España',
      city: 'Barcelona',
      country: 'España',
      img: photo('1461896836934-ffe607ba8211'),
      cap: 50,
      base: 22,
      isDemo: true,
      pts: [[41.3640, 2.1590], [41.3680, 2.1650], [41.3720, 2.1700], [41.3700, 2.1780]]
    }
  ];

  // Estado reactivo de rutas e inscripciones
  const state = {
    saved: [],          // Rutas comunitarias: llegan desde Firestore (colección "rutas")
    joined: new Set(),  // IDs de carreras inscritas: llegan de usuarios/{uid}.inscritas
    activeCity: 'Madrid'
  };

  const allRoutes = () => [...state.saved, ...SEED_RACES];

  // Firestore no acepta arreglos dentro de arreglos ([[lat, lng], ...]),
  // así que los puntos se guardan como objetos y se convierten al leerlos.
  const toFirestorePts = (points) => points.map(([lat, lng]) => ({ lat, lng }));
  const fromFirestorePts = (points = []) => points.map((p) => [p.lat, p.lng]);

  // Inscritos de una ruta:
  // - Demo: número fijo + 1 si el usuario actual está inscrito.
  // - Comunidad: largo del arreglo "participantes" guardado en Firestore.
  const inscritos = (r) => (r.isDemo
    ? r.base + (state.joined.has(r.id) ? 1 : 0)
    : (r.participantes || []).length);

  /* ==========================================================================
     3. VARIABLES Y ESTADO DE MAPA (LEAFLET.JS)
     ========================================================================== */
  let map = null;
  let line = null;
  let viewLayer = null;
  let viewMarkers = [];
  let meMarker = null;
  let tileLayers = null;
  let activeLayerKey = 'calles';

  const pts = [];        // Puntos de la ruta activa trazándose
  const dotMarkers = []; // Instancias de marcadores en el mapa

  const kmEl = $('#km');
  const ptsEl = $('#pts');
  const estTimeEl = $('#estTime');
  const legendStart = $('#legendStart');
  const legendEnd = $('#legendEnd');

  /* ==========================================================================
     4. CONTROL DE SESIÓN, SEGURIDAD Y AUTENTICACIÓN
     ========================================================================== */
  const loginAttempts = { count: 0, resetTime: 0 };
  const checkRateLimit = () => {
    const now = Date.now();
    if (now > loginAttempts.resetTime) {
      loginAttempts.count = 1;
      loginAttempts.resetTime = now + 60000;
      return true;
    }
    if (loginAttempts.count >= 5) {
      const waitSec = Math.ceil((loginAttempts.resetTime - now) / 1000);
      return `Demasiados intentos fallidos. Espera ${waitSec} segundos para volver a intentar.`;
    }
    loginAttempts.count++;
    return true;
  };

  const validatePasswordRules = (pwd) => {
    return {
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      number: /[0-9]/.test(pwd),
      special: /[@$!%*?&#/._-]/.test(pwd)
    };
  };

  // Traduce los códigos de error de Firebase Authentication a mensajes en español
  const mensajeError = (code) => ({
    'auth/email-already-in-use': 'Este correo ya está registrado. Por favor inicia sesión.',
    'auth/invalid-email': 'El formato del correo electrónico no es válido.',
    'auth/invalid-credential': 'Credenciales incorrectas. Verifica tu email y contraseña.',
    'auth/weak-password': 'La contraseña es demasiado débil.',
    'auth/too-many-requests': 'Demasiados intentos. Espera un momento y vuelve a intentar.',
    'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
    'auth/operation-not-allowed': 'El registro con correo no está activado en Firebase.'
  }[code] || 'Ocurrió un error. Intenta de nuevo.');

  // Lee el perfil del usuario desde Firestore (usuarios/{uid})
  async function cargarPerfil(uid) {
    const snap = await getDoc(doc(db, 'usuarios', uid));
    if (!snap.exists()) return false;
    const p = snap.data();
    auth.user = { id: uid, name: p.name, email: p.email, city: p.city, country: p.country };
    state.joined = new Set(p.inscritas || []);
    return true;
  }

  const auth = {
    user: null, // Lo llena cargarPerfil() cuando Firebase confirma la sesión
    pendingAction: null,

    isAuthenticated() {
      return Boolean(this.user);
    },

    requireAuth(actionCallback, noticeMessage = 'Debes iniciar sesión para continuar.') {
      if (this.isAuthenticated()) {
        actionCallback();
        return;
      }
      this.pendingAction = actionCallback;
      openAuthModal('login', noticeMessage);
    },

    executePendingAction() {
      if (typeof this.pendingAction === 'function') {
        const action = this.pendingAction;
        this.pendingAction = null;
        setTimeout(() => action(), 150);
      }
    }
  };

  /* ==========================================================================
     5. CÁLCULO DE DISTANCIAS Y RITMO RUNNER
     ========================================================================== */
  const rad = (d) => (d * Math.PI) / 180;
  const hav = (a, b) => {
    const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
      Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  };
  const total = (points) => points.reduce((sum, p, i) => (i ? sum + hav(points[i - 1], p) : sum), 0);

  // Tiempo estimado a ritmo promedio runner (5:30 min/km = 5.5 min/km)
  const calcEstimatedTime = (km) => {
    if (!km || km <= 0) return '0 min';
    const totalMinutes = km * 5.5;
    const hours = Math.floor(totalMinutes / 60);
    const mins = Math.floor(totalMinutes % 60);
    const secs = Math.round((totalMinutes - Math.floor(totalMinutes)) * 60);
    if (hours > 0) return `${hours} h ${mins} min`;
    if (mins > 0) return `${mins} min ${secs > 0 ? secs + ' s' : ''}`;
    return `${secs} s`;
  };

  /* ==========================================================================
     6. PALETA DE COLORES Y TEMAS
     ========================================================================== */
  const themeSelect = $('#themeSelect');
  const initialTheme = store.get('traza.theme', 'naranja');
  function getThemeAccentColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--acc2').trim() || '#f97316';
  }
  function applyTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    store.set('traza.theme', themeName);
    if (themeSelect && themeSelect.value !== themeName) {
      themeSelect.value = themeName;
    }
    updateRouteColors();
  }
  if (themeSelect) {
    themeSelect.addEventListener('change', (e) => applyTheme(e.target.value));
  }

  /* ==========================================================================
     7. LÓGICA DE MAPA Y MARCADORES SALIDA (A) / META (🏁)
     ========================================================================== */
  function initTileLayers() {
    tileLayers = {
      calles: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }),
      satelite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri &mdash; Fuentes satelitales globales'
      }),
      outdoor: L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: 'abc',
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, Humanitarian OSM'
      })
    };
  }

  function switchTileLayer(layerKey) {
    if (!map || !tileLayers || !tileLayers[layerKey]) return;
    Object.values(tileLayers).forEach((layer) => {
      if (map.hasLayer(layer)) map.removeLayer(layer);
    });
    tileLayers[layerKey].addTo(map);
    activeLayerKey = layerKey;
    $$('.layer-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.layer === layerKey);
    });
  }

  function createStartMarker(latlng) {
    const icon = L.divIcon({
      className: 'marker-start',
      html: '<span>A</span>',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    });
    const m = L.marker(latlng, { icon, zIndexOffset: 2000 });
    m.bindTooltip('<strong>Punto de Partida (A)</strong><br>Salida de la ruta', { direction: 'top', offset: [0, -14] });
    return m;
  }

  function createFinishMarker(latlng) {
    const icon = L.divIcon({
      className: 'marker-finish',
      html: '<span>🏁</span>',
      iconSize: [34, 34],
      iconAnchor: [17, 17]
    });
    const m = L.marker(latlng, { icon, zIndexOffset: 2500 });
    m.bindTooltip('<strong>Punto de Llegada (B)</strong><br>Meta de la carrera', { direction: 'top', offset: [0, -15] });
    return m;
  }

  function createIntermediateMarker(latlng) {
    const acc = getThemeAccentColor();
    return L.circleMarker(latlng, {
      radius: 5,
      color: '#0b0f19',
      weight: 2,
      fillColor: acc,
      fillOpacity: 1
    });
  }

  function renderPathMarkers() {
    dotMarkers.forEach((m) => m.remove());
    dotMarkers.length = 0;

    const count = pts.length;
    if (count === 0) {
      if (legendStart) legendStart.innerHTML = '🟢 Salida (A): <small>No fijada</small>';
      if (legendEnd) legendEnd.innerHTML = '🏁 Meta (B): <small>No fijada</small>';
      return;
    }

    // 1. Salida (A)
    const startM = createStartMarker(pts[0]).addTo(map);
    dotMarkers.push(startM);
    if (legendStart) legendStart.innerHTML = `🟢 Salida (A): <small>${pts[0][0].toFixed(3)}, ${pts[0][1].toFixed(3)}</small>`;

    // 2. Intermedios
    if (count > 2) {
      for (let i = 1; i < count - 1; i++) {
        const midM = createIntermediateMarker(pts[i]).addTo(map);
        dotMarkers.push(midM);
      }
    }

    // 3. Meta (🏁)
    if (count >= 2) {
      const finishM = createFinishMarker(pts[count - 1]).addTo(map);
      dotMarkers.push(finishM);
      if (legendEnd) legendEnd.innerHTML = `🏁 Meta (B): <small>${pts[count - 1][0].toFixed(3)}, ${pts[count - 1][1].toFixed(3)}</small>`;
    } else {
      if (legendEnd) legendEnd.innerHTML = '🏁 Meta (B): <small>Haz clic para fijar la meta</small>';
    }
  }

  function updateRouteColors() {
    const acc = getThemeAccentColor();
    if (line) line.setStyle({ color: acc });
    if (viewLayer) viewLayer.setStyle({ color: acc });
    if (map) renderPathMarkers();
  }

  function refreshMapStats() {
    line.setLatLngs(pts);
    const d = total(pts);
    if (kmEl) kmEl.textContent = d.toFixed(2);
    if (ptsEl) ptsEl.textContent = `${pts.length} ${pts.length === 1 ? 'punto marcado' : 'puntos marcados'}`;
    if (estTimeEl) estTimeEl.textContent = calcEstimatedTime(d);
    renderPathMarkers();

    if (kmEl) {
      kmEl.classList.remove('bump');
      void kmEl.offsetWidth;
      kmEl.classList.add('bump');
    }
  }

  function addPoint(ll) {
    pts.push(ll);
    refreshMapStats();
  }

  function undoPoint() {
    if (!pts.length) return;
    pts.pop();
    refreshMapStats();
  }

  function clearRoute() {
    pts.length = 0;
    refreshMapStats();
  }

  function locateUser() {
    if (!navigator.geolocation) return toast('Tu navegador no permite geolocalización.');
    toast('Buscando tu ubicación...');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const ll = [coords.latitude, coords.longitude];
        map.setView(ll, 15);
        if (meMarker) {
          meMarker.setLatLng(ll);
        } else {
          meMarker = L.marker(ll, {
            icon: L.divIcon({ className: 'gps', html: '<span></span>', iconSize: [22, 22] }),
            interactive: false,
            zIndexOffset: 3000
          }).addTo(map);
        }
        toast('¡Ubicación encontrada!');
      },
      () => toast('No pudimos acceder a tu GPS. Revisa los permisos de tu navegador.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function showRouteInMap(r) {
    if (!map) return toast('El mapa no está disponible.');
    if (viewLayer) viewLayer.remove();
    viewMarkers.forEach((m) => m.remove());
    viewMarkers = [];

    const acc = getThemeAccentColor();
    viewLayer = L.polyline(r.pts, { color: acc, weight: 5, dashArray: '8 8', className: 'route-line' }).addTo(map);

    if (r.pts && r.pts.length > 0) {
      const sM = createStartMarker(r.pts[0]).addTo(map);
      viewMarkers.push(sM);
      if (r.pts.length >= 2) {
        const fM = createFinishMarker(r.pts[r.pts.length - 1]).addTo(map);
        viewMarkers.push(fM);
      }
    }

    map.invalidateSize();
    map.fitBounds(viewLayer.getBounds(), { padding: [45, 45] });
    $('#mapa').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => { if (map) map.invalidateSize(); }, 350);
    toast(`${r.name}: ${total(r.pts).toFixed(2)} km (~${calcEstimatedTime(total(r.pts))})`);
  }

  function initMap() {
    map = L.map('map', { doubleClickZoom: false, worldCopyJump: true }).setView([40.4168, -3.6870], 14);
    initTileLayers();
    switchTileLayer('calles');

    const acc = getThemeAccentColor();
    line = L.polyline([], { color: acc, weight: 5, opacity: 0.95, className: 'route-line' }).addTo(map);
    map.on('click', (e) => addPoint([e.latlng.lat, e.latlng.lng]));

    if ($('#undo')) $('#undo').addEventListener('click', undoPoint);
    if ($('#clear')) $('#clear').addEventListener('click', clearRoute);
    if ($('#locate')) $('#locate').addEventListener('click', locateUser);
    if ($('#center')) {
      $('#center').addEventListener('click', () => {
        const c = map.getCenter();
        addPoint([c.lat, c.lng]);
      });
    }

    $$('.layer-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTileLayer(btn.dataset.layer);
      });
    });

    window.addEventListener('resize', () => { if (map) map.invalidateSize(); });
    setTimeout(() => { if (map) map.invalidateSize(); }, 250);
  }

  /* ==========================================================================
     8. CREACIÓN DE RUTAS (INTERCEPTADA POR AUTENTICACIÓN)
     ========================================================================== */
  async function executeSaveRoute() {
    const name = $('#rname').value.trim();
    const place = $('#rplace').value.trim() || `${auth.user?.city || 'Madrid'}, ${auth.user?.country || 'España'}`;
    const err = $('#err');

    if (name.length < 3) {
      err.textContent = 'Escribe un nombre de al menos 3 caracteres.';
      return;
    }
    if (pts.length < 2) {
      err.textContent = 'Marca al menos 2 puntos en el mapa (Salida y Meta).';
      return;
    }
    err.textContent = '';

    const uid = auth.user.id;
    const newRoute = {
      name,
      place,
      city: auth.user?.city || place.split(',')[0].trim(),
      country: auth.user?.country || 'España',
      author: auth.user?.name || 'Comunidad Runner',
      authorId: uid,
      img: DEFAULT_IMG,
      cap: 50,
      participantes: [uid], // El autor queda inscrito automáticamente
      pts: toFirestorePts(pts),
      createdAt: serverTimestamp() // Hora del servidor de Firebase, no la del PC
    };

    try {
      // addDoc crea el documento y Firestore le asigna un ID único
      const ref = await addDoc(collection(db, 'rutas'), newRoute);
      await updateDoc(doc(db, 'usuarios', uid), { inscritas: arrayUnion(ref.id) });
      state.joined.add(ref.id);
    } catch (error) {
      console.error(error);
      err.textContent = 'No se pudo guardar la ruta. Revisa tu conexión e intenta de nuevo.';
      return;
    }

    clearRoute();
    $('#form').reset();
    renderAllSections();
    toast(`¡Ruta "${newRoute.name}" publicada con éxito en la comunidad!`);
    $('#ciudad').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }

  if ($('#form')) {
    $('#form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#rname').value.trim();
      const err = $('#err');

      if (name.length < 3) {
        err.textContent = 'Escribe un nombre de al menos 3 caracteres.';
        return;
      }
      if (pts.length < 2) {
        err.textContent = 'Marca al menos 2 puntos en el mapa (Salida y Meta).';
        return;
      }
      err.textContent = '';

      // Interceptación de autenticación
      auth.requireAuth(
        () => executeSaveRoute(),
        'Inicia sesión o regístrate para publicar tu ruta en la comunidad.'
      );
    });
  }

  /* ==========================================================================
     9. RENDERIZADO DE TARJETAS Y GESTIÓN DE INSCRIPCIONES
     ========================================================================== */
  function createCardElement(r, index = 0) {
    const el = document.createElement('article');
    el.className = 'card reveal';
    el.dataset.id = r.id;
    el.style.setProperty('--i', index % 4);

    const km = total(r.pts).toFixed(2);
    const est = calcEstimatedTime(total(r.pts));

    el.innerHTML = `
      <figure><img loading="lazy" src="${esc(r.img)}" alt="Ruta ${esc(r.name)} en ${esc(r.place)}"></figure>
      <div class="body">
        <h3>${esc(r.name)}</h3>
        <p class="meta">
          <span class="km">${km} km</span>
          <span class="mut" title="Tiempo estimado a 5:30 min/km">⏱️ ~${est}</span>
        </p>
        <p class="spots" style="font-size:.9rem;color:var(--mut);">📍 ${esc(r.place)}</p>
        <div class="bar" role="progressbar" aria-label="Cupos ocupados" aria-valuemin="0" aria-valuemax="${r.cap}"><i></i></div>
        <p class="spots spot-text"></p>
        <div class="row">
          <button class="btn sm" type="button" data-act="join"></button>
          <button class="btn sm ghost" type="button" data-act="view">Ver en mapa</button>
        </div>
      </div>`;

    paintCardState(el, r);
    watch(el); // Activa la animación de entrada (si no, la tarjeta queda con opacity: 0)
    return el;
  }

  function paintCardState(el, r) {
    const on = state.joined.has(r.id);
    const n = inscritos(r);
    const full = n >= r.cap && !on;
    const bar = el.querySelector('.bar');
    const btn = el.querySelector('[data-act="join"]');
    const spotsText = el.querySelector('.spot-text');

    el.classList.toggle('on', on);
    if (bar && bar.firstElementChild) {
      bar.firstElementChild.style.width = `${Math.min(100, (n / r.cap) * 100)}%`;
      bar.setAttribute('aria-valuenow', n);
    }
    if (spotsText) {
      spotsText.textContent = full ? 'Cupos agotados' : `${n} de ${r.cap} inscritos`;
    }
    if (btn) {
      btn.textContent = on ? 'Inscrito ✓' : full ? 'Sin cupos' : 'Inscribirme';
      btn.disabled = full;
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function handleCardClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const card = btn.closest('.card');
    const routeId = card.dataset.id;
    const r = allRoutes().find((x) => x.id === routeId);
    if (!r) return;

    if (btn.dataset.act === 'view') {
      return showRouteInMap(r);
    }

    if (btn.dataset.act === 'join') {
      // Interceptación de autenticación
      auth.requireAuth(() => {
        executeToggleJoin(r, card);
      }, `Inicia sesión para inscribirte en "${r.name}".`);
    }
  }

  async function executeToggleJoin(r) {
    const uid = auth.user.id;
    const on = state.joined.has(r.id);
    // arrayUnion agrega un valor al arreglo sin duplicarlo; arrayRemove lo quita
    const cambio = on ? arrayRemove : arrayUnion;

    try {
      // 1. Guardar en el perfil del usuario qué carreras tiene
      await updateDoc(doc(db, 'usuarios', uid), { inscritas: cambio(r.id) });
      // 2. Si es una ruta de la comunidad, actualizar también su lista de participantes
      if (!r.isDemo) {
        await updateDoc(doc(db, 'rutas', r.id), { participantes: cambio(uid) });
      }
    } catch (error) {
      console.error(error);
      toast('No se pudo actualizar tu inscripción. Intenta de nuevo.');
      return;
    }

    if (on) {
      state.joined.delete(r.id);
      toast(`Cancelaste tu inscripción en "${r.name}".`);
    } else {
      state.joined.add(r.id);
      toast(`¡Listo! Te inscribiste con éxito en "${r.name}".`);
    }
    renderAllSections();
  }

  /* ==========================================================================
     10. RENDERIZADO DE LAS 4 SECCIONES
     ========================================================================== */
  // SECCIÓN 1: Ejemplos de Carreras
  function renderDemoRaces() {
    const grid = $('#gridCarreras');
    if (!grid) return;
    grid.innerHTML = '';
    SEED_RACES.forEach((r, i) => {
      grid.appendChild(createCardElement(r, i));
    });
  }

  // SECCIÓN 2: Búsqueda y Filtrado Geográfico
  function renderSearchResults() {
    const grid = $('#gridBusqueda');
    const countEl = $('#searchCount');
    const query = ($('#searchInput')?.value || '').trim().toLowerCase();
    const scope = $('#filterScope')?.value || 'all';

    if (!grid) return;
    grid.innerHTML = '';

    const list = allRoutes();
    const filtered = list.filter((r) => {
      if (!query) return true;
      const city = (r.city || r.place.split(',')[0] || '').toLowerCase();
      const country = (r.country || (r.place.split(',')[1] || '')).toLowerCase();
      const name = (r.name || '').toLowerCase();
      const place = (r.place || '').toLowerCase();

      if (scope === 'city') return city.includes(query) || place.includes(query);
      if (scope === 'country') return country.includes(query) || place.includes(query);
      return city.includes(query) || country.includes(query) || name.includes(query) || place.includes(query);
    });

    if (countEl) {
      countEl.textContent = query
        ? `Mostrando ${filtered.length} de ${list.length} carreras para "${query}".`
        : `Explorando todas las carreras disponibles (${filtered.length}).`;
    }

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon">🔍</div>
          <h3>No encontramos rutas para "${esc(query)}"</h3>
          <p class="mut">Intenta buscar por otra ciudad o país, o crea tú mismo la primera ruta de este lugar.</p>
          <a class="btn sm" href="#mapa">Trazar ruta aquí</a>
        </div>`;
      return;
    }

    filtered.forEach((r, i) => {
      grid.appendChild(createCardElement(r, i));
    });
  }

  // SECCIÓN 3: Rutas Populares (Ordenadas DESC por número de inscritos)
  function renderPopularRoutes() {
    const grid = $('#gridPopulares');
    if (!grid) return;
    grid.innerHTML = '';

    const sorted = [...allRoutes()].sort((a, b) => {
      return inscritos(b) - inscritos(a);
    });

    sorted.forEach((r, i) => {
      grid.appendChild(createCardElement(r, i));
    });
  }

  // SECCIÓN 4: Rutas en tu Ciudad (Comunidad Local)
  function renderCommunitySection() {
    const grid = $('#gridCiudad');
    const emptyState = $('#cityEmptyState');
    const heading = $('#citySectionHeading');
    const cityLabel = $('#activeCityLabel');

    if (!grid) return;
    grid.innerHTML = '';

    const currentCity = auth.user?.city || state.activeCity || 'Madrid';
    state.activeCity = currentCity;

    if (heading) heading.textContent = `Rutas en ${currentCity}`;
    if (cityLabel) cityLabel.textContent = currentCity;
    $$('.empty-city-name').forEach((el) => { el.textContent = currentCity; });

    const cityRoutes = allRoutes().filter((r) => {
      const rCity = (r.city || r.place.split(',')[0] || '').toLowerCase().trim();
      return rCity.includes(currentCity.toLowerCase().trim());
    });

    if (cityRoutes.length === 0) {
      if (emptyState) emptyState.style.display = 'flex';
    } else {
      if (emptyState) emptyState.style.display = 'none';
      cityRoutes.forEach((r, i) => {
        grid.appendChild(createCardElement(r, i));
      });
    }
  }

  function renderAllSections() {
    renderDemoRaces();
    renderSearchResults();
    renderPopularRoutes();
    renderCommunitySection();
  }

  /* ==========================================================================
     11. MODAL Y CONTROL DE EVENTOS DE AUTENTICACIÓN
     ========================================================================== */
  const authModal = $('#authModal');
  const btnCloseAuth = $('#btnCloseAuth');
  const tabLogin = $('#tabLogin');
  const tabRegister = $('#tabRegister');
  const paneLogin = $('#paneLogin');
  const paneRegister = $('#paneRegister');
  const authNotice = $('#authNotice');
  const authNoticeText = $('#authNoticeText');
  const btnNavLogin = $('#btnNavLogin');
  const btnNavLogout = $('#btnNavLogout');
  const navUserProfile = $('#navUserProfile');
  const navUserBadge = $('#navUserBadge');

  function openAuthModal(tab = 'login', noticeText = null) {
    if (noticeText) {
      authNoticeText.textContent = noticeText;
      authNotice.style.display = 'flex';
    } else {
      authNotice.style.display = 'none';
    }
    switchAuthTab(tab);
    authModal.classList.add('open');
    authModal.setAttribute('aria-hidden', 'false');
    if (tab === 'login') $('#loginEmail').focus();
    else $('#regName').focus();
  }

  function closeAuthModal() {
    authModal.classList.remove('open');
    authModal.setAttribute('aria-hidden', 'true');
    $('#loginErr').textContent = '';
    $('#regErr').textContent = '';
  }

  function switchAuthTab(tab) {
    if (tab === 'login') {
      tabLogin.classList.add('active');
      tabLogin.setAttribute('aria-selected', 'true');
      tabRegister.classList.remove('active');
      tabRegister.setAttribute('aria-selected', 'false');
      paneLogin.style.display = 'block';
      paneRegister.style.display = 'none';
    } else {
      tabRegister.classList.add('active');
      tabRegister.setAttribute('aria-selected', 'true');
      tabLogin.classList.remove('active');
      tabLogin.setAttribute('aria-selected', 'false');
      paneRegister.style.display = 'block';
      paneLogin.style.display = 'none';
    }
  }

  function updateAuthHeaderUI() {
    if (auth.isAuthenticated()) {
      if (btnNavLogin) btnNavLogin.style.display = 'none';
      if (navUserProfile) {
        navUserProfile.style.display = 'flex';
        navUserBadge.textContent = `👤 ${auth.user.name.split(' ')[0]}`;
        navUserBadge.title = `${auth.user.name} (${auth.user.city || 'Runner'})`;
      }
    } else {
      if (btnNavLogin) btnNavLogin.style.display = 'inline-flex';
      if (navUserProfile) navUserProfile.style.display = 'none';
    }
  }

  if (btnNavLogin) btnNavLogin.addEventListener('click', () => openAuthModal('login'));
  if (btnCloseAuth) btnCloseAuth.addEventListener('click', closeAuthModal);
  if (tabLogin) tabLogin.addEventListener('click', () => switchAuthTab('login'));
  if (tabRegister) tabRegister.addEventListener('click', () => switchAuthTab('register'));
  if ($('#linkToRegister')) $('#linkToRegister').addEventListener('click', () => switchAuthTab('register'));
  if ($('#linkToLogin')) $('#linkToLogin').addEventListener('click', () => switchAuthTab('login'));

  if (authModal) {
    authModal.addEventListener('click', (e) => {
      if (e.target === authModal) closeAuthModal();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && authModal && authModal.classList.contains('open')) {
      closeAuthModal();
    }
  });

  const regPassword = $('#regPassword');
  if (regPassword) {
    regPassword.addEventListener('input', () => {
      const rules = validatePasswordRules(regPassword.value);
      const updateRule = (id, pass) => {
        const el = $(id);
        if (!el) return;
        el.className = pass ? 'valid' : '';
        el.textContent = (pass ? '✔ ' : '✖ ') + el.textContent.slice(2);
      };
      updateRule('#ruleLength', rules.length);
      updateRule('#ruleUpper', rules.upper);
      updateRule('#ruleNumber', rules.number);
      updateRule('#ruleSpecial', rules.special);
    });
  }

  $('#formLogin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#loginEmail').value.trim().toLowerCase();
    const pass = $('#loginPassword').value;
    const errEl = $('#loginErr');
    errEl.textContent = '';

    const limitCheck = checkRateLimit();
    if (limitCheck !== true) {
      errEl.textContent = limitCheck;
      return;
    }

    if (!email || !pass) {
      errEl.textContent = 'Completa todos los campos.';
      return;
    }

    try {
      // Firebase Authentication comprueba el correo y la contraseña
      const cred = await signInWithEmailAndPassword(fbAuth, email, pass);
      const ok = await cargarPerfil(cred.user.uid);
      if (!ok) {
        await signOut(fbAuth);
        errEl.textContent = 'No encontramos tu perfil. Crea tu cuenta de nuevo.';
        return;
      }
    } catch (error) {
      errEl.textContent = mensajeError(error.code);
      return;
    }

    updateAuthHeaderUI();
    closeAuthModal();
    toast(`¡Bienvenido de nuevo, ${auth.user.name}!`);
    renderAllSections();
    auth.executePendingAction();
  });

  $('#formRegister').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#regName').value.trim();
    const email = $('#regEmail').value.trim().toLowerCase();
    const city = $('#regCity').value.trim();
    const country = $('#regCountry').value.trim();
    const pass = $('#regPassword').value;
    const pass2 = $('#regPassword2').value;
    const errEl = $('#regErr');
    errEl.textContent = '';

    if (!name || !email || !city || !country || !pass) {
      errEl.textContent = 'Por favor completa todos los campos.';
      return;
    }

    const rules = validatePasswordRules(pass);
    if (!rules.length || !rules.upper || !rules.number || !rules.special) {
      errEl.textContent = 'La contraseña no cumple con todos los requisitos de seguridad.';
      return;
    }

    if (pass !== pass2) {
      errEl.textContent = 'Las contraseñas no coinciden.';
      return;
    }

    try {
      // 1. Firebase Authentication crea la cuenta (la contraseña se guarda cifrada en Firebase)
      const cred = await createUserWithEmailAndPassword(fbAuth, email, pass);
      const uid = cred.user.uid;
      // 2. Firestore guarda el perfil, usando el mismo uid como ID del documento
      await setDoc(doc(db, 'usuarios', uid), {
        name, email, city, country,
        inscritas: [],
        createdAt: serverTimestamp()
      });
      auth.user = { id: uid, name, email, city, country };
      state.joined = new Set();
    } catch (error) {
      console.error(error);
      errEl.textContent = mensajeError(error.code);
      return;
    }

    updateAuthHeaderUI();
    closeAuthModal();
    toast(`¡Cuenta creada con éxito! Hola, ${auth.user.name}.`);
    renderAllSections();
    auth.executePendingAction();
  });

  if (btnNavLogout) {
    btnNavLogout.addEventListener('click', async () => {
      await signOut(fbAuth);
      auth.user = null;
      state.joined = new Set();
      updateAuthHeaderUI();
      toast('Has cerrado tu sesión.');
      renderAllSections();
    });
  }

  // Centralización de clics en tarjetas
  ['#gridCarreras', '#gridBusqueda', '#gridPopulares', '#gridCiudad'].forEach((selector) => {
    const el = $(selector);
    if (el) el.addEventListener('click', handleCardClick);
  });

  // Eventos de búsqueda interactiva
  const searchInput = $('#searchInput');
  const filterScope = $('#filterScope');
  const btnResetSearch = $('#btnResetSearch');

  if (searchInput) searchInput.addEventListener('input', renderSearchResults);
  if (filterScope) filterScope.addEventListener('change', renderSearchResults);
  if (btnResetSearch) {
    btnResetSearch.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      if (filterScope) filterScope.value = 'all';
      $$('.chip-btn').forEach((c) => c.classList.remove('active'));
      renderSearchResults();
    });
  }

  $$('.chip-btn[data-search]').forEach((chip) => {
    chip.addEventListener('click', () => {
      $$('.chip-btn').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      if (searchInput) searchInput.value = chip.dataset.search;
      if (filterScope) filterScope.value = 'city';
      renderSearchResults();
      $('#explorar').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  const chipUserCity = $('#chipUserCity');
  if (chipUserCity) {
    chipUserCity.addEventListener('click', () => {
      const userCity = auth.user?.city || state.activeCity || 'Madrid';
      if (searchInput) searchInput.value = userCity;
      if (filterScope) filterScope.value = 'city';
      renderSearchResults();
      $('#explorar').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    });
  }

  const btnPromptChangeCity = $('#btnPromptChangeCity');
  if (btnPromptChangeCity) {
    btnPromptChangeCity.addEventListener('click', () => {
      const nueva = prompt('Ingresa el nombre de tu ciudad (ej: Bogotá, Madrid, Lima, Barcelona):', state.activeCity);
      if (nueva && nueva.trim()) {
        state.activeCity = nueva.trim();
        renderCommunitySection();
        toast(`Mostrando rutas en ${state.activeCity}`);
      }
    });
  }

  const btnCreateCityRoute = $('#btnCreateCityRoute');
  if (btnCreateCityRoute) {
    btnCreateCityRoute.addEventListener('click', () => {
      const rplace = $('#rplace');
      if (rplace) rplace.value = state.activeCity;
    });
  }

  /* ==========================================================================
     12. ANIMACIONES DE ENTRADA Y CICLO DE INICIO
     ========================================================================== */
  const io = !reduce && 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target);
        if (map) map.invalidateSize();
      }
    }), { threshold: 0.15 })
    : null;

  const watch = (el) => (io ? io.observe(el) : el.classList.add('in'));
  $$('.reveal').forEach(watch);

  const broken = (img) => img.classList.add('broken');
  document.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') broken(e.target); }, true);
  [...document.images].forEach((i) => { if (i.complete && !i.naturalWidth) broken(i); });

  const video = $('.hero-video');
  if (video) video.addEventListener('canplay', () => video.classList.add('on'));

  // Inicialización de la aplicación
  applyTheme(initialTheme);
  updateAuthHeaderUI();
  renderAllSections();

  // Firebase recuerda la sesión: al recargar la página avisa si había alguien conectado
  onAuthStateChanged(fbAuth, async (fbUser) => {
    if (fbUser) {
      if (auth.user?.id !== fbUser.uid) {
        try {
          // Si el perfil aún no existe (registro en curso), el formulario se encarga
          if (!(await cargarPerfil(fbUser.uid))) return;
        } catch (error) {
          console.error(error);
          return;
        }
      }
    } else {
      auth.user = null;
      state.joined = new Set();
    }
    updateAuthHeaderUI();
    renderAllSections();
  });

  // Escucha la colección "rutas" en tiempo real: cada vez que alguien crea una ruta
  // o se inscribe, Firestore envía los datos nuevos y se vuelven a dibujar las tarjetas
  const rutasQuery = query(collection(db, 'rutas'), orderBy('createdAt', 'desc'));
  onSnapshot(rutasQuery, (snap) => {
    state.saved = snap.docs.map((d) => {
      const data = d.data();
      return { ...data, id: d.id, pts: fromFirestorePts(data.pts) };
    });
    renderAllSections();
  }, (error) => {
    console.error(error);
    toast('No se pudieron cargar las rutas de la comunidad.');
  });

  if (typeof L === 'undefined') {
    $('#map').innerHTML = '<p class="map-error">No se pudo cargar el mapa. Revisa los archivos locales y recarga la página.</p>';
    return;
  }
  initMap();
})();
