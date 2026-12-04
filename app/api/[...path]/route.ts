import { env as bindings } from "cloudflare:workers";
import { originals, genres } from "@/lib/catalog";
import {
  sql,
  configuration,
  identity,
  entitlement,
  seriesById,
  check,
  Problem,
  now,
  safeUrl,
  encrypt,
  type Runtime,
} from "@/lib/service";
import { checkout, reconcile, cancelPlan, webhook } from "@/lib/payments";
export const dynamic = "force-dynamic";
const ok = (x: unknown) =>
  Response.json(x, { headers: { "Cache-Control": "no-store" } });
const str = (v: any, max: number) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
function cents(v: any, min = 0) {
  check(Number.isInteger(v) && v >= min && v <= 100000000, "Valor inválido.");
  return v as number;
}
function media(v: any, user: string) {
  const u = safeUrl(v);
  if (u) return u;
  const prefix = "media/" + encodeURIComponent(user) + "/";
  return typeof v === "string" &&
    v.startsWith(prefix) &&
    /^[\w.%-]+$/.test(v.slice(prefix.length))
    ? v
    : "";
}
async function handle(req: Request) {
  try {
    const env = bindings as unknown as Runtime,
      url = new URL(req.url),
      path = url.pathname.replace(/^\/api\//, ""),
      user = identity(req, env);
    if (req.method === "POST" && path.startsWith("webhooks/"))
      return ok(await webhook(req, env, path.slice(9)));
    const write = req.method === "POST";
    if (write) {
      const origin = req.headers.get("origin");
      check(!origin || origin === url.origin, "Origem inválida.", 403);
      check(user, "Entre para continuar.", 401);
    }
    const b: any = write && path !== "upload" ? await req.json() : {};
    if (path === "state" && !write) {
      const cfg = await configuration(env);
      const catalog = (
        await sql(
          env,
          "SELECT id,title,genre,synopsis,cover,access,price,status,created,json_array_length(episodes) AS count FROM series WHERE status='published' ORDER BY created DESC",
        ).all()
      ).results;
      const ent = user
        ? await entitlement(env, user.id)
        : { plan: "free", planOrder: null, rentals: [] };
      const favorites = user
        ? (
            await sql(
              env,
              "SELECT series FROM favorites WHERE user=?",
              user.id,
            ).all<{ series: string }>()
          ).results.map((x) => x.series)
        : [];
      const progress = user
        ? (
            await sql(
              env,
              "SELECT series,episode,seconds,updated FROM progress WHERE user=? ORDER BY updated DESC",
              user.id,
            ).all()
          ).results
        : [];
      return ok({
        user: user ? { name: user.name, admin: user.admin } : null,
        catalog: [...originals, ...catalog],
        cfg,
        ...ent,
        favorites,
        progress,
      });
    }
    if (path === "favorite" && write) {
      const s = await seriesById(env, b.id);
      check(s.status === "published", "Série indisponível.");
      if (b.on)
        await sql(
          env,
          "INSERT OR IGNORE INTO favorites(user,series) VALUES(?,?)",
          user!.id,
          b.id,
        ).run();
      else
        await sql(
          env,
          "DELETE FROM favorites WHERE user=? AND series=?",
          user!.id,
          b.id,
        ).run();
      return ok({ ok: true });
    }
    if (path === "progress" && write) {
      const s = await seriesById(env, b.id);
      check(
        s.status === "published" &&
          Number.isInteger(b.episode) &&
          b.episode >= 0 &&
          b.episode < s.episodes.length &&
          Number.isFinite(b.seconds) &&
          b.seconds >= 0,
        "Posição inválida.",
      );
      await sql(
        env,
        "INSERT INTO progress(user,series,episode,seconds,updated) VALUES(?,?,?,?,?) ON CONFLICT(user,series) DO UPDATE SET episode=excluded.episode,seconds=excluded.seconds,updated=excluded.updated",
        user!.id,
        s.id,
        b.episode,
        Math.floor(b.seconds),
        now(),
      ).run();
      return ok({ ok: true });
    }
    if (path.startsWith("watch/") && !write) {
      const [, id, index] = path.split("/");
      const s = await seriesById(env, id);
      const preview = user && (user.admin || s.owner === user.id);
      check(s.status === "published" || preview, "Série indisponível.", 404);
      if (!preview && s.access !== "free") {
        check(user, "Entre para assistir.", 401);
        const ent = await entitlement(env, user.id);
        check(
          s.access === "rent" ? ent.rentals.includes(id) : ent.plan !== "free",
          "Este episódio requer acesso ao título.",
          402,
        );
      }
      if (index === undefined)
        return ok({ episodes: s.episodes.map((e: any) => e.title) });
      const ep = s.episodes[Number(index)];
      check(ep && /^\d+$/.test(index), "Episódio indisponível.", 404);
      if (!ep.src.startsWith("media/"))
        return Response.redirect(new URL(ep.src, url.origin).href, 302);
      const head = await env.BUCKET.head(ep.src);
      check(head, "Arquivo indisponível.", 404);
      const obj = await env.BUCKET.get(ep.src, { range: req.headers });
      check(obj, "Arquivo indisponível.", 404);
      const headers = new Headers({
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "Content-Type": obj.httpMetadata?.contentType || "video/mp4",
        "Content-Length": String(head.size),
      });
      const r = obj.range;
      if (
        r &&
        "offset" in r &&
        "length" in r &&
        r.offset !== undefined &&
        r.length !== undefined
      ) {
        headers.set(
          "Content-Range",
          `bytes ${r.offset}-${r.offset + r.length - 1}/${head.size}`,
        );
        headers.set("Content-Length", String(r.length));
        return new Response(obj.body, { status: 206, headers });
      }
      return new Response(obj.body, { headers });
    }
    if (path === "upload" && write) {
      const type = req.headers.get("content-type")?.split(";")[0] || "";
      check(["video/mp4", "video/webm"].includes(type), "Use MP4 ou WebM.");
      check(
        req.body &&
          (Number(req.headers.get("content-length")) || 0) <= 80 * 1024 * 1024,
        "Tamanho máximo de 80 MB.",
      );
      const key =
        "media/" + encodeURIComponent(user!.id) + "/" + crypto.randomUUID();
      await env.BUCKET.put(key, req.body, {
        httpMetadata: { contentType: type },
      });
      return ok({ key });
    }
    if (path === "orders" && !write) {
      check(user, "Entre para ver suas compras.", 401);
      return ok(
        (
          await sql(
            env,
            "SELECT id,kind,item,state,created,amount FROM orders WHERE user=? AND remote IS NOT NULL ORDER BY created DESC LIMIT 20",
            user.id,
          ).all()
        ).results,
      );
    }
    if (path === "studio" && !write) {
      check(user, "Entre para abrir o estúdio.", 401);
      const rows = (
        await sql(
          env,
          "SELECT * FROM series WHERE owner=? ORDER BY created DESC",
          user.id,
        ).all<any>()
      ).results.map((x) => ({ ...x, episodes: JSON.parse(x.episodes) }));
      const ledger = (
        await sql(
          env,
          "SELECT e.*,s.title FROM earnings e JOIN series s ON s.id=e.series WHERE e.owner=? ORDER BY e.created DESC",
          user.id,
        ).all()
      ).results;
      return ok({ rows, ledger });
    }
    if (path === "series" && write) {
      const title = str(b.title, 100),
        synopsis = str(b.synopsis, 800),
        cover = safeUrl(b.cover);
      check(
        title && synopsis && cover && genres.includes(b.genre),
        "Preencha título, gênero, sinopse e URL HTTPS da capa.",
      );
      check(["free", "plan", "rent"].includes(b.access), "Acesso inválido.");
      const old = b.id ? await seriesById(env, b.id) : null;
      check(
        !old || old.owner === user!.id || user!.admin,
        "Sem permissão.",
        403,
      );
      check(!old || old.owner !== "studio", "Série de demonstração.");
      const owner = old?.owner || user!.id;
      check(
        Array.isArray(b.episodes) &&
          b.episodes.length > 0 &&
          b.episodes.length <= 100,
        "Adicione entre 1 e 100 episódios.",
      );
      const episodes = b.episodes.map((e: any) => ({
        title: str(e.title, 100),
        src: media(e.src, owner) || media(e.src, user!.id),
      }));
      check(
        episodes.every((e: any) => e.title && e.src),
        "Informe título e vídeo de cada episódio.",
      );
      const id = old?.id || crypto.randomUUID(),
        status = user!.admin ? "published" : "pending";
      await sql(
        env,
        "INSERT INTO series(id,owner,title,genre,synopsis,cover,episodes,access,price,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,genre=excluded.genre,synopsis=excluded.synopsis,cover=excluded.cover,episodes=excluded.episodes,access=excluded.access,price=excluded.price,status=excluded.status",
        id,
        owner,
        title,
        b.genre,
        synopsis,
        cover,
        JSON.stringify(episodes),
        b.access,
        b.access === "rent" ? cents(b.price, 100) : 0,
        status,
        old?.created || now(),
      ).run();
      return ok({ id, status });
    }
    if (path === "checkout" && write)
      return ok(await checkout(env, user!, b, url));
    if (path === "reconcile" && write)
      return ok(await reconcile(env, user!, str(b.id, 100)));
    if (path === "cancel" && write)
      return ok(await cancelPlan(env, user!, str(b.id, 100)));
    if (path.startsWith("admin")) {
      check(user?.admin, "Área reservada à administração.", 403);
      if (path === "admin" && !write) {
        const rows = (
          await sql(
            env,
            "SELECT * FROM series ORDER BY created DESC",
          ).all<any>()
        ).results.map((x) => ({ ...x, episodes: JSON.parse(x.episodes) }));
        const keys = (
          await sql(env, "SELECT key FROM settings WHERE key!='public'").all<{
            key: string;
          }>()
        ).results.map((x) => x.key);
        const orders = (
          await sql(
            env,
            "SELECT id,provider,item,kind,amount,state,created FROM orders ORDER BY created DESC LIMIT 50",
          ).all()
        ).results;
        return ok({ rows, keys, orders });
      }
      if (path === "admin/settings" && write) {
        const cfg = await configuration(env),
          actions: D1PreparedStatement[] = [];
        if (b.section === "plans") {
          cfg.plus = cents(b.plus, 100);
          cfg.premium = cents(b.premium, 100);
        } else if (b.section === "ads") {
          check(
            Number.isInteger(b.share) && b.share >= 0 && b.share <= 100,
            "Participação inválida.",
          );
          check(
            !b.googleClient || /^ca-pub-\d{16}$/.test(b.googleClient),
            "ID de editor do Google inválido.",
          );
          check(
            !b.googleSlot || /^\d{10}$/.test(b.googleSlot),
            "Bloco do Google inválido.",
          );
          check(
            Array.isArray(b.ads) && b.ads.length <= 100,
            "Lista de anúncios inválida.",
          );
          const ads = b.ads.map((a: any) => {
            const name = str(a.name, 100),
              image = safeUrl(a.image),
              url = safeUrl(a.url);
            check(
              name && (!a.image || image) && (!a.url || url),
              "Informe o anunciante e URLs HTTPS válidas.",
            );
            return { name, image, url, series: str(a.series, 100) };
          });
          Object.assign(cfg, {
            share: b.share,
            googleClient: str(b.googleClient, 40),
            googleSlot: str(b.googleSlot, 20),
            ads,
          });
        } else if (b.section === "gateways") {
          check(
            ["", "stripe", "asaas"].includes(b.gateway),
            "Gateway inválido.",
          );
          cfg.gateway = b.gateway;
          cfg.asaasSandbox = !!b.asaasSandbox;
          for (const k of [
            "stripe_key",
            "stripe_hook",
            "asaas_key",
            "asaas_hook",
            "asaas_test_key",
            "asaas_test_hook",
          ]) {
            if (b[k])
              actions.push(
                sql(
                  env,
                  "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                  k,
                  await encrypt(env, str(b[k], 1000)),
                ),
              );
          }
          const prefix =
            cfg.gateway === "asaas" && cfg.asaasSandbox
              ? "asaas_test"
              : cfg.gateway;
          if (prefix)
            for (const suffix of ["_key", "_hook"]) {
              const k = prefix + suffix;
              check(
                b[k] ||
                  (await sql(
                    env,
                    "SELECT key FROM settings WHERE key=?",
                    k,
                  ).first()),
                "Informe a chave de API e o segredo do webhook para habilitar o provedor.",
              );
            }
        } else throw new Problem(400, "Configuração inválida.");
        actions.push(
          sql(
            env,
            "INSERT INTO settings(key,value) VALUES('public',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            JSON.stringify(cfg),
          ),
        );
        await env.DB.batch(actions);
        return ok({ ok: true });
      }
      if (path === "admin/moderate" && write) {
        check(
          ["published", "rejected", "pending"].includes(b.status),
          "Status inválido.",
        );
        await sql(
          env,
          "UPDATE series SET status=? WHERE id=?",
          b.status,
          b.id,
        ).run();
        return ok({ ok: true });
      }
      if (path === "admin/earnings" && write) {
        const s = await seriesById(env, b.series),
          desc = str(b.description, 160),
          ref = str(b.reference, 100);
        check(
          s.owner !== "studio" && desc && ref,
          "Selecione uma série e informe a referência e a descrição do repasse.",
        );
        const gross = cents(b.gross, 1),
          { share } = await configuration(env);
        const result = await sql(
          env,
          "INSERT OR IGNORE INTO earnings(id,owner,series,description,gross,percent,amount,created) VALUES(?,?,?,?,?,?,?,?)",
          s.id + ":" + ref,
          s.owner,
          s.id,
          desc,
          gross,
          share,
          Math.round((gross * share) / 100),
          now(),
        ).run();
        check(result.meta.changes > 0, "Este repasse já foi lançado.", 409);
        return ok({ ok: true });
      }
    }
    return ok({ error: "Rota desconhecida." });
  } catch (e) {
    if (e instanceof Problem)
      return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof SyntaxError)
      return Response.json({ error: "Dados inválidos." }, { status: 400 });
    console.error(
      "CineDrama request failed",
      e instanceof Error ? e.name : "unknown",
    );
    return Response.json(
      { error: "Não foi possível concluir a operação. Tente novamente." },
      { status: 500 },
    );
  }
}
export const GET = handle;
export const POST = handle;
