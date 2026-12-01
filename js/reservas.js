/* =========================================================
   reservas.js – Gestión integral de citas y reservas
   ReservaCECAR – Centro de Servicios
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var tipoCliente = 'registrado';
var cacheServiciosRes = [];
var cacheProfesionalesRes = [];
var cacheClientesRes = [];
var cacheHorariosRes = [];
var cacheReservas = [];
var estadoFiltroChip = '';

var mapaClientesRes = {};
var mapaServiciosRes = {};
var mapaDuracionesRes = {};
var mapaProfesionalesRes = {};
var mapaAlmuerzoRes = {}; // profesionalId → { tiene, inicio (min), fin (min) }

var MESES_CORTOS = ['ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SEP','OCT','NOV','DIC'];

/* ---------------------------------------------------------
   HELPERS DE TIEMPO
   --------------------------------------------------------- */

/** Convierte "HH:mm" a minutos desde medianoche */
function convertirHoraAMinutos(hhmm) {
  var partes = String(hhmm || '00:00').split(':');
  var h = parseInt(partes[0], 10) || 0;
  var m = parseInt(partes[1], 10) || 0;
  return h * 60 + m;
}

/** Extrae HH:mm de un datetime-local "YYYY-MM-DDTHH:mm" sin usar new Date() */
function extraerHoraDeInput(datetimeLocal) {
  if (!datetimeLocal) return null;
  var str = String(datetimeLocal).trim();
  var idx = str.indexOf('T');
  if (idx !== -1) {
    return str.substring(idx + 1, idx + 6); // "HH:mm"
  }
  // Si es solo hora
  if (/^\d{2}:\d{2}/.test(str)) return str.substring(0, 5);
  return null;
}

/** Extrae solo la parte hora de un string ISO y la convierte a minutos */
function minutosDeInput(datetimeLocal) {
  var hhmm = extraerHoraDeInput(datetimeLocal);
  if (!hhmm) return -1;
  return convertirHoraAMinutos(hhmm);
}

/** Convierte minutos a formato "h:mm a. m. / p. m." */
function minutosA12h(totalMin) {
  var h = Math.floor(totalMin / 60) % 24;
  var m = totalMin % 60;
  var ampm = h >= 12 ? 'p. m.' : 'a. m.';
  var h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return h12 + ':' + String(m).padStart(2, '0') + ' ' + ampm;
}

/** Extrae la hora corta HH:mm de cualquier string que contenga hora */
function extraerHoraCorta(h) {
  if (!h) return '';
  var s = String(h).trim();
  if (s.indexOf('T') !== -1) s = s.split('T')[1];
  return s.substring(0, 5);
}

/* ---------------------------------------------------------
   VALIDACIÓN DE HORARIO DE ALMUERZO
   --------------------------------------------------------- */

/**
 * Obtiene datos de almuerzo para un profesional y día de la semana.
 * diaSemana: 0=dom,1=lun,...,6=sab (JS Date) → se convierte a 1=lun,...,7=dom (API)
 */
function obtenerAlmuerzoProfesional(profId, diaSemanaJS) {
  if (!profId || !cacheHorariosRes || cacheHorariosRes.length === 0) return null;

  // Convertir de JS (0=dom) a API (1=lun...7=dom)
  var diaApi = diaSemanaJS === 0 ? 7 : diaSemanaJS;

  var horario = cacheHorariosRes.find(function(h) {
    var hProId = String(h.profesionalId || h.ProfesionalId || h.profesional || h.Profesional || '');
    var hDia = String(h.diaSemana !== undefined ? h.diaSemana : h.DiaSemana);
    return hProId === String(profId) && hDia === String(diaApi);
  });

  if (!horario) return null;

  var tieneAlm = (horario.tieneAlmuerzo === true || horario.TieneAlmuerzo === true);
  if (!tieneAlm) return { tiene: false, inicio: 0, fin: 0, horaInicio: '', horaFin: '' };

  var iniAlm = extraerHoraCorta(horario.inicioAlmuerzo || horario.InicioAlmuerzo || horario.horaInicioAlmuerzo || horario.HoraInicioAlmuerzo || '');
  var finAlm = extraerHoraCorta(horario.finAlmuerzo || horario.FinAlmuerzo || horario.horaFinAlmuerzo || horario.HoraFinAlmuerzo || '');

  return {
    tiene: true,
    inicio: convertirHoraAMinutos(iniAlm),
    fin: convertirHoraAMinutos(finAlm),
    horaInicio: iniAlm,
    horaFin: finAlm,
    jornadaInicio: extraerHoraCorta(horario.horaInicio || horario.HoraInicio || ''),
    jornadaFin: extraerHoraCorta(horario.horaFin || horario.HoraFin || '')
  };
}

/**
 * Valida si la cita entra en horario sin chocar con almuerzo.
 * Retorna { valido: bool, mensaje: string, tipo: 'ok'|'warning'|'error' }
 */
