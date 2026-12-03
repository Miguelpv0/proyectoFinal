const rad = (d) => (d * Math.PI) / 180;

export const distanciaEntre = (a, b) => {
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export const distanciaTotal = (coordenadas) =>
  coordenadas.reduce((suma, p, i) => (i ? suma + distanciaEntre(coordenadas[i - 1], p) : suma), 0);

export class RutaMapa {
  constructor(coordenadas = []) {
    this.coordenadas = coordenadas.map(([lat, lng]) => [Number(lat), Number(lng)]);
    this.distanciaCalculada = Number(distanciaTotal(this.coordenadas).toFixed(2));
  }

  get puntoInicio() { return this.coordenadas[0] || null; }
  get puntoFin() { return this.coordenadas[this.coordenadas.length - 1] || null; }

  esValida() { return this.coordenadas.length >= 2; }

  aDocumento() {
    return {
      coordenadas: this.coordenadas.map(([lat, lng]) => ({ lat, lng })),
      distanciaCalculada: this.distanciaCalculada
    };
  }

  static desdeDocumento(datos) {
    if (!datos || !Array.isArray(datos.coordenadas) || datos.coordenadas.length < 2) return null;
    return new RutaMapa(datos.coordenadas.map((p) => [p.lat, p.lng]));
  }
}
