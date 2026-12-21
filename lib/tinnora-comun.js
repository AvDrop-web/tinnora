// TINNORA · utilidades comunes de la app y del panel de administrador
(function () {
  "use strict";
  var cfg = window.TINNORA_CONFIG || {};
  var configurado = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  // El panel de administración usa su propia sesión, que se cierra al cerrar la pestaña
  var esAdmin = /^\/admin(\/|$)/.test(location.pathname);
  var almacen = null;
  try { almacen = esAdmin ? window.sessionStorage : window.localStorage; } catch (e) {}
  var sb = configurado ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit",
            storageKey: esAdmin ? "tinnora-admin" : "tinnora-app", storage: almacen || undefined }
  }) : null;
  var porTelefono = cfg.METODO_ACCESO === "telefono";

  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function iniciarTamano(boton) {
    var clases = ["", "texto-grande", "texto-muy-grande"], nivel = 0;
    try { nivel = parseInt(localStorage.getItem("tinnora-texto") || "0", 10) || 0; } catch (e) {}
    function aplicar() {
      document.documentElement.classList.remove("texto-grande", "texto-muy-grande");
      if (clases[nivel]) document.documentElement.classList.add(clases[nivel]);
    }
    aplicar();
    boton.addEventListener("click", function () {
      nivel = (nivel + 1) % clases.length; aplicar();
      try { localStorage.setItem("tinnora-texto", String(nivel)); } catch (e) {}
    });
  }

  function mensajeError(error) {
    var m = (error && (error.message || error.error_description)) || "";
    if (/rate limit|too many|security purposes/i.test(m)) return "Has pedido varios códigos seguidos. Espera un minuto y vuelve a intentarlo.";
    if (/signups not allowed|not found|user not found/i.test(m)) return "No hay ninguna cuenta con ese email.";
    if (/expired|invalid|token/i.test(m)) return "El código no es correcto o ha caducado. Revísalo o pide uno nuevo.";
    if (/18/.test(m)) return "TINNORA es solo para mayores de 18 años.";
    if (/fetch|network|Failed/i.test(m)) return "No hay conexión. Revisa tu internet y vuelve a intentarlo.";
    return "Algo no ha ido bien. Vuelve a intentarlo en un momento.";
  }

  function normalizarTelefono(t) {
    var s = (t || "").replace(/[\s.\-()]/g, "");
    if (/^\d{9}$/.test(s)) s = "+34" + s;
    if (/^00\d+$/.test(s)) s = "+" + s.slice(2);
    return /^\+\d{9,15}$/.test(s) ? s : null;
  }

  // Pantalla para entrar con un código. Devuelve una promesa que se cumple con la sesión.
  function pantallaEntrar(vista, opciones) {
    opciones = opciones || {};
    return new Promise(function (resolver) {
      function paso1(valorPrevio) {
        vista.innerHTML = "";
        vista.appendChild(el("h1", null, opciones.titulo || "Entra en TINNORA"));
        if (opciones.intro) { opciones.intro().forEach(function (n) { vista.appendChild(n); }); }
        else vista.appendChild(el("p", "texto-suave", porTelefono
          ? "Te enviaremos un código por SMS. Sin contraseñas que recordar."
          : "Te enviaremos un código a tu email. Sin contraseñas que recordar."));
        var f = el("form", "tarjeta"); f.noValidate = true;
        var campo = el("div", "campo");
        var lab = el("label", null, porTelefono ? "Tu móvil" : "Tu email"); lab.setAttribute("for", "contacto");
        var inp = el("input"); inp.id = "contacto";
        if (porTelefono) { inp.type = "tel"; inp.inputMode = "tel"; inp.autocomplete = "tel"; inp.placeholder = "600 000 000"; }
        else { inp.type = "email"; inp.inputMode = "email"; inp.autocomplete = "email"; inp.placeholder = "nombre@ejemplo.com"; }
        if (valorPrevio) inp.value = valorPrevio;
        campo.appendChild(lab); campo.appendChild(inp);
        var err = el("p", "error"); err.hidden = true; err.setAttribute("role", "alert");
        var b = el("button", "principal", "Enviarme el código"); b.type = "submit";
        f.appendChild(campo); f.appendChild(err); f.appendChild(b);
        vista.appendChild(f);
        if (opciones.pie) vista.appendChild(opciones.pie());
        f.addEventListener("submit", async function (e) {
          e.preventDefault(); err.hidden = true;
          var destino = porTelefono ? normalizarTelefono(inp.value) : inp.value.trim().toLowerCase();
          if (!destino || (!porTelefono && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(destino))) {
            err.textContent = porTelefono ? "Revisa el móvil: debe tener al menos 9 cifras." : "Revisa el email: parece que falta algo.";
            err.hidden = false; inp.focus(); return;
          }
          b.disabled = true; b.textContent = "Enviando…";
          var res = await sb.auth.signInWithOtp(porTelefono
            ? { phone: destino, options: { shouldCreateUser: opciones.crearUsuario !== false } }
            : { email: destino, options: { shouldCreateUser: opciones.crearUsuario !== false, emailRedirectTo: location.origin + location.pathname } });
          b.disabled = false; b.textContent = "Enviarme el código";
          if (res.error) { err.textContent = mensajeError(res.error); err.hidden = false; return; }
          paso2(destino);
        });
        if (!opciones.sinFoco) inp.focus();
      }

      function paso2(destino) {
        vista.innerHTML = "";
        vista.appendChild(el("h1", null, porTelefono ? "Escribe el código" : "Mira tu email"));
        var p = el("p", "texto-suave", porTelefono ? "Te lo hemos enviado por SMS al " : "Te lo hemos enviado a ");
        p.appendChild(el("strong", null, destino));
        p.appendChild(document.createTextNode(porTelefono ? "." : ". Si no lo ves, mira en la carpeta de correo no deseado."));
        vista.appendChild(p);
        if (!porTelefono) vista.appendChild(el("p", "texto-suave", "Pulsa el enlace del email para entrar. Si el email trae un código de 6 cifras, también puedes escribirlo aquí."));
        var f = el("form", "tarjeta"); f.noValidate = true;
        var campo = el("div", "campo");
        var lab = el("label", null, "Código"); lab.setAttribute("for", "codigo-acceso");
        var inp = el("input"); inp.id = "codigo-acceso"; inp.type = "text"; inp.inputMode = "numeric";
        inp.autocomplete = "one-time-code"; inp.maxLength = 10; inp.placeholder = "123456";
        inp.style.letterSpacing = ".3em"; inp.style.fontSize = "1.75rem"; inp.style.textAlign = "center";
        campo.appendChild(lab); campo.appendChild(inp);
        var err = el("p", "error"); err.hidden = true; err.setAttribute("role", "alert");
        var b = el("button", "principal", "Entrar"); b.type = "submit";
        f.appendChild(campo); f.appendChild(err); f.appendChild(b);
        vista.appendChild(f);
        var otra = el("button", "enlace-boton", porTelefono ? "Cambiar el móvil o pedir otro código" : "Cambiar el email o pedir otro código");
        otra.type = "button"; otra.addEventListener("click", function () { paso1(destino); });
        vista.appendChild(otra);
        f.addEventListener("submit", async function (e) {
          e.preventDefault(); err.hidden = true;
          var token = inp.value.replace(/\D/g, "");
          if (token.length < 6) { err.textContent = "El código tiene al menos 6 cifras."; err.hidden = false; inp.focus(); return; }
          b.disabled = true; b.textContent = "Comprobando…";
          var res = await sb.auth.verifyOtp(porTelefono
            ? { phone: destino, token: token, type: "sms" }
            : { email: destino, token: token, type: "email" });
          b.disabled = false; b.textContent = "Entrar";
          if (res.error || !res.data || !res.data.session) { err.textContent = mensajeError(res.error || { message: "invalid" }); err.hidden = false; return; }
          resolver(res.data.session);
        });
        inp.focus();
      }

      paso1();
    });
  }

  function pantallaSinConfigurar(vista) {
    vista.innerHTML = "";
    vista.appendChild(el("h1", null, "Muy pronto"));
    vista.appendChild(el("p", "texto-suave", "Estamos terminando de preparar esta parte de TINNORA. Vuelve en unos días."));
    var a = el("a", "secundario", "Volver a tinnora.org"); a.href = "/";
    a.style.display = "flex"; a.style.alignItems = "center"; a.style.justifyContent = "center"; a.style.textDecoration = "none";
    vista.appendChild(a);
  }

  function descargar(nombre, contenido, tipo) {
    var blob = new Blob([contenido], { type: tipo || "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a"); a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function csv(filas) {
    return "﻿" + filas.map(function (f) {
      return f.map(function (v) {
        var s = v == null ? "" : (typeof v === "object" ? JSON.stringify(v) : String(v));
        return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(";");
    }).join("\n");
  }

  window.TINNORA = {
    sb: sb, configurado: configurado, porTelefono: porTelefono, el: el,
    iniciarTamano: iniciarTamano, pantallaEntrar: pantallaEntrar, pantallaSinConfigurar: pantallaSinConfigurar,
    mensajeError: mensajeError, descargar: descargar, csv: csv
  };
})();
