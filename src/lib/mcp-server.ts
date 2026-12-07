import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { AgentError } from "@/lib/agent-access";
import { buildReport } from "@/lib/agent-reports";
import {
  challengeResponse,
  checkOrigin,
  OAuthError,
  oauthFailure,
  rateLimit,
  requireMcp,
  withMcpCors,
} from "@/lib/mcp-oauth";

const period = {
  days: z.number().int().min(1).max(365).optional().describe("Rolling days in UTC; default 30."),
  compare: z.enum(["none", "previous"]).optional(),
};
const paging = {
  limit: z.number().int().min(1).max(100).optional().describe("Rows per list; default 50."),
  offset: z
    .number()
    .int()
    .min(0)
    .max(10000)
    .optional()
    .describe("Zero-based row offset; default 0."),
};
const quality = {
  ...period,
  ...paging,
  type: z.enum(["all", "free", "credit"]).optional(),
  style: z
    .string()
    .regex(/^[a-z0-9-]{1,100}$/)
    .optional(),
  sort: z.enum(["usage", "dislike-rate"]).optional(),
  min_ratings: z.number().int().min(1).max(10000).optional(),
  group_by: z.enum(["style", "model", "method"]).optional(),
};
const window = z
  .enum(["7d", "30d"])
  .optional()
  .describe("Purchase observation window after preview request; default 7d.");
export const MCP_TOOLS = [
  {
    name: "get_product_stats",
    report: "stats",
    description:
      "Read signups, shoot usage, purchase counts, and preview conversion. Includes sample sizes, period definitions and missing data. Revenue is unavailable; do not infer it from current prices.",
    schema: z.object({ ...period, window }).strict(),
  },
  {
    name: "get_generation_usage",
    report: "usage",
    description:
      "Read free-preview or credit-funded shoot requests, outcomes, unique users and image counts, grouped by model and generation method. Credits can come from gifts or grants; they are not proof of payment.",
    schema: z
      .object({ ...period, ...paging, type: z.enum(["all", "free", "credit"]).optional() })
      .strict(),
  },
  {
    name: "get_sales_counts",
    report: "sales",
    description:
      "Read purchase and gift counts, current refund states and current subscription counts. Actual revenue is unavailable. Subscription counts are snapshots, not historical values.",
    schema: z.object(period).strict(),
  },
  {
    name: "get_style_quality",
    report: "styles",
    description:
      "Read style usage, ratings, dislike rates, favorites and rating coverage. Rates are fractions from 0 to 1. Use min_ratings to avoid conclusions from small samples. Ratings are current, grouped by shoot creation period.",
    schema: z.object(quality).strict(),
  },
  {
    name: "get_image_feedback",
    report: "feedback",
    description:
      "Read aggregate thumbs-up and thumbs-down evidence by style, model or method. No customer images, identities or private text are returned. Rating filters select groups with matching ratings, not only rated images.",
    schema: z.object({ ...quality, rating: z.enum(["all", "up", "down"]).optional() }).strict(),
  },
  {
    name: "get_preview_conversion",
    report: "funnel",
    description:
      "Read preview-to-purchase conversion for mature cohorts, with prior buyers and immature users separate. Uses preview request time because completion timestamps are unavailable. Correlation does not prove causation.",
    schema: z.object({ ...period, window }).strict(),
  },
  {
    name: "get_product_catalog",
    report: "catalog",
    description:
      "Read public style descriptions, art styles and current offers including billing intervals. Use style IDs in evidence tools. These facts do not certify customer assets for publication or prove search demand.",
    schema: z.object(paging).strict(),
  },
  {
    name: "get_content_opportunities",
    report: "content-opportunities",
    description:
      "Suggest content topics from observed style use and positive ratings. Returns at most 20 ideas with evidence, not search-demand findings. Use separate research before making SEO claims.",
    schema: z
      .object({ ...period, min_ratings: z.number().int().min(1).max(10000).optional() })
      .strict(),
  },
  {
    name: "get_content_evidence",
    report: "content-evidence",
    description:
      "Read measured usage and quality evidence for one style before drafting content. Returns counts, date ranges and limitations. No private prompts or customer assets are included.",
    schema: z
      .object({ ...period, ...paging, style: z.string().regex(/^[a-z0-9-]{1,100}$/) })
      .strict(),
  },
] as const;

