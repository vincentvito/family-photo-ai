import { handleMcp } from "@/lib/mcp-server";
export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = handleMcp;
export const GET = handleMcp;
export const DELETE = handleMcp;

export const OPTIONS = handleMcp;
