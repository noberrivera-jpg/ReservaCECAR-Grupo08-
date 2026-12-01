/* =========================================================
   horarios.js – Control de jornadas laborales y agenda semanal
   ReservaCECAR – Centro de Servicios
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var jornadaEnEdicion = null;
var cacheProfesionalesHor = [];
var cacheJornadas = [];
var mapaProNombres = {};
var rutaHorariosBase = '/api/horarios-laborales';
var diaFiltroChip = '';

var DIAS_SEMANA_MAPA = {
  '1': 'Lunes',
  '2': 'Martes',
  '3': 'Miércoles',
  '4': 'Jueves',
  '5': 'Viernes',
  '6': 'Sábado',
  '7': 'Domingo'
};

function formatearHoraCorta(h) {
  if (!h) return '';
  var s = String(h).trim();
  if (s.indexOf('T') !== -1) s = s.split('T')[1];
  return s.substring(0, 5);
}

function convertirAMinutos(hhmm) {
  var partes = String(hhmm || '00:00').split(':');
  var h = parseInt(partes[0], 10) || 0;
  var m = parseInt(partes[1], 10) || 0;
  return h * 60 + m;
}

/* Toggle visibilidad almuerzo */
document.getElementById('horTieneAlmuerzo').addEventListener('change', function() {
  document.getElementById('bloqueAlmuerzo').classList.toggle('hidden', !this.checked);
});
document.getElementById('masivoTieneAlm').addEventListener('change', function() {
  document.getElementById('bloqueAlmMasivo').classList.toggle('hidden', !this.checked);
});

/* Cambio de vista Agenda Semanal / Tabla */
document.getElementById('btnVistaSemanalHor').addEventListener('click', function() {
  this.classList.add('active');
  document.getElementById('btnVistaTablaHor').classList.remove('active');
  document.getElementById('contenedorSemanalHorarios').classList.remove('hidden');
  document.getElementById('contenedorTablaHorarios').classList.add('hidden');
});

document.getElementById('btnVistaTablaHor').addEventListener('click', function() {
  this.classList.add('active');
  document.getElementById('btnVistaSemanalHor').classList.remove('active');
  document.getElementById('contenedorTablaHorarios').classList.remove('hidden');
  document.getElementById('contenedorSemanalHorarios').classList.add('hidden');
});

/* Chips por día de la semana */
document.querySelectorAll('#chipsDiasHor .hor-dia-chip').forEach(function(chip) {
  chip.addEventListener('click', function() {
    document.querySelectorAll('#chipsDiasHor .hor-dia-chip').forEach(function(c) { c.classList.remove('active'); });
    this.classList.add('active');
    diaFiltroChip = this.getAttribute('data-dia') || '';
    aplicarFiltroLocalHorarios();
  });
});

document.getElementById('inputBuscarHor').addEventListener('input', aplicarFiltroLocalHorarios);

/* ---------------------------------------------------------
   CARGAR PROFESIONALES
   --------------------------------------------------------- */
function esProActivoHor(p) {
  if (!p) return false;
  if (p.estado === false || p.Estado === false || p.activo === false || p.Activo === false) return false;
  if (p.estado === 0 || p.Estado === 0 || p.activo === 0 || p.Activo === 0) return false;
  var val = (p.estado !== undefined && p.estado !== null) ? p.estado :
            ((p.Estado !== undefined && p.Estado !== null) ? p.Estado :
            ((p.activo !== undefined && p.activo !== null) ? p.activo : p.Activo));
  if (typeof val === 'string') {
    var s = val.toLowerCase().trim();
    if (s === 'inactivo' || s === 'false' || s === '0' || s === 'no' || s === 'desactivado') return false;
  }
  return true;
}

