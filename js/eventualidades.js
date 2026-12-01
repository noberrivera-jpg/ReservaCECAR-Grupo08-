/* =========================================================
   eventualidades.js – Control de indisponibilidades y permisos
   ReservaCECAR – Centro de Servicios
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var ausenciaEnEdicion = null;
var cacheProfesionalesEv = [];
var cacheEventualidades = [];
var mapaProEv = {};
var secuenciaPeriodo = 0;
var motivoFiltroChip = '';

var CATALOGO_MOTIVOS = {
  '1': { label: 'Enfermedad / Incapacidad Médica', icono: '🏥', color: 'badge-danger', borde: '#fb7185' },
  '2': { label: 'Vacaciones', icono: '🏖️', color: 'badge-blue', borde: '#38bdf8' },
  '3': { label: 'Capacitación Institucional', icono: '🎓', color: 'badge-blue', borde: '#818cf8' },
  '4': { label: 'Permiso Personal', icono: '📋', color: 'badge-purple', borde: '#c084fc' },
  '5': { label: 'Otro Motivo', icono: '📌', color: 'badge-warning', borde: '#fbbf24' }
};

/* Chips por motivo */
document.querySelectorAll('#chipsMotivoEv .ev-chip').forEach(function(chip) {
  chip.addEventListener('click', function() {
    document.querySelectorAll('#chipsMotivoEv .ev-chip').forEach(function(c) { c.classList.remove('active'); });
    this.classList.add('active');
    motivoFiltroChip = this.getAttribute('data-motivo') || '';
    aplicarFiltroEventualidades();
  });
});

/* ---------------------------------------------------------
   CARGAR PROFESIONALES
   --------------------------------------------------------- */
function cargarProfesionalesParaEv() {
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
      if (p.estado === false || p.Estado === false || p.activo === false || p.Activo === false) return;
      var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
      mapaActivos[id] = { id: id, nombre: nom || ('Profesional #' + id) };
      mapaTodos[id] = mapaActivos[id];
      mapaProEv[id] = mapaActivos[id].nombre;
    });

    todos.forEach(function(p) {
      var id = p.id || p.Id || p.profesionalId;
      if (!id || mapaTodos[id]) return;
      var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
      mapaTodos[id] = { id: id, nombre: nom || ('Profesional #' + id) };
      mapaProEv[id] = mapaTodos[id].nombre;
    });

    var listaActivos = Object.keys(mapaActivos).map(function(k) { return mapaActivos[k]; });
    cacheProfesionalesEv = listaActivos;
    fillSelect('evProfesional', listaActivos, 'id', 'nombre', 'Selecciona un profesional...');
    fillSelect('filtroProfesionalEv', listaActivos, 'id', 'nombre', 'Todos los profesionales');
  }).catch(function(err) {
    console.warn('Error al cargar profesionales en eventualidades:', err);
  });
}

/* ---------------------------------------------------------
   CARGAR EVENTUALIDADES
   --------------------------------------------------------- */
function cargarListaEventualidades() {
  var grid = document.getElementById('contenedorTarjetasEv');
  if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></div>';

  apiFetch('/api/eventualidades')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var lista = Array.isArray(data) ? data : (data && (data.data || data.items) ? (data.data || data.items) : []);
      cacheEventualidades = lista;
      actualizarKPIsEv(lista);
      aplicarFiltroEventualidades();
    })
    .catch(function(err) {
      if (grid) grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">Error al cargar eventualidades: ' + err.message + '</div>';
    });
}

function actualizarKPIsEv(lista) {
  var total = lista.length;
  var criticas = lista.filter(function(ev) {
    var m = String(ev.motivo !== undefined ? ev.motivo : ev.Motivo);
    return m === '1' || m === '2';
  }).length;
  var otras = total - criticas;
  var e1 = document.getElementById('kpiTotalEv');
  var e2 = document.getElementById('kpiCriticasEv');
  var e3 = document.getElementById('kpiOtrasEv');
  if (e1) e1.textContent = total;
  if (e2) e2.textContent = criticas;
  if (e3) e3.textContent = otras;
}

function obtenerProEv(ev) {
  var proObj = (ev.profesional && typeof ev.profesional === 'object') ? ev.profesional :
               ((ev.Profesional && typeof ev.Profesional === 'object') ? ev.Profesional : null);
  var pid = String(ev.profesionalId || ev.ProfesionalId || (proObj ? (proObj.id || proObj.Id || '') : (ev.profesional || '')));
  var cand = ev.profesionalNombre || ev.ProfesionalNombre || (proObj ? extraerTextoEntidad(proObj, 'nombres') : '');
  var proNom = (cand && cand !== '—') ? cand : (mapaProEv[pid] || ('Profesional #' + pid));
  return { pid: pid, nombre: proNom };
}

