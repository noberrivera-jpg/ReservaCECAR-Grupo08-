/* =========================================================
   api.js – Configuración centralizada de peticiones HTTP
   ReservaCECAR – Arquitectura Asincrónica Segura
   ========================================================= */

var BASE_URL = 'https://api.ehily.cecar.cloud';
var FALLBACK_URL = 'https://api.reservacecar.cecar.cloud';

/* Identificador de empresa asignada (configurable dinámicamente) */
var EMPRESA_ID = parseInt(localStorage.getItem('empresa_id') || '20', 10);
var API_KEY = localStorage.getItem('api_key') || 'V3#nL7@q';

/**
 * Retorna las cabeceras estándar para peticiones al backend.
 * Incluye Bearer token cuando hay sesión activa y siempre envía
 * X-Empresa-Id y X-Api-Key para garantizar compatibilidad con todos los endpoints.
 */
function obtenerCabeceras(tokenRequerido) {
  var token = sessionStorage.getItem('token');
  var headers = {
    'Content-Type': 'application/json',
    'X-Empresa-Id': EMPRESA_ID.toString(),
    'X-Api-Key': API_KEY
  };

  if (token && tokenRequerido !== false) {
    headers['Authorization'] = 'Bearer ' + token;
  }
  return headers;
}

/**
 * Petición autenticada para recursos protegidos del gestor.
 * Cuenta con conmutación por error (fallback) entre dominios de CECAR.
 */
function apiFetch(endpoint, options) {
  options = options || {};
  var activeBase = localStorage.getItem('api_base_url') || BASE_URL;
  var headers = obtenerCabeceras(true);

  if (options.headers) {
    Object.keys(options.headers).forEach(function(key) {
      headers[key] = options.headers[key];
    });
  }

  var fetchOptions = {
    method: options.method || 'GET',
    headers: headers
  };

  if (options.body) {
    fetchOptions.body = (typeof options.body === 'string') 
      ? options.body 
      : JSON.stringify(options.body);
  }

  return fetch(activeBase + endpoint, fetchOptions)
    .catch(function(err) {
      /* Reintento automático con URL alternativa si ocurre falla de red */
      var altBase = (activeBase === BASE_URL) ? FALLBACK_URL : BASE_URL;
      console.warn('Conexión primaria no disponible. Probando alternativa: ' + altBase, err);
      return fetch(altBase + endpoint, fetchOptions).then(function(res) {
        BASE_URL = altBase;
        localStorage.setItem('api_base_url', altBase);
        return res;
      });
    })
    .then(function(response) {
      if (response.status === 401) {
        /* Sesión inválida o expirada */
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('usuario');
        var esEnSubcarpeta = window.location.pathname.indexOf('/pages/') !== -1;
        window.location.href = esEnSubcarpeta ? '../login.html?expirada=1' : 'login.html?expirada=1';
        return Promise.reject(new Error('Su sesión ha expirado. Por favor ingrese de nuevo.'));
      }
      return response;
    });
}

/**
 * Petición pública sin requerir token Bearer (ej. login o consultas de clientes nuevos).
 */
function apiFetchPublic(endpoint, options) {
  options = options || {};
  var activeBase = localStorage.getItem('api_base_url') || BASE_URL;
  var headers = obtenerCabeceras(false);

  if (options.headers) {
    Object.keys(options.headers).forEach(function(key) {
      headers[key] = options.headers[key];
    });
  }

  var fetchOptions = {
    method: options.method || 'POST',
    headers: headers
  };

  if (options.body) {
    fetchOptions.body = (typeof options.body === 'string') 
      ? options.body 
      : JSON.stringify(options.body);
  }

  return fetch(activeBase + endpoint, fetchOptions)
    .catch(function(err) {
      var altBase = (activeBase === BASE_URL) ? FALLBACK_URL : BASE_URL;
      return fetch(altBase + endpoint, fetchOptions).then(function(res) {
        BASE_URL = altBase;
        localStorage.setItem('api_base_url', altBase);
        return res;
      });
    });
}

/**
 * Procesa la respuesta HTTP de manera segura:
 * - Evita errores de sintaxis si el backend devuelve 204 No Content o texto plano.
 * - Desempaqueta mensajes de error semánticos o diccionarios de validación.
 */
function parseResponse(response) {
  if (response.status === 204) {
    return Promise.resolve({ success: true, status: 204, data: [] });
  }

  return response.text().then(function(rawText) {
    var data = null;
    if (rawText && rawText.trim().length > 0) {
      try {
        data = JSON.parse(rawText);
      } catch (parseError) {
        if (response.ok) {
          return { success: true, message: rawText };
        }
        return Promise.reject(new Error('Respuesta no válida del servidor: ' + rawText));
      }
    } else {
      data = response.ok ? { success: true } : {};
    }

    if (response.ok) {
      return data;
    }

    /* Extracción de mensaje de error descriptivo */
    var mensaje = data.message || data.Message || data.title || data.error || data.detail;

    if (data.errors && typeof data.errors === 'object') {
      var listaErrores = [];
      Object.keys(data.errors).forEach(function(k) {
        var errItem = data.errors[k];
        if (Array.isArray(errItem)) {
          listaErrores.push(errItem.join(', '));
        } else if (typeof errItem === 'string') {
          listaErrores.push(errItem);
        }
      });
      if (listaErrores.length > 0) {
        mensaje = listaErrores.join(' | ');
      }
    }

    if (!mensaje) {
      mensaje = 'Error ' + response.status + ' en el servidor (' + response.statusText + ')';
    }

    return Promise.reject(new Error(mensaje));
  });
}
