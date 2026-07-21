import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { BackButton } from "@/components/BackButton";
import { DotBackground } from "@/components/DotBackground";
import { PageTransitionLoader } from "@/components/PageTransitionLoader";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  weight: "400",
  subsets: ["latin"],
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
  title: "Profesor Ramiro Paz",
  description:
    "Profesor de educación física y antropometrista. Antropometrías, rutinas de entrenamiento y seguimiento de tu progreso.",
  appleWebApp: {
    capable: true,
    title: "Entrenamientos",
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
      className={`${bebasNeue.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DotBackground />
        <PageTransitionLoader />
        <ServiceWorkerRegister />
        {children}
        <footer className="flex flex-col items-center gap-4 py-6 text-center text-xs text-muted">
          <BackButton />
          <p>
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
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
