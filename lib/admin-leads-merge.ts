import {
  adminMockLeadsEnabled,
  getAdminMockLeads,
} from "@/lib/admin-mock-leads";
import { readAllLeads, type StoredLead } from "@/lib/leads-store";

/** Real rows from disk plus optional demo rows, newest first. */
export function getMergedAdminLeads(): StoredLead[] {
  const real = readAllLeads();
  const mocks = adminMockLeadsEnabled() ? getAdminMockLeads() : [];
  return [...real, ...mocks].sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}
