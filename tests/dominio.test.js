/* Pruebas del dominio y de los patrones de diseño (sin Firebase).
   Ejecutar con:  npm test */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  obtenerCreador, actividadDesdeDocumento, CarreraRecreativa, CompetenciaOficial, EntrenamientoGrupal, Actividad
} from '../src/patterns/factoryActividad.js';
import { AdaptadorTiempo, TiempoIngresadoCorredor, RegistroTiempo } from '../src/patterns/adaptadorTiempo.js';
import { Usuario, UsuarioRegistrado, Administrador, usuarioDesdePerfil } from '../src/models/usuarios.js';
import { Inscripcion } from '../src/models/inscripcion.js';
import { RutaMapa } from '../src/models/rutaMapa.js';

const enDias = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const datosBase = {
  nombre: '10K Florencia', ciudad: 'Florencia', fecha: enDias(5), hora: '07:00',
  puntoEncuentro: 'Parque Santander', distanciaKm: '10'
};
const competencia = (extra = {}) =>
  obtenerCreador('competencia').publicarActividad({ ...datosBase, cupoMaximo: 2, categoria: 'Abierta', ...extra });

describe('Factory Method', () => {
  test('cada fábrica crea su tipo concreto', () => {
    assert.ok(obtenerCreador('recreativa').crearActividad(datosBase) instanceof CarreraRecreativa);
    assert.ok(obtenerCreador('competencia').crearActividad(datosBase) instanceof CompetenciaOficial);
    assert.ok(obtenerCreador('entrenamiento').crearActividad(datosBase) instanceof EntrenamientoGrupal);
  });

  test('Actividad es abstracta', () => {
    assert.throws(() => new Actividad(datosBase), /abstracta/);
  });

  test('tipo desconocido es rechazado', () => {
    assert.throws(() => obtenerCreador('maraton'), /desconocido/);
  });

  test('publicarActividad valida las reglas comunes y las del tipo', () => {
    assert.throws(() => obtenerCreador('competencia').publicarActividad(datosBase), /cupo/);
    assert.throws(() => obtenerCreador('recreativa').publicarActividad({ ...datosBase, fecha: '2020-01-01' }), /posteriores/);
    assert.equal(competencia().estado, 'publicada');
  });

  test('reconstruye una actividad guardada, con su recorrido', () => {
    const ruta = new RutaMapa([[1.61, -75.6], [1.62, -75.61]]);
    const a = actividadDesdeDocumento('abc', { ...competencia().aDocumento(), ruta: ruta.aDocumento() });
    assert.ok(a instanceof CompetenciaOficial);
    assert.equal(a.idActividad, 'abc');
    assert.ok(a.ruta.distanciaCalculada > 0);
  });
});

describe('Observer', () => {
  const conInscritos = () => {
    const a = competencia();
    const recibidos = [];
    const canal = { entregar: (id, mensaje) => recibidos.push({ id, mensaje }) };
    a.participantes = ['u1', 'u2'];
    a.participantes.forEach((id) => a.agregarObservador(new UsuarioRegistrado({ idUsuario: id }, canal)));
    return { a, recibidos };
  };

  test('un cambio no relevante no notifica', () => {
    const { a, recibidos } = conInscritos();
    assert.deepEqual(a.editarActividad({ descripcion: 'Nueva descripción' }), []);
    assert.equal(recibidos.length, 0);
  });

  test('un cambio relevante notifica a cada inscrito', () => {
    const { a, recibidos } = conInscritos();
    a.editarActividad({ hora: '08:00', puntoEncuentro: 'Estadio' });
    assert.deepEqual(recibidos.map((r) => r.id), ['u1', 'u2']);
    assert.match(recibidos[0].mensaje, /hora, punto de encuentro/);
  });

  test('la cancelación notifica y no se repite', () => {
    const { a, recibidos } = conInscritos();
    a.cancelarActividad();
    assert.equal(a.estado, 'cancelada');
    assert.match(recibidos[0].mensaje, /cancelada/);
    assert.throws(() => a.cancelarActividad());
  });

  test('el administrador suspende y avisa', () => {
    const { a, recibidos } = conInscritos();
    const admin = new Administrador({ idUsuario: 'adm' });
    assert.equal(admin.supervisarPublicacion(a, false), 'suspendida');
    assert.match(recibidos[0].mensaje, /suspendida/);
  });

  test('solo se aceptan observadores con actualizar()', () => {
    assert.throws(() => competencia().agregarObservador({}), /actualizar/);
  });
});

