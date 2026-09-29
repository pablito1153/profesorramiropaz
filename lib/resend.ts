import "server-only";
import { Resend } from "resend";
import { fechaLegible } from "./turnos";

const apiKey = process.env.RESEND_API_KEY;
const remitente = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

const resend = apiKey ? new Resend(apiKey) : null;

const URL_SITIO = "https://ramiropaz.com.ar";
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

/**
 * Manda el acceso a un alumno recién dado de alta. Server-only, best-effort:
 * si no hay RESEND_API_KEY o el envío falla, el alumno igual puede entrar
 * con la contraseña que el admin le pase a mano (WhatsApp, Instagram, etc).
 */
export async function enviarCredencialesAlumno({
  nombre,
  email,
  password,
}: {
  nombre: string;
  email: string;
  password: string;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Ya tenés acceso a la app de Entrenamientos de Ramiro Paz",
    html: plantillaBase(
      "Ya tenés acceso a la app de Entrenamientos de Ramiro Paz!",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, ya podés entrar a la app con estos datos:
        </p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          <tr>
            <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
              <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Email</p>
              <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${escaparHtml(email)}</p>
            </td>
          </tr>
          <tr><td style="height:8px;"></td></tr>
          <tr>
            <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
              <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Contraseña temporal</p>
              <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${escaparHtml(password)}</p>
            </td>
          </tr>
        </table>
        <p style="margin:0 0 28px;text-align:center;">
          <a href="${URL_SITIO}" style="display:inline-block;background:#c91725;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none;padding:14px 28px;border-radius:999px;">
            Entrar a ramiropaz.com.ar
          </a>
        </p>
        <p style="margin:0 0 12px;color:#27272a;font-size:15px;line-height:1.5;font-weight:bold;">
          Instalá la app en tu celu
        </p>
        <p style="margin:0 0 16px;color:#71717a;font-size:13px;line-height:1.5;">
          Así la tenés como una app más, sin pasar por la tienda. Mirá el paso a paso (dura menos de un minuto):
        </p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
          <tr>
            <td style="width:50%;padding-right:4px;">
              <a href="${VIDEO_INSTALAR_IPHONE}" style="display:block;text-align:center;background:#f4f4f5;color:#18181b;font-size:14px;font-weight:bold;text-decoration:none;padding:12px 8px;border-radius:12px;">
                ▶ iPhone
              </a>
            </td>
            <td style="width:50%;padding-left:4px;">
              <a href="${VIDEO_INSTALAR_ANDROID}" style="display:block;text-align:center;background:#f4f4f5;color:#18181b;font-size:14px;font-weight:bold;text-decoration:none;padding:12px 8px;border-radius:12px;">
                ▶ Android
              </a>
            </td>
          </tr>
        </table>
      `,
    ),
  });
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

/** Confirmación al reservar un turno de antropometría. Best-effort, fire-and-forget. */
export async function enviarConfirmacionTurno({
  nombre,
  email,
  fecha,
  hora,
}: {
  nombre: string;
  email: string;
  fecha: string;
  hora: string;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Turno confirmado: antropometría",
    html: plantillaBase(
      "Turno confirmado",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, tu antropometría presencial quedó reservada para el
          <strong>${escaparHtml(fechaLegible(fecha))}</strong> a las <strong>${escaparHtml(hora)} hs</strong>.
        </p>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Si necesitás cambiarlo o cancelarlo, entrá a la sección de turnos y buscalo con tu teléfono.
        </p>
      `,
    ),
  });
}

/**
 * Aviso de que un turno se canceló. Best-effort. Deja constancia de una
 * acción que no se puede deshacer: el horario vuelve a estar disponible para
 * cualquiera apenas se libera, así que si la cancelación fue un error, este
 * mail es lo único que queda como registro de qué pasó y cuándo.
 */
