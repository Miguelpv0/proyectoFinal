/* ============================================================================
   NAVEGACIÓN SOBRE EL RECORRIDO (estilo navegador GPS)
   - Simular recorrido: un corredor virtual avanza por la ruta a 5:30 min/km
     (con aceleración x10, x30, x60) para mostrar la guía sin salir a correr.
   - GPS real: sigue la ubicación del teléfono mientras se corre.
   En ambos casos muestra la siguiente indicación ("En 120 m, gira a la
   derecha"), lo recorrido, lo que falta, el tiempo y el ritmo, y lo dice en voz alta.
   ============================================================================ */

import { GuiaRuta, frase, formatearDistancia } from '../../models/guiaRuta.js';
import { RegistroTiempo } from '../../patterns/adaptadorTiempo.js';
import { mostrarCorredor, mostrarAvance, terminarNavegacion } from '../mapa/mapa.js';
import { icono } from '../iconos/iconos.js';
import { toast, store } from '../../utils/utilidades.js';

const RITMO_S_POR_KM = 330;                 // 5:30 min/km
const VELOCIDAD_MS = 1000 / RITMO_S_POR_KM;  // metros por segundo del corredor virtual
const TICK_MS = 200;
const UMBRALES = [200, 50, 15];             // metros en los que se repite la indicación por voz

const ICONO_INDICACION = {
  recto: 'recto', derecha: 'derecha', izquierda: 'izquierda',
  'leve-derecha': 'leve-derecha', 'leve-izquierda': 'leve-izquierda',
  vuelta: 'vuelta', meta: 'bandera', salida: 'pin', desvio: 'reiniciar'
};

let guia = null;
let raiz = null;
const sesion = {
  modo: null,          // 'simulacion' | 'gps' | null
  pausada: false,
  recorrido: 0,        // metros sobre la ruta
  tiempo: 0,           // segundos
  inicioReal: 0,
  temporizador: null,
  vigilancia: null,    // id de watchPosition
  bloqueoPantalla: null,
  ultimoAviso: '',
  fuera: false
};

const $n = (sel) => raiz.querySelector(sel);

/* ---------- Voz ---------- */

let vozActiva = store.get('traza.voz', 'si') === 'si';

