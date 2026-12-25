import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-helpers";
import { getRefineState } from "@/lib/refine-queries";
import { publicErrorMessage } from "@/lib/request-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const { id } = await params;
  try {
    const state = await getRefineState(user.id, id);
    if (!state) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json(state);
  } catch (err) {
    const message = publicErrorMessage(err, "Could not load this photo. Try again.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
