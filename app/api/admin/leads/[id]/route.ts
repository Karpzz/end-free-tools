import { NextResponse } from "next/server";

import { verifyAdminCookie } from "@/lib/admin-auth";
import { getMergedAdminLeads } from "@/lib/admin-leads-merge";

function isSafeLeadId(id: string): boolean {
  if (!id || id.length > 200) return false;
  if (id.includes("/") || id.includes("..")) return false;
  return /^[a-zA-Z0-9._-]+$/.test(id);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await verifyAdminCookie())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: rawId } = await context.params;
  const id = decodeURIComponent(rawId);

  if (!isSafeLeadId(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  try {
    const lead = getMergedAdminLeads().find((l) => l.id === id);
    if (!lead) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ lead });
  } catch {
    return NextResponse.json({ error: "Could not read leads" }, { status: 500 });
  }
}
