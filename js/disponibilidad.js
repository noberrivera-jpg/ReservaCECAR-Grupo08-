/* =========================================================
   disponibilidad.js – Explorador de turnos y agenda diaria
   ReservaCECAR – Centro de Servicios
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var cacheServiciosDisp = [];
var cacheProfesionalesDisp = [];
var mapaServiciosDisp = {};
var mapaServiciosPorEsp = {};
var mapaEspecialidadesDisp = {};
var mapaProDisp = {};
var mapaProInfoDisp = {};

function formatearFechaLocalISO(d) {
  var yyyy = d.getFullYear();
  var mm = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  return yyyy + '-' + mm + '-' + dd;
}

function obtenerHoyLocal() {
  return formatearFechaLocalISO(new Date());
}

function esTurnoPasado(fechaIso, horaStr) {
  var hoy = obtenerHoyLocal();
  if (fechaIso < hoy) return true;
  if (fechaIso > hoy) return false;
  var hhmm = formatHora(horaStr);
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return false;
  var ahora = new Date();
  var actualMin = ahora.getHours() * 60 + ahora.getMinutes();
  var partes = hhmm.split(':');
  var turnoMin = (parseInt(partes[0], 10) * 60) + parseInt(partes[1], 10);
  return turnoMin <= actualMin;
}

/* Inicializar fecha hoy + botones rápidos Hoy / Mañana / +2 días */
var hoyLocal = obtenerHoyLocal();
var inputFechaDisp = document.getElementById('dispFecha');
inputFechaDisp.value = hoyLocal;
inputFechaDisp.min = hoyLocal;

function actualizarBotonesRapidos() {
  var val = inputFechaDisp.value;
  document.querySelectorAll('.quick-date-btn').forEach(function(btn) {
    var offset = parseInt(btn.getAttribute('data-offset'), 10);
    var d = new Date();
    d.setDate(d.getDate() + offset);
    btn.classList.toggle('active', formatearFechaLocalISO(d) === val);
  });
}

document.querySelectorAll('.quick-date-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    var offset = parseInt(this.getAttribute('data-offset'), 10);
    var d = new Date();
    d.setDate(d.getDate() + offset);
    inputFechaDisp.value = formatearFechaLocalISO(d);
    actualizarBotonesRapidos();
    ocultarResultadosDisp();
  });
});

inputFechaDisp.addEventListener('change', function() {
  if (this.value && this.value < hoyLocal) {
    this.value = hoyLocal;
    showToast('No puedes seleccionar una fecha anterior al día de hoy.', 'warning');
  }
  actualizarBotonesRapidos();
  ocultarResultadosDisp();
});

/* Preview del servicio seleccionado */
document.getElementById('dispServicio').addEventListener('change', function() {
  var sid = this.value;
  var box = document.getElementById('srvPreviewBox');
  if (!sid) {
    box.classList.add('hidden');
  } else {
    var srv = cacheServiciosDisp.find(function(s) { return String(s.id || s.Id || s.servicioId) === String(sid); });
    if (srv) {
      document.getElementById('srvPrevDur').textContent = srv.duracion || srv.Duracion || 30;
      document.getElementById('srvPrevPrecio').textContent = formatPrecio(srv.precio || srv.Precio || 0);
      box.classList.remove('hidden');
    }
  }
  ocultarResultadosDisp();
});

document.getElementById('dispProfesional').addEventListener('change', ocultarResultadosDisp);

function ocultarResultadosDisp(mostrarInicial) {
  document.getElementById('seccionResultados').classList.add('hidden');
  document.getElementById('seccionAgenda').classList.add('hidden');
  document.getElementById('sinDisponibilidad').classList.add('hidden');
  var ini = document.getElementById('estadoInicialDisp');
  if (ini) ini.classList.toggle('hidden', mostrarInicial === false);
}

/* ---------------------------------------------------------
   CARGAR SERVICIOS, ESPECIALIDADES Y PROFESIONALES
   --------------------------------------------------------- */
