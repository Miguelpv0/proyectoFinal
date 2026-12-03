/* ============================================================================
   ESTADO COMPARTIDO DE LA PÁGINA
   Guarda el usuario de la sesión, las actividades y las notificaciones.
   Las vistas se suscriben con alCambiar() y se vuelven a pintar con
   notificarCambio() cuando llega algo nuevo de Firebase.
   ============================================================================ */

export const state = {
  sesionLista: false,
  usuario: null,
  actividades: [],
  actividadesCargadas: false,
  notificaciones: []
};

export const buscar = (id) => state.actividades.find((a) => a.idActividad === id);
export const uid = () => state.usuario?.idUsuario;
export const esCreador = (a) => Boolean(uid()) && a.creadorId === uid();
export const estaInscrito = (a) => Boolean(uid()) && a.estaInscrito(uid());

const oyentes = new Set();
export const alCambiar = (fn) => oyentes.add(fn);
export const notificarCambio = () => oyentes.forEach((fn) => fn());
