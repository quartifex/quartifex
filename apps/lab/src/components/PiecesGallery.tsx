"use client";

// The library: the newest piece large at the top, then every piece as a poster, grouped by
// kind, with the design kit last. A poster is a still cut from a captured loop; hovering or focusing a card
// plays the loop. Until the captures are hosted, each card shows a drawn poster instead.
import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { FEATURED, loopUrl, PIECES, type Piece, posterUrl, REALMS, type Realm } from "@/lib/pieces";
import styles from "./PiecesGallery.module.css";

type Filter = Realm | "design" | "all";

function usePrefersStill(): boolean {
  const [still, setStill] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(query.matches);
    const on = () => setStill(query.matches);
    query.addEventListener("change", on);
    return () => query.removeEventListener("change", on);
  }, []);
  return still;
}

/** Poster, loop and drawn fallback for one piece. `playing` starts and stops the loop. */
function Media({ piece, playing, eager }: { piece: Piece; playing: boolean; eager?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const [posterOk, setPosterOk] = useState(true);
  const [loopOk, setLoopOk] = useState(true);
  const [loopShown, setLoopShown] = useState(false);
  const poster = posterUrl(piece);
  const loop = loopUrl(piece);

  // A file that failed before hydration never reports it to React, so ask once mounted.
  useEffect(() => {
    const img = image.current;
    if (img?.complete && img.naturalWidth === 0) setPosterOk(false);
    if (video.current?.error) setLoopOk(false);
  }, []);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (playing) {
      el.play().catch(() => setLoopOk(false));
    } else {
      el.pause();
      setLoopShown(false);
    }
  }, [playing]);

  const drawn = { "--a": piece.hues[0], "--b": piece.hues[1] } as CSSProperties;
  return (
    <div className={styles.media} style={drawn} aria-hidden="true">
      <div className={styles.drawn}>
        <span>{piece.name}</span>
      </div>
      {posterOk && (
        // biome-ignore lint/performance/noImgElement: captured stills, already sized for their slot
        <img
          ref={image}
          className={styles.poster}
          src={poster}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setPosterOk(false)}
        />
      )}
      {loopOk && (
        <video
          ref={video}
          className={styles.loop}
          data-shown={loopShown || undefined}
          src={loop}
          muted
          loop
          playsInline
          preload={eager ? "auto" : "none"}
          onPlaying={() => setLoopShown(true)}
          onError={() => setLoopOk(false)}
        />
      )}
    </div>
  );
}