function validarHorarioCita(fechaInput, servicioId, profesionalId) {
  var resultado = { valido: true, mensaje: '', tipo: 'ok' };

  if (!fechaInput) return resultado;

  var horaStr = extraerHoraDeInput(fechaInput);
  if (!horaStr) return resultado;

  var inicioMin = convertirHoraAMinutos(horaStr);
  var duracion = mapaDuracionesRes[servicioId] || 30;
  var finMin = inicioMin + duracion;

  // Obtener día de la semana de la fecha seleccionada (sin usar new Date con hora)
  var soloFecha = String(fechaInput).substring(0, 10); // "YYYY-MM-DD"
  var partesFecha = soloFecha.split('-');
  var fechaObj = new Date(parseInt(partesFecha[0], 10), parseInt(partesFecha[1], 10) - 1, parseInt(partesFecha[2], 10));
  var diaSemanaJS = fechaObj.getDay(); // 0=dom, 1=lun...

  if (!profesionalId) {
    // Sin profesional, mostrar solo la info de duración
    resultado.mensaje = '⏱️ Cita de ' + duracion + ' min: ' + minutosA12h(inicioMin) + ' → ' + minutosA12h(finMin);
    resultado.tipo = 'info';
    return resultado;
  }

  var almuerzo = obtenerAlmuerzoProfesional(profesionalId, diaSemanaJS);

  if (!almuerzo) {
    // No se encontró horario para ese día
    resultado.mensaje = '⚠️ No se encontró horario registrado para este profesional en este día.';
    resultado.tipo = 'warning';
    return resultado;
  }

  // Info general de la cita
  var infoTexto = '⏱️ Cita de ' + duracion + ' min: ' + minutosA12h(inicioMin) + ' → ' + minutosA12h(finMin);

  // Validar contra la jornada laboral
  if (almuerzo.jornadaInicio && almuerzo.jornadaFin) {
    var jorIni = convertirHoraAMinutos(almuerzo.jornadaInicio);
    var jorFin = convertirHoraAMinutos(almuerzo.jornadaFin);

    if (inicioMin < jorIni) {
      resultado.valido = false;
      resultado.mensaje = '🚫 La cita empieza antes de la jornada laboral (' + minutosA12h(jorIni) + '). Elige un horario dentro de la jornada.';
      resultado.tipo = 'error';
      return resultado;
    }

    if (finMin > jorFin) {
      resultado.valido = false;
      resultado.mensaje = '🚫 La cita terminaría a las ' + minutosA12h(finMin) + ', que excede la jornada (hasta ' + minutosA12h(jorFin) + '). Elige un horario más temprano.';
      resultado.tipo = 'error';
      return resultado;
    }
  }

  // Validar contra almuerzo
  if (almuerzo.tiene && almuerzo.inicio > 0 && almuerzo.fin > 0) {
    var almIni = almuerzo.inicio;
    var almFin = almuerzo.fin;

    // Verificar solapamiento: la cita se solapa si empieza antes de que termine el almuerzo Y termina después de que empiece
    var seSolapa = (inicioMin < almFin && finMin > almIni);

    if (seSolapa) {
      // Caso 1: La cita empieza durante el almuerzo
      if (inicioMin >= almIni && inicioMin < almFin) {
        resultado.valido = false;
        resultado.mensaje = '🍽️ No disponible — El profesional está almorzando de ' + minutosA12h(almIni) + ' a ' + minutosA12h(almFin) + '. La próxima hora disponible es ' + minutosA12h(almFin) + '.';
        resultado.tipo = 'error';
        return resultado;
      }

      // Caso 2: La cita empieza antes del almuerzo pero la duración la extiende dentro del almuerzo
      if (inicioMin < almIni && finMin > almIni) {
        var maxInicio = almIni - duracion;
        resultado.valido = false;
        resultado.mensaje = '🍽️ La cita de ' + duracion + ' min terminaría a las ' + minutosA12h(finMin) + ', dentro del almuerzo (' + minutosA12h(almIni) + ' – ' + minutosA12h(almFin) + '). Elige una hora hasta las ' + minutosA12h(maxInicio) + ' o desde las ' + minutosA12h(almFin) + '.';
        resultado.tipo = 'error';
        return resultado;
      }
    }

    // Si es válido, mostrar info con dato de almuerzo
    resultado.mensaje = infoTexto + '\n🍽️ Almuerzo del profesional: ' + minutosA12h(almIni) + ' – ' + minutosA12h(almFin);
    resultado.tipo = 'info';
    return resultado;
  }

  // Sin almuerzo, solo info
  resultado.mensaje = infoTexto;
  resultado.tipo = 'info';
  return resultado;
}

/**
 * Muestra/oculta el aviso de validación de horario en un div específico
 */
function mostrarAvisoHorario(divId, resultado) {
  var div = document.getElementById(divId);
  if (!div) return;

  if (!resultado || !resultado.mensaje) {
    div.classList.add('hidden');
    div.innerHTML = '';
    return;
  }

  div.classList.remove('hidden');

  var colores = {
    ok:      { bg: 'rgba(52,211,153,0.12)', border: 'rgba(52,211,153,0.4)', color: '#34d399' },
    info:    { bg: 'rgba(56,189,248,0.12)', border: 'rgba(56,189,248,0.4)', color: '#38bdf8' },
    warning: { bg: 'rgba(251,191,36,0.12)', border: 'rgba(251,191,36,0.4)', color: '#fbbf24' },
    error:   { bg: 'rgba(251,113,133,0.12)', border: 'rgba(251,113,133,0.4)', color: '#fb7185' }
  };

  var c = colores[resultado.tipo] || colores.info;
  div.style.background = c.bg;
  div.style.border = '1px solid ' + c.border;
  div.style.color = c.color;
  div.innerHTML = resultado.mensaje.replace(/\n/g, '<br>');
}

