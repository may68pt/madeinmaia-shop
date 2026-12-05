import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { sendOrderStatusEmail } from "@/lib/order-email";
import { sendMetaPurchase } from "@/lib/meta-capi";

type SessionLike = { id: string; metadata?: Record<string, string> | null };

/**
 * Marks an order paid exactly once (the update only matches while it is not paid yet), then sends the
 * "paga" email and the server-side Meta Purchase. Called from the Stripe webhook and, as a safety net,
 * when the customer lands on the success page — so a missing webhook can never leave a sale unseen.
 */
export async function markOrderPaid(reference: string, session: SessionLike, sourceUrl: string) {
  const db = getDb();
  const [order] = await db.update(orders).set({ status: "paid", paymentReference: session.id })
    .where(and(eq(orders.reference, reference), ne(orders.status, "paid")))
    .returning();
  if (!order) return { alreadyPaid: true };
  await sendOrderStatusEmail({ ...order, status: "paid" }).catch((error) => console.error("[order] paid email failed", reference, error));
  const meta = session.metadata ?? {};
  await sendMetaPurchase({
    reference,
    totalCents: order.totalCents,
    contentIds: [...new Set(order.items.map((item) => item.slug))],
    numItems: order.items.reduce((sum, item) => sum + item.quantity, 0),
    email: order.customerEmail,
    phone: order.customerPhone,
    city: order.shippingAddress.city,
    postalCode: order.shippingAddress.postalCode,
    country: order.shippingAddress.country,
    fbp: meta.fbp, fbc: meta.fbc, clientIp: meta.ip, userAgent: meta.ua,
    consent: meta.consent === "granted",
    sourceUrl,
  }).catch((error) => console.error("[order] meta purchase failed", reference, error));
  console.info("[order] paid", reference, order.totalCents);
  return { alreadyPaid: false };
}
