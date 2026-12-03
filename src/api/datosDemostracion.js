/* ============================================================================
   DATOS DE DEMOSTRACIÓN — Florencia, Caquetá
   Actividades con lugares reales de Florencia para mostrar el sistema en clase.
   Los recorridos son aproximados (trazados a mano): se pueden ajustar editando
   la actividad y volviendo a trazar la ruta en el mapa.

   Lo usan:
   - la web (botón "Cargar datos de demostración"): solo actividades próximas;
   - scripts/admin.mjs: además agrega inscritos y carreras ya terminadas con
     tiempos, para que se vean la clasificación y el historial.
   No depende de Firebase ni del navegador.
   ============================================================================ */

import { RutaMapa } from '../models/rutaMapa.js';

/** Fecha AAAA-MM-DD a n días de hoy (negativo = en el pasado). */
export function enDias(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

/* Recorridos aproximados [lat, lng] */
export const RECORRIDOS = {
  malecon: [[1.6178, -75.6112], [1.6163, -75.6090], [1.6147, -75.6070], [1.6131, -75.6052],
    [1.6114, -75.6033], [1.6098, -75.6012], [1.6085, -75.5990]],
  diezK: [[1.6144, -75.6062], [1.6192, -75.6058], [1.6241, -75.6091], [1.6276, -75.6150],
    [1.6262, -75.6221], [1.6214, -75.6268], [1.6152, -75.6263], [1.6098, -75.6219],
    [1.6066, -75.6156], [1.6079, -75.6094], [1.6144, -75.6062]],
  estadio: [[1.6092, -75.6148], [1.6104, -75.6131], [1.6091, -75.6113], [1.6077, -75.6129], [1.6092, -75.6148]],
  aeropuerto: [[1.6144, -75.6062], [1.6098, -75.6001], [1.6046, -75.5932], [1.5991, -75.5851],
    [1.5948, -75.5762], [1.5906, -75.5668]],
  cuestas: [[1.6213, -75.6045], [1.6236, -75.6020], [1.6262, -75.5998], [1.6283, -75.5974]],
  universidad: [[1.6205, -75.6043], [1.6221, -75.6031], [1.6238, -75.6049], [1.6226, -75.6071],
    [1.6207, -75.6066], [1.6205, -75.6043]],
  circunvalacion: [[1.6168, -75.6175], [1.6215, -75.6150], [1.6262, -75.6105], [1.6290, -75.6045],
    [1.6268, -75.5992], [1.6222, -75.5978]],
  caranho: [[1.6290, -75.6230], [1.6345, -75.6268], [1.6402, -75.6301], [1.6455, -75.6350],
    [1.6498, -75.6412], [1.6540, -75.6470]],
  centro: [[1.6144, -75.6062], [1.6160, -75.6045], [1.6176, -75.6062], [1.6160, -75.6079],
    [1.6144, -75.6062]],
  malocas: [[1.6144, -75.6062], [1.6110, -75.6020], [1.6062, -75.5975], [1.6010, -75.5935],
    [1.5960, -75.5900]]
};

/** Si la actividad tiene recorrido, la distancia sale del mapa. */
export function conRecorrido({ recorrido, ...datos }) {
  if (!recorrido) return datos;
  const ruta = new RutaMapa(RECORRIDOS[recorrido]);
  return { ...datos, ruta, distanciaKm: ruta.distanciaCalculada };
}

const FLORENCIA = { ciudad: 'Florencia', pais: 'Colombia' };

/** Actividades próximas: [tipo, datos, inscritosDeEjemplo] */
export const EJEMPLOS = [
  ['recreativa', {
    ...FLORENCIA, nombre: 'Trote por el malecón del río Hacha',
    descripcion: 'Recorrido suave junto al río Hacha para empezar la semana.',
    fecha: enDias(3), hora: '06:00', puntoEncuentro: 'Parque Santander',
    nivelDificultad: 'Principiante', cupoMaximo: 40, recorrido: 'malecon'
  }, 18],
  ['competencia', {
    ...FLORENCIA, nombre: 'Circuito 7K Ciudad de Florencia',
    descripcion: 'Carrera con cronometraje y clasificación general por las calles del centro.',
    fecha: enDias(12), hora: '07:00', puntoEncuentro: 'Estadio Alberto Buitrago Hurtado',
    categoria: 'Abierta', cupoMaximo: 150, recorrido: 'diezK'
  }, 42],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Series en la pista del estadio',
    descripcion: 'Trabajo de velocidad por grupos de ritmo.',
    fecha: enDias(2), hora: '17:30', puntoEncuentro: 'Entrada principal del Estadio Alberto Buitrago Hurtado',
    enfoque: 'Velocidad', cupoMaximo: 25, recorrido: 'estadio'
  }, 11],
  ['recreativa', {
    ...FLORENCIA, nombre: 'Rodaje hacia el aeropuerto Gustavo Artunduaga',
    descripcion: 'Rodaje largo a ritmo conversacional por la vía al aeropuerto.',
    fecha: enDias(6), hora: '05:45', puntoEncuentro: 'Parque Santander, costado de la Catedral',
    nivelDificultad: 'Intermedio', recorrido: 'aeropuerto'
  }, 9],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Cuestas en el barrio Juan XXIII',
    descripcion: 'Repeticiones en subida para ganar fuerza.',
    fecha: enDias(9), hora: '06:15', puntoEncuentro: 'Polideportivo del barrio Juan XXIII',
    enfoque: 'Cuestas', cupoMaximo: 20, recorrido: 'cuestas'
  }, 7],
  ['competencia', {
    ...FLORENCIA, nombre: 'Media maratón de la Amazonia',
    descripcion: 'La carrera más esperada del año en el Caquetá.',
    fecha: enDias(20), hora: '06:00', puntoEncuentro: 'Parque Santander',
    categoria: 'Élite y recreativa', cupoMaximo: 300, distanciaKm: 21.1
  }, 64],
  ['recreativa', {
    ...FLORENCIA, nombre: 'Trote nocturno Universidad de la Amazonia',
    descripcion: 'Vuelta al campus para estudiantes, docentes y vecinos del barrio Porvenir.',
    fecha: enDias(4), hora: '19:00', puntoEncuentro: 'Universidad de la Amazonia, sede Porvenir',
    nivelDificultad: 'Principiante', cupoMaximo: 60, recorrido: 'universidad'
  }, 27],
  ['competencia', {
    ...FLORENCIA, nombre: 'Carrera 3K por la Avenida Circunvalación',
    descripcion: 'Recorrido rápido y plano, ideal para buscar marca personal.',
    fecha: enDias(15), hora: '06:30', puntoEncuentro: 'Glorieta de la Avenida Circunvalación',
    categoria: 'Abierta', cupoMaximo: 120, recorrido: 'circunvalacion'
  }, 35],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Fondo de montaña hacia El Caraño',
    descripcion: 'Rodaje de fondo con ascenso hacia la reserva El Caraño. Llevar hidratación.',
    fecha: enDias(10), hora: '05:30', puntoEncuentro: 'Salida a Suaza, barrio Los Alpes',
    enfoque: 'Fondo', cupoMaximo: 30, recorrido: 'caranho'
  }, 14],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Técnica de carrera en el Parque Santander',
    descripcion: 'Ejercicios de técnica, cadencia y postura para principiantes.',
    fecha: enDias(1), hora: '17:00', puntoEncuentro: 'Parque Santander, frente a la Catedral Nuestra Señora de Lourdes',
    enfoque: 'Técnica', cupoMaximo: 35, recorrido: 'centro'
  }, 21],
  ['recreativa', {
    ...FLORENCIA, nombre: 'Rodaje al Parque Temático Las Malocas',
    descripcion: 'Recorrido hacia Las Malocas con parada para hidratarse.',
    fecha: enDias(13), hora: '06:00', puntoEncuentro: 'Parque Santander',
    nivelDificultad: 'Intermedio', cupoMaximo: 50, recorrido: 'malocas'
  }, 16],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Series en la ciclovía de Bogotá',
    ciudad: 'Bogotá', descripcion: 'Trabajo de velocidad por grupos de ritmo.',
    fecha: enDias(4), hora: '07:30', puntoEncuentro: 'Parque El Virrey, Cra. 15',
    enfoque: 'Velocidad', distanciaKm: 6
  }, 5],
  ['recreativa', {
    ...FLORENCIA, nombre: 'Rodaje dominical en Medellín',
    ciudad: 'Medellín', descripcion: 'Rodaje largo a ritmo conversacional.',
    fecha: enDias(8), hora: '06:30', puntoEncuentro: 'Parques del Río',
    nivelDificultad: 'Intermedio', distanciaKm: 12
  }, 8]
];