/* ---------------------------------------------------------
   FUNCIONES DE FECHA/HORA ORIGINALES
   --------------------------------------------------------- */
function obtenerAhoraLocalInput() {
  var d = new Date();
  var yyyy = d.getFullYear();
  var mm = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  var hh = String(d.getHours()).padStart(2, '0');
  var min = String(d.getMinutes()).padStart(2, '0');
  return yyyy + '-' + mm + '-' + dd + 'T' + hh + ':' + min;
}

function obtenerSugerenciaHoraFutura() {
  var d = new Date();
  d.setHours(d.getHours() + 1);
  d.setMinutes(0);
  var yyyy = d.getFullYear();
  var mm = String(d.getMonth() + 1).padStart(2, '0');
  var dd = String(d.getDate()).padStart(2, '0');
  var hh = String(d.getHours()).padStart(2, '0');
  return yyyy + '-' + mm + '-' + dd + 'T' + hh + ':00';
}

function esFechaHoraFutura(fechaTimeStr) {
  if (!fechaTimeStr) return false;
  // Parsear manualmente para evitar desfases de timezone
  var str = String(fechaTimeStr).trim();
  var partes = str.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!partes) return false;
  var seleccion = new Date(
    parseInt(partes[1], 10),
    parseInt(partes[2], 10) - 1,
    parseInt(partes[3], 10),
    parseInt(partes[4], 10),
    parseInt(partes[5], 10)
  );
  if (isNaN(seleccion.getTime())) return false;
  return seleccion.getTime() > Date.now();
}

/* Cambio de vista Tarjetas / Tabla */
document.getElementById('btnVistaTarjetasRes').addEventListener('click', function() {
  this.classList.add('active');
  document.getElementById('btnVistaTablaRes').classList.remove('active');
  document.getElementById('contenedorTarjetasReservas').classList.remove('hidden');
  document.getElementById('contenedorTablaReservas').classList.add('hidden');
});

document.getElementById('btnVistaTablaRes').addEventListener('click', function() {
  this.classList.add('active');
  document.getElementById('btnVistaTarjetasRes').classList.remove('active');
  document.getElementById('contenedorTablaReservas').classList.remove('hidden');
  document.getElementById('contenedorTarjetasReservas').classList.add('hidden');
});

/* Chips de estado */
document.querySelectorAll('#chipsEstadoRes .res-chip').forEach(function(chip) {
  chip.addEventListener('click', function() {
    document.querySelectorAll('#chipsEstadoRes .res-chip').forEach(function(c) { c.classList.remove('active'); });
    this.classList.add('active');
    estadoFiltroChip = this.getAttribute('data-estado') || '';
    aplicarFiltroLocalReservas();
  });
});

document.getElementById('inputBuscarRes').addEventListener('input', aplicarFiltroLocalReservas);

/* ---------------------------------------------------------
   CARGAR DEPENDENCIAS (Clientes, Servicios, Profesionales)
   --------------------------------------------------------- */
function cargarDependenciasReservas() {
  var pCli = apiFetch('/api/clientes')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheClientesRes = Array.isArray(data) ? data : (data.data || []);
      mapaClientesRes = {};
      var items = cacheClientesRes.map(function(c) {
        var id = c.id || c.Id || c.clienteId;
        var nom = ((c.nombres || c.Nombres || '') + ' ' + (c.apellidos || c.Apellidos || '')).trim();
        var doc = c.documento || c.Documento || '';
        mapaClientesRes[id] = nom + (doc ? ' (' + doc + ')' : '');
        return { id: id, nombre: mapaClientesRes[id] };
      });
      fillSelect('selectClienteRes', items, 'id', 'nombre', '-- Selecciona un cliente registrado --');
    })
    .catch(function() {});

  var pSrv = apiFetch('/api/servicios')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheServiciosRes = Array.isArray(data) ? data : (data.data || []);
      mapaServiciosRes = {};
      mapaDuracionesRes = {};
      var items = cacheServiciosRes.map(function(s) {
        var id = s.id || s.Id || s.servicioId;
        var nom = s.nombre || s.Nombre || '';
        var dur = parseInt(s.duracion || s.Duracion || 30, 10) || 30;
        mapaServiciosRes[id] = nom;
        mapaDuracionesRes[id] = dur;
        return { id: id, nombre: nom + ' (' + dur + ' min · ' + formatPrecio(s.precio || s.Precio || 0) + ')' };
      });
      fillSelect('resServicio', items, 'id', 'nombre', 'Selecciona un servicio...');
      fillSelect('editResServicio', items, 'id', 'nombre', 'Selecciona un servicio...');
    })
    .catch(function() {});

  var pHor = apiFetch('/api/horarios-laborales')
    .then(function(r) {
      if (r.status === 404) return apiFetch('/api/horarios-laboral').then(function(r2) { return parseResponse(r2); });
      return parseResponse(r);
    })
    .then(function(data) {
      cacheHorariosRes = Array.isArray(data) ? data : (data && (data.data || data.horarios) ? (data.data || data.horarios) : []);
    })
    .catch(function() { cacheHorariosRes = []; });

  var pPro = apiFetch('/api/Profesionales?soloActivos=true')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheProfesionalesRes = Array.isArray(data) ? data : (data.data || []);
      mapaProfesionalesRes = {};
      var items = cacheProfesionalesRes.filter(function(p) {
        return p.estado !== false && p.Estado !== false && p.activo !== false && p.Activo !== false;
      }).map(function(p) {
        var id = p.id || p.Id || p.profesionalId;
        var nom = ((p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '')).trim();
        mapaProfesionalesRes[id] = nom;
        return { id: id, nombre: nom };
      });
      fillSelect('resProfesional', items, 'id', 'nombre', 'Asignación automática (cualquiera disponible)');
      fillSelect('editResProfesional', items, 'id', 'nombre', 'Sin cambio de profesional');
    })
    .catch(function() {});

  return Promise.all([pCli, pSrv, pPro, pHor]);
}