function aplicarFiltroEventualidades() {
  var proFiltro = document.getElementById('filtroProfesionalEv').value;
  var texto = (document.getElementById('inputBuscarEv').value || '').trim().toLowerCase();

  var filtradas = cacheEventualidades.filter(function(ev) {
    var proInfo = obtenerProEv(ev);
    if (proFiltro && proInfo.pid !== String(proFiltro)) return false;

    var mVal = String(ev.motivo !== undefined ? ev.motivo : ev.Motivo);
    if (motivoFiltroChip && mVal !== motivoFiltroChip) return false;

    if (texto) {
      var motInfo = CATALOGO_MOTIVOS[mVal] || { label: ev.motivoNombre || '' };
      var obs = String(ev.observacion || ev.Observacion || '');
      var rango = extraerRangoEv(ev);
      var fechas = (rango.ini || '') + ' ' + (rango.fin || '');
      var todo = (proInfo.nombre + ' ' + motInfo.label + ' ' + obs + ' ' + fechas).toLowerCase();
      if (todo.indexOf(texto) === -1) return false;
    }
    return true;
  });

  renderizarEventualidades(filtradas);
}

document.getElementById('btnFiltrarEv').addEventListener('click', cargarListaEventualidades);
document.getElementById('filtroProfesionalEv').addEventListener('change', aplicarFiltroEventualidades);
document.getElementById('inputBuscarEv').addEventListener('input', aplicarFiltroEventualidades);
document.getElementById('btnTodosEv').addEventListener('click', function() {
  document.getElementById('filtroProfesionalEv').value = '';
  document.getElementById('inputBuscarEv').value = '';
  motivoFiltroChip = '';
  document.querySelectorAll('#chipsMotivoEv .ev-chip').forEach(function(c, i) { c.classList.toggle('active', i === 0); });
  aplicarFiltroEventualidades();
});

/* ---------------------------------------------------------
   RENDERIZAR TARJETAS + TABLA
   --------------------------------------------------------- */
function extraerRangoEv(ev) {
  var periodos = ev.periodos || ev.Periodos || [];
  var ini = ev.fechaInicio || ev.FechaInicio || (periodos[0] ? (periodos[0].fechaInicio || periodos[0].FechaInicio) : '');
  var fin = ev.fechaFin || ev.FechaFin || (periodos[0] ? (periodos[0].fechaFin || periodos[0].FechaFin) : '');
  return { ini: ini, fin: fin, periodos: periodos };
}

function renderizarEventualidades(lista) {
  var totalEl = document.getElementById('totalEv');
  if (totalEl) {
    var txt = lista.length === 1 ? '1 registro' : (lista.length + ' registros');
    totalEl.innerHTML = '<span class="pulse-dot yellow-dot"></span> ' + txt;
  }
  renderTarjetasEv(lista);
}

