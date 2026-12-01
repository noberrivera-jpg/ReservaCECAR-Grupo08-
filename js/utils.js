/* =========================================================
   utils.js – Colección de utilidades visuales y formateadores
   ReservaCECAR – Componentes Compartidos
   ========================================================= */

/**
 * Muestra una notificación flotante (Toast) en pantalla
 */
function showToast(mensaje, tipo, duracion) {
  tipo = tipo || 'info';
  duracion = duracion || 4000;

  var container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  var iconos = {
    success: '✨',
    error:   '⚠️',
    warning: '⚡',
    info:    '💡'
  };

  var toast = document.createElement('div');
  toast.className = 'toast toast-' + tipo;
  toast.innerHTML =
    '<div class="toast-indicator"></div>' +
    '<span class="toast-icon">' + (iconos[tipo] || 'ℹ️') + '</span>' +
    '<div class="toast-content">' +
      '<span class="toast-message">' + mensaje + '</span>' +
    '</div>' +
    '<button class="toast-close" onclick="this.parentElement.remove()">✕</button>';

  container.appendChild(toast);

  setTimeout(function() {
    toast.classList.add('toast-hide');
    setTimeout(function() {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 350);
  }, duracion);
}

/**
 * Cuadro de diálogo modal de confirmación interactivo
 */
function showConfirm(mensaje, onConfirm, titulo, btnTexto) {
  titulo = titulo || 'Confirmación requerida';
  btnTexto = btnTexto || 'Confirmar acción';

  var viejo = document.getElementById('confirmOverlay');
  if (viejo) viejo.remove();

  var overlay = document.createElement('div');
  overlay.id = 'confirmOverlay';
  overlay.className = 'modal-overlay active-overlay';
  overlay.innerHTML =
    '<div class="modal modal-sm confirm-card animate-pop">' +
      '<div class="modal-body text-center" style="padding:2.2rem 1.8rem 1.5rem;">' +
        '<div class="confirm-icon-bubble">⚠️</div>' +
        '<h3 style="margin-top:1rem;margin-bottom:.5rem;font-size:1.2rem;font-weight:700;">' + titulo + '</h3>' +
        '<p class="text-secondary" style="font-size:.9rem;line-height:1.5;">' + mensaje + '</p>' +
      '</div>' +
      '<div class="modal-footer" style="justify-content:center;gap:12px;padding:1rem 1.8rem 1.8rem;">' +
        '<button class="btn btn-secondary" id="confirmCancel">Cancelar</button>' +
        '<button class="btn btn-danger" id="confirmOk">' + btnTexto + '</button>' +
      '</div>' +
    '</div>';

  document.body.appendChild(overlay);

  document.getElementById('confirmCancel').addEventListener('click', function() {
    overlay.remove();
  });

  document.getElementById('confirmOk').addEventListener('click', function() {
    overlay.remove();
    if (typeof onConfirm === 'function') onConfirm();
  });
}

/**
 * Indicador de carga de pantalla completa
 */
function showLoading() {
  if (document.getElementById('globalLoading')) return;
  var overlay = document.createElement('div');
  overlay.id = 'globalLoading';
  overlay.className = 'loading-overlay';
  overlay.innerHTML =
    '<div class="loading-box">' +
      '<div class="spinner-ring"></div>' +
      '<span style="font-size:0.9rem;font-weight:500;color:var(--text-secondary);">Procesando datos...</span>' +
    '</div>';
  document.body.appendChild(overlay);
}

function hideLoading() {
  var overlay = document.getElementById('globalLoading');
  if (overlay) overlay.remove();
}

/**
 * Control del menú lateral (Sidebar) en pantallas táctiles y móviles
 */
function setupSidebar() {
  var sidebar = document.getElementById('sidebar');
  var toggleBtn = document.getElementById('sidebarToggle');
  var overlay = document.getElementById('sidebarOverlay');

  if (!sidebar || !toggleBtn) return;

  toggleBtn.addEventListener('click', function(e) {
    e.stopPropagation();
    sidebar.classList.toggle('open');
    if (overlay) overlay.classList.toggle('active');
  });

  if (overlay) {
    overlay.addEventListener('click', function() {
      sidebar.classList.remove('open');
      overlay.classList.remove('active');
    });
  }
}

/**
 * Extrae texto legible de una propiedad que puede ser string u objeto
 * (Evita que en pantalla aparezca [object Object])
 */
function extraerTextoEntidad(item, campoAlternativo) {
  if (item === null || item === undefined) return '—';
  if (typeof item === 'string') return item;
  if (typeof item === 'number') return String(item);
  if (typeof item === 'object') {
    if (item.nombres || item.apellidos) {
      return ((item.nombres || '') + ' ' + (item.apellidos || '')).trim();
    }
    if (item.Nombres || item.Apellidos) {
      return ((item.Nombres || '') + ' ' + (item.Apellidos || '')).trim();
    }
    if (item.nombre) return item.nombre;
    if (item.Nombre) return item.Nombre;
    if (campoAlternativo && item[campoAlternativo]) return item[campoAlternativo];
  }
  return '—';
}

/**
 * Formatea una fecha ISO a formato regional colombiano legible
 */
function formatFecha(isoString, incluirHora) {
  if (!isoString) return '—';
  var str = String(isoString).trim();

  /* Si viene en formato YYYY-MM-DD (solo fecha) o ISO YYYY-MM-DDTHH:mm... */
  var match = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}(?::\d{2})?))?/);
  if (match) {
    var fechaFormateada = match[3] + '/' + match[2] + '/' + match[1];
    var parteHora = match[4];
    if (incluirHora && parteHora && !/^00:00(:00)?$/.test(parteHora)) {
      return fechaFormateada + ' ' + formatearHora12h(parteHora);
    }
    if (incluirHora && str.indexOf('T') !== -1 && parteHora) {
      return fechaFormateada + ' ' + formatearHora12h(parteHora);
    }
    return fechaFormateada;
  }

  var d = new Date(str);
  if (isNaN(d.getTime())) {
    return str;
  }

  var dia = String(d.getDate()).padStart(2, '0');
  var mes = String(d.getMonth() + 1).padStart(2, '0');
  var anio = d.getFullYear();

  var res = dia + '/' + mes + '/' + anio;
  if (incluirHora && (str.indexOf('T') !== -1 || str.indexOf(':') !== -1)) {
    res += ' ' + formatearHora12h(str);
  }
  return res;
}

