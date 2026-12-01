// ============================================================================
// especialidades_api.js - Consumo REST para Especialidades
// ============================================================================

function listarEspecialidadesAPI() {
    return fetch(SERVIDOR_API + '/api/especialidades', {
        method: 'GET',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function consultarEspecialidadAPI(id) {
    return fetch(SERVIDOR_API + '/api/especialidades/' + encodeURIComponent(id), {
        method: 'GET',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function registrarEspecialidadAPI(datosEsp) {
    return fetch(SERVIDOR_API + '/api/especialidades', {
        method: 'POST',
        headers: construirCabeceras(),
        body: JSON.stringify(datosEsp)
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function editarEspecialidadAPI(id, datosEsp) {
    return fetch(SERVIDOR_API + '/api/especialidades/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: construirCabeceras(),
        body: JSON.stringify(datosEsp)
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}

function borrarEspecialidadAPI(id) {
    return fetch(SERVIDOR_API + '/api/especialidades/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}
