/* =========================================================
   profesionales.js – Control del equipo de profesionales
   ReservaCECAR – Grupo Gestor
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var proEnEdicion = null;
var especialidadesCache = [];
var profesionalesCache = [];

/* ---------------------------------------------------------
   CARGAR ESPECIALIDADES
   --------------------------------------------------------- */
function normalizarListaEspecialidades(data) {
  /* Desenvuelve distintas estructuras de respuesta que el API puede devolver */
  var raw = null;
  if (Array.isArray(data)) {
    raw = data;
  } else if (data && typeof data === 'object') {
    raw = data.data || data.items || data.especialidades || data.Especialidades ||
          data.result || data.Result || data.results || null;
    if (!raw && !Array.isArray(raw)) {
      /* Si el objeto mismo tiene propiedades de especialidad, trátalo como ítem único */
      var primerKey = Object.keys(data)[0];
      if (primerKey && Array.isArray(data[primerKey])) raw = data[primerKey];
    }
  }
  if (!Array.isArray(raw)) raw = [];
  return raw.map(function(e) {
    return {
      id:     e.id     || e.Id     || e.especialidadId || e.EspecialidadId,
      nombre: e.nombre || e.Nombre || e.name           || e.Name || 'Sin nombre'
    };
  }).filter(function(e) { return e.id !== undefined && e.id !== null; });
}

function cargarEspecialidadesParaSelector() {
  /* Intentamos las dos variantes de URL que el API de CECAR puede tener.
     Guardamos la lista en especialidadesCache y rellenamos el <select>. */
  var urls = ['/api/especialidades', '/api/Especialidades', '/api/especialidad', '/api/Especialidad'];
  var idx = 0;

  function intentar() {
    if (idx >= urls.length) {
      console.warn('No se pudieron cargar especialidades desde ningún endpoint.');
      return Promise.resolve();
    }
    var url = urls[idx++];
    return apiFetch(url)
      .then(function(r) { return parseResponse(r); })
      .then(function(data) {
        var lista = normalizarListaEspecialidades(data);
        if (lista.length === 0) {
          /* Si la respuesta llegó pero sin ítems, intentamos el siguiente URL */
          return intentar();
        }
        especialidadesCache = lista;
        fillSelect('proEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona una especialidad...');
      })
      .catch(function() {
        return intentar();
      });
  }

  return intentar();
}

/* ---------------------------------------------------------
   CARGAR PROFESIONALES (Manejo inteligente activos/inactivos)
   --------------------------------------------------------- */
function cargarProfesionales() {
  var tbody = document.getElementById('bodyProfesionales');
  tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></td></tr>';

  Promise.all([
    apiFetch('/api/Profesionales?soloActivos=true').then(function(r) { return parseResponse(r); }).catch(function() { return []; }),
    apiFetch('/api/Profesionales?soloActivos=false').then(function(r) { return parseResponse(r); }).catch(function() { return []; })
  ]).then(function(resultados) {
    var activos = Array.isArray(resultados[0]) ? resultados[0] : (resultados[0] && resultados[0].data ? resultados[0].data : []);
    var todosOInactivos = Array.isArray(resultados[1]) ? resultados[1] : (resultados[1] && resultados[1].data ? resultados[1].data : []);

    var mapa = {};
    var activosIds = {};

    activos.forEach(function(p) {
      var id = p.id || p.Id;
      p.estado = true;
      p.Estado = true;
      mapa[id] = p;
      activosIds[id] = true;
    });

    todosOInactivos.forEach(function(p) {
      var id = p.id || p.Id;
      if (activosIds[id]) return;
      p.estado = false;
      p.Estado = false;
      mapa[id] = p;
    });

    profesionalesCache = Object.keys(mapa).map(function(k) { return mapa[k]; });
    aplicarFiltrosProfesionales();
  }).catch(function(err) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Error al cargar la lista: ' + err.message + '</td></tr>';
  });
}

