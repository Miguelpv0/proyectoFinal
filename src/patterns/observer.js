export class IObservador {
  actualizar(mensaje) {
    throw new Error('IObservador.actualizar() debe ser implementado.');
  }
}

export class ISujetoActividad {
  agregarObservador(o) {
    throw new Error('ISujetoActividad.agregarObservador() debe ser implementado.');
  }

  eliminarObservador(o) {
    throw new Error('ISujetoActividad.eliminarObservador() debe ser implementado.');
  }

  notificarObservadores(evento) {
    throw new Error('ISujetoActividad.notificarObservadores() debe ser implementado.');
  }
}

export const implementaIObservador = (o) => Boolean(o) && typeof o.actualizar === 'function';
