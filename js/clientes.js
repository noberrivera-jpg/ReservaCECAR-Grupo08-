/* =========================================================
   clientes.js – Gestión completa de clientes
   ReservaCECAR – Directorio de Clientes
   ========================================================= */

requireAuth('../login.html');
renderUserInfo();
setupSidebar();

var usuario = getUsuario();
var avatarEl = document.getElementById('avatarInicial');
if (avatarEl && usuario) avatarEl.textContent = usuario[0].toUpperCase();

/* ---------------------------------------------------------
   ESTADO GLOBAL del módulo
   --------------------------------------------------------- */
var clienteEnEdicion = null; /* null = crear, objeto = editar */
var clientesCache = [];
var vistaActualClientes = 'tabla'; /* 'tabla' | 'tarjetas' */

/* Gradientes para avatares de clientes */
var AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #06b6d4, #3b82f6)',
  'linear-gradient(135deg, #8b5cf6, #ec4899)',
  'linear-gradient(135deg, #10b981, #06b6d4)',
  'linear-gradient(135deg, #f59e0b, #ef4444)',
  'linear-gradient(135deg, #6366f1, #22d3ee)'
];

/* ---------------------------------------------------------
   HELPERS DE VISUALIZACIÓN
   --------------------------------------------------------- */
function obtenerIniciales(nombres, apellidos) {
  var n = (nombres || '').trim();
  var a = (apellidos || '').trim();
  var i1 = n ? n.charAt(0).toUpperCase() : '';
  var i2 = a ? a.charAt(0).toUpperCase() : '';
  return (i1 + i2) || 'CL';
}

function obtenerGradienteAvatar(texto) {
  var suma = 0;
  var str = String(texto || '0');
  for (var i = 0; i < str.length; i++) {
    suma += str.charCodeAt(i);
  }
  return AVATAR_GRADIENTS[suma % AVATAR_GRADIENTS.length];
}

function calcularEdadTexto(fechaIso) {
  if (!fechaIso) return '';
  var match = String(fechaIso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';
  var anio = parseInt(match[1], 10);
  var mes = parseInt(match[2], 10) - 1;
  var dia = parseInt(match[3], 10);
  var hoy = new Date();
  var edad = hoy.getFullYear() - anio;
  if (hoy.getMonth() < mes || (hoy.getMonth() === mes && hoy.getDate() < dia)) {
    edad--;
  }
  if (isNaN(edad) || edad < 0 || edad > 120) return '';
  return edad + ' años';
}

function actualizarContadorClientes(cantidad, etiqueta) {
  var totalEl = document.getElementById('totalClientes');
  if (!totalEl) return;
  var sufijo = etiqueta || (cantidad === 1 ? 'registro' : 'registros');
  totalEl.innerHTML = '<span class="pulse-dot green-dot"></span> ' + cantidad + ' ' + sufijo;
}

/* ---------------------------------------------------------
   CARGAR TODOS LOS CLIENTES
   GET /api/clientes
   --------------------------------------------------------- */
function cargarClientes() {
  var tbody = document.getElementById('bodyClientes');
  var cardsGrid = document.getElementById('contenedorTarjetasClientes');
  tbody.innerHTML = '<tr><td colspan="6" class="table-empty"><div class="spinner spinner-sm" style="margin:0 auto"></div></td></tr>';
  if (cardsGrid) cardsGrid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:2rem;"><div class="spinner spinner-sm" style="margin:0 auto"></div></div>';

  apiFetch('/api/clientes')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var lista = Array.isArray(data) ? data : (data.data || data.items || []);
      clientesCache = lista;
      renderClientes(lista);
      actualizarContadorClientes(lista.length);
    })
    .catch(function(err) {
      tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Error al cargar: ' + err.message + '</td></tr>';
      if (cardsGrid) cardsGrid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">Error al cargar: ' + err.message + '</div>';
    });
}

/* ---------------------------------------------------------
   RENDERIZAR CLIENTES (Tabla + Tarjetas)
   --------------------------------------------------------- */
function renderClientes(lista) {
  renderTablaClientes(lista);
  renderTarjetasClientes(lista);
}

