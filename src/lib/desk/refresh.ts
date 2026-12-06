import { revalidatePath, updateTag } from "next/cache";

const AUDITED_DESK_PATHS = new Set([
  "/desk/audit",
  "/desk/ending",
  "/desk/people",
  "/desk/plans",
  "/desk/profiles",
  "/desk/safety",
  "/desk/staff",
  "/desk/verification",
]);

export function refreshDesk(paths: string[] = ["/desk/tickets"]) {
  if (paths.includes("/desk/tickets")) updateTag("desk-tickets");
  if (paths.includes("/desk/staff")) updateTag("desk-staff");
  if (paths.some((path) => AUDITED_DESK_PATHS.has(path) || path.startsWith("/desk/"))) updateTag("desk-audit");
  for (const path of paths) revalidatePath(path);
}
