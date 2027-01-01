import { Montserrat } from "next/font/google";
import "./globals.css";
import { HeroUIProvider } from "@heroui/system";
import { AppToastProvider } from "@/components/AppToastProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import { ACCOUNT_BOOT_SCRIPT } from "@/utils/cachedAccount";
import { ProductsProvider } from "@/contexts/ProductsContext";
import { Metadata, Viewport } from "next";
import { metadataConfig, viewportConfig } from "./metadata";
import Script from "next/script";
import { ServiceWorkerRegistration } from "@/components/pwa/ServiceWorkerRegistration";
import { PushSubscriptionSync } from "@/components/pwa/PushSubscriptionSync";
import { PushCampaignClickTracker } from "@/components/pwa/PushCampaignClickTracker";
import { Suspense } from "react";
import { PromoCodeDetector } from "@/components/promo/PromoCodeDetector";
import { LayoutShell } from "@/components/LayoutShell";
import { BusinessSettingsSync } from "@/components/BusinessSettingsSync";

const montserrat = Montserrat({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-montserrat',
  display: 'swap',
});

export const metadata: Metadata = metadataConfig;
export const viewport: Viewport = viewportConfig;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ACCOUNT_BOOT_SCRIPT }} />
        <meta name="apple-mobile-web-app-title" content="Domi Burguer" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="format-detection" content="telephone=no" />
        {/* El icono de Android (icons/icon-512x512-maskable) a 180 px. iOS usa este y no los del
            manifest; va sin transparencia porque iOS pinta de negro lo transparente. */}
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
      </head>
      <body className={montserrat.variable}>
        <AuthProvider>
          <BusinessSettingsSync />
          <PushSubscriptionSync />
          <PushCampaignClickTracker />
          <ProductsProvider>
          <HeroUIProvider>
            <AppToastProvider />
            <Suspense fallback={null}>
              <PromoCodeDetector />
            </Suspense>
            <LayoutShell>{children}</LayoutShell>
          </HeroUIProvider>
          </ProductsProvider>
        </AuthProvider>
        <Script
          defer
          src="https://umami.toxolinko.site/script.js"
          data-website-id="6449fca5-1454-49e0-8bdc-33fba01bcda4"
          strategy="afterInteractive"
        />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
