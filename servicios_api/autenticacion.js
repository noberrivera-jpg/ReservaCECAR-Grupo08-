// ============================================================================
// autenticacion.js - Control de sesión del gestor
// ============================================================================

/**
 * Envía las credenciales al endpoint POST /api/sesion.
 */
function iniciarSesionAPI(usuario, clave) {
    return fetch(SERVIDOR_API + '/api/sesion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Usuario: usuario, Clave: clave })
    }).then(function(res) {
        return procesarRespuesta(res);
    });
}

/**
 * Cierra la sesión actual eliminando únicamente las credenciales de acceso,
 * sin borrar respaldos auxiliares locales (fechas o servicios inactivos).
 */
function cerrarSesionAPI() {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    localStorage.removeItem('empresaId');
    localStorage.removeItem('empresaNombre');
    localStorage.removeItem('apiKey');
    localStorage.removeItem(ID_EMPRESA.toString());
    sessionStorage.clear();
}

/**
 * Retorna el token JWT almacenado o null si no hay sesión.
 */
function leerToken() {
    return localStorage.getItem('token');
}

/**
 * Protege las vistas internas redirigiendo al acceso si no existe un token válido.
 */
function exigirSesionActiva() {
    if (!leerToken()) {
        if (window.location.href.indexOf('/vistas/') !== -1) {
            window.location.href = 'acceso.html';
        } else {
            window.location.href = 'vistas/acceso.html';
        }
    }
}
