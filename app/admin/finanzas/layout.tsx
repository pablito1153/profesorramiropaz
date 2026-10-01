import { Suspense } from "react";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { BarraFinanzas, BotonRegistrar } from "./BarraFinanzas";

/**
 * Marco de toda la sección: mismo ancho, encabezado, botón de alta, pestañas y
 * selector de mes en las cinco pantallas. Antes cada página armaba el suyo con
 * un ancho distinto, y al cambiar de pestaña el título, el margen izquierdo y
 * el botón se movían. Cada página sólo dibuja su contenido.
 */
export default function FinanzasLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8 sm:py-12">
      <EncabezadoAdmin titulo="Finanzas" acciones={<BotonRegistrar />} />
      {/* `useSearchParams` pide Suspense; el hueco reserva el alto de la barra para que nada salte. */}
      <Suspense fallback={<div aria-hidden="true" className="h-24" />}>
        <BarraFinanzas />
      </Suspense>
      {children}
    </main>
  );
}
