"use client";

import { useActionState, useState } from "react";
import { AlertCircle, CheckCircle2, Copy, Loader2, UserPlus } from "lucide-react";
import { crearAlumnoAction, type CrearAlumnoState } from "./actions";
import type { Admin } from "@/lib/admin-auth";

/**
 * Alta de una cuenta nueva y, si sale bien, las credenciales para pasárselas a
 * mano por si el mail no llega.
 *
 * En desktop vive en la columna derecha pegada al scroll, así que el alta no
 * cuesta abrir nada; abajo de `lg` vuelve arriba de la lista, como estaba.
 */
export function FormAltaAlumno({
  onAlumnoCreado,
  admins,
  adminActualId,
}: {
  onAlumnoCreado: () => void;
  admins: Admin[];
  adminActualId: string;
}) {
  const [state, action, pending] = useActionState<CrearAlumnoState, FormData>(
    async (prevState, formData) => {
      const res = await crearAlumnoAction(prevState, formData);
      if (res?.ok) onAlumnoCreado();
      return res;
    },
    undefined,
  );
  const [copiado, setCopiado] = useState(false);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso de portapapeles: no pasa nada, la contraseña sigue visible.
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <UserPlus className="h-5 w-5 text-blue-light" />
        Nuevo alumno
      </h2>

      <form action={action} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Nombre</span>
          <input
            type="text"
            name="nombre"
            placeholder="Nombre y apellido"
            required
            className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Email</span>
          <input
            type="email"
            name="email"
            placeholder="alumno@email.com"
            required
            className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </label>

        {admins.length > 1 && (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Responsable</span>
            <select
              name="responsableId"
              defaultValue={adminActualId}
              className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
            >
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">Sus cuotas van a las finanzas de este admin.</span>
          </label>
        )}

        {state?.ok === false && (
          <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {state.error}
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
        >
          {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-5 w-5" />}
          Crear acceso
        </button>
      </form>

      {state?.ok === true && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
          <div className="flex items-center gap-2 text-ink">
            <CheckCircle2 className="h-5 w-5 text-blue-light" />
            <span className="font-bold">Cuenta creada para {state.nombre}</span>
          </div>
          <p className="text-sm text-muted">
            Le mandamos las credenciales por mail. Si no le llega, pasáselas vos:
          </p>
          <div className="flex flex-col gap-2 rounded-md bg-surface p-3 text-sm">
            <span className="text-ink">
              <span className="text-muted">Email:</span> {state.email}
            </span>
            <span className="text-ink">
              <span className="text-muted">Contraseña:</span>{" "}
              <span className="font-bold tracking-wide">{state.password}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => copiar(`Email: ${state.email}\nContraseña: ${state.password}`)}
            className="flex items-center justify-center gap-2 rounded-full border border-blue-light bg-transparent py-2.5 text-sm font-bold text-ink transition-colors hover:bg-blue"
          >
            <Copy className="h-4 w-4" />
            {copiado ? "Copiado" : "Copiar credenciales"}
          </button>
        </div>
      )}
    </section>
  );
}