function cargarProfesionalesParaHorarios() {
  return Promise.all([
    apiFetch('/api/Profesionales?soloActivos=true').then(function(r) { return parseResponse(r); }).catch(function() { return []; }),
    apiFetch('/api/Profesionales?soloActivos=false').then(function(r) { return parseResponse(r); }).catch(function() { return []; })
  ]).then(function(res) {
    var activos = Array.isArray(res[0]) ? res[0] : (res[0] && res[0].data ? res[0].data : []);
    var todos = Array.isArray(res[1]) ? res[1] : (res[1] && res[1].data ? res[1].data : []);
    var mapaActivos = {};
    var mapaTodos = {};

    activos.forEach(function(p) {
      var id = p.id || p.Id || p.profesionalId;
      if (!id) return;
      var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
      var item = { id: id, nombre: nom || ('Profesional #' + id) };
      mapaTodos[id] = item;
      mapaProNombres[id] = item.nombre;
      if (esProActivoHor(p)) {
        mapaActivos[id] = item;
      }
    });

    todos.forEach(function(p) {
      var id = p.id || p.Id || p.profesionalId;
      if (!id || mapaTodos[id]) return;
      var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
      mapaTodos[id] = { id: id, nombre: nom || ('Profesional #' + id) };
      mapaProNombres[id] = mapaTodos[id].nombre;
    });

    var listaActivos = Object.keys(mapaActivos).map(function(k) { return mapaActivos[k]; });
    var listaTodos = Object.keys(mapaTodos).map(function(k) { return mapaTodos[k]; });
    cacheProfesionalesHor = listaActivos;

    fillSelect('horProfesional', listaActivos, 'id', 'nombre', 'Selecciona un profesional...');
    fillSelect('masivoProfesional', listaActivos, 'id', 'nombre', 'Selecciona un profesional...');
    fillSelect('filtroProfesionalHorario', listaActivos, 'id', 'nombre', 'Todos los profesionales');
  }).catch(function(err) {
    console.warn('Error al cargar profesionales en horarios:', err);
  });
}

/* ---------------------------------------------------------
   CARGAR HORARIOS (/api/horarios-laborales)
   --------------------------------------------------------- */
function cargarListaHorarios() {
  var tbody = document.getElementById('bodyHorarios');
  var gridSemanal = document.getElementById('contenedorSemanalHorarios');
  tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></td></tr>';
  if (gridSemanal) gridSemanal.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></div>';

  var proFiltro = document.getElementById('filtroProfesionalHorario').value;
  var sufijo = proFiltro ? ('?profesionalId=' + encodeURIComponent(proFiltro)) : '';

  apiFetch(rutaHorariosBase + sufijo)
    .then(function(r) {
      if (r.status === 404) {
        rutaHorariosBase = (rutaHorariosBase === '/api/horarios-laborales') ? '/api/horarios-laboral' : '/api/horarios-laborales';
        var altSufijo = proFiltro ? ('/profesional/' + encodeURIComponent(proFiltro)) : '';
        return apiFetch(rutaHorariosBase + altSufijo).then(function(r2) { return parseResponse(r2); });
      }
      return parseResponse(r);
    })
    .then(function(data) {
      var arr = Array.isArray(data) ? data : (data && (data.data || data.horarios) ? (data.data || data.horarios) : []);
      cacheJornadas = arr;
      actualizarKPIsHorarios(arr);
      aplicarFiltroLocalHorarios();
    })
    .catch(function(err) {
      tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Error al cargar horarios: ' + err.message + '</td></tr>';
      if (gridSemanal) gridSemanal.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">Error al cargar horarios: ' + err.message + '</div>';
    });
}

function actualizarKPIsHorarios(lista) {
  var total = lista.length;
  var pros = {};
  var conAlm = 0;
  lista.forEach(function(h) {
    var pid = h.profesionalId || h.ProfesionalId || h.profesional || h.Profesional;
    if (pid) pros[pid] = true;
    if (h.tieneAlmuerzo === true || h.TieneAlmuerzo === true) conAlm++;
  });
  var e1 = document.getElementById('kpiTotalHor');
  var e2 = document.getElementById('kpiProfHor');
  var e3 = document.getElementById('kpiAlmHor');
  if (e1) e1.textContent = total;
  if (e2) e2.textContent = Object.keys(pros).length;
  if (e3) e3.textContent = conAlm;
}

function aplicarFiltroLocalHorarios() {
  var q = (document.getElementById('inputBuscarHor').value || '').trim().toLowerCase();
  var filtrados = cacheJornadas.filter(function(h) {
    var diaNum = String(h.diaSemana !== undefined ? h.diaSemana : h.DiaSemana);
    if (diaFiltroChip && diaNum !== diaFiltroChip) return false;
    if (q) {
      var proNom = obtenerNombreProfHorario(h).toLowerCase();
      if (proNom.indexOf(q) === -1) return false;
    }
    return true;
  });
  renderizarHorarios(filtrados);
}