function renderTablaClientes(lista) {
  var tbody = document.getElementById('bodyClientes');

  if (!lista || lista.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="table-empty">No hay clientes registrados</td></tr>';
    return;
  }

  var html = '';
  lista.forEach(function(c) {
    var id = c.Id || c.id;
    var doc = c.Documento || c.documento || '—';
    var nombres = (c.Nombres || c.nombres || '').trim();
    var apellidos = (c.Apellidos || c.apellidos || '').trim();
    var nombreCompleto = (nombres + ' ' + apellidos).trim() || '—';
    var celular = c.Celular || c.celular || '';
    var correo = c.Correo || c.correo || '';
    var fechaNac = c.FechaNacimiento || c.fechaNacimiento || '';
    var fechaBonita = formatFecha(fechaNac);
    var edadTxt = calcularEdadTexto(fechaNac);
    var iniciales = obtenerIniciales(nombres, apellidos);
    var gradiente = obtenerGradienteAvatar(doc + nombreCompleto);
    var clienteJson = JSON.stringify(c).replace(/"/g, '&quot;');
    var nombreSeguro = nombreCompleto.replace(/'/g, "\\'");

    html +=
      '<tr>' +
        '<td><span class="cli-doc-pill">🪪 ' + doc + '</span></td>' +
        '<td>' +
          '<div class="cli-identity">' +
            '<div class="cli-avatar" style="background:' + gradiente + ';">' + iniciales + '</div>' +
            '<div>' +
              '<div class="cli-name-main">' + nombreCompleto + '</div>' +
              '<div class="cli-name-sub">' + (id ? 'ID #' + id : 'Cliente registrado') + '</div>' +
            '</div>' +
          '</div>' +
        '</td>' +
        '<td>' + (celular ? '<span class="cli-contact-chip">📱 ' + celular + '</span>' : '<span class="text-muted">—</span>') + '</td>' +
        '<td>' + (correo ? '<span class="cli-contact-chip">✉️ ' + correo + '</span>' : '<span class="text-muted">—</span>') + '</td>' +
        '<td>' +
          (fechaNac
            ? '<div class="cli-birth-wrap"><span>🎂 ' + fechaBonita + '</span>' + (edadTxt ? '<span class="cli-age-badge">' + edadTxt + '</span>' : '') + '</div>'
            : '<span class="text-muted">—</span>') +
        '</td>' +
        '<td>' +
          '<div class="td-actions">' +
            '<button class="btn btn-warning btn-sm" onclick="abrirEditar(' + clienteJson + ')">✏️ Editar</button>' +
            '<button class="btn btn-danger btn-sm" onclick="eliminarCliente(' + id + ', \'' + nombreSeguro + '\')" title="Eliminar cliente">🗑️</button>' +
          '</div>' +
        '</td>' +
      '</tr>';
  });

  tbody.innerHTML = html;
}

function renderTarjetasClientes(lista) {
  var grid = document.getElementById('contenedorTarjetasClientes');
  if (!grid) return;

  if (!lista || lista.length === 0) {
    grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">No hay clientes registrados</div>';
    return;
  }

  var html = '';
  lista.forEach(function(c) {
    var id = c.Id || c.id;
    var doc = c.Documento || c.documento || '—';
    var nombres = (c.Nombres || c.nombres || '').trim();
    var apellidos = (c.Apellidos || c.apellidos || '').trim();
    var nombreCompleto = (nombres + ' ' + apellidos).trim() || '—';
    var celular = c.Celular || c.celular || 'Sin celular';
    var correo = c.Correo || c.correo || 'Sin correo';
    var fechaNac = c.FechaNacimiento || c.fechaNacimiento || '';
    var fechaBonita = formatFecha(fechaNac);
    var edadTxt = calcularEdadTexto(fechaNac);
    var iniciales = obtenerIniciales(nombres, apellidos);
    var gradiente = obtenerGradienteAvatar(doc + nombreCompleto);
    var clienteJson = JSON.stringify(c).replace(/"/g, '&quot;');
    var nombreSeguro = nombreCompleto.replace(/'/g, "\\'");

    html +=
      '<div class="cliente-card">' +
        '<div class="cliente-card-top">' +
          '<div class="cli-identity">' +
            '<div class="cli-avatar" style="background:' + gradiente + ';width:44px;height:44px;font-size:1rem;">' + iniciales + '</div>' +
            '<div>' +
              '<div class="cli-name-main">' + nombreCompleto + '</div>' +
              '<div class="cli-name-sub">🪪 Doc: ' + doc + '</div>' +
            '</div>' +
          '</div>' +
          (edadTxt ? '<span class="cli-age-badge">' + edadTxt + '</span>' : '') +
        '</div>' +
        '<div class="cliente-card-meta">' +
          '<div class="cliente-card-row"><span>📱 Celular</span><strong>' + celular + '</strong></div>' +
          '<div class="cliente-card-row"><span>✉️ Correo</span><strong style="word-break:break-all;">' + correo + '</strong></div>' +
          '<div class="cliente-card-row"><span>🎂 Nacimiento</span><strong>' + (fechaNac ? fechaBonita : '—') + '</strong></div>' +
        '</div>' +
        '<div class="cliente-card-actions">' +
          '<button class="btn btn-warning btn-sm" onclick="abrirEditar(' + clienteJson + ')">✏️ Editar</button>' +
          '<button class="btn btn-danger btn-sm" onclick="eliminarCliente(' + id + ', \'' + nombreSeguro + '\')">🗑️ Eliminar</button>' +
        '</div>' +
      '</div>';
  });

  grid.innerHTML = html;
}

/* ---------------------------------------------------------
   CAMBIO DE VISTA (Tabla / Tarjetas)
   --------------------------------------------------------- */
document.getElementById('btnVistaTabla').addEventListener('click', function() {
  vistaActualClientes = 'tabla';
  this.classList.add('active');
  document.getElementById('btnVistaTarjetas').classList.remove('active');
  document.getElementById('contenedorTablaClientes').classList.remove('hidden');
  document.getElementById('contenedorTarjetasClientes').classList.add('hidden');
});

document.getElementById('btnVistaTarjetas').addEventListener('click', function() {
  vistaActualClientes = 'tarjetas';
  this.classList.add('active');
  document.getElementById('btnVistaTabla').classList.remove('active');
  document.getElementById('contenedorTarjetasClientes').classList.remove('hidden');
  document.getElementById('contenedorTablaClientes').classList.add('hidden');
});

/* ---------------------------------------------------------
   FILTRO EN VIVO + BUSCAR EN SERVIDOR POR DOCUMENTO
   --------------------------------------------------------- */
function filtrarClientesEnLista(lista, query) {
  var q = String(query || '').trim().toLowerCase();
  if (!q) return lista || [];
  return (lista || []).filter(function(c) {
    var doc = String(c.Documento || c.documento || '').toLowerCase();
    var nom = String(c.Nombres || c.nombres || '').toLowerCase();
    var ape = String(c.Apellidos || c.apellidos || '').toLowerCase();
    var completo = (nom + ' ' + ape).trim();
    var cel = String(c.Celular || c.celular || '').toLowerCase();
    var cor = String(c.Correo || c.correo || '').toLowerCase();
    return doc.indexOf(q) !== -1 ||
           nom.indexOf(q) !== -1 ||
           ape.indexOf(q) !== -1 ||
           completo.indexOf(q) !== -1 ||
           cel.indexOf(q) !== -1 ||
           cor.indexOf(q) !== -1;
  });
}

document.getElementById('inputBuscarDoc').addEventListener('input', function() {
  var q = this.value.trim();
  if (!q) {
    renderClientes(clientesCache);
    actualizarContadorClientes(clientesCache.length);
    return;
  }
  var filtrados = filtrarClientesEnLista(clientesCache, q);
  renderClientes(filtrados);
  actualizarContadorClientes(filtrados.length, filtrados.length === 1 ? 'resultado' : 'resultados');
});

document.getElementById('btnBuscar').addEventListener('click', function() {
  var q = document.getElementById('inputBuscarDoc').value.trim();
  if (!q) {
    showToast('Ingresa un documento, nombre o correo para buscar', 'warning');
    return;
  }

  var tbody = document.getElementById('bodyClientes');
  var grid = document.getElementById('contenedorTarjetasClientes');
  tbody.innerHTML = '<tr><td colspan="6" class="table-empty"><div class="spinner spinner-sm" style="margin:0 auto"></div></td></tr>';

  /* Siempre cargamos la lista completa del servidor y filtramos en memoria.
     Esto garantiza que correos, nombres y cualquier campo funcionen correctamente. */
  apiFetch('/api/clientes')
    .then(function(r) { return parseResponse(r); })
    .then(function(data) {
      var lista = Array.isArray(data) ? data : (data && (data.data || data.items) ? (data.data || data.items) : []);
      clientesCache = lista;
      var filtrados = filtrarClientesEnLista(lista, q);
      if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="table-empty">No se encontraron clientes que coincidan con: "' + q + '"</td></tr>';
        if (grid) grid.innerHTML = '<div class="table-empty" style="grid-column:1/-1;">No se encontraron clientes que coincidan con: "' + q + '"</div>';
        actualizarContadorClientes(0, 'resultados');
        return;
      }
      renderClientes(filtrados);
      actualizarContadorClientes(filtrados.length, filtrados.length === 1 ? 'resultado' : 'resultados');
    })
    .catch(function(err) {
      tbody.innerHTML = '<tr><td colspan="6" class="table-empty">Error al buscar: ' + err.message + '</td></tr>';
      actualizarContadorClientes(0, 'resultados');
    });
});

document.getElementById('inputBuscarDoc').addEventListener('keydown', function(e) {
  if (e.key === 'Enter') document.getElementById('btnBuscar').click();
});

document.getElementById('btnMostrarTodos').addEventListener('click', function() {
  document.getElementById('inputBuscarDoc').value = '';
  cargarClientes();
});

/* ---------------------------------------------------------
   ABRIR MODAL PARA CREAR / EDITAR
   --------------------------------------------------------- */
document.getElementById('btnNuevoCliente').addEventListener('click', function() {
  clienteEnEdicion = null;
  document.getElementById('modalClienteTitulo').textContent = 'Nuevo Cliente';
  limpiarFormulario('formCliente');
  document.getElementById('clienteId').value = '';
  document.getElementById('cliDocumento').disabled = false;
  limpiarErroresForm();
  document.getElementById('modalCliente').classList.remove('hidden');
});

function abrirEditar(cliente) {
  clienteEnEdicion = cliente;
  document.getElementById('modalClienteTitulo').textContent = 'Editar Cliente';

  document.getElementById('clienteId').value = cliente.Id || cliente.id || '';
  document.getElementById('cliDocumento').value = cliente.Documento || cliente.documento || '';
  document.getElementById('cliNombres').value   = cliente.Nombres || cliente.nombres || '';
  document.getElementById('cliApellidos').value = cliente.Apellidos || cliente.apellidos || '';
  document.getElementById('cliCelular').value   = cliente.Celular || cliente.celular || '';
  document.getElementById('cliCorreo').value    = cliente.Correo || cliente.correo || '';

  var fechaNac = cliente.FechaNacimiento || cliente.fechaNacimiento;
  if (fechaNac) {
    document.getElementById('cliFechaNac').value = String(fechaNac).substring(0, 10);
  } else {
    document.getElementById('cliFechaNac').value = '';
  }

  limpiarErroresForm();
  document.getElementById('modalCliente').classList.remove('hidden');
}

/* ---------------------------------------------------------
   CERRAR MODAL
   --------------------------------------------------------- */
document.getElementById('btnCerrarModal').addEventListener('click', cerrarModal);
document.getElementById('btnCancelarModal').addEventListener('click', cerrarModal);

window.abrirEditar = abrirEditar;
window.eliminarCliente = eliminarCliente;
window.cerrarModal = cerrarModal;

function cerrarModal() {
  document.getElementById('modalCliente').classList.add('hidden');
  clienteEnEdicion = null;
}

/* ---------------------------------------------------------
   GUARDAR CLIENTE (crear o actualizar)
   POST /api/clientes  o  PUT /api/clientes/{id}
   --------------------------------------------------------- */
document.getElementById('btnGuardarCliente').addEventListener('click', function() {
  var id        = document.getElementById('clienteId').value;
  var documento = document.getElementById('cliDocumento').value.trim();
  var nombres   = document.getElementById('cliNombres').value.trim();
  var apellidos = document.getElementById('cliApellidos').value.trim();
  var celular   = document.getElementById('cliCelular').value.trim();
  var correo    = document.getElementById('cliCorreo').value.trim();
  var fechaNac  = document.getElementById('cliFechaNac').value;

  limpiarErroresForm();
  var hayError = false;

  if (!documento) {
    mostrarErrorCampo('cliDocumento', 'errCliDocumento', 'El documento es obligatorio');
    hayError = true;
  }
  if (!nombres) {
    mostrarErrorCampo('cliNombres', 'errCliNombres', 'El nombre es obligatorio');
    hayError = true;
  }
  if (!apellidos) {
    mostrarErrorCampo('cliApellidos', 'errCliApellidos', 'El apellido es obligatorio');
    hayError = true;
  }
  if (hayError) return;

  /* Validación de documento duplicado antes de enviar */
  var idActual = id ? String(id) : '';
  var duplicado = clientesCache.find(function(c) {
    var cDoc = String(c.Documento || c.documento || '').trim().toLowerCase();
    var cId = String(c.Id || c.id || '');
    return cDoc === documento.toLowerCase() && (!clienteEnEdicion || cId !== idActual);
  });

  if (duplicado) {
    var msgDup = 'Ya existe un cliente registrado con el documento "' + documento + '".';
    mostrarErrorCampo('cliDocumento', 'errCliDocumento', msgDup);
    mostrarAlertaModal(msgDup);
    showToast(msgDup, 'error', 5000);
    return;
  }

  var body = {
    Documento: documento,
    Nombres:   nombres,
    Apellidos: apellidos
  };
  if (celular)  body.Celular         = celular;
  if (correo)   body.Correo          = correo;
  if (fechaNac) body.FechaNacimiento = fechaNac;

  var btnGuardar = document.getElementById('btnGuardarCliente');
  btnGuardar.disabled = true;
  btnGuardar.textContent = 'Guardando...';

  var promesa;

  if (clienteEnEdicion) {
    promesa = apiFetch('/api/clientes/' + id, {
      method: 'PUT',
      body:   JSON.stringify(body)
    });
  } else {
    promesa = apiFetch('/api/clientes', {
      method: 'POST',
      body:   JSON.stringify(body)
    });
  }

  /* Manejamos el POST/PUT con un flujo unificado que incluye sincronización y reactivación */
  function ejecutarGuardado() {
    return promesa
      .then(function(r) { return parseResponse(r); })
      .then(function(data) {
        if (data && typeof data === 'object' && (data.success === false || data.error)) {
          return Promise.reject(new Error(data.message || data.Message || data.error || 'No se pudo guardar el cliente.'));
        }

        /* Si estamos CREANDO un cliente que había sido eliminado (soft-delete),
           el backend puede reactivar el registro viejo conservando su nombre anterior. */
        if (!clienteEnEdicion) {
          var creado = (data && data.data) ? data.data : data;
          var idCreado = creado && typeof creado === 'object' ? (creado.Id || creado.id) : null;
          var nomCreado = creado && typeof creado === 'object' ? (creado.Nombres || creado.nombres || '') : '';
          var apeCreado = creado && typeof creado === 'object' ? (creado.Apellidos || creado.apellidos || '') : '';

          if (idCreado && (nomCreado.trim() !== nombres || apeCreado.trim() !== apellidos)) {
            return apiFetch('/api/clientes/' + idCreado, {
              method: 'PUT',
              body:   JSON.stringify(body)
            }).then(function(r2) { return parseResponse(r2); });
          }

          if (!idCreado) {
            return apiFetch('/api/clientes/' + encodeURIComponent(documento))
              .then(function(r2) { return parseResponse(r2); })
              .then(function(buscado) {
                var reg = Array.isArray(buscado) ? buscado[0] : (buscado && buscado.data ? buscado.data : buscado);
                var regId = reg && (reg.Id || reg.id);
                var regNom = reg && (reg.Nombres || reg.nombres || '');
                var regApe = reg && (reg.Apellidos || reg.apellidos || '');
                if (regId && (regNom.trim() !== nombres || regApe.trim() !== apellidos)) {
                  return apiFetch('/api/clientes/' + regId, {
                    method: 'PUT',
                    body:   JSON.stringify(body)
                  }).then(function(r3) { return parseResponse(r3); });
                }
              })
              .catch(function() {});
          }
        }
      });
  }

  /* Intento de guardado. Si falla con "Could not save" (soft-delete), reactivamos. */
  ejecutarGuardado()
    .then(function() {
      var accion = clienteEnEdicion ? 'actualizado' : 'creado';
      showToast('Cliente ' + accion + ' correctamente', 'success');
      cerrarModal();
      cargarClientes();
    })
    .catch(function(err) {
      var msg = err.message || 'Ocurrió un error al guardar el cliente.';

      /* Si falló al CREAR por soft-delete (el documento existe pero fue eliminado),
         recuperamos su ID y hacemos PUT para reactivarlo con los datos nuevos */
      if (!clienteEnEdicion && /could not save|entity|could not|no se pudo|constraint|duplic/i.test(msg)) {
        apiFetch('/api/clientes/' + encodeURIComponent(documento))
          .then(function(r2) { return parseResponse(r2); })
          .then(function(buscado) {
            var reg = Array.isArray(buscado) ? buscado[0] : (buscado && buscado.data ? buscado.data : buscado);
            var regId = reg && (reg.Id || reg.id);
            if (!regId) throw new Error(msg);

            return apiFetch('/api/clientes/' + regId, {
              method: 'PUT',
              body:   JSON.stringify(body)
            })
            .then(function(r3) { return parseResponse(r3); })
            .catch(function() {
              var bodySinFecha = { Documento: documento, Nombres: nombres, Apellidos: apellidos };
              if (celular) bodySinFecha.Celular = celular;
              if (correo)  bodySinFecha.Correo  = correo;
              return apiFetch('/api/clientes/' + regId, {
                method: 'PUT',
                body:   JSON.stringify(bodySinFecha)
              }).then(function(r4) { return parseResponse(r4); });
            });
          })
          .then(function() {
            showToast('Cliente registrado correctamente', 'success');
            cerrarModal();
            cargarClientes();
          })
          .catch(function(err2) {
            var msg2 = (err2 && err2.message) ? err2.message : msg;
            mostrarAlertaModal(msg2);
            showToast('Error: ' + msg2, 'error', 5000);
          })
          .finally(function() {
            btnGuardar.disabled = false;
            btnGuardar.textContent = 'Guardar';
          });
        return; /* salir para que el .finally de abajo no duplique la re-habilitación */
      }

      if (/duplic|exist|documento|registrado|unique|constraint/i.test(msg)) {
        mostrarErrorCampo('cliDocumento', 'errCliDocumento', msg);
      }
      mostrarAlertaModal(msg);
      showToast('Error: ' + msg, 'error', 5000);
    })
    .finally(function() {
      btnGuardar.disabled = false;
      btnGuardar.textContent = 'Guardar';
    });
});

/* ---------------------------------------------------------
   ELIMINAR CLIENTE
   --------------------------------------------------------- */
function eliminarCliente(id, nombre) {
  if (!id) {
    showToast('No se puede eliminar: ID no encontrado', 'error');
    return;
  }

  showConfirm(
    '¿Deseas eliminar al cliente "' + nombre + '"? Esta acción no se puede deshacer.',
    function() {
      apiFetch('/api/clientes/' + id, { method: 'DELETE' })
        .then(function(r) { return parseResponse(r); })
        .then(function() {
          showToast('Cliente eliminado correctamente', 'success');
          cargarClientes();
        })
        .catch(function(err) {
          showToast('No se pudo eliminar: ' + err.message, 'error', 5000);
        });
    },
    'Eliminar Cliente'
  );
}

/* ---------------------------------------------------------
   HELPERS del formulario
   --------------------------------------------------------- */
function limpiarErroresForm() {
  var alerta = document.getElementById('clienteModalAlert');
  if (alerta) {
    alerta.classList.add('hidden');
    alerta.textContent = '';
  }
  ['cliDocumento', 'cliNombres', 'cliApellidos'].forEach(function(id) {
    document.getElementById(id).classList.remove('error');
  });
  ['errCliDocumento', 'errCliNombres', 'errCliApellidos'].forEach(function(id) {
    document.getElementById(id).classList.remove('visible');
  });
}

function mostrarErrorCampo(inputId, errorId, mensajeOpcional) {
  document.getElementById(inputId).classList.add('error');
  var errEl = document.getElementById(errorId);
  if (mensajeOpcional) errEl.textContent = mensajeOpcional;
  errEl.classList.add('visible');
}

function mostrarAlertaModal(mensaje) {
  var alerta = document.getElementById('clienteModalAlert');
  if (!alerta) return;
  alerta.innerHTML = '<span>⚠️</span><span>' + mensaje + '</span>';
  alerta.classList.remove('hidden');
}

/* ---------------------------------------------------------
   INICIALIZACIÓN
   --------------------------------------------------------- */
cargarClientes();
