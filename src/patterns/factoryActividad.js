/* ============================================================================
   PATRÓN CREACIONAL: FACTORY METHOD
   ----------------------------------------------------------------------------
   Crea los distintos tipos de actividades de running:
     - CarreraRecreativa   (CreadorCarreraRecreativa)
     - CompetenciaOficial  (CreadorCompetenciaOficial)
     - EntrenamientoGrupal (CreadorEntrenamientoGrupal)

   Cuando el usuario elige el tipo en el formulario, el sistema le pide la
   actividad a la fábrica de ese tipo (obtenerCreador(tipo)). La fábrica decide
   qué clase concreta se instancia, así la lógica de creación no se repite en la
   interfaz ni en otros módulos.

   Actividad, además, es el sujeto del patrón Observer (ISujetoActividad).
   ============================================================================ */

import { ISujetoActividad, implementaIObservador } from './observer.js';
import { RutaMapa } from '../models/rutaMapa.js';

export const ESTADOS = Object.freeze({
  PUBLICADA: 'publicada',
  CANCELADA: 'cancelada',
  SUSPENDIDA: 'suspendida' // Retirada por el administrador al supervisar publicaciones
});

// Campos que, si cambian, se avisan a los inscritos
const CAMPOS_RELEVANTES = {
  nombre: 'nombre',
  fecha: 'fecha',
  hora: 'hora',
  ciudad: 'ciudad o municipio',
  puntoEncuentro: 'punto de encuentro',
  distanciaKm: 'distancia'
};

export class ErrorValidacion extends Error {
  constructor(errores) {
    super(errores.join(' '));
    this.errores = errores;
  }
}

const texto = (v) => String(v ?? '').trim();
const numeroOpcional = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

/* ==========================================================================
   PRODUCTO ABSTRACTO
   ========================================================================== */
export class Actividad extends ISujetoActividad {
  constructor(datos = {}) {
    super();
    if (new.target === Actividad) {
      throw new Error('Actividad es abstracta: usa una fábrica (CreadorActividad).');
    }
    this.idActividad = datos.idActividad ?? null;
    this.nombre = texto(datos.nombre);
    this.descripcion = texto(datos.descripcion);
    this.pais = texto(datos.pais) || 'Colombia';
    this.ciudad = texto(datos.ciudad);
    this.fecha = texto(datos.fecha);   // AAAA-MM-DD
    this.hora = texto(datos.hora);     // HH:MM
    this.puntoEncuentro = texto(datos.puntoEncuentro);
    this.distanciaKm = numeroOpcional(datos.distanciaKm);
    this.urlImagen = texto(datos.urlImagen) || null;
    this.cupoMaximo = numeroOpcional(datos.cupoMaximo);
    this.estado = datos.estado || ESTADOS.PUBLICADA;
    this.creadorId = datos.creadorId ?? null;
    this.creadorNombre = datos.creadorNombre ?? '';
    this.participantes = Array.isArray(datos.participantes) ? [...datos.participantes] : [];
    this.ruta = datos.ruta instanceof RutaMapa ? datos.ruta : RutaMapa.desdeDocumento(datos.ruta);
    this.creadoEn = datos.creadoEn ?? null;
    // Carrera guardada por la versión anterior de TRAZA (colección "rutas"): se muestra, pero no se modifica
    this.versionAnterior = datos.versionAnterior === true;
    // Id de la ruta de la versión anterior de la que se copió (evita copiarla dos veces)
    this.origenRutaId = datos.origenRutaId ?? null;

    this.observadores = []; // List<IObservador>: no se guarda en la base de datos
  }

  /* ----- Datos que define cada tipo concreto ----- */
  static tipo = '';
  static etiqueta = '';
  get tipo() { return this.constructor.tipo; }
  get etiqueta() { return this.constructor.etiqueta; }

  // Campos propios de cada subclase (los sobrescriben las clases concretas)
  camposEspecificos() { return {}; }
  descripcionEspecifica() { return ''; }
  validarEspecificos() { return []; }