document.getElementById('selectClienteRes').addEventListener('change', function() {
  var cId = this.value;
  if (!cId) {
    document.getElementById('resClienteId').value = '';
    document.getElementById('infoClienteEncontrado').classList.add('hidden');
    return;
  }
  document.getElementById('resClienteId').value = cId;
  var cli = cacheClientesRes.find(function(c) { return String(c.id || c.Id || c.clienteId) === String(cId); });
  if (cli) {
    var nom = ((cli.nombres || cli.Nombres || '') + ' ' + (cli.apellidos || cli.Apellidos || '')).trim();
    var doc = cli.documento || cli.Documento || '—';
    document.getElementById('nombreClienteEncontrado').textContent = nom;
    document.getElementById('docClienteEncontrado').textContent = 'Documento: ' + doc + ' | ID: #' + cId;
    document.getElementById('infoClienteEncontrado').classList.remove('hidden');
  }
});

/* ---------------------------------------------------------
   VALIDACIÓN EN TIEMPO REAL AL CAMBIAR FECHA/SERVICIO/PROFESIONAL
   --------------------------------------------------------- */
function ejecutarValidacionCrear() {
  var fecha = document.getElementById('resFecha').value;
  var servicioId = document.getElementById('resServicio').value;
  var proId = document.getElementById('resProfesional').value;
  var resultado = validarHorarioCita(fecha, servicioId, proId);
  mostrarAvisoHorario('avisoHorarioCita', resultado);
}

function ejecutarValidacionEditar() {
  var fecha = document.getElementById('editResFecha').value;
  var servicioId = document.getElementById('editResServicio').value;
  var proId = document.getElementById('editResProfesional').value;
  var resultado = validarHorarioCita(fecha, servicioId, proId);
  mostrarAvisoHorario('avisoHorarioEditCita', resultado);
}

// Eventos de validación en tiempo real para formulario de creación
document.getElementById('resFecha').addEventListener('change', ejecutarValidacionCrear);
document.getElementById('resFecha').addEventListener('input', ejecutarValidacionCrear);
document.getElementById('resServicio').addEventListener('change', ejecutarValidacionCrear);
document.getElementById('resProfesional').addEventListener('change', ejecutarValidacionCrear);

// Eventos de validación en tiempo real para formulario de edición
document.getElementById('editResFecha').addEventListener('change', ejecutarValidacionEditar);
document.getElementById('editResFecha').addEventListener('input', ejecutarValidacionEditar);
document.getElementById('editResServicio').addEventListener('change', ejecutarValidacionEditar);
document.getElementById('editResProfesional').addEventListener('change', ejecutarValidacionEditar);

/* ---------------------------------------------------------
   SLOT PRESELECCIONADO DESDE DISPONIBILIDAD
   --------------------------------------------------------- */
function verificarSlotDesdeDisponibilidad() {
  var slotJson = sessionStorage.getItem('slotSeleccionado');
  if (!slotJson) return;
  sessionStorage.removeItem('slotSeleccionado');

  try {
    var slot = JSON.parse(slotJson);
    document.getElementById('btnNuevaReserva').click();
    if (slot.fecha) document.getElementById('resFecha').value = String(slot.fecha).substring(0, 16);
    if (slot.servicioId) document.getElementById('resServicio').value = slot.servicioId;
    if (slot.profesionalId) document.getElementById('resProfesional').value = slot.profesionalId;
    document.getElementById('modalResTitulo').textContent = 'Agendar Turno Seleccionado';
    showToast('Turno preseleccionado desde Disponibilidad', 'info');
    // Disparar validación tras llenar
    ejecutarValidacionCrear();
  } catch (e) {
    console.warn('Error al leer slot transferido:', e);
  }
}

/* ---------------------------------------------------------
   CARGAR RESERVAS
   --------------------------------------------------------- */
function cargarListaReservas() {
  var tbody = document.getElementById('bodyReservas');
  var grid = document.getElementById('contenedorTarjetasReservas');
  tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></td></tr>';
  if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></div>';

  var inicio = document.getElementById('filtroFechaInicio').value;
  var fin = document.getElementById('filtroFechaFin').value;

  var endpoint = '/api/reservas';
  var params = [];
  if (inicio) params.push('FechaInicio=' + encodeURIComponent(inicio));
  if (fin) params.push('FechaFin=' + encodeURIComponent(fin));
  if (params.length > 0) endpoint += '?' + params.join('&');

  apiFetch(endpoint)
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      cacheReservas = Array.isArray(data) ? data : (data.data || data.reservas || []);
      actualizarKPIsReservas(cacheReservas);
      aplicarFiltroLocalReservas();
    })
    .catch(function(err) {
      tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Error al cargar reservas: ' + err.message + '</td></tr>';
      if (grid) grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">Error al cargar reservas: ' + err.message + '</div>';
    });
}