document.getElementById('btnFiltrarHorario').addEventListener('click', cargarListaHorarios);
document.getElementById('filtroProfesionalHorario').addEventListener('change', cargarListaHorarios);
document.getElementById('btnTodosHorarios').addEventListener('click', function() {
  document.getElementById('filtroProfesionalHorario').value = '';
  document.getElementById('inputBuscarHor').value = '';
  diaFiltroChip = '';
  document.querySelectorAll('#chipsDiasHor .hor-dia-chip').forEach(function(c, i) { c.classList.toggle('active', i === 0); });
  cargarListaHorarios();
});

/* ---------------------------------------------------------
   RENDERIZAR TABLA + AGENDA SEMANAL
   --------------------------------------------------------- */
function renderizarHorarios(lista) {
  var totalEl = document.getElementById('totalHorarios');
  if (totalEl) {
    var txt = lista.length === 1 ? '1 jornada' : (lista.length + ' jornadas');
    totalEl.innerHTML = '<span class="pulse-dot green-dot"></span> ' + txt;
  }
  renderTablaHorarios(lista);
  renderVistaSemanalHorarios(lista);
}

function obtenerNombreProfHorario(h) {
  var proId = h.profesionalId || h.ProfesionalId || h.profesional || h.Profesional;
  return h.profesionalNombre || h.ProfesionalNombre || mapaProNombres[proId] || ('Profesional #' + proId);
}

function renderTablaHorarios(lista) {
  var tbody = document.getElementById('bodyHorarios');
  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">No hay jornadas registradas para este criterio</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(h) {
    var id = h.id || h.Id;
    var proNombre = obtenerNombreProfHorario(h);
    var diaNum = String(h.diaSemana !== undefined ? h.diaSemana : h.DiaSemana);
    var diaTexto = DIAS_SEMANA_MAPA[diaNum] || ('Día ' + diaNum);

    var hIni = formatearHoraCorta(h.horaInicio || h.HoraInicio);
    var hFin = formatearHoraCorta(h.horaFin || h.HoraFin);
    var tieneAlm = (h.tieneAlmuerzo === true || h.TieneAlmuerzo === true);

    var iniAlm = formatearHoraCorta(h.inicioAlmuerzo || h.InicioAlmuerzo || h.horaInicioAlmuerzo || h.HoraInicioAlmuerzo);
    var finAlm = formatearHoraCorta(h.finAlmuerzo || h.FinAlmuerzo || h.horaFinAlmuerzo || h.HoraFinAlmuerzo);
    var textoAlmuerzo = tieneAlm ? (formatearHora12h(iniAlm) + ' – ' + formatearHora12h(finAlm)) : '—';

    html +=
      '<tr>' +
        '<td><strong>' + proNombre + '</strong></td>' +
        '<td><span class="badge badge-blue">' + diaTexto + '</span></td>' +
        '<td><span class="font-mono">' + formatearHora12h(hIni) + '</span></td>' +
        '<td><span class="font-mono">' + formatearHora12h(hFin) + '</span></td>' +
        '<td>' + (tieneAlm ? '<span class="status-pill status-active">Sí</span>' : '<span class="status-pill status-inactive">No</span>') + '</td>' +
        '<td><span class="font-mono text-secondary">' + textoAlmuerzo + '</span></td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditarHorario(' + id + ')" title="Editar">✏️</button>' +
            '<button class="btn btn-danger btn-sm" onclick="eliminarHorario(' + id + ')" title="Eliminar">🗑️</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;
}

