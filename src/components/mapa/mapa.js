/* ============================================================================
   MAPA (Leaflet)
   Componente reutilizable con dos modos:
     - trazado: el usuario marca el recorrido (página Crear).
     - vista:   se muestra el recorrido de una actividad (página Actividad).
   ============================================================================ */

import { RutaMapa, distanciaTotal } from '../../models/rutaMapa.js';
import { $, $$, toast } from '../../utils/utilidades.js';
import { EVENTO_TEMA } from '../../themes/tema.js';
import { icono } from '../iconos/iconos.js';

const CENTRO_INICIAL = [1.6144, -75.6062]; // Florencia, Caquetá
const RITMO_MIN_POR_KM = 5.5;              // 5:30 min/km

let map = null;
let linea = null;            // recorrido que se está trazando
let capaVista = null;        // recorrido de una actividad
let marcadoresVista = [];
let marcadorUbicacion = null;
let capasBase = null;
let navegando = false;        // true mientras se sigue al corredor
let marcadorCorredor = null;
let lineaAvance = null;      // tramo ya recorrido

const puntos = [];           // coordenadas [lat, lng] del recorrido trazado
const marcadoresTrazado = [];
let alCambiarDistancia = () => {};

const colorAcento = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--acc2').trim() || '#f97316';

export function tiempoEstimado(km) {
  if (!km || km <= 0) return '0 min';
  const totalMin = km * RITMO_MIN_POR_KM;
  const h = Math.floor(totalMin / 60);
  const m = Math.floor(totalMin % 60);
  const s = Math.round((totalMin - Math.floor(totalMin)) * 60);
  if (h > 0) return `${h} h ${m} min`;
  if (m > 0) return `${m} min${s > 0 ? ` ${s} s` : ''}`;
  return `${s} s`;
}

/* ---------- Capas ---------- */

function crearCapasBase() {
  const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  capasBase = {
    calles: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: osm }),
    satelite: L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 19, attribution: 'Tiles &copy; Esri' }
    ),
    outdoor: L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', {
      maxZoom: 19, subdomains: 'abc', attribution: `${osm}, Humanitarian OSM`
    })
  };
}

function cambiarCapa(clave) {
  if (!map || !capasBase?.[clave]) return;
  Object.values(capasBase).forEach((capa) => { if (map.hasLayer(capa)) map.removeLayer(capa); });
  capasBase[clave].addTo(map);
  $$('.layer-btn[data-layer]').forEach((btn) => btn.classList.toggle('active', btn.dataset.layer === clave));
}

/* ---------- Marcadores ---------- */

function marcador(latlng, clase, html, tam, tooltip, z) {
  const m = L.marker(latlng, {
    icon: L.divIcon({ className: clase, html, iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2] }),
    zIndexOffset: z
  });
  m.bindTooltip(tooltip, { direction: 'top', offset: [0, -14] });
  return m;
}
const marcadorSalida = (ll) => marcador(ll, 'marker-start', '<span>A</span>', 32, '<strong>Salida (A)</strong>', 2000);
const marcadorMeta = (ll) => marcador(ll, 'marker-finish', '<span>B</span>', 32, '<strong>Meta (B)</strong>', 2500);

function dibujarMarcadores() {
  if (!map || !linea) return;
  marcadoresTrazado.forEach((m) => m.remove());
  marcadoresTrazado.length = 0;
  const n = puntos.length;
  const leyendaSalida = $('#legendStart');
  const leyendaMeta = $('#legendEnd');
  const coord = (p) => `${p[0].toFixed(3)}, ${p[1].toFixed(3)}`;

  if (n === 0) {
    leyendaSalida.innerHTML = 'Salida (A): <small>No fijada</small>';
    leyendaMeta.innerHTML = 'Meta (B): <small>No fijada</small>';
    return;
  }
  marcadoresTrazado.push(marcadorSalida(puntos[0]).addTo(map));
  leyendaSalida.innerHTML = `Salida (A): <small>${coord(puntos[0])}</small>`;

  for (let i = 1; i < n - 1; i++) {
    marcadoresTrazado.push(L.circleMarker(puntos[i], {
      radius: 5, color: '#0b0f19', weight: 2, fillColor: colorAcento(), fillOpacity: 1
    }).addTo(map));
  }

  if (n >= 2) {
    marcadoresTrazado.push(marcadorMeta(puntos[n - 1]).addTo(map));
    leyendaMeta.innerHTML = `Meta (B): <small>${coord(puntos[n - 1])}</small>`;
  } else {
    leyendaMeta.innerHTML = 'Meta (B): <small>Haz clic para fijar la meta</small>';
  }
}

