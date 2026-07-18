"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { CambiarPassword } from "../CambiarPassword";

type Estado = "verificando" | "lista" | "error";

/**
 * El link de recuperación de Supabase (template default, sin SMTP propio
 * no se puede personalizar) entrega la sesión como fragmento de URL
 * (#access_token=...&refresh_token=...), que nunca llega al servidor —
 * por eso esta página no está protegida por proxy.ts (ver ahí) y arma la
 * sesión acá, del lado del cliente, antes de mostrar el formulario.
 */
export function RecuperarSesion() {
  const [estado, setEstado] = useState<Estado>("verificando");
  const router = useRouter();

  useEffect(() => {
    async function verificar() {
      const supabase = createClient();
      if (!supabase) {
        setEstado("error");
        return;
      }

      const hash = new URLSearchParams(window.location.hash.slice(1));
      const access_token = hash.get("access_token");
      const refresh_token = hash.get("refresh_token");

      if (access_token && refresh_token) {
        const { error } = await supabase.auth.setSession({ access_token, refresh_token });
        // Sacar los tokens de la URL: no dejarlos visibles ni copiables.
        window.history.replaceState(null, "", window.location.pathname);
        setEstado(error ? "error" : "lista");
        return;
      }

      // Sin fragmento: puede ser que ya haya sesión (el alumno navegó
      // acá directo estando logueado) o que el link no sea válido.
      const { data } = await supabase.auth.getUser();
      setEstado(data.user ? "lista" : "error");
    }

    verificar();
  }, []);

  useEffect(() => {
    if (estado === "error") router.replace("/login?error=link-invalido");
  }, [estado, router]);

  if (estado === "verificando") {
    return (
      <div className="flex items-center justify-center gap-3 py-16 text-muted">
        <Loader2 className="h-6 w-6 animate-spin text-blue-light" />
        Verificando tu acceso…
      </div>
    );
  }

  if (estado === "error") return null; // se está redirigiendo a /login

  return <CambiarPassword abiertoPorDefecto />;
}
