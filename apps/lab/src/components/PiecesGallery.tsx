"use client";

// The library: the newest piece large at the top, then every piece as a poster, grouped by
// kind, with the design kit last. A poster is a still cut from a captured loop; hovering or focusing a card
// plays the loop. Until the captures are hosted, each card shows a drawn poster instead.
import Link from "next/link";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { FEATURED, loopUrl, PIECES, type Piece, posterUrl, REALMS, type Realm } from "@/lib/pieces";
import styles from "./PiecesGallery.module.css";

type Filter = Realm | "tools" | "code" | "design" | "all";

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

// The kits: things to build with, not pieces to play with. A kit with no poster of its own
// borrows the captured one of the piece named in `piece`.
type Kit = {
  href: string;
  name: string;
  note: string;
  poster?: string;
  piece?: string;
  tag?: string;
};
const KITS: Kit[] = [
  {
    href: "/lumorphism/kit.html",
    name: "Matterism Kit",
    note: "A design language of poured matter: controls and headlines of glowing gel, water, glass and metal.",
    piece: "matterism",
  },
  {
    href: "/kits/charta/index.html",
    name: "Charta",
    note: "Ruled paper, navy ink and hairlines, set in serif. Buttons, forms, tables and dialogs in one stylesheet.",
    poster: "/kits/charta/poster.svg",
  },
  {
    href: "/kits/calx/index.html",
    name: "Calx",
    note: "Round shapes, wide spacing and one cobalt blue. Buttons, forms, tables and dialogs in one stylesheet.",
    poster: "/kits/calx/poster.svg",
  },
  {
    href: "/kits/linea/index.html",
    name: "Linea",
    note: "Black rules, square corners, heavy type and one red. Buttons, forms, tables and dialogs in one stylesheet.",
    poster: "/kits/linea/poster.svg",
  },
  {
    href: "/kits/nox/index.html",
    name: "Nox",
    note: "Deep indigo, soft lilac text and a warm peach. Buttons, forms, tables and dialogs in one stylesheet.",
    poster: "/kits/nox/poster.svg",
  },
];
const DESIGN = { id: "design" as const, name: "Design", line: "Kits to build with" };

// Tools do a job in the browser and hand back something to keep. Nothing is uploaded.
const TOOLS: Kit[] = [
  {
    href: "/tools/elater/index.html",
    name: "Elater",
    note: "Tune a spring by feel and copy it as one line of CSS easing, with its real motion.",
    poster: "/tools/elater/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/modulus/index.html",
    name: "Modulus",
    note: "A type scale that grows with the screen, written as clamp() variables. No breakpoints.",
    poster: "/tools/modulus/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/iris/index.html",
    name: "Iris",
    note: "One colour in, an eleven-step scale out, with every pairing checked for contrast.",
    poster: "/tools/iris/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/pressa/index.html",
    name: "Pressa",
    note: "Resize and convert a batch of images on your own device, then take them as a zip.",
    poster: "/tools/pressa/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/sigillum/index.html",
    name: "Sigillum",
    note: "One logo in, the whole favicon and app icon set out, with the lines to paste.",
    poster: "/tools/sigillum/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/series/index.html",
    name: "Series",
    note: "Turn a short video into numbered frames and the code for a scroll-driven sequence.",
    poster: "/tools/series/poster.svg",
    tag: "Tool",
  },
  {
    href: "/tools/lima/index.html",
    name: "Lima",
    note: "Clean an SVG from a design tool and take it as a file, a CSS background or React.",
    poster: "/tools/lima/poster.svg",
    tag: "Tool",
  },
];
const TOOLS_GROUP = {
  id: "tools" as const,
  name: "Tools",
  line: "Working tools that run in your browser",
};

