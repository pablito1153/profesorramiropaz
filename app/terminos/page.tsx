import type { Metadata } from "next";
import { Destacado, ListaLegal, PaginaLegal, SeccionLegal } from "@/components/PaginaLegal";

/**
 * A mano y a propósito: la fecha dice cuándo cambió el texto, así que sacarla
 * del reloj la volvería mentira (diría que el documento se actualizó en meses
 * en los que no se tocó). Subila cuando edites algo de esta página.
 */
const ULTIMA_ACTUALIZACION = "Diciembre de 2026";

export const metadata: Metadata = {
  title: "Términos y Condiciones",
  description:
    "Términos y condiciones de uso de la app de entrenamientos y turnos de antropometría de Ramiro Paz.",
};

export default function TerminosPage() {
  return (
    <PaginaLegal
      titulo="Términos y Condiciones de Uso"
      actualizado={ULTIMA_ACTUALIZACION}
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
          <li>Evaluaciones de antropometría, con turnos coordinados directamente con el profesor.</li>
          <li>Seguimiento de métricas corporales y evolución del usuario.</li>
        </ListaLegal>
      </SeccionLegal>

      <SeccionLegal numero={2} titulo="Alta y Seguridad de la Cuenta">
        <p>
          El acceso a la Aplicación es por invitación: no hay registro abierto. La cuenta la crea el profesor con la
          dirección de correo electrónico que el propio usuario le proporciona, y las credenciales de acceso se envían a
          esa dirección.
        </p>
        <p>
          Usted es responsable de mantener la confidencialidad de sus credenciales y de todas las actividades que
          ocurran bajo su cuenta. La información que proporcione debe ser exacta, actual y completa.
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

      <SeccionLegal numero={4} titulo="Turnos de Antropometría">
        <p>
          Los turnos de antropometría los coordina el profesor por mensaje privado, según su disponibilidad. Para
          cambiar o cancelar un turno, avisale por el mismo medio con al menos 24 horas de antelación.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={5} titulo="Propiedad Intelectual">
        <p>
          Todo el contenido de la Aplicación (textos, gráficos, logotipos, código fuente y diseño) es propiedad
          exclusiva de Ramiro Paz y/o sus licenciantes. Queda estrictamente prohibida su reproducción, distribución o
          modificación sin autorización expresa.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={6} titulo="Ley Aplicable y Jurisdicción">
        <p>
          Estos Términos y Condiciones se regirán e interpretarán de acuerdo con las leyes de la República Argentina.
          Cualquier disputa que surja en relación con el uso de la Aplicación será sometida a la jurisdicción de los
          tribunales ordinarios competentes de la Provincia de Córdoba, Argentina.
        </p>
      </SeccionLegal>
    </PaginaLegal>
  );
}
