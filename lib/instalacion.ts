/**
 * Instalación de la app (PWA) del lado del navegador.
 *
 * Chrome/Edge en Android y en compu disparan `beforeinstallprompt` una sola
 * vez, al cargar la página: si nadie lo está escuchando en ese momento, se
 * pierde. Por eso la captura arranca en `ServiceWorkerRegister` (montado en
 * el layout raíz) y queda guardada acá, y los botones de "Instalar" la usan
 * cuando el alumno toca. Safari (iPhone) no tiene este evento: ahí sólo
 * sirven los pasos escritos.
 */

type EventoInstalacion = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let pendiente: EventoInstalacion | null = null;
let recienInstalada = false;
const oyentes = new Set<() => void>();
let capturando = false;

function avisar() {
  for (const o of oyentes) o();
}

/** Empieza a escuchar el ofrecimiento del navegador. Idempotente. */
export function iniciarCapturaInstalacion(): void {
  if (capturando || typeof window === "undefined") return;
  capturando = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    // Sin esto Chrome muestra su propia barrita, que la gente cierra sin leer.
    e.preventDefault();
    pendiente = e as EventoInstalacion;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    pendiente = null;
    recienInstalada = true;
    avisar();
  });
}

export function suscribirInstalacion(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/** Si el navegador ofrece instalar con un toque (Android/compu con Chrome o Edge). */
export function hayInstalacionNativa(): boolean {
  return pendiente !== null;
}

/** La app ya está abierta como instalada (o se acaba de instalar). */
export function estaInstalada(): boolean {
  if (recienInstalada) return true;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** Abre el cartel nativo de instalar. `null` si el navegador no lo ofrece. */
export async function instalarNativo(): Promise<"aceptada" | "rechazada" | null> {
  const evento = pendiente;
  if (!evento) return null;
  // El evento sirve una sola vez.
  pendiente = null;
  avisar();
  await evento.prompt();
  const { outcome } = await evento.userChoice;
  return outcome === "accepted" ? "aceptada" : "rechazada";
}

// ---------------------------------------------------------------------------
// Recordatorio
// ---------------------------------------------------------------------------

/** Cada cuánto vuelve el recordatorio después de "Ahora no". */
export const DIAS_ENTRE_RECORDATORIOS = 3;

/** Se muestra si nunca se cerró o si ya pasó el plazo desde que se cerró. */
export function debeMostrarRecordatorio(ahora: number, cerradoEn: number | null): boolean {
  if (cerradoEn === null || !Number.isFinite(cerradoEn)) return true;
  return ahora - cerradoEn >= DIAS_ENTRE_RECORDATORIOS * 24 * 60 * 60 * 1000;
}