function cargarFiltrosDisponibilidad() {
  apiFetch('/api/especialidades')
    .then(function(r) { return parseResponse(r); })
    .catch(function() { return apiFetch('/api/Especialidades').then(function(r) { return parseResponse(r); }); })
    .then(function(data) {
      var arr = Array.isArray(data) ? data : (data && (data.data || data.items) ? (data.data || data.items) : []);
      arr.forEach(function(e) {
        var id = e.id || e.Id || e.especialidadId;
        var nom = e.nombre || e.Nombre || '';
        if (id) mapaEspecialidadesDisp[id] = nom;
      });
    })
    .catch(function() {});

  apiFetch('/api/servicios')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheServiciosDisp = Array.isArray(data) ? data : (data.data || []);
      mapaServiciosDisp = {};
      mapaServiciosPorEsp = {};
      var items = cacheServiciosDisp.filter(function(s) {
        return (s.activo !== false && s.Activo !== false && s.estado !== false && s.Estado !== false);
      }).map(function(s) {
        var id = s.id || s.Id || s.servicioId;
        var nom = s.nombre || s.Nombre || '';
        var espId = s.especialidadId || s.EspecialidadId || s.especialidad || s.Especialidad;
        mapaServiciosDisp[id] = nom;
        if (espId) {
          if (!mapaServiciosPorEsp[espId]) mapaServiciosPorEsp[espId] = [];
          mapaServiciosPorEsp[espId].push(nom);
        }
        return {
          id: id,
          nombre: nom + ' (' + (s.duracion || s.Duracion || 30) + ' min · ' + formatPrecio(s.precio || s.Precio || 0) + ')'
        };
      });
      fillSelect('dispServicio', items, 'id', 'nombre', 'Selecciona un servicio...');
    })
    .catch(function(err) {
      console.warn('Error cargando servicios en disponibilidad:', err);
    });

  apiFetch('/api/Profesionales?soloActivos=true')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheProfesionalesDisp = Array.isArray(data) ? data : (data.data || []);
      mapaProDisp = {};
      mapaProInfoDisp = {};
      var items = cacheProfesionalesDisp.filter(function(p) {
        return p.estado !== false && p.Estado !== false && p.activo !== false && p.Activo !== false;
      }).map(function(p) {
        var id = p.id || p.Id || p.profesionalId;
        var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
        var espId = p.especialidadId || p.EspecialidadId || p.especialidad || p.Especialidad;
        var espNom = p.especialidadNombre || p.EspecialidadNombre || mapaEspecialidadesDisp[espId] || '';
        mapaProDisp[id] = nom;
        mapaProInfoDisp[id] = { nombre: nom, espId: espId, espNombre: espNom };
        return { id: id, nombre: nom };
      });
      fillSelect('dispProfesional', items, 'id', 'nombre', 'Todos (Asignación automática)');
    })
    .catch(function(err) {
      console.warn('Error cargando profesionales en disponibilidad:', err);
    });
}

/* ---------------------------------------------------------
   CONSULTAR DISPONIBILIDAD (GET /api/agenda?fecha=...&servicioId=...)
   --------------------------------------------------------- */
