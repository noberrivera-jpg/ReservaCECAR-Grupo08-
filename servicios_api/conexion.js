// ============================================================================
// conexion.js - Configuración central y manejo de respuestas HTTP
// Proyecto: ReservaCECAR - Edición Maxi
// ============================================================================

var SERVIDOR_API = "https://api.ehily.cecar.cloud";
var ID_EMPRESA = 20;
var CLAVE_API_PUBLICA = localStorage.getItem('apiKey') || "V3#nL7@q";

/**
 * Construye las cabeceras HTTP para peticiones del gestor.
 * Incluye siempre X-Empresa-Id y X-Api-Key junto con el token Bearer si existe,
 * asegurando compatibilidad con todos los endpoints del backend.
 */
function construirCabeceras() {
    var token = localStorage.getItem('token');
    var cabeceras = {
        'Content-Type': 'application/json',
        'X-Empresa-Id': ID_EMPRESA.toString(),
        'X-Api-Key': CLAVE_API_PUBLICA
    };
    if (token) {
        cabeceras['Authorization'] = 'Bearer ' + token;
    }
    return cabeceras;
}

/**
 * Construye las cabeceras para operaciones públicas (por ejemplo reserva de cliente nuevo).
 */
function construirCabecerasPublicas() {
    return construirCabeceras();
}

/**
 * Procesa la respuesta de fetch de forma segura contra respuestas vacías (204 o sin cuerpo)
 * y extrae el mensaje de error exacto cuando el servidor responde con código de fallo.
 */
function procesarRespuesta(respuesta) {
    if (respuesta.status === 204) {
        return Promise.resolve({ success: true, data: [] });
    }

    return respuesta.text().then(function(textoPlano) {
        var contenido = null;
        if (textoPlano && textoPlano.trim() !== '') {
            try {
                contenido = JSON.parse(textoPlano);
            } catch (err) {
                contenido = textoPlano;
            }
        }

        if (respuesta.ok) {
            if (contenido && typeof contenido === 'object' && contenido.success === false) {
                throw new Error(contenido.message || 'El servidor reportó una falla en la operación.');
            }
            return contenido !== null ? contenido : { success: true, data: [] };
        }

        var mensajeError = 'Error HTTP ' + respuesta.status;
        if (contenido && typeof contenido === 'object') {
            mensajeError = contenido.message || contenido.error || contenido.title || JSON.stringify(contenido);
        } else if (typeof contenido === 'string' && contenido.trim() !== '') {
            mensajeError = contenido;
        }
        throw new Error(mensajeError);
    });
}

/**
 * Desenvuelve la propiedad .data cuando la API responde con { success: true, data: ... }.
 */
function obtenerContenido(respuesta) {
    if (!respuesta) return [];
    if (Array.isArray(respuesta)) return respuesta;
    if (respuesta && respuesta.data !== undefined) return respuesta.data;
    return respuesta;
}
