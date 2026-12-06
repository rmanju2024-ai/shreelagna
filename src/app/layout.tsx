import type { Metadata, Viewport } from "next";
import { Geist, Playfair_Display, Source_Serif_4 } from "next/font/google";
import { ChromeLayout } from "@/components/chrome-layout";
import { OpeningSplash } from "@/components/opening-splash";
import { WebVitals } from "@/components/web-vitals";
import { Butterflies } from "@/components/butterflies";
import { SITE_BRAND, SITE_TAGLINE } from "@/lib/brand";
import "./globals.css";
import "./theme-genz.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-british",
  subsets: ["latin"],
  display: "block",
});

export const metadata: Metadata = {
  title: {
    default: SITE_BRAND,
    template: `%s · ${SITE_BRAND}`,
  },
  description:
    SITE_TAGLINE,
  applicationName: "Marriage Connect.in",
  icons: { apple: { url: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" } },
  appleWebApp: {
    capable: true,
    title: "Marriage Connect.in",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fffaf2",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${sourceSerif.variable} ${playfair.variable} h-full antialiased`}
    >
      <head>
        {/* iOS home-screen open: cream splash before the HTML OpeningSplash. */}
        <link rel="apple-touch-startup-image" href="/pwa/splash" />
        <link
          rel="apple-touch-startup-image"
          href="/pwa/splash"
          media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/pwa/splash"
          media="(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)"
        />
        <link
          rel="apple-touch-startup-image"
          href="/pwa/splash"
          media="(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)"
        />
      </head>
      <body className="min-h-dvh w-full overflow-x-clip">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var s=matchMedia('(display-mode: standalone)').matches||navigator.standalone;if(s&&sessionStorage.getItem('sl-opened')!=='1')document.documentElement.dataset.opening='1'}catch(e){}",
          }}
        />
        <OpeningSplash />
        <ChromeLayout>{children}</ChromeLayout>
        <Butterflies />
        <WebVitals />
      </body>
    </html>
  );
}