function renderVistaSemanalHorarios(lista) {
  var grid = document.getElementById('contenedorSemanalHorarios');
  if (!grid) return;

  if (!lista || lista.length === 0) {
    grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">No hay jornadas registradas para mostrar en la agenda semanal</div>';
    return;
  }

  /* Agrupar jornadas por profesional */
  var grupos = {};
  lista.forEach(function(h) {
    var proId = h.profesionalId || h.ProfesionalId || h.profesional || h.Profesional || '0';
    if (!grupos[proId]) {
      grupos[proId] = {
        nombre: obtenerNombreProfHorario(h),
        items: []
      };
    }
    grupos[proId].items.push(h);
  });

  var html = '';
  Object.keys(grupos).forEach(function(proId) {
    var g = grupos[proId];
    g.items.sort(function(a, b) {
      return (a.diaSemana || a.DiaSemana || 1) - (b.diaSemana || b.DiaSemana || 1);
    });

    var iniciales = g.nombre.split(' ').slice(0, 2).map(function(p) { return p.charAt(0).toUpperCase(); }).join('') || 'PR';
    var diasHtml = '';

    g.items.forEach(function(h) {
      var id = h.id || h.Id;
      var diaNum = String(h.diaSemana !== undefined ? h.diaSemana : h.DiaSemana);
      var diaTexto = DIAS_SEMANA_MAPA[diaNum] || ('Día ' + diaNum);
      var hIni = formatearHoraCorta(h.horaInicio || h.HoraInicio);
      var hFin = formatearHoraCorta(h.horaFin || h.HoraFin);
      var tieneAlm = (h.tieneAlmuerzo === true || h.TieneAlmuerzo === true);
      var iniAlm = formatearHoraCorta(h.inicioAlmuerzo || h.InicioAlmuerzo || h.horaInicioAlmuerzo || h.HoraInicioAlmuerzo);
      var finAlm = formatearHoraCorta(h.finAlmuerzo || h.FinAlmuerzo || h.horaFinAlmuerzo || h.HoraFinAlmuerzo);

      /* Cálculo visual de barra de almuerzo dentro de la jornada */
      var lunchHtml = '';
      if (tieneAlm && iniAlm && finAlm) {
        var mIni = convertirAMinutos(hIni);
        var mFin = convertirAMinutos(hFin);
        var totalMin = Math.max(1, mFin - mIni);
        var leftPct = Math.max(0, Math.min(100, ((convertirAMinutos(iniAlm) - mIni) / totalMin) * 100));
        var widthPct = Math.max(4, Math.min(100 - leftPct, ((convertirAMinutos(finAlm) - convertirAMinutos(iniAlm)) / totalMin) * 100));
        lunchHtml = '<div class="hor-timeline-lunch" style="left:' + leftPct + '%;width:' + widthPct + '%;" title="Almuerzo ' + formatearHora12h(iniAlm) + ' - ' + formatearHora12h(finAlm) + '"></div>';
      }

      diasHtml +=
        '<div class="hor-day-row">' +
          '<div class="hor-day-top">' +
            '<span class="badge badge-blue">' + diaTexto + '</span>' +
            '<span class="font-mono" style="color:var(--text-primary);font-weight:600;">' + formatearHora12h(hIni) + ' – ' + formatearHora12h(hFin) + '</span>' +
            '<div style="display:flex;gap:4px;">' +
              '<button class="btn btn-warning btn-sm" style="padding:2px 7px;font-size:0.72rem;" onclick="abrirEditarHorario(' + id + ')">✏️</button>' +
              '<button class="btn btn-danger btn-sm" style="padding:2px 7px;font-size:0.72rem;" onclick="eliminarHorario(' + id + ')">🗑️</button>' +
            '</div>' +
          '</div>' +
          '<div class="hor-timeline-bar"><div class="hor-timeline-fill" style="width:100%;">' + lunchHtml + '</div></div>' +
          (tieneAlm ? '<div style="font-size:0.72rem;color:#fbbf24;">🍽️ Almuerzo: ' + formatearHora12h(iniAlm) + ' – ' + formatearHora12h(finAlm) + '</div>' : '') +
        '</div>';
    });

    html +=
      '<div class="hor-prof-card">' +
        '<div class="hor-prof-head">' +
          '<div style="display:flex;align-items:center;gap:0.75rem;">' +
            '<div class="hor-prof-avatar">' + iniciales + '</div>' +
            '<div>' +
              '<div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">' + g.nombre + '</div>' +
              '<div style="font-size:0.75rem;color:var(--text-muted);">' + g.items.length + ' día(s) configurado(s)</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        diasHtml +
      '</div>';
  });

  grid.innerHTML = html;
}

/* ---------------------------------------------------------
   MODAL INDIVIDUAL
   --------------------------------------------------------- */
document.getElementById('btnNuevoHorario').addEventListener('click', function() {
  jornadaEnEdicion = null;
  document.getElementById('modalHorTitulo').textContent = 'Nuevo Horario Laboral';
  limpiarFormulario('formHorario');
  document.getElementById('horId').value = '';
  document.getElementById('horInicio').value = '08:00';
  document.getElementById('horFin').value = '17:00';
  document.getElementById('horTieneAlmuerzo').checked = true;
  document.getElementById('bloqueAlmuerzo').classList.remove('hidden');
  document.getElementById('horInicioAlm').value = '12:00';
  document.getElementById('horFinAlm').value = '13:00';
  limpiarErroresHor();
  document.getElementById('modalHorario').classList.remove('hidden');
});

