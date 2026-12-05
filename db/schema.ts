import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { ProductVariant } from "@/lib/product-variants";
import type { ArtworkPlacements } from "@/lib/artwork-placement";
import type { CatalogColor, ProductSupport } from "@/lib/product-catalog";
import type { ProductBadges } from "@/lib/product-badges";

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  designCode: text("design_code").notNull().default(""),
  name: text("name").notNull(),
  nameTranslations: jsonb("name_translations").$type<Record<string, string>>().notNull().default({}),
  description: text("description").notNull().default(""),
  priceCents: integer("price_cents").notNull().default(1500),
  collection: text("collection").notNull().default("Made in Maia"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  seoTitle: text("seo_title").notNull().default(""),
  seoDescription: text("seo_description").notNull().default(""),
  seoCanonical: text("seo_canonical").notNull().default(""),
  seoNoIndex: boolean("seo_no_index").notNull().default(false),
  imageKey: text("image_key"),
  imageAlt: text("image_alt").notNull().default(""),
  imageTitle: text("image_title").notNull().default(""),
  imageCaption: text("image_caption").notNull().default(""),
  gallery: jsonb("gallery").$type<string[]>().notNull().default([]),
  disabledSupports: jsonb("disabled_supports").$type<string[]>().notNull().default([]),
  artworkPlacements: jsonb("artwork_placements").$type<ArtworkPlacements>().notNull().default({}),
  colors: jsonb("colors").$type<string[]>().notNull().default([]),
  previewColorIds: jsonb("preview_color_ids").$type<string[]>().notNull().default([]),
  sizes: jsonb("sizes").$type<string[]>().notNull().default([]),
  variants: jsonb("variants")
    .$type<ProductVariant[]>()
    .notNull()
    .default([]),
  sortOrder: integer("sort_order").notNull().default(0),
  monochrome: boolean("monochrome").notNull().default(false),
  onlineSaleEnabled: boolean("online_sale_enabled").notNull().default(true),
  salesRank: integer("sales_rank").notNull().default(0),
  status: text("status").notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  badges: jsonb("badges").$type<ProductBadges>().notNull().default({}),
  traits: jsonb("traits").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  blocks: jsonb("blocks").$type<unknown[]>().notNull().default([]),
  status: text("status").notNull().default("draft"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const templates = pgTable("templates", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  blocks: jsonb("blocks").$type<unknown[]>().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  reference: text("reference").notNull().unique(),
  customerEmail: text("customer_email").notNull(),
  customerName: text("customer_name").notNull().default(""),
  customerPhone: text("customer_phone").notNull().default(""),
  shippingAddress: jsonb("shipping_address")
    .$type<
      Partial<{
        address: string;
        postalCode: string;
        city: string;
        country: string;
      }>
    >()
    .notNull()
    .default({}),
  items: jsonb("items")
    .$type<
      Array<{
        slug: string;
        name: string;
        color: string;
        printColor?: "black" | "white";
        size: string;
        productType: string;
        quantity: number;
        unitPriceCents: number;
      }>
    >()
    .notNull()
    .default([]),
  shippingCents: integer("shipping_cents").notNull().default(0),
  totalCents: integer("total_cents").notNull(),
  status: text("status").notNull().default("pending"),
  paymentProvider: text("payment_provider"),
  paymentReference: text("payment_reference"),
  trackingCode: text("tracking_code").notNull().default(""),
  trackingUrl: text("tracking_url").notNull().default(""),
  internalNotes: text("internal_notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const randomContent = pgTable("random_content", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  type: text("type").notNull().default("text"),
  body: text("body").notNull().default(""),
  category: text("category").notNull().default("Internet gem"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  mediaUrl: text("media_url"),
  mediaUrls: jsonb("media_urls").$type<string[]>().notNull().default([]),
  linkUrl: text("link_url"),
  linkLabel: text("link_label").notNull().default("Descobrir"),
  weight: integer("weight").notNull().default(1),
  active: boolean("active").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type SiteSettings = {
  brandName: string;
  contactEmail: string;
  announcement: string;
  seoTitle: string;
  seoDescription: string;
  instagramUrl: string;
  facebookUrl: string;
  launchSplash: {
    enabled: boolean;
    eyebrow: string;
    title: string;
    description: string;
    shoulderTagLabel: string;
  };
  navigation: Array<{
    id: string;
    label: string;
    url: string;
    visible: boolean;
    children?: Array<{ id:string; label:string; url:string; visible:boolean }>;
  }>;
  terms: string;
  privacy: string;
  returns: string;
  cssFiles?: Array<{ id:string; name:string; content:string; enabled:boolean }>;
  media: Array<{
    url: string;
    alt: string;
    kind: "artwork" | "lifestyle" | "base";
    productSlug?: string;
    role?: "cover" | "gallery" | "standalone";
  }>;
  theme: {
    brandColor: string;
    accentColor: string;
    darkColor: string;
    backgroundColor: string;
  };
  productCatalog: {
    colors: CatalogColor[];
    supports: ProductSupport[];
  };
};

export const siteSettings = pgTable("site_settings", {
  id: serial("id").primaryKey(),
  key: text("key").notNull().unique(),
  data: jsonb("data").$type<SiteSettings>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const designFeedback = pgTable("design_feedback", {
  id: serial("id").primaryKey(),
  productSlug: text("product_slug").notNull(),
  visitorId: text("visitor_id").notNull(),
  vote: integer("vote").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("design_feedback_visitor_product_idx").on(table.visitorId, table.productSlug)]);

export const swipeSessions = pgTable("swipe_sessions", {
  id: text("id").primaryKey(),
  visitorId: text("visitor_id").notNull(),
  context: text("context").notNull().default("online"),
  audience: text("audience"),
  buyingFor: text("buying_for"),
  ageBand: text("age_band"),
  swipes: integer("swipes").notNull().default(0),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("swipe_sessions_started_idx").on(table.startedAt)]);

export const swipeEvents = pgTable("swipe_events", {
  id: serial("id").primaryKey(),
  sessionId: text("session_id").notNull(),
  visitorId: text("visitor_id").notNull(),
  productSlug: text("product_slug").notNull(),
  action: text("action").notNull(),
  dwellMs: integer("dwell_ms"),
  position: integer("position"),
  pickedBy: text("picked_by"),
  context: text("context").notNull().default("online"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("swipe_events_created_idx").on(table.createdAt),
  index("swipe_events_product_idx").on(table.productSlug),
  index("swipe_events_session_idx").on(table.sessionId),
]);

export const userAccounts = pgTable("user_accounts", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull().default("client"),
  createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(),
});

export const userSessions = pgTable("user_sessions", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(()=>userAccounts.id,{onDelete:"cascade"}),
  expiresAt: timestamp("expires_at", { withTimezone:true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: serial("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  userId: integer("user_id").notNull().references(()=>userAccounts.id,{onDelete:"cascade"}),
  expiresAt: timestamp("expires_at", { withTimezone:true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone:true }),
  createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(),
});

export const analyticsEvents = pgTable("analytics_events", {
  id: serial("id").primaryKey(),
  eventName: text("event_name").notNull(),
  visitorId: text("visitor_id").notNull(),
  sessionId: text("session_id").notNull(),
  path: text("path").notNull().default("/"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  referrerHost: text("referrer_host"),
  device: text("device").notNull().default("desktop"),
  metadata: jsonb("metadata").$type<Record<string, string | number | boolean>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone:true }).notNull().defaultNow(),
}, (table) => [
  index("analytics_events_created_at_idx").on(table.createdAt),
  index("analytics_events_name_created_idx").on(table.eventName, table.createdAt),
  index("analytics_events_entity_created_idx").on(table.entityType, table.entityId, table.createdAt),
]);

export type MediaVariant = { width: number; height: number; bytes: number; url: string; format: string };

/** One row per uploaded image file: its original and the crunched WebP copies made from it. */
export const mediaAssets = pgTable("media_assets", {
  id: serial("id").primaryKey(),
  url: text("url").notNull().unique(),
  filename: text("filename").notNull(),
  format: text("format").notNull().default(""),
  width: integer("width").notNull().default(0),
  height: integer("height").notNull().default(0),
  bytes: integer("bytes").notNull().default(0),
  hasAlpha: boolean("has_alpha").notNull().default(false),
  variants: jsonb("variants").$type<MediaVariant[]>().notNull().default([]),
  crunchedAt: timestamp("crunched_at", { withTimezone: true }),
  error: text("error").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
