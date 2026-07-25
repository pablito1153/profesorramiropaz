import "server-only";
import { Resend } from "resend";
import { fechaLegible } from "./turnos";

const apiKey = process.env.RESEND_API_KEY;
const remitente = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

const resend = apiKey ? new Resend(apiKey) : null;

function formatearFechaLarga(fechaISO: string): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** Wrapper visual común a todos los mails: header de marca + tarjeta blanca. */
function plantillaBase(titulo: string, cuerpoHtml: string): string {
  return `
    <div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
      <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
        <div style="background:#0f1927;padding:24px 32px;">
          <p style="margin:0;color:#ed646e;font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;">
            Profesor Ramiro Paz
          </p>
          <h1 style="margin:8px 0 0;color:#ffffff;font-size:24px;line-height:1.2;">
            ${titulo}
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
    subject: "Tu acceso a Entrenamientos: Profesor Ramiro Paz",
    html: plantillaBase(
      "Ya tenés acceso a Entrenamientos",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${nombre}, con estos datos entrás en la web para ver tu rutina:
        </p>
        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
          <tr>
            <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
              <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Email</p>
              <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${email}</p>
            </td>
          </tr>
          <tr><td style="height:8px;"></td></tr>
          <tr>
            <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
              <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Contraseña</p>
              <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${password}</p>
            </td>
          </tr>
        </table>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Entrá en la web, tocá "Entrenamientos" y usá estos datos para loguearte.
        </p>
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
    subject: "Tu acceso a Entrenamientos vence pronto",
    html: plantillaBase(
      "Tu acceso vence pronto",
      `
        <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
          Hola ${nombre}, tu acceso a Entrenamientos vence el <strong>${formatearFechaLarga(periodoFin)}</strong>.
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
          Hola ${nombre}, tu antropometría presencial quedó reservada para el
          <strong>${fechaLegible(fecha)}</strong> a las <strong>${hora} hs</strong>.
        </p>
        <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
          Si necesitás cambiarlo o cancelarlo, entrá a la sección de turnos y buscalo con tu teléfono.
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
          Hola ${nombre}, te recordamos tu antropometría presencial mañana
          <strong>${fechaLegible(fecha)}</strong> a las <strong>${hora} hs</strong>.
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
          Hola ${nombre}, te mandamos adjuntos los resultados de tu antropometría.
        </p>
      `,
    ),
    attachments: [{ filename: nombreArchivo, content: archivo, contentType: "application/pdf" }],
  });

  if (error) throw new Error(error.message);
}
