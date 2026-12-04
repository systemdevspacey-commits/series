"use client";
import { useState, useEffect, type FormEvent } from "react";
import { Plus, ShieldCheck } from "lucide-react";
import Player from "./player";
import { api, message, login } from "./client";
import { currency } from "@/lib/catalog";
import { SeriesForm, statusLabel, type PanelProps } from "./studio";
export default function Admin({ state, reload, notify }: PanelProps) {
  const [tab, setTab] = useState("Catálogo"),
    [data, setData] = useState<{ rows: any[]; keys: string[]; orders: any[] }>({
      rows: [],
      keys: [],
      orders: [],
    }),
    [edit, setEdit] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [sandbox, setSandbox] = useState(state.cfg.asaasSandbox),
    [rev, setRevision] = useState(0),
    [ads, setAds] = useState(state.cfg.ads),
    [review, setReview] = useState<any>(null);
  async function load() {
    setData(await api("admin"));
  }
  useEffect(() => {
    setAds(state.cfg.ads);
    setSandbox(state.cfg.asaasSandbox);
  }, [state.cfg]);
  useEffect(() => {
    if (state.user?.admin) load().catch((e) => notify(message(e)));
  }, [state.user?.admin]);
  if (!state.user?.admin)
    return (
      <section className="view">
        <h1>Administração</h1>
        <div className="empty">
          <ShieldCheck />
          <h3>Acesso administrativo</h3>
          <p>Entre com a conta responsável pelo catálogo.</p>
          {!state.user && (
            <button className="button secondary" onClick={login}>
              Entrar
            </button>
          )}
        </div>
      </section>
    );
  const c = state.cfg;
  async function action(path: string, b: any) {
    setBusy(true);
    try {
      await api(path, b);
      await Promise.all([load(), reload()]);
      setRevision((v) => v + 1);
      notify("Alterações salvas.");
      return true;
    } catch (e) {
      notify(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>, section: string) {
    e.preventDefault();
    const form = e.currentTarget,
      d: any = Object.fromEntries(new FormData(form));
    if (section === "ads") {
      d.share = +d.share;
      d.ads = ads;
    }
    if (section === "plans") {
      d.plus = Math.round(d.plus * 100);
      d.premium = Math.round(d.premium * 100);
    }
    if (section === "gateways") d.asaasSandbox = sandbox;
    if (section === "earnings") {
      d.gross = Math.round(d.gross * 100);
      if (await action("admin/earnings", d)) form.reset();
    } else await action("admin/settings", { ...d, section });
  }
  const submitButton = (
    <button className="button primary" disabled={busy}>
      {busy ? "Salvando…" : "Salvar alterações"}
    </button>
  );
  const keyField = (id: string, label: string) => (
    <label key={id}>
      {label}
      <input
        type="password"
        autoComplete="new-password"
        name={id}
        placeholder={
          data.keys.includes(id)
            ? "Configurada · digite para substituir"
            : "Inserir credencial"
        }
      />
    </label>
  );
  return (
    <section className="view">
      <div className="section-head">
        <h1>Administração</h1>
        <button className="button primary" onClick={() => setEdit({})}>
          <Plus size={15} />
          Publicar série
        </button>
      </div>
      <div className="chips">
        {["Catálogo", "Planos", "Anúncios", "Pagamentos", "Repasses"].map(
          (t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ),
        )}
      </div>
      {tab === "Catálogo" && (
        <div className="panel">
          <h2>Moderação de séries</h2>
          {data.rows.length ? (
            data.rows.map((r) => (
              <div className="data-row" key={r.id}>
                <div>
                  <b>{r.title}</b>
                  <small>
                    {statusLabel[r.status]} · {r.genre}
                  </small>
                </div>
                <div className="actions">
                  <button
                    className="text-button"
                    onClick={() => setReview({ ...r, count: r.episodes.length })}
                  >
                    Revisar vídeo
                  </button>
                  <button className="text-button" onClick={() => setEdit(r)}>
                    Editar
                  </button>
                  {r.status !== "published" && (
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() =>
                        action("admin/moderate", {
                          id: r.id,
                          status: "published",
                        })
                      }
                    >
                      Aprovar
                    </button>
                  )}
                  {r.status !== "rejected" && (
                    <button
                      className="button secondary"
                      disabled={busy}
                      onClick={() =>
                        action("admin/moderate", {
                          id: r.id,
                          status: "rejected",
                        })
                      }
                    >
                      {r.status === "published" ? "Retirar" : "Recusar"}
                    </button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <p>
              As séries enviadas pelos criadores aparecerão aqui para revisão.
            </p>
          )}
        </div>
      )}
      {tab === "Planos" && (
        <form
          key={rev}
          className="panel settings-form"
          onSubmit={(e) => submit(e, "plans")}
        >
          <h2>Preços mensais</h2>
          <p>
            O plano gratuito inclui anúncios. Os valores abaixo se aplicam a
            novas assinaturas.
          </p>
          <div className="form-grid">
            <label>
              Plus com anúncios (R$)
              <input
                name="plus"
                type="number"
                min="1"
                step=".01"
                required
                defaultValue={c.plus / 100}
              />
            </label>
            <label>
              Premium sem anúncios (R$)
              <input
                name="premium"
                type="number"
                min="1"
                step=".01"
                required
                defaultValue={c.premium / 100}
              />
            </label>
          </div>
          {submitButton}
        </form>
      )}
      {tab === "Anúncios" && (
        <form
          key={rev}
          className="panel settings-form"
          onSubmit={(e) => submit(e, "ads")}
        >
          <h2>Google AdSense</h2>
          <div className="form-grid">
            <label>
              ID do editor
              <input
                name="googleClient"
                defaultValue={c.googleClient}
                placeholder="ca-pub-0000000000000000"
              />
            </label>
            <label>
              ID do bloco
              <input
                name="googleSlot"
                defaultValue={c.googleSlot}
                placeholder="0000000000"
              />
            </label>
          </div>
          <h2>Anúncios próprios</h2>
          {ads.map((ad, i) => (
            <fieldset key={i}>
              <legend>Anúncio {i + 1}</legend>
              {(["name", "image", "url"] as const).map((field, k) => (
                <label key={field}>
                  {["Nome do anunciante", "URL da imagem", "URL de destino"][k]}
                  <input
                    required={field === "name"}
                    type={field === "name" ? "text" : "url"}
                    value={ad[field]}
                    onChange={(e) =>
                      setAds(
                        ads.map((a, n) =>
                          n === i ? { ...a, [field]: e.target.value } : a,
                        ),
                      )
                    }
                  />
                </label>
              ))}
              <label>
                Exibir na série
                <select
                  value={ad.series}
                  onChange={(e) =>
                    setAds(
                      ads.map((a, n) =>
                        n === i ? { ...a, series: e.target.value } : a,
                      ),
                    )
                  }
                >
                  <option value="">Todas as séries</option>
                  {state.catalog.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="text-button"
                onClick={() => setAds(ads.filter((_, n) => n !== i))}
              >
                Remover anúncio
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            className="button secondary"
            onClick={() =>
              setAds([...ads, { name: "", image: "", url: "", series: "" }])
            }
          >
            <Plus size={14} />
            Adicionar anúncio
          </button>
          <label>
            Participação do criador (%)
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              name="share"
              defaultValue={c.share}
              required
            />
          </label>
          {submitButton}
        </form>
      )}
      {tab === "Pagamentos" && (
        <>
          <form
            key={rev}
            className="panel settings-form"
            onSubmit={(e) => submit(e, "gateways")}
          >
            <h2>Provedor de pagamentos</h2>
            <label>
              Checkout habilitado
              <select name="gateway" defaultValue={c.gateway}>
                <option value="">Desabilitado</option>
                <option value="stripe">Stripe</option>
                <option value="asaas">Asaas</option>
              </select>
            </label>
            <h3>Stripe</h3>
            <div className="form-grid">
              {keyField("stripe_key", "Chave secreta da API")}
              {keyField("stripe_hook", "Segredo de assinatura do webhook")}
            </div>
            <small>
              Webhook · {typeof window !== "undefined" ? location.origin : ""}
              /api/webhooks/stripe
            </small>
            <h3>Asaas</h3>
            <label>
              Ambiente
              <select
                value={sandbox ? "test" : "live"}
                onChange={(e) => setSandbox(e.target.value === "test")}
              >
                <option value="test">Sandbox</option>
                <option value="live">Produção</option>
              </select>
            </label>
            <div className="form-grid">
              {keyField(
                (sandbox ? "asaas_test" : "asaas") + "_key",
                "Chave de API Asaas",
              )}
              {keyField(
                (sandbox ? "asaas_test" : "asaas") + "_hook",
                "Token de autenticação do webhook",
              )}
            </div>
            <small>
              Webhook · {typeof window !== "undefined" ? location.origin : ""}
              /api/webhooks/{sandbox ? "asaas_test" : "asaas"}
            </small>
            {submitButton}
          </form>
          <div className="panel">
            <h2>Últimos pagamentos</h2>
            {data.orders.length ? (
              data.orders.map((o) => (
                <div className="data-row" key={o.id}>
                  <div>
                    <b>{o.kind === "rent" ? "Aluguel" : "Assinatura"}</b>
                    <small>
                      {o.provider} ·{" "}
                      {new Date(o.created * 1000).toLocaleDateString("pt-BR")}
                    </small>
                  </div>
                  <span>
                    {currency(o.amount)} ·{" "}
                    {o.state === "pending"
                      ? "Aguardando"
                      : statusLabel[o.state]}
                  </span>
                </div>
              ))
            ) : (
              <p>Nenhuma cobrança registrada.</p>
            )}
          </div>
        </>
      )}
      {tab === "Repasses" && (
        <form
          className="panel settings-form"
          onSubmit={(e) => submit(e, "earnings")}
        >
          <h2>Registrar receita de anúncios</h2>
          <p>
            Informe a receita confirmada no relatório do anunciante. A carteira
            do criador recebe {c.share}% do valor lançado.
          </p>
          <label>
            Série
            <select name="series" required defaultValue="">
              <option disabled value="">
                Selecione uma série
              </option>
              {data.rows.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <div className="form-grid">
            <label>
              Receita apurada (R$)
              <input name="gross" type="number" step=".01" min=".01" required />
            </label>
            <label>
              Referência única do relatório
              <input name="reference" required />
            </label>
          </div>
          <label>
            Descrição do período
            <input name="description" required />
          </label>
          <button
            className="button primary"
            disabled={busy || !data.rows.length}
          >
            Registrar repasse
          </button>
        </form>
      )}
      {review && (
        <Player
          s={review}
          state={state}
          close={() => setReview(null)}
          notify={notify}
          preview
        />
      )}
      {edit && (
        <SeriesForm
          existing={edit.id ? edit : null}
          admin
          close={() => setEdit(null)}
          complete={() => {
            setEdit(null);
            Promise.all([load(), reload()]).catch((e) => notify(message(e)));
            notify("Série publicada.");
          }}
        />
      )}
    </section>
  );
}
