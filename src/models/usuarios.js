/* ============================================================================
   USUARIOS (paquete "Gestión de Usuarios y Administración")
   Usuario (abstracta) ← UsuarioRegistrado, Administrador
   UsuarioRegistrado implementa IObservador (patrón Observer).
   ============================================================================ */

import { ESTADOS } from '../patterns/factoryActividad.js';

export const ROLES = Object.freeze({ USUARIO: 'usuario', ADMINISTRADOR: 'administrador' });
export const ESTADOS_USUARIO = Object.freeze({ ACTIVO: 'activo', SUSPENDIDO: 'suspendido' });

// Quita tildes y mayúsculas para comparar ciudades ("Bogotá" = "bogota")
export const normalizar = (t) => String(t ?? '')
  .normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

export class Usuario {
  constructor({ idUsuario, nombre = '', correo = '', ciudad = '', pais = '', estado = ESTADOS_USUARIO.ACTIVO } = {}) {
    if (new.target === Usuario) throw new Error('Usuario es abstracta.');
    this.idUsuario = idUsuario;
    this.nombre = nombre;
    this.correo = correo;
    this.ciudad = ciudad;
    this.pais = pais;
    this.estado = estado;
  }

  get rol() { return ROLES.USUARIO; }
  esAdministrador() { return false; }
  estaSuspendido() { return this.estado === ESTADOS_USUARIO.SUSPENDIDO; }

  /* La búsqueda y el listado de populares también los usa la persona visitante,
     que aún no tiene cuenta; por eso son estáticos. */

  /** Busca actividades disponibles por ciudad o municipio (RF-06). */
  static buscarCarreras(actividades, filtro = '', tipo = '') {
    const q = normalizar(filtro);
    return Usuario.visibles(actividades).filter((a) =>
      (!q || normalizar(a.ciudad).includes(q)) && (!tipo || a.tipo === tipo));
  }

  /** Actividades ordenadas de mayor a menor número de inscritos. */
  static listarCarrerasPopulares(actividades) {
    return [...Usuario.visibles(actividades)]
      .filter((a) => !a.finalizada())
      .sort((a, b) => b.obtenerTotalInscritos() - a.obtenerTotalInscritos());
  }

  // Las canceladas y las suspendidas dejan de mostrarse como disponibles
  static visibles(actividades) {
    return actividades.filter((a) => a.estado === ESTADOS.PUBLICADA);
  }
}

export class UsuarioRegistrado extends Usuario {
  /**
   * @param {object} datos
   * @param {{ entregar(idUsuario: string, mensaje: string): void } | null} canal
   *        Mecanismo de entrega de avisos (Observer). En TRAZA guarda la
   *        notificación en Firestore.
   */
  constructor(datos = {}, canal = null) {
    super(datos);
    this.historialParticipacion = [];
    this.canal = canal;
  }

  consultarPerfil() {
    return this;
  }

  /** IObservador: recibe el aviso de una actividad en la que está inscrito. */
  actualizar(mensaje) {
    if (this.canal) this.canal.entregar(this.idUsuario, mensaje);
  }
}

export class Administrador extends Usuario {
  constructor(datos = {}) {
    super(datos);
    this.nivelAcceso = datos.nivelAcceso || 'total';
  }

  get rol() { return ROLES.ADMINISTRADOR; }
  esAdministrador() { return true; }

  /**
   * Supervisa una publicación: aprobar = true la deja publicada,
   * aprobar = false la suspende. Avisa a los inscritos (Observer).
   * @returns {string} el nuevo estado
   */
  supervisarPublicacion(actividad, aprobar) {
    if (actividad.estado === ESTADOS.CANCELADA) {
      throw new Error('La actividad fue cancelada por su organizador.');
    }
    const nuevo = aprobar ? ESTADOS.PUBLICADA : ESTADOS.SUSPENDIDA;
    if (actividad.estado !== nuevo) {
      actividad.estado = nuevo;
      actividad.notificarObservadores(aprobar ? 'restablecida' : 'suspendida');
    }
    return nuevo;
  }

  /** Valida el cambio de estado (activo / suspendido) de una cuenta. */
  supervisarUsuario(idUsuario, estado) {
    if (idUsuario === this.idUsuario) throw new Error('No puedes cambiar el estado de tu propia cuenta.');
    if (!Object.values(ESTADOS_USUARIO).includes(estado)) throw new Error('Estado de usuario no válido.');
    return estado;
  }
}

/** Crea el usuario de la sesión según el rol guardado en su perfil. */
export function usuarioDesdePerfil(uid, p) {
  const datos = {
    idUsuario: uid,
    // name/city/country: perfiles creados con la versión anterior
    nombre: p.nombre ?? p.name ?? '',
    correo: p.correo ?? p.email ?? '',
    ciudad: p.ciudad ?? p.city ?? '',
    pais: p.pais ?? p.country ?? '',
    estado: p.estado ?? ESTADOS_USUARIO.ACTIVO
  };
  return p.rol === ROLES.ADMINISTRADOR ? new Administrador(datos) : new UsuarioRegistrado(datos);
}
