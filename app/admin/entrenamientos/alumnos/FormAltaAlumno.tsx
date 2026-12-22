"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, Loader2, UserPlus } from "lucide-react";
import { CompartirAcceso } from "@/components/admin/CompartirAcceso";
import { crearAlumnoAction, type CrearAlumnoState } from "./actions";
import type { Admin } from "@/lib/admin-auth";

/**
 * Alta de una cuenta nueva y, si sale bien, el acceso listo para pasárselo por
 * WhatsApp por si el mail no llega. Con "Alumno de control" alcanza el nombre:
 * queda para el registro del profe, sin correo ni acceso (lib/alumnos-control.ts).
 *
 * En desktop vive en la columna derecha pegada al scroll, así que el alta no
 * cuesta abrir nada; abajo de `lg` va arriba de la lista pero plegada, para no
 * taparla. Llega abierta desde el atajo del Inicio (`#nuevo-alumno`).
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
  const [control, setControl] = useState(false);
  const pedidaPorUrl = useSyncExternalStore(suscribirHash, hashPideAlta, () => false);
  const [abiertaAMano, setAbiertaAMano] = useState<boolean | null>(null);
  const abierta = abiertaAMano ?? pedidaPorUrl;
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-4">
      <h2 className="text-lg font-bold text-ink">
        <span className="hidden items-center gap-2 lg:flex">
          <UserPlus className="h-5 w-5 text-blue-light" />
          Nuevo alumno
        </span>
        <button
          type="button"
          onClick={() => setAbiertaAMano(!abierta)}
          aria-expanded={abierta}
          className="flex w-full items-center gap-2 text-left lg:hidden"
        >
          <UserPlus className="h-5 w-5 text-blue-light" />
          Nuevo alumno
          <ChevronDown className={`ml-auto h-5 w-5 text-muted transition-transform ${abierta ? "rotate-180" : ""}`} />
        </button>
      </h2>

      <form action={action} className={`flex-col gap-3 lg:flex ${abierta ? "flex" : "hidden"}`}>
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
        {!control && (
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
        )}

        <label className="flex cursor-pointer items-start gap-3 rounded-md bg-surface-high px-4 py-3">
          <input
            type="checkbox"
            name="control"
            checked={control}
            onChange={(e) => setControl(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-blue-light"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-bold text-ink">Alumno de control</span>
            <span className="text-xs text-muted">
              Sin correo ni acceso a la app. Para llevar el registro de quien entrena en el presencial.
            </span>
          </span>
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
          {control ? "Crear alumno" : "Crear acceso"}
        </button>
      </form>

      {state?.ok === true && state.control && (
        <div className="flex flex-col gap-2 rounded-lg bg-surface-high p-4">
          <div className="flex items-center gap-2 text-ink">
            <CheckCircle2 className="h-5 w-5 text-blue-light" />
            <span className="font-bold">Alumno de control creado: {state.nombre}</span>
          </div>
          <p className="text-sm text-muted">
            Ya está en la lista y en Finanzas. No tiene acceso a la app ni se le manda nada.
          </p>
        </div>
      )}

      {state?.ok === true && !state.control && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
          <div className="flex items-center gap-2 text-ink">
            <CheckCircle2 className="h-5 w-5 text-blue-light" />
            <span className="font-bold">Cuenta creada para {state.nombre}</span>
          </div>
          <p className="text-sm text-muted">
            Le mandamos el acceso por mail. Si no le llega, pasáselo por WhatsApp. Lo vas a poder volver a ver en
            su ficha mientras no cambie la clave.
          </p>
          <CompartirAcceso nombre={state.nombre} email={state.email} password={state.password} />
        </div>
      )}
    </section>
  );
}

function suscribirHash(avisar: () => void) {
  window.addEventListener("hashchange", avisar);
  return () => window.removeEventListener("hashchange", avisar);
}

function hashPideAlta(): boolean {
  return window.location.hash === "#nuevo-alumno";
}
