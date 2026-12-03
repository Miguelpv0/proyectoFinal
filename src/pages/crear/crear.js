/* ============================================================================
   PÁGINA CREAR / EDITAR ACTIVIDAD (pages/crear.html)
   RF-03 Crear y publicar carreras · RF-04 Editar carreras propias (?editar=id)
   El tipo elegido decide qué fábrica crea la actividad (Factory Method).
   ============================================================================ */

import * as traza from '../../api/traza.js';
import { NIVELES_DIFICULTAD, ENFOQUES_ENTRENAMIENTO, ESTADOS } from '../../patterns/factoryActividad.js';
import { $, $$, esc, toast, hoyISO, mensajeError } from '../../utils/utilidades.js';
import { state, buscar, uid } from '../../hooks/estado.js';
import { irA, parametro } from '../../routes/rutas.js';
import { opcionesTipo } from '../../templates/plantillas.js';
import { iniciarPagina } from '../../app.js';
import {
  iniciarMapa, obtenerRecorrido, cargarRecorrido, limpiarRecorrido, alCambiarRecorrido
} from '../../components/mapa/mapa.js';

const form = $('#formActividad');
const idEdicion = parametro('editar');
let editando = null; // Actividad en edición
const valor = (id) => $(id).value.trim();
const opciones = (lista) => lista.map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join('');

/** Muestra solo los campos propios del tipo elegido. */
function mostrarCamposTipo() {
  const tipo = $('#aTipo').value;
  $$('[data-campo-tipo]').forEach((el) => { el.hidden = el.dataset.campoTipo !== tipo; });
  $('#cupoHint').textContent = tipo === 'competencia' ? '(obligatorio)' : '(opcional)';
}

function leerFormulario() {
  return {
    tipo: $('#aTipo').value,
    datos: {
      nombre: valor('#aNombre'),
      descripcion: valor('#aDescripcion'),
      fecha: valor('#aFecha'),
      hora: valor('#aHora'),
      ciudad: valor('#aCiudad'),
      pais: valor('#aPais'),
      puntoEncuentro: valor('#aPunto'),
      distanciaKm: valor('#aDistancia'),
      cupoMaximo: valor('#aCupo'),
      urlImagen: valor('#aImagen'),
      nivelDificultad: valor('#aNivel'),
      categoria: valor('#aCategoria'),
      enfoque: valor('#aEnfoque'),
      ruta: obtenerRecorrido()
    }
  };
}

/* ---------- Edición (RF-04) ---------- */

function llenarFormulario(a) {
  const campos = {
    '#aTipo': a.tipo, '#aNombre': a.nombre, '#aDescripcion': a.descripcion, '#aFecha': a.fecha,
    '#aHora': a.hora, '#aCiudad': a.ciudad, '#aPais': a.pais, '#aPunto': a.puntoEncuentro,
    '#aCupo': a.cupoMaximo ?? '', '#aImagen': a.urlImagen ?? '',
    '#aNivel': a.nivelDificultad, '#aCategoria': a.categoria, '#aEnfoque': a.enfoque
  };
  Object.entries(campos).forEach(([id, v]) => { if (v !== undefined) $(id).value = v; });
  mostrarCamposTipo();
  cargarRecorrido(a.ruta?.coordenadas);
  $('#aDistancia').value = a.distanciaKm ?? ''; // conservar la distancia guardada
}

function prepararEdicion() {
  if (editando || !idEdicion || !state.actividadesCargadas || !state.sesionLista) return;
  const a = buscar(idEdicion);
  if (!a || a.creadorId !== uid() || a.estado !== ESTADOS.PUBLICADA || a.finalizada()) {
    toast('Solo puedes editar tus actividades publicadas que aún no se realizan.');
    irA('perfil');
    return;
  }
  editando = a;
  document.title = `Editar ${a.nombre} | TRAZA`;
  $('#crearTitulo').textContent = 'Edita tu actividad';
  $('#editNombre').textContent = a.nombre;
  $('#editBanner').hidden = false;
  $('#aTipo').disabled = true; // El tipo lo fijó la fábrica al crear la actividad
  $('#btnPublicar').textContent = 'Guardar cambios';
  llenarFormulario(a);
}

/* ---------- Guardar ---------- */

async function guardar(e) {
  e.preventDefault();
  const { tipo, datos } = leerFormulario();
  const btn = $('#btnPublicar');
  $('#err').textContent = '';
  btn.disabled = true;
  try {
    let id;
    if (editando) {
      const actual = buscar(editando.idActividad) || editando; // versión más reciente
      const cambios = await traza.editarActividad(actual, datos, state.usuario);
      const avisados = actual.participantes.filter((p) => p !== uid()).length;
      toast(cambios.length && avisados ? `Cambios guardados. Se avisó a ${avisados} inscrito(s).` : 'Cambios guardados.');
      id = actual.idActividad;
    } else {
      id = (await traza.publicarActividad(tipo, datos, state.usuario)).idActividad;
    }
    irA('actividad', { id });
  } catch (error) {
    $('#err').textContent = mensajeError(error);
    btn.disabled = false;
  }
}

/* ---------- Inicio ---------- */

$('#aTipo').innerHTML = opcionesTipo();
$('#aNivel').innerHTML = opciones(NIVELES_DIFICULTAD);
$('#aEnfoque').innerHTML = opciones(ENFOQUES_ENTRENAMIENTO);
$('#aFecha').min = hoyISO();
if (parametro('ciudad')) $('#aCiudad').value = parametro('ciudad');
mostrarCamposTipo();

$('#aTipo').addEventListener('change', mostrarCamposTipo);
form.addEventListener('submit', guardar);
$('#btnDescartar').addEventListener('click', () => {
  form.reset();
  limpiarRecorrido();
  mostrarCamposTipo();
});

iniciarMapa({ trazado: true });
// Con un recorrido trazado, la distancia se calcula sola
alCambiarRecorrido((km) => { $('#aDistancia').value = km.toFixed(2); });

iniciarPagina({ pagina: 'crear', requiere: 'sesion', render: prepararEdicion });
