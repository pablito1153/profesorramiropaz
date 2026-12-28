"use client";

import { useRutasAlumno } from "./rutas";

/**
 * El fondo de las pantallas del alumno: haces de luz con la diagonal del logo,
 * muy tenues, que se corren despacio, y un grano fino para que el degradé no
 * haga escalones. Toman el color de la sección (ver `data-tono` en
 * globals.css). Sólo se mueven con `transform`: repintar el fondo en cada
 * cuadro trababa el tipeo de los kilos.
 */
export function FondoAlumno() {
  const { activa } = useRutasAlumno();
  const tono = activa === "comidas" ? "verde" : activa === "historial" ? "celeste" : "rojo";
  return (
    <div aria-hidden="true" data-tono={tono} className="fondo-alumno">
      <div>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