function renderTarjetasEv(lista) {
  var grid = document.getElementById('contenedorTarjetasEv');
  if (!grid) return;

  if (!lista || lista.length === 0) {
    grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">No hay eventualidades para los filtros seleccionados</div>';
    return;
  }

  var html = '';
  lista.forEach(function(ev) {
    var id = ev.id || ev.Id;
    var proId = ev.profesionalId || ev.ProfesionalId || ev.profesional;
    var proNombre = ev.profesionalNombre || ev.ProfesionalNombre || mapaProEv[proId] || ('Profesional #' + proId);
    var iniciales = proNombre.split(' ').slice(0, 2).map(function(x) { return x.charAt(0).toUpperCase(); }).join('') || 'EV';

    var motivoVal = String(ev.motivo !== undefined ? ev.motivo : ev.Motivo);
    var motInfo = CATALOGO_MOTIVOS[motivoVal] || { label: ev.motivoNombre || ('Motivo #' + motivoVal), icono: '📌', color: 'badge-blue', borde: '#38bdf8' };
    var rango = extraerRangoEv(ev);
    var iniTxt = rango.ini ? formatFecha(rango.ini, true) : '—';
    var finTxt = rango.fin ? formatFecha(rango.fin, true) : '—';
    var obs = ev.observacion || ev.Observacion || 'Sin observaciones';

    html +=
      '<div class="ev-card" style="border-left-color:' + motInfo.borde + ';">' +
        '<div class="ev-card-head">' +
          '<div style="display:flex;align-items:center;gap:0.75rem;">' +
            '<div class="ev-avatar">' + iniciales + '</div>' +
            '<div>' +
              '<div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">' + proNombre + '</div>' +
              '<div style="font-size:0.75rem;color:var(--text-muted);">Novedad #' + id + '</div>' +
            '</div>' +
          '</div>' +
          '<span class="badge ' + motInfo.color + '">' + motInfo.icono + ' ' + motInfo.label + '</span>' +
        '</div>' +
        '<div class="ev-rango-box">' +
          '<div><div style="font-size:0.7rem;color:var(--text-muted);">🟢 DESDE</div><strong class="font-mono">' + iniTxt + '</strong></div>' +
          '<div><div style="font-size:0.7rem;color:var(--text-muted);">🔴 HASTA</div><strong class="font-mono">' + finTxt + '</strong></div>' +
        '</div>' +
        '<div style="font-size:0.82rem;color:var(--text-secondary);">📝 ' + obs + '</div>' +
        '<div class="ev-card-actions">' +
          '<button class="btn btn-warning btn-sm" onclick="abrirEditarEv(' + id + ')">✏️ Editar</button>' +
          '<button class="btn btn-danger btn-sm" onclick="eliminarEv(' + id + ')">🗑️ Eliminar</button>' +
        '</div>' +
      '</div>';
  });

  grid.innerHTML = html;
}

function renderTablaEv(lista) {
  var tbody = document.getElementById('bodyEv');
  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">No hay eventualidades registradas</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(ev) {
    var id = ev.id || ev.Id;
    var proId = ev.profesionalId || ev.ProfesionalId || ev.profesional;
    var proNombre = ev.profesionalNombre || ev.ProfesionalNombre || mapaProEv[proId] || ('Profesional #' + proId);

    var motivoVal = String(ev.motivo !== undefined ? ev.motivo : ev.Motivo);
    var motInfo = CATALOGO_MOTIVOS[motivoVal] || { label: ev.motivoNombre || ('Motivo #' + motivoVal), icono: '📌', color: 'badge-blue' };

    var rango = extraerRangoEv(ev);
    var iniTxt = rango.ini ? formatFecha(rango.ini, true) : '—';
    var finTxt = rango.fin ? formatFecha(rango.fin, true) : '—';
    var obs = ev.observacion || ev.Observacion || '—';

    html +=
      '<tr>' +
        '<td><strong>' + proNombre + '</strong></td>' +
        '<td><span class="badge ' + motInfo.color + '">' + motInfo.icono + ' ' + motInfo.label + '</span></td>' +
        '<td><span class="font-mono">' + iniTxt + '</span></td>' +
        '<td><span class="font-mono">' + finTxt + '</span></td>' +
        '<td style="max-width:220px;color:var(--text-secondary);">' + obs + '</td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditarEv(' + id + ')" title="Editar">✏️</button>' +
            '<button class="btn btn-danger btn-sm" onclick="eliminarEv(' + id + ')" title="Eliminar">🗑️</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;
}

/* ---------------------------------------------------------
   PERÍODOS DINÁMICOS
   --------------------------------------------------------- */
window.agregarPeriodo = function(iniVal, finVal) {
  secuenciaPeriodo++;
  var idx = secuenciaPeriodo;
  var contenedor = document.getElementById('contenedorPeriodos');

  var div = document.createElement('div');
  div.className = 'form-row periodo-row';
  div.id = 'periodo_' + idx;
  div.style.cssText = 'background:rgba(255,255,255,0.02);padding:0.75rem;border-radius:var(--radius-md);border:1px solid var(--border-color);margin-bottom:0.75rem;align-items:flex-end;';

  div.innerHTML =
    '<div class="form-group" style="flex:1;margin-bottom:0;">' +
      '<label class="form-label" style="font-size:0.75rem;">Fecha y Hora Inicio *</label>' +
      '<input type="datetime-local" class="input-ini-periodo" value="' + (iniVal || '') + '" required />' +
    '</div>' +
    '<div class="form-group" style="flex:1;margin-bottom:0;">' +
      '<label class="form-label" style="font-size:0.75rem;">Fecha y Hora Fin *</label>' +
      '<input type="datetime-local" class="input-fin-periodo" value="' + (finVal || '') + '" required />' +
    '</div>' +
    '<button type="button" class="btn btn-danger btn-sm" style="height:38px;padding:0 0.75rem;" onclick="eliminarFilaPeriodo(' + idx + ')">✕</button>';

  contenedor.appendChild(div);
};

