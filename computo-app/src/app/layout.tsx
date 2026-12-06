import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "./globals.css";
import { CalculadoraFlotante } from "@/components/CalculadoraFlotante";
import { AvisoCuentaBloqueada } from "@/components/acceso/AvisoCuentaBloqueada";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const BASE_URL = "https://computo.delamatriz.com";

export const metadata: Metadata = {
  title: "CÓMPUTO+ — Presupuestación de Obra Premium",
  description: "Presupuestación de obras para arquitectos uruguayos. Capítulos, rubros, APU y leyes sociales. Del cómputo al presupuesto en minutos.",
  metadataBase: new URL(BASE_URL),
  icons: {
    icon: "/favicon.ico",
  },
  openGraph: {
    title: "CÓMPUTO+",
    description: "Presupuestación de obras para arquitectos uruguayos. Capítulos, rubros, APU y leyes sociales. Del cómputo al presupuesto en minutos.",
    url: BASE_URL,
    siteName: "CÓMPUTO+",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "CÓMPUTO+ — Presupuestación de obra premium · Uruguay",
      },
    ],
    type: "website",
    locale: "es_UY",
  },
  twitter: {
    card: "summary_large_image",
    title: "CÓMPUTO+",
    description: "Presupuestación de obras para arquitectos uruguayos. Capítulos, rubros, APU y leyes sociales. Del cómputo al presupuesto en minutos.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${dmSans.variable} h-full`}>
      <body className="h-full font-sans antialiased bg-bg-base text-text-primary">
        {children}
        <CalculadoraFlotante />
        <AvisoCuentaBloqueada />
      </body>
    </html>
  );
}