document.getElementById('btnConsultarDisp').addEventListener('click', function() {
  var fecha = inputFechaDisp.value;
  var servicioId = document.getElementById('dispServicio').value;
  var proId = document.getElementById('dispProfesional').value;

  document.getElementById('errDispFecha').classList.remove('visible');
  document.getElementById('dispFecha').classList.remove('error');
  document.getElementById('errDispServicio').classList.remove('visible');
  document.getElementById('dispServicio').classList.remove('error');

  var hayError = false;
  if (!fecha || fecha < hoyLocal) {
    document.getElementById('errDispFecha').classList.add('visible');
    document.getElementById('dispFecha').classList.add('error');
    hayError = true;
  }
  if (!servicioId) {
    document.getElementById('errDispServicio').classList.add('visible');
    document.getElementById('dispServicio').classList.add('error');
    hayError = true;
  }
  if (hayError) {
    showToast('Fecha y Servicio son obligatorios para consultar disponibilidad.', 'warning');
    return;
  }

  ocultarResultadosDisp(false);
  showLoading();

  var url = '/api/agenda?fecha=' + encodeURIComponent(fecha) + '&servicioId=' + encodeURIComponent(servicioId);
  if (proId) url += '&profesionalId=' + encodeURIComponent(proId);

  apiFetch(url)
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      hideLoading();
      var slots = Array.isArray(data) ? data : (data.slots || data.horarios || data.disponibilidad || data.data || []);
      var futuros = (slots || []).filter(function(item) {
        var hRaw = extraerHoraSlot(item);
        return !esTurnoPasado(fecha, hRaw);
      });

      if (futuros.length === 0) {
        document.getElementById('sinDisponibilidad').classList.remove('hidden');
        return;
      }

      document.getElementById('servicioConsultado').textContent = mapaServiciosDisp[servicioId] || 'Servicio';
      document.getElementById('fechaConsultada').textContent = formatFecha(fecha);
      document.getElementById('totalSlots').innerHTML = '<span class="pulse-dot green-dot"></span> ' + futuros.length + ' horario(s) libre(s)';
      document.getElementById('seccionResultados').classList.remove('hidden');
      renderSlotsDisponibles(futuros, fecha, servicioId, proId);
    })
    .catch(function(err) {
      hideLoading();
      showToast('Sin disponibilidad: ' + err.message, 'info', 5000);
      document.getElementById('sinDisponibilidad').classList.remove('hidden');
    });
});

function extraerHoraSlot(slot) {
  if (typeof slot === 'string' || typeof slot === 'number') return String(slot);
  if (!slot || typeof slot !== 'object') return '';
  var horaRaw = slot.hora || slot.Hora || slot.horaDisponible || slot.HoraDisponible ||
                slot.horaInicio || slot.HoraInicio || slot.desde || slot.Desde ||
                slot.fechaHora || slot.FechaHora || slot.fechaHoraInicio ||
                slot.FechaHoraInicio || slot.inicio || slot.Inicio ||
                slot.horario || slot.Horario || slot.slot || slot.Slot ||
                slot.startTime || slot.StartTime || slot.time || slot.Time ||
                slot.fecha || slot.Fecha || '';
  if (horaRaw && typeof horaRaw === 'object') {
    horaRaw = extraerHoraSlot(horaRaw);
  }
  if (!horaRaw) {
    var vals = Object.values(slot);
    for (var i = 0; i < vals.length; i++) {
      var val = vals[i];
      if (val && typeof val === 'object') {
        var sub = extraerHoraSlot(val);
        if (sub) { horaRaw = sub; break; }
      } else {
        var v = String(val || '');
        if (/(\d{1,2}:\d{2}(?::\d{2})?)/.test(v)) {
          horaRaw = v;
          break;
        }
      }
    }
  }
  return horaRaw ? String(horaRaw) : '';
}