function abrirEditarHorario(id) {
  var h = cacheJornadas.find(function(item) { return (item.id || item.Id) == id; });
  if (!h) return;

  jornadaEnEdicion = h;
  document.getElementById('modalHorTitulo').textContent = 'Editar Horario Laboral';
  document.getElementById('horId').value = id;

  var proId = h.profesionalId || h.ProfesionalId || h.profesional || h.Profesional;
  if (proId) document.getElementById('horProfesional').value = proId;

  document.getElementById('horDia').value = h.diaSemana !== undefined ? h.diaSemana : h.DiaSemana;
  document.getElementById('horInicio').value = formatearHoraCorta(h.horaInicio || h.HoraInicio) || '08:00';
  document.getElementById('horFin').value = formatearHoraCorta(h.horaFin || h.HoraFin) || '17:00';

  var tieneAlm = (h.tieneAlmuerzo === true || h.TieneAlmuerzo === true);
  document.getElementById('horTieneAlmuerzo').checked = tieneAlm;

  var bloqueAlm = document.getElementById('bloqueAlmuerzo');
  if (tieneAlm) {
    bloqueAlm.classList.remove('hidden');
    document.getElementById('horInicioAlm').value = formatearHoraCorta(h.inicioAlmuerzo || h.InicioAlmuerzo || h.horaInicioAlmuerzo || h.HoraInicioAlmuerzo) || '12:00';
    document.getElementById('horFinAlm').value = formatearHoraCorta(h.finAlmuerzo || h.FinAlmuerzo || h.horaFinAlmuerzo || h.HoraFinAlmuerzo) || '13:00';
  } else {
    bloqueAlm.classList.add('hidden');
  }

  limpiarErroresHor();
  document.getElementById('modalHorario').classList.remove('hidden');
}

function cerrarModalHor() {
  document.getElementById('modalHorario').classList.add('hidden');
  jornadaEnEdicion = null;
}

function cerrarModalMasivo() {
  document.getElementById('modalMasivo').classList.add('hidden');
}

window.abrirEditarHorario = abrirEditarHorario;
window.eliminarHorario = eliminarHorario;
window.cerrarModalHor = cerrarModalHor;
window.cerrarModalMasivo = cerrarModalMasivo;

