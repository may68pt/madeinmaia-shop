import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import Stripe from "stripe";
import { getDb } from "@/db";
import { orders, products, siteSettings } from "@/db/schema";
import { DEFAULT_COLORS, DEFAULT_SUPPORTS, normalizeSupport, supportOptions } from "@/lib/product-catalog";
import { sendOrderStatusEmail } from "@/lib/order-email";
import { calculateShippingCents, isPortugal } from "@/lib/shipping";
import { markOrderPaid } from "@/lib/order-payment";
import { publicOrigin } from "@/lib/public-origin";

const schema = z.object({
  termsAccepted: z.literal(true),
  customer: z.object({ name:z.string().trim().min(2), email:z.string().email(), phone:z.string().trim().min(6), address:z.string().trim().min(4), postalCode:z.string().trim().min(4), city:z.string().trim().min(2), country:z.string().trim().min(2) }),
  items: z.array(z.object({ slug:z.string().min(1), productType:z.string().min(1).default("adult-tshirt"), color:z.string().min(1), printColor:z.enum(["black","white"]).default("black"), size:z.string().min(1), quantity:z.number().int().min(1).max(20) })).min(1),
  attribution: z.object({ source:z.string().max(120).optional(), medium:z.string().max(120).optional(), campaign:z.string().max(120).optional(), content:z.string().max(120).optional(), fbclid:z.string().max(300).optional(), landing:z.string().max(120).optional() }).partial().optional(),
  meta: z.object({ fbp:z.string().max(200).optional(), fbc:z.string().max(400).optional(), consent:z.enum(["granted","denied"]).optional() }).partial().optional(),
});

/** Every refused checkout is logged with its reason, so a broken checkout never goes unnoticed again. */
function refuse(reason:string, error:string, status:number){
  console.warn(`[checkout] refused ${status}: ${reason}`);
  return NextResponse.json({ error, reason }, { status });
}

const fallback = new Map([
  ["guardiao-zen", { name:"Guardião Zen", priceCents:1500, colors:["Branco"], sizes:["XS","S","M","L","XL","XXL"] }],
  ["piramide-digital", { name:"Pirâmide Digital", priceCents:1500, colors:["Vermelho"], sizes:["XS","S","M","L","XL","XXL"] }],
  ["los-robots", { name:"Los Robots", priceCents:1500, colors:["Azul"], sizes:["XS","S","M","L","XL","XXL"] }],
]);

function validOrigin(request:Request){
  const origin=request.headers.get("origin");
  if(!origin)return true;
  const forwardedHost=request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const publicHost=forwardedHost||request.headers.get("host")||new URL(request.url).host;
  try{return new URL(origin).host===publicHost;}catch{return false;}
}

export async function GET(request: Request) {
  const sessionId = new URL(request.url).searchParams.get("session_id")?.trim() ?? "";
  if (!sessionId || sessionId.length > 255) return NextResponse.json({ error:"Referência de pagamento inválida." }, { status:400 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error:"Resumo indisponível em modo local." }, { status:404 });
  try {
    const [order] = await getDb().select({ reference:orders.reference, status:orders.status, items:orders.items, shippingCents:orders.shippingCents, totalCents:orders.totalCents, trackingCode:orders.trackingCode, trackingUrl:orders.trackingUrl }).from(orders).where(eq(orders.paymentReference,sessionId)).limit(1);
    if (!order) return NextResponse.json({ error:"Encomenda não encontrada." }, { status:404 });
    // Safety net for a missing or slow webhook: ask Stripe directly and mark the order paid.
    if (order.status === "pending" && process.env.STRIPE_SECRET_KEY && sessionId.startsWith("cs_")) {
      try {
        const session = await new Stripe(process.env.STRIPE_SECRET_KEY).checkout.sessions.retrieve(sessionId);
        if (session.payment_status === "paid" && session.metadata?.reference === order.reference) {
          await markOrderPaid(order.reference, { id:session.id, metadata:session.metadata }, `${publicOrigin(request)}/checkout/sucesso`);
          order.status = "paid";
        }
      } catch (error) { console.error("[checkout] stripe confirm failed", error); }
    }
    return NextResponse.json({ order });
  } catch {
    return NextResponse.json({ error:"Não foi possível carregar a encomenda." }, { status:503 });
  }
}