function renderSlotsDisponibles(slots, fecha, servicioId, proIdFiltro) {
  var grid = document.getElementById('slotsGrid');
  grid.innerHTML = '';

  var paletas = [
    { bg: 'rgba(34,211,238,0.08)', border: 'rgba(34,211,238,0.32)', accent: 'var(--accent-blue)' },
    { bg: 'rgba(129,140,248,0.08)', border: 'rgba(129,140,248,0.32)', accent: '#818cf8' },
    { bg: 'rgba(52,211,153,0.08)', border: 'rgba(52,211,153,0.32)', accent: '#34d399' },
    { bg: 'rgba(251,191,36,0.08)', border: 'rgba(251,191,36,0.32)', accent: '#fbbf24' }
  ];

  slots.forEach(function(slot, idx) {
    var horaRaw = extraerHoraSlot(slot);
    var horaBonita = horaRaw ? formatearHora12h(horaRaw) : '—';
    var hhmm = formatHora(horaRaw);
    var isoDateTime = fecha + 'T' + hhmm;

    var proId = (typeof slot === 'object' ? (slot.profesionalId || slot.ProfesionalId) : null) || proIdFiltro || '';
    var proDeObjeto = '';
    if (typeof slot === 'object') {
      var cand = slot.profesionalNombre || slot.ProfesionalNombre || extraerTextoEntidad(slot.profesional || slot.Profesional, 'nombres');
      if (cand && cand !== '—') proDeObjeto = cand;
    }
    var proNombre = proDeObjeto || mapaProDisp[proId] || (proId ? 'Prof. #' + proId : 'Asignación automática');

    var srvDeObjeto = '';
    if (typeof slot === 'object') {
      var candSrv = slot.servicioNombre || slot.ServicioNombre || extraerTextoEntidad(slot.servicio || slot.Servicio, 'nombre');
      if (candSrv && candSrv !== '—') srvDeObjeto = candSrv;
    }
    var srvNombre = srvDeObjeto || mapaServiciosDisp[servicioId] || '';

    var color = paletas[idx % paletas.length];
    var card = document.createElement('div');
    card.className = 'slot-card';
    card.style.cssText = 'background:' + color.bg + ';border-color:' + color.border + ';';

    card.innerHTML =
      '<div style="text-align:center;padding:0.25rem 0 0.75rem;">' +
        '<div style="font-size:0.65rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;margin-bottom:0.3rem;">⏰ Turno libre</div>' +
        '<div style="font-size:1.55rem;font-weight:900;letter-spacing:-0.03em;color:' + color.accent + ';font-family:var(--font-mono,monospace);line-height:1.1;">' + horaBonita + '</div>' +
      '</div>' +
      '<div style="border-top:1px solid rgba(255,255,255,0.06);padding-top:0.7rem;margin-bottom:0.8rem;">' +
        '<div style="font-size:0.8rem;color:var(--text-primary);font-weight:600;text-align:center;">👤 ' + proNombre + '</div>' +
        (srvNombre ? '<div style="font-size:0.72rem;color:var(--text-muted);text-align:center;margin-top:0.25rem;">🛎️ ' + srvNombre + '</div>' : '') +
      '</div>' +
      '<button type="button" class="btn btn-primary btn-sm" style="width:100%;font-weight:700;">Agendar este turno →</button>';

    card.querySelector('button').addEventListener('click', function(e) {
      e.stopPropagation();
      sessionStorage.setItem('slotSeleccionado', JSON.stringify({
        fecha: isoDateTime,
        servicioId: servicioId,
        profesionalId: proId
      }));
      window.location.href = 'reservas.html';
    });

    grid.appendChild(card);
  });
}

/* ---------------------------------------------------------
   VER AGENDA COMPLETA DEL DÍA (GET /api/agenda/{fecha})
   --------------------------------------------------------- */
