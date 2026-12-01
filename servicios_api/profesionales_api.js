// ============================================================================
// profesionales_api.js - Consumo REST para Profesionales
// ============================================================================

function listarProfesionalesAPI(consulta) {
    var url = SERVIDOR_API + '/api/Profesionales' + (consulta || '');
    return fetch(url, {
        method: 'GET',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

/**
 * Consulta activos e inactivos mediante ?soloActivos=true y ?soloActivos=false
 * y los combina por ID sin duplicados.
 */
function listarTodosProfesionalesAPI() {
    var urls = [
        SERVIDOR_API + '/api/Profesionales?soloActivos=true',
        SERVIDOR_API + '/api/Profesionales?soloActivos=false'
    ];

    var llamadas = urls.map(function(url) {
        return fetch(url, {
            method: 'GET',
            headers: construirCabeceras()
        }).then(function(res) {
            if (!res.ok) return [];
            return procesarRespuesta(res).then(function(datos) {
                var arr = obtenerContenido(datos);
                return Array.isArray(arr) ? arr : [];
            });
        }).catch(function() {
            return [];
        });
    });

    return Promise.all(llamadas).then(function(grupos) {
        var vistos = {};
        var unificados = [];
        grupos.forEach(function(lista) {
            if (!Array.isArray(lista)) return;
            lista.forEach(function(p) {
                if (!p || typeof p !== 'object') return;
                var clave = (p.id || p.Id || p.profesionalId || p.documento || '').toString();
                if (clave && !vistos[clave]) {
                    vistos[clave] = true;
                    unificados.push(p);
                }
            });
        });
        return unificados;
    });
}

function registrarProfesionalAPI(datosProf) {
    return fetch(SERVIDOR_API + '/api/Profesionales', {
        method: 'POST',
        headers: construirCabeceras(),
        body: JSON.stringify(datosProf)
    }).then(function(res) {
        return procesarRespuesta(res);
    }).then(function(datos) {
        return obtenerContenido(datos);
    });
}

function editarProfesionalAPI(id, datosProf) {
    return fetch(SERVIDOR_API + '/api/Profesionales/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: construirCabeceras(),
        body: JSON.stringify(datosProf)
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}

function borrarProfesionalAPI(id) {
    return fetch(SERVIDOR_API + '/api/Profesionales/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: construirCabeceras()
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}
