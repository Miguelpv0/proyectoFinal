/* ============================================================================
   PATRÓN DE COMPORTAMIENTO: OBSERVER
   ----------------------------------------------------------------------------
   Comunica los cambios relevantes de una actividad (edición o cancelación)
   a los usuarios inscritos.

   - ISujetoActividad: lo implementa Actividad (el sujeto observado).
   - IObservador: lo implementa UsuarioRegistrado (cada participante inscrito).

   La actividad no conoce cómo se entrega el aviso: solo llama a
   actualizar(mensaje) en cada observador. La entrega la decide el observador
   (en TRAZA, guardar una notificación en Firestore).

   JavaScript no tiene interfaces, por eso se definen como clases cuyos métodos
   lanzan error si la clase concreta no los implementa.
   ============================================================================ */

export class IObservador {
  /** @param {string} mensaje */
  actualizar(mensaje) { // eslint-disable-line no-unused-vars
    throw new Error('IObservador.actualizar() debe ser implementado.');
  }
}

export class ISujetoActividad {
  /** @param {IObservador} o */
  agregarObservador(o) { // eslint-disable-line no-unused-vars
    throw new Error('ISujetoActividad.agregarObservador() debe ser implementado.');
  }

  /** @param {IObservador} o */
  eliminarObservador(o) { // eslint-disable-line no-unused-vars
    throw new Error('ISujetoActividad.eliminarObservador() debe ser implementado.');
  }

  /** @param {string} evento */
  notificarObservadores(evento) { // eslint-disable-line no-unused-vars
    throw new Error('ISujetoActividad.notificarObservadores() debe ser implementado.');
  }
}

// Comprueba que un objeto cumple el contrato de IObservador
export const implementaIObservador = (o) => Boolean(o) && typeof o.actualizar === 'function';
