"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Smartphone } from "lucide-react";
import { CompartirAcceso } from "@/components/admin/CompartirAcceso";
import type { ResultadoAccesoPaciente } from "@/lib/acceso-paciente";
import type { ClienteAntropometria } from "@/lib/turnos";
import { darAccesoPacienteAction } from "./actions";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, CAMPO, TituloHoja } from "./piezas";

/** En la ficha del paciente: crearle el acceso, o ir a su cuenta si ya la tiene. */
export function BotonAccesoPaciente({ cliente, onAbrir }: { cliente: ClienteAntropometria; onAbrir: () => void }) {
  const clase =
    "inline-flex items-center gap-1.5 rounded-full border border-blue-light/60 px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:bg-blue hover:text-ink";
  if (cliente.alumnoId) {
    return (
      <Link href={`/admin/entrenamientos/alumnos/${cliente.alumnoId}`} prefetch={false} className={clase}>
        <CheckCircle2 className="h-3.5 w-3.5" />
        Ver su cuenta
      </Link>
    );
  }
  return (
    <button type="button" onClick={onAbrir} className={clase}>
      <Smartphone className="h-3.5 w-3.5" />
      Dar acceso a la app
    </button>
  );
}

/** Pide sólo el mail; al crearla muestra la clave para pasarla por WhatsApp, como el alta de un alumno. */
export function HojaAccesoPaciente({ cliente, onCreado }: { cliente: ClienteAntropometria; onCreado: () => void }) {
  const [email, setEmail] = useState(cliente.email ?? "");
  const [creando, setCreando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoAccesoPaciente | null>(null);

  async function crear(confirmado: boolean) {
    setCreando(true);
    const r = await darAccesoPacienteAction(cliente.id, email, confirmado).catch(
      (): ResultadoAccesoPaciente => ({ ok: false, error: "No se pudo crear el acceso. Probá de nuevo." }),
    );
    setCreando(false);
    setResultado(r);
    if (r.ok) onCreado();
  }

  if (resultado?.ok) {
    return (
      <div className="flex flex-col gap-3.5">
        <TituloHoja
          titulo={resultado.nueva ? "Acceso creado" : "Cuenta vinculada"}
          detalle={
            resultado.nueva
              ? "Le mandamos un mail con la clave. Por las dudas, pasásela también por WhatsApp."
              : `${resultado.nombre} entra con la cuenta de siempre y ya ve sus antropometrías en Historial.`
          }
        />
        {resultado.nueva && (
          <CompartirAcceso nombre={resultado.nombre} email={resultado.email} password={resultado.password} />
        )}
      </div>
    );
  }

  const yaEsAlumno = resultado && "yaEsAlumno" in resultado ? resultado.yaEsAlumno : null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void crear(false);
      }}
      className="flex flex-col gap-3.5"
    >
      <TituloHoja
        titulo={`Acceso para ${cliente.nombre}`}
        detalle="Pasa a ser un alumno más: va a ver su entrenamiento, nutrición y todas sus antropometrías. Después asignale el período desde su ficha."
      />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-ink">Mail</span>
        <input
          type="email"
          required
          autoComplete="off"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setResultado(null);
          }}
          placeholder="nombre@mail.com"
          className={CAMPO}
        />
      </label>
      {resultado && "error" in resultado && (
        <p role="alert" className="text-sm font-bold text-danger">
          {resultado.error}
        </p>
      )}
      {yaEsAlumno ? (
        <div role="alert" className="flex flex-col gap-3 rounded-lg bg-surface p-4">
          <p className="text-sm text-body">
            Ese mail ya es de <span className="font-bold text-ink">{yaEsAlumno}</span>. Si es la misma persona, va a ver
            estas antropometrías en su cuenta.
          </p>
          <button type="button" disabled={creando} onClick={() => void crear(true)} className={BOTON_SECUNDARIO}>
            {creando && <Loader2 className="h-4 w-4 animate-spin" />}
            Es la misma persona, vincular
          </button>
        </div>
      ) : (
        <button type="submit" disabled={creando || !email.trim()} className={BOTON_PRIMARIO}>
          {creando && <Loader2 className="h-4 w-4 animate-spin" />}
          Crear acceso
        </button>
      )}
    </form>
  );
}