  /* ----- Reglas comunes ----- */
  fechaHora() {
    if (!this.fecha || !this.hora) return null;
    const d = new Date(`${this.fecha}T${this.hora}`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  finalizada(ahora = new Date()) {
    const d = this.fechaHora();
    return Boolean(d) && d <= ahora;
  }

  estaDisponible() {
    return this.estado === ESTADOS.PUBLICADA && !this.finalizada();
  }

  obtenerTotalInscritos() {
    return this.participantes.length;
  }

  tieneCupo() {
    return this.cupoMaximo === null || this.obtenerTotalInscritos() < this.cupoMaximo;
  }

  estaInscrito(idUsuario) {
    return this.participantes.includes(idUsuario);
  }

  validar({ exigirFechaFutura = true } = {}) {
    const e = [];
    if (this.nombre.length < 3) e.push('El nombre debe tener al menos 3 caracteres.');
    if (!this.ciudad) e.push('Indica la ciudad o municipio.');
    if (!this.puntoEncuentro) e.push('Indica el punto de encuentro.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.fecha)) e.push('Indica una fecha válida.');
    if (!/^\d{2}:\d{2}$/.test(this.hora)) e.push('Indica una hora válida.');
    if (exigirFechaFutura && this.fechaHora() && this.finalizada()) {
      e.push('La fecha y hora deben ser posteriores al momento actual.');
    }
    if (!Number.isFinite(this.distanciaKm) || this.distanciaKm <= 0 || this.distanciaKm > 300) {
      e.push('Indica una distancia entre 0.1 y 300 km (o traza la ruta en el mapa).');
    }
    if (this.cupoMaximo !== null && (!Number.isInteger(this.cupoMaximo) || this.cupoMaximo < 1)) {
      e.push('El cupo máximo debe ser un número entero mayor que cero.');
    }
    if (this.cupoMaximo !== null && this.cupoMaximo < this.obtenerTotalInscritos()) {
      e.push(`El cupo no puede ser menor que los ${this.obtenerTotalInscritos()} inscritos actuales.`);
    }
    if (this.urlImagen && !/^https:\/\/\S+$/i.test(this.urlImagen)) {
      e.push('La URL de la imagen debe empezar por https://');
    }
    return [...e, ...this.validarEspecificos()];
  }

  /* ----- Operaciones del diagrama de clases ----- */

  /**
   * Aplica los cambios del creador, valida y avisa a los inscritos si cambió
   * algo relevante. Devuelve la lista de campos relevantes modificados.
   */
  editarActividad(datos) {
    if (this.estado !== ESTADOS.PUBLICADA) {
      throw new ErrorValidacion(['Solo se pueden editar actividades publicadas.']);
    }
    const antes = this.aDocumento();
    const editables = ['nombre', 'descripcion', 'pais', 'ciudad', 'fecha', 'hora', 'puntoEncuentro', 'urlImagen'];
    editables.forEach((k) => { if (k in datos) this[k] = texto(datos[k]) || (k === 'urlImagen' ? null : ''); });
    if ('distanciaKm' in datos) this.distanciaKm = numeroOpcional(datos.distanciaKm);
    if ('cupoMaximo' in datos) this.cupoMaximo = numeroOpcional(datos.cupoMaximo);
    if ('ruta' in datos) this.ruta = datos.ruta;
    this.aplicarEspecificos(datos);

    const errores = this.validar();
    if (errores.length) throw new ErrorValidacion(errores);

    const despues = this.aDocumento();
    const cambios = Object.keys(CAMPOS_RELEVANTES).filter((k) => antes[k] !== despues[k]);
    if (cambios.length) {
      const lista = cambios.map((k) => CAMPOS_RELEVANTES[k]).join(', ');
      this.notificarObservadores(`actualizada|${lista}`);
    }
    return cambios;
  }

  aplicarEspecificos() { /* lo sobrescriben las subclases */ }

  cancelarActividad() {
    if (this.estado !== ESTADOS.PUBLICADA) {
      throw new ErrorValidacion(['La actividad ya no está publicada.']);
    }
    this.estado = ESTADOS.CANCELADA;
    this.notificarObservadores('cancelada');
  }

  /* ----- ISujetoActividad (Observer) ----- */
  agregarObservador(o) {
    if (!implementaIObservador(o)) throw new Error('El observador debe implementar actualizar(mensaje).');
    if (!this.observadores.includes(o)) this.observadores.push(o);
  }

  eliminarObservador(o) {
    this.observadores = this.observadores.filter((x) => x !== o);
  }

  notificarObservadores(evento) {
    const [tipo, detalle] = evento.split('|');
    const mensajes = {
      actualizada: `La actividad "${this.nombre}" fue actualizada (${detalle}). Revisa los nuevos datos.`,
      cancelada: `La actividad "${this.nombre}" del ${this.fecha} fue cancelada por su organizador.`,
      suspendida: `La actividad "${this.nombre}" fue suspendida por la administración de TRAZA.`,
      restablecida: `La actividad "${this.nombre}" vuelve a estar publicada.`
    };
    const mensaje = mensajes[tipo] || `Hay novedades en la actividad "${this.nombre}".`;
    this.observadores.forEach((o) => o.actualizar(mensaje));
  }

  /* ----- Persistencia ----- */
  aDocumento() {
    return {
      tipo: this.tipo,
      nombre: this.nombre,
      descripcion: this.descripcion,
      pais: this.pais,
      ciudad: this.ciudad,
      fecha: this.fecha,
      hora: this.hora,
      puntoEncuentro: this.puntoEncuentro,
      distanciaKm: this.distanciaKm,
      urlImagen: this.urlImagen,
      cupoMaximo: this.cupoMaximo,
      estado: this.estado,
      creadorId: this.creadorId,
      creadorNombre: this.creadorNombre,
      participantes: [...this.participantes],
      ruta: this.ruta ? this.ruta.aDocumento() : null,
      origenRutaId: this.origenRutaId,
      ...this.camposEspecificos()
    };
  }
}

/* ==========================================================================
   PRODUCTOS CONCRETOS
   ========================================================================== */
export const NIVELES_DIFICULTAD = ['Principiante', 'Intermedio', 'Avanzado'];
export const ENFOQUES_ENTRENAMIENTO = ['Fondo', 'Velocidad', 'Técnica', 'Cuestas', 'Recuperación'];

export class CarreraRecreativa extends Actividad {
  static tipo = 'recreativa';
  static etiqueta = 'Carrera recreativa';

  constructor(datos = {}) {
    super(datos);
    this.nivelDificultad = datos.nivelDificultad || 'Principiante';
  }

  aplicarEspecificos(datos) { if ('nivelDificultad' in datos) this.nivelDificultad = datos.nivelDificultad; }
  camposEspecificos() { return { nivelDificultad: this.nivelDificultad }; }
  descripcionEspecifica() { return `Nivel: ${this.nivelDificultad}`; }
  validarEspecificos() {
    return NIVELES_DIFICULTAD.includes(this.nivelDificultad) ? [] : ['Selecciona un nivel de dificultad válido.'];
  }
}

export class CompetenciaOficial extends Actividad {
  static tipo = 'competencia';
  static etiqueta = 'Carrera competitiva';

  constructor(datos = {}) {
    super(datos);
    this.categoria = texto(datos.categoria) || 'Abierta';
  }

  aplicarEspecificos(datos) { if ('categoria' in datos) this.categoria = texto(datos.categoria); }
  camposEspecificos() { return { categoria: this.categoria }; }
  descripcionEspecifica() { return `Categoría: ${this.categoria}`; }
  validarEspecificos() {
    const e = [];
    if (!this.categoria) e.push('Indica la categoría de la competencia.');
    // En una competencia el cupo es obligatorio
    if (this.cupoMaximo === null) e.push('Una carrera competitiva debe tener cupo máximo.');
    return e;
  }
}

export class EntrenamientoGrupal extends Actividad {
  static tipo = 'entrenamiento';
  static etiqueta = 'Entrenamiento grupal';

  constructor(datos = {}) {
    super(datos);
    this.enfoque = datos.enfoque || 'Fondo';
  }

  aplicarEspecificos(datos) { if ('enfoque' in datos) this.enfoque = datos.enfoque; }
  camposEspecificos() { return { enfoque: this.enfoque }; }
  descripcionEspecifica() { return `Enfoque: ${this.enfoque}`; }
  validarEspecificos() {
    return ENFOQUES_ENTRENAMIENTO.includes(this.enfoque) ? [] : ['Selecciona un enfoque de entrenamiento válido.'];
  }
}

/* ==========================================================================
   CREADOR ABSTRACTO Y CREADORES CONCRETOS (Factory Method)
   ========================================================================== */
export class CreadorActividad {
  /**
   * Método fábrica: cada subclase decide qué Actividad concreta crea.
   * @returns {Actividad}
   */
  crearActividad(datos) { // eslint-disable-line no-unused-vars
    throw new Error('CreadorActividad.crearActividad() es abstracto.');
  }

  /**
   * Operación común a todos los tipos: crea la actividad con el método fábrica,
   * la valida y la deja lista para publicarse.
   */
  publicarActividad(datos) {
    const actividad = this.crearActividad({ ...datos, estado: ESTADOS.PUBLICADA, participantes: [] });
    const errores = actividad.validar();
    if (errores.length) throw new ErrorValidacion(errores);
    return actividad;
  }
}

export class CreadorCarreraRecreativa extends CreadorActividad {
  crearActividad(datos) { return new CarreraRecreativa(datos); }
}

export class CreadorCompetenciaOficial extends CreadorActividad {
  crearActividad(datos) { return new CompetenciaOficial(datos); }
}

export class CreadorEntrenamientoGrupal extends CreadorActividad {
  crearActividad(datos) { return new EntrenamientoGrupal(datos); }
}

const CREADORES = {
  [CarreraRecreativa.tipo]: new CreadorCarreraRecreativa(),
  [CompetenciaOficial.tipo]: new CreadorCompetenciaOficial(),
  [EntrenamientoGrupal.tipo]: new CreadorEntrenamientoGrupal()
};

export const TIPOS_ACTIVIDAD = [CarreraRecreativa, CompetenciaOficial, EntrenamientoGrupal]
  .map((C) => ({ tipo: C.tipo, etiqueta: C.etiqueta }));

/** Devuelve la fábrica correspondiente al tipo elegido en el formulario. */
export function obtenerCreador(tipo) {
  const creador = CREADORES[tipo];
  if (!creador) throw new ErrorValidacion([`Tipo de actividad desconocido: "${tipo}".`]);
  return creador;
}

/** Reconstruye una actividad guardada en Firestore usando su fábrica. */
export function actividadDesdeDocumento(id, datos) {
  const tipo = CREADORES[datos.tipo] ? datos.tipo : CarreraRecreativa.tipo;
  return obtenerCreador(tipo).crearActividad({ ...datos, idActividad: id });
}