function paginate(
  value: unknown,
  limit: number,
  offset: number,
): { data: unknown; pages: Record<string, unknown> } {
  const pages: Record<string, unknown> = {};
  const slice = (rows: unknown[], key: string) => {
    const result = rows.slice(offset, offset + limit);
    pages[key] = {
      total: rows.length,
      offset,
      limit,
      nextOffset: offset + limit < rows.length ? offset + limit : null,
    };
    return result;
  };
  if (Array.isArray(value)) return { data: slice(value, "rows"), pages };
  if (value && typeof value === "object" && "themes" in value) {
    const catalog = value as Record<string, unknown>;
    return {
      data: {
        ...catalog,
        themes: slice(catalog.themes as unknown[], "themes"),
        artStyles: slice(catalog.artStyles as unknown[], "artStyles"),
      },
      pages,
    };
  }
  return { data: value, pages };
}
export function createMcpServer(reportBuilder = buildReport) {
  const server = new McpServer(
    { name: "familyshoot", version: "0.1.0" },
    {
      instructions:
        "Familyshoot is an admin-only, read-only product analytics connector. Use the tools to gather evidence for product improvements and content. Keep measured facts separate from suggestions. Always include dates, sample sizes and data limits. Use get_product_catalog for style IDs. No local CLI is needed. Never treat unknown revenue as zero or a popular style as proof of search demand.",
    },
  );
  for (const tool of MCP_TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.name.replaceAll("_", " "),
        description: tool.description,
        inputSchema: tool.schema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      async (input: Record<string, unknown>): Promise<CallToolResult> => {
        try {
          const args = input as Record<string, string | number | undefined>;
          const p = new URLSearchParams();
          for (const [key, value] of Object.entries(args))
            if (value !== undefined && !["limit", "offset"].includes(key))
              p.set(key.replaceAll("_", "-"), String(value));
          const report = await reportBuilder(tool.report, p);
          const limit = Number(args.limit ?? 50),
            offset = Number(args.offset ?? 0);
          const current = paginate(report.data, limit, offset),
            previous =
              report.previous === undefined ? undefined : paginate(report.previous, limit, offset);
          const result = {
            ...report,
            data: current.data,
            ...(previous ? { previous: previous.data } : {}),
            pagination: {
              current: current.pages,
              ...(previous ? { previous: previous.pages } : {}),
            },
            breadcrumbs: [
              { tool: "get_style_quality", arguments: { sort: "dislike-rate", min_ratings: 20 } },
              { tool: "get_generation_usage", arguments: { type: "free" } },
            ],
          };
          // The shared report includes CLI next-command hints; adapt them for remote-only users.
          const json = JSON.stringify(result, (key, value) =>
            key === "nextCommand" ? undefined : value,
          );
          if (json.length > 60000)
            return {
              isError: true,
              content: [
                {
                  type: "text",
                  text: "Report is too large. Reduce limit or filter by style. No partial result was returned.",
                },
              ],
            };
          const structuredContent = JSON.parse(json) as Record<string, unknown>;
          return { structuredContent, content: [{ type: "text", text: json }] };
        } catch (error) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text:
                  error instanceof AgentError
                    ? `${error.code}: ${error.message}`
                    : "Report unavailable. Try again later.",
              },
            ],
          };
        }
      },
    );
  }
  return server;
}
async function handleRequest(req: Request) {
  try {
    checkOrigin(req);
    const identity = await requireMcp(req);
    if (req.method !== "POST")
      return new Response(null, {
        status: 405,
        headers: { Allow: "POST", "Cache-Control": "no-store" },
      });
    await rateLimit(`mcp:${identity.userId}`, 120);
    const server = createMcpServer();
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 65536,
    });
    await server.connect(transport);
    try {
      const response = await transport.handleRequest(req);
      // JSON mode completes the request before handleRequest returns. No process-local sessions.
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("Referrer-Policy", "no-referrer");
      return response;
    } finally {
      await server.close();
    }
  } catch (error) {
    return error instanceof OAuthError && error.status === 401
      ? challengeResponse()
      : oauthFailure(error);
  }
}

export const handleMcp = withMcpCors(handleRequest, ["GET", "POST", "DELETE"]);