document.getElementById('btnConsultarAgenda').addEventListener('click', function() {
  var fecha = inputFechaDisp.value;
  document.getElementById('errDispFecha').classList.remove('visible');
  document.getElementById('dispFecha').classList.remove('error');

  if (!fecha) {
    document.getElementById('errDispFecha').classList.add('visible');
    document.getElementById('dispFecha').classList.add('error');
    return;
  }

  ocultarResultadosDisp(false);
  showLoading();

  Promise.all([
    apiFetch('/api/agenda/' + encodeURIComponent(fecha)).then(function(r) { return parseResponse(r); }),
    apiFetch('/api/eventualidades').then(function(r) { return parseResponse(r); }).catch(function() { return []; })
  ])
    .then(function(res) {
      hideLoading();
      var data = res[0];
      var evData = res[1];
      var citas = Array.isArray(data) ? data : (data.agenda || data.citas || data.data || []);
      var eventualidades = Array.isArray(evData) ? evData : (evData && (evData.data || evData.items) ? (evData.data || evData.items) : []);

      document.getElementById('fechaAgenda').textContent = formatFecha(fecha);
      document.getElementById('totalAgendaDia').innerHTML = '<span class="pulse-dot green-dot"></span> ' + citas.length + ' profesional(es)';
      document.getElementById('seccionAgenda').classList.remove('hidden');
      renderAgendaDiaTarjetas(citas, fecha, eventualidades);
    })
    .catch(function(err) {
      hideLoading();
      document.getElementById('fechaAgenda').textContent = formatFecha(fecha);
      document.getElementById('totalAgendaDia').innerHTML = '<span class="pulse-dot yellow-dot"></span> 0 registros';
      document.getElementById('seccionAgenda').classList.remove('hidden');
      renderAgendaDiaTarjetas([], fecha, []);
      showToast('Agenda: ' + err.message, 'info');
    });
});

function buscarEventualidadEnFecha(proId, fechaIso, eventualidades) {
  if (!proId || !Array.isArray(eventualidades)) return null;
  for (var i = 0; i < eventualidades.length; i++) {
    var ev = eventualidades[i];
    var eProId = ev.profesionalId || ev.ProfesionalId || ev.profesional;
    if (String(eProId) !== String(proId)) continue;

    var periodos = ev.periodos || ev.Periodos || [];
    if (periodos.length > 0) {
      for (var j = 0; j < periodos.length; j++) {
        var pIni = String(periodos[j].fechaInicio || periodos[j].FechaInicio || '').substring(0, 10);
        var pFin = String(periodos[j].fechaFin || periodos[j].FechaFin || '').substring(0, 10);
        if (pIni && pFin && fechaIso >= pIni && fechaIso <= pFin) return ev;
      }
    } else {
      var fIni = String(ev.fechaInicio || ev.FechaInicio || '').substring(0, 10);
      var fFin = String(ev.fechaFin || ev.FechaFin || '').substring(0, 10);
      if (fIni && fFin && fechaIso >= fIni && fechaIso <= fFin) return ev;
    }
  }
  return null;
}

function extraerListaHorasAgenda(c) {
  if (!c || typeof c !== 'object') return [];
  var arr = c.horariosDisponibles || c.HorariosDisponibles || c.horarios || c.Horarios ||
            c.franjas || c.Franjas || c.slots || c.Slots || c.horas || c.Horas;
  if (Array.isArray(arr) && arr.length > 0) {
    return arr.map(function(item) {
      var h = extraerHoraSlot(item);
      return h ? formatearHora12h(h) : '';
    }).filter(Boolean);
  }
  if (c.horaInicio || c.HoraInicio) {
    var h1 = formatearHora12h(c.horaInicio || c.HoraInicio);
    var h2 = (c.horaFin || c.HoraFin) ? (' – ' + formatearHora12h(c.horaFin || c.HoraFin)) : '';
    return [h1 + h2];
  }
  var unica = extraerHoraSlot(c);
  return unica ? [formatearHora12h(unica)] : [];
}

