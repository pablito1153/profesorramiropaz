/**
 * Recordatorio que Rami manda por privado antes de cada antropometría. El
 * texto es el suyo (mensaje real de WhatsApp, 2026-12-04); sólo se emprolijó
 * el espaciado del encabezado. Se copia con un ícono y él lo pega en el chat,
 * donde puede retocarlo antes de mandar: nada sale automático.
 */
const PLANTILLA = `📐 Recordatorio para tu antropometría {nombre} – {dia} | {hora} hs 📊

Para que la evaluación salga lo más precisa posible 👇🏽

• Hombres: venir con short corto.
• Mujeres: calza corta y top deportivo.

⚠️ No utilizar crema corporal, aceites ni lociones antes de asistir.

🕒 Te pido, por favor, asistir puntualmente al horario asignado para respetar la organización de todos los turnos.

📍 Dirección: Local Aura
Mariano Moreno esquina San Luis, Barrio Armada Nacional, Jesús María.

¡Muchas gracias! 🙌🏽`;

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? "";
}

/** "2026-12-04" → "Viernes 4". Se parsea a mano: `new Date("YYYY-MM-DD")` es UTC y corre el día. */
export function diaDelRecordatorio(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return `${DIAS[new Date(anio, mes - 1, dia).getDay()]} ${dia}`;
}

export function armarRecordatorio(d: { nombre: string; fecha: string; hora: string }): string {
  return PLANTILLA.replace("{nombre}", primerNombre(d.nombre))
    .replace("{dia}", diaDelRecordatorio(d.fecha))
    .replace("{hora}", d.hora);
}

/**
 * Chat de WhatsApp con un celular guardado como 10 dígitos (ver lib/celular.ts).
 * Con `mensaje`, el chat abre con ese texto ya escrito: Rami sólo toca enviar.
 */
export function linkChatWhatsapp(telefono: string, mensaje?: string): string {
  // Directo a api.whatsapp.com y no a wa.me: la redirección de wa.me cambia
  // cada emoji por "�" (probado el 2026-12-04). Ésta lleva el texto intacto a
  // WhatsApp Web en la compu y a la app (whatsapp://) en el celular.
  const base = `https://api.whatsapp.com/send?phone=549${telefono}`;
  return mensaje ? `${base}&text=${encodeURIComponent(mensaje)}` : base;
}
