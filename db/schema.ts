import { sql } from "drizzle-orm";
import {
  pgSchema,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { nanoid } from "nanoid";
import { user as authUser } from "./auth-schema";

export const familyphotoai = pgSchema("familyphotoai");

export const mcpClients = familyphotoai.table("mcp_clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  redirectUris: text("redirect_uris").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const mcpCodes = familyphotoai.table("mcp_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => authUser.id, { onDelete: "cascade" }),
  clientId: text("client_id")
    .notNull()
    .references(() => mcpClients.id, { onDelete: "cascade" }),
  redirectUri: text("redirect_uri").notNull(),
  challenge: text("challenge").notNull(),
  resource: text("resource").notNull(),
  scope: text("scope").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const mcpGrants = familyphotoai.table(
  "mcp_grants",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    clientId: text("client_id")
      .notNull()
      .references(() => mcpClients.id, { onDelete: "cascade" }),
    resource: text("resource").notNull(),
    scope: text("scope").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("mcp_grants_user_idx").on(t.userId)],
);
export const mcpTokens = familyphotoai.table(
  "mcp_tokens",
  {
    accessHash: text("access_hash").primaryKey(),
    refreshHash: text("refresh_hash").unique(),
    grantId: text("grant_id")
      .notNull()
      .references(() => mcpGrants.id, { onDelete: "cascade" }),
    accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
    refreshUsedAt: timestamp("refresh_used_at", { withTimezone: true }),
  },
  (t) => [index("mcp_tokens_grant_idx").on(t.grantId)],
);
export const mcpRateLimits = familyphotoai.table("mcp_rate_limits", {
  key: text("key").primaryKey(),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
  requests: integer("requests").notNull(),
});

export const agentCodes = familyphotoai.table(
  "agent_codes",
  {
    codeHash: text("code_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    challenge: text("challenge").notNull(),
    redirectUri: text("redirect_uri").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("agent_codes_expiry_idx").on(t.expiresAt)],
);

export const agentTokens = familyphotoai.table(
  "agent_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => authUser.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("agent_tokens_user_idx").on(t.userId)],
);

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => nanoid(14));

const createdAt = () => timestamp("created_at").notNull().defaultNow();

export const people = familyphotoai.table("people", {
  id: id(),
  userId: text("user_id").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["adult", "child", "pet"] }).notNull(),
  notes: text("notes"),
  createdAt: createdAt(),
});

export const photos = familyphotoai.table("photos", {
  id: id(),
  personId: text("person_id")
    .notNull()
    .references(() => people.id, { onDelete: "cascade" }),
  fileName: text("file_name").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  isPrimary: boolean("is_primary").notNull().default(false),
  createdAt: createdAt(),
});

export const generations = familyphotoai.table(
  "generations",
  {
    id: id(),
    userId: text("user_id").notNull(),
    themeId: text("theme_id").notNull(),
    prompt: text("prompt").notNull(),
    providerId: text("provider_id").notNull(),
    status: text("status", { enum: ["pending", "done", "error"] })
      .notNull()
      .default("pending"),
    errorMessage: text("error_message"),
    subjectSnapshot: text("subject_snapshot").notNull(),
    wardrobeNote: text("wardrobe_note"),
    cardText: text("card_text"),
    aspectRatio: text("aspect_ratio"),
    locationReferencePath: text("location_reference_path"),
    customVibeDescription: text("custom_vibe_description"),
    /** JSON-encoded slot[] of Replicate prediction IDs + retry count, one per variant. */
    replicatePredictionIds: text("replicate_prediction_ids"),
    /** Model id from MODEL_CATALOG (e.g. "nanobanana", "nano-banana-pro", "gpt-image-2"). */
    model: text("model").notNull().default("gpt-image-2"),
    generationMethod: text("generation_method").notNull().default("current-prompt"),
    /** Versioned, per-output inputs for reference shoots. Never reconstructed on retry. */
    referenceInputs: text("reference_inputs"),
    /**
     * Pack tier this shoot's credit was funded by. Drives per-shoot refine cap.
     * Null on legacy shoots created before tier tracking — treated as the most
     * generous tier so we don't retroactively penalize existing users.
     */
    packTier: text("pack_tier", { enum: ["single", "three", "eight", "pro"] }),
    /**
     * True only for shoots created through the free-preview path. Legacy rows may
     * have no credit usage, so this flag is the source of truth for watermarking.
     */
    freePreview: boolean("free_preview").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("generations_user_free_preview_once_idx")
      .on(table.userId)
      .where(sql`${table.freePreview} = true AND ${table.status} <> 'error'`),
  ],
);

