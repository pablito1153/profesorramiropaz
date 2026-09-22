"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Copy, Loader2, Shield, ShieldPlus, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import {
  crearAdminAction,
  eliminarAdminAction,
  listarAdminsAction,
  type CrearAdminState,
} from "./actions";

type Admin = { id: string; nombre: string; email: string };

export function AdminsPanel({ currentAdminId }: { currentAdminId: string }) {
  const { confirm, dialog } = useConfirm();
  const [admins, setAdmins] = useState<Admin[] | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function recargar() {
    listarAdminsAction().then(setAdmins);
  }

  useEffect(() => {
    recargar();
  }, []);

  const [state, action, creando] = useActionState<CrearAdminState, FormData>(
    async (prevState, formData) => {
      const res = await crearAdminAction(prevState, formData);
      if (res?.ok) recargar();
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

  async function quitar(admin: Admin) {
    const ok = await confirm({
      title: "¿Quitar acceso de administrador?",
      description: `"${admin.nombre}" ya no va a poder entrar al panel. Si esa cuenta también es de un alumno, sigue funcionando como tal.`,
      confirmLabel: "Quitar acceso",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarAdminAction(admin.id);
      if (res?.ok) recargar();
      else setError(res?.error ?? "No se pudo quitar el acceso.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <ShieldPlus className="h-5 w-5 text-blue-light" />
          Nuevo administrador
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
              placeholder="rami@email.com"
              required
              className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
            />
          </label>

          {state?.ok === false && (
            <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {state.error}
            </div>
          )}

          <button
            type="submit"
            disabled={creando}
            className="flex items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
          >
            {creando ? <Loader2 className="h-5 w-5 animate-spin" /> : <ShieldPlus className="h-5 w-5" />}
            Crear acceso
          </button>
        </form>

        {state?.ok === true && (
          <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
            <div className="flex items-center gap-2 text-ink">
              <CheckCircle2 className="h-5 w-5 text-blue-light" />
              <span className="font-bold">Acceso creado para {state.nombre}</span>
            </div>
            <p className="text-sm text-muted">Pasale estos datos para que entre en /admin/login:</p>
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

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Shield className="h-5 w-5 text-blue-light" />
          Administradores
        </h2>

        {error && <p className="text-xs text-danger">{error}</p>}

        {!admins ? (
          <div className="flex items-center justify-center gap-3 p-8 text-muted">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando…
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {admins.map((a) => (
              <li
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-md bg-surface-high p-4"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ink">{a.nombre}</span>
                  <span className="text-xs text-muted">{a.email}</span>
                  {a.id === currentAdminId && (
                    <span className="rounded-full bg-surface px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">
                      Vos
                    </span>
                  )}
                </span>
                {a.id !== currentAdminId && (
                  <button
                    onClick={() => quitar(a)}
                    disabled={pending}
                    aria-label={`Quitar acceso a ${a.nombre}`}
                    className="-m-1.5 p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
