import { cachedStaffRoster } from "@/lib/desk/cached";
import { isMissingSafetyColumn, isMissingSafetyNotes } from "@/lib/desk/safety-actions";
import { mapSafetyParties, safetyCategoryLabel, safetyPartyLabel, safetyStatusLabel } from "@/lib/desk/safety-cases";
import { staffOptionLabel } from "@/lib/desk/staff-options";
import type { createServiceClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/time/ist";
import { profileOpenHref } from "@/lib/ui/dismiss";
import type { SafetyLine } from "./safety-board";

type Db = NonNullable<ReturnType<typeof createServiceClient>>;

const REPORT_COLUMNS = "id, category, details, status, staff_note, created_at, reviewed_at, reviewed_by, reporter_profile_id, reported_profile_id";
const FULL_REPORT_COLUMNS = `${REPORT_COLUMNS}, assigned_to, due_at` as const;

export async function loadSafetyQueue(db: Db, status: string, from: number, to: number) {
  const list = <Columns extends string>(columns: Columns) => {
    const query = db.from("safety_reports").select(columns, { count: "exact" })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });
    return (status === "new" ? query.or("status.eq.new,status.is.null") : status ? query.eq("status", status) : query).range(from, to);
  };
  const full = await list(FULL_REPORT_COLUMNS);
  const listed = isMissingSafetyColumn(full.error, "assigned_to") || isMissingSafetyColumn(full.error, "due_at")
    ? await list(REPORT_COLUMNS)
    : full;
  if (listed.error && !(from > 0 && listed.error.code === "PGRST103")) throw listed.error;
  const reports = listed.data ?? [];
  const count = listed.count ?? reports.length;
  const outOfRange = from > 0 && !reports.length;
  if (!reports.length) return { count, outOfRange, cases: [], staff: [] };

  const partyIds = [...new Set(reports.flatMap((row) => [row.reporter_profile_id, row.reported_profile_id]).filter(Boolean))] as string[];
  const reportIds = reports.map((row) => String(row.id));
  const reportedPairs = new Set<string>();
  const pairKey = (left: string, right: string) => `${left}:${right}`;
  for (const row of reports) {
    if (!row.reporter_profile_id || !row.reported_profile_id) continue;
    reportedPairs.add(pairKey(row.reporter_profile_id, row.reported_profile_id));
    reportedPairs.add(pairKey(row.reported_profile_id, row.reporter_profile_id));
  }
  const pairFilter = [...reportedPairs].map((pair) => {
    const [left, right] = pair.split(":");
    return `and(blocker_profile_id.eq.${left},blocked_profile_id.eq.${right})`;
  }).join(",");
  const blocks = async () => {
    if (!pairFilter) return { data: [], error: null };
    const query = () => db.from("member_blocks").select("blocker_profile_id, blocked_profile_id").or(pairFilter);
    const current = await query().eq("by_staff", true);
    return isMissingSafetyColumn(current.error, "by_staff") ? await query() : current;
  };

  const [roster, profiles, notes, blocked] = await Promise.all([
    cachedStaffRoster().catch(() => []),
    partyIds.length ? db.from("profiles")
      .select("id, subject_full_name, member_code, profile_type, current_city, current_state, created_by, status")
      .in("id", partyIds) : { data: [], error: null },
    db.from("safety_notes").select("id, report_id, body, created_at, created_by")
      .in("report_id", reportIds).order("created_at", { ascending: true }),
    blocks(),
  ]);
  if (profiles.error) throw profiles.error;
  if (notes.error && !isMissingSafetyNotes(notes.error)) throw notes.error;
  if (blocked.error) throw blocked.error;

  const staff = roster.map((row) => ({ id: String(row.id), label: staffOptionLabel(row) }));
  const staffName = new Map(staff.map((person) => [person.id, person.label]));
  const actors = [...(notes.data ?? []).map((row) => row.created_by), ...reports.map((row) => row.reviewed_by)];
  const userIds = [...new Set([
    ...(profiles.data ?? []).map((row) => row.created_by),
    ...actors.filter((id) => !staffName.has(String(id))),
  ].filter(Boolean))] as string[];
  const users = userIds.length
    ? await db.from("app_users").select("id, email, display_name").in("id", userIds)
    : { data: [], error: null };
  if (users.error) throw users.error;
  for (const row of users.data ?? []) {
    if (!staffName.has(String(row.id))) staffName.set(String(row.id), row.display_name?.trim() || "Staff");
  }
  const people = mapSafetyParties(profiles.data ?? [], new Map((users.data ?? []).map((row) => [String(row.id), row])));
  const hidden = new Set((profiles.data ?? []).filter((row) => row.status === "hidden").map((row) => String(row.id)));
  const blockedPairs = new Set((blocked.data ?? []).map((row) => pairKey(row.blocker_profile_id, row.blocked_profile_id)));
  const notesByReport = new Map<string, SafetyLine["notes"]>();
  for (const row of notes.data ?? []) {
    const id = String(row.report_id);
    const list = notesByReport.get(id) ?? [];
    list.push({
      id: String(row.id),
      body: String(row.body ?? ""),
      when: row.created_at ? formatIstDateTime(row.created_at) : "",
      by: staffName.get(String(row.created_by)) ?? "Staff",
    });
    notesByReport.set(id, list);
  }

  const cases: SafetyLine[] = reports.map((item) => {
    const id = String(item.id);
    const reporterId = item.reporter_profile_id;
    const reportedId = item.reported_profile_id;
    const reporter = people.get(reporterId);
    const reported = people.get(reportedId);
    const status = String(item.status ?? "new");
    const assignedTo = "assigned_to" in item && item.assigned_to ? String(item.assigned_to) : null;
    const savedNotes = notesByReport.get(id) ?? [];
    if (!savedNotes.length && item.staff_note?.trim()) {
      savedNotes.push({
        id: `${id}-note`,
        body: item.staff_note.trim(),
        when: item.reviewed_at ? formatIstDateTime(item.reviewed_at) : "",
        by: staffName.get(String(item.reviewed_by)) ?? "Staff",
      });
    }
    return {
      id,
      sourceStatus: item.status == null ? null : status,
      status,
      title: safetyCategoryLabel(item.category),
      statusLabel: safetyStatusLabel(status),
      statusClass: status === "resolved" || status === "dismissed" ? "is-done" : status === "in_review" ? "is-busy" : "is-new",
      when: item.created_at ? formatIstDateTime(item.created_at) : "Recently",
      assignee: staffName.get(String(assignedTo)) ?? "Unassigned",
      assignedTo,
      reporter: {
        label: safetyPartyLabel(reporter, reporterId),
        href: reporter ? profileOpenHref(reporter.id, "safety") : null,
        email: reporter?.email ?? null,
        place: reporter?.place ?? null,
      },
      reported: {
        label: safetyPartyLabel(reported, reportedId),
        href: reported ? profileOpenHref(reported.id, "safety") : null,
        place: reported?.place ?? null,
        editHref: reported ? `/desk/people?open=${reported.id}&peek=edit` : null,
      },
      details: item.details?.trim() || "No extra details.",
      notes: savedNotes,
      createdAt: item.created_at ?? null,
      dueAt: "due_at" in item && item.due_at ? String(item.due_at) : null,
      hidden: hidden.has(reportedId),
      blocked: blockedPairs.has(pairKey(reporterId, reportedId)) && blockedPairs.has(pairKey(reportedId, reporterId)),
    };
  });
  return { count, outOfRange, cases, staff };
}
