import { FotoDiagonal } from "@/components/FotoPerfil";
import { InterruptorFotosCompartidas } from "@/components/progreso/InterruptorFotosCompartidas";
import { DatosPerfil, PortadaPerfil, SeccionPerfil } from "@/components/ritmo/Perfil";
import { TarjetaRami } from "@/components/ritmo/Sesion";
import { fechaCorta } from "@/lib/fecha";
import { inicioDeSemana } from "@/lib/resumen-semanal";
import { ALUMNO_DEMO, META_DEMO, hoyDemo, mover } from "../datos";

/** El perfil resumido: el real suma contraseña, cuestionario, ayuda y novedades. */
export default function PerfilDemo() {
  const inicio = mover(inicioDeSemana(hoyDemo()), -7);
  return (
    <>
      <PortadaPerfil
        nombre={ALUMNO_DEMO.nombre}
        email={ALUMNO_DEMO.email}
        foto={<FotoDiagonal url={ALUMNO_DEMO.fotoUrl} nombre={ALUMNO_DEMO.nombre} />}
      />
      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <SeccionPerfil titulo="Tu plan" destacada>
          <DatosPerfil
            datos={[
              { etiqueta: "Nombre", valor: ALUMNO_DEMO.nombre },
              { etiqueta: "Mail", valor: ALUMNO_DEMO.email },
              { etiqueta: "Período", valor: `${fechaCorta(inicio)} al ${fechaCorta(mover(inicio, 27))}` },
              { etiqueta: "Semana actual", valor: "2 de 4" },
              { etiqueta: "Entrenamientos por semana", valor: String(META_DEMO) },
            ]}
          />
        </SeccionPerfil>
        <div className="flex flex-col gap-8">
          <TarjetaRami titulo="Para este período">
            Vamos por la segunda semana. Priorizá la técnica y anotá los kilos así vemos el progreso.
          </TarjetaRami>
          <SeccionPerfil titulo="Privacidad">
            <InterruptorFotosCompartidas compartidasInicial />
          </SeccionPerfil>
        </div>
      </div>
    </>
  );
}
