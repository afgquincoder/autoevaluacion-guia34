/* Código común: conexión con el servidor (Google Apps Script) y utilidades. */
const API_URL = 'https://script.google.com/macros/s/AKfycby7rNVl1PpzJDdrD-9feGQXK-gybFRv34v03z0yEM8nyPVreC4V-_dROzH40HKE785-/exec';
const CLAVE = new URLSearchParams(location.search).get('k') || '';
const COLORES = ['#f6d3e5', '#e48bb9', '#b8327c', '#6b1a58'];

/* Sin cookies (credentials: 'omit'): así no importa cuántas cuentas de Google tenga abiertas el navegador. */
/* Las consultas periódicas (estado, resultados) no se reintentan: se repiten solas en unos segundos.
   Lo demás (abrir la página, votar, acciones del tablero) se reintenta hasta 3 veces si falla la señal
   o Google responde con un error pasajero. Todas son seguras de repetir. */
function api(accion, datos) {
  const periodica = accion === 'estado' || accion === 'resultados';
  const maxIntentos = periodica ? 1 : 4;
  const limite = periodica ? 20000 : 60000;
  const cuerpo = JSON.stringify({ k: CLAVE, accion: accion, datos: datos || {} });
  function intento(i) {
    const ctl = window.AbortController ? new AbortController() : null;
    const reloj = ctl ? setTimeout(() => ctl.abort(), limite) : null;
    return fetch(window.API_PRUEBA || API_URL, {
      method: 'POST',
      credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: cuerpo,
      signal: ctl ? ctl.signal : undefined
    })
      .then(r => r.json())
      .then(j => {
        clearTimeout(reloj);
        if (j.error) {
          const e = new Error(j.error);
          e.definitivo = !/ocupado|Lock|too many|demasiad|Service|timed out/i.test(j.error);
          throw e;
        }
        return j.r;
      })
      .catch(e => {
        clearTimeout(reloj);
        if (e.definitivo || i + 1 >= maxIntentos) throw e;
        return new Promise(r => setTimeout(r, 1200 * (i + 1) + Math.random() * 800)).then(() => intento(i + 1));
      });
  }
  return intento(0);
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Enlace a otra pantalla del mismo sitio con otra clave. */
function enlace(pagina, clave) {
  return location.origin + location.pathname.replace(/[^/]*$/, '') + pagina + '?k=' + clave;
}

/* Si la clave pertenece a otra pantalla, lleva a la correcta. */
function verificarRol(info, esperado) {
  if (info.rol !== esperado) { location.replace(enlace(info.rol + '.html', CLAVE)); return false; }
  return true;
}

function pantallaError(msg) {
  document.body.innerHTML = '<div style="font:18px/1.5 system-ui,sans-serif;padding:40px;max-width:560px;margin:auto">' +
    '<h1 style="font-size:24px">No se pudo abrir</h1><p>' + esc(msg) + '</p>' +
    '<p style="color:#6d6069">Revise que el enlace esté completo y que haya conexión a internet.</p></div>';
}

function guardado(k, v) {
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
}
