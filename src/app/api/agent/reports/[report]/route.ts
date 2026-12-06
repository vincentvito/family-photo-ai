import { agentFailure, agentJson, requireAgent } from "@/lib/agent-access";
import { buildReport } from "@/lib/agent-reports";
export async function GET(req: Request, { params }: { params: Promise<{ report: string }> }) {
  try {
    const session = await requireAgent(req);
    const { report } = await params;
    const result = await buildReport(report, new URL(req.url).searchParams);
    console.info("Familyshoot agent report", { sessionId: session.id, report });
    return agentJson(result);
  } catch (error) {
    return agentFailure(error);
  }
}