function hablar(texto) {
  if (!vozActiva || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const dicho = new SpeechSynthesisUtterance(texto);
  dicho.lang = 'es-ES';
  const voz = window.speechSynthesis.getVoices().find((v) => v.lang?.startsWith('es'));
  if (voz) dicho.voice = voz;
  dicho.rate = 1.05;
  window.speechSynthesis.speak(dicho);
}

function pintarBotonVoz() {
  const b = $n('#navVoz');
  b.innerHTML = icono(vozActiva ? 'voz' : 'silencio');
  b.setAttribute('aria-pressed', String(vozActiva));
  b.title = vozActiva ? 'Silenciar indicaciones de voz' : 'Activar indicaciones de voz';
}

/* ---------- Panel ---------- */

const plantilla = () => `
  <div class="nav-panel">
    <div class="nav-indicacion">
      <span class="nav-flecha" id="navFlecha">${icono('play')}</span>
      <div class="nav-indicacion-texto">
        <strong id="navDistancia">Guía del recorrido</strong>
        <p id="navTexto">Simula la ruta para ver las indicaciones paso a paso.</p>
      </div>
      <button type="button" class="icon-btn" id="navVoz"></button>
    </div>
    <div class="nav-barra" role="progressbar" aria-label="Avance del recorrido" aria-valuemin="0" aria-valuemax="100">
      <i id="navBarra"></i>
    </div>
    <dl class="nav-datos">
      <div><dt>Recorrido</dt><dd id="navHecho">0 m</dd></div>
      <div><dt>Falta</dt><dd id="navFalta">${formatearDistancia(guia.total)}</dd></div>
      <div><dt>Tiempo</dt><dd id="navTiempo">0:00</dd></div>
      <div><dt>Ritmo</dt><dd id="navRitmo">—</dd></div>
    </dl>
    <div class="nav-controles">
      <button type="button" class="btn" id="navSimular">${icono('play')} Simular recorrido</button>
      <button type="button" class="btn ghost" id="navPausa" hidden>${icono('pausa')} Pausa</button>
      <button type="button" class="btn ghost" id="navDetener" hidden>${icono('detener')} Detener</button>
      <label class="nav-velocidad" id="navVelocidadWrap">Velocidad
        <select id="navVelocidad">
          <option value="1">Real (5:30 min/km)</option>
          <option value="10">x10</option>
          <option value="30" selected>x30</option>
          <option value="60">x60</option>
        </select>
      </label>
      <button type="button" class="btn ghost" id="navGps" title="Seguir tu ubicación real mientras corres">
        ${icono('gps')} Usar mi GPS</button>
    </div>
  </div>`;

function pintar(p) {
  const s = p.siguiente;
  $n('#navFlecha').innerHTML = icono(ICONO_INDICACION[s.tipo] || 'recto');
  $n('#navFlecha').dataset.tipo = s.tipo;
  $n('#navDistancia').textContent = s.distancia === null ? '' : formatearDistancia(s.distancia);
  $n('#navTexto').textContent = s.distancia === null
    ? s.texto
    : s.texto.charAt(0).toUpperCase() + s.texto.slice(1);

  const pct = guia.total ? Math.min(100, (p.recorrido / guia.total) * 100) : 0;
  $n('#navBarra').style.width = `${pct}%`;
  $n('#navBarra').parentElement.setAttribute('aria-valuenow', Math.round(pct));
  $n('#navHecho').textContent = formatearDistancia(p.recorrido);
  $n('#navFalta').textContent = formatearDistancia(p.restante);
  $n('#navTiempo').textContent = RegistroTiempo.formatear(Math.round(sesion.tiempo));
  $n('#navRitmo').textContent = p.recorrido > 50
    ? RegistroTiempo.formatearRitmo(Math.round(sesion.tiempo / (p.recorrido / 1000)))
    : '—';
  raiz.classList.toggle('fuera', p.fueraDeRuta);
}

function controles(activo) {
  $n('#navSimular').hidden = activo;
  $n('#navGps').hidden = activo;
  $n('#navPausa').hidden = !activo || sesion.modo !== 'simulacion';
  $n('#navDetener').hidden = !activo;
  $n('#navVelocidadWrap').hidden = activo && sesion.modo !== 'simulacion';
  raiz.classList.toggle('activa', activo);
}

/* ---------- Avisos por voz ---------- */

function avisar(p) {
  if (p.fueraDeRuta !== sesion.fuera) {
    sesion.fuera = p.fueraDeRuta;
    if (p.fueraDeRuta) { hablar(p.siguiente.texto); return; }
  }
  const s = p.siguiente;
  if (s.distancia === null) return;
  const banda = UMBRALES.filter((u) => s.distancia <= u).pop() ?? 'lejos';
  const clave = `${s.tipo}-${s.indice ?? 'meta'}-${banda}`;
  if (clave === sesion.ultimoAviso) return;
  const primera = sesion.ultimoAviso === '';
  sesion.ultimoAviso = clave;
  if (primera || banda !== 'lejos') hablar(frase(s));
}

/* ---------- Avance ---------- */

function actualizar(posicion, { seguir = true } = {}) {
  const p = guia.progreso(posicion, sesion.recorrido);
  sesion.recorrido = p.recorrido;
  mostrarCorredor(posicion, { seguir });
  mostrarAvance(guia.puntosHasta(p.recorrido));
  pintar(p);
  avisar(p);
  if (p.llegada) llegar();
}

// 725 s → "12 minutos y 5 segundos"
function tiempoHablado(segundos) {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.round(segundos % 60);
  const partes = [];
  if (h) partes.push(`${h} hora${h === 1 ? '' : 's'}`);
  if (m) partes.push(`${m} minuto${m === 1 ? '' : 's'}`);
  if (s || !partes.length) partes.push(`${s} segundo${s === 1 ? '' : 's'}`);
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0];
}

function llegar() {
  const tiempo = RegistroTiempo.formatear(Math.round(sesion.tiempo));
  hablar(`Llegaste a la meta en ${tiempoHablado(sesion.tiempo)}.`);
  toast(`¡Llegaste a la meta! ${formatearDistancia(guia.total)} en ${tiempo}.`);
  $n('#navFlecha').innerHTML = icono('bandera');
  $n('#navFlecha').dataset.tipo = 'meta';
  $n('#navDistancia').textContent = '¡Meta!';
  $n('#navTexto').textContent = `Completaste ${formatearDistancia(guia.total)} en ${tiempo}.`;
  $n('#navBarra').style.width = '100%';
  detener({ conservarPanel: true });
}

