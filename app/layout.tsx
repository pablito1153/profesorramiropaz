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

export const metadata: Metadata = {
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
