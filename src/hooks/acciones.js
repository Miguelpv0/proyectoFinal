/* ============================================================================
   ACCIONES DE LOS BOTONES
   Un solo manejador atiende todos los botones con data-act (delegación de
   eventos), así funcionan también los que se crean al volver a dibujar.
   Las acciones comunes sobre una actividad están aquí; cada página puede
   registrar las suyas con registrarAcciones().
   ============================================================================ */

import * as traza from '../api/traza.js';
import { toast, ejecutar, mensajeError } from '../utils/utilidades.js';
import { state, buscar, uid } from './estado.js';
import { requireAuth } from './sesion.js';

/** Acciones que reciben la actividad del botón (data-id = idActividad). */
const accionesActividad = {
  // RF-07
  inscribir: (a) => requireAuth(
    () => ejecutar(() => traza.inscribir(a, state.usuario), `¡Te inscribiste en "${a.nombre}"!`),
    `Inicia sesión para inscribirte en "${a.nombre}".`
  ),

  // RF-08
  retirar: (a) => {
    if (!confirm(`¿Seguro que quieres retirarte de "${a.nombre}"?`)) return;
    ejecutar(() => traza.retirar(a, state.usuario), `Te retiraste de "${a.nombre}".`);
  },

  // RF-05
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

/** Acciones que reciben el id del botón tal cual (notificación, reporte, usuario...). */
const accionesRegistro = {};

/**
 * Agrega acciones propias de una página.
 * @param {{ actividad?: object, registro?: object }} acciones
 */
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

/**
 * Guarda en la base de datos las actividades de ejemplo y las rutas de la
 * versión anterior, a nombre del usuario de la sesión. No repite lo que ya existe.
 */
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
