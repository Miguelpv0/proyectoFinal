/* ============================================================================
   CABECERA Y PIE DE PÁGINA
   Se dibujan desde aquí para no repetir el mismo HTML en cada página.
   ============================================================================ */

import { $, $$ } from '../../utils/utilidades.js';
import { state, alCambiar } from '../../hooks/estado.js';
import { url } from '../../routes/rutas.js';
import { cerrarSesion } from '../../hooks/sesion.js';
import { iniciarTema } from '../../themes/tema.js';
import { icono } from '../iconos/iconos.js';

const ENLACES = [
  { pagina: 'inicio', texto: 'Inicio' },
  { pagina: 'buscar', texto: 'Buscar' },
  { pagina: 'crear', texto: 'Crear' },
  { pagina: 'perfil', texto: 'Mi perfil', requiere: 'sesion' },
  { pagina: 'admin', texto: 'Administración', requiere: 'admin' }
];

const TEMAS = [
  ['naranja', 'Naranja'],
  ['azul', 'Azul'],
  ['verde', 'Verde'],
  ['morado', 'Morado'],
  ['claro', 'Claro']
];

const logo = () => `
  <a class="logo" href="${url('inicio')}" aria-label="TRAZA, ir al inicio">
    <span class="logo-mark" aria-hidden="true"></span>TRAZA
  </a>`;

function plantillaCabecera(paginaActual) {
  const enlaces = ENLACES.map(({ pagina, texto, requiere }) => `
    <a href="${url(pagina)}" ${requiere ? `data-requiere="${requiere}" hidden` : ''}
      ${pagina === paginaActual ? 'aria-current="page"' : ''}>${texto}</a>`).join('');

  return `
    <div class="wrap nav-in">
      ${logo()}
      <nav class="nav-links" aria-label="Principal">${enlaces}</nav>
      <div class="nav-right">
        <label class="theme-picker" title="Color de la interfaz">
          <span class="theme-dot" aria-hidden="true"></span>
          <select id="themeSelect" class="theme-select" aria-label="Color de la interfaz">
            ${TEMAS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}
          </select>
        </label>
        <a class="btn sm" id="btnNavLogin" href="${url('acceso')}" hidden>Iniciar sesión</a>
        <div id="navUserProfile" class="nav-user" hidden>
          <a class="icon-btn bell" href="${url('perfil', { tab: 'notificaciones' })}" aria-label="Notificaciones">
            ${icono('campana')}<span class="bell-count" id="notifCount" hidden>0</span>
          </a>
          <a class="user-pill" id="navUserBadge" href="${url('perfil')}">
            <span class="avatar" id="navAvatar" aria-hidden="true"></span><span id="navNombre"></span>
          </a>
          <button type="button" class="link-btn nav-salir" id="btnNavLogout">Salir</button>
        </div>
      </div>
    </div>`;
}

const plantillaPie = () => `
  <div class="wrap pie-in">
    <div class="pie-marca">
      ${logo()}
      <p>Crea, busca e inscríbete en carreras y entrenamientos de running de tu ciudad o municipio.</p>
    </div>
    <nav class="pie-links" aria-label="Pie de página">
      <a href="${url('buscar')}">Buscar actividades</a>
      <a href="${url('crear')}">Crear actividad</a>
      <a href="${url('perfil')}">Mi perfil</a>
    </nav>
  </div>
  <p class="wrap pie-legal">© 2026 TRAZA · Universidad de la Amazonia · Ingeniería de Software II ·
    Mapas © colaboradores de OpenStreetMap y Esri.</p>`;

function actualizarCabecera() {
  const u = state.usuario;
  // Mientras Firebase responde, no mostrar "Iniciar sesión" para no parpadear
  $('#btnNavLogin').hidden = Boolean(u) || !state.sesionLista;
  $('#navUserProfile').hidden = !u;
  $$('[data-requiere="sesion"]').forEach((el) => { el.hidden = !u; });
  $$('[data-requiere="admin"]').forEach((el) => { el.hidden = !u?.esAdministrador(); });
  if (u) {
    const nombre = u.nombre.trim().split(/\s+/)[0] || 'Runner';
    $('#navNombre').textContent = nombre;
    $('#navAvatar').textContent = nombre.charAt(0).toUpperCase();
    $('#navUserBadge').title = `Mi perfil · ${u.nombre}${u.ciudad ? ` (${u.ciudad})` : ''}`;
  }
  const sinLeer = state.notificaciones.filter((n) => !n.leida).length;
  $('#notifCount').textContent = sinLeer > 9 ? '9+' : String(sinLeer);
  $('#notifCount').hidden = sinLeer === 0;
}

/**
 * Dibuja la cabecera, el pie y el contenedor de avisos.
 * @param {string} paginaActual clave de PAGINAS (marca el enlace activo)
 */
export function iniciarCabecera(paginaActual) {
  const cabecera = $('#cabecera');
  cabecera.className = 'nav';
  cabecera.innerHTML = plantillaCabecera(paginaActual);

  const pie = $('#pie');
  pie.className = 'pie';
  pie.innerHTML = plantillaPie();

  if (!$('#toast')) {
    document.body.insertAdjacentHTML('beforeend', '<div id="toast" role="status" aria-live="polite"></div>');
  }

  $('#btnNavLogout').addEventListener('click', cerrarSesion);
  iniciarTema($('#themeSelect'));
  document.addEventListener('error', (e) => {
    if (e.target.tagName === 'IMG') e.target.classList.add('broken');
  }, true);

  // Sombra de la cabecera al desplazarse
  const marcarScroll = () => cabecera.classList.toggle('con-scroll', window.scrollY > 8);
  window.addEventListener('scroll', marcarScroll, { passive: true });
  marcarScroll();

  alCambiar(actualizarCabecera);
  actualizarCabecera();
}
