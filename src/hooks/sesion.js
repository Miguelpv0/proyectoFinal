import * as traza from '../api/traza.js';
import { toast } from '../utils/utilidades.js';
import { state, notificarCambio } from './estado.js';
import { irA, urlAcceso } from '../routes/rutas.js';

let dejarDeEscucharNotificaciones = null;

function establecerUsuario(usuario) {
  if (state.usuario?.idUsuario === usuario?.idUsuario) {
    state.usuario = usuario;
    return;
  }
  dejarDeEscucharNotificaciones?.();
  dejarDeEscucharNotificaciones = null;
  state.usuario = usuario;
  state.notificaciones = [];

  if (usuario) {
    dejarDeEscucharNotificaciones = traza.escucharNotificaciones(usuario.idUsuario, (lista) => {
      state.notificaciones = lista;
      notificarCambio();
    }, (e) => console.error('No se pudieron leer las notificaciones:', e));
  }
}

export function iniciarSesion({ requiere = null } = {}) {
  traza.escucharSesion(async (fbUser) => {
    let usuario = null;
    if (fbUser) {
      try {
        usuario = await traza.cargarUsuario(fbUser.uid);
      } catch (error) {
        console.error(error);
      }
    }
    establecerUsuario(usuario);
    state.sesionLista = true;

    if (requiere && !usuario) {
      window.location.replace(urlAcceso('Inicia sesión para continuar.'));
      return;
    }
    if (requiere === 'admin' && !usuario.esAdministrador()) {
      irA('inicio');
      return;
    }
    if (usuario?.estaSuspendido()) {
      toast('Tu cuenta está suspendida: puedes consultar, pero no crear actividades ni inscribirte.');
    }
    notificarCambio();
  });
}

export function requireAuth(accion, aviso = 'Inicia sesión para continuar.') {
  if (!state.sesionLista) {
    toast('Cargando tu sesión, intenta de nuevo en un momento.');
    return undefined;
  }
  if (state.usuario) return accion();
  window.location.href = urlAcceso(aviso);
  return undefined;
}

export async function cerrarSesion() {
  await traza.cerrarSesion();
  irA('inicio');
}
