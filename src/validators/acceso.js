/* ============================================================================
   VALIDACIONES DEL ACCESO (registro e inicio de sesión)
   ============================================================================ */

/** Reglas de la contraseña: cada una se marca en la lista del formulario. */
export const REGLAS_CONTRASENA = [
  { id: 'ruleLength', texto: 'Mínimo 8 caracteres', cumple: (p) => p.length >= 8 },
  { id: 'ruleUpper', texto: 'Al menos una letra mayúscula', cumple: (p) => /[A-Z]/.test(p) },
  { id: 'ruleNumber', texto: 'Al menos un número', cumple: (p) => /\d/.test(p) },
  { id: 'ruleSpecial', texto: 'Al menos un carácter especial (@$!%*?&#/._-)', cumple: (p) => /[@$!%*?&#/._-]/.test(p) }
];

export const reglasContrasena = (contrasena) =>
  REGLAS_CONTRASENA.map((r) => ({ ...r, ok: r.cumple(String(contrasena ?? '')) }));

export const contrasenaValida = (contrasena) => reglasContrasena(contrasena).every((r) => r.ok);

/** Valida los datos del formulario de registro. Devuelve la lista de errores. */
export function validarRegistro({ nombre, correo, ciudad, pais, contrasena, confirmacion }) {
  const e = [];
  if (String(nombre ?? '').trim().length < 3) e.push('Escribe tu nombre (mínimo 3 caracteres).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(correo ?? '').trim())) e.push('Escribe un correo válido.');
  if (!String(ciudad ?? '').trim()) e.push('Indica tu ciudad o municipio.');
  if (!String(pais ?? '').trim()) e.push('Indica tu país.');
  if (!contrasenaValida(contrasena)) e.push('La contraseña no cumple todas las reglas.');
  if (contrasena !== confirmacion) e.push('Las contraseñas no coinciden.');
  return e;
}

/**
 * Límite de intentos de inicio de sesión: máximo 5 por minuto.
 * Devuelve una función que responde true si aún se permite un intento.
 */
export function crearLimiteIntentos(maximo = 5, ventanaMs = 60_000) {
  let intentos = [];
  return (ahora = Date.now()) => {
    intentos = intentos.filter((t) => ahora - t < ventanaMs);
    if (intentos.length >= maximo) return false;
    intentos.push(ahora);
    return true;
  };
}