export async function POST(request: Request) {
  if(!validOrigin(request))return refuse(`origin ${request.headers.get("origin")} vs host ${request.headers.get("host")}`,"Origem inválida.",403);
  if(!process.env.STRIPE_SECRET_KEY&&!process.env.PAYMENT_LINK_URL)return refuse("no STRIPE_SECRET_KEY / PAYMENT_LINK_URL","O pagamento online está temporariamente indisponível. Tenta novamente mais tarde.",503);
  const parsed = schema.safeParse(await request.json().catch(()=>null));
  if (!parsed.success) return refuse(`invalid body: ${parsed.error.issues.map((issue)=>issue.path.join(".")).join(", ")}`,"Confirma os dados de entrega e o carrinho.",400);
  const { customer:submittedCustomer, items, attribution, meta } = parsed.data;
  const customer={...submittedCustomer,email:submittedCustomer.email.toLowerCase()};
  const slugs = [...new Set(items.map((item)=>item.slug))];
  const catalogue = new Map<string,{name:string;priceCents:number;colors:string[];sizes:string[];disabledSupports?:string[]}>(process.env.DATABASE_URL ? [] : fallback);
  let productCatalog = { colors: DEFAULT_COLORS, supports: DEFAULT_SUPPORTS };
  if (process.env.DATABASE_URL) {
    try {
      const stored = await getDb().select().from(products).where(and(inArray(products.slug, slugs),eq(products.onlineSaleEnabled,true)));
      const [settings] = await getDb().select().from(siteSettings).where(inArray(siteSettings.key,["global"]));
      if (settings?.data.productCatalog) productCatalog = settings.data.productCatalog;
      for (const product of stored) if (product.status === "published") catalogue.set(product.slug, { name:product.name, priceCents:product.priceCents, colors:product.colors, sizes:product.sizes, disabledSupports:product.disabledSupports });
    } catch (error) { console.error("[checkout] catalogue", error); return refuse("catalogue query failed","Não foi possível validar o catálogo.",503); }
  }
  const orderItems = items.flatMap((item)=>{
    const product = catalogue.get(item.slug);
    const supportValue = productCatalog.supports.find((entry)=>entry.id===item.productType&&entry.active&&!product?.disabledSupports?.includes(entry.id));
    const support = supportValue ? normalizeSupport(supportValue) : undefined;
    const color = productCatalog.colors.find((entry)=>entry.name===item.color&&entry.active&&support?.colorIds.includes(entry.id));
    const validOption = support?.variantMode === "none" ? item.size === "Único" : Boolean(color && support && supportOptions(support, color.id).includes(item.size));
    if (!product || !support || !color || !validOption) return [];
    return [{ ...item, name:product.name, unitPriceCents:support.priceCents }];
  });
  if (orderItems.length !== items.length) return refuse(`unavailable variant: ${JSON.stringify(items.filter((item)=>!orderItems.some((ok)=>ok.slug===item.slug&&ok.size===item.size&&ok.color===item.color&&ok.productType===item.productType)))}`,"Um produto ou variante deixou de estar disponível.",409);
  const subtotalCents = orderItems.reduce((sum,item)=>sum+item.unitPriceCents*item.quantity,0);
  const shippingCents = calculateShippingCents(customer.country, subtotalCents);
  const totalCents = subtotalCents + shippingCents;
  const reference = `MIM-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0,4).toUpperCase()}`;
  if (process.env.DATABASE_URL) {
    try {
      const origin = attribution && Object.values(attribution).some(Boolean) ? `Origem: ${[attribution.source&&`source=${attribution.source}`,attribution.medium&&`medium=${attribution.medium}`,attribution.campaign&&`campaign=${attribution.campaign}`,attribution.content&&`content=${attribution.content}`,attribution.fbclid&&"fbclid",attribution.landing&&`landing=${attribution.landing}`].filter(Boolean).join(" · ")}` : "Origem: direta / desconhecida";
      const newOrder={ internalNotes:origin, reference, customerEmail:customer.email, customerName:customer.name, customerPhone:customer.phone, shippingAddress:{ address:customer.address, postalCode:customer.postalCode, city:customer.city, country:customer.country }, items:orderItems, shippingCents, totalCents, status:"pending", paymentProvider:process.env.STRIPE_SECRET_KEY?"stripe":process.env.PAYMENT_LINK_URL?"payment-link":"manual" };
      await getDb().insert(orders).values(newOrder);
    } catch (error) { console.error("[checkout] insert", error); return refuse("order insert failed","Não foi possível criar a encomenda.",503); }
  }
  let paymentUrl: string | null = null;
  if (process.env.STRIPE_SECRET_KEY) {
    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const origin = publicOrigin(request);
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
      const sessionMetadata: Record<string,string> = { reference, consent: meta?.consent ?? "unknown", ...(meta?.fbp ? { fbp: meta.fbp } : {}), ...(meta?.fbc ? { fbc: meta.fbc } : attribution?.fbclid ? { fbc: `fb.1.${Date.now()}.${attribution.fbclid}`.slice(0,400) } : {}), ...(meta?.consent === "granted" && ip ? { ip: ip.slice(0,64) } : {}), ...(meta?.consent === "granted" ? { ua: (request.headers.get("user-agent") ?? "").slice(0,400) } : {}), ...(attribution?.source ? { utm_source: attribution.source } : {}), ...(attribution?.campaign ? { utm_campaign: attribution.campaign } : {}) };
      const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = orderItems.map((item)=>({ quantity:item.quantity, price_data:{ currency:"eur", unit_amount:item.unitPriceCents, product_data:{ name:item.name, description:`${item.productType} · ${item.size} · ${item.color} · ${item.printColor} print` } } }));
      if (shippingCents) lineItems.push({ quantity:1, price_data:{ currency:"eur", unit_amount:shippingCents, product_data:{ name:isPortugal(customer.country)?"Envio Portugal":"Envio internacional" } } });
      const session = await stripe.checkout.sessions.create({ mode:"payment", customer_email:customer.email, line_items:lineItems, success_url:`${origin}/checkout/sucesso?session_id={CHECKOUT_SESSION_ID}`, cancel_url:`${origin}/checkout`, locale:"auto", allow_promotion_codes:true, metadata:sessionMetadata, payment_intent_data:{ metadata:{ reference } } });
      paymentUrl = session.url;
      if (process.env.DATABASE_URL) await getDb().update(orders).set({ paymentReference:session.id }).where(inArray(orders.reference,[reference]));
    } catch (error) {
      console.error("[checkout] stripe session failed", error);
      if(process.env.DATABASE_URL)await getDb().update(orders).set({status:"cancelled"}).where(eq(orders.reference,reference)).catch(()=>undefined);
      return NextResponse.json({ error:"Não foi possível iniciar o pagamento Stripe. A encomenda não foi cobrada." }, { status:502 });
    }
  } else if (process.env.PAYMENT_LINK_URL) {
    const url = new URL(process.env.PAYMENT_LINK_URL);
    url.searchParams.set("reference", reference); url.searchParams.set("amount", String(totalCents));
    paymentUrl = url.toString();
  }
  if(!paymentUrl){
    if(process.env.DATABASE_URL)await getDb().update(orders).set({status:"cancelled"}).where(eq(orders.reference,reference)).catch(()=>undefined);
    return NextResponse.json({error:"O pagamento online está temporariamente indisponível."},{status:503});
  }
  if(process.env.DATABASE_URL)await sendOrderStatusEmail({reference,customerEmail:customer.email,customerName:customer.name,items:orderItems,shippingCents,totalCents,status:"pending"}).catch(()=>undefined);
  return NextResponse.json({ ok:true, reference, subtotalCents, shippingCents, totalCents, paymentUrl, testMode:!process.env.DATABASE_URL });
}