export const images = familyphotoai.table(
  "images",
  {
    id: id(),
    generationId: text("generation_id")
      .notNull()
      .references(() => generations.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    aspectRatio: text("aspect_ratio").notNull(),
    isFavorite: boolean("is_favorite").notNull().default(false),
    rating: text("rating", { enum: ["up", "down"] }),
    ratedAt: timestamp("rated_at"),
    /** Exact vibe used for this output slot. Falls back to the generation vibe on legacy rows. */
    themeId: text("theme_id"),
    /** Exact card art treatment used for this output slot, when applicable. */
    artStyleId: text("art_style_id"),
    parentImageId: text("parent_image_id"),
    rootImageId: text("root_image_id"),
    refineInstruction: text("refine_instruction"),
    /** Source Replicate prediction ID for variants from the initial fan-out. */
    replicatePredictionId: text("replicate_prediction_id").unique(),
    createdAt: createdAt(),
  },
  (table) => [
    check("images_rating_check", sql`${table.rating} is null or ${table.rating} in ('up', 'down')`),
    index("images_rating_rated_at_idx").on(table.rating, table.ratedAt.desc()),
    index("images_theme_id_idx").on(table.themeId),
  ],
);

export const imageJobs = familyphotoai.table(
  "image_jobs",
  {
    id: id(),
    generationId: text("generation_id")
      .notNull()
      .references(() => generations.id, { onDelete: "cascade" }),
    slotIndex: integer("slot_index").notNull(),
    input: text("input").notNull(),
    themeId: text("theme_id").notNull(),
    artStyleId: text("art_style_id"),
    status: text("status", { enum: ["queued", "running", "succeeded", "failed"] })
      .notNull()
      .default("queued"),
    startedAt: timestamp("started_at"),
    requestId: text("request_id"),
    usage: text("usage"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("image_jobs_generation_slot_idx").on(table.generationId, table.slotIndex),
    index("image_jobs_status_idx").on(table.status),
    check("image_jobs_slot_check", sql`${table.slotIndex} between 0 and 3`),
    check(
      "image_jobs_status_check",
      sql`${table.status} in ('queued', 'running', 'succeeded', 'failed')`,
    ),
  ],
);

export const imageShares = familyphotoai.table(
  "image_shares",
  {
    id: id(),
    imageId: text("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    token: text("token").notNull(),
    createdAt: createdAt(),
    revokedAt: timestamp("revoked_at"),
  },
  (table) => [
    index("image_shares_image_id_idx").on(table.imageId),
    index("image_shares_user_id_idx").on(table.userId),
    uniqueIndex("image_shares_token_idx").on(table.token),
  ],
);

export const refinementHistory = familyphotoai.table("refinement_history", {
  id: id(),
  rootImageId: text("root_image_id").notNull(),
  stepIndex: integer("step_index").notNull(),
  instruction: text("instruction").notNull(),
  resultImageId: text("result_image_id")
    .notNull()
    .references(() => images.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const albums = familyphotoai.table(
  "albums",
  {
    id: id(),
    userId: text("user_id").notNull(),
    name: text("name").notNull().default("My Album"),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("albums_user_id_unique_idx").on(table.userId)],
);

/**
 * Singleton row keyed by id="default" holding admin-tunable runtime settings.
 * Avoids hauling a full settings table; one row, one source of truth.
 */
export const appSettings = familyphotoai.table("app_settings", {
  id: text("id").primaryKey().default("default"),
  defaultModel: text("default_model").notNull().default("gpt-image-2"),
  defaultGenerationMethod: text("default_generation_method").notNull().default("current-prompt"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const albumImages = familyphotoai.table(
  "album_images",
  {
    id: id(),
    albumId: text("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    imageId: text("image_id")
      .notNull()
      .references(() => images.id, { onDelete: "cascade" }),
    addedAt: timestamp("added_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("album_images_album_image_unique_idx").on(table.albumId, table.imageId)],
);

export const creditTransactions = familyphotoai.table("credit_transactions", {
  id: id(),
  userId: text("user_id").notNull(),
  packId: text("pack_id").notNull(),
  credits: integer("credits").notNull(),
  /** Fulfillment reference. Legacy column name remains for migration compatibility. */
  stripeCheckoutSessionId: text("stripe_checkout_session_id").notNull().unique(),
  stripeFulfillmentKind: text("stripe_fulfillment_kind", { enum: ["checkout", "invoice"] })
    .notNull()
    .default("checkout"),
  stripePaymentIntentId: text("stripe_payment_intent_id"),
  stripeEventId: text("stripe_event_id").notNull().unique(),
  stripePriceId: text("stripe_price_id").notNull(),
  status: text("status", { enum: ["completed", "refunded"] })
    .notNull()
    .default("completed"),
  createdAt: createdAt(),
});

export const subscriptions = familyphotoai.table(
  "subscriptions",
  {
    id: id(),
    userId: text("user_id").notNull(),
    stripeCustomerId: text("stripe_customer_id").notNull(),
    stripeSubscriptionId: text("stripe_subscription_id").notNull().unique(),
    stripePriceId: text("stripe_price_id").notNull(),
    planId: text("plan_id").notNull().default("familyshoot_pro_monthly"),
    status: text("status").notNull(),
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("subscriptions_user_id_updated_at_idx").on(table.userId, table.updatedAt)],
);

export const giftCodes = familyphotoai.table(
  "gift_codes",
  {
    id: id(),
    buyerUserId: text("buyer_user_id").notNull(),
    packId: text("pack_id").notNull(),
    credits: integer("credits").notNull(),
    code: text("code").notNull().unique(),
    recipientEmail: text("recipient_email"),
    recipientName: text("recipient_name"),
    message: text("message"),
    stripeCheckoutSessionId: text("stripe_checkout_session_id").notNull().unique(),
    stripePaymentIntentId: text("stripe_payment_intent_id"),
    stripeEventId: text("stripe_event_id").notNull().unique(),
    stripePriceId: text("stripe_price_id").notNull(),
    status: text("status", {
      enum: ["available", "redeemed", "refunded", "voided"],
    })
      .notNull()
      .default("available"),
    redeemedByUserId: text("redeemed_by_user_id"),
    redeemedAt: timestamp("redeemed_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("gift_codes_buyer_created_at_idx").on(table.buyerUserId, table.createdAt),
    index("gift_codes_redeemed_by_idx").on(table.redeemedByUserId),
  ],
);

export const creditUsages = familyphotoai.table("credit_usages", {
  id: id(),
  userId: text("user_id").notNull(),
  generationId: text("generation_id")
    .notNull()
    .references(() => generations.id)
    .unique(),
  credits: integer("credits").notNull().default(1),
  createdAt: createdAt(),
});

export const creditGrants = familyphotoai.table("credit_grants", {
  id: id(),
  userId: text("user_id").notNull(),
  credits: integer("credits").notNull(),
  reason: text("reason"),
  grantedByUserId: text("granted_by_user_id").notNull(),
  createdAt: createdAt(),
});

export type Person = typeof people.$inferSelect;
export type Photo = typeof photos.$inferSelect;
export type Generation = typeof generations.$inferSelect;
export type Image = typeof images.$inferSelect;
export type ImageShare = typeof imageShares.$inferSelect;
export type RefinementStep = typeof refinementHistory.$inferSelect;
export type Album = typeof albums.$inferSelect;
export type AlbumImage = typeof albumImages.$inferSelect;
export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type CreditUsage = typeof creditUsages.$inferSelect;
export type CreditGrant = typeof creditGrants.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type GiftCode = typeof giftCodes.$inferSelect;
