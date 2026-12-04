"use client";
import { useEffect, useRef, useState } from "react";
import {
  X,
  ArrowUp,
  ArrowDown,
  Play,
  Pause,
  Bookmark,
  ListVideo,
  Volume2,
  VolumeX,
  RotateCcw,
  ChevronLeft,
} from "lucide-react";
import { episodeNames, type Series } from "@/lib/catalog";
import { api, setLocal, localList, message, type State } from "./client";

function GoogleAd({ client, slot }: { client: string; slot: string }) {
  const ref = useRef<HTMLModElement>(null);
  useEffect(() => {
    if (!client || !slot) return;
    let script = document.querySelector<HTMLScriptElement>(
      "script[data-cinedrama-ads]",
    );
    if (!script) {
      script = document.createElement("script");
      script.async = true;
      script.crossOrigin = "anonymous";
      script.dataset.cinedramaAds = "1";
      script.src =
        "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
        client;
      document.head.appendChild(script);
    }
    if (ref.current && !ref.current.dataset.adsbygoogleStatus) {
      try {
        ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push(
          {},
        );
      } catch {}
    }
  }, [client, slot]);
  return (
    <ins
      ref={ref}
      className="adsbygoogle"
      style={{ display: "block", minHeight: 70 }}
      data-ad-client={client}
      data-ad-slot={slot}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
}
export default function Player({
  s,
  state,
  close,
  favorite,
  notify,
  preview = false,
}: {
  s: Series;
  state: State;
  close: () => void;
  favorite?: () => void;
  preview?: boolean;
  notify: (v: string) => void;
}) {
  const prior = state.progress.find((x) => x.series === s.id),
    [ep, setEpisode] = useState(Math.min(prior?.episode || 0, s.count - 1)),
    [names, setNames] = useState<string[]>(episodeNames[s.id] || []),
    [paused, setPaused] = useState(false),
    [mute, setMute] = useState(false),
    [list, setList] = useState(false),
    [done, setDone] = useState(false),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [pos, setPosition] = useState(0),
    [duration, setDuration] = useState(0),
    [direction, advance] = useState("");
  const video = useRef<HTMLVideoElement>(null),
    touch = useRef({ x: 0, y: 0 }),
    throttle = useRef(0),
    resume = useRef(prior?.seconds || 0),
    lastSave = useRef(-10),
    sequence = useRef(Promise.resolve()),
    container = useRef<HTMLDivElement>(null),
    closeBtn = useRef<HTMLButtonElement>(null);
  const count = names.length || s.count;
  function save(index = ep, t = video.current?.currentTime || 0) {
    if (preview || !Number.isFinite(t)) return;
    const item = {
      series: s.id,
      episode: index,
      seconds: Math.floor(t),
      updated: Date.now() / 1000,
    };
    if (!state.user) {
      setLocal("progress", [
        item,
        ...localList<any>("progress").filter((x) => x.series !== s.id),
      ]);
      return;
    }
    sequence.current = sequence.current
      .catch(() => {})
      .then(async () => {
        await api("progress", {
          id: s.id,
          episode: index,
          seconds: item.seconds,
        });
      })
      .catch((e) => notify(message(e)));
  }
  function move(index: number) {
    if (index < 0 || index >= count || index === ep) return;
    advance(index > ep ? "forward" : "backward");
    save(index, 0);
    resume.current = 0;
    lastSave.current = -10;
    setError("");
    setPosition(0);
    setDuration(0);
    setDone(false);
    setList(false);
    setEpisode(index);
  }
  function exit() {
    save();
    sequence.current.finally(close);
  }
  function toggle() {
    if (!video.current) return;
    if (done) {
      video.current.currentTime = 0;
      setDone(false);
    }
    if (video.current.paused) video.current.play().catch(() => setPaused(true));
    else video.current.pause();
  }
  useEffect(() => {
    let mounted = true;
    closeBtn.current?.focus();
    api("watch/" + s.id)
      .then((x) => {
        if (mounted) setNames(x.episodes);
      })
      .catch((e) => {
        if (mounted) setError(message(e));
      });
    return () => {
      mounted = false;
    };
  }, [s.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        if (list) setList(false);
        else exit();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        move(ep + (e.key === "ArrowDown" ? 1 : -1));
      }
      if (
        e.code === "Space" &&
        (e.target === document.body || e.target === container.current)
      ) {
        e.preventDefault();
        toggle();
      }
    };
    const hide = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("keydown", key, true);
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [ep, count, done, list]);
  const ad = state.cfg,
    campaigns = ad.ads.filter((a) => !a.series || a.series === s.id),
    campaign = campaigns[ep % campaigns.length];
  return (
    <div
      className="reel-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={"Assistir " + s.title}
      ref={container}
    >
      <div className="reel-header">
        <button
          ref={closeBtn}
          className="icon-btn"
          onClick={exit}
          aria-label="Voltar ao catálogo"
        >
          <ChevronLeft />
        </button>
        <span>
          CineDrama <i>/</i> {s.title}
        </span>
      </div>
      <div className="reel-layout">
        <div
          className="reel"
          onTouchStart={(e) => {
            touch.current = {
              x: e.touches[0].clientX,
              y: e.touches[0].clientY,
            };
          }}
          onTouchEnd={(e) => {
            if (list) return;
            const dy = e.changedTouches[0].clientY - touch.current.y,
              dx = e.changedTouches[0].clientX - touch.current.x;
            if (Math.abs(dy) > 52 && Math.abs(dy) > Math.abs(dx))
              move(ep + (dy < 0 ? 1 : -1));
          }}
          onWheel={(e) => {
            if (
              !list &&
              Math.abs(e.deltaY) > 20 &&
              Date.now() - throttle.current > 800
            ) {
              throttle.current = Date.now();
              move(ep + (e.deltaY > 0 ? 1 : -1));
            }
          }}
        >
          <video
            className={direction}
            key={ep + "-" + retry}
            ref={video}
            autoPlay
            playsInline
            muted={mute}
            preload="auto"
            poster={s.cover}
            src={"/api/watch/" + s.id + "/" + ep}
            onLoadedMetadata={() => {
              const v = video.current!;
              if (Number.isFinite(v.duration)) {
                setDuration(v.duration);
                if (resume.current > 0 && resume.current < v.duration - 0.8)
                  v.currentTime = resume.current;
              }
              resume.current = 0;
              v.play().catch(() => setPaused(true));
            }}
            onTimeUpdate={() => {
              const t = video.current!.currentTime;
              setPosition(t);
              if (Math.abs(t - lastSave.current) >= 5) {
                lastSave.current = t;
                save(ep, t);
              }
            }}
            onClick={toggle}
            onPlay={() => setPaused(false)}
            onPause={() => setPaused(true)}
            onEnded={() => {
              if (ep + 1 < count) move(ep + 1);
              else {
                setDone(true);
                save();
              }
            }}
            onError={() => setError("Não foi possível carregar este vídeo.")}
          />
          <div className="reel-tint" />
          <div className="reel-top">
            <span>
              <span className="live-dash" /> EP. {ep + 1} / {count}
            </span>
            <button aria-label="Fechar player" onClick={exit}>
              <X size={20} />
            </button>
          </div>
          {error ? (
            <div className="reel-center">
              <p>{error}</p>
              <button
                className="button secondary"
                onClick={() => {
                  setError("");
                  setRetry(retry + 1);
                }}
              >
                <RotateCcw size={16} />
                Tentar novamente
              </button>
            </div>
          ) : (
            paused && (
              <button
                className="reel-center big-play"
                onClick={toggle}
                aria-label={done ? "Rever episódio" : "Reproduzir"}
              >
                {done ? <RotateCcw /> : <Play fill="currentColor" />}
              </button>
            )
          )}
          <div className="reel-caption">
            {done && <strong>Fim da série</strong>}
            <small>{s.title}</small>
            <h2>{names[ep] || "Episódio " + (ep + 1)}</h2>
            <div className="reel-tools">
              <button
                onClick={toggle}
                aria-label={paused ? "Reproduzir" : "Pausar"}
              >
                {paused ? <Play /> : <Pause />}
              </button>
              <input
                aria-label="Posição no episódio"
                type="range"
                min="0"
                max={duration || 1}
                step=".1"
                value={pos}
                onChange={(e) => {
                  if (video.current)
                    video.current.currentTime = Number(e.target.value);
                }}
              />
              <button
                onClick={() => setMute(!mute)}
                aria-label={mute ? "Ativar som" : "Silenciar"}
              >
                {mute ? <VolumeX /> : <Volume2 />}
              </button>
            </div>
          </div>
          {list && (
            <div className="episode-drawer">
              <div>
                <h3>Episódios</h3>
                <button aria-label="Fechar episódios" onClick={() => setList(false)}>
                  <X />
                </button>
              </div>
              {names.map((n, i) => (
                <button
                  key={i}
                  className={ep === i ? "active" : ""}
                  onClick={() => {
                    move(i);
                    setList(false);
                  }}
                >
                  <b>{String(i + 1).padStart(2, "0")}</b>
                  {n}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="reel-rail">
          <button
            aria-label="Episódio anterior"
            disabled={!ep}
            onClick={() => move(ep - 1)}
          >
            <ArrowUp />
          </button>
          <button
            aria-label="Próximo episódio"
            disabled={ep + 1 === count}
            onClick={() => move(ep + 1)}
          >
            <ArrowDown />
          </button>
          <button aria-label="Lista de episódios" onClick={() => setList(!list)}>
            <ListVideo />
          </button>
          {favorite && (
            <button
              aria-label="Salvar série"
              className={state.favorites.includes(s.id) ? "saved" : ""}
              onClick={favorite}
            >
              <Bookmark
                fill={state.favorites.includes(s.id) ? "currentColor" : "none"}
              />
            </button>
          )}
        </div>
      </div>
      {!preview &&
        state.plan !== "premium" &&
        (campaign || (ad.googleClient && ad.googleSlot)) && (
          <aside className="ad-strip">
            <small>Publicidade</small>
            {campaign && (
              <a
                href={campaign.url || undefined}
                target="_blank"
                rel="sponsored noreferrer"
              >
                {campaign.image && <img src={campaign.image} alt="" />}
                {campaign.name}
              </a>
            )}
            {ad.googleClient && ad.googleSlot && (
              <GoogleAd client={ad.googleClient} slot={ad.googleSlot} />
            )}
          </aside>
        )}
    </div>
  );
}
