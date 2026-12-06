import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { AgentError } from "@/lib/agent-access";
import { THEMES } from "@/lib/themes";
import { CARD_ART_STYLES } from "@/lib/card-art-styles";
import { PRICING_PACKS, PRO_PLAN } from "@/lib/pricing-packs";

export const REPORTS = [
  "stats",
  "usage",
  "sales",
  "styles",
  "feedback",
  "funnel",
  "catalog",
  "content-opportunities",
  "content-evidence",
] as const;
export function reportOptions(p: URLSearchParams, now = new Date()) {
  const allowed = new Set([
    "days",
    "type",
    "group-by",
    "rating",
    "style",
    "min-ratings",
    "sort",
    "window",
    "compare",
  ]);
  for (const key of p.keys())
    if (!allowed.has(key) || p.getAll(key).length !== 1)
      throw new AgentError("INVALID_FILTER", `Invalid or repeated filter: ${key}`);
  const integer = (key: string, fallback: number, max: number) => {
    const raw = p.get(key) ?? String(fallback);
    if (!/^\d+$/.test(raw) || Number(raw) < 1 || Number(raw) > max)
      throw new AgentError("INVALID_FILTER", `${key} must be between 1 and ${max}.`);
    return Number(raw);
  };
  const oneOf = (key: string, values: string[], fallback: string) => {
    const value = p.get(key) ?? fallback;
    if (!values.includes(value))
      throw new AgentError("INVALID_FILTER", `Invalid ${key}. Use ${values.join(", ")}.`);
    return value;
  };
  const days = integer("days", 30, 365);
  const window = oneOf("window", ["7d", "30d"], "7d");
  const style = p.get("style");
  if (style !== null && !/^[a-z0-9-]{1,100}$/.test(style))
    throw new AgentError("INVALID_FILTER", "Invalid style ID.");
  return {
    days,
    start: new Date(now.getTime() - days * 86400000),
    end: now,
    type: oneOf("type", ["all", "free", "credit"], "all"),
    groupBy: oneOf("group-by", ["style", "model", "method"], "style"),
    rating: oneOf("rating", ["all", "up", "down"], "all"),
    minRatings: p.has("min-ratings") ? integer("min-ratings", 1, 10000) : 0,
    sort: oneOf("sort", ["usage", "dislike-rate"], "usage"),
    windowDays: window === "7d" ? 7 : 30,
    compare: oneOf("compare", ["none", "previous"], "none"),
    style,
  };
}
type Options = ReturnType<typeof reportOptions>;
const range = (o: Options) =>
  sql`g.created_at >= ${o.start.toISOString()}::timestamp and g.created_at < ${o.end.toISOString()}::timestamp`;
const usageFilter = (o: Options) =>
  o.type === "free"
    ? sql`and g.free_preview=true`
    : o.type === "credit"
      ? sql`and g.free_preview=false`
      : sql``;
const styleFilter = (o: Options) =>
  o.style ? sql`and coalesce(i.theme_id,g.theme_id)=${o.style}` : sql``;
