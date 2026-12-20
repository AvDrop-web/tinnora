// TINNORA · gráfica de la evolución semanal (molestia de 1 a 10)
// Uso: TINNORA_GRAFICA([{ semana: "2026-12-20", molestia: 7 }, ...]) → elemento <figure>
(function () {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  function color(n) { return n <= 3 ? "#2F7D5B" : (n <= 6 ? "#B5721A" : "#B3402F"); }
  function fecha(iso) { var p = String(iso).split("-"); return p[2] + "/" + p[1]; }
  function nodo(tag, attrs, texto) {
    var e = document.createElementNS(NS, tag);
    Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (texto != null) e.textContent = texto;
    return e;
  }

  window.TINNORA_GRAFICA = function (historial) {
    var datos = (historial || []).filter(function (h) { return h && h.molestia != null; }).slice(-12);
    var fig = document.createElement("figure");
    fig.className = "grafica";
    if (!datos.length) return fig;

    var paso = 44, ancho = Math.max(datos.length * paso, 120), alto = 170, base = 140, escala = 12;
    var svg = nodo("svg", { viewBox: "0 0 " + ancho + " " + alto, width: "100%", role: "img",
      "aria-label": "Molestia por semana: " + datos.map(function (d) { return fecha(d.semana) + ", " + d.molestia; }).join("; ") });
    svg.style.maxWidth = (ancho * 1.6) + "px";
    [1, 5, 10].forEach(function (v) {
      svg.appendChild(nodo("line", { x1: 0, x2: ancho, y1: base - v * escala, y2: base - v * escala, stroke: "#E2E6E6", "stroke-width": 1 }));
    });
    datos.forEach(function (d, i) {
      var h = d.molestia * escala, x = i * paso + 8, w = paso - 16;
      svg.appendChild(nodo("rect", { x: x, y: base - h, width: w, height: h, rx: 5, fill: color(d.molestia) }));
      svg.appendChild(nodo("text", { x: x + w / 2, y: base - h - 6, "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: "#17212B" }, String(d.molestia)));
      svg.appendChild(nodo("text", { x: x + w / 2, y: base + 20, "text-anchor": "middle", "font-size": 12, fill: "#4A5561" }, fecha(d.semana)));
    });
    fig.appendChild(svg);
    var pie = document.createElement("figcaption");
    pie.textContent = "Molestia de cada semana, de 1 (casi nada) a 10 (muchísimo).";
    fig.appendChild(pie);
    return fig;
  };
})();
