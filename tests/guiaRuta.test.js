// Pruebas de la guía paso a paso (src/models/guiaRuta.js)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { GuiaRuta, anguloGiro, tipoGiro, formatearDistancia, frase, rumbo } from '../src/models/guiaRuta.js';

// Ruta en "L": 0.002° al norte (≈220 m) y luego 0.002° al este (≈220 m) → giro a la derecha
const L = [[1.6100, -75.6100], [1.6120, -75.6100], [1.6120, -75.6080]];

describe('Guía de ruta', () => {
  test('rumbos y giros', () => {
    assert.ok(Math.abs(rumbo(L[0], L[1]) - 0) < 1);
    assert.ok(Math.abs(rumbo(L[1], L[2]) - 90) < 1);
    assert.equal(anguloGiro(0, 90), 90);
    assert.equal(anguloGiro(10, 350), -20);
    assert.equal(tipoGiro(90).tipo, 'derecha');
    assert.equal(tipoGiro(-40).tipo, 'leve-izquierda');
    assert.equal(tipoGiro(10).tipo, 'recto');
    assert.equal(tipoGiro(170).tipo, 'vuelta');
  });

  test('detecta la maniobra y la distancia total', () => {
    const g = new GuiaRuta(L);
    assert.equal(g.maniobras.length, 1);
    assert.equal(g.maniobras[0].tipo, 'derecha');
    assert.ok(g.total > 430 && g.total < 460);
  });

  test('indica la siguiente maniobra según la posición', () => {
    const g = new GuiaRuta(L);
    const p = g.progreso(g.puntoEnDistancia(100));
    assert.ok(Math.abs(p.recorrido - 100) < 1);
    assert.equal(p.siguiente.tipo, 'derecha');
    assert.ok(Math.abs(p.siguiente.distancia - (g.maniobras[0].distancia - 100)) < 1);
    assert.equal(frase(p.siguiente).startsWith('En 1'), true);
  });

  test('después del giro anuncia la meta y detecta la llegada', () => {
    const g = new GuiaRuta(L);
    const casi = g.progreso(g.puntoEnDistancia(g.total - 10), g.total - 15);
    assert.equal(casi.siguiente.tipo, 'meta');
    assert.equal(casi.llegada, true);
  });

  test('detecta el desvío', () => {
    const g = new GuiaRuta(L);
    const lejos = g.progreso([1.6110, -75.6090], 50); // ≈110 m al este de la línea
    assert.equal(lejos.fueraDeRuta, true);
    assert.equal(lejos.siguiente.tipo, 'desvio');
  });

  test('formato de distancias', () => {
    assert.equal(formatearDistancia(34), '30 m');
    assert.equal(formatearDistancia(380), '400 m');
    assert.equal(formatearDistancia(1530), '1,5 km');
  });
});
