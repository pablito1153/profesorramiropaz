import type { Metadata } from "next";
import { Destacado, ListaLegal, PaginaLegal, SeccionLegal } from "@/components/PaginaLegal";
import { mesYAnioActual } from "@/lib/fecha";

export const metadata: Metadata = {
  title: "Términos y Condiciones · Profesor Ramiro Paz",
  description:
    "Términos y condiciones de uso de la app de entrenamientos y turnos de antropometría de Ramiro Paz.",
};

export default function TerminosPage() {
  return (
    <PaginaLegal
      titulo="Términos y Condiciones de Uso"
      actualizado={mesYAnioActual()}
      intro={
        <p>
          Bienvenido/a a la aplicación de entrenamientos y gestión de turnos de antropometría de{" "}
          <strong className="font-bold text-ink">Ramiro Paz</strong>{" "}
          (en adelante, &ldquo;la Aplicación&rdquo;). Al
          descargar, acceder o utilizar la Aplicación, usted acepta estar sujeto a estos Términos y Condiciones. Si no
          está de acuerdo con alguno de los términos, le solicitamos que no utilice el servicio.
        </p>
      }
    >
      <SeccionLegal numero={1} titulo="Descripción del Servicio">
        <p>La Aplicación proporciona a los usuarios las siguientes funcionalidades principales:</p>
        <ListaLegal>
          <li>Acceso a planes y rutinas de entrenamiento físico diseñados por profesionales.</li>
          <li>
            Un sistema de turnero (reserva, modificación y cancelación de citas) para evaluaciones de antropometría.
          </li>
          <li>Seguimiento de métricas corporales y evolución del usuario.</li>
        </ListaLegal>
      </SeccionLegal>

      <SeccionLegal numero={2} titulo="Registro y Seguridad de la Cuenta">
        <p>
          Para acceder a la totalidad de las funciones, el usuario deberá registrarse creando una cuenta. Usted es
          responsable de mantener la confidencialidad de sus credenciales de acceso y de todas las actividades que
          ocurran bajo su cuenta. La información proporcionada debe ser exacta, actual y completa.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={3} titulo="Salud y Exención de Responsabilidad Médica">
        <Destacado>
          <strong className="font-bold text-ink">IMPORTANTE:</strong> La Aplicación y los planes de entrenamiento
          proporcionados tienen un propósito exclusivamente deportivo y de acondicionamiento físico.{" "}
          <strong className="font-bold text-ink">No constituyen consejo, diagnóstico ni tratamiento médico.</strong>
        </Destacado>
        <p>
          Recomendamos encarecidamente consultar a un médico antes de iniciar cualquier programa de entrenamiento,
          especialmente si padece condiciones preexistentes. El uso de la Aplicación es bajo su propio riesgo, y ni
          Ramiro Paz ni los desarrolladores de la Aplicación serán responsables por lesiones o daños a la salud
          derivados de la ejecución de los ejercicios.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={4} titulo="Reserva y Cancelación de Turnos">
        <p>
          El módulo de turnero para antropometrías está sujeto a la disponibilidad del profesional. Las cancelaciones o
          reprogramaciones deberán realizarse con al menos 24 horas de antelación. En caso de ausencias reiteradas sin
          aviso, la administración se reserva el derecho de suspender la capacidad de reserva de la cuenta infractora.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={5} titulo="Pagos y Suscripciones">
        <p>
          En caso de que la Aplicación ofrezca servicios premium (suscripciones de entrenamiento o pago de consultas
          antropométricas), los precios estarán expresados en la moneda local y los pagos se procesarán a través de
          pasarelas seguras. No se realizarán reembolsos por períodos de suscripción ya iniciados o turnos no asistidos
          sin la cancelación previa estipulada.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={6} titulo="Propiedad Intelectual">
        <p>
          Todo el contenido de la Aplicación (textos, gráficos, logotipos, código fuente y diseño) es propiedad
          exclusiva de Ramiro Paz y/o sus licenciantes. Queda estrictamente prohibida su reproducción, distribución o
          modificación sin autorización expresa.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={7} titulo="Ley Aplicable y Jurisdicción">
        <p>
          Estos Términos y Condiciones se regirán e interpretarán de acuerdo con las leyes de la República Argentina.
          Cualquier disputa que surja en relación con el uso de la Aplicación será sometida a la jurisdicción de los
          tribunales ordinarios competentes de la Provincia de Córdoba, Argentina.
        </p>
      </SeccionLegal>
    </PaginaLegal>
  );
}
