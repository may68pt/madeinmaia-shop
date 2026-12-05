import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { getDb } from "@/db";
import { orders } from "@/db/schema";
import { markOrderPaid } from "@/lib/order-payment";
import { publicOrigin } from "@/lib/public-origin";
import { grantItem } from "@/lib/cyberpet/items";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !webhookSecret || !signature) return NextResponse.json({ error:"Webhook não configurado" }, { status:503 });
  let event: Stripe.Event;
  try {
    const stripe = new Stripe(secret);
    event = stripe.webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch { return NextResponse.json({ error:"Assinatura inválida" }, { status:400 }); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    // CyberPet rare item bought with euros: grant it to the pet (idempotent: one grant per pet and item)
    if (session.metadata?.kind === "cyberpet_item" && session.metadata.pet && session.metadata.item && session.payment_status === "paid") {
      await grantItem(session.metadata.pet, session.metadata.item, "paid", session.id).catch(() => undefined);
      return NextResponse.json({ received:true });
    }
    const reference = session.metadata?.reference;
    // Multibanco references are "completed" before they are paid: wait for async_payment_succeeded.
    if (reference && session.payment_status === "paid") await markOrderPaid(reference, { id:session.id, metadata:session.metadata }, `${publicOrigin(request)}/checkout/sucesso`);
  }
  if (event.type === "checkout.session.expired") {
    const reference = event.data.object.metadata?.reference;
    if (reference) await getDb().update(orders).set({ status:"cancelled" }).where(eq(orders.reference,reference));
  }
  return NextResponse.json({ received:true });
}
