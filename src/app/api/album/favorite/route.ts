import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth-helpers";
import { toggleFavorite } from "@/lib/album-queries";
import { publicErrorMessage } from "@/lib/request-security";

export const runtime = "nodejs";

const Body = z.object({ imageId: z.string().min(1) });

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const json = await req.json().catch(() => null);
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }
  try {
    const isFavorite = await toggleFavorite(user.id, parsed.data.imageId);
    return NextResponse.json({ isFavorite });
  } catch (err) {
    const message = publicErrorMessage(err, "Could not update this photo. Try again.");
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