// Code is the working parts of those tools: one file each, no dependencies.
const CODE: Kit[] = [
  {
    href: "/lib/index.html#spring",
    name: "spring.js",
    note: "A real damped spring as a CSS linear() easing, with its duration.",
    poster: "/lib/posters/spring.svg",
    tag: "Module",
  },
  {
    href: "/lib/index.html#fluid",
    name: "fluid.js",
    note: "The clamp() for a size that grows with the screen, and whole type scales.",
    poster: "/lib/posters/fluid.svg",
    tag: "Module",
  },
  {
    href: "/lib/index.html#colour",
    name: "colour.js",
    note: "Eleven-step OKLCH scales from one colour, and WCAG contrast.",
    poster: "/lib/posters/colour.svg",
    tag: "Module",
  },
  {
    href: "/lib/index.html#zip",
    name: "zip.js",
    note: "Pack files into a .zip in the browser, with no server and no library.",
    poster: "/lib/posters/zip.svg",
    tag: "Module",
  },
  {
    href: "/lib/index.html#sequence",
    name: "sequence.js",
    note: "Draw numbered image frames to a canvas and tie them to the scroll.",
    poster: "/lib/posters/sequence.svg",
    tag: "Module",
  },
  {
    href: "/lib/index.html#svg",
    name: "svg.js",
    note: "Shorten SVG path data safely and write compact CSS data URIs.",
    poster: "/lib/posters/svg.svg",
    tag: "Module",
  },
];
const CODE_GROUP = { id: "code" as const, name: "Code", line: "Small modules to copy and import" };

function KitCard({ kit, still }: { kit: Kit; still: boolean }) {
  const [active, setActive] = useState(false);
  const piece = PIECES.find((p) => p.slug === kit.piece) ?? FEATURED;
  return (
    <li
      className={styles.card}
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      {kit.poster ? (
        <div className={styles.media} aria-hidden="true">
          {/* biome-ignore lint/performance/noImgElement: a small drawn poster, already sized for its slot */}
          <img className={styles.poster} src={kit.poster} alt="" loading="lazy" decoding="async" />
        </div>
      ) : (
        <Media piece={piece} playing={active && !still} />
      )}
      <div className={styles.cardText}>
        <span className={styles.index}>{kit.tag ?? "Kit"}</span>
        <h3 className={styles.name}>
          <a href={kit.href} className={styles.link}>
            {kit.name}
          </a>
        </h3>
        <p className={styles.line}>{kit.note}</p>
      </div>
    </li>
  );
}

function Shelf({
  group,
  items,
  still,
}: {
  group: { id: string; name: string; line: string };
  items: Kit[];
  still: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <section className={styles.realm} aria-labelledby={`realm-${group.id}`}>
      <div className={styles.realmHead}>
        <h2 id={`realm-${group.id}`} className={styles.realmName}>
          {group.name}
        </h2>
        <p className={styles.realmLine}>
          {group.line} · {items.length}
        </p>
      </div>
      <ol className={styles.grid}>
        {items.map((item) => (
          <KitCard key={item.href} kit={item} still={still} />
        ))}
      </ol>
    </section>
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
  const match = (list: Kit[], words: string) =>
    wanted
      ? list.filter((kit) => `${kit.name} ${kit.note} ${words}`.toLowerCase().includes(wanted))
      : list;
  const tools = match(TOOLS, "tool");
  const code = match(CODE, "code module javascript library");
  const kits = match(KITS, "kit design");
  const Title = embedded ? "h2" : "h1";

  return (
    <div className={styles.gallery}>
      <header className={styles.head}>
        <div>
          <p className={styles.eyebrow}>Quartifex Lab · Personal Concepts</p>
          <Title className={styles.title}>Library</Title>
          <p className={styles.lede}>
            {wanted
              ? `${found.length + tools.length + code.length + kits.length} in the library match “${query.trim()}”.`
              : `${TOOLS.length} tools, ${CODE.length} code modules, ${KITS.length} design kits and ${PIECES.length} pieces, sorted by kind. The tools and code are yours to use; the pieces run live on your graphics card.`}
          </p>
        </div>
        <fieldset className={styles.filters}>
          <legend className="visually-hidden">Show</legend>
          {(
            [{ id: "all", name: "All" }, TOOLS_GROUP, CODE_GROUP, ...REALMS, DESIGN] as {
              id: Filter;
              name: string;
            }[]
          ).map((option) => (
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
          ))}
        </fieldset>
      </header>

      {filter === "all" && !wanted && <Featured still={still} />}

      {(filter === "all" || filter === "tools") && (
        <Shelf group={TOOLS_GROUP} items={tools} still={still} />
      )}
      {(filter === "all" || filter === "code") && (
        <Shelf group={CODE_GROUP} items={code} still={still} />
      )}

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

      {(filter === "all" || filter === "design") && (
        <Shelf group={DESIGN} items={kits} still={still} />
      )}
    </div>
  );
}