function aplicarFiltrosProfesionales() {
  var verActivos = document.getElementById('chkFiltroActivo').checked;
  var verInactivos = document.getElementById('chkFiltroInactivo').checked;
  var query = (document.getElementById('inputBuscarPro').value || '').trim().toLowerCase();

  if (!verActivos && !verInactivos) {
    renderTablaProfesionales([], 'Selecciona al menos un estado (Activo o No activo) en el checklist.');
    return;
  }

  var filtrados = profesionalesCache.filter(function(p) {
    var esActivo = (p.estado === true || p.Estado === true || p.activo === true || p.Activo === true);
    if (esActivo && !verActivos) return false;
    if (!esActivo && !verInactivos) return false;

    if (!query) return true;

    var doc = String(p.documento || p.Documento || '').toLowerCase();
    var nom = String(p.nombres || p.Nombres || '').toLowerCase();
    var ape = String(p.apellidos || p.Apellidos || '').toLowerCase();
    var completo = (nom + ' ' + ape).trim();
    var espNombre = String(p.especialidadNombre || p.EspecialidadNombre || '').toLowerCase();
    if (!espNombre) {
      var espId = p.especialidadId || p.EspecialidadId || p.especialidad || p.Especialidad;
      especialidadesCache.forEach(function(e) {
        if (e.id == espId) espNombre = (e.nombre || '').toLowerCase();
      });
    }

    return doc.indexOf(query) !== -1 ||
           nom.indexOf(query) !== -1 ||
           ape.indexOf(query) !== -1 ||
           completo.indexOf(query) !== -1 ||
           espNombre.indexOf(query) !== -1;
  });

  renderTablaProfesionales(filtrados);
}

document.getElementById('btnFiltrar').addEventListener('click', cargarProfesionales);
document.getElementById('chkFiltroActivo').addEventListener('change', aplicarFiltrosProfesionales);
document.getElementById('chkFiltroInactivo').addEventListener('change', aplicarFiltrosProfesionales);
document.getElementById('inputBuscarPro').addEventListener('input', aplicarFiltrosProfesionales);

/* ---------------------------------------------------------
   RENDERIZAR TABLA DE PROFESIONALES
   --------------------------------------------------------- */
