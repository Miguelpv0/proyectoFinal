// Pruebas de las validaciones del acceso (src/validators/acceso.js)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { contrasenaValida, reglasContrasena, validarRegistro, crearLimiteIntentos } from '../src/validators/acceso.js';

const registro = {
  nombre: 'Corredora Demo', correo: 'demo@traza.co', ciudad: 'Florencia', pais: 'Colombia',
  contrasena: 'Segura#2026', confirmacion: 'Segura#2026'
};

describe('Validaciones de acceso', () => {
  test('la contraseña exige longitud, mayúscula, número y carácter especial', () => {
    assert.ok(contrasenaValida('Segura#2026'));
    assert.ok(!contrasenaValida('segura#2026'));
    assert.ok(!contrasenaValida('Segura2026'));
    assert.ok(!contrasenaValida('Seg#1'));
    const fallidas = reglasContrasena('abcdefgh').filter((r) => !r.ok).map((r) => r.id);
    assert.deepEqual(fallidas, ['ruleUpper', 'ruleNumber', 'ruleSpecial']);
  });

  test('el registro válido no tiene errores', () => {
    assert.deepEqual(validarRegistro(registro), []);
  });

  test('el registro detecta correo inválido y contraseñas distintas', () => {
    const errores = validarRegistro({ ...registro, correo: 'sin-arroba', confirmacion: 'Otra#2026' });
    assert.equal(errores.length, 2);
  });

  test('permite 5 intentos por minuto', () => {
    const permitir = crearLimiteIntentos(5, 60000);
    for (let i = 0; i < 5; i++) assert.ok(permitir(1000 + i));
    assert.ok(!permitir(2000));
    assert.ok(permitir(61001)); // pasado el minuto se vuelve a permitir
  });
});
