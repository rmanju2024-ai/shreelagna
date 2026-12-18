import type { Metadata, Viewport } from "next";
import { Geist, Playfair_Display, Source_Serif_4 } from "next/font/google";
import { ChromeLayout } from "@/components/chrome-layout";
import { OpeningSplash } from "@/components/opening-splash";
import { WebVitals } from "@/components/web-vitals";
import { DeployRefresh } from "@/components/deploy-refresh";
import { SITE_BRAND, SITE_TAGLINE } from "@/lib/brand";
import "./globals.css";
import "./theme-genz.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
  preload: true,
});

const sourceSerif = Source_Serif_4({
  variable: "--font-source-serif",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "600"],
  preload: true,
});

const playfair = Playfair_Display({
  variable: "--font-british",
  subsets: ["latin"],
  display: "swap",
  weight: ["600", "700"],
  // Display face is secondary — avoid competing with body font preload.
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: SITE_BRAND,
    template: `%s · ${SITE_BRAND}`,
  },
  description:
    SITE_TAGLINE,
  applicationName: "Marriage Connect.in",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon", type: "image/png", sizes: "32x32" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: { url: "/pwa-icon-192.png", sizes: "192x192", type: "image/png" },
  },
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
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var c=window.Capacitor;if(/;\\s*wv\\)/.test(navigator.userAgent)||(c&&c.isNativePlatform&&c.isNativePlatform())){document.documentElement.dataset.nativeApp='1'}}catch(e){}",
          }}
        />
        {/* Pin the phone dock to the footer before the full theme CSS arrives. */}
        <style
          dangerouslySetInnerHTML={{
            __html:
              ":root{--mobile-dock-clear:calc(4.65rem + env(safe-area-inset-bottom,0px));--app-status:0px}@media(max-width:820px){.site-topbar{display:contents}.site-topbar>.site-topbar-brand{position:sticky;top:0;z-index:50;width:100%;padding-top:env(safe-area-inset-top,0px);background:linear-gradient(180deg,#fffaf2,#f6ead6)}html[data-native-app] .site-topbar>.site-topbar-brand{background:linear-gradient(180deg,transparent 0 2.75rem,#fffaf2 2.75rem,#f6ead6)!important}.site-nav,.site-topbar>.site-nav,.page-scene>.site-nav,body>.site-nav{position:fixed!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;width:100%!important;z-index:9990!important;padding:0 .4rem max(.55rem,env(safe-area-inset-bottom,0px))}.site-nav-row{display:flex;justify-content:space-between;gap:0;padding:.3rem .2rem;border-radius:1.4rem;border:1px solid rgb(212 168 90 / 45%);background:linear-gradient(180deg,#fffdf8,#f3e4cc)}}",
          }}
        />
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
              "try{var c=window.Capacitor;var native=/;\\s*wv\\)/.test(navigator.userAgent)||(c&&c.isNativePlatform&&c.isNativePlatform());if(native)document.documentElement.dataset.nativeApp='1';var s=!native&&(matchMedia('(display-mode: standalone)').matches||navigator.standalone);if(s&&sessionStorage.getItem('sl-opened')!=='1')document.documentElement.dataset.opening='1'}catch(e){}",
          }}
        />
        <OpeningSplash />
        <ChromeLayout>{children}</ChromeLayout>
        <WebVitals />
        <DeployRefresh />
      </body>
    </html>
  );
}