/* ---------- Simulación ---------- */

function pasoSimulacion() {
  if (sesion.pausada) return;
  const factor = Number($n('#navVelocidad').value) || 1;
  sesion.tiempo += (TICK_MS / 1000) * factor;
  const distancia = Math.min(guia.total, sesion.tiempo * VELOCIDAD_MS);
  actualizar(guia.puntoEnDistancia(distancia));
}

function simular() {
  reiniciarSesion('simulacion');
  hablar('Iniciando simulación del recorrido.');
  mostrarCorredor(guia.puntos[0], { zoom: 17 });
  sesion.temporizador = setInterval(pasoSimulacion, TICK_MS);
}

function pausar() {
  sesion.pausada = !sesion.pausada;
  $n('#navPausa').innerHTML = sesion.pausada ? `${icono('play')} Continuar` : `${icono('pausa')} Pausa`;
}

/* ---------- GPS real ---------- */

async function usarGps() {
  if (!('geolocation' in navigator)) {
    toast('Tu navegador no permite usar la ubicación.');
    return;
  }
  reiniciarSesion('gps');
  $n('#navTexto').textContent = 'Buscando tu ubicación…';
  try {
    sesion.bloqueoPantalla = await navigator.wakeLock?.request('screen'); // la pantalla no se apaga
  } catch { /* no disponible: se sigue sin bloqueo */ }
  let primera = true;
  sesion.vigilancia = navigator.geolocation.watchPosition((pos) => {
    sesion.tiempo = (Date.now() - sesion.inicioReal) / 1000;
    const punto = [pos.coords.latitude, pos.coords.longitude];
    if (primera) { mostrarCorredor(punto, { zoom: 17 }); primera = false; }
    actualizar(punto);
  }, () => {
    toast('No pudimos acceder a tu ubicación. Revisa los permisos del navegador.');
    detener();
  }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
}

/* ---------- Control de la sesión ---------- */

function reiniciarSesion(modo) {
  detener({ conservarPanel: true, silencioso: true });
  Object.assign(sesion, {
    modo, pausada: false, recorrido: 0, tiempo: 0, inicioReal: Date.now(), ultimoAviso: '', fuera: false
  });
  $n('#navPausa').innerHTML = `${icono('pausa')} Pausa`;
  controles(true);
}

function detener({ conservarPanel = false, silencioso = false } = {}) {
  clearInterval(sesion.temporizador);
  if (sesion.vigilancia !== null) navigator.geolocation.clearWatch(sesion.vigilancia);
  sesion.bloqueoPantalla?.release?.();
  Object.assign(sesion, { temporizador: null, vigilancia: null, bloqueoPantalla: null, modo: null });
  if (!silencioso) window.speechSynthesis?.cancel();
  controles(false);
  if (!conservarPanel) {
    terminarNavegacion();
    raiz.innerHTML = plantilla();
    conectar();
  }
}

function conectar() {
  pintarBotonVoz();
  $n('#navSimular').addEventListener('click', simular);
  $n('#navGps').addEventListener('click', usarGps);
  $n('#navPausa').addEventListener('click', pausar);
  $n('#navDetener').addEventListener('click', () => detener());
  $n('#navVoz').addEventListener('click', () => {
    vozActiva = !vozActiva;
    store.set('traza.voz', vozActiva ? 'si' : 'no');
    if (!vozActiva) window.speechSynthesis?.cancel();
    pintarBotonVoz();
  });
}

/**
 * Dibuja el panel de navegación para un recorrido.
 * @param {HTMLElement} contenedor
 * @param {import('../../models/rutaMapa.js').RutaMapa} ruta
 */
export function iniciarNavegacion(contenedor, ruta) {
  if (!contenedor || !ruta?.esValida()) return;
  const clave = JSON.stringify(ruta.coordenadas);
  if (raiz === contenedor && contenedor.dataset.ruta === clave) return; // ya está listo
  if (raiz) detener({ conservarPanel: true, silencioso: true });
  raiz = contenedor;
  raiz.dataset.ruta = clave;
  guia = new GuiaRuta(ruta.coordenadas);
  raiz.innerHTML = plantilla();
  conectar();
  window.speechSynthesis?.getVoices(); // algunos navegadores cargan las voces de forma diferida
}
