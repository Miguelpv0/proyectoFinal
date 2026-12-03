const RAIZ = new URL('../../', import.meta.url);

const PAGINAS = {
  inicio: 'index.html',
  buscar: 'src/pages/buscar/buscar.html',
  crear: 'src/pages/crear/crear.html',
  actividad: 'src/pages/actividad/actividad.html',
  perfil: 'src/pages/perfil/perfil.html',
  admin: 'src/pages/admin/admin.html',
  acceso: 'src/pages/acceso/acceso.html'
};

export function url(pagina, parametros = {}) {
  const destino = new URL(PAGINAS[pagina] ?? PAGINAS.inicio, RAIZ);
  Object.entries(parametros).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') destino.searchParams.set(k, v);
  });
  return destino.href;
}

export const irA = (pagina, parametros) => location.assign(url(pagina, parametros));

export const parametro = (nombre) => new URLSearchParams(location.search).get(nombre);

export const urlAcceso = (aviso) => url('acceso', { volver: location.href, aviso });

export function urlSegura(destino) {
  try {
    const d = new URL(destino, location.href);
    return d.origin === location.origin ? d.href : url('inicio');
  } catch {
    return url('inicio');
  }
}
