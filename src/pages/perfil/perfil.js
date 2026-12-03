/* ============================================================================
   PÁGINA DE PERFIL (pages/perfil/perfil.html) — RF-10
   Actividades creadas, inscripciones, historial y notificaciones (Observer).
   Pestaña inicial con ?tab=creadas|inscripciones|historial|notificaciones
   ============================================================================ */

import * as traza from '../../api/traza.js';
import { ESTADOS } from '../../patterns/factoryActividad.js';
import { RegistroTiempo } from '../../patterns/adaptadorTiempo.js';
import { $, $$, esc, ejecutar, toast, mensajeError } from '../../utils/utilidades.js';
import { state, buscar, esCreador, alCambiar, notificarCambio } from '../../hooks/estado.js';
import { url, parametro } from '../../routes/rutas.js';
import { registrarAcciones, cargarDemostracion } from '../../hooks/acciones.js';
import {
  boton, enlace, enlaceDetalle, etiquetaEstado, fechaLegible, filaLista, ordenarPorFecha, textoVacio
} from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';

const PESTANAS = ['creadas', 'inscripciones', 'historial', 'notificaciones'];
let misInscripciones = []; // Inscripcion[] del usuario
let escuchando = null;     // id del usuario cuyas inscripciones se escuchan

const titulo = (a) => esc(a.nombre);
// Inscripción activa en una actividad que todavía no se realiza
const esProxima = (i, a) => i.activa && a.estado === ESTADOS.PUBLICADA && !a.finalizada();

function mostrarPestana(pestana) {
  const elegida = PESTANAS.includes(pestana) ? pestana : 'creadas';
  $$('.tab').forEach((t) => {
    const activa = t.dataset.tab === elegida;
    t.classList.toggle('active', activa);
    t.setAttribute('aria-selected', String(activa));
  });
  $$('.tab-pane').forEach((p) => { p.hidden = p.id !== `pane-${elegida}`; });
}

/* ---------- Pestañas ---------- */

function renderCreadas() {
  const creadas = ordenarPorFecha(state.actividades.filter(esCreador));
  $('#pane-creadas').innerHTML = creadas.length ? creadas.map((a) => {
    const editable = !a.versionAnterior && a.estado === ESTADOS.PUBLICADA && !a.finalizada();
    return filaLista(
      titulo(a),
      `${esc(fechaLegible(a))} · ${esc(a.ciudad)} · ${a.obtenerTotalInscritos()} inscrito(s)`,
      enlaceDetalle(a, 'Participantes') +
        (editable ? enlace('crear', { editar: a.idActividad }, 'Editar') + boton('cancelar', a.idActividad, 'Cancelar') : ''),
      etiquetaEstado(a)
    );
  }).join('') : textoVacio(`Aún no has creado actividades. <a href="${url('crear')}">Crea la primera</a>.`);
}

function renderInscripciones(conActividad) {
  const proximas = ordenarPorFecha(conActividad.filter(({ i, a }) => esProxima(i, a)).map(({ a }) => a));
  $('#pane-inscripciones').innerHTML = proximas.length ? proximas.map((a) => filaLista(
    titulo(a),
    `${esc(fechaLegible(a))} · ${esc(a.ciudad)} — ${esc(a.puntoEncuentro)}`,
    enlaceDetalle(a) + boton('retirar', a.idActividad, 'Retirarme')
  )).join('') : textoVacio(`No tienes inscripciones próximas. <a href="${url('buscar')}">Busca una actividad</a>.`);
}

function resultadoHistorial(i, a) {
  if (!i.activa) return '<span class="tag tag-mut">Retirado</span>';
  if (a.estado !== ESTADOS.PUBLICADA) return etiquetaEstado(a);
  if (!i.tieneTiempo()) return '<span class="tag">Tiempo pendiente</span>';
  return `<span class="tag tag-ok">${RegistroTiempo.formatear(i.tiempoSegundos)} · ${
    RegistroTiempo.formatearRitmo(i.ritmoPromedio)}</span>`;
}

// Historial: actividades finalizadas, retiros y actividades canceladas o suspendidas
function renderHistorial(conActividad) {
  const historial = conActividad
    .filter(({ i, a }) => !esProxima(i, a))
    .sort((x, y) => (y.a.fechaHora()?.getTime() ?? 0) - (x.a.fechaHora()?.getTime() ?? 0));

  $('#pane-historial').innerHTML = historial.length ? historial.map(({ i, a }) => {
    const accion = i.puedeRegistrarTiempo(a) && !i.tieneTiempo()
      ? enlaceDetalle(a, 'Registrar tiempo', { primario: true })
      : enlaceDetalle(a, 'Resultados');
    return filaLista(titulo(a), `${esc(fechaLegible(a))} · ${esc(a.ciudad)}`, accion, resultadoHistorial(i, a));
  }).join('') : textoVacio('Tu historial de participación aparecerá aquí.');
}

function renderNotificaciones() {
  const fecha = (n) => (n.creadoEn?.toDate ? esc(n.creadoEn.toDate().toLocaleString('es-CO')) : 'Ahora');
  const sinLeer = state.notificaciones.filter((n) => !n.leida).length;
  $('#tabNotifCount').textContent = sinLeer ? `(${sinLeer})` : '';
  $('#pane-notificaciones').innerHTML = state.notificaciones.length ? state.notificaciones.map((n) => {
    const a = buscar(n.actividadId);
    return `
      <div class="item${n.leida ? ' leida' : ''}">
        <div class="item-info">
          <strong>${n.leida ? '' : '<span class="tag tag-ok">Nueva</span> '}${esc(n.mensaje)}</strong>
          <span class="mut">${fecha(n)}</span>
        </div>
        <div class="item-actions">
          ${a ? enlaceDetalle(a, 'Ver actividad') : ''}
          ${n.leida ? '' : boton('leer', n.id, 'Marcar como leída')}
        </div>
      </div>`;
  }).join('') : textoVacio('No tienes notificaciones.');
}

/* ---------- Dibujo de la página ---------- */

function escucharInscripciones() {
  const u = state.usuario;
  if (!u || escuchando === u.idUsuario) return;
  escuchando = u.idUsuario;
  traza.escucharMisInscripciones(u.idUsuario, (lista) => {
    misInscripciones = lista;
    notificarCambio();
  }, (e) => { console.error(e); toast(mensajeError(e)); });
}

function render() {
  const u = state.usuario;
  if (!u) return; // la sesión redirige a la página de acceso si no hay usuario
  escucharInscripciones();

  $('#perfilDatos').textContent = [
    u.nombre, u.correo, `${u.ciudad}${u.pais ? `, ${u.pais}` : ''}`,
    u.esAdministrador() ? 'Administrador' : '', u.estaSuspendido() ? 'Cuenta suspendida' : ''
  ].filter(Boolean).join(' · ');

  const conActividad = misInscripciones.map((i) => ({ i, a: buscar(i.actividadId) })).filter(({ a }) => a);
  renderCreadas();
  renderInscripciones(conActividad);
  renderHistorial(conActividad);
  renderNotificaciones();
}

/* ---------- Inicio ---------- */

registrarAcciones({
  registro: { leer: (id) => ejecutar(() => traza.marcarNotificacionLeida(id)) }
});

$$('.tab').forEach((t) => t.addEventListener('click', () => mostrarPestana(t.dataset.tab)));
mostrarPestana(parametro('tab'));
$('#btnDemo').addEventListener('click', (e) => cargarDemostracion(e.currentTarget));
alCambiar(() => {}); // el render se registra en iniciarPagina
iniciarPagina({ pagina: 'perfil', requiere: 'sesion', render });