describe('Adapter', () => {
  const segundos = (texto) => new AdaptadorTiempo(new TiempoIngresadoCorredor(texto)).obtenerSegundos();

  test('convierte los formatos admitidos a segundos', () => {
    assert.equal(segundos('1:05:30'), 3930);
    assert.equal(segundos('45:10'), 2710);
    assert.equal(segundos('45m 10s'), 2710);
    assert.equal(segundos('1h 5m'), 3900);
    assert.equal(segundos('50 min'), 3000);
  });

  test('rechaza formatos no válidos', () => {
    for (const malo of ['', 'abc', '45:70', '0:00', '5']) assert.throws(() => segundos(malo), undefined, malo);
  });

  test('RegistroTiempo calcula el ritmo promedio', () => {
    const r = new RegistroTiempo().registrarMarca(new AdaptadorTiempo(new TiempoIngresadoCorredor('55:00')), 10);
    assert.equal(r.tiempoTotal, 3300);
    assert.equal(RegistroTiempo.formatearRitmo(r.ritmoPromedio), '5:30 min/km');
  });

  test('la clasificación ordena y excluye retirados y tiempos pendientes', () => {
    const c = RegistroTiempo.generarClasificacion([
      { usuarioId: 'a', activa: true, tiempoSegundos: 3000 },
      { usuarioId: 'b', activa: true, tiempoSegundos: 2500 },
      { usuarioId: 'c', activa: true, tiempoSegundos: null },
      { usuarioId: 'd', activa: false, tiempoSegundos: 100 }
    ]);
    assert.deepEqual(c.map((x) => [x.usuarioId, x.posicionGeneral]), [['b', 1], ['a', 2]]);
  });
});

describe('Inscripción', () => {
  test('respeta el cupo y permite retirarse antes de empezar', () => {
    const a = competencia({ cupoMaximo: 1 });
    const ins = new Inscripcion({ actividadId: 'x', usuarioId: 'u1' });
    ins.confirmarInscripcion(a);
    a.participantes.push('u1');
    assert.throws(() => new Inscripcion({ actividadId: 'x', usuarioId: 'u2' }).confirmarInscripcion(a), /cupos/);
    assert.throws(() => ins.confirmarInscripcion(a), /activa/);
    ins.cancelarInscripcion(a);
    assert.equal(ins.activa, false);
  });

  test('el tiempo solo se registra cuando la actividad terminó', () => {
    const a = competencia();
    const ins = new Inscripcion({ actividadId: 'x', usuarioId: 'u1', activa: true });
    assert.equal(ins.puedeRegistrarTiempo(a), false);
    a.fecha = enDias(-1);
    assert.equal(ins.puedeRegistrarTiempo(a), true);
  });
});

describe('Usuarios', () => {
  test('la búsqueda ignora tildes y oculta canceladas', () => {
    const bogota = obtenerCreador('recreativa').crearActividad({ ...datosBase, ciudad: 'Bogotá' });
    const cancelada = competencia();
    cancelada.cancelarActividad();
    const lista = [bogota, cancelada, competencia()];
    assert.equal(Usuario.buscarCarreras(lista, 'bogota').length, 1);
    assert.equal(Usuario.buscarCarreras(lista, 'florencia').length, 1);
  });

  test('crea el tipo de usuario según el rol del perfil', () => {
    assert.ok(usuarioDesdePerfil('a', { rol: 'administrador' }) instanceof Administrador);
    assert.ok(usuarioDesdePerfil('b', { rol: 'usuario' }) instanceof UsuarioRegistrado);
    assert.equal(usuarioDesdePerfil('c', { name: 'Perfil antiguo' }).nombre, 'Perfil antiguo');
  });

  test('el administrador no puede suspender su propia cuenta', () => {
    const admin = new Administrador({ idUsuario: 'adm' });
    assert.throws(() => admin.supervisarUsuario('adm', 'suspendido'));
    assert.equal(admin.supervisarUsuario('otro', 'suspendido'), 'suspendido');
  });
});