export async function queryReport(report: string, o: Options): Promise<unknown> {
  if (report === "catalog")
    return {
      themes: THEMES.map(({ id, name, blurb, category }) => ({ id, name, blurb, category })),
      artStyles: CARD_ART_STYLES.map(({ id, name, blurb }) => ({ id, name, blurb })),
      offers: [...Object.values(PRICING_PACKS), PRO_PLAN].map((offer) => ({
        id: offer.id,
        name: offer.name,
        displayPrice: offer.price,
        credits: offer.credits,
        billing: "interval" in offer ? "recurring" : "one-time",
        interval: "interval" in offer ? offer.interval : null,
      })),
      publishing:
        "These are product descriptions, not evidence of search demand. Customer assets are not included.",
    };
  if (report === "usage")
    return Array.from(
      await db.execute(sql`
    select case when g.free_preview then 'free-preview' else 'credit-funded-or-legacy' end as type,
      g.model, g.generation_method, count(*)::int as shoots_requested,
      count(*) filter(where g.status='done')::int as shoots_completed,
      count(*) filter(where g.status='error')::int as shoots_failed,
      count(*) filter(where g.status='pending')::int as shoots_pending,
      count(distinct g.user_id)::int as unique_users,
      coalesce(sum(x.images),0)::int as images, coalesce(sum(x.refinements),0)::int as refinements
    from familyphotoai.generations g left join lateral (
      select count(*)::int as images, count(*) filter(where i.parent_image_id is not null)::int as refinements
      from familyphotoai.images i where i.generation_id=g.id
    ) x on true where ${range(o)} ${usageFilter(o)} group by g.free_preview,g.model,g.generation_method order by shoots_requested desc`),
    );
  if (report === "sales") {
    const [purchases, gifts, subscriptions] = await Promise.all([
      db.execute(
        sql`select pack_id,status,stripe_fulfillment_kind,count(*)::int as transactions,count(distinct user_id)::int as buyers,sum(credits)::int as credits from familyphotoai.credit_transactions where created_at>=${o.start.toISOString()}::timestamp and created_at<${o.end.toISOString()}::timestamp group by pack_id,status,stripe_fulfillment_kind order by pack_id,status`,
      ),
      db.execute(
        sql`select pack_id,status,count(*)::int as gifts from familyphotoai.gift_codes where created_at>=${o.start.toISOString()}::timestamp and created_at<${o.end.toISOString()}::timestamp group by pack_id,status order by pack_id,status`,
      ),
      db.execute(
        sql`select status,count(*)::int as subscriptions from familyphotoai.subscriptions group by status order by status`,
      ),
    ]);
    return {
      purchases: Array.from(purchases),
      gifts: Array.from(gifts),
      subscriptionsNow: Array.from(subscriptions),
      revenue: null,
      revenueUnavailableReason:
        "Purchase records do not store actual currency and amounts. Stripe account totals are not product-scoped. No price-based estimate is substituted.",
    };
  }
  if (report === "funnel")
    return Array.from(
      await db.execute(sql`
    with cohort as (select g.user_id,min(g.created_at) as preview_at from familyphotoai.generations g where g.free_preview=true and g.status='done' group by g.user_id), measured as (
      select c.*, exists(select 1 from familyphotoai.credit_transactions t where t.user_id=c.user_id and t.status='completed' and t.created_at>=c.preview_at and t.created_at<c.preview_at+${o.windowDays}*interval '1 day') as converted,
      exists(select 1 from familyphotoai.credit_transactions t where t.user_id=c.user_id and t.created_at<c.preview_at) as prior_buyer
      from cohort c where c.preview_at>=${o.start.toISOString()}::timestamp and c.preview_at<${o.end.toISOString()}::timestamp)
    select count(*)::int as preview_users, count(*) filter(where prior_buyer)::int as prior_buyers,
      count(*) filter(where not prior_buyer and preview_at<=${o.end.toISOString()}::timestamp-${o.windowDays}*interval '1 day')::int as eligible_users,
      count(*) filter(where not prior_buyer and preview_at<=${o.end.toISOString()}::timestamp-${o.windowDays}*interval '1 day' and converted)::int as converted_users,
      count(*) filter(where not prior_buyer and preview_at>${o.end.toISOString()}::timestamp-${o.windowDays}*interval '1 day')::int as immature_users from measured`),
    );
  if (["styles", "feedback", "content-opportunities", "content-evidence"].includes(report)) {
    const dimension =
      o.groupBy === "model"
        ? sql`g.model`
        : o.groupBy === "method"
          ? sql`g.generation_method`
          : sql`coalesce(i.theme_id,g.theme_id)`;
    const artStyle = o.groupBy === "style" ? sql`i.art_style_id` : sql`null::text`;
    const rows = Array.from(
      await db.execute(sql`select ${dimension} as dimension, ${artStyle} as art_style_id,
      count(*)::int as images, count(distinct g.id)::int as shoots, count(distinct g.user_id)::int as users,
      count(*) filter(where i.rating='up')::int as likes, count(*) filter(where i.rating='down')::int as dislikes,
      count(i.rating)::int as rated, count(*) filter(where i.is_favorite)::int as favorites,
      count(*) filter(where i.parent_image_id is not null)::int as refinements
      from familyphotoai.images i join familyphotoai.generations g on g.id=i.generation_id
      where ${range(o)} ${usageFilter(o)} ${styleFilter(o)} group by ${dimension},${artStyle}`),
    )
      .map((row) => {
        const rated = Number(row.rated);
        const images = Number(row.images);
        return {
          dimension: String(row.dimension),
          artStyleId: row.art_style_id as string | null,
          images,
          shoots: Number(row.shoots),
          users: Number(row.users),
          likes: Number(row.likes),
          dislikes: Number(row.dislikes),
          rated,
          favorites: Number(row.favorites),
          refinements: Number(row.refinements),
          name: THEMES.find((t) => t.id === row.dimension)?.name ?? String(row.dimension),
          dislikeRate: rated ? Number(row.dislikes) / rated : null,
          ratingCoverage: images ? rated / images : null,
        };
      })
      .filter(
        (row) =>
          Number(row.rated) >= Math.max(o.sort === "dislike-rate" ? 1 : 0, o.minRatings) &&
          (o.rating === "all" || Number(o.rating === "down" ? row.dislikes : row.likes) > 0),
      );
    rows.sort((a, b) =>
      o.sort === "dislike-rate"
        ? (b.dislikeRate ?? -1) - (a.dislikeRate ?? -1)
        : Number(b.images) - Number(a.images),
    );
    if (report === "content-opportunities")
      return rows
        .filter(
          (r) =>
            Number(r.rated) >= Math.max(5, o.minRatings) && Number(r.likes) > Number(r.dislikes),
        )
        .slice(0, 20)
        .map((r) => ({
          suggestion: `Create a guide to ${r.name}.`,
          evidence: r,
          basis: "Observed use and positive ratings; not search demand or proof of causation.",
          nextCommand: `familyshoot content evidence --style ${r.dimension} --days ${o.days} --agent`,
        }));
    return rows;
  }
  if (report === "stats") {
    const [usage, sales, funnel, signups] = await Promise.all([
      queryReport("usage", o),
      queryReport("sales", o),
      queryReport("funnel", o),
      db.execute(
        sql`select count(*)::int as new_users from familyphotoai."user" where created_at>=${o.start.toISOString()}::timestamp and created_at<${o.end.toISOString()}::timestamp`,
      ),
    ]);
    return { signups: Array.from(signups), usage, sales, funnel };
  }
  throw new AgentError("NOT_FOUND", "Unknown report.", 404);
}
export async function buildReport(report: string, p: URLSearchParams) {
  if (!(REPORTS as readonly string[]).includes(report))
    throw new AgentError("NOT_FOUND", "Unknown report.", 404);
  const common = ["days", "compare"];
  const allowedByReport: Record<string, string[]> = {
    stats: [...common, "window"],
    usage: [...common, "type"],
    sales: common,
    styles: [...common, "type", "style", "sort", "min-ratings", "group-by"],
    feedback: [...common, "type", "style", "sort", "min-ratings", "group-by", "rating"],
    funnel: [...common, "window"],
    catalog: [],
    "content-opportunities": [...common, "min-ratings"],
    "content-evidence": [...common, "style"],
  };
  for (const key of p.keys())
    if (!allowedByReport[report].includes(key))
      throw new AgentError("INVALID_FILTER", `${report} does not support ${key}.`);
  const o = reportOptions(p);
  if (report === "content-evidence" && !o.style)
    throw new AgentError("INVALID_FILTER", "Content evidence requires --style.");
  if (report.startsWith("content-") && o.groupBy !== "style")
    throw new AgentError("INVALID_FILTER", "Content reports group by style.");
  const data = await queryReport(report, o);
  const previous =
    o.compare === "previous"
      ? await queryReport(report, {
          ...o,
          start: new Date(o.start.getTime() - o.days * 86400000),
          end: o.start,
        })
      : undefined;
  return {
    ok: true,
    version: "1",
    report,
    data,
    ...(previous === undefined ? {} : { previous }),
    meta: {
      start: o.start.toISOString(),
      end: o.end.toISOString(),
      previousStart:
        previous === undefined
          ? null
          : new Date(o.start.getTime() - o.days * 86400000).toISOString(),
      previousEnd: previous === undefined ? null : o.start.toISOString(),
      timezone: "UTC",
      generatedAt: new Date().toISOString(),
      source: "Familyshoot database and product catalog",
      filters: Object.fromEntries(p),
      windowDays: o.windowDays,
      definitions: {
        free: "generations.free_preview=true; a shoot is one generation request, not one image",
        credit: "Non-preview shoots, including grants, gifts and legacy rows; not proof of payment",
        ratings:
          "Current ratings for images attached to shoots created in this period; unrated images are not positive ratings",
        rates:
          "dislikeRate and ratingCoverage are fractions from 0 to 1; null means no denominator",
        grouping:
          "Style groups include art style. Model and method groups combine art styles. Unique users and shoots must not be summed across groups.",
        funnel:
          "First preview with current status done, measured from its request creation time to a non-refunded credit purchase within window; prior buyers excluded; immature cohorts reported separately",
        sales:
          "Credit fulfillment records and gift records counted separately; refunds are current status, not refund-date events",
        comparison:
          "Previous equally long shoot/transaction cohort; subscription counts are current snapshots in both periods",
      },
      limitations: [
        "Deleted images and changed ratings can change historical results.",
        "Generation cost, download events, complete retry/latency data and traffic attribution are unavailable.",
        "Style use is image output count, not style-picker impressions.",
        "Subscription status is current, not historical.",
        "Preview completion timestamps are not stored; conversion uses request creation time as a proxy. Current completion and refund states can change past cohorts.",
        "No customer text, identity, or photos are returned.",
      ],
    },
    breadcrumbs: [
      {
        action: "Compare quality",
        cmd: "familyshoot styles --sort dislike-rate --min-ratings 20 --agent",
      },
      { action: "Inspect free usage", cmd: "familyshoot usage --type free --agent" },
    ],
  };
}
