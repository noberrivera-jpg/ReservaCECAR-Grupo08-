/* =========================================================
   auth.js – Control de autenticación y sesión de usuario
   ReservaCECAR – Grupo Gestor
   ========================================================= */

/**
 * Guarda las credenciales de la sesión activa
 */
function guardarSesion(token, usuario, empresaNombre) {
  sessionStorage.setItem('token', token);
  sessionStorage.setItem('usuario', usuario || 'Usuario');
  sessionStorage.setItem('empresa_nombre', empresaNombre || ('Centro de Servicios CECAR'));
}

/**
 * Verifica si hay una sesión activa en la aplicación.
 * Si no está autenticado, redirige automáticamente al login.
 */
function requireAuth(rutaLogin) {
  rutaLogin = rutaLogin || 'login.html';
  var token = sessionStorage.getItem('token');
  if (!token) {
    window.location.href = rutaLogin;
  }
}

/**
 * Devuelve verdadero si existe un token almacenado.
 */
function estaAutenticado() {
  return Boolean(sessionStorage.getItem('token'));
}

/**
 * Extrae el token de forma resiliente desde distintas estructuras de respuesta.
 */
function extraerTokenRespuesta(data) {
  if (!data) return null;
  if (typeof data === 'string') {
    var trimmed = data.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof data === 'object') {
    var directo = data.token || data.Token || data.access_token || data.accessToken ||
                  data.AccessToken || data.jwt || data.Jwt || data.JWT ||
                  data.id_token || data.idToken || data.bearer;
    if (directo && typeof directo === 'string') return directo;

    if (data.data) {
      var enData = extraerTokenRespuesta(data.data);
      if (enData) return enData;
    }
    if (data.result) {
      var enResult = extraerTokenRespuesta(data.result);
      if (enResult) return enResult;
    }
    if (data.respuesta) {
      var enResp = extraerTokenRespuesta(data.respuesta);
      if (enResp) return enResp;
    }
    /* Si parseResponse envolvió un token en texto plano como { success: true, message: rawText } */
    if (data.success === true && typeof data.message === 'string' && data.message.trim().length > 15) {
      return data.message.trim();
    }
    /* Búsqueda de respaldo por formato JWT */
    var keys = Object.keys(data);
    for (var i = 0; i < keys.length; i++) {
      var val = data[keys[i]];
      if (typeof val === 'string' && /^eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/.test(val.trim())) {
        return val.trim();
      }
    }
  }
  return null;
}

/**
 * Realiza el inicio de sesión contra el endpoint /api/sesion.
 */
function login(usuario, clave) {
  return apiFetchPublic('/api/sesion', {
    method: 'POST',
    body: {
      Usuario: usuario,
      Clave: clave
    }
  })
  .then(function(res) {
    return parseResponse(res);
  })
  .then(function(data) {
    var token = extraerTokenRespuesta(data);

    if (!token) {
      return Promise.reject(new Error('No se recibió la llave de acceso (token) del servidor.'));
    }

    var nombreUsuario = (data && typeof data === 'object' && (data.usuario || data.Usuario || data.user)) || usuario;
    var empresaNombre = (data && typeof data === 'object' && (data.empresa || data.Empresa)) || 'Centro de Servicios CECAR';

    guardarSesion(token, nombreUsuario, empresaNombre);
    window.location.href = 'dashboard.html';
    return data;
  });
}

/**
 * Cierra la sesión activa de forma segura sin conservar credenciales.
 */
function logout() {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('usuario');
  sessionStorage.removeItem('empresa_nombre');
  localStorage.removeItem('token');
  localStorage.removeItem('usuario');
  localStorage.removeItem('empresa_nombre');

  var enSubcarpeta = window.location.pathname.indexOf('/pages/') !== -1;
  window.location.href = enSubcarpeta ? '../login.html' : 'login.html';
}

/**
 * Obtiene el nombre del usuario conectado actualmente.
 */
function getUsuario() {
  return sessionStorage.getItem('usuario') || 'Gestor Autorizado';
}

/**
 * Obtiene el nombre o etiqueta de la empresa actual.
 */
function getEmpresa() {
  return sessionStorage.getItem('empresa_nombre') || ('Centro CECAR #' + EMPRESA_ID);
}

/**
 * Despliega los datos del usuario en los elementos visuales del shell.
 */
function renderUserInfo() {
  var elUsuario = document.getElementById('userName');
  var elEmpresa = document.getElementById('companyName');
  var elEmpresaNav = document.getElementById('companyNameNav');
  var elAvatar = document.getElementById('avatarInicial');

  var u = getUsuario();
  var e = getEmpresa();

  if (elUsuario) elUsuario.textContent = u.split('@')[0] || u;
  if (elEmpresa) elEmpresa.textContent = e;
  if (elEmpresaNav) elEmpresaNav.textContent = e;
  if (elAvatar && u) {
    elAvatar.textContent = u.charAt(0).toUpperCase();
  }
}
