/* ============================================================================
   Inscripcion (paquete "Inscripciones y Tiempos")
   Une a un UsuarioRegistrado con una Actividad. Puede tener 0..1 RegistroTiempo
   (guardado en los campos tiempoSegundos / ritmoPromedio de la inscripción).
   ============================================================================ */

import { ESTADOS } from '../patterns/factoryActividad.js';

// El documento de una inscripción tiene un ID fijo: así no puede duplicarse
export const idInscripcion = (idActividad, idUsuario) => `${idActividad}_${idUsuario}`;

export class Inscripcion {
  constructor(datos = {}) {
    this.idInscripcion = datos.idInscripcion ?? idInscripcion(datos.actividadId, datos.usuarioId);
    this.actividadId = datos.actividadId;
    this.usuarioId = datos.usuarioId;
    this.usuarioNombre = datos.usuarioNombre ?? '';
    this.fechaInscripcion = datos.fechaInscripcion ?? null;
    this.activa = datos.activa ?? false;
    this.tiempoSegundos = Number.isFinite(datos.tiempoSegundos) ? datos.tiempoSegundos : null;
    this.ritmoPromedio = Number.isFinite(datos.ritmoPromedio) ? datos.ritmoPromedio : null;
  }

  tieneTiempo() {
    return this.tiempoSegundos !== null;
  }

  /** Reglas para inscribirse (RF-07). Lanza un Error con el motivo si no se puede. */
  confirmarInscripcion(actividad) {
    if (actividad.estado !== ESTADOS.PUBLICADA) throw new Error('La actividad no está disponible.');
    if (actividad.finalizada()) throw new Error('La actividad ya se realizó.');
    if (this.activa || actividad.estaInscrito(this.usuarioId)) throw new Error('Ya tienes una inscripción activa.');
    if (!actividad.tieneCupo()) throw new Error('No quedan cupos disponibles.');
    this.activa = true;
    return true;
  }

  /**
   * Reglas para retirarse (RF-08):
   * - se puede antes de que empiece la actividad;
   * - si la actividad fue cancelada o suspendida, siempre se puede;
   * - no se puede si ya registraste un tiempo.
   */
  cancelarInscripcion(actividad) {
    if (!this.activa) throw new Error('No tienes una inscripción activa en esta actividad.');
    if (this.tieneTiempo()) throw new Error('Ya registraste tu tiempo: no puedes retirarte.');
    if (actividad.estado === ESTADOS.PUBLICADA && actividad.finalizada()) {
      throw new Error('La actividad ya comenzó: no puedes retirarte.');
    }
    this.activa = false;
  }

  /** El tiempo solo se registra cuando la actividad terminó (caso de uso "Registrar tiempo"). */
  puedeRegistrarTiempo(actividad) {
    return this.activa && actividad.estado === ESTADOS.PUBLICADA && actividad.finalizada();
  }
}