window.eliminarFilaPeriodo = function(idx) {
  var filas = document.querySelectorAll('.periodo-row');
  if (filas.length <= 1) {
    showToast('Debe existir al menos un período de fecha.', 'warning');
    return;
  }
  var fila = document.getElementById('periodo_' + idx);
  if (fila) fila.remove();
};

function recogerPeriodos() {
  var filas = document.querySelectorAll('.periodo-row');
  var lista = [];
  filas.forEach(function(f) {
    var ini = f.querySelector('.input-ini-periodo').value;
    var fin = f.querySelector('.input-fin-periodo').value;
    if (ini && fin) {
      lista.push({
        FechaInicio: ini.length === 16 ? ini + ':00' : ini,
        FechaFin: fin.length === 16 ? fin + ':00' : fin
      });
    }
  });
  return lista;
}

document.getElementById('btnAgregarPeriodo').addEventListener('click', function() {
  window.agregarPeriodo();
});

/* ---------------------------------------------------------
   MODALES CREAR / EDITAR
   --------------------------------------------------------- */
document.getElementById('btnNuevaEventualidad').addEventListener('click', function() {
  ausenciaEnEdicion = null;
  document.getElementById('modalEvTitulo').textContent = 'Registrar Nueva Eventualidad';
  limpiarFormulario('formEv');
  document.getElementById('evId').value = '';
  document.getElementById('contenedorPeriodos').innerHTML = '';
  secuenciaPeriodo = 0;

  var manana = new Date();
  manana.setDate(manana.getDate() + 1);
  var yyyy = manana.getFullYear();
  var mm = String(manana.getMonth() + 1).padStart(2, '0');
  var dd = String(manana.getDate()).padStart(2, '0');
  var fechaIso = yyyy + '-' + mm + '-' + dd;
  window.agregarPeriodo(fechaIso + 'T08:00', fechaIso + 'T17:00');

  limpiarErroresEv();
  document.getElementById('modalEv').classList.remove('hidden');
});

function abrirEditarEv(id) {
  var ev = cacheEventualidades.find(function(item) { return (item.id || item.Id) == id; });
  if (!ev) return;

  ausenciaEnEdicion = ev;
  document.getElementById('modalEvTitulo').textContent = 'Editar Eventualidad #' + id;
  document.getElementById('evId').value = id;

  var proId = ev.profesionalId || ev.ProfesionalId || ev.profesional;
  if (proId) document.getElementById('evProfesional').value = proId;

  document.getElementById('evMotivo').value = ev.motivo !== undefined ? ev.motivo : (ev.Motivo || 1);
  document.getElementById('evObservacion').value = ev.observacion || ev.Observacion || '';

  document.getElementById('contenedorPeriodos').innerHTML = '';
  secuenciaPeriodo = 0;

  var rango = extraerRangoEv(ev);
  if (rango.periodos && rango.periodos.length > 0) {
    rango.periodos.forEach(function(p) {
      var ini = (p.fechaInicio || p.FechaInicio || '').substring(0, 16);
      var fin = (p.fechaFin || p.FechaFin || '').substring(0, 16);
      window.agregarPeriodo(ini, fin);
    });
  } else if (rango.ini || rango.fin) {
    window.agregarPeriodo(String(rango.ini).substring(0, 16), String(rango.fin).substring(0, 16));
  } else {
    window.agregarPeriodo();
  }

  limpiarErroresEv();
  document.getElementById('modalEv').classList.remove('hidden');
}

function cerrarModalEv() {
  document.getElementById('modalEv').classList.add('hidden');
  ausenciaEnEdicion = null;
}

window.abrirEditarEv = abrirEditarEv;
window.eliminarEv = eliminarEv;
window.cerrarModalEv = cerrarModalEv;

/* ---------------------------------------------------------
   GUARDAR EVENTUALIDAD
   --------------------------------------------------------- */
