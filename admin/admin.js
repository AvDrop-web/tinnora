// TINNORA · panel del administrador: solo totales y datos con código
(function () {
  "use strict";
  var TN = window.TINNORA, el = TN.el, sb = TN.sb;
  var vista = document.getElementById("vista");
  var ALERTAS = { pulso: "Pitido con el pulso", perdida_repentina: "Pérdida de audición repentina", mareos: "Mareos frecuentes", molestia_alta: "Molestia de 8 o más", molestia_semanal: "Molestia semanal de 9 o 10" };

  function boton(clase, texto, fn) { var b = el("button", clase, texto); b.type = "button"; b.addEventListener("click", fn); return b; }
  function cifra(n, texto) { var c = el("div", "cifra"); c.appendChild(el("strong", null, String(n))); c.appendChild(el("span", null, texto)); return c; }

  async function panel() {
    vista.innerHTML = ""; vista.appendChild(el("p", "texto-suave", "Cargando…"));
    var r = await sb.rpc("resumen_admin");
    vista.innerHTML = "";
    if (r.error) {
      vista.appendChild(el("h1", null, /autorizado/i.test(r.error.message) ? "Sin acceso" : "Algo no ha ido bien"));
      vista.appendChild(el("p", "texto-suave", /autorizado/i.test(r.error.message)
        ? "Esta cuenta no tiene acceso a la administración de TINNORA."
        : TN.mensajeError(r.error)));
      vista.appendChild(boton("secundario", "Salir", salir));
      return;
    }
    var d = r.data;
    vista.appendChild(el("h1", null, "Resumen"));
    vista.appendChild(el("p", "texto-suave", "Datos sin nombres. Actualizado: " + new Date(d.generado_en).toLocaleString("es-ES")));
    var g = el("div", "cifras");
    g.appendChild(cifra(d.participantes, "participantes"));
    g.appendChild(cifra(d.altas_7_dias, "altas en 7 días"));
    g.appendChild(cifra(d.primera_completa, "han completado la primera conversación"));
    g.appendChild(cifra(d.consienten_investigacion, "permiten uso en investigación"));
    g.appendChild(cifra(d.respuestas_7_dias, "respuestas en 7 días"));
    g.appendChild(cifra(d.alertas_7_dias, "alertas en 7 días"));
    if (d.semanal_activos != null) {
      g.appendChild(cifra(d.semanal_activos, "reciben la pregunta semanal"));
      g.appendChild(cifra(d.semanal_7_dias, "respuestas semanales en 7 días"));
    }
    vista.appendChild(g);
    if (d.ultimo_envio) {
      var u = d.ultimo_envio;
      var modos = { programado: "domingo", ahora: "manual", prueba: "prueba" };
      vista.appendChild(el("p", u.errores ? "error" : "ayuda", "Último envío semanal (" + (modos[u.modo] || u.modo) + "): " +
        new Date(u.fecha).toLocaleString("es-ES") + " · " + (u.enviados == null ? "en curso" : u.enviados + " de " + u.destinatarios + " emails") +
        (u.errores ? " · Error: " + u.errores : "")));
    }

    var a = el("section", "tarjeta");
    a.appendChild(el("h2", null, "Alertas desde el inicio"));
    var tipos = Object.keys(d.alertas_por_tipo || {});
    if (!tipos.length) a.appendChild(el("p", "texto-suave", "Ninguna alerta activada."));
    else {
      var dl = el("dl", "datos");
      tipos.forEach(function (t) { dl.appendChild(el("dt", null, ALERTAS[t] || t)); dl.appendChild(el("dd", null, String(d.alertas_por_tipo[t]))); });
      a.appendChild(dl);
    }
    a.appendChild(el("p", "ayuda", "TINNORA siempre responde al momento con la recomendación médica. Este recuento sirve para comprobar que funciona."));
    vista.appendChild(a);

    var rp = el("section", "tarjeta");
    rp.appendChild(el("h2", null, "Respuestas por pregunta"));
    rp.appendChild(el("p", "ayuda", "Totales de todos los participantes, sin nombres ni códigos. Se cuenta la última respuesta de cada persona."));
    var zonaPreguntas = el("div", "preguntas-resumen");
    zonaPreguntas.appendChild(el("p", "texto-suave", "Cargando…"));
    rp.appendChild(zonaPreguntas);
    vista.appendChild(rp);
    cargarPreguntas(zonaPreguntas);

    var x = el("section", "tarjeta");
    x.appendChild(el("h2", null, "Datos para investigación"));
    x.appendChild(el("p", "texto-suave", "Descarga las respuestas de quienes lo han autorizado, solo con su código (TN-…), sin nombre ni contacto."));
    var msg = el("p", "ayuda"); msg.hidden = true;
    var bx = boton("secundario", "Descargar CSV", async function () {
      bx.disabled = true; msg.hidden = true;
      var e = await sb.rpc("exportar_investigacion");
      bx.disabled = false;
      if (e.error) { msg.textContent = TN.mensajeError(e.error); msg.hidden = false; return; }
      var filas = [["codigo", "pregunta", "valor", "version", "fecha"]].concat(e.data.map(function (f) {
        return [f.codigo, f.pregunta, f.valor, f.version, f.creado_en];
      }));
      TN.descargar("tinnora-investigacion-" + new Date().toISOString().slice(0, 10) + ".csv", TN.csv(filas));
      msg.textContent = e.data.length + " respuestas descargadas."; msg.hidden = false;
    });
    x.appendChild(bx); x.appendChild(msg);
    vista.appendChild(x);

    vista.appendChild(boton("principal", "Actualizar", panel));
    vista.appendChild(boton("enlace-boton", "Salir", salir));
  }

  var PREGUNTAS = [
    ["A2", "Edad"], ["A3", "Sexo"], ["A4", "Provincia"], ["F1", "Familiar con acúfenos"], ["P1", "Patologías"], ["P1b", "Medicación habitual"],
    ["A5", "Trabajo ruidoso"], ["B1", "Desde cuándo tiene el pitido"], ["B2", "Cómo empezó"], ["B3", "Qué pasó justo antes"], ["B4", "Dónde lo oye"],
    ["B5", "Cómo suena"], ["B6", "Va con el pulso"], ["B7", "Frecuencia"], ["B9", "Volumen hoy (0–10)"], ["B10", "Molestia hoy (0–10)"],
    ["C1", "Oye peor que antes"], ["C1b", "Pérdida repentina"], ["C3", "Le molestan sonidos normales"], ["C5", "Mareos"],
    ["D8", "Calidad del sueño (0–10)"], ["D9", "Estrés (0–10)"]
  ];
  var ESCALAS = { B9: 1, B10: 1, D8: 1, D9: 1 };

  function tramoEdad(anio) {
    var e = new Date().getFullYear() - parseInt(anio, 10);
    if (isNaN(e)) return "Sin responder";
    if (e < 35) return "18–34 años"; if (e < 50) return "35–49 años"; if (e < 65) return "50–64 años"; return "65 años o más";
  }

  async function cargarPreguntas(zona) {
    var r = await sb.rpc("resumen_preguntas");
    zona.innerHTML = "";
    if (r.error) {
      zona.appendChild(el("p", "ayuda", /does not exist|could not find|not find/i.test(r.error.message)
        ? "Falta activar esta parte: ejecuta en Supabase el archivo tinnora-actualizacion-1.sql."
        : TN.mensajeError(r.error)));
      return;
    }
    var porPregunta = {};
    (r.data || []).forEach(function (f) {
      var p = f.pregunta, v = f.valor;
      if (p === "A2") v = tramoEdad(v);
      porPregunta[p] = porPregunta[p] || {};
      porPregunta[p][v] = (porPregunta[p][v] || 0) + Number(f.n);
    });
    var alguna = false;
    PREGUNTAS.forEach(function (q) {
      var datos = porPregunta[q[0]]; if (!datos) return;
      alguna = true;
      var bloque = el("div", "pregunta-resumen");
      bloque.appendChild(el("h3", null, q[1]));
      var claves = Object.keys(datos);
      if (ESCALAS[q[0]]) {
        var suma = 0, num = 0;
        claves.forEach(function (k) { var n = parseFloat(k); if (!isNaN(n)) { suma += n * datos[k]; num += datos[k]; } });
        if (num) bloque.appendChild(el("p", "media", "Media: " + (suma / num).toLocaleString("es-ES", { maximumFractionDigits: 1 }) + " de 10 · " + num + (num === 1 ? " respuesta" : " respuestas")));
        claves.sort(function (a, b) { return (parseFloat(a) || 99) - (parseFloat(b) || 99); });
      } else {
        claves.sort(function (a, b) { return datos[b] - datos[a]; });
      }
      var max = Math.max.apply(null, claves.map(function (k) { return datos[k]; }));
      var lista = el("ul", "barras");
      claves.forEach(function (k) {
        var li = el("li");
        li.appendChild(el("span", "barra-etiqueta", ESCALAS[q[0]] && !isNaN(parseFloat(k)) ? k + " de 10" : k));
        var pista = el("span", "barra-pista");
        var relleno = el("span", "barra-relleno"); relleno.style.width = Math.max(4, Math.round(datos[k] / max * 100)) + "%";
        pista.appendChild(relleno); li.appendChild(pista);
        li.appendChild(el("span", "barra-numero", String(datos[k])));
        lista.appendChild(li);
      });
      bloque.appendChild(lista);
      zona.appendChild(bloque);
    });
    if (!alguna) zona.appendChild(el("p", "texto-suave", "Todavía no hay respuestas."));
  }

  async function salir() { try { await sb.auth.signOut({ scope: "local" }); } catch (e) {} arrancar(); }

  async function arrancar() {
    if (!TN.configurado) return TN.pantallaSinConfigurar(vista);
    var s = (await sb.auth.getSession()).data.session;
    if (!s) await TN.pantallaEntrar(vista, { titulo: "Administración", crearUsuario: false });
    panel();
  }

  TN.iniciarTamano(document.getElementById("tamano-texto"));
  arrancar();
})();