function Featured({ still }: { still: boolean }) {
  const realm = REALMS.find((r) => r.id === FEATURED.realm);
  return (
    <section className={styles.featured} aria-labelledby="featured-name">
      <Media piece={FEATURED} playing={!still} eager />
      <div className={styles.featuredCopy}>
        <p className={styles.eyebrow}>Newest · {realm?.name}</p>
        <h2 id="featured-name" className={styles.featuredName}>
          {FEATURED.name}
        </h2>
        <p className={styles.featuredLine}>{FEATURED.line}</p>
        <Link href={`/pieces/${FEATURED.slug}`} className={styles.open}>
          Open full screen
          <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}

function Card({ piece, index, still }: { piece: Piece; index: number; still: boolean }) {
  const [active, setActive] = useState(false);
  return (
    <li
      className={styles.card}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <Media piece={piece} playing={active && !still} />
      <div className={styles.cardText}>
        <span className={styles.index}>{String(index).padStart(2, "0")}</span>
        <h3 className={styles.name}>
          <Link href={`/pieces/${piece.slug}`} className={styles.link}>
            {piece.name}
          </Link>
        </h3>
        <p className={styles.line}>{piece.line}</p>
      </div>
    </li>
  );
}

// The one thing in the library that is a kit to build with, not a piece to play with.
const KIT = {
  href: "/lumorphism/kit.html",
  name: "Matterism Kit",
  note: "A design language of poured matter: controls and headlines of glowing gel, water, glass and metal.",
};
const DESIGN = { id: "design" as const, name: "Design", line: "A kit to build with" };

function KitCard({ still }: { still: boolean }) {
  const [active, setActive] = useState(false);
  const piece = PIECES.find((p) => p.slug === "matterism") ?? FEATURED;
  return (
    <li
      className={styles.card}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <Media piece={piece} playing={active && !still} />
      <div className={styles.cardText}>
        <span className={styles.index}>Kit</span>
        <h3 className={styles.name}>
          <a href={KIT.href} className={styles.link}>
            {KIT.name}
          </a>
        </h3>
        <p className={styles.line}>{KIT.note}</p>
      </div>
    </li>
  );
}

/**
 * The library. `embedded` is for the home page, where a headline already sits above it;
 * `query` keeps only what matches a search.
 */
export function PiecesGallery({
  embedded = false,
  query = "",
}: {
  embedded?: boolean;
  query?: string;
}) {
  const still = usePrefersStill();
  const [filter, setFilter] = useState<Filter>("all");
  const shown = REALMS.filter((realm) => filter === "all" || realm.id === filter);
  const number = new Map(PIECES.map((piece, i) => [piece.slug, i + 1]));
  const wanted = query.trim().toLowerCase();
  const found = wanted
    ? PIECES.filter((piece) => `${piece.name} ${piece.line}`.toLowerCase().includes(wanted))
    : PIECES;
  const kitFound =
    !wanted || `${KIT.name} ${KIT.note} lumorphism design`.toLowerCase().includes(wanted);
  const Title = embedded ? "h2" : "h1";

  return (
    <div className={styles.gallery}>
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Quartifex Lab · Personal Concepts</p>
          <Title className={styles.title}>Library</Title>
          <p className={styles.lede}>
            {wanted
              ? `${found.length + (kitFound ? 1 : 0)} in the library match “${query.trim()}”.`
              : `${PIECES.length} pieces and a design kit, sorted by kind. Every piece runs live in your browser on the graphics card; open one and it fills the screen.`}
          </p>
        </div>
        <fieldset className={styles.filters}>
          <legend className="visually-hidden">Show</legend>
          {([{ id: "all", name: "All" }, ...REALMS, DESIGN] as { id: Filter; name: string }[]).map(
            (option) => (
              <label key={option.id} className={styles.filter}>
                <input
                  type="radio"
                  name="realm"
                  value={option.id}
                  checked={filter === option.id}
                  onChange={() => setFilter(option.id)}
                />
                <span>{option.name}</span>
              </label>
            ),
          )}
        </fieldset>
      </header>

      {filter === "all" && !wanted && <Featured still={still} />}

      {shown.map((realm) => {
        const pieces = found.filter((piece) => piece.realm === realm.id);
        if (pieces.length === 0) return null;
        return (
          <section key={realm.id} className={styles.realm} aria-labelledby={`realm-${realm.id}`}>
            <div className={styles.realmHead}>
              <h2 id={`realm-${realm.id}`} className={styles.realmName}>
                {realm.name}
              </h2>
              <p className={styles.realmLine}>
                {realm.line} · {pieces.length}
              </p>
            </div>
            <ol className={styles.grid}>
              {pieces.map((piece) => (
                <Card
                  key={piece.slug}
                  piece={piece}
                  index={number.get(piece.slug) ?? 0}
                  still={still}
                />
              ))}
            </ol>
          </section>
        );
      })}

      {(filter === "all" || filter === "design") && kitFound && (
        <section className={styles.realm} aria-labelledby="realm-design">
          <div className={styles.realmHead}>
            <h2 id="realm-design" className={styles.realmName}>
              {DESIGN.name}
            </h2>
            <p className={styles.realmLine}>{DESIGN.line}</p>
          </div>
          <ol className={styles.grid}>
            <KitCard still={still} />
          </ol>
        </section>
      )}
    </div>
  );
}
