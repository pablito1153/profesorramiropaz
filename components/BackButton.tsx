"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/**
 * Ruta -> paso anterior. "/entrenamientos", "/antropometria" y "/admin" son
 * raíces de sus propias verticales y no tienen padre, así que no se muestra
 * nada ahí (al inicio del alumno, `/`, se vuelve desde el logo del menú).
 *
 * En el admin las secciones del menú (Alumnos, Turnos, Finanzas…) tampoco
 * tienen paso anterior: la navegación está siempre a la vista. Sólo lo tienen
 * las subpáginas, que vuelven a su sección (salvo las de Finanzas, que tienen
 * sus propias pestañas).
 */
const PASO_ANTERIOR: Record<string, string> = {
  "/login": "/",
  "/turnos": "/antropometria",
  "/turnos/mi-turno": "/antropometria",
  "/admin/entrenamientos/plantillas/editor": "/admin/entrenamientos/plantillas",
  "/entrenamientos/historial": "/entrenamientos",
};

/**
 * Rutas que se dibujan con navegador lateral (ver `app/admin/layout.tsx`,
 * `app/entrenamientos/layout.tsx` y `app/nutricion/layout.tsx`).
 * En esas, el botón lo pone el layout adentro de su columna de contenido.
 */
const RUTAS_CON_NAV = ["/admin", "/entrenamientos", "/nutricion"];

/**
 * Rutas que se llegan desde el footer, o sea desde CUALQUIER pantalla: no
 * tienen un paso anterior fijo que tenga sentido, así que vuelven por el
 * historial del navegador (al lugar del que la persona vino de verdad).
 */
const RUTAS_QUE_VUELVEN_POR_HISTORIAL = ["/terminos", "/privacidad"];

/** Clases del botón, compartidas por las dos variantes (link fijo e historial). */
const CLASE_BOTON =
  "flex items-center gap-2 rounded-lg border border-surface-high px-5 py-2.5 text-sm font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light";

/**
 * Botón de "volver atrás" único y consistente, en vez de repetirse como link
 * chico en cada header: así es fácil de encontrar en cualquier pantalla sin
 * duplicar la lógica de a qué paso vuelve cada ruta.
 *
 * Va al fondo de la COLUMNA DE CONTENIDO, no de la pantalla: en las pantallas
 * con navegador lateral tiene que quedar a la derecha del navegador, con el
 * navegador bajando a la par, y recién abajo de los dos el footer cruzando
 * todo el ancho. Por eso lo dibuja el layout que arma esa columna (pasando
 * `conNavLateral`), y el layout raíz solo se encarga de las pantallas sin
 * navegador. `conNavLateral` y `RUTAS_CON_NAV` tienen que coincidir para que
 * cada ruta lo pinte exactamente una vez.
 *
 * El padding y el `mt-auto` van acá adentro y no en el layout para que las
 * rutas sin paso anterior no dejen una franja vacía al final.
 *
 * Casi siempre vuelve a un paso anterior FIJO por ruta (`PASO_ANTERIOR`), que
 * es más predecible que el historial. La excepción son las páginas legales,
 * que se llegan desde el footer y por lo tanto desde cualquier lado: esas
 * vuelven por el historial (ver `RUTAS_QUE_VUELVEN_POR_HISTORIAL`).
 */
export function BackButton({ conNavLateral = false }: { conNavLateral?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  const tieneNav = RUTAS_CON_NAV.some((raiz) => pathname === raiz || pathname.startsWith(`${raiz}/`));
  if (tieneNav !== conNavLateral) return null;

  if (RUTAS_QUE_VUELVEN_POR_HISTORIAL.includes(pathname)) {
    function volver() {
      // Si la pestaña se abrió directo en esta página (link compartido, o
      // "abrir en pestaña nueva" desde el footer) no hay a dónde volver:
      // ahí se va al inicio en vez de dejar el botón muerto.
      if (window.history.length > 1) router.back();
      else router.push("/");
    }

    return (
      <div className="mt-auto flex justify-center px-4 py-6">
        <button type="button" onClick={volver} className={CLASE_BOTON}>
          <ArrowLeft className="h-4 w-4" />
          Volver atrás
        </button>
      </div>
    );
  }

  const anterior =
    PASO_ANTERIOR[pathname] ??
    (pathname.startsWith("/admin/entrenamientos/alumnos/")
      ? "/admin/entrenamientos/alumnos"
      : pathname.startsWith("/admin/nutricion/")
        ? "/admin/nutricion"
        : undefined);
  if (!anterior) return null;

  return (
    <div className="mt-auto flex justify-center px-4 py-6">
      <Link href={anterior} className={CLASE_BOTON}>
        <ArrowLeft className="h-4 w-4" />
        Volver atrás
      </Link>
    </div>
  );
}
