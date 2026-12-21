// TINNORA · app de participantes (versión 1.0)
(function () {
  "use strict";
  var TN = window.TINNORA, el = TN.el, sb = TN.sb;
  var vista = document.getElementById("vista");
  var mensajes = document.getElementById("mensajes");
  var panel = document.getElementById("respuestas");
  var barra = document.getElementById("barra");
  var cajaProgreso = document.getElementById("progreso");
  var botonMenu = document.getElementById("menu");
  var subtitulo = document.getElementById("subtitulo");
  var reducido = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var OMITIDA = { omitida: true };
  var CANCELADO = new Error("cancelado");

  var estado = { nombre: "", trato: "tu", codigo: null, investigacion: false, respuestas: {}, semanal: null, historial: [] };
  var chatActual = 0;

  function T(tu, usted) { return estado.trato === "usted" && usted != null ? usted : tu; }
  function esperar(ms) { return new Promise(function (r) { setTimeout(r, reducido ? 0 : ms); }); }

  function modoVista() { vista.hidden = false; mensajes.hidden = true; panel.hidden = true; cajaProgreso.hidden = true; chatActual++; vista.scrollTop = 0; }
  function modoChat() { vista.hidden = true; mensajes.hidden = false; panel.hidden = false; cajaProgreso.hidden = false; }

  // ======================= Datos de las preguntas =======================
  var PROVINCIAS = ["A Coruña","Álava","Albacete","Alicante","Almería","Asturias","Ávila","Badajoz","Barcelona","Bizkaia","Burgos","Cáceres","Cádiz","Cantabria","Castellón","Ceuta","Ciudad Real","Córdoba","Cuenca","Gipuzkoa","Girona","Granada","Guadalajara","Huelva","Huesca","Illes Balears","Jaén","La Rioja","Las Palmas","León","Lleida","Lugo","Madrid","Málaga","Melilla","Murcia","Navarra","Ourense","Palencia","Pontevedra","Salamanca","Santa Cruz de Tenerife","Segovia","Sevilla","Soria","Tarragona","Teruel","Toledo","Valencia","Valladolid","Zamora","Zaragoza","Fuera de España"];

  function valorDe(c) { var v = estado.respuestas[c]; return (v && v.omitida) ? null : (v === undefined ? null : v); }
  function respondida(c) { return Object.prototype.hasOwnProperty.call(estado.respuestas, c); }

  var PASOS = [
    { c: "F1", n: 1, q: function () { return "¿Algún familiar directo (padres, hermanos o hijos) tiene o tuvo acúfenos?"; },
      tipo: "una", ops: ["Sí", "No", "No lo sé"] },
    { c: "P1", n: 2, q: function () { return T("¿Tienes alguna de estas patologías diagnosticadas?", "¿Tiene alguna de estas patologías diagnosticadas?"); },
      tipo: "varias", excl: "Ninguna",
      ops: ["Tensión alta", "Colesterol alto", "Diabetes", "Tiroides", "Migrañas", "Ansiedad o depresión", "Cervicales", "Bruxismo (apretar dientes)", "Otitis frecuentes", "Ninguna"] },
    { c: "P1b", q: function () { return T("¿Tomas medicación de forma habitual para alguna de ellas?", "¿Toma medicación de forma habitual para alguna de ellas?"); },
      tipo: "una", ops: ["Sí, todos los días", "A veces", "No"],
      si: function () { var v = valorDe("P1"); return Array.isArray(v) && v.length > 0 && v.indexOf("Ninguna") < 0; } },
    { c: "A5", n: 3, antes: function () { return "Ahora, sobre el pitido."; },
      q: function () { return T("¿Tu trabajo es o era ruidoso? Por ejemplo, con máquinas, música alta o mucho tráfico.", "¿Su trabajo es o era ruidoso? Por ejemplo, con máquinas, música alta o mucho tráfico."); },
      tipo: "una", ops: ["Sí", "No", "A veces"] },
    { c: "B1", n: 4, q: function () { return T("¿Desde cuándo tienes el pitido?", "¿Desde cuándo tiene el pitido?"); },
      tipo: "una", ops: ["Menos de 3 meses", "De 3 a 12 meses", "De 1 a 5 años", "Más de 5 años"] },
    { c: "B2", n: 5, q: function () { return "¿Empezó de golpe o poco a poco?"; }, tipo: "una", ops: ["De golpe", "Poco a poco", "No lo recuerdo"] },
    { c: "B3", n: 6, q: function () { return T("¿Recuerdas algo que ocurriera justo antes de que empezara?", "¿Recuerda algo que ocurriera justo antes de que empezara?"); },
      tipo: "varias", excl: "Nada que recuerde",
      ops: ["Ruido fuerte", "Catarro o infección", "Estrés", "Un golpe", "Medicación nueva", "Avión o buceo", "Problema dental o de mandíbula", "Nada que recuerde"] },
    { c: "B4", n: 7, q: function () { return T("¿Dónde lo oyes?", "¿Dónde lo oye?"); }, tipo: "una", ops: ["Oído izquierdo", "Oído derecho", "Los dos oídos", "Dentro de la cabeza"] },
    { c: "B5", n: 8, q: function () { return T("¿Cómo describirías el sonido?", "¿Cómo describiría el sonido?"); }, tipo: "varias", ops: ["Pitido", "Zumbido", "Siseo", "Grillos", "Latido", "Otro"] },
    { c: "B6", n: 9, q: function () { return T("¿El sonido va al ritmo de tu pulso, como un latido?", "¿El sonido va al ritmo de su pulso, como un latido?"); },
      tipo: "una", ops: ["Sí", "No", "No lo sé"],
      despues: async function (v, tok) {
        if (v !== "Sí") return false;
        registrarAlerta("pulso");
        await alerta(tok, "Conviene que lo vea un médico",
          T("Cuando el pitido va al ritmo del pulso, es recomendable que lo valore tu médico de cabecera. No es una urgencia, pero sí algo que comentar en tu próxima consulta.",
            "Cuando el pitido va al ritmo del pulso, es recomendable que lo valore su médico de cabecera. No es una urgencia, pero sí algo que comentar en su próxima consulta."));
        return true;
      } },
    { c: "B7", n: 10, q: function () { return T("¿Lo oyes siempre o solo a ratos?", "¿Lo oye siempre o solo a ratos?"); }, tipo: "una", ops: ["Siempre", "A ratos", "Rara vez"] },
    { c: "B9", n: 11, q: function () { return "Hoy, ¿qué volumen tiene el pitido, de 0 a 10?"; }, tipo: "escala", izq: "no lo oigo", der: "el más fuerte imaginable" },
    { c: "B10", n: 12, q: function () { return T("¿Y cuánto te molesta hoy, de 0 a 10?", "¿Y cuánto le molesta hoy, de 0 a 10?"); }, tipo: "escala", izq: "no me molesta", der: "insoportable",
      despues: async function (v, tok) {
        if (v == null || v < 8) { await dice(tok, "Gracias. Separar volumen y molestia ayuda mucho a entender cada caso."); return true; }
        registrarAlerta("molestia_alta");
        await dice(tok, T("Siento que hoy te esté afectando tanto. Si el malestar sigue así, háblalo con tu médico: la molestia intensa tiene tratamiento y no tienes por qué aguantarla sin ayuda.",
                          "Siento que hoy le esté afectando tanto. Si el malestar sigue así, háblelo con su médico: la molestia intensa tiene tratamiento y no tiene por qué aguantarla sin ayuda."));
        return true;
      } },
    { c: "C1", n: 13, q: function () { return T("¿Crees que oyes peor que antes?", "¿Cree que oye peor que antes?"); }, tipo: "una", ops: ["No", "Un poco", "Bastante", "Mucho"] },
    { c: "C1b", q: function () { return "¿Esa pérdida de audición fue de repente, en cuestión de horas o pocos días?"; }, tipo: "una", ops: ["Sí", "No", "No lo sé"],
      si: function () { var v = valorDe("C1"); return v != null && v !== "No"; },
      despues: async function (v, tok) {
        if (v !== "Sí") return false;
        registrarAlerta("perdida_repentina");
        await alerta(tok, T("Importante: consulta hoy mismo", "Importante: consulte hoy mismo"),
          T("Una pérdida de audición repentina debe valorarla un médico cuanto antes, porque tratarla pronto puede ser decisivo. Te recomiendo ir hoy a urgencias o a un otorrino.",
            "Una pérdida de audición repentina debe valorarla un médico cuanto antes, porque tratarla pronto puede ser decisivo. Le recomiendo ir hoy a urgencias o a un otorrino."), true);
        await dice(tok, T("Si ya lo has consultado con un médico, podemos seguir.", "Si ya lo ha consultado con un médico, podemos seguir."));
        return true;
      } },
    { c: "C3", n: 14, q: function () { return T("¿Te molestan sonidos normales que a otros no les molestan, como platos, voces altas o tráfico?", "¿Le molestan sonidos normales que a otros no les molestan, como platos, voces altas o tráfico?"); },
      tipo: "una", ops: ["Nunca", "A veces", "A menudo", "Siempre"] },
    { c: "C5", n: 15, q: function () { return T("¿Tienes mareos o sensación de que todo da vueltas?", "¿Tiene mareos o sensación de que todo da vueltas?"); }, tipo: "una", ops: ["Nunca", "A veces", "A menudo"],
      despues: async function (v, tok) {
        if (v !== "A menudo") return false;
        registrarAlerta("mareos");
        await alerta(tok, T("Coméntalo con tu médico", "Coméntelo con su médico"),
          T("Los mareos frecuentes junto al pitido conviene que los valore un médico. Y si alguna vez un mareo viene con debilidad, dificultad para hablar o para ver, llama al 112.",
            "Los mareos frecuentes junto al pitido conviene que los valore un médico. Y si alguna vez un mareo viene con debilidad, dificultad para hablar o para ver, llame al 112."));
        return true;
      } },
    { c: "D8", n: 16, q: function () { return T("Normalmente, ¿cómo duermes, de 0 a 10?", "Normalmente, ¿cómo duerme, de 0 a 10?"); }, tipo: "escala", izq: "fatal", der: "muy bien" },
    { c: "D9", n: 17, q: function () { return T("Y por último: normalmente, ¿cuánto estrés tienes, de 0 a 10?", "Y por último: normalmente, ¿cuánto estrés tiene, de 0 a 10?"); }, tipo: "escala", izq: "nada", der: "muchísimo" }
  ];
  var TOTAL = 17;

  var ETIQUETAS = { A2: "Año de nacimiento", A3: "Sexo", A4: "Provincia", F1: "Familiar con acúfenos", P1: "Patologías", P1b: "Medicación habitual",
    A5: "Trabajo ruidoso", B1: "Desde", B2: "Inicio", B3: "Justo antes", B4: "Dónde", B5: "Cómo suena", B6: "Va con el pulso", B7: "Frecuencia",
    B9: "Volumen", B10: "Molestia", C1: "Oye peor", C1b: "Pérdida repentina", C3: "Molestan sonidos normales", C5: "Mareos", D8: "Sueño", D9: "Estrés" };
  var ESCALAS = { B9: 1, B10: 1, D8: 1, D9: 1 };
  function textoValor(c, v) {
    if (v == null || (v && v.omitida)) return "Sin responder";
    if (Array.isArray(v)) return v.join(", ");
    if (ESCALAS[c]) return v + " de 10";
    return String(v);
  }

  // ======================= Motor de conversación =======================
  function vivo(tok) { if (tok !== chatActual) throw CANCELADO; }
  function bajar() { mensajes.scrollTop = mensajes.scrollHeight; }
  if (window.ResizeObserver) new ResizeObserver(function () { bajar(); }).observe(panel);
  function limpiarPanel() { panel.innerHTML = ""; }

  async function dice(tok, texto, pausa) {
    vivo(tok);
    var tip = el("div", "escribiendo"); tip.setAttribute("aria-hidden", "true");
    tip.appendChild(el("span")); tip.appendChild(el("span")); tip.appendChild(el("span"));
    mensajes.appendChild(tip); bajar();
    await esperar(pausa != null ? pausa : Math.min(1300, 400 + texto.length * 11));
    tip.remove(); vivo(tok);
    mensajes.appendChild(el("div", "burbuja ia", texto)); bajar();
  }
  function respondo(texto) { mensajes.appendChild(el("div", "burbuja yo", texto)); bajar(); }
  async function alerta(tok, titulo, texto, urgente) {
    await esperar(400); vivo(tok);
    var a = el("div", "burbuja alerta" + (urgente ? " urgente" : "")); a.setAttribute("role", "alert");
    a.appendChild(el("strong", null, titulo)); a.appendChild(document.createTextNode(texto));
    mensajes.appendChild(a); bajar();
  }
  function enfocarPrimero() { var b = panel.querySelector("button, input, select"); if (b) b.focus({ preventScroll: true }); }
  function botonSaltar(resolver) {
    var s = el("button", "saltar", "Prefiero no responder"); s.type = "button";
    s.addEventListener("click", function () { limpiarPanel(); respondo("Prefiero no responder"); resolver(null); });
    return s;
  }
  function pedirUna(opciones, permitirSaltar) {
    return new Promise(function (resolver) {
      limpiarPanel();
      var g = el("div", "opciones");
      opciones.forEach(function (op) {
        var b = el("button", "opcion", op); b.type = "button";
        b.addEventListener("click", function () { limpiarPanel(); respondo(op); resolver(op); });
        g.appendChild(b);
      });
      panel.appendChild(g);
      if (permitirSaltar !== false) panel.appendChild(botonSaltar(resolver));
      enfocarPrimero();
    });
  }
  function pedirVarias(opciones, exclusiva) {
    return new Promise(function (resolver) {
      limpiarPanel();
      var elegidas = [], botones = {};
      var g = el("div", "opciones");
      var seguir = el("button", "principal", "Continuar"); seguir.type = "button"; seguir.disabled = true;
      opciones.forEach(function (op) {
        var b = el("button", "opcion", op); b.type = "button"; b.setAttribute("aria-pressed", "false"); botones[op] = b;
        b.addEventListener("click", function () {
          var i = elegidas.indexOf(op);
          if (i >= 0) { elegidas.splice(i, 1); b.setAttribute("aria-pressed", "false"); }
          else {
            if (exclusiva) {
              var quitar = op === exclusiva ? elegidas.slice() : elegidas.filter(function (x) { return x === exclusiva; });
              quitar.forEach(function (x) { elegidas.splice(elegidas.indexOf(x), 1); botones[x].setAttribute("aria-pressed", "false"); });
            }
            elegidas.push(op); b.setAttribute("aria-pressed", "true");
          }
          seguir.disabled = elegidas.length === 0;
        });
        g.appendChild(b);
      });
      seguir.addEventListener("click", function () {
        var orden = opciones.filter(function (o) { return elegidas.indexOf(o) >= 0; });
        limpiarPanel(); respondo(orden.join(", ")); resolver(orden);
      });
      panel.appendChild(el("p", "leyenda", T("Puedes marcar varias opciones.", "Puede marcar varias opciones.")));
      panel.appendChild(g); panel.appendChild(seguir); panel.appendChild(botonSaltar(resolver));
      enfocarPrimero();
    });
  }
  function pedirEscala(izq, der) {
    return new Promise(function (resolver) {
      limpiarPanel();
      var g = el("div", "escala");
      for (var n = 0; n <= 10; n++) {
        (function (v) {
          var b = el("button", "opcion", String(v)); b.type = "button"; b.setAttribute("aria-label", v + " de 10");
          b.addEventListener("click", function () { limpiarPanel(); respondo(v + " de 10"); resolver(v); });
          g.appendChild(b);
        })(n);
      }
      var ley = el("div", "leyenda"); ley.appendChild(el("span", null, "0 = " + izq)); ley.appendChild(el("span", null, "10 = " + der));
      panel.appendChild(ley); panel.appendChild(g); panel.appendChild(botonSaltar(resolver));
      enfocarPrimero();
    });
  }

  var gracias = ["Gracias.", "Entendido.", "De acuerdo.", "Gracias por contármelo."], gi = 0;
  function acuse() { return gracias[(gi++) % gracias.length]; }

  // ======================= Guardado =======================
  async function guardar(tok, pregunta, valor) {
    for (var intento = 0; intento < 3; intento++) {
      var r = await sb.from("respuestas").insert({ codigo: estado.codigo, pregunta: pregunta, valor: valor });
      if (!r.error) { estado.respuestas[pregunta] = valor; return; }
      await esperar(700 * (intento + 1));
    }
    await alerta(tok, "No se ha podido guardar", "Puede que no haya conexión. Tu respuesta no se ha perdido: pulsa «Reintentar».");
    await pedirUna(["Reintentar"], false); vivo(tok);
    return guardar(tok, pregunta, valor);
  }
  function registrarAlerta(tipo) {
    sb.from("alertas").insert({ codigo: estado.codigo, tipo: tipo }).then(function () {}, function () {});
  }
  function pasosPendientes() {
    return PASOS.filter(function (p) { return !respondida(p.c) && (!p.si || p.si()); });
  }
  function primeraCompleta() { return respondida("D9"); }

  // ======================= Conversación =======================
  async function conversacion() {
    modoChat(); mensajes.innerHTML = ""; limpiarPanel(); subtitulo.textContent = "Primera conversación";
    var tok = ++chatActual;
    try {
      var nuevas = PASOS.every(function (p) { return !respondida(p.c); });
      if (nuevas) {
        await dice(tok, T("Hola, " + estado.nombre + ". Si estás aquí es porque, como nosotros, convives con un pitido en los oídos. No te pasa solo a ti.",
                          "Hola, " + estado.nombre + ". Si está aquí es porque, como nosotros, convive con un pitido en los oídos. No le pasa solo a usted."), 600);
        await dice(tok, "TINNORA es una comunidad sin ánimo de lucro. Juntos contaremos nuestro día a día y lo haremos llegar, con privacidad, a médicos e investigadores.");
        await dice(tok, T("No soy médico ni hago diagnósticos. Mi trabajo es escucharte y ayudarte a llevar tu registro.",
                          "No soy médico ni hago diagnósticos. Mi trabajo es escucharle y ayudarle a llevar su registro."));
        await dice(tok, T("Ahora te haré " + TOTAL + " preguntas cortas, unos 10 minutos. Cada respuesta se guarda al momento, así que puedes parar y seguir otro día. ¿Empezamos?",
                          "Ahora le haré " + TOTAL + " preguntas cortas, unos 10 minutos. Cada respuesta se guarda al momento, así que puede parar y seguir otro día. ¿Empezamos?"));
      } else {
        await dice(tok, T("Hola de nuevo, " + estado.nombre + ". Seguimos donde lo dejaste. ¿Continuamos?",
                          "Hola de nuevo, " + estado.nombre + ". Seguimos donde lo dejó. ¿Continuamos?"), 500);
      }
      var empezar = await pedirUna([nuevas ? "Sí, empezamos" : "Sí, seguimos", "Mejor otro día"], false); vivo(tok);
      if (empezar === "Mejor otro día") {
        await dice(tok, T("Sin problema. Cuando quieras, aquí estaré.", "Sin problema. Cuando quiera, aquí estaré."));
        await esperar(900); vivo(tok);
        return inicio();
      }

      for (var i = 0; i < PASOS.length; i++) {
        var p = PASOS[i];
        if (respondida(p.c) || (p.si && !p.si())) continue;
        if (p.antes) await dice(tok, p.antes(), 500);
        if (p.n) {
          barra.style.width = Math.round(((p.n - 1) / TOTAL) * 100) + "%";
          mensajes.appendChild(el("div", "etiqueta-pregunta", "Pregunta " + p.n + " de " + TOTAL));
        }
        await dice(tok, p.q());
        var v;
        if (p.tipo === "una") v = await pedirUna(p.ops);
        else if (p.tipo === "varias") v = await pedirVarias(p.ops, p.excl);
        else v = await pedirEscala(p.izq, p.der);
        vivo(tok);
        await guardar(tok, p.c, v == null ? OMITIDA : v);
        var hecho = p.despues ? await p.despues(v, tok) : false;
        if (!hecho) await dice(tok, acuse(), 350);
      }
      barra.style.width = "100%";
      await dice(tok, T("¡Terminado, " + estado.nombre + "! Gracias por tu tiempo. Ya tienes tu primer registro guardado.",
                        "¡Terminado, " + estado.nombre + "! Gracias por su tiempo. Ya tiene su primer registro guardado."));
      if (estado.semanal) await dice(tok, T("Cada domingo a las 19:00 te llegará un email con una pregunta rápida, para que veas cómo evoluciona tu pitido.",
                                            "Cada domingo a las 19:00 le llegará un email con una pregunta rápida, para que vea cómo evoluciona su pitido."));
      else await dice(tok, T("Si quieres, en tu espacio puedes activar una pregunta rápida cada domingo por email, para ver cómo evoluciona tu pitido.",
                             "Si lo desea, en su espacio puede activar una pregunta rápida cada domingo por email, para ver cómo evoluciona su pitido."));
      var ok = await pedirUna([T("Ver mi registro", "Ver mi registro")], false); vivo(tok);
      if (ok) inicio();
    } catch (e) {
      if (e !== CANCELADO) { console.error(e); errorGeneral(); }
    }
  }

  // ======================= Pantallas =======================
  function boton(clase, texto, alPulsar) {
    var b = el("button", clase, texto); b.type = "button"; b.addEventListener("click", alPulsar); return b;
  }

  function errorGeneral() {
    modoVista(); vista.innerHTML = "";
    vista.appendChild(el("h1", null, "Algo no ha ido bien"));
    vista.appendChild(el("p", "texto-suave", "No hemos podido conectar con TINNORA. Revisa tu conexión a internet."));
    vista.appendChild(boton("principal", "Reintentar", cargar));
  }

  function inicio() {
    modoVista(); vista.innerHTML = ""; subtitulo.textContent = "Mi espacio";
    vista.appendChild(el("h1", null, "Hola, " + estado.nombre));
    if (!primeraCompleta()) {
      var pend = pasosPendientes().filter(function (p) { return p.n; }).length;
      var t = el("section", "tarjeta");
      t.appendChild(el("h2", null, T("Tu primera conversación", "Su primera conversación")));
      t.appendChild(el("p", "texto-suave", pend === 1 ? "Queda 1 pregunta." : "Quedan " + pend + " preguntas."));
      t.appendChild(boton("principal", "Continuar", conversacion));
      vista.appendChild(t);
    } else {
      var r = el("section", "tarjeta");
      r.appendChild(el("h2", null, T("Tu primer registro", "Su primer registro")));
      var dl = el("dl", "datos");
      ["B1", "B4", "B5", "B7", "B9", "B10", "C1", "D8", "D9"].forEach(function (c) {
        if (!respondida(c)) return;
        dl.appendChild(el("dt", null, ETIQUETAS[c])); dl.appendChild(el("dd", null, textoValor(c, estado.respuestas[c])));
      });
      r.appendChild(dl);
      vista.appendChild(r);
    }
    vista.appendChild(tarjetaSemanal());
    vista.appendChild(boton("secundario", "Mis datos y privacidad", misDatos));
    vista.appendChild(boton("enlace-boton", "Salir", salir));
  }

  function tarjetaSemanal() {
    var s = el("section", "tarjeta");
    var hist = estado.historial || [];
    s.appendChild(el("h2", null, hist.length ? T("Tu evolución semanal", "Su evolución semanal") : "La pregunta de los domingos"));
    if (hist.length && window.TINNORA_GRAFICA) s.appendChild(window.TINNORA_GRAFICA(hist));
    if (estado.semanal) {
      s.appendChild(el("p", "texto-suave", T("Cada domingo a las 19:00 te llega un email con una pregunta rápida: cuánto te ha molestado el pitido esta semana.",
                                             "Cada domingo a las 19:00 le llega un email con una pregunta rápida: cuánto le ha molestado el pitido esta semana.")));
    } else {
      s.appendChild(el("p", "texto-suave", T("Recibe cada domingo un email con una sola pregunta, de un clic, y ve cómo evoluciona tu pitido semana a semana.",
                                             "Reciba cada domingo un email con una sola pregunta, de un clic, y vea cómo evoluciona su pitido semana a semana.")));
      var msg = el("p", "error"); msg.hidden = true;
      var b = boton("principal", "Activar la pregunta semanal", async function () {
        b.disabled = true;
        var r = await sb.rpc("cambiar_semanal", { p_si: true });
        b.disabled = false;
        if (r.error) { msg.textContent = TN.mensajeError(r.error); msg.hidden = false; return; }
        estado.semanal = true; inicio();
      });
      s.appendChild(b); s.appendChild(msg);
    }
    return s;
  }

  function misDatos() {
    modoVista(); vista.innerHTML = ""; subtitulo.textContent = "Mis datos";
    vista.appendChild(el("h1", null, "Mis datos y privacidad"));

    var c = el("section", "tarjeta");
    c.appendChild(el("h2", null, T("Tu código de participante", "Su código de participante")));
    c.appendChild(el("p", "codigo", estado.codigo || "—"));
    c.appendChild(el("p", "texto-suave", T("Tus respuestas de salud solo van unidas a este código, nunca a tu nombre ni a tu contacto.",
                                           "Sus respuestas de salud solo van unidas a este código, nunca a su nombre ni a su contacto.")));
    vista.appendChild(c);

    var inv = el("section", "tarjeta");
    inv.appendChild(el("h2", null, "Investigación"));
    var estadoInv = el("p", "texto-suave");
    var bInv = el("button", "secundario"); bInv.type = "button";
    var msg = el("p", "correcto"); msg.hidden = true; msg.setAttribute("role", "status");
    function pintarInv() {
      estadoInv.textContent = estado.investigacion
        ? T("Ahora mismo permites que tus respuestas, con tu código y sin tu nombre, se usen en investigación sobre acúfenos.", "Ahora mismo permite que sus respuestas, con su código y sin su nombre, se usen en investigación sobre acúfenos.")
        : T("Ahora mismo tus respuestas no se usan en investigación.", "Ahora mismo sus respuestas no se usan en investigación.");
      bInv.textContent = estado.investigacion ? "Retirar mi permiso" : "Permitir uso en investigación";
    }
    pintarInv();
    bInv.addEventListener("click", async function () {
      bInv.disabled = true; msg.hidden = true;
      var nuevo = !estado.investigacion;
      var r = await sb.rpc("cambiar_consentimiento_investigacion", { p_si: nuevo });
      bInv.disabled = false;
      if (r.error) { msg.className = "error"; msg.textContent = TN.mensajeError(r.error); msg.hidden = false; return; }
      estado.investigacion = nuevo; pintarInv();
      msg.className = "correcto"; msg.textContent = "Cambio guardado."; msg.hidden = false;
    });
    inv.appendChild(estadoInv); inv.appendChild(bInv); inv.appendChild(msg);
    vista.appendChild(inv);

    var sem = el("section", "tarjeta");
    sem.appendChild(el("h2", null, "Pregunta semanal por email"));
    var estadoSem = el("p", "texto-suave");
    var bSem = el("button", "secundario"); bSem.type = "button";
    var msgSem = el("p", "correcto"); msgSem.hidden = true; msgSem.setAttribute("role", "status");
    function pintarSem() {
      estadoSem.textContent = estado.semanal
        ? T("Activada: cada domingo a las 19:00 te llega un email con una pregunta rápida.", "Activada: cada domingo a las 19:00 le llega un email con una pregunta rápida.")
        : T("Desactivada: no te enviamos la pregunta de los domingos.", "Desactivada: no le enviamos la pregunta de los domingos.");
      bSem.textContent = estado.semanal ? "Dejar de recibirla" : "Activar la pregunta semanal";
    }
    pintarSem();
    bSem.addEventListener("click", async function () {
      bSem.disabled = true; msgSem.hidden = true;
      var nuevo = !estado.semanal;
      var r = await sb.rpc("cambiar_semanal", { p_si: nuevo });
      bSem.disabled = false;
      if (r.error) { msgSem.className = "error"; msgSem.textContent = TN.mensajeError(r.error); msgSem.hidden = false; return; }
      estado.semanal = nuevo; pintarSem();
      msgSem.className = "correcto"; msgSem.textContent = "Cambio guardado."; msgSem.hidden = false;
    });
    sem.appendChild(estadoSem); sem.appendChild(bSem); sem.appendChild(msgSem);
    vista.appendChild(sem);

    var d = el("section", "tarjeta");
    d.appendChild(el("h2", null, T("Tus respuestas", "Sus respuestas")));
    d.appendChild(el("p", "texto-suave", T("Puedes descargar una copia de todo lo que has respondido.", "Puede descargar una copia de todo lo que ha respondido.")));
    d.appendChild(boton("secundario", "Descargar mis respuestas", async function () {
      var r = await sb.from("respuestas").select("pregunta,valor,creado_en").order("creado_en", { ascending: true });
      if (r.error) return;
      var filas = [["Pregunta", "Respuesta", "Fecha"]].concat(r.data.map(function (x) {
        return [ETIQUETAS[x.pregunta] || x.pregunta, textoValor(x.pregunta, x.valor), new Date(x.creado_en).toLocaleString("es-ES")];
      }));
      TN.descargar("mis-respuestas-tinnora.csv", TN.csv(filas));
    }));
    vista.appendChild(d);

    var b = el("section", "tarjeta");
    b.appendChild(el("h2", null, T("Borrar todos mis datos", "Borrar todos mis datos")));
    b.appendChild(el("p", "texto-suave", T("Se borrarán tu cuenta y todas tus respuestas. No se puede deshacer.", "Se borrarán su cuenta y todas sus respuestas. No se puede deshacer.")));
    var zona = el("div", "campo");
    zona.appendChild(boton("peligro", "Borrar todos mis datos", function () {
      zona.innerHTML = "";
      zona.appendChild(el("p", "error", T("¿Seguro? Se borrará todo de forma definitiva.", "¿Seguro? Se borrará todo de forma definitiva.")));
      var si = boton("peligro lleno", "Sí, borrar todo", async function () {
        si.disabled = true; si.textContent = "Borrando…";
        var r = await sb.rpc("borrar_mis_datos");
        if (r.error) { si.disabled = false; si.textContent = "Sí, borrar todo"; zona.appendChild(el("p", "error", TN.mensajeError(r.error))); return; }
        try { await sb.auth.signOut({ scope: "local" }); } catch (e) {}
        estado = { nombre: "", trato: "tu", codigo: null, investigacion: false, respuestas: {}, semanal: null, historial: [] };
        botonMenu.hidden = true; modoVista(); vista.innerHTML = "";
        vista.appendChild(el("h1", null, "Datos borrados"));
        vista.appendChild(el("p", "texto-suave", "Hemos borrado tu cuenta y todas tus respuestas. Gracias por haber participado."));
        var a = el("a", "secundario", "Volver a tinnora.org"); a.href = "/";
        a.style.display = "flex"; a.style.alignItems = "center"; a.style.justifyContent = "center"; a.style.textDecoration = "none";
        vista.appendChild(a);
      });
      zona.appendChild(si);
      zona.appendChild(boton("enlace-boton", "No, cancelar", misDatos));
    }));
    b.appendChild(zona);
    vista.appendChild(b);

    var pol = el("a", null, "Leer la política de privacidad"); pol.href = "/privacidad.html"; pol.target = "_blank"; pol.rel = "noopener";
    vista.appendChild(pol);
    vista.appendChild(boton("principal", "Volver", function () { primeraCompleta() ? inicio() : conversacion(); }));
  }

  function alta(sesion) {
    modoVista(); vista.innerHTML = ""; subtitulo.textContent = "Únete a TINNORA";
    vista.appendChild(el("h1", null, "Te damos la bienvenida"));
    vista.appendChild(el("p", "texto-suave", "Antes de empezar, unos datos básicos. Tu nombre y tu contacto se guardan aparte de tus datos de salud, que solo llevarán un código."));
    var f = el("form", "tarjeta"); f.noValidate = true;
    f.innerHTML =
      '<div class="campo"><label for="nombre">Tu nombre</label><input id="nombre" type="text" autocomplete="given-name" maxlength="60"></div>' +
      '<fieldset><legend>¿Cómo prefieres que te hablemos?</legend><div class="grupo">' +
        '<label class="radio"><input type="radio" name="trato" value="tu" checked><span>De tú</span></label>' +
        '<label class="radio"><input type="radio" name="trato" value="usted"><span>De usted</span></label></div></fieldset>' +
      '<div class="campo"><label for="anio">Año de nacimiento</label><input id="anio" type="text" inputmode="numeric" maxlength="4" placeholder="Por ejemplo, 1962"></div>' +
      '<fieldset><legend>Sexo</legend><div class="grupo">' +
        '<label class="radio"><input type="radio" name="sexo" value="Mujer"><span>Mujer</span></label>' +
        '<label class="radio"><input type="radio" name="sexo" value="Hombre"><span>Hombre</span></label>' +
        '<label class="radio"><input type="radio" name="sexo" value="Otro"><span>Otro</span></label>' +
        '<label class="radio"><input type="radio" name="sexo" value="Prefiero no decirlo"><span>Prefiero no decirlo</span></label></div></fieldset>' +
      '<div class="campo"><label for="provincia">Provincia</label><select id="provincia"><option value="">Elige tu provincia</option></select></div>' +
      '<label class="casilla"><input type="checkbox" id="mayor"><span>Confirmo que tengo <strong>18 años o más</strong>.</span></label>' +
      '<label class="casilla"><input type="checkbox" id="consentimiento"><span>Acepto que TINNORA guarde mis respuestas sobre mi salud para acompañarme y mostrarme mi evolución. He leído la <a href="/privacidad.html" target="_blank" rel="noopener">política de privacidad</a>.</span></label>' +
      '<label class="casilla"><input type="checkbox" id="investigacion"><span>Quiero que mis respuestas, con un código y sin mi nombre, puedan usarse en investigación sobre acúfenos. <strong>(Opcional, se puede cambiar cuando quieras)</strong></span></label>' +
      '<label class="casilla"><input type="checkbox" id="semanal"><span>Quiero recibir cada domingo un email con una pregunta rápida sobre cómo ha ido mi semana. <strong>(Opcional, me puedo dar de baja cuando quiera)</strong></span></label>' +
      '<p class="error" id="error-alta" role="alert" hidden></p>' +
      '<button class="principal" type="submit" id="crear">Unirme</button>';
    vista.appendChild(f);
    var sel = f.querySelector("#provincia");
    PROVINCIAS.forEach(function (p) { var o = el("option", null, p); o.value = p; sel.appendChild(o); });
    var err = f.querySelector("#error-alta"), crear = f.querySelector("#crear");
    function fallo(t, foco) { err.textContent = t; err.hidden = false; if (foco) foco.focus(); }
    f.addEventListener("submit", async function (e) {
      e.preventDefault(); err.hidden = true;
      var nombre = f.querySelector("#nombre").value.trim();
      var trato = (f.querySelector("input[name=trato]:checked") || {}).value || "tu";
      var anio = parseInt(f.querySelector("#anio").value, 10);
      var sexo = (f.querySelector("input[name=sexo]:checked") || {}).value || null;
      var provincia = sel.value || null;
      var mayor = f.querySelector("#mayor").checked;
      var cons = f.querySelector("#consentimiento").checked;
      var inv = f.querySelector("#investigacion").checked;
      var semanal = f.querySelector("#semanal").checked;
      var hoy = new Date().getFullYear();
      if (!nombre) return fallo("Escribe tu nombre.", f.querySelector("#nombre"));
      if (!(anio >= hoy - 110 && anio <= hoy)) return fallo("Escribe tu año de nacimiento con cuatro cifras, por ejemplo 1962.", f.querySelector("#anio"));
      if (anio > hoy - 18 || !mayor) return fallo("TINNORA es solo para mayores de 18 años.", f.querySelector("#mayor"));
      if (!cons) return fallo("Para unirte necesitamos que aceptes guardar tus respuestas.", f.querySelector("#consentimiento"));
      crear.disabled = true; crear.textContent = "Un momento…";
      var r = await sb.rpc("darme_de_alta", { p_nombre: nombre, p_trato: trato, p_anio: anio, p_sexo: sexo, p_provincia: provincia, p_mayor_de_edad: mayor, p_investigacion: inv });
      crear.disabled = false; crear.textContent = "Unirme";
      if (r.error) return fallo(TN.mensajeError(r.error));
      try { await sb.rpc("cambiar_semanal", { p_si: semanal }); } catch (x) {}
      await cargar();
    });
  }

  async function salir() {
    try { await sb.auth.signOut({ scope: "local" }); } catch (e) {}
    estado = { nombre: "", trato: "tu", codigo: null, investigacion: false, respuestas: {}, semanal: null, historial: [] };
    botonMenu.hidden = true;
    arrancar();
  }

  async function cargar() {
    modoVista(); vista.innerHTML = ""; vista.appendChild(el("p", "texto-suave", "Cargando…"));
    var p = await sb.from("participantes").select("nombre,trato,consentimiento_investigacion").maybeSingle();
    if (p.error) return errorGeneral();
    if (!p.data) return alta();
    estado.nombre = p.data.nombre; estado.trato = p.data.trato; estado.investigacion = !!p.data.consentimiento_investigacion;
    var c = await sb.from("codigos").select("codigo").maybeSingle();
    if (c.error || !c.data) return errorGeneral();
    estado.codigo = c.data.codigo;
    var r = await sb.from("respuestas").select("pregunta,valor,creado_en").order("creado_en", { ascending: true });
    if (r.error) return errorGeneral();
    estado.respuestas = {};
    r.data.forEach(function (x) { estado.respuestas[x.pregunta] = x.valor; });
    estado.semanal = null; estado.historial = [];
    try {
      var ps = await sb.from("participantes").select("semanal").maybeSingle();
      if (!ps.error && ps.data) estado.semanal = ps.data.semanal;
      var hs = await sb.from("semanal").select("semana,molestia").not("molestia", "is", null).order("semana", { ascending: true });
      if (!hs.error) estado.historial = hs.data || [];
    } catch (x) {}
    botonMenu.hidden = false;
    if (primeraCompleta()) inicio(); else conversacion();
  }

  function introEntrada() {
    var p = el("p", "texto-suave", "Es gratis y tardas unos 10 minutos. Así empiezas:");
    var ol = el("ol", "pasos-entrada");
    ["Escribe tu email aquí abajo.", "Te llega un código de 6 cifras. Si no lo ves en un minuto, mira en «correo no deseado».", "Escribes el código y empiezas."].forEach(function (t) { ol.appendChild(el("li", null, t)); });
    var seguro = el("p", "texto-suave", "Sin contraseña. Tu email nunca se junta con tus respuestas y no te mandaremos publicidad.");
    return [p, ol, seguro];
  }

  function pieEntrada() {
    var d = el("div", "campo");
    d.appendChild(el("p", "ayuda", "¿Ya participas? Escribe el mismo email y entrarás en tu espacio. TINNORA es solo para mayores de 18 años."));
    var a = el("a", null, "Política de privacidad"); a.href = "/privacidad.html"; a.target = "_blank"; a.rel = "noopener";
    d.appendChild(a);
    return d;
  }

  async function arrancar() {
    modoVista(); subtitulo.textContent = "Mi espacio";
    if (!TN.configurado) return TN.pantallaSinConfigurar(vista);
    var s = (await sb.auth.getSession()).data.session;
    if (!s) await TN.pantallaEntrar(vista, { titulo: "Únete a TINNORA", intro: introEntrada, sinFoco: true, pie: pieEntrada });
    cargar();
  }

  TN.iniciarTamano(document.getElementById("tamano-texto"));
  botonMenu.addEventListener("click", misDatos);
  arrancar();
})();