function renderAgendaDiaTarjetas(citas, fechaIso, eventualidades) {
  var listEl = document.getElementById('agendaCardsList');
  if (!citas || citas.length === 0) {
    listEl.innerHTML = '<div class="disp-empty-hero">No hay registros en la agenda para este día.</div>';
    return;
  }

  var html = '';
  citas.forEach(function(c, idx) {
    var proId = c.profesionalId || c.ProfesionalId || '';
    var proCand = c.profesionalNombre || c.ProfesionalNombre || extraerTextoEntidad(c.profesional || c.Profesional, 'nombres');
    var pro = (proCand && proCand !== '—') ? proCand : (mapaProDisp[proId] || (proId ? 'Prof. #' + proId : '—'));
    var iniciales = pro.split(' ').slice(0, 2).map(function(x) { return x.charAt(0).toUpperCase(); }).join('') || 'PR';

    var infoPro = mapaProInfoDisp[proId] || {};
    var espId = c.especialidadId || c.EspecialidadId || infoPro.espId;
    var espNom = c.especialidadNombre || c.EspecialidadNombre || infoPro.espNombre || mapaEspecialidadesDisp[espId] || 'General';

    var srvCand = c.servicioNombre || c.ServicioNombre || extraerTextoEntidad(c.servicio || c.Servicio, 'nombre');
    var listaServicios = (srvCand && srvCand !== '—') ? [srvCand] : (mapaServiciosPorEsp[espId] || []);

    var srvHtml = '';
    if (listaServicios.length > 0) {
      srvHtml = listaServicios.map(function(sNom) {
        return '<span class="badge badge-purple">🛎️ ' + sNom + '</span>';
      }).join('');
    } else {
      srvHtml = '<span class="badge badge-blue">🌟 ' + espNom + '</span>';
    }

    var evActiva = buscarEventualidadEnFecha(proId, fechaIso, eventualidades);
    var estadoHtml;
    if (evActiva) {
      estadoHtml = '<span class="status-pill status-danger"><span class="pulse-dot red-dot"></span>No disponible (Eventualidad)</span>';
    } else if (c.disponible === false || c.Disponible === false) {
      estadoHtml = '<span class="status-pill status-inactive"><span class="pulse-dot red-dot"></span>No disponible</span>';
    } else if (c.estado || c.Estado) {
      estadoHtml = getEstadoReservaBadge(c.estado || c.Estado);
    } else {
      estadoHtml = '<span class="status-pill status-active"><span class="pulse-dot green-dot"></span>Disponible</span>';
    }

    var horas = extraerListaHorasAgenda(c);
    var horasHtml = '';
    if (evActiva) {
      horasHtml = '<span style="font-size:0.8rem;color:#fda4af;">⚠️ Profesional con novedad registrada para esta fecha.</span>';
    } else if (horas.length > 0) {
      var visibles = horas.slice(0, 8);
      horasHtml = visibles.map(function(h) { return '<span class="hour-chip">' + h + '</span>'; }).join('');
      if (horas.length > 8) {
        var extraId = 'extraHoras_' + idx;
        horasHtml += '<span class="hour-chip-more" onclick="document.getElementById(\'' + extraId + '\').style.display=\'contents\';this.style.display=\'none\';">+' + (horas.length - 8) + ' horarios más</span>';
        horasHtml += '<span id="' + extraId + '" style="display:none;">' +
          horas.slice(8).map(function(h) { return '<span class="hour-chip">' + h + '</span>'; }).join('') +
        '</span>';
      }
    } else {
      horasHtml = '<span style="font-size:0.8rem;color:var(--text-muted);">Sin franjas registradas</span>';
    }

    html +=
      '<div class="agenda-pro-card">' +
        '<div class="agenda-pro-header">' +
          '<div class="agenda-pro-id">' +
            '<div class="agenda-pro-avatar">' + iniciales + '</div>' +
            '<div>' +
              '<div style="font-weight:700;font-size:1rem;color:var(--text-primary);">' + pro + '</div>' +
              '<div style="font-size:0.78rem;color:var(--text-muted);">Especialidad: ' + espNom + '</div>' +
            '</div>' +
          '</div>' +
          estadoHtml +
        '</div>' +
        '<div class="agenda-srv-tags">' +
          '<span style="font-size:0.75rem;color:var(--text-muted);font-weight:600;">Servicios:</span>' +
          srvHtml +
        '</div>' +
        '<div class="agenda-hours-chips">' + horasHtml + '</div>' +
      '</div>';
  });

  listEl.innerHTML = html;
}

/* Inicialización */
cargarFiltrosDisponibilidad();
