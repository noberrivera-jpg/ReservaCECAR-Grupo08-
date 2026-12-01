/* =========================================================
   servicios.js – Catálogo de servicios y tarifas
   ReservaCECAR – Grupo Gestor
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

var srvEnEdicion = null;
var especialidadesCache = [];
var serviciosCache = [];

/* ---------------------------------------------------------
   CARGAR ESPECIALIDADES
   --------------------------------------------------------- */
function normalizarEspServicio(data) {
  var raw = null;
  if (Array.isArray(data)) {
    raw = data;
  } else if (data && typeof data === 'object') {
    raw = data.data || data.items || data.especialidades || data.Especialidades ||
          data.result || data.Result || data.results || null;
    if (!raw) {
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

function cargarEspParaServicio() {
  var urls = ['/api/especialidades', '/api/Especialidades', '/api/especialidad', '/api/Especialidad'];
  var idx = 0;

  function intentar() {
    if (idx >= urls.length) {
      console.warn('No se pudieron cargar especialidades para servicios.');
      return Promise.resolve();
    }
    var url = urls[idx++];
    return apiFetch(url)
      .then(function(r) { return parseResponse(r); })
      .then(function(data) {
        var lista = normalizarEspServicio(data);
        if (lista.length === 0) return intentar();
        especialidadesCache = lista;
        fillSelect('srvEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona especialidad...');
      })
      .catch(function() {
        return intentar();
      });
  }

  return intentar();
}

/* ---------------------------------------------------------
   CACHE LOCAL DE SERVICIOS INACTIVOS
   (El backend oculta los inactivos de GET /api/servicios)
   --------------------------------------------------------- */
function obtenerInactivosCache() {
  try {
    return JSON.parse(localStorage.getItem('servicios_inactivos_cache') || '{}');
  } catch (e) {
    return {};
  }
}

function guardarEnInactivosCache(srv) {
  var id = srv.id || srv.Id;
  var inactivos = obtenerInactivosCache();
  inactivos[id] = srv;
  localStorage.setItem('servicios_inactivos_cache', JSON.stringify(inactivos));
}

function removerDeInactivosCache(id) {
  var inactivos = obtenerInactivosCache();
  if (inactivos[id]) {
    delete inactivos[id];
    localStorage.setItem('servicios_inactivos_cache', JSON.stringify(inactivos));
  }
}

/* ---------------------------------------------------------
   CARGAR SERVICIOS
   --------------------------------------------------------- */
function cargarServicios() {
  var tbody = document.getElementById('bodyServicios');
  tbody.innerHTML = '<tr><td colspan="7" class="table-empty"><div class="spinner-ring spinner-sm" style="margin:0 auto"></div></td></tr>';

  apiFetch('/api/servicios')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var lista = Array.isArray(data) ? data : (data.data || []);

      /* Fusión con caché local de servicios desactivados */
      var inactivos = obtenerInactivosCache();
      var mapa = {};
      lista.forEach(function(s) {
        var id = s.id || s.Id;
        s.activo = true;
        mapa[id] = s;
        removerDeInactivosCache(id);
      });

      Object.keys(inactivos).forEach(function(k) {
        if (!mapa[k]) {
          mapa[k] = inactivos[k];
        }
      });

      serviciosCache = Object.keys(mapa).map(function(k) { return mapa[k]; });
      renderTablaServicios(serviciosCache);
    })
    .catch(function(err) {
      tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Error al cargar servicios: ' + err.message + '</td></tr>';
    });
}

/* ---------------------------------------------------------
   RENDERIZAR TABLA
   --------------------------------------------------------- */
function renderTablaServicios(lista) {
  var tbody = document.getElementById('bodyServicios');
  var totalEl = document.getElementById('totalServicios');
  if (totalEl) totalEl.textContent = lista.length + ' servicio(s)';

  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="table-empty">No hay servicios registrados en el catálogo</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(s) {
    var id = s.id || s.Id;
    var activo = (s.activo === true || s.Activo === true || s.estado === true || s.Estado === true);

    var espNombre = s.especialidadNombre || s.EspecialidadNombre || '';
    if (!espNombre) {
      var espId = s.especialidadId || s.EspecialidadId || s.especialidad || s.Especialidad;
      especialidadesCache.forEach(function(e) {
        if ((e.id || e.Id) == espId) espNombre = e.nombre || e.Nombre;
      });
    }
    if (!espNombre) espNombre = 'General';

    html +=
      '<tr>' +
        '<td><strong>' + (s.nombre || s.Nombre || '—') + '</strong></td>' +
        '<td style="max-width:220px;color:var(--text-secondary);">' + (s.descripcion || s.Descripcion || '—') + '</td>' +
        '<td><span class="font-mono text-primary" style="font-weight:700;">' + formatPrecio(s.precio !== undefined ? s.precio : s.Precio) + '</span></td>' +
        '<td>' + (s.duracion || s.Duracion || '—') + ' min</td>' +
        '<td><span class="badge badge-purple">' + espNombre + '</span></td>' +
        '<td>' + getActivoBadge(activo) + '</td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditarSrv(' + id + ')">✏️</button>' +
            '<button class="btn ' + (activo ? 'btn-secondary' : 'btn-success') + ' btn-sm" onclick="toggleActivoSrv(' + id + ', ' + activo + ')">' +
              (activo ? '⏸️ Pausar' : '▶️ Activar') +
            '</button>' +
            '<button class="btn btn-danger btn-sm" onclick="eliminarSrv(' + id + ', \'' + (s.nombre || s.Nombre || '') + '\')">🗑️</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;
}

/* ---------------------------------------------------------
   MODAL CREACIÓN
   --------------------------------------------------------- */
document.getElementById('btnNuevoServicio').addEventListener('click', function() {
  srvEnEdicion = null;
  document.getElementById('modalSrvTitulo').textContent = 'Nuevo Servicio';
  limpiarFormulario('formServicio');
  document.getElementById('srvId').value = '';
  document.getElementById('srvActivo').checked = true;

  document.getElementById('srvEspecialidad').disabled = false;
  document.getElementById('srvDescripcion').disabled = false;
  var notaEsp = document.getElementById('notaSrvEspecialidad');
  if (notaEsp) notaEsp.classList.add('hidden');
  if (especialidadesCache.length === 0) {
    cargarEspParaServicio().then(function() {
      fillSelect('srvEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona especialidad...');
      if (especialidadesCache.length === 0) {
        document.getElementById('srvEspecialidad').innerHTML = '<option value="">⚠️ Sin especialidades (recarga la página)</option>';
      }
    });
  } else {
    fillSelect('srvEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona especialidad...');
  }

  limpiarErrSrv();
  document.getElementById('modalServicio').classList.remove('hidden');
});

/* ---------------------------------------------------------
   MODAL EDICIÓN
   --------------------------------------------------------- */
function abrirEditarSrv(id) {
  var srv = null;
  serviciosCache.forEach(function(s) {
    if ((s.id || s.Id) == id) srv = s;
  });
  if (!srv) return;

  srvEnEdicion = srv;
  document.getElementById('modalSrvTitulo').textContent = 'Editar Servicio: ' + (srv.nombre || srv.Nombre);
  document.getElementById('srvId').value = id;
  document.getElementById('srvNombre').value = srv.nombre || srv.Nombre || '';
  document.getElementById('srvDescripcion').value = srv.descripcion || srv.Descripcion || '';
  document.getElementById('srvPrecio').value = srv.precio !== undefined ? srv.precio : srv.Precio;
  document.getElementById('srvDuracion').value = srv.duracion || srv.Duracion || '';
  document.getElementById('srvActivo').checked = (srv.activo === true || srv.Activo === true);

  var espSelect = document.getElementById('srvEspecialidad');
  espSelect.disabled = true;
  var notaEsp = document.getElementById('notaSrvEspecialidad');
  if (notaEsp) notaEsp.classList.remove('hidden');
  var espId = srv.especialidadId || srv.EspecialidadId || srv.especialidad || srv.Especialidad;
  if (especialidadesCache.length === 0) {
    cargarEspParaServicio().then(function() {
      fillSelect('srvEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona especialidad...');
      if (espId) espSelect.value = espId;
    });
  } else {
    fillSelect('srvEspecialidad', especialidadesCache, 'id', 'nombre', 'Selecciona especialidad...');
    if (espId) espSelect.value = espId;
  }

  limpiarErrSrv();
  document.getElementById('modalServicio').classList.remove('hidden');
}

function cerrarModalSrv() {
  document.getElementById('modalServicio').classList.add('hidden');
  srvEnEdicion = null;
}

window.abrirEditarSrv = abrirEditarSrv;
window.eliminarSrv = eliminarSrv;
window.toggleActivoSrv = toggleActivoSrv;
window.cerrarModalSrv = cerrarModalSrv;

/* ---------------------------------------------------------
   GUARDAR (CREAR O ACTUALIZAR)
   --------------------------------------------------------- */
document.getElementById('btnGuardarSrv').addEventListener('click', function() {
  var id = document.getElementById('srvId').value;
  var nombre = document.getElementById('srvNombre').value.trim();
  var descripcion = document.getElementById('srvDescripcion').value.trim();
  var precio = document.getElementById('srvPrecio').value;
  var duracion = document.getElementById('srvDuracion').value;
  var espId = document.getElementById('srvEspecialidad').value;
  var activo = document.getElementById('srvActivo').checked;

  limpiarErrSrv();
  var hayError = false;

  if (!nombre) { setErrSrv('srvNombre', 'errSrvNombre'); hayError = true; }
  if (!srvEnEdicion && !descripcion) { setErrSrv('srvDescripcion', 'errSrvDescripcion'); hayError = true; }

  var prc = parseInt(precio, 10);
  if (isNaN(prc) || prc < 0) { setErrSrv('srvPrecio', 'errSrvPrecio'); hayError = true; }

  var dur = parseInt(duracion, 10);
  if (isNaN(dur) || dur < 1) { setErrSrv('srvDuracion', 'errSrvDuracion'); hayError = true; }

  if (!srvEnEdicion && !espId) { setErrSrv('srvEspecialidad', 'errSrvEspecialidad'); hayError = true; }
  if (hayError) return;

  var btn = document.getElementById('btnGuardarSrv');
  btn.disabled = true;
  btn.textContent = 'Guardando...';

  var promesa;
  if (srvEnEdicion) {
    /* PUT /api/servicios/{id} */
    var bodyPut = {
      nombre: nombre,
      descripcion: descripcion,
      precio: prc,
      duracion: dur,
      activo: activo
    };
    if (espId) bodyPut.especialidad = parseInt(espId, 10);
    promesa = apiFetch('/api/servicios/' + id, {
      method: 'PUT',
      body: bodyPut
    });
  } else {
    /* POST /api/servicios */
    var bodyPost = {
      nombre: nombre,
      descripcion: descripcion,
      precio: prc,
      duracion: dur,
      especialidad: parseInt(espId, 10)
    };
    promesa = apiFetch('/api/servicios', {
      method: 'POST',
      body: bodyPost
    });
  }

  promesa
    .then(function(r) { return parseResponse(r); })
    .then(function() {
      showToast('Servicio ' + (srvEnEdicion ? 'actualizado' : 'registrado') + ' exitosamente', 'success');
      cerrarModalSrv();
      cargarServicios();
    })
    .catch(function(err) {
      showToast('Error: ' + err.message, 'error', 5000);
    })
    .finally(function() {
      btn.disabled = false;
      btn.textContent = 'Guardar';
    });
});

/* ---------------------------------------------------------
   TOGGLE ACTIVO
   --------------------------------------------------------- */
function toggleActivoSrv(id, activoActual) {
  var nuevo = !activoActual;
  var srv = null;
  serviciosCache.forEach(function(s) {
    if ((s.id || s.Id) == id) srv = s;
  });

  if (!srv) return;

  var bodyPut = {
    nombre: srv.nombre || srv.Nombre,
    precio: srv.precio !== undefined ? srv.precio : srv.Precio,
    duracion: srv.duracion || srv.Duracion,
    activo: nuevo
  };

  showLoading();
  apiFetch('/api/servicios/' + id, {
    method: 'PUT',
    body: bodyPut
  })
  .then(function(r) { return parseResponse(r); })
  .then(function() {
    hideLoading();
    srv.activo = nuevo;
    if (!nuevo) {
      guardarEnInactivosCache(srv);
    } else {
      removerDeInactivosCache(id);
    }
    showToast('Servicio ' + (nuevo ? 'activado' : 'pausado temporalmente'), 'success');
    cargarServicios();
  })
  .catch(function(err) {
    hideLoading();
    showToast('Error al modificar estado: ' + err.message, 'error');
  });
}

/* ---------------------------------------------------------
   ELIMINAR SERVICIO
   --------------------------------------------------------- */
function eliminarSrv(id, nombre) {
  showConfirm(
    '¿Deseas retirar el servicio "' + nombre + '" del catálogo?',
    function() {
      apiFetch('/api/servicios/' + id, { method: 'DELETE' })
        .then(function(r) { return parseResponse(r); })
        .then(function() {
          removerDeInactivosCache(id);
          showToast('Servicio eliminado del catálogo', 'success');
          cargarServicios();
        })
        .catch(function(err) {
          showToast('No se pudo eliminar: ' + err.message, 'error');
        });
    },
    'Eliminar Servicio'
  );
}

function limpiarErrSrv() {
  ['srvNombre', 'srvDescripcion', 'srvPrecio', 'srvDuracion', 'srvEspecialidad'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('error');
  });
  ['errSrvNombre', 'errSrvDescripcion', 'errSrvPrecio', 'errSrvDuracion', 'errSrvEspecialidad'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });
}

function setErrSrv(inputId, errId) {
  var inp = document.getElementById(inputId);
  if (inp) inp.classList.add('error');
  var err = document.getElementById(errId);
  if (err) err.classList.add('visible');
}

/* Inicio */
cargarEspParaServicio().then(function() {
  cargarServicios();
});
