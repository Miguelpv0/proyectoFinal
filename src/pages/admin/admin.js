/* ============================================================================
   PÁGINA DE ADMINISTRACIÓN (pages/admin/admin.html)
   Supervisar publicaciones (reportes, suspender, restablecer) y usuarios.
   Solo para el rol administrador.
   ============================================================================ */

import * as traza from '../../api/traza.js';
import { ESTADOS } from '../../patterns/factoryActividad.js';
import { ESTADOS_USUARIO } from '../../models/usuarios.js';
import { $, esc, ejecutar, toast, mensajeError } from '../../utils/utilidades.js';
import { state, buscar, notificarCambio } from '../../hooks/estado.js';
import { registrarAcciones, cargarDemostracion } from '../../hooks/acciones.js';
import { boton, enlaceDetalle, etiquetaEstado, fechaLegible, filaLista, textoVacio } from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';

let reportes = [];
let usuarios = null;        // se cargan bajo demanda
let escuchandoReportes = false;

/* ---------- Secciones ---------- */

function renderReportes() {
  $('#adminReportes').innerHTML = reportes.length ? reportes.map((r) => {
    const a = buscar(r.actividadId);
    const suspender = a?.estado === ESTADOS.PUBLICADA
      ? `<button type="button" class="btn sm" data-act="reporte-suspender" data-id="${esc(r.id)}"
          data-actividad="${esc(a.idActividad)}">Suspender</button>`
      : '';
    return filaLista(
      esc(r.actividadNombre),
      `"${esc(r.motivo)}" — reportado por ${esc(r.usuarioNombre)}`,
      (a ? enlaceDetalle(a, 'Ver') : '') + suspender + boton('reporte-descartar', r.id, 'Marcar atendido')
    );
  }).join('') : textoVacio('No hay reportes pendientes.');
}

function renderPublicaciones() {
  const todas = [...state.actividades].sort((a, b) => a.estado.localeCompare(b.estado));
  $('#adminPublicaciones').innerHTML = todas.length ? todas.map((a) => filaLista(
    esc(a.nombre),
    `${esc(a.creadorNombre || 'Sin nombre')} · ${esc(a.ciudad)} · ${esc(fechaLegible(a))}`,
    enlaceDetalle(a, 'Ver') +
      (!a.versionAnterior && a.estado === ESTADOS.PUBLICADA ? boton('admin-suspender', a.idActividad, 'Suspender') : '') +
      (a.estado === ESTADOS.SUSPENDIDA ? boton('admin-aprobar', a.idActividad, 'Restablecer', { primario: true }) : ''),
    etiquetaEstado(a)
  )).join('') : textoVacio('No hay publicaciones.');
}

function renderUsuarios() {
  if (usuarios === null) {
    $('#adminUsuarios').innerHTML = '';
    return;
  }
  $('#adminUsuarios').innerHTML = usuarios.map((x) => {
    const suspendido = x.estaSuspendido();
    const cambiarEstado = x.idUsuario === state.usuario.idUsuario ? '' : `
      <button type="button" class="btn sm ghost" data-act="usuario-estado" data-id="${esc(x.idUsuario)}"
        data-estado="${suspendido ? ESTADOS_USUARIO.ACTIVO : ESTADOS_USUARIO.SUSPENDIDO}">
        ${suspendido ? 'Reactivar' : 'Suspender'}</button>`;
    return filaLista(
      `${esc(x.nombre || '(sin nombre)')}${x.esAdministrador() ? ' <span class="tag">Administrador</span>' : ''}`,
      `${esc(x.correo)} · ${esc(x.ciudad)}`,
      cambiarEstado,
      `<span class="tag ${suspendido ? 'tag-bad' : 'tag-ok'}">${suspendido ? 'Suspendido' : 'Activo'}</span>`
    );
  }).join('');
}

async function cargarUsuarios() {
  const lista = await ejecutar(() => traza.obtenerUsuarios());
  if (!lista) return;
  usuarios = lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
  renderUsuarios();
}

/* ---------- Acciones del administrador ---------- */

registrarAcciones({
  actividad: {
    'admin-suspender': (a) => {
      if (!confirm(`¿Suspender la publicación "${a.nombre}"?`)) return;
      ejecutar(() => traza.supervisarPublicacion(state.usuario, a, false), 'Publicación suspendida.');
    },
    'admin-aprobar': (a) =>
      ejecutar(() => traza.supervisarPublicacion(state.usuario, a, true), 'Publicación restablecida.')
  },
  registro: {
    'reporte-descartar': (id) =>
      ejecutar(() => traza.marcarReporteAtendido(id), 'Reporte marcado como atendido.'),

    'reporte-suspender': (id, el) => {
      const a = buscar(el.dataset.actividad);
      if (!a || !confirm(`¿Suspender la publicación "${a.nombre}"?`)) return;
      ejecutar(async () => {
        await traza.supervisarPublicacion(state.usuario, a, false);
        await traza.marcarReporteAtendido(id);
      }, 'Publicación suspendida y reporte atendido.');
    },

    'usuario-estado': async (id, el) => {
      await ejecutar(() => traza.supervisarUsuario(state.usuario, id, el.dataset.estado), 'Estado de la cuenta actualizado.');
      cargarUsuarios();
    }
  }
});

/* ---------- Dibujo de la página ---------- */

function render() {
  if (!state.usuario?.esAdministrador()) return; // la sesión redirige si no es administrador
  if (!escuchandoReportes) {
    escuchandoReportes = true;
    traza.escucharReportes((lista) => {
      reportes = lista;
      notificarCambio();
    }, (e) => { console.error(e); toast(mensajeError(e)); });
  }
  renderReportes();
  renderPublicaciones();
  renderUsuarios();
}

$('#btnCargarUsuarios').addEventListener('click', cargarUsuarios);
$('#btnEjemplos').addEventListener('click', (e) => cargarDemostracion(e.currentTarget));

iniciarPagina({ pagina: 'admin', requiere: 'admin', render });
