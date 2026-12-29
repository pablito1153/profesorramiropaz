import "server-only";
import { Resend } from "resend";
import { URL_SITIO } from "./texto-acceso";

const apiKey = process.env.RESEND_API_KEY;
const remitente = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

const resend = apiKey ? new Resend(apiKey) : null;

// Las imágenes van directo a www: el dominio sin www responde con un 308 y
// algunos clientes de correo no siguen redirecciones al cargar imágenes.
const URL_IMAGENES = "https://www.ramiropaz.com.ar";
const VIDEO_INSTALAR_IPHONE = "https://youtube.com/shorts/g3b22MFH7FM";
const VIDEO_INSTALAR_ANDROID = "https://youtube.com/shorts/fTCvrm1Lwb4";

function formatearFechaLarga(fechaISO: string): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Escapa un dato antes de interpolarlo en el HTML de un mail. Obligatorio
 * para cualquier valor que no sea un literal de este archivo: varios llegan
 * de la base (nombres de alumnos, de clientes) y en el caso del turnero
 * llegaban directamente de quien llamaba al Server Action, que podía mandar
 * HTML arbitrario en un mail firmado con nuestro dominio.
 */
export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Wrapper visual común a todos los mails: header de marca + tarjeta blanca.
 * `titulo` se escapa; `cuerpoHtml` no, porque es el HTML que arma cada
 * función de acá abajo (que a su vez escapa sus propios datos).
 */
function plantillaBase(titulo: string, cuerpoHtml: string): string {
  return `
    <div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
        <div style="background:#0f1927;padding:24px 32px;">
          <p style="margin:0;color:#ed646e;font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;">
            Profesor Ramiro Paz
          </p>
          <h1 style="margin:8px 0 0;color:#ffffff;font-size:24px;line-height:1.2;">
            ${escaparHtml(titulo)}
          </h1>
        </div>
        <div style="padding:32px;">
          ${cuerpoHtml}
        </div>
      </div>
    </div>
  `;
}

// Bebas Neue sólo carga en Apple Mail y el Mail del iPhone; Gmail cae a
// Impact y Android a la sans del sistema. Los tamaños están probados con
// las dos (propuesta en docs/propuestas/rediseno-mails.html).
const FUENTE_TITULO = "'Bebas Neue',Impact,'Arial Narrow Bold',sans-serif";
const FUENTE_TEXTO = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const FUENTE_MONO = "Menlo,Consolas,'Courier New',monospace";

/** Un paso numerado de "Tu día 1" en el mail de bienvenida. */
function pasoBienvenida(numero: string, titulo: string, cuerpoHtml: string, padding: string): string {
  return `
    <tr><td class="px" style="padding:${padding};">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid #1a2434;"><tr>
        <td width="58" valign="top" style="padding-top:16px;font-family:${FUENTE_TITULO};font-size:46px;line-height:0.9;color:#c91725;">${numero}</td>
        <td valign="top" style="padding:18px 0 16px;">
          <p style="margin:0;font-family:${FUENTE_TEXTO};font-size:15px;font-weight:800;color:#f2f5fb;">${titulo}</p>
          ${cuerpoHtml}
        </td>
      </tr></table>
    </td></tr>`;
}

/**
 * Mail de bienvenida con la estética de la app (fondo noche, rojo RP,
 * títulos en Bebas): credenciales como "pase de acceso" y
 * los tres pasos del primer día. Es un documento completo, no usa
 * `plantillaBase`, porque necesita el <head> para la fuente y el modo oscuro.
 */
