import { NextResponse } from "next/server";

import { verifyAdminCookie } from "@/lib/admin-auth";
import { getMergedAdminLeads } from "@/lib/admin-leads-merge";

export async function GET() {
  if (!(await verifyAdminCookie())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const leads = getMergedAdminLeads();
    return NextResponse.json({ leads });
  } catch {
    return NextResponse.json({ error: "Could not read leads" }, { status: 500 });
  }
}
