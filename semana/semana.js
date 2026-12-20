// TINNORA · página de la pregunta semanal (se abre desde el email)
// El enlace lleva un código personal en la parte de la dirección que va
// detrás de «#», que el navegador nunca envía al servidor de la web.
(function () {
  "use strict";
  var vista = document.getElementById("vista");
  var cfg = window.TINNORA_CONFIG || {};
  var sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  var datos = null;
  var trato = "tu";
  function T(tu, usted) { return trato === "usted" ? usted : tu; }

  function el(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }
  function boton(clase, texto, fn) { var b = el("button", clase, texto); b.type = "button"; b.addEventListener("click", fn); return b; }
  function limpiar() { vista.innerHTML = ""; vista.scrollTop = 0; window.scrollTo(0, 0); }
  function enlaceEspacio() { var a = el("a", "enlace-boton", T("Ir a mi espacio en TINNORA", "Ir a mi espacio en TINNORA")); a.href = "/app/"; return a; }

  // Tamaño de letra (el mismo que en el resto de la web)
  (function () {
    var clases = ["", "texto-grande", "texto-muy-grande"], nivel = 0;
    try { nivel = parseInt(localStorage.getItem("tinnora-texto") || "0", 10) || 0; } catch (e) {}
    function aplicar() {
      document.documentElement.classList.remove("texto-grande", "texto-muy-grande");
      if (clases[nivel]) document.documentElement.classList.add(clases[nivel]);
    }
    aplicar();
    document.getElementById("tamano-texto").addEventListener("click", function () {
      nivel = (nivel + 1) % clases.length; aplicar();
      try { localStorage.setItem("tinnora-texto", String(nivel)); } catch (e) {}
    });
  })();

  // ---------- Leer el enlace ----------
  var params = new URLSearchParams(location.hash.slice(1));
  var token = params.get("t") || "";
  var numero = parseInt(params.get("n"), 10);
  var quiereBaja = params.get("baja") === "1";
  if (/^[0-9a-f]{64}$/.test(token)) {
    // Quitamos el número de la dirección para que al recargar no se vuelva a guardar
    try { history.replaceState(null, "", location.pathname + "#t=" + token); } catch (e) {}
  }

  // ---------- Pantallas de error ----------
  function pantallaError(err, reintentar) {
    limpiar();
    var caducado = err && /enlace_caducado/.test(err.message || "");
    if (caducado || !reintentar) {
      vista.appendChild(el("h1", null, caducado ? "Este enlace ha caducado" : "Este enlace no es válido"));
      vista.appendChild(el("p", "texto-suave", caducado
        ? T("Cada enlace sirve durante 8 días. El domingo te llegará uno nuevo. También puedes entrar en tu espacio.",
            "Cada enlace sirve durante 8 días. El domingo le llegará uno nuevo. También puede entrar en su espacio.")
        : "Abre el enlace directamente desde el último email de TINNORA."));
    } else {
      vista.appendChild(el("h1", null, "No se ha podido conectar"));
      vista.appendChild(el("p", "texto-suave", T("Revisa tu conexión a internet y vuelve a intentarlo.", "Revise su conexión a internet y vuelva a intentarlo.")));
      vista.appendChild(boton("principal", "Reintentar", reintentar));
    }
    vista.appendChild(enlaceEspacio());
  }

  async function llamar(fn, args) {
    var r = await sb.rpc(fn, args);
    if (r.error) throw r.error;
    return r.data;
  }

  // ---------- Pregunta principal (1 a 10) ----------
  function botonesNumeros(alElegir, actual) {
    var g = el("div", "escala10");
    for (var n = 1; n <= 10; n++) {
      (function (v) {
        var b = boton("opcion nivel-" + (v <= 3 ? "bajo" : (v <= 6 ? "medio" : "alto")), String(v), function () { alElegir(v); });
        b.setAttribute("aria-label", v + " de 10");
        if (actual === v) b.setAttribute("aria-pressed", "true");
        g.appendChild(b);
      })(n);
    }
    return g;
  }

  function pantallaPregunta() {
    limpiar();
    vista.appendChild(el("h1", null, "Hola, " + datos.nombre));
    vista.appendChild(el("p", null, T("Esta semana, ¿cuánto te ha molestado el pitido?", "Esta semana, ¿cuánto le ha molestado el pitido?")));
    var t = el("section", "tarjeta");
    t.appendChild(botonesNumeros(guardarNumero, datos.molestia));
    var ley = el("p", "leyenda"); ley.appendChild(el("span", null, "1 = casi nada")); ley.appendChild(el("span", null, "10 = muchísimo"));
    t.appendChild(ley);
    vista.appendChild(t);
    pieComun();
  }

  async function guardarNumero(n) {
    limpiar(); vista.appendChild(el("p", "texto-suave", "Guardando…"));
    try {
      datos = await llamar("semanal_guardar", { p_token: token, p_molestia: n });
      trato = datos.trato || "tu";
      pantallaGuardado();
    } catch (e) { pantallaError(e, function () { guardarNumero(n); }); }
  }

  // ---------- Tras guardar: aviso, tres preguntas opcionales y evolución ----------
  function grupoOpciones(nombre, opciones, actual) {
    var g = el("div", "grupo");
    opciones.forEach(function (op) {
      var l = el("label", "radio");
      var i = document.createElement("input"); i.type = "radio"; i.name = nombre; i.value = op;
      if (actual === op) i.checked = true;
      l.appendChild(i); l.appendChild(el("span", null, op));
      g.appendChild(l);
    });
    return g;
  }

  function pantallaGuardado() {
    limpiar();
    vista.appendChild(el("h1", null, "Guardado: " + datos.molestia + " esta semana"));
    if (datos.alerta) {
      var a = el("div", "burbuja alerta"); a.setAttribute("role", "alert");
      a.appendChild(el("strong", null, T("Siento que esta semana te haya molestado tanto", "Siento que esta semana le haya molestado tanto")));
      a.appendChild(document.createTextNode(T(
        "Si sigue así, háblalo con tu médico: la molestia intensa tiene tratamiento y no tienes por qué aguantarla sin ayuda. Si el pitido ha cambiado de golpe o de repente oyes peor, consulta hoy mismo.",
        "Si sigue así, háblelo con su médico: la molestia intensa tiene tratamiento y no tiene por qué aguantarla sin ayuda. Si el pitido ha cambiado de golpe o de repente oye peor, consulte hoy mismo.")));
      vista.appendChild(a);
    }
    vista.appendChild(boton("enlace-boton", T("¿Te has equivocado? Cambiar el número", "¿Se ha equivocado? Cambiar el número"), pantallaPregunta));

    var f = el("form", "tarjeta"); f.noValidate = true;
    f.appendChild(el("h2", null, T("Tres preguntas más (opcional)", "Tres preguntas más (opcional)")));
    var fs1 = el("fieldset"); fs1.appendChild(el("legend", null, T("¿Cómo has dormido esta semana?", "¿Cómo ha dormido esta semana?")));
    fs1.appendChild(grupoOpciones("sueno", ["Mal", "Regular", "Bien"], datos.sueno)); f.appendChild(fs1);
    var fs2 = el("fieldset"); fs2.appendChild(el("legend", null, T("¿Has tenido más estrés de lo normal?", "¿Ha tenido más estrés de lo normal?")));
    fs2.appendChild(grupoOpciones("estres", ["Sí", "No"], datos.estres)); f.appendChild(fs2);
    var c = el("div", "campo");
    var lb = el("label", null, T("¿Ha pasado algo nuevo?", "¿Ha pasado algo nuevo?")); lb.htmlFor = "novedad";
    var ta = document.createElement("textarea"); ta.id = "novedad"; ta.maxLength = 500; ta.rows = 3;
    ta.placeholder = "Por ejemplo: ruido fuerte, catarro, cambio de medicación…";
    if (datos.novedad) ta.value = datos.novedad;
    c.appendChild(lb); c.appendChild(ta);
    c.appendChild(el("p", "ayuda", T("No escribas tu nombre ni datos de otras personas.", "No escriba su nombre ni datos de otras personas.")));
    f.appendChild(c);
    var err = el("p", "error"); err.hidden = true; err.setAttribute("role", "alert"); f.appendChild(err);
    var g = el("button", "principal", "Guardar"); g.type = "submit"; f.appendChild(g);
    f.addEventListener("submit", async function (e) {
      e.preventDefault(); err.hidden = true; g.disabled = true; g.textContent = "Guardando…";
      var sueno = (f.querySelector("input[name=sueno]:checked") || {}).value || null;
      var estres = (f.querySelector("input[name=estres]:checked") || {}).value || null;
      try {
        var d = await llamar("semanal_guardar", { p_token: token, p_sueno: sueno, p_estres: estres, p_novedad: ta.value });
        d.alerta = datos.alerta; datos = d;
        pantallaFinal();
      } catch (x) {
        g.disabled = false; g.textContent = "Guardar";
        err.textContent = /enlace_caducado/.test(x.message || "") ? "Este enlace ha caducado." : "No se ha podido guardar. Revisa tu conexión y vuelve a pulsar «Guardar».";
        err.hidden = false;
      }
    });
    vista.appendChild(f);
    vista.appendChild(boton("enlace-boton", T("Prefiero no responder más", "Prefiero no responder más"), pantallaFinal));
  }

  function tarjetaEvolucion() {
    var t = el("section", "tarjeta");
    t.appendChild(el("h2", null, T("Tu evolución", "Su evolución")));
    var hist = datos.historial || [];
    if (hist.length < 2) t.appendChild(el("p", "texto-suave", T("Cuando respondas unas semanas más, aquí verás cómo cambia tu pitido.", "Cuando responda unas semanas más, aquí verá cómo cambia su pitido.")));
    t.appendChild(window.TINNORA_GRAFICA(hist));
    return t;
  }

  function pantallaFinal() {
    limpiar();
    vista.appendChild(el("h1", null, "¡Gracias, " + datos.nombre + "!"));
    vista.appendChild(el("p", "texto-suave", T("Nos vemos el domingo que viene, a las 19:00.", "Nos vemos el domingo que viene, a las 19:00.")));
    vista.appendChild(tarjetaEvolucion());
    pieComun();
  }

  function pieComun() {
    vista.appendChild(enlaceEspacio());
    vista.appendChild(boton("enlace-boton", "Dejar de recibir estos emails", pantallaBaja));
  }

  // ---------- Baja ----------
  function pantallaBaja() {
    limpiar();
    vista.appendChild(el("h1", null, "¿Dejar de recibir la pregunta semanal?"));
    vista.appendChild(el("p", "texto-suave", T(
      "No te volveremos a escribir los domingos. Tus respuestas anteriores se mantienen; puedes borrarlas cuando quieras desde «Mis datos» en tu espacio.",
      "No le volveremos a escribir los domingos. Sus respuestas anteriores se mantienen; puede borrarlas cuando quiera desde «Mis datos» en su espacio.")));
    var si = boton("peligro lleno", T("Sí, no quiero recibirlo", "Sí, no quiero recibirlo"), async function () {
      si.disabled = true; si.textContent = "Un momento…";
      try {
        await llamar("semanal_baja", { p_token: token });
        limpiar();
        vista.appendChild(el("h1", null, "Hecho"));
        vista.appendChild(el("p", "texto-suave", T(
          "Ya no recibirás la pregunta de los domingos. Si cambias de idea, puedes activarla en tu espacio, en «Mis datos».",
          "Ya no recibirá la pregunta de los domingos. Si cambia de idea, puede activarla en su espacio, en «Mis datos».")));
        vista.appendChild(enlaceEspacio());
      } catch (e) { pantallaError(e, pantallaBaja); }
    });
    vista.appendChild(si);
    vista.appendChild(boton("secundario", T("No, seguir recibiéndolo", "No, seguir recibiéndolo"), function () {
      if (datos) pantallaPregunta(); else empezar(false);
    }));
  }

  // ---------- Inicio ----------
  async function empezar(baja) {
    if (!/^[0-9a-f]{64}$/.test(token) || !cfg.SUPABASE_URL || !window.supabase) return pantallaError(null, null);
    try {
      if (numero >= 1 && numero <= 10 && !baja) {
        datos = await llamar("semanal_guardar", { p_token: token, p_molestia: numero });
        trato = datos.trato || "tu";
        numero = NaN;
        return pantallaGuardado();
      }
      datos = await llamar("semanal_abrir", { p_token: token });
      trato = datos.trato || "tu";
      if (baja) return pantallaBaja();
      pantallaPregunta();
    } catch (e) { pantallaError(e, function () { empezar(baja); }); }
  }
  empezar(quiereBaja);
})();
