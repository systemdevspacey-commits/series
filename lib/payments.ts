import {
  check,
  now,
  sql,
  secret,
  configuration,
  seriesById,
  entitlement,
  type Runtime,
  type Identity,
} from "./service";
import { planNames } from "./catalog";
type Order = {
  id: string;
  user: string;
  provider: string;
  item: string;
  kind: string;
  amount: number;
  state: string;
  remote: string;
  sub: string;
  created: number;
};
async function provider(
  env: Runtime,
  p: string,
  path: string,
  body?: Record<string, any>,
  method?: string,
  key?: string,
) {
  const stripe = p === "stripe",
    base = stripe
      ? "https://api.stripe.com/v1"
      : p === "asaas_test"
        ? "https://api-sandbox.asaas.com/v3"
        : "https://api.asaas.com/v3";
  const token = await secret(env, p + "_key");
  const headers: Record<string, string> = stripe
    ? {
        Authorization: "Bearer " + token,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Version": "2025-03-31.basil",
      }
    : {
        access_token: token,
        "Content-Type": "application/json",
        "User-Agent": "CineDrama/1.0",
      };
  if (stripe && key) headers["Idempotency-Key"] = key;
  const res = await fetch(base + path, {
    method: method || (body ? "POST" : "GET"),
    headers,
    body: body
      ? stripe
        ? new URLSearchParams(body)
        : JSON.stringify(body)
      : undefined,
  });
  check(
    res.ok,
    "O provedor recusou a solicitação. Confira o ambiente, as credenciais e os dados da cobrança.",
    502,
  );
  return res.json() as Promise<any>;
}
export async function checkout(env: Runtime, user: Identity, b: any, url: URL) {
  const cfg = await configuration(env);
  check(
    ["asaas", "stripe"].includes(cfg.gateway),
    "Os pagamentos ainda não foram habilitados pelo administrador.",
    409,
  );
  const p =
    cfg.gateway === "asaas" && cfg.asaasSandbox ? "asaas_test" : cfg.gateway;
  const ent = await entitlement(env, user.id);
  const kind = b.kind;
  check(kind === "plan" || kind === "rent", "Compra inválida.");
  let name = "",
    amount = 0;
  if (kind === "plan") {
    check(b.item === "plus" || b.item === "premium", "Plano inválido.");
    check(!ent.planOrder, "Você já possui uma assinatura vigente.", 409);
    name = "CineDrama " + planNames[b.item];
    amount = cfg[b.item as "plus" | "premium"];
  } else {
    const s = await seriesById(env, b.item);
    check(
      s.access === "rent" && s.status === "published",
      "Série indisponível para aluguel.",
    );
    check(!ent.rentals.includes(s.id), "Este aluguel está ativo.");
    name = "Aluguel · " + s.title;
    amount = s.price;
  }
  const recent = await sql(
    env,
    "SELECT * FROM orders WHERE user=? AND kind=? AND item=? AND amount=? AND provider=? AND state='pending' AND created>? ORDER BY created DESC LIMIT 1",
    user.id,
    kind,
    b.item,
    amount,
    p,
    now() - 1800,
  ).first<Order>();
  if (recent?.remote) {
    if (p === "stripe") {
      const session = await provider(
        env,
        p,
        "/checkout/sessions/" + recent.remote,
      );
      if (session.status === "open" && session.url) return { url: session.url };
    } else return { url: asaasUrl(p, recent.remote) };
  }
  const id = crypto.randomUUID();
  const reserved = await sql(
    env,
    "INSERT INTO orders(id,user,provider,item,kind,amount,state,created) SELECT ?,?,?,?,?,?,'creating',? WHERE NOT EXISTS (SELECT 1 FROM orders WHERE user=? AND kind=? AND (kind='plan' OR item=?) AND state='creating' AND created>?)",
    id,
    user.id,
    p,
    b.item,
    kind,
    amount,
    now(),
    user.id,
    kind,
    b.item,
    now() - 90,
  ).run();
  check(
    reserved.meta.changes,
    "Um checkout já está sendo preparado para esta compra.",
    409,
  );
  const success = url.origin + "/?pedido=" + id,
    cancel = url.origin + "/?cancelado=1";
  let result, link;
  if (p === "stripe") {
    const data: Record<string, string> = {
      mode: kind === "plan" ? "subscription" : "payment",
      success_url: success,
      cancel_url: cancel,
      client_reference_id: id,
      "line_items[0][price_data][currency]": "brl",
      "line_items[0][price_data][unit_amount]": String(amount),
      "line_items[0][price_data][product_data][name]": name,
      "line_items[0][quantity]": "1",
    };
    if (kind === "plan") {
      data["line_items[0][price_data][recurring][interval]"] = "month";
      data["subscription_data[metadata][order_id]"] = id;
    } else data["payment_intent_data[metadata][order_id]"] = id;
    result = await provider(env, p, "/checkout/sessions", data, "POST", id);
    link = result.url;
  } else {
    result = await provider(env, p, "/checkouts", {
      externalReference: id,
      billingTypes: kind === "plan" ? ["CREDIT_CARD"] : ["PIX", "CREDIT_CARD"],
      chargeTypes: [kind === "plan" ? "RECURRENT" : "DETACHED"],
      minutesToExpire: 60,
      callback: { successUrl: success, cancelUrl: cancel, expiredUrl: cancel },
      items: [{ name, description: name, quantity: 1, value: amount / 100 }],
      ...(kind === "plan"
        ? {
            subscription: {
              cycle: "MONTHLY",
              nextDueDate: new Date().toISOString().slice(0, 10) + " 00:00:00",
            },
          }
        : {}),
    });
    link = asaasUrl(p, result.id);
  }
  await sql(
    env,
    "UPDATE orders SET remote=?,state='pending' WHERE id=?",
    result.id,
    id,
  ).run();
  return { url: link };
}
function asaasUrl(p: string, id: string) {
  return (
    (p === "asaas_test" ? "https://sandbox.asaas.com" : "https://asaas.com") +
    "/checkoutSession/show?id=" +
    encodeURIComponent(id)
  );
}
function monthEnd(date: string) {
  const d = new Date(date.slice(0, 10) + "T23:59:59Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return Math.floor(d.getTime() / 1000);
}
async function grant(
  env: Runtime,
  o: Order,
  receipt: string,
  until: number,
  sub: string | null,
  charge: string | null,
) {
  check(Number.isFinite(until) && until > 0, "Período de cobrança inválido.");
  await env.DB.batch([
    sql(
      env,
      "INSERT INTO receipts(id,orderId,until,voided,charge) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
      o.provider + ":" + receipt,
      o.id,
      until,
      0,
      charge,
    ),
    sql(
      env,
      "UPDATE orders SET state=CASE WHEN state='canceled' THEN state ELSE 'paid' END,sub=COALESCE(?,sub) WHERE id=?",
      sub,
      o.id,
    ),
  ]);
}
async function invoice(env: Runtime, o: Order, v: any) {
  const sub = v.parent?.subscription_details?.subscription || v.subscription;
  const periods = (v.lines?.data || [])
    .filter((l: any) => l.amount > 0)
    .map((l: any) => l.period?.end)
    .filter(Number.isFinite);
  if (
    o.kind !== "plan" ||
    !sub ||
    v.status !== "paid" ||
    v.currency !== "brl" ||
    v.amount_paid !== o.amount ||
    !periods.length
  )
    return;
  await grant(
    env,
    o,
    v.id,
    Math.max(...periods),
    sub,
    v.payment_intent || null,
  );
}
async function stripeSession(env: Runtime, o: Order) {
  const s = await provider(
    env,
    o.provider,
    "/checkout/sessions/" +
      encodeURIComponent(o.remote) +
      "?expand[]=subscription.latest_invoice",
  );
  if (
    s.client_reference_id !== o.id ||
    s.payment_status !== "paid" ||
    s.currency !== "brl" ||
    s.amount_total !== o.amount
  )
    return;
  if (o.kind === "rent") {
    const intent = await provider(
      env,
      "stripe",
      "/payment_intents/" + s.payment_intent + "?expand[]=latest_charge",
    );
    if (intent.latest_charge?.refunded) return;
    await grant(
      env,
      o,
      s.id,
      (intent.latest_charge?.created || s.created) + 48 * 3600,
      null,
      s.payment_intent,
    );
  } else if (s.subscription?.latest_invoice)
    await invoice(env, o, s.subscription.latest_invoice);
}
async function asaasPayment(env: Runtime, o: Order, v: any) {
  if (v.status === "REFUNDED") {
    await sql(
      env,
      "UPDATE receipts SET voided=1 WHERE id=?",
      o.provider + ":" + v.id,
    ).run();
    return;
  }
  if (
    !["CONFIRMED", "RECEIVED", "RECEIVED_IN_CASH"].includes(v.status) ||
    Math.round(Number(v.value) * 100) !== o.amount
  )
    return;
  const date =
    v.confirmedDate || v.paymentDate || v.clientPaymentDate || v.dueDate;
  const confirmation =
    date?.length > 10 ? Math.floor(new Date(date).getTime() / 1000) : now();
  const until =
    o.kind === "plan" ? monthEnd(v.dueDate) : confirmation + 48 * 3600;
  await grant(env, o, v.id, until, v.subscription || null, null);
}
export async function reconcile(env: Runtime, user: Identity, id: string) {
  const o = await sql(
    env,
    "SELECT * FROM orders WHERE id=? AND user=?",
    id,
    user.id,
  ).first<Order>();
  check(o?.remote, "Pedido indisponível.", 404);
  if (o.provider === "stripe") await stripeSession(env, o);
  else {
    const list = await provider(
      env,
      o.provider,
      "/payments?checkoutSession=" + encodeURIComponent(o.remote),
    );
    for (const v of list.data || []) await asaasPayment(env, o, v);
  }
  return {
    state: (
      await sql(env, "SELECT state FROM orders WHERE id=?", id).first<any>()
    )?.state,
  };
}
export async function cancelPlan(env: Runtime, user: Identity, id: string) {
  const o = await sql(
    env,
    "SELECT * FROM orders WHERE id=? AND user=? AND kind='plan' AND state='paid'",
    id,
    user.id,
  ).first<Order>();
  check(o?.sub, "Assinatura indisponível.", 404);
  if (o.provider === "stripe")
    await provider(env, "stripe", "/subscriptions/" + o.sub, {
      cancel_at_period_end: "true",
    });
  else
    await provider(
      env,
      o.provider,
      "/subscriptions/" + o.sub,
      undefined,
      "DELETE",
    );
  await sql(env, "UPDATE orders SET state='canceled' WHERE id=?", id).run();
  return { ok: true };
}
async function secureEqual(a: string, b: string) {
  const hash = (x: string) =>
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(x));
  const x = new Uint8Array(await hash(a)),
    y = new Uint8Array(await hash(b));
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
export async function webhook(req: Request, env: Runtime, p: string) {
  check(
    ["stripe", "asaas", "asaas_test"].includes(p),
    "Provedor inválido.",
    404,
  );
  const raw = await req.text(),
    token = await secret(env, p + "_hook");
  if (p === "stripe") {
    const bits = (req.headers.get("stripe-signature") || "").split(",");
    const ts = bits.find((x) => x.startsWith("t="))?.slice(2) || "";
    check(
      /^\d+$/.test(ts) && Math.abs(now() - Number(ts)) <= 300,
      "Assinatura expirada.",
      403,
    );
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(token),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const h = new Uint8Array(
      await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(ts + "." + raw),
      ),
    );
    const hex = Array.from(h, (v) => v.toString(16).padStart(2, "0")).join("");
    check(
      (
        await Promise.all(
          bits
            .filter((x) => x.startsWith("v1="))
            .map((x) => secureEqual(hex, x.slice(3))),
        )
      ).some(Boolean),
      "Assinatura inválida.",
      403,
    );
  } else
    check(
      await secureEqual(req.headers.get("asaas-access-token") || "", token),
      "Token inválido.",
      403,
    );
  const e = JSON.parse(raw);
  if (p === "stripe") {
    const v = e.data.object;
    if (
      e.type === "checkout.session.completed" ||
      e.type === "checkout.session.async_payment_succeeded"
    ) {
      const o = await sql(
        env,
        "SELECT * FROM orders WHERE provider=? AND id=?",
        p,
        v.client_reference_id,
      ).first<Order>();
      if (o?.remote) await stripeSession(env, o);
    }
    if (e.type === "invoice.paid") {
      const s = v.parent?.subscription_details || v.subscription_details || {};
      const o = await sql(
        env,
        "SELECT * FROM orders WHERE provider=? AND (id=? OR sub=?)",
        p,
        s.metadata?.order_id || "",
        s.subscription || v.subscription || "",
      ).first<Order>();
      if (o) await invoice(env, o, v);
    }
    if (e.type === "customer.subscription.deleted")
      await sql(
        env,
        "UPDATE orders SET state='canceled' WHERE provider=? AND sub=?",
        p,
        v.id,
      ).run();
    if (e.type === "charge.refunded" && v.refunded) {
      await sql(
        env,
        "UPDATE receipts SET voided=1 WHERE charge=?",
        v.payment_intent,
      ).run();
      if (v.invoice)
        await sql(
          env,
          "UPDATE receipts SET voided=1 WHERE id=?",
          "stripe:" + v.invoice,
        ).run();
    }
  } else if (e.payment) {
    const v = e.payment;
    const o = await sql(
      env,
      "SELECT * FROM orders WHERE provider=? AND (id=? OR remote=? OR sub=?)",
      p,
      v.externalReference || "",
      v.checkoutSession || "",
      v.subscription || "",
    ).first<Order>();
    if (o) await asaasPayment(env, o, v);
  } else if (e.event === "CHECKOUT_PAID") {
    const o = await sql(
      env,
      "SELECT * FROM orders WHERE provider=? AND remote=?",
      p,
      e.checkout.id,
    ).first<Order>();
    if (o) {
      const list = await provider(
        env,
        p,
        "/payments?checkoutSession=" + o.remote,
      );
      for (const v of list.data || []) await asaasPayment(env, o, v);
    }
  } else if (
    ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"].includes(e.event)
  )
    await sql(
      env,
      "UPDATE orders SET state='canceled' WHERE provider=? AND sub=?",
      p,
      e.subscription.id,
    ).run();
  return { ok: true };
}
