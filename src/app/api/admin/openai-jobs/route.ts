import { after, NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth-helpers";
import { processPendingOpenAIShoots } from "@/lib/openai/jobs";
import { hasCronSecret } from "@/lib/request-security";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!hasCronSecret(req) && !(await isAdmin()))
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  after(async () => {
    try {
      await processPendingOpenAIShoots();
    } catch (error) {
      console.error("OpenAI queue recovery failed", error);
    }
  });
  return NextResponse.json({ accepted: true });
}

export const GET = POST;