function renderTablaProfesionales(lista, mensajeVacio) {
  var tbody = document.getElementById('bodyProfesionales');
  var items = lista || [];

  var totalEl = document.getElementById('totalProfesionales');
  if (totalEl) totalEl.textContent = items.length + ' profesional(es)';

  if (!items || items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">' + (mensajeVacio || 'No se encontraron profesionales con los filtros actuales') + '</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(p) {
    var id = p.id || p.Id;
    var doc = p.documento || p.Documento || '—';
    var nombres = (p.nombres || p.Nombres || '') + ' ' + (p.apellidos || p.Apellidos || '');
    var pct = (p.porcentaje !== undefined ? p.porcentaje : p.Porcentaje) + '%';
    var activo = (p.estado === true || p.Estado === true || p.activo === true);

    /* Obtención de la especialidad */
    var espNombre = p.especialidadNombre || p.EspecialidadNombre || '';
    if (!espNombre) {
      var espId = p.especialidadId || p.EspecialidadId || p.especialidad || p.Especialidad;
      especialidadesCache.forEach(function(e) {
        if ((e.id || e.Id) == espId) espNombre = e.nombre || e.Nombre;
      });
    }
    if (!espNombre) espNombre = 'General';

    html +=
      '<tr>' +
        '<td><span class="font-mono"><strong>' + doc + '</strong></span></td>' +
        '<td><strong>' + (p.nombres || p.Nombres || '—') + '</strong></td>' +
        '<td>' + (p.apellidos || p.Apellidos || '—') + '</td>' +
        '<td><span class="badge badge-purple">' + espNombre + '</span></td>' +
        '<td>' + pct + '</td>' +
        '<td>' + getActivoBadge(activo) + '</td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditarPro(' + id + ')">✏️ Editar</button>' +
            '<button class="btn btn-danger btn-sm" onclick="eliminarPro(' + id + ', \'' + (p.nombres || p.Nombres || '') + '\', ' + activo + ')">🗑️</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;
}

/* ---------------------------------------------------------
   CREAR PROFESIONAL
   --------------------------------------------------------- */
document.getElementById('btnNuevoPro').addEventListener('click', function() {
  proEnEdicion = null;
  document.getElementById('modalProTitulo').textContent = 'Nuevo Profesional';
  limpiarFormulario('formPro');
  document.getElementById('proId').value = '';
  document.getElementById('proEstado').checked = true;

  /* Habilitar especialidad para creación */
  var espSelect = document.getElementById('proEspecialidad');
  espSelect.disabled = false;
  var notaEsp = document.getElementById('notaProEspecialidad');
  if (notaEsp) notaEsp.classList.add('hidden');

  if (especialidadesCache.length === 0) {
    /* Si el cache está vacío (carga inicial falló), lo reintentamos */
    cargarEspecialidadesParaSelector().then(function() {
      fillSelect('proEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona una especialidad...');
      if (especialidadesCache.length === 0) {
        espSelect.innerHTML = '<option value="">⚠️ Sin especialidades (recarga la página)</option>';
      }
    });
  } else {
    fillSelect('proEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona una especialidad...');
  }

  limpiarErroresPro();
  document.getElementById('modalPro').classList.remove('hidden');
});

/* ---------------------------------------------------------
   EDITAR PROFESIONAL
   --------------------------------------------------------- */
function abrirEditarPro(id) {
  var pro = null;
  profesionalesCache.forEach(function(p) {
    if ((p.id || p.Id) == id) pro = p;
  });

  if (!pro) return;
  proEnEdicion = pro;

  document.getElementById('modalProTitulo').textContent = 'Editar Profesional: ' + (pro.nombres || pro.Nombres || '');
  document.getElementById('proId').value = id;
  document.getElementById('proDocumento').value = pro.documento || pro.Documento || '';
  document.getElementById('proNombres').value = pro.nombres || pro.Nombres || '';
  document.getElementById('proApellidos').value = pro.apellidos || pro.Apellidos || '';
  document.getElementById('proPorcentaje').value = pro.porcentaje !== undefined ? pro.porcentaje : pro.Porcentaje;

  var fechaNac = pro.fechaNacimiento || pro.FechaNacimiento;
  if (fechaNac) {
    document.getElementById('proFechaNac').value = fechaNac.substring(0, 10);
  } else {
    document.getElementById('proFechaNac').value = '';
  }

  document.getElementById('proEstado').checked = (pro.estado === true || pro.Estado === true);

  var espSelect = document.getElementById('proEspecialidad');
  espSelect.disabled = true;
  var notaEsp = document.getElementById('notaProEspecialidad');
  if (notaEsp) notaEsp.classList.remove('hidden');
  var espId = pro.especialidadId || pro.EspecialidadId || pro.especialidad || pro.Especialidad;
  if (especialidadesCache.length === 0) {
    cargarEspecialidadesParaSelector().then(function() {
      fillSelect('proEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona una especialidad...');
      if (espId) espSelect.value = espId;
    });
  } else {
    fillSelect('proEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona una especialidad...');
    if (espId) espSelect.value = espId;
  }

  limpiarErroresPro();
  document.getElementById('modalPro').classList.remove('hidden');
}

function cerrarModalPro() {
  document.getElementById('modalPro').classList.add('hidden');
  proEnEdicion = null;
}

window.abrirEditarPro = abrirEditarPro;
window.eliminarPro = eliminarPro;
window.cerrarModalPro = cerrarModalPro;

/* ---------------------------------------------------------
   GUARDAR (CREAR O ACTUALIZAR)
   --------------------------------------------------------- */
document.getElementById('btnGuardarPro').addEventListener('click', function() {
  var id = document.getElementById('proId').value;
  var doc = document.getElementById('proDocumento').value.trim();
  var nombres = document.getElementById('proNombres').value.trim();
  var apellidos = document.getElementById('proApellidos').value.trim();
  var fechaNac = document.getElementById('proFechaNac').value;
  var espId = document.getElementById('proEspecialidad').value;
  var porcentaje = document.getElementById('proPorcentaje').value;
  var estado = document.getElementById('proEstado').checked;

  limpiarErroresPro();
  var hayError = false;

  if (!doc) { document.getElementById('errProDocumento').classList.add('visible'); hayError = true; }
  if (!nombres) { document.getElementById('errProNombres').classList.add('visible'); hayError = true; }
  if (!apellidos) { document.getElementById('errProApellidos').classList.add('visible'); hayError = true; }

  var pct = parseInt(porcentaje, 10);
  if (isNaN(pct) || pct < 0 || pct > 100) {
    document.getElementById('errProPorcentaje').classList.add('visible');
    hayError = true;
  }

  if (!proEnEdicion && !espId) {
    document.getElementById('errProEspecialidad').classList.add('visible');
    hayError = true;
  }

  if (hayError) return;

  /* Validación de documento duplicado antes de enviar */
  var idActual = id ? String(id) : '';
  var proDuplicado = profesionalesCache.find(function(p) {
    var pDoc = String(p.documento || p.Documento || '').trim().toLowerCase();
    var pId = String(p.id || p.Id || '');
    return pDoc === doc.toLowerCase() && (!proEnEdicion || pId !== idActual);
  });

  if (proDuplicado) {
    var msgDup = 'Ya existe un profesional registrado con el documento "' + doc + '".';
    var inpDoc = document.getElementById('proDocumento');
    var errDoc = document.getElementById('errProDocumento');
    if (inpDoc) { inpDoc.classList.add('error'); inpDoc.focus(); }
    if (errDoc) { errDoc.textContent = msgDup; errDoc.classList.add('visible'); }
    mostrarAlertaModalPro(msgDup);
    showToast(msgDup, 'error', 5000);
    return;
  }

  var btn = document.getElementById('btnGuardarPro');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  var promesa;

  if (proEnEdicion) {
    /* PUT /api/Profesionales/{id} */
    var bodyPut = {
      documento: doc,
      nombres: nombres,
      apellidos: apellidos,
      porcentaje: pct,
      estado: estado,
      activo: estado
    };
    if (espId) bodyPut.especialidad = parseInt(espId, 10);
    if (fechaNac) bodyPut.fechaNacimiento = fechaNac;

    promesa = apiFetch('/api/Profesionales/' + id, {
      method: 'PUT',
      body: bodyPut
    });
  } else {
    /* POST /api/Profesionales */
    var bodyPost = {
      documento: doc,
      nombres: nombres,
      apellidos: apellidos,
      especialidad: parseInt(espId, 10),
      porcentaje: pct,
      estado: estado,
      activo: estado
    };
    if (fechaNac) bodyPost.fechaNacimiento = fechaNac;

    promesa = apiFetch('/api/Profesionales', {
      method: 'POST',
      body: bodyPost
    });
  }

  promesa
    .then(function(r) { return parseResponse(r); })
    .then(function() {
      showToast('Profesional ' + (proEnEdicion ? 'actualizado' : 'registrado') + ' exitosamente', 'success');
      cerrarModalPro();
      cargarProfesionales();
    })
    .catch(function(err) {
      var msg = err.message || 'Error al guardar el profesional.';
      if (/duplic|exist|documento|registrado|unique|constraint/i.test(msg)) {
        var inpDoc = document.getElementById('proDocumento');
        var errDoc = document.getElementById('errProDocumento');
        if (inpDoc) inpDoc.classList.add('error');
        if (errDoc) { errDoc.textContent = msg; errDoc.classList.add('visible'); }
      }
      mostrarAlertaModalPro(msg);
      showToast('Error: ' + msg, 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar';
    });
});

/* ---------------------------------------------------------
   ELIMINAR O DESACTIVAR
   --------------------------------------------------------- */
function eliminarPro(id, nombre, estaActivo) {
  showConfirm(
    '¿Deseas eliminar al profesional ' + nombre + ' del sistema?',
    function() {
      apiFetch('/api/Profesionales/' + id, { method: 'DELETE' })
        .then(function(r) { return parseResponse(r); })
        .then(function() {
          showToast('Profesional eliminado correctamente', 'success');
          cargarProfesionales();
        })
        .catch(function(err) {
          /* Si falla por restricción de integridad foránea (horarios o citas asociadas) */
          showConfirm(
            'El servidor no permite borrar este profesional porque posee horarios o reservas asociadas.\n\n¿Deseas DESACTIVARLO para impedir que reciba nuevas citas sin perder su registro histórico?',
            function() {
              desactivarProfesionalDirecto(id);
            },
            'Protección de Datos',
            'Desactivar Profesional'
          );
        });
    },
    'Eliminar Profesional'
  );
}

function desactivarProfesionalDirecto(id) {
  var pro = null;
  profesionalesCache.forEach(function(p) {
    if ((p.id || p.Id) == id) pro = p;
  });

  if (!pro) return;

  var bodyPut = {
    documento: pro.documento || pro.Documento,
    nombres: pro.nombres || pro.Nombres,
    apellidos: pro.apellidos || pro.Apellidos,
    porcentaje: pro.porcentaje || pro.Porcentaje || 0,
    estado: false,
    activo: false
  };

  showLoading();
  apiFetch('/api/Profesionales/' + id, {
    method: 'PUT',
    body: bodyPut
  })
  .then(function(r) { return parseResponse(r); })
  .then(function() {
    hideLoading();
    showToast('El profesional ha sido marcado como Inactivo correctamente', 'success');
    cargarProfesionales();
  })
  .catch(function(err) {
    hideLoading();
    showToast('Error al desactivar: ' + err.message, 'error');
  });
}

function limpiarErroresPro() {
  var alerta = document.getElementById('proModalAlert');
  if (alerta) {
    alerta.classList.add('hidden');
    alerta.textContent = '';
  }
  ['proDocumento', 'proNombres', 'proApellidos', 'proPorcentaje', 'proEspecialidad'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('error');
  });
  ['errProDocumento', 'errProNombres', 'errProApellidos', 'errProPorcentaje', 'errProEspecialidad'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });
  var errDoc = document.getElementById('errProDocumento');
  if (errDoc) errDoc.textContent = 'Obligatorio';
}

function mostrarAlertaModalPro(mensaje) {
  var alerta = document.getElementById('proModalAlert');
  if (!alerta) return;
  alerta.innerHTML = '<span>⚠️</span><span>' + mensaje + '</span>';
  alerta.classList.remove('hidden');
}

/* Inicio */
cargarEspecialidadesParaSelector().then(function() {
  cargarProfesionales();
});
