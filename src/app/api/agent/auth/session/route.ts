import { agentFailure, agentJson, requireAgent, revokeAgent } from "@/lib/agent-access";
export async function GET(req: Request) {
  try {
    const session = await requireAgent(req);
    return agentJson({ ok: true, data: { scope: "stats:read", expiresAt: session.expires_at } });
  } catch (error) {
    return agentFailure(error);
  }
}
export async function DELETE(req: Request) {
  try {
    await revokeAgent(req);
    return agentJson({ ok: true, data: { revoked: true } });
  } catch (error) {
    return agentFailure(error);
  }
}