function plantillaBienvenida({
  nombre,
  email,
  password,
  soloAntropometria = false,
}: {
  nombre: string;
  email: string;
  password: string;
  soloAntropometria?: boolean;
}): string {
  const texto = `font-family:${FUENTE_TEXTO};font-size:14px;line-height:1.5;color:#cbd1da;`;
  const botonVideo = `display:block;text-align:center;background:#1a2434;border:1px solid #2a3546;border-radius:12px;padding:11px 8px;font-family:${FUENTE_TEXTO};font-size:14px;font-weight:800;color:#f2f5fb;text-decoration:none;`;

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;background:#060d19;-webkit-text-size-adjust:100%;}
  a{text-decoration:none;}
  @media (max-width:480px){.px{padding-left:22px!important;padding-right:22px!important;}.titulo{font-size:36px!important;}}
</style>
</head>
<body style="margin:0;padding:0;background:#060d19;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#060d19;">Tu clave, el link y cómo instalar la app en 1 minuto.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#060d19" style="background:#060d19;">
<tr><td align="center" style="padding:44px 12px 40px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">

  <tr><td style="padding:0 8px 18px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td valign="middle"><img src="${URL_IMAGENES}/og-mark.png" width="34" height="29" alt="RP" style="display:block;border:0;"></td>
      <td valign="middle" align="right" style="font-family:${FUENTE_TITULO};font-size:15px;letter-spacing:2px;color:#8e96a2;">RP ENTRENA &nbsp;/&nbsp; ALTA NUEVA</td>
    </tr></table>
  </td></tr>

  <tr><td bgcolor="#0f1927" style="background:#0f1927;border:1px solid #1a2434;border-radius:24px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">

    <tr><td class="px" style="padding:32px 32px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td bgcolor="#c91725" style="background:#c91725;border-radius:6px;padding:5px 10px;font-family:${FUENTE_TEXTO};font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#ffffff;">Hola, ${escaparHtml(nombre)}</td>
      </tr></table>
      <p style="margin:8px 0 0;font-family:${FUENTE_TEXTO};font-size:14px;line-height:1.4;color:#cbd1da;">Profesor Ramiro Paz</p>
      <h1 class="titulo" style="margin:20px 0 0;font-family:${FUENTE_TITULO};font-weight:400;font-size:56px;line-height:0.92;letter-spacing:0;color:#f2f5fb;">YA TENÉS ACCESO<br>A LA APP DE<br><span style="color:#ed646e;">RAMIRO&nbsp;PAZ ENTRENAMIENTOS.</span></h1>
      <p style="margin:18px 0 0;font-family:${FUENTE_TEXTO};font-size:16px;line-height:1.55;color:#cbd1da;">${soloAntropometria ? "Los resultados de tu antropometría, siempre a mano." : "Tu rutina, tus comidas y tu progreso en un solo lugar."} Este es tu pase para entrar.</p>
    </td></tr>

    <tr><td class="px" style="padding:26px 32px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#060d19" style="background:#060d19;border:1px solid #2a3546;border-radius:18px;">
        <tr><td style="padding:16px 20px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="font-family:${FUENTE_TITULO};font-size:21px;letter-spacing:2px;color:#ed646e;">PASE DE ACCESO</td>
            <td align="right" style="font-family:${FUENTE_MONO};font-size:11px;letter-spacing:1px;color:#8e96a2;">RP · ${new Date().getFullYear()}</td>
          </tr></table>
        </td></tr>
        <tr><td style="border-top:2px dashed #2a3546;font-size:0;line-height:0;height:1px;">&nbsp;</td></tr>
        <tr><td style="padding:16px 20px 4px;">
          <p style="margin:0;font-family:${FUENTE_TEXTO};font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#8e96a2;">Email</p>
          <p style="margin:4px 0 0;font-family:${FUENTE_TEXTO};font-size:16px;font-weight:600;color:#f2f5fb;word-break:break-all;">${escaparHtml(email)}</p>
        </td></tr>
        <tr><td style="padding:14px 20px 20px;">
          <p style="margin:0 0 6px;font-family:${FUENTE_TEXTO};font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;color:#8e96a2;">Clave temporal</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td bgcolor="#2a0f16" style="background:#2a0f16;border:1px solid #5c1f2a;border-radius:10px;padding:10px 16px;font-family:${FUENTE_MONO};font-size:26px;font-weight:700;letter-spacing:4px;color:#f2f5fb;">${escaparHtml(password)}</td>
          </tr></table>
        </td></tr>
      </table>
    </td></tr>

    <tr><td class="px" style="padding:20px 32px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" bgcolor="#c91725" style="background:#c91725;border-radius:14px;">
          <a href="${URL_SITIO}" style="display:block;padding:18px 14px;font-family:${FUENTE_TITULO};font-size:23px;line-height:1.1;letter-spacing:1px;color:#ffffff;text-decoration:none;">ENTRAR A LA APP&nbsp;&rarr;</a>
        </td>
      </tr></table>
    </td></tr>

    <tr><td class="px" style="padding:40px 32px 4px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-family:${FUENTE_TITULO};font-size:32px;letter-spacing:1px;color:#f2f5fb;">TU DÍA 1</td>
        <td align="right" style="font-family:${FUENTE_TEXTO};font-size:12px;color:#8e96a2;">3 pasos · 2 minutos</td>
      </tr></table>
    </td></tr>
    ${pasoBienvenida(
      "01",
      "Entrá con tu pase",
      `<p style="margin:4px 0 0;${texto}">El email y la clave de arriba, en ramiropaz.com.ar.</p>`,
      "10px 32px 0",
    )}
    ${pasoBienvenida(
      "02",
      "Instalala en el celu",
      `<p style="margin:4px 0 12px;${texto}">Queda como una app más, sin pasar por la tienda. El video dura menos de un minuto.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="50%" style="padding-right:4px;"><a href="${VIDEO_INSTALAR_IPHONE}" style="${botonVideo}">&#9654;&nbsp; iPhone</a></td>
            <td width="50%" style="padding-left:4px;"><a href="${VIDEO_INSTALAR_ANDROID}" style="${botonVideo}">&#9654;&nbsp; Android</a></td>
          </tr></table>`,
      "0 32px",
    )}
    ${pasoBienvenida(
      "03",
      "Elegí tu propia clave",
      `<p style="margin:4px 0 0;${texto}">Desde <strong style="color:#f2f5fb;">Perfil → Contraseña</strong>. La temporal es sólo para la primera vez.</p>`,
      "0 32px",
    )}

    <tr><td class="px" style="padding:32px 32px 32px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1a2434" style="background:#1a2434;border-radius:18px;"><tr>
        <td style="padding:18px 22px;font-family:${FUENTE_TEXTO};font-size:15px;line-height:1.5;color:#cbd1da;">
          Ante cualquier duda, consultá por <strong style="color:#f2f5fb;">WhatsApp</strong>.
        </td>
      </tr></table>
    </td></tr>

  </table>
  </td></tr>

  <tr><td align="center" style="padding:22px 20px 0;font-family:${FUENTE_TEXTO};font-size:11px;line-height:1.6;color:#5d6673;">
    Te llegó este mail porque Rami te dio de alta en RP Entrenamiento.<br>
    <a href="${URL_SITIO}" style="color:#8e96a2;text-decoration:none;">ramiropaz.com.ar</a>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

/**
 * Manda el acceso a un alumno: al darlo de alta (ahí es best-effort, el
 * llamador ignora el error y el profe puede pasarlo por WhatsApp) o cuando el
 * profe lo reenvía desde la ficha (ahí necesita saber si salió). Por eso tira
 * error en vez de tragárselo.
 */
export async function enviarCredencialesAlumno({
  nombre,
  email,
  password,
  soloAntropometria,
}: {
  nombre: string;
  email: string;
  password: string;
  /** Paciente de antropometría: el mail no le habla de rutina. */
  soloAntropometria?: boolean;
}): Promise<void> {
  if (!resend) throw new Error("Falta configurar RESEND_API_KEY.");

  const { error } = await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Ya tenés acceso a la app de Ramiro Paz Entrenamientos",
    html: plantillaBienvenida({ nombre, email, password, soloAntropometria }),
  });

  if (error) throw new Error(error.message);
}