/** Carreras que ya se realizaron, con los tiempos de los corredores (para la clasificación). */
export const CARRERAS_TERMINADAS = [
  ['competencia', {
    ...FLORENCIA, nombre: 'Carrera Aniversario de Florencia 3K',
    descripcion: 'Edición especial por el aniversario de la ciudad.',
    fecha: enDias(-10), hora: '07:00', puntoEncuentro: 'Parque Santander',
    categoria: 'Abierta', cupoMaximo: 200, recorrido: 'circunvalacion'
  }, ['11:20', '11:58', '12:35', '13:10', '13:52', '14:30', '15:15', '16:02', '16:48', '17:35', '18:40', '20:05']],
  ['entrenamiento', {
    ...FLORENCIA, nombre: 'Test de 1 km en el estadio',
    descripcion: 'Prueba cronometrada de un kilómetro para medir el estado de forma.',
    fecha: enDias(-3), hora: '17:30', puntoEncuentro: 'Estadio Alberto Buitrago Hurtado',
    enfoque: 'Velocidad', cupoMaximo: 25, recorrido: 'estadio'
  }, ['3:55', '4:10', '4:22', '4:31', '4:47', '5:05']],
  ['recreativa', {
    ...FLORENCIA, nombre: 'Trote de integración Uniamazonia',
    descripcion: 'Actividad de bienestar universitario.',
    fecha: enDias(-17), hora: '16:00', puntoEncuentro: 'Universidad de la Amazonia, sede Porvenir',
    nivelDificultad: 'Principiante', cupoMaximo: 80, recorrido: 'universidad'
  }, ['8:40', '9:12', '9:55', '10:30', '11:05', '11:48', '12:20', '13:45']]
];

/** Corredores ficticios para las inscripciones de ejemplo (80 combinaciones de nombre y apellido). */
const NOMBRES = ['Laura', 'Andrés', 'Valentina', 'Camilo', 'Daniela', 'Santiago', 'Juliana', 'Felipe',
  'Natalia', 'Mateo', 'Sofía', 'Julián', 'Paula', 'Sebastián', 'Mariana', 'Diego'];
const APELLIDOS = ['Gómez', 'Rojas', 'Ortiz', 'Vargas', 'Muñoz'];
// Cada nombre se combina con los 5 apellidos, en distinto orden por vuelta
export const CORREDORES = APELLIDOS.flatMap((_, j) => NOMBRES.map((nombre, i) => ({
  id: `demo-corredor-${String(j * NOMBRES.length + i + 1).padStart(2, '0')}`,
  nombre: `${nombre} ${APELLIDOS[(i + j) % APELLIDOS.length]}`
})));
