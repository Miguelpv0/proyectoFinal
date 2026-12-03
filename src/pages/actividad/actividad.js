/* ============================================================================
   PÁGINA DE ACTIVIDAD (pages/actividad/actividad.html?id=...)
   Detalle completo, recorrido en el mapa, participantes (RF-09), registro del
   tiempo individual y clasificación (Adapter + RegistroTiempo).
   ============================================================================ */

import * as traza from '../../api/traza.js';
import { ESTADOS } from '../../patterns/factoryActividad.js';
import { RegistroTiempo } from '../../patterns/adaptadorTiempo.js';
import { $, esc, toast, mensajeError } from '../../utils/utilidades.js';
import { state, buscar, uid, esCreador } from '../../hooks/estado.js';
import { url, parametro } from '../../routes/rutas.js';
import { imagen, fechaLegible, etiquetaEstado, botonPrincipal, boton, enlace } from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';
import { iniciarMapa, mostrarRecorrido, tiempoEstimado } from '../../components/mapa/mapa.js';
import { iniciarNavegacion } from '../../components/navegacion/navegacion.js';

const id = parametro('id');
let mapaListo = false;
let ultimaCarga = ''; // evita volver a pedir las inscripciones si nada cambió

/* ---------- Información ---------- */

function datoEspecifico(a) {
  const texto = a.descripcionEspecifica(); // "Nivel: Principiante", "Categoría: Abierta"...
  if (!texto) return '';
  const [nombre, ...valor] = texto.split(':');
  return `<dt>${esc(nombre)}</dt><dd>${esc(valor.join(':').trim())}</dd>`;
}

function acciones(a) {
  if (a.versionAnterior) return '<p class="mut">Ruta publicada con la versión anterior de TRAZA: puedes consultar su recorrido.</p>';
  const editable = esCreador(a) && a.estado === ESTADOS.PUBLICADA && !a.finalizada();
  return [
    botonPrincipal(a),
    editable ? enlace('crear', { editar: a.idActividad }, 'Editar') + boton('cancelar', a.idActividad, 'Cancelar actividad') : '',
    !esCreador(a) && a.estado === ESTADOS.PUBLICADA ? boton('reportar', a.idActividad, 'Reportar') : ''
  ].join('');
}

function renderInformacion(a) {
  document.title = `${a.nombre} | TRAZA`;
  $('#detImagen').src = imagen(a);
  $('#detEtiquetas').innerHTML = `<span class="tag">${esc(a.etiqueta)}</span>${etiquetaEstado(a)}`;
  $('#detNombre').textContent = a.nombre;
  $('#detDescripcion').textContent = a.descripcion;
  $('#detDescripcion').hidden = !a.descripcion;
  $('#detDatos').innerHTML = `
    <dt>Fecha y hora</dt><dd>${esc(fechaLegible(a))}</dd>
    <dt>Lugar</dt><dd>${esc(a.ciudad)}, ${esc(a.pais)}</dd>
    <dt>Punto de encuentro</dt><dd>${esc(a.puntoEncuentro)}</dd>
    <dt>Distancia</dt><dd>${Number(a.distanciaKm).toFixed(2)} km · ~${tiempoEstimado(a.distanciaKm)} a 5:30 min/km</dd>
    ${datoEspecifico(a)}
    <dt>Cupo</dt><dd>${a.cupoMaximo === null ? 'Sin límite' : `${a.obtenerTotalInscritos()} de ${a.cupoMaximo}`}</dd>
    <dt>Organiza</dt><dd>${esc(a.creadorNombre || 'Comunidad TRAZA')}</dd>`;
  $('#detAcciones').innerHTML = acciones(a);
  $('#detTotalInscritos').textContent = a.obtenerTotalInscritos();
  $('#bloqueClasificacion').hidden = !a.finalizada();
}

function renderRecorrido(a) {
  $('#bloqueMapa').hidden = !a.ruta;
  if (!a.ruta) return;
  if (!mapaListo) mapaListo = iniciarMapa();
  mostrarRecorrido(a.ruta);
  if (mapaListo) iniciarNavegacion($('#navegacion'), a.ruta);
}

/* ---------- Participantes, tiempos y clasificación ---------- */

