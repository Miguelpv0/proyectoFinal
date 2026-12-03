import { ESTADOS } from '../patterns/factoryActividad.js';

export const ROLES = Object.freeze({ USUARIO: 'usuario', ADMINISTRADOR: 'administrador' });
export const ESTADOS_USUARIO = Object.freeze({ ACTIVO: 'activo', SUSPENDIDO: 'suspendido' });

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

  static buscarCarreras(actividades, filtro = '', tipo = '') {
    const q = normalizar(filtro);
    return Usuario.visibles(actividades).filter((a) =>
      (!q || normalizar(a.ciudad).includes(q)) && (!tipo || a.tipo === tipo));
  }

  static listarCarrerasPopulares(actividades) {
    return [...Usuario.visibles(actividades)]
      .filter((a) => !a.finalizada())
      .sort((a, b) => b.obtenerTotalInscritos() - a.obtenerTotalInscritos());
  }

  static visibles(actividades) {
    return actividades.filter((a) => a.estado === ESTADOS.PUBLICADA);
  }
}

export class UsuarioRegistrado extends Usuario {
  constructor(datos = {}, canal = null) {
    super(datos);
    this.historialParticipacion = [];
    this.canal = canal;
  }

  consultarPerfil() {
    return this;
  }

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

  supervisarUsuario(idUsuario, estado) {
    if (idUsuario === this.idUsuario) throw new Error('No puedes cambiar el estado de tu propia cuenta.');
    if (!Object.values(ESTADOS_USUARIO).includes(estado)) throw new Error('Estado de usuario no válido.');
    return estado;
  }
}

export function usuarioDesdePerfil(uid, p) {
  const datos = {
    idUsuario: uid,
    nombre: p.nombre ?? p.name ?? '',
    correo: p.correo ?? p.email ?? '',
    ciudad: p.ciudad ?? p.city ?? '',
    pais: p.pais ?? p.country ?? '',
    estado: p.estado ?? ESTADOS_USUARIO.ACTIVO
  };
  return p.rol === ROLES.ADMINISTRADOR ? new Administrador(datos) : new UsuarioRegistrado(datos);
}
