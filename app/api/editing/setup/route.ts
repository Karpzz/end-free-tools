import { NextResponse } from "next/server";

import { checkEditingSetup } from "@/lib/editing-setup";

export const maxDuration = 30;

/** GET → toolchain status for the Editing tool. */
export async function GET() {
  const status = await checkEditingSetup();
  return NextResponse.json(status);
}
