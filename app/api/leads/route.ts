import { NextResponse } from "next/server";

import type { BriefFormState } from "@/lib/brief-types";
import { appendLead } from "@/lib/leads-store";

function isBriefPayload(x: unknown): x is BriefFormState {
  return (
    typeof x === "object" &&
    x !== null &&
    "initialIdea" in x &&
    typeof (x as BriefFormState).initialIdea === "string" &&
    Array.isArray((x as BriefFormState).services)
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!isBriefPayload(body)) {
    return NextResponse.json({ error: "Invalid brief payload" }, { status: 400 });
  }

  try {
    const row = appendLead(body);
    return NextResponse.json({ ok: true, id: row.id });
  } catch {
    return NextResponse.json(
      { error: "Could not store lead (filesystem read-only?)" },
      { status: 503 },
    );
  }
}
