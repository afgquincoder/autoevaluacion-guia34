/* Tablero del coordinador: proyecta el círculo de componentes, recibe votos en vivo y guarda el valor acordado. */
api('inicio').then(info => { if (verificarRol(info, 'tablero')) iniciar(info); }).catch(e => pantallaError(e.message));

function iniciar(DATOS) {
  const $ = id => document.getElementById(id);
  const C = DATOS.componentes, NIV = DATOS.niveles;
  const POR_N = {}; C.forEach(c => { POR_N[c.n] = c; });
  const COL = ['var(--n1)', 'var(--n2)', 'var(--n3)', 'var(--n4)'];
  const ACOL = ['var(--a1)', 'var(--a2)', 'var(--a3)', 'var(--a4)'];
  const AREAS = DATOS.areas;
  const GLOBAL = DATOS.area === 0;
  const areaN = nombre => AREAS.indexOf(nombre) + 1;
  const yaPintado = {};
  const pon = (id, html) => { if (yaPintado[id] !== html) { $(id).innerHTML = html; yaPintado[id] = html; } };

  let area = GLOBAL ? Number(guardado('ae_area_global')) || 1 : DATOS.area;
  let S = { estado: { activo: null, abierto: false, ocultar: false }, votos: [], acordados: {} };
  let elegidoAcuerdo = null, ultimoActivo = null, ocupado = false, version = 0;
  let nombresVisibles = guardado('ae_nombres') === '1';

  document.body.classList.toggle('global', GLOBAL);
  $('carga').remove();

  function pintarCabecera() {
    $('inst').textContent = DATOS.institucion + ' · ' + (GLOBAL ? 'Tablero general · ' + AREAS[area - 1] : AREAS[area - 1]);
    $('inicioArea').textContent = AREAS[area - 1];
    $('pasoTab').hidden = !GLOBAL;
    if (GLOBAL) {
      pon('tabs', AREAS.map((a, i) => {
        const nums = C.filter(c => c.area === a).map(c => c.n);
        const hechos = nums.filter(n => S.acordados[n]).length;
        return `<button class="tab${area === i + 1 ? ' on' : ''}" role="tab" aria-selected="${area === i + 1}" data-area="${i + 1}"><i style="background:${ACOL[i]}"></i>${esc(a)} <small>${hechos}/${nums.length}</small></button>`;
      }).join(''));
    }
  }
  $('tabs').addEventListener('click', e => {
    const b = e.target.closest('.tab'); if (!b) return;
    cambiarArea(Number(b.dataset.area));
  });
  function cambiarArea(a) {
    if (a === area) return;
    area = a; guardado('ae_area_global', String(a));
    S = { estado: { activo: null, abierto: false, ocultar: false }, votos: [], acordados: S.acordados };
    ultimoActivo = null; qrHecho = false; $('qr').innerHTML = '';
    version++; pintar(); refrescar();
  }

  /* ---------- servidor ---------- */
  function accion(que, datos) {
    ocupado = true; const v = ++version;
    return api('accion', Object.assign({ area, que }, datos || {}))
      .then(r => { if (v === version && r.area === area) { S = r; pintar(); } })
      .catch(err => avisar('No se pudo completar', err.message))
      .finally(() => { ocupado = false; });
  }
  function refrescar() {
    if (ocupado || document.hidden) return;
    const v = version, a = area;
    api('estado', { area: a }).then(r => { if (!ocupado && v === version && a === area) { S = r; pintar(); } }).catch(() => {});
  }

  const enArea = c => areaN(c.area) === area;
  const lista = () => C.filter(enArea).map(c => c.n);

  /* ---------- círculo ---------- */
  function sector(r0, r1, a0, a1) {
    const p = (r, a) => [r * Math.sin(a), -r * Math.cos(a)].map(v => v.toFixed(2)).join(' ');
    const g = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(r1, a0)} A${r1} ${r1} 0 ${g} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${g} 0 ${p(r0, a0)}Z`;
  }
  function pintarRueda() {
    const areasPresentes = [...new Set(C.map(c => c.area))];
    const gap = areasPresentes.length > 1 ? 0.06 : 0.02;
    const paso = (2 * Math.PI - areasPresentes.length * gap) / C.length;
    let a = gap / 2, html = '', areaPrev = C[0].area;
    const arcos = {};
    C.forEach(c => {
      if (c.area !== areaPrev) { a += gap; areaPrev = c.area; }
      const a0 = a, a1 = a + paso, act = S.estado.activo === c.n && enArea(c);
      const acu = S.acordados[c.n];
      const r0 = act ? 150 : 158, r1 = act ? 236 : 222;
      const mid = (a0 + a1) / 2, rt = (r0 + r1) / 2;
      const fs = C.length > 20 ? 12 : 16;
      html += `<g class="seg${enArea(c) ? '' : ' fuera'}${act ? ' activo' : ''}" data-n="${c.n}"><title>${c.n}. ${esc(c.nombre)}</title>
        <path d="${sector(r0, r1, a0 + 0.004, a1 - 0.004)}" fill="${acu ? COL[acu - 1] : 'var(--vacio)'}"/>
        <text x="${(rt * Math.sin(mid)).toFixed(1)}" y="${(-rt * Math.cos(mid)).toFixed(1)}" fill="${acu && acu > 1 ? '#fff' : 'var(--ink)'}" style="font-size:${fs}px">${c.n}</text></g>`;
      (arcos[c.area] = arcos[c.area] || [a0, a1])[1] = a1;
      a = a1;
    });
    areasPresentes.forEach(ar => {
      const [a0, a1] = arcos[ar];
      html = `<path d="${sector(244, 252, a0, a1)}" fill="${ACOL[areaN(ar) - 1]}" opacity="${areaN(ar) === area ? 1 : .3}"/>` + html;
    });
    pon('rueda', html);
    const l = lista(), hechos = l.filter(n => S.acordados[n]).length;
    $('cNum').textContent = S.estado.activo || (hechos ? hechos + '/' + l.length : '–');
    $('cTxt').textContent = S.estado.activo ? `${hechos} de ${l.length} acordados` : (hechos ? 'acordados' : 'Toque un componente');
  }
  $('rueda').addEventListener('click', e => {
    const g = e.target.closest('.seg'); if (!g) return;
    const c = POR_N[Number(g.dataset.n)];
    if (!enArea(c)) { if (GLOBAL) { cambiarArea(areaN(c.area)); irA(c.n); } return; }
    irA(c.n);
  });
  pon('leyenda', [...new Set(C.map(c => c.area))].map(a => `<span><i style="background:${ACOL[areaN(a) - 1]}"></i>${esc(a)}</span>`).join('') +
    '<span style="flex-basis:100%;height:0"></span>' +
    NIV.map((n, i) => `<span><i style="background:${COL[i]}"></i>${i + 1} ${esc(n)}</span>`).join(''));

  /* ---------- panel ---------- */
  function pintarPanel() {
    const n = S.estado.activo;
    document.body.classList.toggle('sinActivo', !n);
    if (!n) return;
    const c = POR_N[n], v = S.votos;
    if (n !== ultimoActivo) { elegidoAcuerdo = S.acordados[n] || null; ultimoActivo = n; }
    pon('ubic', `<b>Componente ${n}</b> · ${esc(c.area)} · ${esc(c.proceso)}`);
    $('titulo').textContent = c.nombre;
    const cuenta = [1, 2, 3, 4].map(x => v.filter(o => o.v === x).length);
    const max = Math.max(...cuenta), moda = max ? cuenta.indexOf(max) + 1 : null;
    const empate = max && cuenta.filter(x => x === max).length > 1;
    const ocultar = S.estado.ocultar && S.estado.abierto;
    $('sN').textContent = v.length;
    $('sProm').textContent = ocultar || !v.length ? '–' : (v.reduce((a, o) => a + o.v, 0) / v.length).toFixed(1);
    $('sModa').textContent = ocultar || !moda ? '–' : empate ? 'empate' : moda;
    const ev = $('estadoV');
    ev.className = 'estadoV ' + (S.estado.abierto ? 'ab' : 'ce');
    ev.textContent = S.estado.abierto ? '● Votación abierta' : S.acordados[n] ? 'Acordado: ' + S.acordados[n] : 'Votación cerrada';
    if (ocultar) {
      pon('barras', `<div class="oculto"><b>${v.length}</b>respuestas recibidas. Los resultados se muestran al cerrar la votación.</div>`);
    } else {
      pon('barras', NIV.map((nom, i) => {
        const quienes = v.filter(o => o.v === i + 1).map(o => o.nom || 'sin nombre');
        return `<div class="fila"><div class="et">${i + 1} · ${esc(nom)}</div>
          <div class="pista"><div style="width:${max ? cuenta[i] / max * 100 : 0}%;background:${COL[i]}"></div></div>
          <div class="cn">${cuenta[i]}</div>
          ${nombresVisibles && quienes.length ? `<div class="nombres">${quienes.map(esc).join(', ')}</div>` : ''}</div>`;
      }).join(''));
    }
    $('btnAbrirCerrar').textContent = S.estado.abierto ? '■ Cerrar votación' : '▶ Reabrir votación';
    pon('acuerdos', [1, 2, 3, 4].map(x =>
      `<button class="acu${elegidoAcuerdo === x ? ' sel' : ''}${!ocultar && !empate && moda === x ? ' sug' : ''}" data-v="${x}" style="--c:${COL[x - 1]}" aria-label="Acordar ${x}, ${esc(NIV[x - 1])}">${x}</button>`).join(''));
    $('btnGuardar').disabled = !elegidoAcuerdo;
    const l = lista(), pos = l.indexOf(n);
    $('btnGuardar').textContent = pos < l.length - 1 ? 'Guardar y siguiente →' : 'Guardar acuerdo';
    $('progreso').textContent = `${pos + 1} de ${l.length} en esta gestión`;
    $('btnAnt').disabled = pos <= 0; $('btnSig').disabled = pos >= l.length - 1;
  }
  $('acuerdos').addEventListener('click', e => {
    const b = e.target.closest('.acu'); if (!b) return;
    elegidoAcuerdo = Number(b.dataset.v); pintarPanel();
  });
  $('btnGuardar').onclick = async () => {
    const n = S.estado.activo; if (!n || !elegidoAcuerdo) return;
    await accion('acordar', { n, valor: elegidoAcuerdo });
    const l = lista(), pos = l.indexOf(n);
    if (S.acordados[n] && pos >= 0 && pos < l.length - 1) irA(l[pos + 1]);
  };
  $('btnAbrirCerrar').onclick = () => accion(S.estado.abierto ? 'cerrar' : 'abrir');
  $('btnReiniciar').onclick = () => confirmar('¿Reiniciar los votos?',
    'Se borran las respuestas de este componente y los docentes pueden votar de nuevo.', () => accion('reiniciarVotos', { n: S.estado.activo }));
  function irA(n) { if (n && n !== S.estado.activo) accion('activar', { n }); }
  $('btnAnt').onclick = () => { const l = lista(); irA(l[l.indexOf(S.estado.activo) - 1]); };
  $('btnSig').onclick = () => { const l = lista(); irA(l[l.indexOf(S.estado.activo) + 1]); };
  $('btnComenzar').onclick = () => { const l = lista(); irA(l.find(n => !S.acordados[n]) || l[0]); };

  /* ---------- descriptores ---------- */
  $('btnDesc').onclick = () => {
    const c = POR_N[S.estado.activo];
    $('dUbic').textContent = `Componente ${c.n} · ${c.proceso} · Guía 34, Anexo 1, pág. ${c.pag}`;
    $('dTit').textContent = c.nombre;
    $('descs').innerHTML = NIV.map((nom, i) => `<div class="dcol" data-v="${i + 1}" style="--c:${COL[i]}"><h3>${i + 1} · ${esc(nom)}</h3><p>${esc(c.d[i])}</p></div>`).join('');
    abrir('capaDesc');
  };

  /* ---------- ajustes y QR ---------- */
  $('chkOcultar').onchange = e => accion('ocultar', { valor: e.target.checked });
  $('chkNombres').onchange = e => { nombresVisibles = e.target.checked; guardado('ae_nombres', nombresVisibles ? '1' : '0'); pintarPanel(); };
  $('btnBorrar').onclick = () => confirmar('¿Borrar los resultados de ' + AREAS[area - 1] + '?',
    'Se eliminan los votos y valores acordados de esta gestión, también en la hoja de cálculo. Las otras gestiones no se tocan. No se puede deshacer.', () => accion('borrarArea'));
  $('btnAjustes').onclick = () => { $('chkOcultar').checked = !!S.estado.ocultar; $('chkNombres').checked = nombresVisibles; abrir('capaAjustes'); };
  let qrHecho = false;
  $('btnUnirse').onclick = () => {
    const url = enlace('docente.html', DATOS.docentes[area]);
    $('urlTxt').textContent = url;
    if (!qrHecho && window.QRCode) { $('qr').innerHTML = ''; new QRCode($('qr'), { text: url, width: 600, height: 600, correctLevel: QRCode.CorrectLevel.M }); qrHecho = true; }
    abrir('capaQR');
  };

  /* ---------- capas ---------- */
  function abrir(id) { $(id).classList.add('on'); }
  document.querySelectorAll('.capa').forEach(c => c.addEventListener('click', e => {
    if (e.target === c || e.target.closest('[data-cerrar]')) c.classList.remove('on');
  }));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.capa.on').forEach(c => c.classList.remove('on'));
    if (document.querySelector('.capa.on') || !S.estado.activo) return;
    if (e.key === 'ArrowRight') $('btnSig').click();
    if (e.key === 'ArrowLeft') $('btnAnt').click();
    if (['1', '2', '3', '4'].includes(e.key)) { elegidoAcuerdo = Number(e.key); pintarPanel(); }
  });
  let alConfirmar = null;
  function confirmar(t, txt, fn) { $('confTit').textContent = t; $('confTxt').textContent = txt; $('confSi').hidden = false; alConfirmar = fn; abrir('capaConf'); }
  function avisar(t, txt) { $('confTit').textContent = t; $('confTxt').textContent = txt; $('confSi').hidden = true; abrir('capaConf'); }
  $('confSi').onclick = () => { $('capaConf').classList.remove('on'); document.querySelectorAll('.capa.on').forEach(c => c.classList.remove('on')); if (alConfirmar) alConfirmar(); };

  function pintar() { pintarCabecera(); pintarRueda(); pintarPanel(); }
  pintar();
  refrescar();
  setInterval(refrescar, 2500);
}
