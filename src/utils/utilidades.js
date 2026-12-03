/* ============================================================================
   UTILIDADES COMUNES (DOM, almacenamiento local, avisos y errores)
   ============================================================================ */

import { ErrorValidacion } from '../patterns/factoryActividad.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

// Escapa texto antes de insertarlo como HTML (evita inyección de código)
const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ENTIDADES[c]);

// localStorage con respaldo en memoria (modo privado o almacenamiento bloqueado)
const memoria = new Map();
export const store = {
  get(clave, porDefecto = null) {
    try {
      const v = localStorage.getItem(clave);
      return v === null ? porDefecto : v;
    } catch {
      return memoria.has(clave) ? memoria.get(clave) : porDefecto;
    }
  },
  set(clave, valor) {
    try { localStorage.setItem(clave, valor); } catch { memoria.set(clave, valor); }
  }
};

let temporizador;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove('show'), 4000);
}

const ERRORES_FIREBASE = {
  'auth/email-already-in-use': 'Ese correo ya tiene una cuenta. Inicia sesión.',
  'auth/invalid-email': 'El correo no es válido.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/weak-password': 'La contraseña es demasiado débil.',
  'auth/too-many-requests': 'Demasiados intentos. Espera un momento e inténtalo de nuevo.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet.',
  'auth/operation-not-allowed': 'El inicio de sesión con correo no está habilitado en Firebase.',
  'permission-denied': 'No tienes permiso para realizar esta acción.',
  unavailable: 'El servicio no está disponible. Revisa tu conexión.'
};

export function mensajeError(error) {
  if (error instanceof ErrorValidacion) return error.errores.join(' ');
  return ERRORES_FIREBASE[error?.code] || error?.message || 'Ocurrió un error inesperado.';
}

/** Ejecuta una acción asíncrona y muestra el resultado o el error en un aviso. */
export async function ejecutar(accion, mensajeOk) {
  try {
    const r = await accion();
    if (mensajeOk) toast(mensajeOk);
    return r;
  } catch (e) {
    console.error(e);
    toast(mensajeError(e));
    return undefined;
  }
}

// Fecha de hoy en formato AAAA-MM-DD según la hora local
export function hoyISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}
