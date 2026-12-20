// =====================================================================
// TINNORA · función «enviar-semanal» (Supabase Edge Function)
//
// La llama la base de datos cada domingo (y cuando se lanza una prueba).
// No decide nada por sí misma: pregunta a la base de datos si toca enviar
// (semanal_preparar). Si no toca, no hace nada. Por eso no necesita clave
// para ser llamada: quien la llame a otra hora no consigue que se envíe nada.
//
// Necesita un único secreto, que se configura en Supabase (nunca aquí):
//   RESEND_API_KEY  → la clave de Resend con permiso de envío
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const WEB = "https://tinnora.org/semana/";
const REMITENTE = "TINNORA <hola@tinnora.org>";
const RESPONDER_A = "hola@tinnora.org";

type Fila = { registro: number; email: string; nombre: string; trato: string; tipo: string; token: string };

function escapar(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

function colorDe(n: number) {
  if (n <= 3) return { fondo: "#E3F1EA", borde: "#2F7D5B", texto: "#1E5A40" };
  if (n <= 6) return { fondo: "#FFF3DF", borde: "#B5721A", texto: "#6B3F00" };
  return { fondo: "#FCE9E6", borde: "#B3402F", texto: "#7A2014" };
}

function botones(token: string) {
  const celda = (n: number) => {
    const c = colorDe(n);
    return `<td style="padding:3px"><a href="${WEB}#t=${token}&n=${n}" style="display:block;width:44px;height:44px;line-height:44px;text-align:center;border-radius:10px;border:2px solid ${c.borde};background:${c.fondo};color:${c.texto};font-size:20px;font-weight:bold;text-decoration:none;font-family:Arial,sans-serif">${n}</a></td>`;
  };
  const fila = (a: number, b: number) => `<tr>${Array.from({ length: b - a + 1 }, (_, i) => celda(a + i)).join("")}</tr>`;
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:8px 0">${fila(1, 5)}${fila(6, 10)}</table>`;
}

function construir(f: Fila) {
  const u = f.trato === "usted";
  const T = (tu: string, usted: string) => (u ? usted : tu);
  const nombre = escapar(f.nombre);
  const enlaceBaja = `${WEB}#t=${f.token}&baja=1`;
  const invitacion = f.tipo === "invitacion";

  const asunto = invitacion
    ? `${f.nombre}, una pregunta rápida cada domingo`
    : `${f.nombre}, ${T("¿qué tal tu semana?", "¿qué tal su semana?")}`;

  const intro = invitacion
    ? `<p>Hola ${nombre}, soy TINNORA.</p>
       <p>${T("Gracias por formar parte de la comunidad. A partir de ahora, si quieres, te escribiré cada domingo con una sola pregunta. Con tus respuestas podrás ver cómo evoluciona tu pitido semana a semana, y nos ayudarás a entenderlo mejor.",
              "Gracias por formar parte de la comunidad. A partir de ahora, si lo desea, le escribiré cada domingo con una sola pregunta. Con sus respuestas podrá ver cómo evoluciona su pitido semana a semana, y nos ayudará a entenderlo mejor.")}</p>
       <p><strong>${T("Si quieres empezar ya", "Si quiere empezar ya")}:</strong> ${T("esta semana, ¿cuánto te ha molestado el pitido? Toca un número.", "esta semana, ¿cuánto le ha molestado el pitido? Toque un número.")}</p>`
    : `<p>Hola ${nombre}, soy TINNORA.</p>
       <p><strong>${T("Esta semana, ¿cuánto te ha molestado el pitido?", "Esta semana, ¿cuánto le ha molestado el pitido?")}</strong> ${T("Toca un número:", "Toque un número:")}</p>`;

  const pie = invitacion
    ? `<p style="font-size:14px;color:#4A5561">${T("Si prefieres no recibir estos emails, no hagas nada: no te volveré a escribir. O", "Si prefiere no recibir estos emails, no haga nada: no le volveré a escribir. O")} <a href="${enlaceBaja}" style="color:#145A66">${T("dímelo aquí", "dígamelo aquí")}</a>.</p>`
    : `<p style="font-size:14px;color:#4A5561">${T("Recibes este email porque lo activaste en TINNORA.", "Recibe este email porque lo activó en TINNORA.")} <a href="${enlaceBaja}" style="color:#145A66">${T("Dejar de recibirlo", "Dejar de recibirlo")}</a>.</p>`;

  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:0;background:#F6F4EF">
<div style="max-width:520px;margin:0 auto;padding:24px 18px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.5;color:#17212B">
  <p style="font-size:20px;font-weight:bold;letter-spacing:3px;color:#145A66;margin:0 0 18px">TINNORA</p>
  ${intro}
  ${botones(f.token)}
  <p style="font-size:14px;color:#4A5561;margin-top:4px">1 = casi nada · 10 = muchísimo</p>
  <p>${T("Después, si quieres, tres preguntas más de 30 segundos y verás tu evolución.", "Después, si lo desea, tres preguntas más de 30 segundos y verá su evolución.")}</p>
  <p style="font-size:14px;color:#4A5561">${T("Tu respuesta se guarda solo con tu código, nunca con tu nombre. TINNORA no es un servicio médico: si el pitido cambia de golpe o te preocupa, consulta a tu médico.", "Su respuesta se guarda solo con su código, nunca con su nombre. TINNORA no es un servicio médico: si el pitido cambia de golpe o le preocupa, consulte a su médico.")}</p>
  ${pie}
  <p style="font-size:13px;color:#4A5561">TINNORA · tinnora.org · Este enlace es personal y caduca en 8 días: ${T("no reenvíes este email", "no reenvíe este email")}.</p>
</div></body></html>`;

  const texto = `Hola ${f.nombre}, soy TINNORA.

${T("Esta semana, ¿cuánto te ha molestado el pitido, del 1 (casi nada) al 10 (muchísimo)?", "Esta semana, ¿cuánto le ha molestado el pitido, del 1 (casi nada) al 10 (muchísimo)?")}
${T("Responde aquí", "Responda aquí")}: ${WEB}#t=${f.token}

${T("Dejar de recibir estos emails", "Dejar de recibir estos emails")}: ${enlaceBaja}

TINNORA · tinnora.org`;

  return {
    from: REMITENTE,
    to: [f.email],
    reply_to: RESPONDER_A,
    subject: asunto,
    html,
    text: texto,
    headers: { "List-Unsubscribe": "<mailto:hola@tinnora.org?subject=Baja%20pregunta%20semanal>" },
  };
}

function respuesta(datos: unknown, estado = 200) {
  return new Response(JSON.stringify(datos), { status: estado, headers: { "Content-Type": "application/json" } });
}

Deno.serve(async () => {
  const url = Deno.env.get("SUPABASE_URL");
  const clave = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !clave) return respuesta({ ok: false, error: "Falta la configuración de Supabase" }, 500);
  const sb = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await sb.rpc("semanal_preparar");
  if (error) return respuesta({ ok: false, error: error.message }, 500);
  const filas = (data || []) as Fila[];
  if (!filas.length) return respuesta({ ok: true, enviados: 0, motivo: "Ahora no toca enviar" });

  const resend = Deno.env.get("RESEND_API_KEY");
  const registro = filas[0].registro;
  if (!resend) {
    await sb.rpc("semanal_resultado", { p_registro: registro, p_enviados: 0, p_errores: "Falta el secreto RESEND_API_KEY" });
    return respuesta({ ok: false, error: "Falta el secreto RESEND_API_KEY" }, 500);
  }

  const emails = filas.map(construir);
  let enviados = 0;
  const errores: string[] = [];
  for (let i = 0; i < emails.length; i += 100) {
    const lote = emails.slice(i, i + 100);
    try {
      const r = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
        body: JSON.stringify(lote),
      });
      if (r.ok) enviados += lote.length;
      else errores.push(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
    } catch (e) {
      errores.push(String(e).slice(0, 300));
    }
  }
  await sb.rpc("semanal_resultado", { p_registro: registro, p_enviados: enviados, p_errores: errores.join(" | ") });
  return respuesta({ ok: errores.length === 0, enviados, errores });
});
