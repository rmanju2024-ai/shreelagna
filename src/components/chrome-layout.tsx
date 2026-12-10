import { Suspense } from "react";
import { ChromeSync } from "@/components/chrome-sync";
import { InstallAppRoot } from "@/components/install-app";
import { MemberRouteWarmup } from "@/components/member-route-warmup";
import { NavigationFeedback } from "@/components/navigation-feedback";
import { PageResumeGuard } from "@/components/page-resume-guard";
import { SceneLayer } from "@/components/scene-layer";
import { HeaderSkeleton, SiteFooter, SiteHeader, pageFull, pageInner, readScene } from "@/components/site-chrome";
import { getAuth } from "@/lib/auth/session";

/**
 * Persistent page frame for /app and /browse.
 * Auth does not gate the page body — only the cookie scene wash waits (cheap).
 */
export async function ChromeLayout({ children }: { children: React.ReactNode }) {
  const scene = await readScene();
  return (
    <InstallAppRoot>
      <div className={`relative flex min-h-dvh w-full flex-col page-scene is-${scene}`}>
        <NavigationFeedback />
        <PageResumeGuard />
        <Suspense fallback={null}>
          <ChromeWarmup />
        </Suspense>
        <SceneLayer initial={scene} />
        <Suspense fallback={<HeaderSkeleton overlay={false} />}>
          <SiteHeader overlay={false} glass />
        </Suspense>
        <ChromeSync />
        <div className="page-scene-body">{children}</div>
        <Suspense fallback={null}>
          <SiteFooter glass />
        </Suspense>
      </div>
    </InstallAppRoot>
  );
}

async function ChromeWarmup() {
  const { user } = await getAuth();
  return <MemberRouteWarmup enabled={Boolean(user)} />;
}

/** Page body only; the frame comes from ChromeLayout. */
export function InnerShell({
  children,
  bleed = false,
  full = false,
}: {
  children: React.ReactNode;
  bleed?: boolean;
  full?: boolean;
}) {
  return (
    <main
      className={
        bleed
          ? "app-main is-bleed relative z-10 flex w-full flex-1 flex-col"
          : full
            ? `${pageFull} app-main relative z-10 flex w-full flex-1 flex-col py-5`
            : `${pageInner} app-main relative z-10 flex w-full flex-1 flex-col py-8 sm:py-12`
      }
    >
      {children}
    </main>
  );
}