function actualizarColores() {
  const acc = colorAcento();
  linea?.setStyle({ color: acc });
  capaVista?.setStyle({ color: acc });
  dibujarMarcadores();
}

/* ---------- Modo trazado ---------- */

function actualizarResumen() {
  linea.setLatLngs(puntos);
  const km = distanciaTotal(puntos);
  const kmEl = $('#km');
  kmEl.textContent = km.toFixed(2);
  $('#pts').textContent = `${puntos.length} ${puntos.length === 1 ? 'punto marcado' : 'puntos marcados'}`;
  $('#estTime').textContent = tiempoEstimado(km);
  if (puntos.length >= 2) alCambiarDistancia(km);
  dibujarMarcadores();
  kmEl.classList.remove('bump');
  void kmEl.offsetWidth; // reinicia la animación
  kmEl.classList.add('bump');
}

const agregarPunto = (ll) => { puntos.push(ll); actualizarResumen(); };
const deshacerPunto = () => { if (puntos.length) { puntos.pop(); actualizarResumen(); } };

export function limpiarRecorrido() {
  puntos.length = 0;
  if (linea) actualizarResumen();
}

/** Carga un recorrido guardado para editarlo. */
export function cargarRecorrido(coordenadas = []) {
  puntos.length = 0;
  puntos.push(...coordenadas);
  if (!linea) return;
  actualizarResumen();
  if (puntos.length >= 2) map.fitBounds(L.latLngBounds(puntos), { padding: [45, 45] });
}

/** Recorrido trazado actualmente, o null si tiene menos de 2 puntos. */
export const obtenerRecorrido = () => (puntos.length >= 2 ? new RutaMapa(puntos) : null);

/** Registra quién recibe la distancia cuando cambia el recorrido (el formulario). */
export const alCambiarRecorrido = (fn) => { alCambiarDistancia = fn; };

function ubicarUsuario() {
  if (!navigator.geolocation) return toast('Tu navegador no permite geolocalización.');
  toast('Buscando tu ubicación...');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const ll = [coords.latitude, coords.longitude];
      map.setView(ll, 15);
      if (marcadorUbicacion) marcadorUbicacion.setLatLng(ll);
      else {
        marcadorUbicacion = L.marker(ll, {
          icon: L.divIcon({ className: 'gps', html: '<span></span>', iconSize: [22, 22] }),
          interactive: false,
          zIndexOffset: 3000
        }).addTo(map);
      }
      toast('¡Ubicación encontrada!');
    },
    () => toast('No pudimos acceder a tu ubicación. Revisa los permisos del navegador.'),
    { enableHighAccuracy: true, timeout: 10000 }
  );
  return undefined;
}

function activarTrazado() {
  linea = L.polyline([], { color: colorAcento(), weight: 5, opacity: 0.95, className: 'route-line' }).addTo(map);
  map.on('click', (e) => agregarPunto([e.latlng.lat, e.latlng.lng]));
  $('#undo').addEventListener('click', deshacerPunto);
  $('#clear').addEventListener('click', limpiarRecorrido);
  $('#locate').addEventListener('click', ubicarUsuario);
  $('#center').addEventListener('click', () => { const c = map.getCenter(); agregarPunto([c.lat, c.lng]); });
  actualizarResumen();
}

/* ---------- Modo vista ---------- */

