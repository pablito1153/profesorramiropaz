import type { Metadata } from "next";
import { Destacado, ListaLegal, PaginaLegal, SeccionLegal } from "@/components/PaginaLegal";

/**
 * A mano y a propósito: la fecha dice cuándo cambió el texto, así que sacarla
 * del reloj la volvería mentira (diría que el documento se actualizó en meses
 * en los que no se tocó). Subila cuando edites algo de esta página.
 */
const ULTIMA_ACTUALIZACION = "Agosto de 2026";

export const metadata: Metadata = {
  title: "Políticas de Privacidad · Profesor Ramiro Paz",
  description:
    "Cómo la app de entrenamientos y antropometrías de Ramiro Paz recopila, usa y protege los datos de sus usuarios.",
};

/** Vía de contacto para ejercer los derechos de la Ley 25.326 (acceso, rectificación y supresión). */
const MAIL_CONTACTO = "ramiropazzz26@gmail.com";

function MailContacto() {
  return (
    <a
      href={`mailto:${MAIL_CONTACTO}`}
      className="font-bold text-blue-light underline underline-offset-2 transition-colors hover:text-ink"
    >
      {MAIL_CONTACTO}
    </a>
  );
}

export default function PrivacidadPage() {
  return (
    <PaginaLegal
      titulo="Políticas de Privacidad"
      actualizado={ULTIMA_ACTUALIZACION}
      intro={
        <p>
          La presente Política de Privacidad establece los términos en los que la Aplicación de{" "}
          <strong className="font-bold text-ink">Ramiro Paz</strong>{" "}
          recopila, usa y protege la información que es
          proporcionada por sus usuarios. Estamos comprometidos con la seguridad de los datos de nuestros usuarios y
          operamos en cumplimiento de la{" "}
          <strong className="font-bold text-ink">
            Ley de Protección de Datos Personales N° 25.326 de la República Argentina
          </strong>
          .
        </p>
      }
    >
      <SeccionLegal numero={1} titulo="Información Recopilada">
        <p>Nuestra Aplicación podrá recoger la siguiente información personal:</p>
        <ListaLegal>
          <li>
            <strong className="font-bold text-ink">Datos de contacto e identificación:</strong> Nombre, apellido,
            dirección de correo electrónico, y fecha de nacimiento.
          </li>
          <li>
            <strong className="font-bold text-ink">Datos físicos y de salud:</strong> Peso, altura, historial de
            lesiones, y objetivos de entrenamiento.
          </li>
          <li>
            <strong className="font-bold text-ink">Datos antropométricos:</strong> Mediciones específicas registradas
            durante sus turnos (pliegues cutáneos, perímetros, diámetros óseos, porcentajes de masa corporal).
          </li>
          <li>
            <strong className="font-bold text-ink">Datos de uso:</strong> Historial de turnos reservados, rutinas
            completadas y frecuencia de uso de la app.
          </li>
        </ListaLegal>
      </SeccionLegal>

      <SeccionLegal numero={2} titulo="Uso de la Información Recopilada">
        <p>La información recopilada es empleada con los siguientes propósitos:</p>
        <ListaLegal>
          <li>
            Personalizar y adaptar los planes de entrenamiento a las necesidades y capacidades físicas del usuario.
          </li>
          <li>Gestionar el calendario de turnos para las evaluaciones antropométricas.</li>
          <li>Mantener un registro histórico de las mediciones corporales para visualizar la evolución del usuario.</li>
          <li>Mejorar nuestros servicios, la interfaz de la Aplicación y la atención al cliente.</li>
          <li>Enviar notificaciones relevantes (recordatorios de turnos, actualizaciones de rutina).</li>
        </ListaLegal>
      </SeccionLegal>

      <SeccionLegal numero={3} titulo="Protección y Seguridad de los Datos">
        <p>
          Nos comprometemos a cumplir con la obligación de mantener su información segura. Empleamos sistemas avanzados
          y los actualizamos constantemente para asegurarnos de que no exista ningún acceso no autorizado. Los datos de
          carácter sensible (como las mediciones antropométricas y antecedentes físicos) se procesan bajo estricta
          confidencialidad.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={4} titulo="Cesión de Datos a Terceros">
        <Destacado>
          <strong className="font-bold text-ink">Confidencialidad:</strong> En ningún caso venderemos, cederemos ni
          distribuiremos la información personal que es recopilada sin su consentimiento expreso, salvo que sea
          requerido por un juez con una orden judicial.
        </Destacado>
      </SeccionLegal>

      <SeccionLegal numero={5} titulo="Derechos del Titular de los Datos">
        <p>
          Como titular de los datos personales, y de acuerdo con la legislación argentina vigente, usted tiene la
          facultad de ejercer el <strong className="font-bold text-ink">derecho de acceso</strong> a los mismos en forma
          gratuita a intervalos no inferiores a seis meses. Asimismo, tiene derecho a solicitar la{" "}
          <strong className="font-bold text-ink">rectificación, actualización o supresión</strong> de sus datos
          personales incluidos en nuestra base de datos.
        </p>
        <p>
          Para ejercer estos derechos, puede comunicarse con nosotros en cualquier momento escribiendo a{" "}
          <MailContacto />.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={6} titulo="Retención de Datos">
        <p>
          Conservaremos su información personal mientras su cuenta esté activa o según sea necesario para
          proporcionarle los servicios.
        </p>
        <p>
          Puede solicitar en cualquier momento, escribiendo a <MailContacto />, que se elimine su cuenta y se supriman
          sus datos personales. Sus datos serán suprimidos de nuestros sistemas activos, salvo aquellos que debamos
          retener para cumplir con obligaciones legales o resolver disputas.
        </p>
      </SeccionLegal>

      <SeccionLegal numero={7} titulo="Cambios en esta Política">
        <p>
          Nos reservamos el derecho de cambiar o actualizar los términos de esta Política de Privacidad en cualquier
          momento. Si implementamos cambios sustanciales en la forma en que tratamos sus datos personales, le
          notificaremos a través de la Aplicación o por correo electrónico.
        </p>
      </SeccionLegal>
    </PaginaLegal>
  );
}
