import { store } from '../utils/utilidades.js';

export const EVENTO_TEMA = 'traza:tema';
const CLAVE = 'traza.theme';

export function aplicarTema(nombre, selector) {
  document.documentElement.setAttribute('data-theme', nombre);
  store.set(CLAVE, nombre);
  if (selector) selector.value = nombre;
  document.dispatchEvent(new CustomEvent(EVENTO_TEMA, { detail: nombre }));
}

export function iniciarTema(selector) {
  const actual = store.get(CLAVE, 'naranja');
  if (selector) {
    selector.value = actual;
    selector.addEventListener('change', () => aplicarTema(selector.value, selector));
  }
}
