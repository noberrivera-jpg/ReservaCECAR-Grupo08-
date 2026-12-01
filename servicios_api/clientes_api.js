// ============================================================================
// clientes_api.js - Consumo REST para Clientes
// ============================================================================

function listarClientesAPI() {
    return fetch(SERVIDOR_API + '/api/clientes', {
        method: 'GET',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function buscarClientePorDocumentoAPI(documento) {
    return fetch(SERVIDOR_API + '/api/clientes/' + encodeURIComponent(documento), {
        method: 'GET',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function registrarClienteAPI(datosCliente) {
    return fetch(SERVIDOR_API + '/api/clientes', {
        method: 'POST',
        headers: construirCabeceras(),
        body: JSON.stringify(datosCliente)
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function editarClienteAPI(id, datosCliente) {
    return fetch(SERVIDOR_API + '/api/clientes/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: construirCabeceras(),
        body: JSON.stringify(datosCliente)
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}

function borrarClienteAPI(id) {
    return fetch(SERVIDOR_API + '/api/clientes/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}
