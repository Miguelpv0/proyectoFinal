import * as traza from '../api/traza.js';
import { toast, ejecutar, mensajeError } from '../utils/utilidades.js';
import { state, buscar, uid } from './estado.js';
import { requireAuth } from './sesion.js';

const accionesActividad = {
  inscribir: (a) => requireAuth(
    () => ejecutar(() => traza.inscribir(a, state.usuario), `¡Te inscribiste en "${a.nombre}"!`),
    `Inicia sesión para inscribirte en "${a.nombre}".`
  ),

  retirar: (a) => {
    if (!confirm(`¿Seguro que quieres retirarte de "${a.nombre}"?`)) return;
    ejecutar(() => traza.retirar(a, state.usuario), `Te retiraste de "${a.nombre}".`);
  },

  cancelar: (a) => {
    const n = a.participantes.filter((p) => p !== uid()).length;
    const aviso = n ? ` Se avisará a ${n} inscrito(s).` : '';
    if (!confirm(`¿Cancelar "${a.nombre}"?${aviso} Esta acción no se puede deshacer.`)) return;
    ejecutar(() => traza.cancelarActividad(a, state.usuario), 'La actividad quedó cancelada.');
  },

  reportar: (a) => requireAuth(() => {
    const motivo = prompt(`¿Por qué reportas "${a.nombre}"?`);
    if (motivo === null) return;
    ejecutar(() => traza.reportarActividad(a, state.usuario, motivo), 'Gracias. El administrador revisará el reporte.');
  }, 'Inicia sesión para reportar una publicación.')
};

const accionesRegistro = {};

export function registrarAcciones({ actividad = {}, registro = {} } = {}) {
  Object.assign(accionesActividad, actividad);
  Object.assign(accionesRegistro, registro);
}

function alHacerClic(e) {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const { act, id } = el.dataset;

  if (accionesRegistro[act]) {
    accionesRegistro[act](id, el);
    return;
  }
  const accion = accionesActividad[act];
  if (!accion) return;
  const a = buscar(id);
  if (!a) {
    toast('La actividad ya no está disponible.');
    return;
  }
  accion(a, el);
}

export async function cargarDemostracion(boton) {
  if (!confirm('Se guardarán en la base de datos actividades de ejemplo y las rutas de la versión anterior, a tu nombre. ¿Continuar?')) return;
  if (boton) boton.disabled = true;
  try {
    const r = await traza.cargarDatosDemostracion(state.usuario, state.actividades);
    toast(r.ejemplos + r.rutas
      ? `Listo: se guardaron ${r.ejemplos} actividades de ejemplo y ${r.rutas} rutas anteriores.`
      : 'Los datos de demostración ya estaban guardados.');
  } catch (error) {
    console.error(error);
    toast(mensajeError(error));
  } finally {
    if (boton) boton.disabled = false;
  }
}

export function iniciarAcciones() {
  document.addEventListener('click', alHacerClic);
}