function aplicarFiltroLocalReservas() {
  var q = (document.getElementById('inputBuscarRes').value || '').trim().toLowerCase();
  var filtradas = cacheReservas.filter(function(r) {
    var d = resolverDatosReserva(r);
    var estUpper = String(d.estado || '').toUpperCase();
    var esCan = (estUpper === 'CANCELADA' || estUpper === 'ANULADA');
    if (estadoFiltroChip === 'CANCELADA' && !esCan) return false;
    if (estadoFiltroChip === 'ACTIVA' && esCan) return false;

    if (q) {
      var texto = (d.id + ' ' + d.srvNombre + ' ' + d.cliNombre + ' ' + d.proNombre).toLowerCase();
      if (texto.indexOf(q) === -1) return false;
    }
    return true;
  });
  renderizarReservas(filtradas);
}

document.getElementById('btnFiltrarReservas').addEventListener('click', function() {
  var inicio = document.getElementById('filtroFechaInicio').value;
  var fin = document.getElementById('filtroFechaFin').value;
  if (!inicio && !fin) {
    showToast('Ingresa al menos una fecha para filtrar.', 'info');
    return;
  }
  cargarListaReservas();
});

document.getElementById('btnTodasReservas').addEventListener('click', function() {
  document.getElementById('filtroFechaInicio').value = '';
  document.getElementById('filtroFechaFin').value = '';
  document.getElementById('inputBuscarRes').value = '';
  estadoFiltroChip = '';
  document.querySelectorAll('#chipsEstadoRes .res-chip').forEach(function(c, i) { c.classList.toggle('active', i === 0); });
  cargarListaReservas();
});

/* ---------------------------------------------------------
   RESOLUCIÓN DE NOMBRES Y RENDERIZADO
   --------------------------------------------------------- */
function resolverDatosReserva(r) {
  var id = r.id || r.Id || '—';
  var fRaw = r.fecha || r.Fecha || '';
  var hExtra = r.horaInicio || r.HoraInicio || r.hora || r.Hora || '';

  // Si la fecha tiene "00:00:00" y hay hora aparte, combinarlas correctamente
  if (fRaw && hExtra && String(fRaw).indexOf('00:00:00') !== -1) {
    var soloFecha = String(fRaw).substring(0, 10);
    var soloHora = formatHora(hExtra);
    if (/^\d{2}:\d{2}$/.test(soloHora)) {
      fRaw = soloFecha + 'T' + soloHora + ':00';
    }
  }

  // Usar formatFecha que parsea manualmente (sin new Date) para evitar desfase
  var fechaTexto = formatFecha(fRaw, true);

  var servId = r.servicioId || r.ServicioId || (typeof r.servicio === 'number' ? r.servicio : null);
  var srvNombre = r.servicioNombre || r.ServicioNombre || extraerTextoEntidad(r.servicio || r.Servicio, 'nombre');
  if (srvNombre === '—' && servId) srvNombre = mapaServiciosRes[servId] || ('Servicio #' + servId);

  var cliId = r.clienteId || r.ClienteId || (typeof r.cliente === 'number' ? r.cliente : null);
  var cliNombre = r.clienteNombre || r.ClienteNombre || extraerTextoEntidad(r.cliente || r.Cliente, 'nombres');
  if (cliNombre === '—' && cliId) cliNombre = mapaClientesRes[cliId] || ('Cliente #' + cliId);

  var profId = r.profesionalId || r.ProfesionalId || (typeof r.profesional === 'number' ? r.profesional : null);
  var proNombre = r.profesionalNombre || r.ProfesionalNombre || extraerTextoEntidad(r.profesional || r.Profesional, 'nombres');
  if (proNombre === '—' && profId) proNombre = mapaProfesionalesRes[profId] || ('Prof. #' + profId);

  var estadoRaw = r.estado !== undefined ? r.estado : (r.Estado !== undefined ? r.Estado : 'CONFIRMADA');
  var estado = normalizarEstadoReserva(estadoRaw);

  return {
    id: id,
    fechaRaw: fRaw,
    fechaTexto: fechaTexto,
    srvNombre: srvNombre,
    cliNombre: cliNombre,
    proNombre: proNombre !== '—' ? proNombre : 'Por asignar',
    estado: estado
  };
}

