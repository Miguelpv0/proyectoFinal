/* ============================================================================
   PATRÓN ESTRUCTURAL: ADAPTER
   ----------------------------------------------------------------------------
   Adapta el tiempo que escribe el corredor al formato que usa el sistema.

   - Cliente:   RegistroTiempo. Solo trabaja con un total en segundos.
   - Objetivo:  FormatoTiempoSistema → obtenerSegundos(): number
   - Adaptado:  TiempoIngresadoCorredor. Guarda el texto tal como lo escribió
                el corredor ("1:05:30", "45:10", "45m 10s", "1h 5m"...).
   - Adaptador: AdaptadorTiempo. Implementa FormatoTiempoSistema y convierte
                el texto del corredor en segundos.

   Así RegistroTiempo almacena, compara y ordena los tiempos con una única
   representación, sin importar cómo los escribió cada corredor.
   ============================================================================ */

/* ---------- Objetivo (interfaz que espera el sistema) ---------- */
export class FormatoTiempoSistema {
  /** @returns {number} tiempo total en segundos */
  obtenerSegundos() {
    throw new Error('FormatoTiempoSistema.obtenerSegundos() debe ser implementado.');
  }
}

/* ---------- Adaptado (formato del corredor, incompatible) ---------- */
export class TiempoIngresadoCorredor {
  /** @param {string} valorIngresado */
  constructor(valorIngresado) {
    this.valorIngresado = String(valorIngresado ?? '').trim();
  }

  obtenerTexto() {
    return this.valorIngresado;
  }
}

/* ---------- Adaptador ---------- */
export class AdaptadorTiempo extends FormatoTiempoSistema {
  /** @param {TiempoIngresadoCorredor} tiempoCorredor */
  constructor(tiempoCorredor) {
    super();
    this.tiempoCorredor = tiempoCorredor;
  }

  obtenerSegundos() {
    const texto = this.tiempoCorredor.obtenerTexto().toLowerCase().replace(/\s+/g, ' ');
    if (!texto) throw new Error('Escribe el tiempo que tardaste.');

    let segundos;
    if (/^\d+(:\d{1,2}){1,2}$/.test(texto)) {
      // Formatos con dos puntos: "mm:ss" o "hh:mm:ss"
      const partes = texto.split(':').map(Number);
      if (partes.slice(1).some((n) => n >= 60)) {
        throw new Error('Los minutos y segundos deben ser menores que 60.');
      }
      segundos = partes.reduce((total, n) => total * 60 + n, 0);
    } else if (/^(\d+\s?h)?\s?(\d+\s?m(in)?)?\s?(\d+\s?s(eg)?)?$/.test(texto)) {
      // Formatos con unidades: "1h 5m 30s", "45m 10s", "45 min"
      const valor = (re) => Number((texto.match(re) || [0, 0])[1]);
      segundos = valor(/(\d+)\s?h/) * 3600 + valor(/(\d+)\s?m/) * 60 + valor(/(\d+)\s?s/);
    } else {
      throw new Error('Formato no válido. Usa hh:mm:ss, mm:ss o "1h 5m 30s".');
    }

    if (!segundos || segundos <= 0) throw new Error('El tiempo debe ser mayor que cero.');
    if (segundos > 24 * 3600) throw new Error('El tiempo no puede superar 24 horas.');
    return segundos;
  }
}

/* ---------- Cliente ---------- */
export class RegistroTiempo {
  constructor({ idTiempo = null, tiempoTotal = null, ritmoPromedio = null, posicionGeneral = null } = {}) {
    this.idTiempo = idTiempo;
    this.tiempoTotal = tiempoTotal;     // segundos
    this.ritmoPromedio = ritmoPromedio; // segundos por km
    this.posicionGeneral = posicionGeneral;
  }

  /**
   * Registra la marca de un corredor. Recibe cualquier objeto con el formato
   * del sistema (FormatoTiempoSistema), normalmente un AdaptadorTiempo.
   * @param {FormatoTiempoSistema} tiempo
   * @param {number} distanciaKm
   */
  registrarMarca(tiempo, distanciaKm) {
    this.tiempoTotal = tiempo.obtenerSegundos();
    this.ritmoPromedio = distanciaKm > 0 ? Math.round(this.tiempoTotal / distanciaKm) : null;
    return this;
  }

  /**
   * Ordena las marcas de una actividad de menor a mayor tiempo y asigna la posición.
   * @param {Array<{tiempoSegundos:number}>} inscripciones
   */
  static generarClasificacion(inscripciones) {
    return inscripciones
      .filter((i) => i.activa && Number.isFinite(i.tiempoSegundos))
      .sort((a, b) => a.tiempoSegundos - b.tiempoSegundos)
      .map((i, idx) => ({ ...i, posicionGeneral: idx + 1 }));
  }

  // 3930 → "1:05:30"; 2710 → "45:10"
  static formatear(segundos) {
    if (!Number.isFinite(segundos)) return '—';
    const h = Math.floor(segundos / 3600);
    const m = Math.floor((segundos % 3600) / 60);
    const s = Math.round(segundos % 60);
    const dos = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${dos(m)}:${dos(s)}` : `${m}:${dos(s)}`;
  }

  // Ritmo en segundos/km → "5:30 min/km"
  static formatearRitmo(segundosPorKm) {
    if (!Number.isFinite(segundosPorKm)) return '—';
    return `${RegistroTiempo.formatear(segundosPorKm)} min/km`;
  }
}
