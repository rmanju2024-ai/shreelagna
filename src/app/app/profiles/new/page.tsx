import { InnerShell as PageShell } from "@/components/chrome-layout";
import { ensureAppUser, getAuth } from "@/lib/auth/session";
import { canAddProfile } from "@/lib/profile/caps";
import { isAdminRole, isStaffRole } from "@/lib/desk/access";
import { parkHouseProfiles } from "@/lib/profile/house-account";
import { listOwnProfiles } from "@/lib/profile/own-profile";
import { loadFaithCatalog, loadFormLists } from "@/lib/profile/load-form-lists";
import { redirect } from "next/navigation";
import { FirstProfileGate, firstProfileFrom } from "@/components/home/first-profile-gate";
import { ProfileForm } from "../profile-form";
import type { ProfileFormValues } from "../profile-form-types";

export default async function NewProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; from?: string; draft?: string; step?: string; saved?: string }>;
}) {
  const { error, from, draft, step, saved } = await searchParams;
  const { supabase, user } = await getAuth();
  if (!supabase || !user) redirect("/login?next=/app/profiles/new");
  const me = await ensureAppUser(supabase, user);
  if (!me) redirect("/login?error=account");

  const house = isStaffRole(me.role);
  if (house) await parkHouseProfiles(supabase, me.id, me.role);
  const listed = await listOwnProfiles(supabase, me.id);
  if (house) {
    /* Desk logins stay on this notice. Existing profiles are hidden, not opened. */
  }
  const draftRow = draft ? listed.find((row) => row.id === draft) : undefined;
  if (!draftRow && !canAddProfile(listed.length)) {
    redirect(listed[0]?.id ? `/app/profiles/${listed[0].id}` : "/");
  }
  let draftValues: Record<string, unknown> | undefined;
  if (draftRow) {
    const { data } = await supabase.from("profiles").select("*").eq("id", draftRow.id).maybeSingle();
    draftValues = (data as Record<string, unknown> | null) ?? undefined;
  }

  const [{ religions, communities }, lists] = await Promise.all([loadFaithCatalog(), loadFormLists()]);

  return (
    <PageShell>
      <div className="profile-create-shell atelier grid items-start gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
        <aside className="profile-create-intro relative overflow-hidden rounded-[1.8rem] border border-[var(--gold)]/35 shadow-[0_28px_50px_rgba(47,22,14,0.18)] lg:sticky lg:top-32">
          <h1 className="visually-hidden">Register a profile</h1>
          <div className="profile-create-stage">
            <div className="home-split-mark" aria-hidden>
              <svg viewBox="0 0 72 68">
                <path d="M36 60 C22 52 6 40 4 24 3 13 11 5 20 5 26 5 31 9 36 16" fill="#a02030" />
                <path d="M36 60 C50 52 66 40 68 24 69 13 61 5 52 5 46 5 41 9 36 16" fill="#e8b23a" />
              </svg>
            </div>
          </div>
        </aside>
        <div>
          {house ? (
            <section className="house-hold" aria-label="Desk logins do not create a profile">
              <p className="house-hold-kicker">{isAdminRole(me.role) ? "Admin" : "Staff"}</p>
              <h2>{isAdminRole(me.role) ? "Admin login" : "Staff login"}</h2>
              <p>No profile on this Gmail.</p>
            </section>
          ) : listed.length === 0 ? (
            <FirstProfileGate from={firstProfileFrom(from)} />
          ) : null}
          {saved ? <p className="profile-wizard-saved">This step is saved. You can leave and come back.</p> : null}
          {house ? null : (
          <ProfileForm
            key={`${draftRow?.id ?? "new"}-${step ?? "1"}`}
            error={error}
            values={draftValues as ProfileFormValues | undefined}
            startStep={Number(step) || 1}
            loginEmail={me.email ?? user.email ?? ""}
            religions={religions ?? []}
            communities={communities ?? []}
            lists={lists}
            another={listed.length > 0}
          />
          )}
        </div>
      </div>
    </PageShell>
  );
}