/* Guardar Horario Individual */
document.getElementById('btnGuardarHorario').addEventListener('click', function() {
  var id = document.getElementById('horId').value;
  var proId = document.getElementById('horProfesional').value;
  var dia = document.getElementById('horDia').value;
  var hIni = document.getElementById('horInicio').value;
  var hFin = document.getElementById('horFin').value;
  var tieneAlm = document.getElementById('horTieneAlmuerzo').checked;
  var hIniAlm = document.getElementById('horInicioAlm').value;
  var hFinAlm = document.getElementById('horFinAlm').value;

  limpiarErroresHor();
  var hayError = false;

  if (!proId) { document.getElementById('errHorProfesional').classList.add('visible'); hayError = true; }
  if (!dia) { document.getElementById('errHorDia').classList.add('visible'); hayError = true; }
  if (!hIni) { document.getElementById('errHorInicio').classList.add('visible'); hayError = true; }
  if (!hFin || hFin <= hIni) { document.getElementById('errHorFin').classList.add('visible'); hayError = true; }
  if (hayError) return;

  if (tieneAlm) {
    if (!hIniAlm || !hFinAlm) {
      showToast('Debes indicar el inicio y fin del descanso de almuerzo.', 'warning');
      return;
    }
    if (hIniAlm >= hFinAlm) {
      showToast('La hora de inicio del almuerzo debe ser anterior a su fin.', 'error');
      return;
    }
    if (hIniAlm < hIni || hFinAlm > hFin) {
      showToast('El descanso de almuerzo debe estar dentro de la jornada laboral.', 'error');
      return;
    }
  }

  var hIniApi = hIni.length === 5 ? hIni + ':00' : hIni;
  var hFinApi = hFin.length === 5 ? hFin + ':00' : hFin;
  var hIniAlmApi = (tieneAlm && hIniAlm) ? (hIniAlm.length === 5 ? hIniAlm + ':00' : hIniAlm) : null;
  var hFinAlmApi = (tieneAlm && hFinAlm) ? (hFinAlm.length === 5 ? hFinAlm + ':00' : hFinAlm) : null;

  var payload = {
    ProfesionalId: parseInt(proId, 10),
    DiaSemana: parseInt(dia, 10),
    HoraInicio: hIniApi,
    HoraFin: hFinApi,
    TieneAlmuerzo: tieneAlm,
    HoraInicioAlmuerzo: hIniAlmApi,
    HoraFinAlmuerzo: hFinAlmApi,
    InicioAlmuerzo: hIniAlmApi,
    FinAlmuerzo: hFinAlmApi
  };

  var btn = document.getElementById('btnGuardarHorario');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  var endpoint = jornadaEnEdicion ? (rutaHorariosBase + '/' + id) : rutaHorariosBase;
  var metodo = jornadaEnEdicion ? 'PUT' : 'POST';

  apiFetch(endpoint, { method: metodo, body: payload })
    .then(function(r) {
      if (r.status === 404) {
        rutaHorariosBase = (rutaHorariosBase === '/api/horarios-laborales') ? '/api/horarios-laboral' : '/api/horarios-laborales';
        var altEndpoint = jornadaEnEdicion ? (rutaHorariosBase + '/' + id) : rutaHorariosBase;
        return apiFetch(altEndpoint, { method: metodo, body: payload }).then(function(r2) { return parseResponse(r2); });
      }
      return parseResponse(r);
    })
    .then(function() {
      showToast('Horario ' + (jornadaEnEdicion ? 'actualizado' : 'registrado') + ' exitosamente', 'success');
      cerrarModalHor();
      cargarListaHorarios();
    })
    .catch(function(err) {
      showToast('Error al guardar: ' + err.message, 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar';
    });
});

/* ---------------------------------------------------------
   MODAL MASIVO (POST /api/horarios-laborales/lote)
   --------------------------------------------------------- */
document.getElementById('btnNuevoMasivo').addEventListener('click', function() {
  document.getElementById('masivoProfesional').value = '';
  document.getElementById('masivoInicio').value = '08:00';
  document.getElementById('masivoFin').value = '17:00';
  document.getElementById('masivoTieneAlm').checked = true;
  document.getElementById('bloqueAlmMasivo').classList.remove('hidden');
  document.getElementById('masivoInicioAlm').value = '12:00';
  document.getElementById('masivoFinAlm').value = '13:00';

  for (var i = 1; i <= 7; i++) {
    var chk = document.getElementById('dia' + i);
    if (chk) chk.checked = (i <= 5);
  }
  document.getElementById('modalMasivo').classList.remove('hidden');
});

document.getElementById('btnGuardarMasivo').addEventListener('click', function() {
  var proId = document.getElementById('masivoProfesional').value;
  var hIni = document.getElementById('masivoInicio').value;
  var hFin = document.getElementById('masivoFin').value;
  var tieneAlm = document.getElementById('masivoTieneAlm').checked;
  var hIniAlm = document.getElementById('masivoInicioAlm').value;
  var hFinAlm = document.getElementById('masivoFinAlm').value;

  if (!proId) {
    showToast('Por favor selecciona un profesional', 'warning');
    return;
  }

  var diasSeleccionados = [];
  for (var i = 1; i <= 7; i++) {
    var chk = document.getElementById('dia' + i);
    if (chk && chk.checked) diasSeleccionados.push(parseInt(chk.value, 10));
  }

  if (diasSeleccionados.length === 0) {
    showToast('Selecciona al menos un día de la semana', 'warning');
    return;
  }

  if (!hIni || !hFin || hIni >= hFin) {
    showToast('La hora de inicio debe ser anterior a la hora de fin', 'error');
    return;
  }

  if (tieneAlm && (!hIniAlm || !hFinAlm || hIniAlm >= hFinAlm || hIniAlm < hIni || hFinAlm > hFin)) {
    showToast('El almuerzo debe estar contenido dentro del horario de la jornada.', 'error');
    return;
  }

  var hIniApi = hIni.length === 5 ? hIni + ':00' : hIni;
  var hFinApi = hFin.length === 5 ? hFin + ':00' : hFin;
  var hIniAlmApi = (tieneAlm && hIniAlm) ? (hIniAlm.length === 5 ? hIniAlm + ':00' : hIniAlm) : null;
  var hFinAlmApi = (tieneAlm && hFinAlm) ? (hFinAlm.length === 5 ? hFinAlm + ':00' : hFinAlm) : null;

  var lote = diasSeleccionados.map(function(d) {
    return {
      ProfesionalId: parseInt(proId, 10),
      DiaSemana: d,
      HoraInicio: hIniApi,
      HoraFin: hFinApi,
      TieneAlmuerzo: tieneAlm,
      HoraInicioAlmuerzo: hIniAlmApi,
      HoraFinAlmuerzo: hFinAlmApi,
      InicioAlmuerzo: hIniAlmApi,
      FinAlmuerzo: hFinAlmApi
    };
  });

  var btn = document.getElementById('btnGuardarMasivo');
  btn.disabled = true;
  btn.textContent = 'Procesando lote...';

  var payloadMasivoObj = {
    ProfesionalId: parseInt(proId, 10),
    Dias: diasSeleccionados,
    HoraInicio: hIniApi,
    HoraFin: hFinApi,
    TieneAlmuerzo: tieneAlm,
    HoraInicioAlmuerzo: hIniAlmApi,
    HoraFinAlmuerzo: hFinAlmApi,
    InicioAlmuerzo: hIniAlmApi,
    FinAlmuerzo: hFinAlmApi
  };

  /* Probamos las rutas posibles de lote/masivo en ambos prefijos (plural y singular) */
  var intentosLote = [
    { url: '/api/horarios-laborales/lote', body: lote },
    { url: '/api/horarios-laborales/masivo', body: payloadMasivoObj },
    { url: '/api/horarios-laboral/masivo', body: payloadMasivoObj },
    { url: '/api/horarios-laboral/lote', body: lote }
  ];

  function intentarLote(idx) {
    if (idx >= intentosLote.length) {
      /* Ninguna ruta masiva respondió: guardamos día por día en la ruta base activa */
      var cadena = Promise.resolve();
      lote.forEach(function(item) {
        cadena = cadena.then(function() {
          return apiFetch(rutaHorariosBase, { method: 'POST', body: item })
            .then(function(r) {
              if (r.status === 404) {
                rutaHorariosBase = (rutaHorariosBase === '/api/horarios-laborales') ? '/api/horarios-laboral' : '/api/horarios-laborales';
                return apiFetch(rutaHorariosBase, { method: 'POST', body: item }).then(function(r2) { return parseResponse(r2); });
              }
              return parseResponse(r);
            });
        });
      });
      return cadena;
    }

    var intento = intentosLote[idx];
    return apiFetch(intento.url, { method: 'POST', body: intento.body })
      .then(function(r) {
        if (r.status === 404 || r.status === 405) return intentarLote(idx + 1);
        return parseResponse(r);
      });
  }

  intentarLote(0)
    .then(function() {
      showToast('Jornadas masivas registradas (' + lote.length + ' días)', 'success');
      cerrarModalMasivo();
      cargarListaHorarios();
    })
    .catch(function(err) {
      showToast('Error en asignación masiva: ' + (err.message || 'Error del servidor'), 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar Horarios';
    });
});

/* ---------------------------------------------------------
   ELIMINAR HORARIO
   --------------------------------------------------------- */
function eliminarHorario(id) {
  showConfirm(
    '¿Estás seguro de eliminar este turno laboral?',
    function() {
      apiFetch(rutaHorariosBase + '/' + id, { method: 'DELETE' })
        .then(function(r) {
          if (r.status === 404) {
            rutaHorariosBase = (rutaHorariosBase === '/api/horarios-laborales') ? '/api/horarios-laboral' : '/api/horarios-laborales';
            return apiFetch(rutaHorariosBase + '/' + id, { method: 'DELETE' }).then(function(r2) { return parseResponse(r2); });
          }
          return parseResponse(r);
        })
        .then(function() {
          showToast('Horario eliminado correctamente', 'success');
          cargarListaHorarios();
        })
        .catch(function(err) {
          showToast('No se pudo eliminar el horario: ' + err.message, 'error');
        });
    },
    'Eliminar Jornada'
  );
}

function limpiarErroresHor() {
  ['horProfesional', 'horDia', 'horInicio', 'horFin'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('error');
  });
  ['errHorProfesional', 'errHorDia', 'errHorInicio', 'errHorFin'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });
}

/* Inicialización */
cargarProfesionalesParaHorarios().then(function() {
  cargarListaHorarios();
});
