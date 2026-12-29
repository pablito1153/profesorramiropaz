/**
 * Qué ve cada visitante en la página de inicio (`app/page.tsx`). Separado de
 * la página para poder probar los cuatro casos sin sesión real.
 */

export type EstadoInicio =
  | { tipo: "invitado" }
  | { tipo: "alumno"; nombre: string; soloAntropometria?: boolean }
  | { tipo: "baja"; nombre: string }
  | { tipo: "admin"; nombre: string };

export type ClaveSeccion = "entrenamiento" | "nutricion" | "historial";

export type SeccionInicio = {
  clave: ClaveSeccion;
  bloqueada: boolean;
  /** null cuando la tarjeta no lleva a ningún lado (cuenta dada de baja). */
  href: string | null;
};

const RUTAS: { clave: ClaveSeccion; ruta: string }[] = [
  { clave: "entrenamiento", ruta: "/entrenamientos" },
  { clave: "nutricion", ruta: "/nutricion" },
  { clave: "historial", ruta: "/entrenamientos/historial" },
];

/**
 * El alumno manda sobre el admin: alguien que es las dos cosas ve el inicio
 * de alumno (al panel entra por /admin). Una sesión sin fila de alumno ni de
 * admin no puede usar nada, así que se trata como invitado.
 */
export function resolverEstadoInicio(datos: {
  haySesion: boolean;
  alumno: { nombre: string; activo: boolean; soloAntropometria?: boolean } | null;
  admin: { nombre: string } | null;
}): EstadoInicio {
  if (!datos.haySesion) return { tipo: "invitado" };
  if (datos.alumno) {
    return datos.alumno.activo
      ? { tipo: "alumno", nombre: datos.alumno.nombre, ...(datos.alumno.soloAntropometria && { soloAntropometria: true }) }
      : { tipo: "baja", nombre: datos.alumno.nombre };
  }
  if (datos.admin) return { tipo: "admin", nombre: datos.admin.nombre };
  return { tipo: "invitado" };
}

/**
 * Sin sesión, cada sección bloqueada lleva al login, que después vuelve a esa
 * sección. Dado de baja no lleva a ningún lado: el login lo rechazaría igual.
 * Un paciente de antropometría no tiene rutina: arranca por su Historial.
 */
export function seccionesInicio(estado: EstadoInicio): SeccionInicio[] {
  if (estado.tipo === "alumno" && estado.soloAntropometria) {
    return [...RUTAS]
      .reverse()
      .filter((r) => r.clave !== "entrenamiento")
      .map(({ clave, ruta }) => ({ clave, bloqueada: false, href: ruta }));
  }
  return RUTAS.map(({ clave, ruta }) => {
    if (estado.tipo === "alumno") return { clave, bloqueada: false, href: ruta };
    if (estado.tipo === "baja") return { clave, bloqueada: true, href: null };
    return { clave, bloqueada: true, href: `/login?next=${encodeURIComponent(ruta)}` };
  });
}

/** "Ana María Pérez" → "Ana". Un email (lo que queda cuando falta el nombre) → lo de antes de la arroba. */
export function primerNombre(nombre: string): string {
  const palabra = nombre.trim().split(/\s+/)[0] ?? "";
  return palabra.split("@")[0];
}