/** Muestra el recorrido de una actividad (RutaMapa). */
export function mostrarRecorrido(ruta) {
  if (!map || !ruta) return;
  capaVista?.remove();
  marcadoresVista.forEach((m) => m.remove());
  const c = ruta.coordenadas;
  capaVista = L.polyline(c, { color: colorAcento(), weight: 5, className: 'route-line' }).addTo(map);
  marcadoresVista = [marcadorSalida(c[0]).addTo(map), marcadorMeta(c[c.length - 1]).addTo(map)];
  map.invalidateSize();
  // Durante la navegación la vista sigue al corredor: no se reencuadra
  if (!navegando) map.fitBounds(capaVista.getBounds(), { padding: [35, 35] });
}

/* ---------- Navegación (corredor sobre el recorrido) ---------- */

/** Mueve el marcador del corredor y, si se pide, centra el mapa en él. */
export function mostrarCorredor(latlng, { seguir = true, zoom = null } = {}) {
  if (!map) return;
  navegando = true;
  if (!marcadorCorredor) {
    marcadorCorredor = L.marker(latlng, {
      icon: L.divIcon({ className: 'gps corredor', html: '<span></span>', iconSize: [24, 24] }),
      interactive: false,
      zIndexOffset: 3000
    }).addTo(map);
  } else {
    marcadorCorredor.setLatLng(latlng);
  }
  if (zoom) map.setView(latlng, zoom, { animate: true });
  else if (seguir) map.panTo(latlng, { animate: true, duration: 0.25 });
}

/** Pinta el tramo ya recorrido encima de la ruta. */
export function mostrarAvance(coordenadas) {
  if (!map) return;
  if (!lineaAvance) {
    lineaAvance = L.polyline(coordenadas, { color: '#22c55e', weight: 8, opacity: 0.9, className: 'route-avance' }).addTo(map);
  } else {
    lineaAvance.setLatLngs(coordenadas);
  }
}

/** Quita el corredor y el avance, y vuelve a mostrar la ruta completa. */
export function terminarNavegacion() {
  navegando = false;
  marcadorCorredor?.remove();
  lineaAvance?.remove();
  marcadorCorredor = null;
  lineaAvance = null;
  if (map && capaVista) map.fitBounds(capaVista.getBounds(), { padding: [35, 35] });
}

/* ---------- Pantalla completa (para proyectar el recorrido) ---------- */

function activarPantallaCompleta() {
  const boton = $('#btnPantallaCompleta');
  const contenedor = $('#map')?.closest('.map-container');
  if (!boton || !contenedor) return;
  if (!document.fullscreenEnabled) {
    boton.hidden = true;
    return;
  }
  boton.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else contenedor.requestFullscreen().catch((e) => console.error(e));
  });
  document.addEventListener('fullscreenchange', () => {
    const activa = document.fullscreenElement === contenedor;
    boton.innerHTML = activa
      ? `${icono('contraer')} Salir de pantalla completa`
      : `${icono('expandir')} Pantalla completa`;
    setTimeout(() => {
      map?.invalidateSize();
      if (capaVista) map.fitBounds(capaVista.getBounds(), { padding: [35, 35] });
    }, 150);
  });
}

/* ---------- Inicio ---------- */

/**
 * Crea el mapa en el elemento #map.
 * @param {{ trazado?: boolean }} opciones trazado = true activa el dibujo del recorrido
 * @returns {boolean} false si Leaflet no está disponible
 */
export function iniciarMapa({ trazado = false } = {}) {
  if (typeof L === 'undefined') {
    $('#map').innerHTML = '<p class="map-error">No se pudo cargar el mapa. Recarga la página.</p>';
    return false;
  }
  map = L.map('map', { doubleClickZoom: false, worldCopyJump: true }).setView(CENTRO_INICIAL, 14);
  crearCapasBase();
  cambiarCapa('calles');
  $$('.layer-btn[data-layer]').forEach((btn) => btn.addEventListener('click', () => cambiarCapa(btn.dataset.layer)));
  if (trazado) activarTrazado();
  activarPantallaCompleta();

  document.addEventListener(EVENTO_TEMA, actualizarColores);
  window.addEventListener('resize', () => map?.invalidateSize());
  setTimeout(() => map?.invalidateSize(), 250);
  return true;
}
