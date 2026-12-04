"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Plus, X, Upload, Film, Wallet, Clapperboard } from "lucide-react";
import { genres, currency, type Episode } from "@/lib/catalog";
import { api, message, login, type State } from "./client";
export type PanelProps = {
  state: State;
  reload: () => Promise<State>;
  notify: (msg: string) => void;
};
export const statusLabel: Record<string, string> = {
  published: "Publicada",
  pending: "Em revisão",
  rejected: "Recusada",
  paid: "Pago",
  canceled: "Cancelado",
};
export function SeriesForm({
  existing,
  admin,
  close,
  complete,
}: {
  existing?: any;
  admin: boolean;
  close: () => void;
  complete: () => void;
}) {
  const empty = {
    title: "",
    genre: "Romance",
    synopsis: "",
    cover: "",
    access: "free",
    price: 0,
    episodes: [{ title: "", src: "" }],
  };
  const [f, setForm] = useState({ ...empty, ...existing }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const set = (k: string, v: any) => setForm((x: any) => ({ ...x, [k]: v }));
  const setEp = (i: number, k: string, v: string) =>
    setForm((x: any) => ({
      ...x,
      episodes: x.episodes.map((ep: Episode, n: number) =>
        n === i ? { ...ep, [k]: v } : ep,
      ),
    }));
  async function upload(file: File | undefined, i: number) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (file.size > 80 * 1024 * 1024)
        throw Error("O limite por episódio é 80 MB.");
      const u = URL.createObjectURL(file);
      try {
        const v = document.createElement("video");
        v.preload = "metadata";
        await new Promise<void>((yes, no) => {
          v.onloadedmetadata = () =>
            v.videoHeight > v.videoWidth
              ? yes()
              : no(Error("Selecione um vídeo vertical."));
          v.onerror = () => no(Error("Formato de vídeo inválido."));
          v.src = u;
        });
      } finally {
        URL.revokeObjectURL(u);
      }
      const response = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        }),
        result = (await response.json()) as { error?: string; key: string };
      if (!response.ok) throw Error(result.error || "Falha no envio.");
      setEp(i, "src", result.key);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("series", f);
      complete();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="overlay">
      <form
        className="dialog wide-form"
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label="Editar série"
      >
        <button
          type="button"
          className="icon-btn close"
          onClick={close}
          aria-label="Fechar"
        >
          <X />
        </button>
        <div className="eyebrow">
          <span />
          ESTÚDIO
        </div>
        <h2>{existing ? "Editar série" : "Nova série"}</h2>
        <label>
          Título
          <input
            required
            maxLength={100}
            value={f.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>
        <div className="form-grid">
          <label>
            Gênero
            <select
              value={f.genre}
              onChange={(e) => set("genre", e.target.value)}
            >
              {genres.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Acesso
            <select
              value={f.access}
              onChange={(e) => set("access", e.target.value)}
            >
              <option value="free">Gratuito</option>
              <option value="plan">Assinatura</option>
              <option value="rent">Aluguel por 48 horas</option>
            </select>
          </label>
        </div>
        {f.access === "rent" && (
          <label>
            Valor do aluguel (R$)
            <input
              type="number"
              step=".01"
              min="1"
              required
              defaultValue={(f.price || 0) / 100}
              onChange={(e) => set("price", Math.round(+e.target.value * 100))}
            />
          </label>
        )}
        <label>
          Sinopse
          <textarea
            maxLength={800}
            required
            value={f.synopsis}
            onChange={(e) => set("synopsis", e.target.value)}
          />
        </label>
        <label>
          URL da capa
          <input
            type="url"
            required
            pattern="https://.*"
            value={f.cover}
            placeholder="https://…"
            onChange={(e) => set("cover", e.target.value)}
          />
        </label>
        <h3>Episódios verticais</h3>
        {f.episodes.map((ep: Episode, i: number) => (
          <fieldset key={i}>
            <legend>Episódio {i + 1}</legend>
            <label>
              Título do episódio
              <input
                required
                value={ep.title}
                onChange={(e) => setEp(i, "title", e.target.value)}
              />
            </label>
            <label>
              URL do vídeo ou arquivo enviado
              <input
                required
                value={ep.src}
                placeholder="https://…/episodio.mp4"
                onChange={(e) => setEp(i, "src", e.target.value)}
              />
            </label>
            <div className="actions">
              <label className="upload-label">
                <Upload size={15} />
                Enviar MP4 ou WebM
                <input
                  disabled={busy}
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => upload(e.target.files?.[0], i)}
                />
              </label>
              {f.episodes.length > 1 && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() =>
                    set(
                      "episodes",
                      f.episodes.filter((_: Episode, n: number) => n !== i),
                    )
                  }
                >
                  Remover
                </button>
              )}
            </div>
          </fieldset>
        ))}
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            set("episodes", [...f.episodes, { title: "", src: "" }])
          }
        >
          <Plus size={16} />
          Adicionar episódio
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="form-footer">
          <button type="button" className="button secondary" onClick={close}>
            Fechar
          </button>
          <button disabled={busy} className="button primary">
            {busy
              ? "Processando…"
              : admin
                ? "Publicar série"
                : "Enviar para revisão"}
          </button>
        </div>
      </form>
    </div>
  );
}
export default function Studio({ state, reload, notify }: PanelProps) {
  const [rows, setRows] = useState<any[]>([]),
    [ledger, setLedger] = useState<any[]>([]),
    [edit, setEdit] = useState<any>(null),
    [tab, setTab] = useState("series");
  async function load() {
    const r = await api("studio");
    setRows(r.rows);
    setLedger(r.ledger);
  }
  useEffect(() => {
    if (state.user) load().catch((e) => notify(message(e)));
  }, [state.user?.name]);
  if (!state.user)
    return (
      <section className="view">
        <h1>Estúdio do criador</h1>
        <div className="empty">
          <Clapperboard />
          <h3>Publique sua primeira série</h3>
          <p>
            Entre para enviar episódios verticais e acompanhar os repasses de
            anúncios.
          </p>
          <button className="button primary" onClick={login}>
            Entrar no estúdio
          </button>
        </div>
      </section>
    );
  return (
    <section className="view">
      <div className="section-head">
        <h1>Estúdio do criador</h1>
        <button className="button primary" onClick={() => setEdit({})}>
          <Plus size={16} />
          Nova série
        </button>
      </div>
      <div className="chips">
        <button
          className={tab === "series" ? "active" : ""}
          onClick={() => setTab("series")}
        >
          <Film size={15} />
          Minhas séries
        </button>
        <button
          className={tab === "wallet" ? "active" : ""}
          onClick={() => setTab("wallet")}
        >
          <Wallet size={15} />
          Carteira
        </button>
      </div>
      {tab === "series" ? (
        <div className="panel">
          {rows.length ? (
            rows.map((r) => (
              <div className="data-row" key={r.id}>
                <div>
                  <strong>{r.title}</strong>
                  <small>
                    {statusLabel[r.status]} · {r.episodes.length} episódios
                    {r.access === "rent" ? " · " + currency(r.price) : ""}
                  </small>
                </div>
                <button className="button secondary" onClick={() => setEdit(r)}>
                  Editar
                </button>
              </div>
            ))
          ) : (
            <p>Você ainda não publicou séries.</p>
          )}
        </div>
      ) : (
        <>
          <div className="panel balance">
            <small>Participação acumulada em anúncios</small>
            <h2>{currency(ledger.reduce((sum, r) => sum + r.amount, 0))}</h2>
            <p>
              Participação atual · {state.cfg.share}% da receita apurada por
              série.
            </p>
          </div>
          <h2>Extrato</h2>
          <div className="panel">
            {ledger.length ? (
              ledger.map((r) => (
                <div className="data-row" key={r.id}>
                  <div>
                    <strong>{r.title}</strong>
                    <small>
                      {r.description} · {r.percent}% ·{" "}
                      {new Date(r.created * 1000).toLocaleDateString("pt-BR")}
                    </small>
                  </div>
                  <b>+ {currency(r.amount)}</b>
                </div>
              ))
            ) : (
              <p>Os repasses registrados aparecerão aqui.</p>
            )}
          </div>
        </>
      )}
      {edit && (
        <SeriesForm
          existing={edit.id ? edit : null}
          admin={state.user.admin}
          close={() => setEdit(null)}
          complete={() => {
            setEdit(null);
            Promise.all([load(), reload()]).catch((e) => notify(message(e)));
            notify(
              state.user!.admin
                ? "Série publicada."
                : "Série enviada para revisão.",
            );
          }}
        />
      )}
    </section>
  );
}
