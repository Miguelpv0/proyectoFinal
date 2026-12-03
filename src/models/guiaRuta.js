/* ============================================================================
   GuiaRuta
   Guía paso a paso sobre el recorrido de una actividad (como un navegador GPS):
   ubica la posición del corredor sobre la ruta, calcula cuánto lleva y cuánto
   le falta, detecta si se salió del recorrido y cuál es la siguiente indicación
   ("En 120 m, gira a la derecha").
   No depende del navegador ni de Leaflet: se prueba con npm test.
   ============================================================================ */

const RAD = Math.PI / 180;
const M_POR_GRADO_LAT = 110540;
const M_POR_GRADO_LNG = 111320;

/** Rumbo en grados (0 = norte, 90 = este) para ir de a hacia b. */
export function rumbo(a, b) {
  const y = Math.sin((b[1] - a[1]) * RAD) * Math.cos(b[0] * RAD);
  const x = Math.cos(a[0] * RAD) * Math.sin(b[0] * RAD) -
    Math.sin(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.cos((b[1] - a[1]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

/** Ángulo de giro entre dos rumbos, de -180 a 180 (positivo = a la derecha). */
export function anguloGiro(rumboAnterior, rumboSiguiente) {
  return ((rumboSiguiente - rumboAnterior + 540) % 360) - 180;
}

/** Tipo de maniobra según el ángulo de giro. */
export function tipoGiro(angulo) {
  const abs = Math.abs(angulo);
  const lado = angulo > 0 ? 'derecha' : 'izquierda';
  if (abs < 25) return { tipo: 'recto', texto: 'sigue recto' };
  if (abs < 60) return { tipo: `leve-${lado}`, texto: `gira levemente a la ${lado}` };
  if (abs < 150) return { tipo: lado, texto: `gira a la ${lado}` };
  return { tipo: 'vuelta', texto: 'da la vuelta' };
}

/** 35 → "40 m"; 380 → "400 m"; 1530 → "1,5 km". */
export function formatearDistancia(metros) {
  if (!Number.isFinite(metros)) return '—';
  if (metros >= 1000) return `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
  const paso = metros < 100 ? 10 : 50;
  return `${Math.max(paso, Math.round(metros / paso) * paso)} m`;
}

export class GuiaRuta {
  /**
   * @param {Array<[number, number]>} coordenadas recorrido [lat, lng]
   * @param {{ toleranciaM?: number, llegadaM?: number }} opciones
   *   toleranciaM: a partir de cuántos metros fuera de la línea se considera desvío
   *   llegadaM:    a cuántos metros de la meta se considera que llegó
   */
  constructor(coordenadas, { toleranciaM = 40, llegadaM = 25 } = {}) {
    if (!Array.isArray(coordenadas) || coordenadas.length < 2) {
      throw new Error('La ruta necesita al menos dos puntos.');
    }
    this.puntos = coordenadas.map(([lat, lng]) => [Number(lat), Number(lng)]);
    this.toleranciaM = toleranciaM;
    this.llegadaM = llegadaM;

    // Proyección plana local (suficiente para recorridos de pocos kilómetros)
    this.origen = this.puntos[0];
    this.cosLat = Math.cos(this.origen[0] * RAD);

    // Distancia acumulada (m) hasta cada punto
    this.acumulado = [0];
    for (let i = 1; i < this.puntos.length; i++) {
      this.acumulado.push(this.acumulado[i - 1] + this.metrosEntre(this.puntos[i - 1], this.puntos[i]));
    }
    this.total = this.acumulado[this.acumulado.length - 1];

    // Maniobras: puntos intermedios donde la ruta cambia de dirección
    this.maniobras = [];
    for (let i = 1; i < this.puntos.length - 1; i++) {
      const angulo = anguloGiro(rumbo(this.puntos[i - 1], this.puntos[i]), rumbo(this.puntos[i], this.puntos[i + 1]));
      const giro = tipoGiro(angulo);
      if (giro.tipo !== 'recto') this.maniobras.push({ indice: i, distancia: this.acumulado[i], ...giro });
    }
  }

  plano([lat, lng]) {
    return [(lng - this.origen[1]) * M_POR_GRADO_LNG * this.cosLat, (lat - this.origen[0]) * M_POR_GRADO_LAT];
  }

  metrosEntre(a, b) {
    const [ax, ay] = this.plano(a);
    const [bx, by] = this.plano(b);
    return Math.hypot(bx - ax, by - ay);
  }

  /** Punto [lat, lng] que está a cierta distancia (m) desde la salida. */
  puntoEnDistancia(distancia) {
    const d = Math.min(Math.max(distancia, 0), this.total);
    let i = 1;
    while (i < this.acumulado.length - 1 && this.acumulado[i] < d) i++;
    const tramo = this.acumulado[i] - this.acumulado[i - 1] || 1;
    const t = (d - this.acumulado[i - 1]) / tramo;
    const [a, b] = [this.puntos[i - 1], this.puntos[i]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  /** Puntos del recorrido desde la salida hasta cierta distancia (para pintar el avance). */
  puntosHasta(distancia) {
    const hechos = this.puntos.filter((_, i) => this.acumulado[i] < distancia);
    return [...hechos, this.puntoEnDistancia(distancia)];
  }

  /**
   * Ubica una posición sobre la ruta.
   * @param {[number, number]} posicion [lat, lng] del corredor
   * @param {number} recorridoPrevio metros ya recorridos (evita "saltar hacia atrás"
   *        en rutas circulares, donde la salida y la meta coinciden)
   */
  progreso(posicion, recorridoPrevio = 0) {
    const [px, py] = this.plano(posicion);
    let mejor = null;
    for (let i = 1; i < this.puntos.length; i++) {
      if (this.acumulado[i] < recorridoPrevio - 30) continue;
      const [ax, ay] = this.plano(this.puntos[i - 1]);
      const [bx, by] = this.plano(this.puntos[i]);
      const largo2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
      const t = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / largo2));
      const desvio = Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
      if (!mejor || desvio < mejor.desvio - 0.5) {
        mejor = { desvio, recorrido: this.acumulado[i - 1] + t * Math.sqrt(largo2) };
      }
    }

    const recorrido = Math.max(mejor.recorrido, Math.min(recorridoPrevio, mejor.recorrido + 30));
    const restante = Math.max(0, this.total - recorrido);
    const fueraDeRuta = mejor.desvio > this.toleranciaM;
    // En rutas circulares la meta está junto a la salida: exige haber hecho la mayor parte
    const llegada = restante <= this.llegadaM && recorrido >= this.total * 0.6 && !fueraDeRuta;

    return {
      recorrido,
      restante,
      desvio: mejor.desvio,
      fueraDeRuta,
      llegada,
      siguiente: this.siguienteIndicacion(recorrido, { fueraDeRuta, alInicio: recorrido < 15 })
    };
  }

  siguienteIndicacion(recorrido, { fueraDeRuta = false, alInicio = false } = {}) {
    if (fueraDeRuta) {
      return alInicio
        ? { tipo: 'salida', texto: 'Dirígete a la salida (A)', distancia: null }
        : { tipo: 'desvio', texto: 'Te saliste del recorrido: vuelve a la línea', distancia: null };
    }
    const maniobra = this.maniobras.find((m) => m.distancia > recorrido + 5);
    if (maniobra) {
      return { tipo: maniobra.tipo, texto: maniobra.texto, distancia: maniobra.distancia - recorrido, indice: maniobra.indice };
    }
    return { tipo: 'meta', texto: 'llegarás a la meta (B)', distancia: this.total - recorrido };
  }
}

/** Frase completa de una indicación: "En 120 m, gira a la derecha". */
export function frase(indicacion) {
  if (indicacion.distancia === null) return indicacion.texto;
  const texto = indicacion.texto.charAt(0).toLowerCase() + indicacion.texto.slice(1);
  if (indicacion.distancia <= 15) return texto.charAt(0).toUpperCase() + texto.slice(1) + ' ahora';
  return `En ${formatearDistancia(indicacion.distancia)}, ${texto}`;
}