/**
 * Formateador robusto de horas a formato 12 horas con a. m. / p. m.
 * Evita el error donde las fechas se truncan como "2026-"
 */
function formatearHora12h(cadenaHora) {
  if (!cadenaHora) return '—';
  var raw = String(cadenaHora).trim();

  // Si contiene T (formato ISO 2026-11-30T14:30:00)
  if (raw.indexOf('T') !== -1) {
    raw = raw.split('T')[1];
  }

  // Si contiene fecha previa separada por espacio
  if (raw.indexOf(' ') !== -1) {
    var fragmentos = raw.split(' ');
    raw = fragmentos[fragmentos.length - 1];
  }

  var partes = raw.split(':');
  if (partes.length >= 2) {
    var horas = parseInt(partes[0], 10);
    var minutos = partes[1].substring(0, 2);
    if (!isNaN(horas)) {
      var ampm = horas >= 12 ? 'p. m.' : 'a. m.';
      var h12 = horas % 12;
      if (h12 === 0) h12 = 12;
      return h12 + ':' + minutos + ' ' + ampm;
    }
  }
  return raw;
}

/**
 * Extrae solo la hora en formato HH:mm (24 horas)
 */
function formatHora(isoString) {
  if (!isoString) return '—';
  if (isoString.indexOf('T') !== -1) {
    return isoString.split('T')[1].substring(0, 5);
  }
  if (isoString.length <= 8 && isoString.indexOf(':') !== -1) {
    return isoString.substring(0, 5);
  }
  var d = new Date(isoString);
  if (isNaN(d.getTime())) return isoString;
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

/**
 * Formatea valores numéricos como divisa colombiana COP
 */
function formatPrecio(valor) {
  if (valor === null || valor === undefined || isNaN(Number(valor))) return '$0';
  return '$' + Number(valor).toLocaleString('es-CO');
}

/**
 * Genera un distintivo (Badge) con punto luminoso de estado
 */
function getActivoBadge(activo) {
  if (activo === true || activo === 1 || activo === 'Activo' || activo === 'ACTIVO') {
    return '<span class="status-pill status-active"><span class="pulse-dot green-dot"></span>Activo</span>';
  }
  return '<span class="status-pill status-inactive"><span class="pulse-dot red-dot"></span>Inactivo</span>';
}

/**
 * Badge para los diferentes estados de reservas
 */
function normalizarEstadoReserva(estado) {
  if (estado === null || estado === undefined || estado === '') return 'PENDIENTE';
  if (typeof estado === 'object') {
    estado = estado.nombre || estado.Nombre || estado.descripcion || 'PENDIENTE';
  }
  if (estado === true || estado === 1 || estado === '1' || estado === 3 || estado === '3') return 'CONFIRMADA';
  if (estado === false || estado === 2 || estado === '2' || estado === 4 || estado === '4') return 'CANCELADA';
  if (estado === 0 || estado === '0') return 'PENDIENTE';
  return String(estado).trim().toUpperCase();
}

function getEstadoReservaBadge(estado) {
  var est = normalizarEstadoReserva(estado);
  if (est === 'CONFIRMADA' || est === 'REALIZADA' || est === 'ACTIVA') {
    return '<span class="status-pill status-active"><span class="pulse-dot green-dot"></span>' + est + '</span>';
  }
  if (est === 'CANCELADA' || est === 'ANULADA') {
    return '<span class="status-pill status-danger"><span class="pulse-dot red-dot"></span>' + est + '</span>';
  }
  return '<span class="status-pill status-warning"><span class="pulse-dot yellow-dot"></span>' + est + '</span>';
}

/**
 * Llena dinámicamente un elemento select con datos
 */
function fillSelect(selectId, items, valorProp, textoProp, placeholder) {
  var sel = document.getElementById(selectId);
  if (!sel) return;

  sel.innerHTML = '';

  if (placeholder !== undefined) {
    var optVacia = document.createElement('option');
    optVacia.value = '';
    optVacia.textContent = placeholder;
    sel.appendChild(optVacia);
  }

  if (Array.isArray(items)) {
    items.forEach(function(item) {
      var opt = document.createElement('option');
      opt.value = item[valorProp];
      opt.textContent = item[textoProp];
      sel.appendChild(opt);
    });
  }
}

/**
 * Limpia y restablece campos de un formulario
 */
function limpiarFormulario(formId) {
  var form = document.getElementById(formId);
  if (form) form.reset();
}