async function cargarInscripciones(a) {
  const clave = `${a.participantes.join()}|${a.estado}|${uid() ?? ''}`;
  if (clave === ultimaCarga) return;
  ultimaCarga = clave;

  if (a.versionAnterior) {
    const n = a.obtenerTotalInscritos();
    $('#detParticipantes').innerHTML = `<p class="mut">${n === 1 ? '1 corredor se unió' : `${n} corredores se unieron`} a esta ruta.</p>`;
    return;
  }

  if (!state.usuario) {
    $('#detParticipantes').innerHTML = `<p class="mut">
      <a href="${url('acceso', { volver: window.location.href })}">Inicia sesión</a> para ver los participantes y los tiempos.</p>`;
    $('#detClasificacion').innerHTML = '';
    $('#detTiempo').innerHTML = '';
    return;
  }

  let inscripciones;
  try {
    inscripciones = await traza.obtenerInscripciones(a.idActividad);
  } catch (error) {
    $('#detParticipantes').innerHTML = `<p class="err">${esc(mensajeError(error))}</p>`;
    return;
  }
  pintarParticipantes(inscripciones);
  pintarClasificacion(inscripciones);
  const mia = inscripciones.find((i) => i.usuarioId === uid());
  if (mia?.puedeRegistrarTiempo(a)) pintarFormularioTiempo(a, mia);
  else $('#detTiempo').innerHTML = '';
}

function pintarParticipantes(inscripciones) {
  const activas = inscripciones.filter((i) => i.activa);
  $('#detParticipantes').innerHTML = activas.length
    ? `<ol class="lista-participantes">${activas.map((i) => `<li>${esc(i.usuarioNombre || 'Corredor')}${
      i.usuarioId === uid() ? ' <span class="tag tag-ok">Tú</span>' : ''}</li>`).join('')}</ol>`
    : '<p class="mut">Aún no hay participantes inscritos.</p>';
}

function pintarClasificacion(inscripciones) {
  const clasificacion = RegistroTiempo.generarClasificacion(inscripciones);
  $('#detClasificacion').innerHTML = clasificacion.length ? `
    <table class="tabla">
      <thead><tr><th>#</th><th>Corredor</th><th>Tiempo</th><th>Ritmo</th></tr></thead>
      <tbody>${clasificacion.map((c) => `
        <tr${c.usuarioId === uid() ? ' class="yo"' : ''}>
          <td>${c.posicionGeneral}</td>
          <td>${esc(c.usuarioNombre || 'Corredor')}</td>
          <td>${RegistroTiempo.formatear(c.tiempoSegundos)}</td>
          <td>${RegistroTiempo.formatearRitmo(c.ritmoPromedio)}</td>
        </tr>`).join('')}</tbody>
    </table>` : '<p class="mut">Todavía nadie ha registrado su tiempo.</p>';
}

/** Registro del tiempo individual: solo inscritos y cuando la actividad terminó. */
function pintarFormularioTiempo(a, mia) {
  const titulo = mia.tieneTiempo()
    ? `Tu tiempo: <strong>${RegistroTiempo.formatear(mia.tiempoSegundos)}</strong>. ¿Quieres corregirlo?`
    : 'Registra tu tiempo';
  $('#detTiempo').innerHTML = `
    <form id="formTiempo" class="form-tiempo" novalidate>
      <label for="tiempoInput">${titulo}</label>
      <div class="row">
        <input id="tiempoInput" autocomplete="off" placeholder="hh:mm:ss, mm:ss o 45m 30s" required>
        <button class="btn sm" type="submit">Guardar tiempo</button>
      </div>
      <p class="err" id="tiempoErr" role="alert"></p>
    </form>`;

  $('#formTiempo').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await traza.registrarTiempo(a, state.usuario, $('#tiempoInput').value);
      toast(`Tiempo registrado: ${RegistroTiempo.formatear(r.tiempoTotal)} (${RegistroTiempo.formatearRitmo(r.ritmoPromedio)}).`);
      ultimaCarga = '';
      cargarInscripciones(a);
    } catch (error) {
      $('#tiempoErr').textContent = mensajeError(error);
    }
  });
}

/* ---------- Dibujo de la página ---------- */

function render() {
  if (!state.actividadesCargadas) return;
  const a = id && buscar(id);
  $('#detalle').hidden = !a;
  $('#noEncontrada').hidden = Boolean(a);
  if (!a) return;
  renderInformacion(a);
  renderRecorrido(a);
  if (state.sesionLista) cargarInscripciones(a);
}

iniciarPagina({ pagina: 'actividad', render });