function extraerDiaMes(fechaRaw) {
  var m = String(fechaRaw || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { dia: '--', mes: '---' };
  var mesIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
  return { dia: m[3], mes: MESES_CORTOS[mesIdx] };
}

function actualizarKPIsReservas(lista) {
  var total = lista.length;
  var canceladas = lista.filter(function(r) {
    var raw = r.estado !== undefined ? r.estado : r.Estado;
    var e = normalizarEstadoReserva(raw);
    return e === 'CANCELADA' || e === 'ANULADA';
  }).length;
  var activas = total - canceladas;

  var elTotal = document.getElementById('kpiTotalRes');
  var elAct = document.getElementById('kpiActivasRes');
  var elCan = document.getElementById('kpiCanceladasRes');
  if (elTotal) elTotal.textContent = total;
  if (elAct) elAct.textContent = activas;
  if (elCan) elCan.textContent = canceladas;
}

function renderizarReservas(lista) {
  var totalEl = document.getElementById('totalReservas');
  if (totalEl) totalEl.textContent = lista.length + ' reserva(s)';
  renderTarjetasReservas(lista);
  renderTablaReservas(lista);
}

function renderTarjetasReservas(lista) {
  var grid = document.getElementById('contenedorTarjetasReservas');
  if (!grid) return;

  if (!lista || lista.length === 0) {
    grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">No se encontraron reservas registradas</div>';
    return;
  }

  var html = '';
  lista.forEach(function(r) {
    var d = resolverDatosReserva(r);
    var dm = extraerDiaMes(d.fechaRaw);
    var horaTxt = d.fechaRaw ? formatearHora12h(d.fechaRaw) : '—';

    html +=
      '<div class="res-card">' +
        '<div class="res-card-top">' +
          '<div style="display:flex;align-items:center;gap:0.8rem;">' +
            '<div class="res-date-box">' +
              '<div class="res-date-day">' + dm.dia + '</div>' +
              '<div class="res-date-month">' + dm.mes + '</div>' +
            '</div>' +
            '<div>' +
              '<div style="font-weight:700;font-size:0.98rem;color:var(--text-primary);">' + d.srvNombre + '</div>' +
              '<div style="font-size:0.8rem;color:var(--accent-blue);font-family:var(--font-mono,monospace);font-weight:700;">⏰ ' + horaTxt + ' · #' + d.id + '</div>' +
            '</div>' +
          '</div>' +
          getEstadoReservaBadge(d.estado) +
        '</div>' +
        '<div class="res-card-meta">' +
          '<div><span style="color:var(--text-muted);">👤 Cliente:</span> <strong>' + d.cliNombre + '</strong></div>' +
          '<div><span style="color:var(--text-muted);">👨‍💼 Profesional:</span> <strong>' + d.proNombre + '</strong></div>' +
        '</div>' +
        '<div class="res-card-actions">' +
          '<button class="btn btn-secondary btn-sm" onclick="verDetalleReserva(' + d.id + ')">🔍 Detalle</button>' +
          '<button class="btn btn-warning btn-sm" onclick="abrirEditarRes(' + d.id + ')">✏️ Editar</button>' +
          '<button class="btn btn-danger btn-sm" onclick="cancelarReserva(' + d.id + ')">❌ Cancelar</button>' +
        '</div>' +
      '</div>';
  });
  grid.innerHTML = html;
}

function renderTablaReservas(lista) {
  var tbody = document.getElementById('bodyReservas');
  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">No se encontraron reservas registradas</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(r) {
    var d = resolverDatosReserva(r);
    html +=
      '<tr>' +
        '<td><span class="badge badge-blue font-mono">#' + d.id + '</span></td>' +
        '<td><span class="font-mono">' + d.fechaTexto + '</span></td>' +
        '<td><strong>' + d.srvNombre + '</strong></td>' +
        '<td>' + d.cliNombre + '</td>' +
        '<td>' + d.proNombre + '</td>' +
        '<td>' + getEstadoReservaBadge(d.estado) + '</td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-secondary btn-sm" onclick="verDetalleReserva(' + d.id + ')" title="Ver detalle">🔍</button>' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditarRes(' + d.id + ')" title="Editar">✏️</button>' +
            '<button class="btn btn-danger btn-sm" onclick="cancelarReserva(' + d.id + ')" title="Cancelar">❌</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });
  tbody.innerHTML = html;
}

/* ---------------------------------------------------------
   TIPO DE CLIENTE Y BÚSQUEDA RÁPIDA
   --------------------------------------------------------- */
window.mostrarTipoCliente = function(tipo) {
  tipoCliente = tipo;
  var btnReg = document.getElementById('btnClienteRegistrado');
  var btnNuevo = document.getElementById('btnClienteNuevo');
  var bloqueReg = document.getElementById('bloqueClienteRegistrado');
  var bloqueNuevo = document.getElementById('bloqueClienteNuevo');

  if (tipo === 'registrado') {
    btnReg.className = 'btn btn-primary';
    btnNuevo.className = 'btn btn-secondary';
    bloqueReg.classList.remove('hidden');
    bloqueNuevo.classList.add('hidden');
  } else {
    btnReg.className = 'btn btn-secondary';
    btnNuevo.className = 'btn btn-primary';
    bloqueReg.classList.add('hidden');
    bloqueNuevo.classList.remove('hidden');
  }
};

document.getElementById('btnBuscarClienteRes').addEventListener('click', function() {
  var doc = document.getElementById('buscarDocRes').value.trim();
  if (!doc) {
    showToast('Ingresa un número de documento para buscar', 'warning');
    return;
  }

  apiFetch('/api/clientes/' + encodeURIComponent(doc))
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var cli = Array.isArray(data) ? data[0] : (data && data.data ? data.data : data);
      if (!cli || !(cli.id || cli.Id)) throw new Error('Cliente no encontrado');

      var cId = cli.id || cli.Id;
      var cNombre = ((cli.nombres || cli.Nombres || '') + ' ' + (cli.apellidos || cli.Apellidos || '')).trim();
      var cDoc = cli.documento || cli.Documento || doc;

      document.getElementById('selectClienteRes').value = cId;
      document.getElementById('resClienteId').value = cId;
      document.getElementById('nombreClienteEncontrado').textContent = cNombre;
      document.getElementById('docClienteEncontrado').textContent = 'Documento: ' + cDoc + ' | ID: #' + cId;
      document.getElementById('infoClienteEncontrado').classList.remove('hidden');
      showToast('Cliente vinculado: ' + cNombre, 'success');
    })
    .catch(function(err) {
      showToast('No se encontró cliente con documento "' + doc + '": ' + err.message, 'error');
    });
});

