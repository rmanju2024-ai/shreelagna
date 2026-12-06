import type { AuditEventRow } from "@/lib/desk/audit-log";
import { profileKindLabel } from "@/lib/profile/options";

export type AuditSubject = {
  title: string;
  email?: string;
  place?: string;
  plan?: string;
  href?: string;
  fromTitle?: string;
  toTitle?: string;
};

type MiniDb = {
  from: (table: string) => {
    select: (cols: string) => {
      in: (col: string, values: string[]) => PromiseLike<{ data: Record<string, unknown>[] | null }>;
    };
  };
};

function idsOf(rows: AuditEventRow[], type: string) {
  return [...new Set(rows.filter((row) => row.entity_type === type && row.entity_id).map((row) => String(row.entity_id)))];
}

function placeOf(row: Record<string, unknown> | undefined) {
  if (!row) return "";
  return [row.current_city, row.current_state].filter((v) => typeof v === "string" && v.trim()).join(", ");
}

function profileTitle(row: Record<string, unknown> | undefined) {
  if (!row) return "";
  const name = typeof row.subject_full_name === "string" ? row.subject_full_name.trim() : "";
  const code = typeof row.member_code === "string" ? row.member_code.trim() : "";
  const kind = profileKindLabel(typeof row.profile_type === "string" ? row.profile_type : "");
  return [name || "Member", code, kind].filter(Boolean).join(" · ");
}

