const RAD = Math.PI / 180;
const M_POR_GRADO_LAT = 110540;
const M_POR_GRADO_LNG = 111320;

export function rumbo(a, b) {
  const y = Math.sin((b[1] - a[1]) * RAD) * Math.cos(b[0] * RAD);
  const x = Math.cos(a[0] * RAD) * Math.sin(b[0] * RAD) -
    Math.sin(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.cos((b[1] - a[1]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

export function anguloGiro(rumboAnterior, rumboSiguiente) {
  return ((rumboSiguiente - rumboAnterior + 540) % 360) - 180;
}

export function tipoGiro(angulo) {
  const abs = Math.abs(angulo);
  const lado = angulo > 0 ? 'derecha' : 'izquierda';
  if (abs < 25) return { tipo: 'recto', texto: 'sigue recto' };
  if (abs < 60) return { tipo: `leve-${lado}`, texto: `gira levemente a la ${lado}` };
  if (abs < 150) return { tipo: lado, texto: `gira a la ${lado}` };
  return { tipo: 'vuelta', texto: 'da la vuelta' };
}

export function formatearDistancia(metros) {
  if (!Number.isFinite(metros)) return '—';
  if (metros >= 1000) return `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
  const paso = metros < 100 ? 10 : 50;
  return `${Math.max(paso, Math.round(metros / paso) * paso)} m`;
}

export class GuiaRuta {
  constructor(coordenadas, { toleranciaM = 40, llegadaM = 25 } = {}) {
    if (!Array.isArray(coordenadas) || coordenadas.length < 2) {
      throw new Error('La ruta necesita al menos dos puntos.');
    }
    this.puntos = coordenadas.map(([lat, lng]) => [Number(lat), Number(lng)]);
    this.toleranciaM = toleranciaM;
    this.llegadaM = llegadaM;

    this.origen = this.puntos[0];
    this.cosLat = Math.cos(this.origen[0] * RAD);

    this.acumulado = [0];
    for (let i = 1; i < this.puntos.length; i++) {
      this.acumulado.push(this.acumulado[i - 1] + this.metrosEntre(this.puntos[i - 1], this.puntos[i]));
    }
    this.total = this.acumulado[this.acumulado.length - 1];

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

  puntoEnDistancia(distancia) {
    const d = Math.min(Math.max(distancia, 0), this.total);
    let i = 1;
    while (i < this.acumulado.length - 1 && this.acumulado[i] < d) i++;
    const tramo = this.acumulado[i] - this.acumulado[i - 1] || 1;
    const t = (d - this.acumulado[i - 1]) / tramo;
    const [a, b] = [this.puntos[i - 1], this.puntos[i]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  puntosHasta(distancia) {
    const hechos = this.puntos.filter((_, i) => this.acumulado[i] < distancia);
    return [...hechos, this.puntoEnDistancia(distancia)];
  }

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

export function frase(indicacion) {
  if (indicacion.distancia === null) return indicacion.texto;
  const texto = indicacion.texto.charAt(0).toLowerCase() + indicacion.texto.slice(1);
  if (indicacion.distancia <= 15) return texto.charAt(0).toUpperCase() + texto.slice(1) + ' ahora';
  return `En ${formatearDistancia(indicacion.distancia)}, ${texto}`;
}