export async function enviarCancelacionTurno({
  nombre,
  email,
  fecha,
  hora,
}: {
  nombre: string;
  email: string;
  fecha: string;
  hora: string;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Tu turno quedó cancelado",
    html: plantillaBase(
      "Turno cancelado",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, cancelaste tu antropometría presencial del
          <strong>${escaparHtml(fechaLegible(fecha))}</strong> a las <strong>${escaparHtml(hora)} hs</strong>.
        </p>
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Ese horario ya quedó libre para que lo tome otra persona.
        </p>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          ¿Fue sin querer? Entrá a la sección de turnos y reservá uno nuevo. Si el
          horario todavía está disponible, lo podés volver a tomar.
        </p>
      `,
    ),
  });
}

/**
 * Confirmación de que un turno cambió de horario. Best-effort, igual que la
 * confirmación de reserva. La fecha y hora nuevas se leen de la base después
 * de reprogramar, nunca de lo que mandó el navegador (ver app/turnos/actions.ts).
 */
export async function enviarReprogramacionTurno({
  nombre,
  email,
  fecha,
  hora,
  fechaAnterior,
  horaAnterior,
}: {
  nombre: string;
  email: string;
  fecha: string;
  hora: string;
  fechaAnterior?: string;
  horaAnterior?: string;
}) {
  if (!resend) return;

  // El horario viejo se muestra tachado sólo si lo pudimos leer antes del
  // cambio; sin él el mail sigue teniendo sentido con el dato que importa.
  const anterior =
    fechaAnterior && horaAnterior
      ? `<p style="margin:0 0 8px;color:#a1a1aa;font-size:14px;line-height:1.5;text-decoration:line-through;">
           ${escaparHtml(fechaLegible(fechaAnterior))} a las ${escaparHtml(horaAnterior)} hs
         </p>`
      : "";

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Tu turno cambió de horario",
    html: plantillaBase(
      "Turno reprogramado",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, cambiaste el horario de tu antropometría presencial.
        </p>
        <div style="padding:16px;background:#f4f4f5;border-radius:12px;margin-bottom:20px;">
          ${anterior}
          <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Nuevo horario</p>
          <p style="margin:2px 0 0;color:#18181b;font-size:18px;font-weight:bold;">
            ${escaparHtml(fechaLegible(fecha))} a las ${escaparHtml(hora)} hs
          </p>
        </div>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Si necesitás cambiarlo otra vez o cancelarlo, entrá a la sección de turnos y buscalo con tu DNI.
        </p>
      `,
    ),
  });
}

/**
 * Código de un solo uso para gestionar un turno (ver lib/turno-sesion.ts).
 * Va siempre al mail que ya está guardado en `antropometria_clientes`, nunca
 * a uno provisto por quien pide el código — si no, esto sería un relay para
 * mandar mails desde nuestro dominio a cualquier destinatario.
 */
export async function enviarCodigoTurno({
  nombre,
  email,
  codigo,
  minutos,
}: {
  nombre: string;
  email: string;
  codigo: string;
  minutos: number;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: `${codigo} es tu código para gestionar el turno`,
    html: plantillaBase(
      "Tu código de verificación",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, usá este código para ver y gestionar tu turno:
        </p>
        <div style="padding:16px;background:#f4f4f5;border-radius:12px;text-align:center;margin-bottom:20px;">
          <p style="margin:0;color:#18181b;font-size:32px;font-weight:bold;letter-spacing:0.2em;">
            ${escaparHtml(codigo)}
          </p>
        </div>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Vence en ${minutos} minutos. Si no pediste este código, ignorá este mail: tu turno sigue igual.
        </p>
      `,
    ),
  });
}

/** Recordatorio del día anterior. Best-effort, disparado desde el cron diario. */
export async function enviarRecordatorioTurno({
  nombre,
  email,
  fecha,
  hora,
}: {
  nombre: string;
  email: string;
  fecha: string;
  hora: string;
}) {
  if (!resend) return;

  await resend.emails.send({
    from: `Profesor Ramiro Paz <${remitente}>`,
    to: email,
    subject: "Recordatorio: tu turno es mañana",
    html: plantillaBase(
      "Tu turno es mañana",
      `
        <p style="margin:0;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${escaparHtml(nombre)}, te recordamos tu antropometría presencial mañana
          <strong>${escaparHtml(fechaLegible(fecha))}</strong> a las <strong>${escaparHtml(hora)} hs</strong>.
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