/**
 * Aviso de que el período de acceso vence pronto. Best-effort, disparado
 * desde el cron diario (app/api/cron/vencimiento-cuota/route.ts) — un solo
 * envío por alumno porque el cron solo matchea la fecha exacta de aviso.
 */
export async function enviarAvisoVencimiento({
  nombre,
  email,
  periodoFin,
}: {
  nombre: string;
  email: string;
  periodoFin: string;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Tu acceso a RP Entrenamiento vence pronto",
    html: plantillaBase(
      "Tu acceso vence pronto",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, tu acceso a RP Entrenamiento vence el <strong>${escaparHtml(formatearFechaLarga(periodoFin))}</strong>.
        </p>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Escribile a Rami para renovarlo y no perder continuidad en tu rutina.
        </p>
      `,
    ),
  });
}

/**
 * Manda los resultados de una antropometría como adjunto. A diferencia de
 * las demás (fire-and-forget), esta la dispara el admin a propósito desde
 * el panel y necesita saber si funcionó o no — por eso tira error en vez
 * de tragárselo, para que lib/antropometria.ts lo convierta en feedback
 * visible ("no se pudo enviar").
 */
export async function enviarResultadoAntropometria({
  nombre,
  email,
  archivo,
  nombreArchivo,
}: {
  nombre: string;
  email: string;
  archivo: Buffer;
  nombreArchivo: string;
}): Promise<void> {
  if (!resend) throw new Error("Falta configurar RESEND_API_KEY.");

  const { error } = await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Tus resultados de antropometría",
    html: plantillaBase(
      "Tus resultados están listos",
      `
        <p style="margin:0;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, te mandamos adjuntos los resultados de tu antropometría.
        </p>
      `,
    ),
    attachments: [{ filename: nombreArchivo, content: archivo, contentType: "application/pdf" }],
  });

  if (error) throw new Error(error.message);
}