document.getElementById('btnGuardarEv').addEventListener('click', function() {
  var id = document.getElementById('evId').value;
  var proId = document.getElementById('evProfesional').value;
  var motivo = document.getElementById('evMotivo').value;
  var obs = document.getElementById('evObservacion').value.trim();

  limpiarErroresEv();
  var hayError = false;
  if (!proId) { document.getElementById('errEvPro').classList.add('visible'); hayError = true; }
  if (!motivo) { document.getElementById('errEvMotivo').classList.add('visible'); hayError = true; }
  if (hayError) return;

  var periodos = recogerPeriodos();
  if (periodos.length === 0) {
    showToast('Debes ingresar al menos un rango de fecha y hora.', 'warning');
    return;
  }

  for (var i = 0; i < periodos.length; i++) {
    if (periodos[i].FechaInicio >= periodos[i].FechaFin) {
      showToast('La fecha y hora de inicio debe ser anterior a la de fin.', 'error');
      return;
    }
  }

  var btn = document.getElementById('btnGuardarEv');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  var promesa;
  if (ausenciaEnEdicion) {
    var payloadEditar = {
      ProfesionalId: parseInt(proId, 10),
      Motivo: parseInt(motivo, 10),
      FechaInicio: periodos[0].FechaInicio,
      FechaFin: periodos[0].FechaFin,
      Observacion: obs || 'Sin observaciones adicionales'
    };
    promesa = apiFetch('/api/eventualidades/' + id, { method: 'PUT', body: payloadEditar });
  } else {
    var payloadLote = {
      ProfesionalId: parseInt(proId, 10),
      Motivo: parseInt(motivo, 10),
      Observacion: obs || 'Sin observaciones adicionales',
      Periodos: periodos
    };
    var payloadPlano = {
      ProfesionalId: parseInt(proId, 10),
      Motivo: parseInt(motivo, 10),
      FechaInicio: periodos[0].FechaInicio,
      FechaFin: periodos[0].FechaFin,
      Observacion: obs || 'Sin observaciones adicionales',
      Periodos: periodos
    };
    var intentosEv = [
      { url: '/api/eventualidades/lote', body: payloadLote },
      { url: '/api/eventualidades/masivo', body: payloadLote },
      { url: '/api/eventualidades', body: payloadPlano }
    ];
    function intentarCrearEv(idx) {
      var intento = intentosEv[idx];
      return apiFetch(intento.url, { method: 'POST', body: intento.body })
        .then(function(r) {
          if ((r.status === 404 || r.status === 405) && idx + 1 < intentosEv.length) {
            return intentarCrearEv(idx + 1);
          }
          return r;
        });
    }
    promesa = intentarCrearEv(0);
  }

  promesa
    .then(function(r) { return parseResponse(r); })
    .then(function() {
      showToast('Eventualidad ' + (ausenciaEnEdicion ? 'actualizada' : 'registrada') + ' con éxito', 'success');
      cerrarModalEv();
      cargarListaEventualidades();
      comprobarCitasAfectadas(parseInt(proId, 10), periodos);
    })
    .catch(function(err) {
      showToast('Error al guardar eventualidad: ' + err.message, 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar';
    });
});

function comprobarCitasAfectadas(profesionalId, periodos) {
  apiFetch('/api/reservas')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var reservas = Array.isArray(data) ? data : (data.data || []);
      var afectadas = [];
      reservas.forEach(function(res) {
        var pId = (res.profesional && (res.profesional.id || res.profesional.Id)) || res.profesionalId || res.ProfesionalId;
        var est = String(res.estado || res.Estado || '').toUpperCase();
        if (pId == profesionalId && est !== 'CANCELADA') {
          var fRes = res.fecha || res.Fecha || '';
          periodos.forEach(function(per) {
            if (fRes >= per.FechaInicio && fRes <= per.FechaFin) afectadas.push(res);
          });
        }
      });
      if (afectadas.length > 0) {
        showToast('⚠️ Atención: Hay ' + afectadas.length + ' reserva(s) activa(s) que coinciden con este período.', 'warning', 7000);
      }
    })
    .catch(function() {});
}

function eliminarEv(id) {
  showConfirm(
    '¿Estás seguro de eliminar la eventualidad #' + id + '?',
    function() {
      apiFetch('/api/eventualidades/' + id, { method: 'DELETE' })
        .then(function(r) { return parseResponse(r); })
        .then(function() {
          showToast('Eventualidad eliminada con éxito', 'success');
          cargarListaEventualidades();
        })
        .catch(function(err) {
          showToast('Error al eliminar eventualidad: ' + err.message, 'error');
        });
    },
    'Eliminar Eventualidad'
  );
}

function limpiarErroresEv() {
  ['evProfesional', 'evMotivo'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('error');
  });
  ['errEvPro', 'errEvMotivo'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });
}

cargarProfesionalesParaEv().then(function() {
  cargarListaEventualidades();
});