document.getElementById('buscarDocRes').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.getElementById('btnBuscarClienteRes').click();
  }
});

/* ---------------------------------------------------------
   MODALES CREAR / EDITAR / DETALLE
   --------------------------------------------------------- */
document.getElementById('btnNuevaReserva').addEventListener('click', function() {
  document.getElementById('modalResTitulo').textContent = 'Nueva Reserva';
  limpiarFormulario('formReserva');
  document.getElementById('infoClienteEncontrado').classList.add('hidden');
  document.getElementById('resClienteId').value = '';
  mostrarTipoCliente('registrado');
  mostrarAvisoHorario('avisoHorarioCita', null); // Limpiar aviso previo

  var elFecha = document.getElementById('resFecha');
  elFecha.min = obtenerAhoraLocalInput();
  elFecha.value = obtenerSugerenciaHoraFutura();

  document.getElementById('modalReserva').classList.remove('hidden');
});

function cerrarModalRes() {
  document.getElementById('modalReserva').classList.add('hidden');
  mostrarAvisoHorario('avisoHorarioCita', null);
}

function abrirEditarRes(id) {
  var r = cacheReservas.find(function(item) { return (item.id || item.Id) == id; });
  if (!r) return;

  document.getElementById('modalEditResTitulo').textContent = 'Modificar Reserva #' + id;
  document.getElementById('editResId').value = id;
  mostrarAvisoHorario('avisoHorarioEditCita', null); // Limpiar aviso previo

  var elFecha = document.getElementById('editResFecha');
  elFecha.min = obtenerAhoraLocalInput();
  var fRaw = r.fecha || r.Fecha || '';
  if (fRaw) elFecha.value = String(fRaw).substring(0, 16);

  var servId = r.servicioId || r.ServicioId || (r.servicio && (r.servicio.id || r.servicio.Id)) || '';
  document.getElementById('editResServicio').value = servId;

  var profId = r.profesionalId || r.ProfesionalId || (r.profesional && (r.profesional.id || r.profesional.Id)) || '';
  document.getElementById('editResProfesional').value = profId;

  document.getElementById('modalEditarRes').classList.remove('hidden');

  // Disparar validación al abrir
  ejecutarValidacionEditar();
}

function cerrarModalEditarRes() {
  document.getElementById('modalEditarRes').classList.add('hidden');
  mostrarAvisoHorario('avisoHorarioEditCita', null);
}

function verDetalleReserva(id) {
  var r = cacheReservas.find(function(item) { return (item.id || item.Id) == id; });
  if (!r) return;
  var d = resolverDatosReserva(r);

  document.getElementById('contenidoDetalleRes').innerHTML =
    '<div class="detalle-row"><span style="color:var(--text-muted);">ID de Reserva</span><strong>#' + d.id + '</strong></div>' +
    '<div class="detalle-row"><span style="color:var(--text-muted);">Fecha y Hora</span><strong class="font-mono">' + d.fechaTexto + '</strong></div>' +
    '<div class="detalle-row"><span style="color:var(--text-muted);">Cliente</span><strong>' + d.cliNombre + '</strong></div>' +
    '<div class="detalle-row"><span style="color:var(--text-muted);">Servicio</span><strong>' + d.srvNombre + '</strong></div>' +
    '<div class="detalle-row"><span style="color:var(--text-muted);">Profesional</span><strong>' + d.proNombre + '</strong></div>' +
    '<div class="detalle-row" style="border-bottom:none;"><span style="color:var(--text-muted);">Estado</span>' + getEstadoReservaBadge(d.estado) + '</div>';

  document.getElementById('modalDetalleRes').classList.remove('hidden');
}

function cerrarModalDetalleRes() {
  document.getElementById('modalDetalleRes').classList.add('hidden');
}

window.cerrarModalRes = cerrarModalRes;
window.cerrarModalEditarRes = cerrarModalEditarRes;
window.cerrarModalDetalleRes = cerrarModalDetalleRes;
window.abrirEditarRes = abrirEditarRes;
window.verDetalleReserva = verDetalleReserva;
window.cancelarReserva = cancelarReserva;

/* ---------------------------------------------------------
   GUARDAR NUEVA RESERVA (con validación de almuerzo)
   --------------------------------------------------------- */