export async function loadAuditSubjects(db: MiniDb, rows: AuditEventRow[]): Promise<Map<string, AuditSubject>> {
  const map = new Map<string, AuditSubject>();
  if (!rows.length) return map;

  const profileIds = idsOf(rows, "profile");
  const caseIds = idsOf(rows, "verification_case");
  const memberIds = idsOf(rows, "membership");
  const interestIds = idsOf(rows, "interest");
  const mediaIds = idsOf(rows, "media");
  const safetyIds = idsOf(rows, "safety_report");
  const userEntityIds = idsOf(rows, "user");
  const planCodes = idsOf(rows, "plan");
  const metaProfileIds = [
    ...new Set(
      rows.flatMap((row) => [row.metadata?.from, row.metadata?.to, row.metadata?.profile]).filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  const metaUserIds = [
    ...new Set(
      rows
        .map((row) => row.metadata?.user)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];

  const [cases, memberships, profilesDirect, interests, mediaRows, safetyRows] = await Promise.all([
    caseIds.length
      ? db.from("profile_verification_cases").select("id, profile_id, document_type").in("id", caseIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    memberIds.length
      ? db.from("memberships").select("id, user_id, profile_id, plan_code").in("id", memberIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    profileIds.length
      ? db
          .from("profiles")
          .select("id, subject_full_name, member_code, profile_type, current_city, current_state, created_by")
          .in("id", profileIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    interestIds.length
      ? db.from("interests").select("id, from_profile_id, to_profile_id").in("id", interestIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    mediaIds.length
      ? db.from("media").select("id, profile_id, kind").in("id", mediaIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    safetyIds.length
      ? db.from("safety_reports").select("id, reported_profile_id, reporter_profile_id").in("id", safetyIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const caseProfileIds = (cases.data ?? []).map((row) => String(row.profile_id ?? "")).filter(Boolean);
  const interestProfileIds = (interests.data ?? []).flatMap((row) => [
    String(row.from_profile_id ?? ""),
    String(row.to_profile_id ?? ""),
  ]);
  const membershipProfileIds = (memberships.data ?? []).map((row) => String(row.profile_id ?? "")).filter(Boolean);
  const mediaProfileIds = (mediaRows.data ?? []).map((row) => String(row.profile_id ?? "")).filter(Boolean);
  const safetyProfileIds = (safetyRows.data ?? []).flatMap((row) => [
    String(row.reported_profile_id ?? ""),
    String(row.reporter_profile_id ?? ""),
  ]);
  const extraProfileIds = [
    ...new Set(
      [...caseProfileIds, ...interestProfileIds, ...membershipProfileIds, ...mediaProfileIds, ...safetyProfileIds, ...metaProfileIds].filter(Boolean),
    ),
  ];
  const membershipUserIds = (memberships.data ?? []).map((row) => String(row.user_id ?? "")).filter(Boolean);
  const userIds = [
    ...new Set([
      ...membershipUserIds,
      ...metaUserIds,
      ...userEntityIds,
      ...(profilesDirect.data ?? []).map((row) => String(row.created_by ?? "")).filter(Boolean),
    ]),
  ];
  const membershipPlanCodes = (memberships.data ?? []).map((row) => String(row.plan_code ?? "")).filter(Boolean);
  const allPlanCodes = [...new Set([...planCodes, ...membershipPlanCodes])];

  const [caseProfiles, userProfiles, users, plans] = await Promise.all([
    extraProfileIds.length
      ? db
          .from("profiles")
          .select("id, subject_full_name, member_code, profile_type, current_city, current_state, created_by")
          .in("id", extraProfileIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    userIds.length
      ? db
          .from("profiles")
          .select("id, subject_full_name, member_code, profile_type, current_city, current_state, created_by")
          .in("created_by", userIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    userIds.length
      ? db.from("app_users").select("id, email, display_name").in("id", userIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    allPlanCodes.length
      ? db.from("member_plans").select("code, name").in("code", allPlanCodes)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const profileById = new Map<string, Record<string, unknown>>();
  for (const row of [...(profilesDirect.data ?? []), ...(caseProfiles.data ?? [])]) {
    if (row.id) profileById.set(String(row.id), row);
  }
  const profileByUser = new Map<string, Record<string, unknown>>();
  for (const row of userProfiles.data ?? []) {
    const owner = String(row.created_by ?? "");
    if (owner && !profileByUser.has(owner)) profileByUser.set(owner, row);
  }
  const userById = new Map((users.data ?? []).map((row) => [String(row.id), row]));
  const planByCode = new Map((plans.data ?? []).map((row) => [String(row.code), String(row.name ?? row.code)]));

  function fromProfile(profile: Record<string, unknown> | undefined, userId?: string): AuditSubject {
    const user = userId ? userById.get(userId) : userById.get(String(profile?.created_by ?? ""));
    const title =
      profileTitle(profile) ||
      (typeof user?.display_name === "string" && user.display_name.trim()) ||
      (typeof user?.email === "string" && user.email) ||
      "Member";
    return {
      title,
      email: typeof user?.email === "string" ? user.email : undefined,
      place: placeOf(profile) || undefined,
      href: profile?.id ? `/desk/people?open=${profile.id}&peek=changes` : undefined,
    };
  }

  for (const row of profilesDirect.data ?? []) {
    map.set(`profile:${row.id}`, fromProfile(row, String(row.created_by ?? "")));
  }
  for (const row of cases.data ?? []) {
    const profile = profileById.get(String(row.profile_id ?? ""));
    map.set(`verification_case:${row.id}`, fromProfile(profile, String(profile?.created_by ?? "")));
  }
  for (const row of memberships.data ?? []) {
    const userId = String(row.user_id ?? "");
    const profile = row.profile_id ? profileById.get(String(row.profile_id)) : profileByUser.get(userId);
    const subject = fromProfile(profile, userId);
    const plan = planByCode.get(String(row.plan_code ?? "")) || String(row.plan_code ?? "");
    map.set(`membership:${row.id}`, { ...subject, plan: plan || undefined });
  }
  for (const row of mediaRows.data ?? []) {
    const profile = profileById.get(String(row.profile_id ?? ""));
    const subject = fromProfile(profile, String(profile?.created_by ?? ""));
    const kind = typeof row.kind === "string" ? row.kind : "file";
    map.set(`media:${row.id}`, {
      ...subject,
      title: subject.title ? `${subject.title} · ${kind}` : kind,
    });
  }
  for (const row of safetyRows.data ?? []) {
    const reported = profileById.get(String(row.reported_profile_id ?? ""));
    map.set(`safety_report:${row.id}`, fromProfile(reported, String(reported?.created_by ?? "")));
  }
  for (const id of userEntityIds) {
    const user = userById.get(id);
    const profile = profileByUser.get(id);
    map.set(`user:${id}`, {
      title:
        (typeof user?.display_name === "string" && user.display_name.trim()) ||
        (typeof user?.email === "string" && user.email) ||
        profileTitle(profile) ||
        "Account",
      email: typeof user?.email === "string" ? user.email : undefined,
      href: profile?.id ? `/desk/people?open=${profile.id}&peek=profile` : undefined,
    });
  }
  for (const code of planCodes) {
    map.set(`plan:${code}`, {
      title: planByCode.get(code) || code,
      plan: planByCode.get(code) || code,
    });
  }
  const interestById = new Map((interests.data ?? []).map((row) => [String(row.id), row]));
  for (const row of rows) {
    if (row.entity_type !== "interest" || !row.entity_id) continue;
    const pair = interestById.get(row.entity_id);
    const fromId = String(pair?.from_profile_id ?? row.metadata?.from ?? "");
    const toId = String(pair?.to_profile_id ?? row.metadata?.to ?? "");
    const fromRow = profileById.get(fromId);
    const toRow = profileById.get(toId);
    map.set(`interest:${row.entity_id}`, {
      title: profileTitle(toRow) || profileTitle(fromRow),
      href: toRow?.id
        ? `/desk/people?open=${toRow.id}&peek=profile`
        : fromRow?.id
          ? `/desk/people?open=${fromRow.id}&peek=profile`
          : undefined,
      fromTitle: profileTitle(fromRow) || undefined,
      toTitle: profileTitle(toRow) || undefined,
    });
  }
  return map;
}

export function subjectKey(type: string, id: string | null | undefined) {
  return id ? `${type}:${id}` : "";
}
