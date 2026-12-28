import type { Metadata, Viewport } from "next";
import { Archivo, Bebas_Neue, Inter } from "next/font/google";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { BackButton } from "@/components/BackButton";
import { FondoApp } from "@/components/FondoApp";
import { LinkReportar } from "@/components/LinkReportar";
import { PageTransitionLoader } from "@/components/PageTransitionLoader";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { anioActual } from "@/lib/fecha";
import { VERSION_APP } from "@/lib/version";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  weight: "400",
  subsets: ["latin"],
});

// La letra del área del alumno (ver `data-area-alumno` en globals.css). El eje
// de ancho deja usar una sola familia: angosta en títulos, normal en el texto.
const archivo = Archivo({
  variable: "--font-archivo",
  axes: ["wdth"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  preload: false,
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// En Vercel, VERCEL_PROJECT_PRODUCTION_URL siempre apunta al dominio de
// producción (el custom domain si hay uno atado); sin eso (local, u otro
// host), cae a localhost. Sin esto, las imágenes OG/Twitter resuelven mal
// en producción (Next las arma relativas a metadataBase).
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // Cada sección pone su propio `title` y el template le antepone la marca,
  // así la pestaña dice de qué pantalla es ("Ramiro Paz | Entrenamientos") en
  // vez de repetir lo mismo en todas. `default` es obligatorio cuando hay
  // template, y es lo que ven las rutas que no definen ninguno.
  title: {
    default: "Ramiro Paz",
    template: "Ramiro Paz | %s",
  },
  description:
    "Profesor de educación física y antropometrista. Antropometrías, rutinas de entrenamiento y seguimiento de tu progreso.",
  appleWebApp: {
    capable: true,
    title: "RP Entrena",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  themeColor: "#c91725",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${bebasNeue.variable} ${archivo.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <FondoApp />
        <PageTransitionLoader />
        <ServiceWorkerRegister />
        {children}
        {/* El botón de volver y el footer son dos elementos separados pero
            comparten fondo y borde: juntos forman la banda que cierra la
            página. El fondo es el mismo del navegador lateral del panel, que
            no puede pasar de su contenedor — sin esta banda se ve el fondo de
            puntos abajo del navegador y parece que se corta.

            El botón trae su propio `mt-auto`, así que es lo que empuja este
            bloque final abajo de todo cuando el contenido no llena la
            pantalla. */}
        <BackButton />
        <footer
          data-site-footer
          className="border-t border-surface-high bg-surface/60 px-4 py-5 text-xs text-muted"
        >
          {/* Grilla de tres columnas iguales, no `justify-between`: con
              `justify-between` el grupo del medio queda centrado ENTRE los
              costados, y como el copyright es más largo que los créditos, se
              corre a la derecha y deja de alinear con el botón de volver, que
              sí está centrado en la pantalla. Con `grid-cols-3` la columna del
              medio cae en el centro real. */}
          <div className="flex flex-col items-center gap-3 text-center sm:grid sm:grid-cols-3 sm:items-center sm:gap-4 sm:text-left">
            <p>
              © {anioActual()} Ramiro Paz. Todos los derechos reservados.
              <span className="whitespace-nowrap text-muted/70"> · Versión {VERSION_APP}</span>
            </p>
            <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 sm:justify-self-center">
              <Link
                href="/terminos"
                className="underline underline-offset-2 transition-colors hover:text-blue-light"
              >
                Términos y condiciones
              </Link>
              <Link
                href="/privacidad"
                className="underline underline-offset-2 transition-colors hover:text-blue-light"
              >
                Políticas de privacidad
              </Link>
              <LinkReportar />
            </nav>
            <p className="sm:justify-self-end">
              Desarrollado por{" "}
              <a
                href="https://www.trioni.net"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-muted underline underline-offset-2 transition-colors hover:text-blue-light"
              >
                Trioni
              </a>
            </p>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
