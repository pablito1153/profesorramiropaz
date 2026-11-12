"use client";

import { useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Mail } from "lucide-react";
import { CompartirAcceso } from "@/components/admin/CompartirAcceso";
import { obtenerAccesoAlumnoAction, reenviarAccesoPorMailAction, type AccesoAlumnoState } from "../actions";

/**
 * Para cuando el alumno pide que le reenvíen el acceso. La clave temporal se
 * pide recién al tocar "Ver acceso" (no viaja con la ficha) y sólo existe
 * mientras el alumno no haya elegido la suya.
 */
export function AccesoAlumno({ alumnoId }: { alumnoId: string }) {
  const [acceso, setAcceso] = useState<AccesoAlumnoState | null>(null);
  const [mail, setMail] = useState<{ ok: true } | { ok: false; error: string } | null>(null);
  const [cargando, startCarga] = useTransition();
  const [enviando, startEnvio] = useTransition();

  function ver() {
    setMail(null);
    startCarga(async () => setAcceso(await obtenerAccesoAlumnoAction(alumnoId)));
  }

  function reenviarPorMail() {
    setMail(null);
    startEnvio(async () => setMail((await reenviarAccesoPorMailAction(alumnoId)) ?? null));
  }

  return (
    <div className="flex flex-col gap-3 border-t border-surface-high pt-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">Acceso a la app</span>

      {acceso === null && (
        <button
          type="button"
          onClick={ver}
          disabled={cargando}
          className="flex w-fit items-center justify-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
        >
          {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Ver acceso para reenviar
        </button>
      )}

      {acceso?.ok === false && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {acceso.error}
        </div>
      )}

      {acceso?.ok === true && acceso.password === null && (
        <p className="rounded-lg bg-surface-high p-3 text-sm text-body">
          {acceso.nombre} ya eligió su propia clave, así que la temporal dejó de servir y no se puede reenviar. Si no
          se la acuerda, que entre con <span className="font-bold text-ink">“¿Olvidaste tu contraseña?”</span> en el
          login: le llega un mail para crear una nueva.
        </p>
      )}

      {acceso?.ok === true && acceso.password !== null && (
        <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
          <p className="text-sm text-muted">
            Todavía no cambió la clave temporal. Pasásela por WhatsApp o reenviale el mail de bienvenida.
          </p>
          <CompartirAcceso nombre={acceso.nombre} email={acceso.email} password={acceso.password} />
          <button
            type="button"
            onClick={reenviarPorMail}
            disabled={enviando}
            className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2.5 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            Reenviar por mail
          </button>
          {mail?.ok === true && (
            <span className="flex items-center gap-2 text-xs font-bold text-blue-light">
              <CheckCircle2 className="h-4 w-4" />
              Mail enviado a {acceso.email}.
            </span>
          )}
          {mail?.ok === false && (
            <span className="flex items-center gap-2 text-xs font-bold text-danger">
              <AlertCircle className="h-4 w-4" />
              {mail.error}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
