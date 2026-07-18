import "server-only";
import { Resend } from "resend";
import { fechaLegible } from "./turnos";

const apiKey = process.env.RESEND_API_KEY;
const remitente = process.env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev";

const resend = apiKey ? new Resend(apiKey) : null;

/**
 * Envía el mail de confirmación de turno. Server-only: nunca importar
 * desde un componente "use client" (la API key no puede llegar al
 * navegador). Si no hay RESEND_API_KEY configurada, no hace nada — así
 * el flujo de reserva no se rompe en local/demo sin Resend.
 */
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
    subject: "Turno confirmado — Profesor Ramiro Paz",
    html: `
      <div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
          <div style="background:#0f1927;padding:24px 32px;">
            <p style="margin:0;color:#6d94ff;font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;">
              Profesor Ramiro Paz
            </p>
            <h1 style="margin:8px 0 0;color:#ffffff;font-size:24px;line-height:1.2;">
              ¡Turno confirmado!
            </h1>
          </div>
          <div style="padding:32px;">
            <p style="margin:0 0 20px;color:#27272a;font-size:15px;line-height:1.5;">
              Hola ${nombre}, te esperamos en tu turno de antropometría:
            </p>
            <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
              <tr>
                <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
                  <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Día</p>
                  <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${fechaLegible(fecha)}</p>
                </td>
              </tr>
              <tr><td style="height:8px;"></td></tr>
              <tr>
                <td style="padding:12px 16px;background:#f4f4f5;border-radius:12px;">
                  <p style="margin:0;color:#71717a;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Horario</p>
                  <p style="margin:2px 0 0;color:#18181b;font-size:16px;font-weight:bold;">${hora} hs · Presencial</p>
                </td>
              </tr>
            </table>
            <p style="margin:0;color:#71717a;font-size:13px;line-height:1.5;">
              ¿Necesitás cancelar o cambiar el horario? Entrá a la web y buscá tu turno con el mismo teléfono con el que reservaste.
            </p>
          </div>
        </div>
      </div>
    `,
  });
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
    subject: "Tu acceso a Entrenamientos — Profesor Ramiro Paz",
    html: `
      <div style="background:#f4f4f5;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">
          <div style="background:#0f1927;padding:24px 32px;">
            <p style="margin:0;color:#6d94ff;font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;">
              Profesor Ramiro Paz
            </p>
            <h1 style="margin:8px 0 0;color:#ffffff;font-size:24px;line-height:1.2;">
              Ya tenés acceso a Entrenamientos
            </h1>
          </div>
          <div style="padding:32px;">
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
          </div>
        </div>
      </div>
    `,
  });
}
