"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  House,
  Flame,
  Bookmark,
  History,
  Clapperboard,
  SlidersHorizontal,
  Crown,
  Search,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Play,
  Plus,
  Check,
  Menu,
  X,
  Layers,
  Smartphone,
  Film,
  LayoutGrid,
  UserRound,
  LogOut,
  Ticket,
} from "lucide-react";
import {
  originals,
  genres,
  defaults,
  currency,
  planNames,
  type Series,
} from "@/lib/catalog";
import { api, localList, setLocal, login, message, type State } from "./client";
import Player from "./player";
import Studio from "./studio";
import Admin from "./admin";
const base: State = {
  catalog: originals,
  cfg: defaults,
  user: null,
  plan: "free",
  planOrder: null,
  rentals: [],
  favorites: [],
  progress: [],
};
const pages: Record<string, string> = {
  home: "Início",
  catalog: "Catálogo",
  trending: "Em alta",
  favorites: "Minha lista",
  history: "Histórico",
  plans: "Planos",
  studio: "Estúdio do criador",
  admin: "Administração",
  account: "Minha conta",
};
const picks = [
  "entre",
  "pacto",
  "ultimo",
  "coroa",
  "segredo",
  "amanha",
  "ecos",
];
const highlights = ["ecos", "entre", "coroa"];
export default function Cinema() {
  const [state, setState] = useState<State>(base),
    [page, setPage] = useState("home"),
    [genre, setGenre] = useState("Todos"),
    [search, setSearch] = useState(""),
    [slide, setSlide] = useState(0),
    [drawer, setDrawer] = useState(false),
    [profile, setProfile] = useState(false),
    [detail, setDetail] = useState<Series | null>(null),
    [playing, setPlaying] = useState<Series | null>(null),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [billing, setBilling] = useState(""),
    [orders, ordersSet] = useState<any[]>([]);
  const input = useRef<HTMLInputElement>(null),
    toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    accountMenu = useRef<HTMLDivElement>(null);
  function note(t: string) {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4200);
  }
  async function reload() {
    const x: State = await api("state");
    if (!x.user) {
      x.favorites = localList("favorites");
      x.progress = localList("progress");
    }
    setState(x);
    return x;
  }
  useEffect(() => {
    reload().catch((e) => note(message(e)));
    const locationPage = () => {
      const v = location.hash.slice(1).split("?")[0];
      setPage(v in pages ? v : "home");
      setProfile(false);
      setDrawer(false);
      setDetail(null);
      setPlaying(null);
      setGenre("Todos");
      setSearch("");
      window.scrollTo(0, 0);
    };
    locationPage();
    window.addEventListener("hashchange", locationPage);
    const keys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "Escape") {
        setDetail(null);
        setPlaying(null);
        setDrawer(false);
        setProfile(false);
        setBilling("");
      }
    };
    document.addEventListener("keydown", keys);
    const params = new URLSearchParams(location.search);
    const id = params.get("pedido");
    if (id) {
      api("reconcile", { id })
        .then((r) => {
          note(
            r.state === "paid"
              ? "Pagamento confirmado. Acesso liberado."
              : "Pagamento aguardando confirmação.",
          );
          return reload();
        })
        .catch((e) => note(message(e)));
    } else if (params.has("cancelado")) note("Checkout cancelado.");
    if (id || params.has("cancelado"))
      history.replaceState(null, "", location.pathname + location.hash);
    return () => {
      window.removeEventListener("hashchange", locationPage);
      document.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    if (!profile) return;
    const close = (e: MouseEvent) => {
      if (!accountMenu.current?.contains(e.target as Node)) setProfile(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [profile]);
  useEffect(() => {
    document.body.style.overflow =
      playing || detail || billing || drawer ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [playing, detail, billing, drawer]);
  useEffect(() => {
    if (page === "account" && state.user)
      api("orders")
        .then(ordersSet)
        .catch((e) => note(message(e)));
  }, [page, state.user?.name]);
  async function checkOrder(id: string) {
    setBusy(true);
    try {
      const result = await api("reconcile", { id });
      await reload();
      ordersSet(await api("orders"));
      note(
        result.state === "paid"
          ? "Pagamento confirmado."
          : "Situação consultada no provedor.",
      );
    } catch (e) {
      note(message(e));
    } finally {
      setBusy(false);
    }
  }
  function go(p: string) {
    if (page === p) {
      setSearch("");
      setGenre("Todos");
      setDrawer(false);
      setProfile(false);
      setDetail(null);
    } else location.hash = p;
  }
  async function favorite(s: Series) {
    const on = !state.favorites.includes(s.id);
    try {
      if (state.user) await api("favorite", { id: s.id, on });
      setState((prev) => {
        const f = on
          ? [...new Set([...prev.favorites, s.id])]
          : prev.favorites.filter((x) => x !== s.id);
        if (!prev.user) setLocal("favorites", f);
        return { ...prev, favorites: f };
      });
      note(
        on ? "Série adicionada à sua lista." : "Série removida da sua lista.",
      );
    } catch (e) {
      note(message(e));
    }
  }
  const marked = (s: Series) => state.favorites.includes(s.id);
  function watch(s: Series) {
    if (s.access === "rent" && !state.rentals.includes(s.id)) {
      setDetail(s);
      return;
    }
    if (s.access === "plan" && state.plan === "free") {
      setDetail(null);
      go("plans");
      return;
    }
    setDetail(null);
    setPlaying(s);
  }
  async function pay(kind: string, item: string) {
    if (!state.user) return login();
    setBusy(true);
    try {
      const r = await api("checkout", { kind, item });
      location.assign(r.url);
    } catch (e) {
      note(message(e));
      setBusy(false);
    }
  }
  const link = (p: string, label: string, icon: ReactNode) => (
    <a
      key={p}
      href={"#" + p}
      onClick={() => {
        setDrawer(false);
        setProfile(false);
        if (p === page) {
          setSearch("");
          setGenre("Todos");
        }
      }}
      className={"nav-item " + (page === p ? "selected" : "")}
      aria-current={page === p ? "page" : undefined}
    >
      {icon}
      <span>{label}</span>
    </a>
  );
  const highlight =
    state.catalog.find((s) => s.id === highlights[slide]) || originals[0];
  const sorted = [...state.catalog].sort((a, b) => {
    const ia = picks.indexOf(a.id),
      ib = picks.indexOf(b.id);
    return (ia < 0 ? -1 : ia) - (ib < 0 ? -1 : ib);
  });
  const home = page === "home" && !search.trim(),
    browse =
      home ||
      ["catalog", "trending", "favorites", "history"].includes(page) ||
      !!search.trim();
  let list = sorted;
  if (page === "favorites" && !search) list = list.filter((x) => marked(x));
  if (page === "history" && !search)
    list = [...state.progress]
      .sort((a, b) => b.updated - a.updated)
      .map((p) => state.catalog.find((s) => s.id === p.series))
      .filter((x): x is Series => !!x);
  const norm = (s: string) =>
    s
      .toLocaleLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  list = list.filter(
    (x) =>
      (genre === "Todos" || genre === x.genre) &&
      (!search || norm(x.title + " " + x.genre).includes(norm(search.trim()))),
  );
  const poster = (s: Series) => {
    const progress = state.progress.find((x) => x.series === s.id);
    return (
      <article className="poster" key={s.id}>
        <div className="poster-art">
          <button
            className="cover-button"
            aria-label={"Ver " + s.title}
            onClick={() => setDetail(s)}
          >
            <img loading="lazy" src={s.cover} alt="" />
            <span className="poster-shade" />
            <span className="poster-play">
              <Play fill="currentColor" size={22} />
            </span>
            <span className="ep-tag">
              <Layers size={12} />
              {s.count} EP
            </span>
            {s.access === "rent" && <span className="rent-tag">Aluguel</span>}
          </button>
          <button
            aria-label={(marked(s) ? "Remover " : "Salvar ") + s.title}
            className={"save-card " + (marked(s) ? "saved" : "")}
            onClick={() => favorite(s)}
          >
            <Bookmark size={16} fill={marked(s) ? "currentColor" : "none"} />
          </button>
        </div>
        <button className="poster-title" onClick={() => setDetail(s)}>
          {s.title}
        </button>
        <div className="poster-meta">
          {s.genre}
          {page === "history" && progress
            ? " · Ep. " + (progress.episode + 1)
            : ""}
        </div>
      </article>
    );
  };
  const cards = (items: Series[]) =>
    items.length ? (
      <div className="poster-grid">{items.map(poster)}</div>
    ) : (
      <div className="empty">
        <Film />
        <h3>
          {page === "favorites"
            ? "Sua lista começa aqui"
            : page === "history"
              ? "Seu histórico está vazio"
              : "Nenhuma série encontrada"}
        </h3>
        <p>
          {page === "favorites"
            ? "Toque no marcador de uma série para salvá-la."
            : page === "history"
              ? "Os episódios que você assistir aparecem aqui."
              : "Experimente outro gênero ou título."}
        </p>
        <button className="button secondary" onClick={() => go("catalog")}>
          Explorar catálogo
        </button>
      </div>
    );
  return (
    <div className="shell">
      {drawer && (
        <button
          className="backdrop"
          aria-label="Fechar menu"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className={"sidebar " + (drawer ? "open" : "")}>
        <a className="brand" href="#home" aria-label="CineDrama, início">
          <img src="/favicon.svg" alt="" />
          Cine<span>Drama</span>
        </a>
        <button
          className="mobile-close icon-btn"
          aria-label="Fechar menu"
          onClick={() => setDrawer(false)}
        >
          <X />
        </button>
        <nav>
          <div className="nav-label">Descobrir</div>
          {link("home", "Início", <House />)}
          {link("catalog", "Catálogo", <LayoutGrid />)}
          {link("trending", "Em alta", <Flame />)}
          <div className="nav-label">Biblioteca</div>
          {link("favorites", "Minha lista", <Bookmark />)}
          {link("history", "Histórico", <History />)}
          <div className="nav-label">Produção</div>
          {link("studio", "Área do criador", <Clapperboard />)}
          {state.user?.admin &&
            link("admin", "Administração", <SlidersHorizontal />)}
        </nav>
        <div className="side-bottom">
          <button className="plan-tile" onClick={() => go("plans")}>
            <span className="plan-icon">
              <Crown size={18} />
            </span>
            <span>
              <strong>Planos CineDrama</strong>
              <small>Conhecer planos</small>
            </span>
            <ChevronRight size={14} />
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="top">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-btn"
              aria-label="Abrir menu"
              onClick={() => setDrawer(true)}
            >
              <Menu />
            </button>
            <span className="desktop-crumb">
              CineDrama <ChevronRight size={13} />
            </span>
            <b>{pages[page]}</b>
          </div>
          <div className="top-right">
            <label className="search">
              <Search size={17} />
              <input
                ref={input}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setGenre("Todos");
                }}
                placeholder="Buscar séries..."
                aria-label="Buscar séries"
              />
              {search ? (
                <button aria-label="Limpar busca" onClick={() => setSearch("")}>
                  <X size={14} />
                </button>
              ) : (
                <kbd>Ctrl K</kbd>
              )}
            </label>
            <div className="profile-wrap" ref={accountMenu}>
              <button
                className="profile-btn"
                aria-expanded={profile}
                aria-label="Menu da conta"
                onClick={() => setProfile(!profile)}
              >
                <span className="avatar">
                  {(state.user?.name || "C").slice(0, 1).toUpperCase()}
                </span>
                <ChevronDown size={14} />
              </button>
              {profile && (
                <div className="dropdown">
                  <strong>{state.user?.name || "Visitante"}</strong>
                  {link("account", "Minha conta", <UserRound />)}
                  {link("plans", "Meu plano", <Ticket />)}
                  {state.user ? (
                    <a href="/signout-with-chatgpt?return_to=/" target="_top">
                      <LogOut size={15} /> Sair
                    </a>
                  ) : (
                    <button onClick={login}>Entrar</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="content">
          {home && (
            <section aria-label="Destaques" className={"hero slide-" + slide}>
              <img
                className="hero-art"
                key={highlight.id}
                src={highlight.cover}
                alt=""
                fetchPriority="high"
              />
              <div className="hero-scrim" />
              <div className="hero-copy" key={"text" + highlight.id}>
                <div className="original">
                  <span className="live-dash" />
                  ORIGINAL CINEDRAMA
                </div>
                <h1>
                  {slide === 0 ? (
                    <>
                      Ecos da
                      <br />
                      <em>Meia-Noite</em>
                    </>
                  ) : (
                    highlight.title
                  )}
                </h1>
                <div className="hero-meta">
                  <span className="genre-tag">{highlight.genre}</span>
                  <i />
                  2026
                  <i />
                  {highlight.count} episódios{" "}
                  <span className="format-tag">
                    <Smartphone size={12} />
                    9:16
                  </span>
                </div>
                <p>{highlight.synopsis}</p>
                <div className="actions">
                  <button
                    className="button primary"
                    onClick={() => watch(highlight)}
                  >
                    <Play size={16} fill="currentColor" />
                    Assistir agora
                  </button>
                  <button
                    className="button glass"
                    onClick={() => favorite(highlight)}
                  >
                    {marked(highlight) ? (
                      <Check size={18} />
                    ) : (
                      <Plus size={18} />
                    )}
                    Minha lista
                  </button>
                </div>
              </div>
              <div className="slide-controls">
                <button
                  aria-label="Destaque anterior"
                  onClick={() => setSlide((slide + 2) % 3)}
                >
                  <ChevronLeft size={17} />
                </button>
                <span>
                  0{slide + 1}
                  <small> / 03</small>
                </span>
                <button
                  aria-label="Próximo destaque"
                  onClick={() => setSlide((slide + 1) % 3)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </section>
          )}
          {browse && (
            <section className={home ? "shelf" : "view"}>
              <div className="section-head">
                <div>
                  {home ? (
                    <div className="eyebrow">
                      <span />
                      SELEÇÃO CINEDRAMA
                    </div>
                  ) : null}
                  <h2>
                    {search
                      ? "Resultados da busca"
                      : home
                        ? "Em alta agora"
                        : pages[page]}
                  </h2>
                </div>
                {home && (
                  <button
                    className="text-button"
                    onClick={() => go("trending")}
                  >
                    Ver todos <ChevronRight size={16} />
                  </button>
                )}
              </div>
              {!["favorites", "history"].includes(page) && (
                <div className="chips">
                  {["Todos", ...genres].map((g) => (
                    <button
                      key={g}
                      className={genre === g ? "active" : ""}
                      onClick={() => setGenre(g)}
                    >
                      {g === "Todos" && <LayoutGrid size={14} />} {g}
                    </button>
                  ))}
                </div>
              )}
              {cards(home ? list.slice(0, 6) : list)}
            </section>
          )}
          {home && state.progress.length > 0 && (
            <section className="shelf">
              <div className="section-head">
                <h2>Continuar assistindo</h2>
                <button className="text-button" onClick={() => go("history")}>
                  Histórico <ChevronRight size={16} />
                </button>
              </div>
              {cards(
                state.progress
                  .map((p) => state.catalog.find((s) => s.id === p.series))
                  .filter((x): x is Series => !!x)
                  .slice(0, 6),
              )}
            </section>
          )}
          {!search && page === "plans" && (
            <section className="view">
              <div className="eyebrow">
                <span />
                ASSINATURAS
              </div>
              <h1>Planos CineDrama</h1>
              <div className="plan-grid">
                {["free", "plus", "premium"].map((p) => (
                  <article
                    className={
                      "panel plan-card " + (p === "premium" ? "premium" : "")
                    }
                    key={p}
                  >
                    <Crown />
                    <h2>{planNames[p]}</h2>
                    <strong>
                      {currency(
                        p === "free" ? 0 : state.cfg[p as "plus" | "premium"],
                      )}
                    </strong>
                    <small>por mês</small>
                    <p>
                      {p === "free"
                        ? "Séries gratuitas com anúncios."
                        : p === "plus"
                          ? "Catálogo de assinatura com anúncios."
                          : "Catálogo de assinatura sem anúncios."}
                    </p>
                    <button
                      className={
                        "button " + (p === "premium" ? "primary" : "secondary")
                      }
                      disabled={state.plan === p || p === "free" || busy}
                      onClick={() => setBilling(p)}
                    >
                      {state.plan === p
                        ? "Seu plano"
                        : p === "free"
                          ? "Acesso gratuito"
                          : "Escolher plano"}
                    </button>
                  </article>
                ))}
              </div>
              <p className="muted">
                Títulos para aluguel são cobrados separadamente. O acesso dura
                48 horas após a confirmação.
              </p>
            </section>
          )}
          {!search && page === "account" && (
            <section className="view">
              <h1>Minha conta</h1>
              <div className="panel">
                <h2>{state.user?.name || "Visitante"}</h2>
                <p>
                  Plano {planNames[state.plan]}
                  {state.planOrder
                    ? " · Acesso até " +
                      new Date(state.planOrder.until * 1000).toLocaleDateString(
                        "pt-BR",
                      )
                    : ""}
                </p>
                <div className="actions">
                  {!state.user && (
                    <button className="button primary" onClick={login}>
                      Entrar
                    </button>
                  )}
                  <button
                    className="button secondary"
                    onClick={() => go("plans")}
                  >
                    Ver planos
                  </button>
                  {state.planOrder && (
                    <button
                      className="button secondary"
                      disabled={state.planOrder.state === "canceled"}
                      onClick={() => setBilling("cancel")}
                    >
                      {state.planOrder.state === "canceled"
                        ? "Renovação cancelada"
                        : "Cancelar renovação"}
                    </button>
                  )}
                </div>
              </div>
              <h2>Meus aluguéis</h2>
              {state.rentals.length ? (
                cards(state.catalog.filter((s) => state.rentals.includes(s.id)))
              ) : (
                <p className="muted">Nenhum aluguel ativo.</p>
              )}
              {!!orders.length && (
                <div className="panel">
                  <h2>Minhas compras</h2>
                  {orders.map((o) => (
                    <div key={o.id} className="data-row">
                      <div>
                        <strong>
                          {o.kind === "rent"
                            ? state.catalog.find((s) => s.id === o.item)
                                ?.title || "Aluguel"
                            : planNames[o.item]}
                        </strong>
                        <small>
                          {currency(o.amount)} ·{" "}
                          {o.state === "paid"
                            ? "Pago"
                            : o.state === "canceled"
                              ? "Cancelado"
                              : "Aguardando confirmação"}
                        </small>
                      </div>
                      <button
                        className="button secondary"
                        disabled={busy}
                        onClick={() => checkOrder(o.id)}
                      >
                        Verificar pagamento
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
          {!search && page === "studio" && (
            <Studio state={state} reload={reload} notify={note} />
          )}
          {!search && page === "admin" && (
            <Admin state={state} reload={reload} notify={note} />
          )}
        </div>
      </main>
      {detail && !playing && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={detail.title}
            className="detail-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="detail-image"
              style={{
                backgroundImage:
                  'url("' + detail.cover.replace(/["\\]/g, "") + '")',
              }}
            />
            <button
              className="close icon-btn"
              aria-label="Fechar"
              onClick={() => setDetail(null)}
            >
              <X />
            </button>
            <div className="detail-copy">
              <div className="eyebrow">
                <span />
                {detail.genre}
              </div>
              <h2>{detail.title}</h2>
              <p>{detail.synopsis}</p>
              <div className="muted">
                {detail.count} episódios · Formato vertical
                {detail.access === "rent" ? " · Aluguel por 48h" : ""}
              </div>
              <div className="actions">
                {detail.access === "rent" &&
                !state.rentals.includes(detail.id) ? (
                  <button
                    className="button primary"
                    disabled={busy}
                    onClick={() => pay("rent", detail.id)}
                  >
                    Alugar · {currency(detail.price)}
                  </button>
                ) : (
                  <button
                    className="button primary"
                    onClick={() => watch(detail)}
                  >
                    <Play size={16} fill="currentColor" />
                    {detail.access === "plan" && state.plan === "free"
                      ? "Ver planos"
                      : state.progress.some((p) => p.series === detail.id)
                        ? "Continuar"
                        : "Assistir agora"}
                  </button>
                )}
                <button
                  className="button secondary"
                  onClick={() => favorite(detail)}
                >
                  {marked(detail) ? <Check size={16} /> : <Plus size={16} />}
                  Minha lista
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {billing && (
        <div className="overlay">
          <section role="dialog" aria-modal="true" className="dialog">
            <button
              className="close icon-btn"
              aria-label="Fechar"
              onClick={() => setBilling("")}
            >
              <X />
            </button>
            <h2>
              {billing === "cancel"
                ? "Cancelar a renovação?"
                : "Assinar CineDrama " + planNames[billing]}
            </h2>
            <p>
              {billing === "cancel"
                ? "Você mantém o acesso até o fim do período já pago."
                : currency(state.cfg[billing as "plus" | "premium"]) +
                  " por mês, com renovação automática."}
            </p>
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                if (billing !== "cancel") return pay("plan", billing);
                setBusy(true);
                try {
                  await api("cancel", { id: state.planOrder.id });
                  await reload();
                  setBilling("");
                  note("Renovação cancelada.");
                } catch (e) {
                  note(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy
                ? "Processando…"
                : billing === "cancel"
                  ? "Confirmar cancelamento"
                  : "Ir para pagamento"}
            </button>
          </section>
        </div>
      )}
      {playing && (
        <Player
          s={playing}
          state={state}
          close={() => {
            setPlaying(null);
            reload().catch(() => {});
          }}
          favorite={() => favorite(playing)}
          notify={note}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button onClick={() => setToast("")} aria-label="Fechar mensagem">
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
