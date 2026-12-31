import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentSession } from "@/lib/auth-helpers";
import { redeemGiftCode } from "@/lib/gift-queries";
import { isRateLimited } from "@/lib/request-limits";

export const runtime = "nodejs";

const REDEEMS_PER_MINUTE = 8;

export async function POST(req: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Key on the account only: a forwarded-IP header is client-controlled on some
  // hosts and would let one account rotate keys to keep guessing codes.
  if (await isRateLimited(`gift:redeem:${session.user.id}`, REDEEMS_PER_MINUTE)) {
    return NextResponse.json(
      { error: "Too many redeem attempts. Try again soon." },
      { status: 429 },
    );
  }

  const body = (await req.json().catch(() => null)) as { code?: string } | null;
  const result = await redeemGiftCode({
    code: body?.code ?? "",
    userId: session.user.id,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  revalidatePath("/studio/account");
  revalidatePath("/studio");

  return NextResponse.json({
    credits: result.gift.credits,
    code: result.gift.code,
  });
}
