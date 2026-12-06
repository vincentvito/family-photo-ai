import { z } from "zod";
import { agentFailure, agentJson, AgentError, exchangeCode } from "@/lib/agent-access";
export async function POST(req: Request) {
  try {
    const body = z
      .object({
        code: z.string().max(128),
        verifier: z.string().max(128),
        redirect_uri: z.string().max(200),
      })
      .strict()
      .safeParse(await req.json().catch(() => null));
    if (!body.success) throw new AgentError("INVALID_REQUEST", "Invalid token request.");
    return agentJson({ ok: true, data: await exchangeCode(body.data) });
  } catch (error) {
    return agentFailure(error);
  }
}