document.getElementById('btnGuardarRes').addEventListener('click', function() {
  var fecha = document.getElementById('resFecha').value;
  var servicioId = document.getElementById('resServicio').value;
  var proId = document.getElementById('resProfesional').value;

  document.getElementById('errResFecha').classList.remove('visible');
  document.getElementById('errResServicio').classList.remove('visible');

  var hayError = false;
  if (!fecha || !esFechaHoraFutura(fecha)) {
    document.getElementById('errResFecha').classList.add('visible');
    hayError = true;
  }
  if (!servicioId) {
    document.getElementById('errResServicio').classList.add('visible');
    hayError = true;
  }
  if (hayError) return;

  // *** VALIDACIÓN DE HORARIO ***
  var validacion = validarHorarioCita(fecha, servicioId, proId);
  mostrarAvisoHorario('avisoHorarioCita', validacion);

  if (!validacion.valido) {
    showToast(validacion.mensaje.replace(/<br>/g, ' ').replace(/🍽️|🚫/g, '').trim(), 'error', 6000);
    return; // Bloquear el guardado
  }

  // Construir el payload con la fecha/hora exacta del input (sin desfase)
  var fechaPayload = fecha.replace('T', ' ') + (fecha.length === 16 ? ':00' : '');
  var body = {
    Fecha: fechaPayload,
    ServicioId: parseInt(servicioId, 10)
  };
  if (proId) body.ProfesionalId = parseInt(proId, 10);

  if (tipoCliente === 'registrado') {
    var cId = document.getElementById('resClienteId').value || document.getElementById('selectClienteRes').value;
    if (!cId) {
      showToast('Selecciona un cliente del directorio o búscalo por documento.', 'warning');
      return;
    }
    body.ClienteId = parseInt(cId, 10);
  } else {
    var doc = document.getElementById('resNuevoDoc').value.trim();
    var nombres = document.getElementById('resNuevoNombres').value.trim();
    var apellidos = document.getElementById('resNuevoApellidos').value.trim();
    var celular = document.getElementById('resNuevoCelular').value.trim();

    if (!doc || !nombres || !apellidos) {
      showToast('Documento, Nombres y Apellidos son obligatorios para el cliente nuevo.', 'warning');
      return;
    }
    body.Documento = doc;
    body.Nombres = nombres;
    body.Apellidos = apellidos;
    if (celular) body.Celular = celular;
  }

  var btn = document.getElementById('btnGuardarRes');
  btn.disabled = true;
  btn.textContent = 'Agendando...';

  apiFetch('/api/reservas', { method: 'POST', body: body })
    .then(function(r) { return parseResponse(r); })
    .then(function() {
      showToast('Reserva agendada exitosamente', 'success');
      cerrarModalRes();
      cargarListaReservas();
    })
    .catch(function(err) {
      showToast('Error al registrar reserva: ' + err.message, 'error', 6000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar Reserva';
    });
});

/* ---------------------------------------------------------
   ACTUALIZAR RESERVA (con validación de almuerzo)
   --------------------------------------------------------- */
document.getElementById('btnActualizarRes').addEventListener('click', function() {
  var id = document.getElementById('editResId').value;
  var fecha = document.getElementById('editResFecha').value;
  var srvId = document.getElementById('editResServicio').value;
  var proId = document.getElementById('editResProfesional').value;

  if (!fecha || !srvId) {
    showToast('Fecha y Servicio son obligatorios.', 'warning');
    return;
  }
  if (!esFechaHoraFutura(fecha)) {
    showToast('La nueva fecha y hora debe ser futura.', 'error');
    return;
  }

  // *** VALIDACIÓN DE HORARIO ***
  var validacion = validarHorarioCita(fecha, srvId, proId);
  mostrarAvisoHorario('avisoHorarioEditCita', validacion);

  if (!validacion.valido) {
    showToast(validacion.mensaje.replace(/<br>/g, ' ').replace(/🍽️|🚫/g, '').trim(), 'error', 6000);
    return; // Bloquear la actualización
  }

  var body = {
    Fecha: fecha.replace('T', ' ') + (fecha.length === 16 ? ':00' : ''),
    ServicioId: parseInt(srvId, 10)
  };
  if (proId) body.ProfesionalId = parseInt(proId, 10);

  var btn = document.getElementById('btnActualizarRes');
  btn.disabled = true;
  btn.textContent = 'Actualizando...';

  apiFetch('/api/reservas/' + id, { method: 'PUT', body: body })
    .then(function(r) { return parseResponse(r); })
    .then(function() {
      showToast('Reserva modificada con éxito', 'success');
      cerrarModalEditarRes();
      cargarListaReservas();
    })
    .catch(function(err) {
      showToast('Error al actualizar reserva: ' + err.message, 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Actualizar';
    });
});

/* ---------------------------------------------------------
   CANCELAR RESERVA
   --------------------------------------------------------- */
function cancelarReserva(id) {
  showConfirm(
    '¿Estás seguro de cancelar la reserva #' + id + '? Se liberará el horario del profesional.',
    function() {
      apiFetch('/api/reservas/' + id, { method: 'DELETE' })
        .then(function(r) { return parseResponse(r); })
        .catch(function() {
          return apiFetch('/api/reservas/' + id, {
            method: 'DELETE',
            body: { motivoCancelacionId: 1, motivoOtro: 'Cancelación gestionada' }
          }).then(function(r2) { return parseResponse(r2); });
        })
        .then(function() {
          showToast('Reserva cancelada correctamente', 'success');
          cargarListaReservas();
        })
        .catch(function(err) {
          showToast('No se pudo cancelar: ' + err.message, 'error');
        });
    },
    'Cancelar Reserva'
  );
}

cargarDependenciasReservas().then(function() {
  cargarListaReservas();
  verificarSlotDesdeDisponibilidad();
});
