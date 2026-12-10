import { Hub, type HubGroup } from "@/components/Hub";
import cardStyles from "@/components/ItemCard.module.css";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PIECES, posterUrl } from "@/lib/pieces";
import styles from "./page.module.css";

type SearchParams = Promise<{ kind?: string; q?: string }>;

// The library holds the Matterism Kit alone for now; the other libraries are off the hub.
const KIT = {
  href: "/lumorphism/kit.html",
  name: "Matterism Kit",
  note: "A design language of poured matter: controls and headlines of glowing gel, water, glass and metal.",
};

// The Artifex posters shown beside the headline.
const MOSAIC = [
  "horizon",
  "textus",
  "prisma",
  "vesper",
  "latrunculi",
  "heliopolis",
  "antennae",
  "fumarium",
  "terra-infirma",
];

function KitCard() {
  return (
    <article className={cardStyles.card} data-testid="item-card">
      <div className={cardStyles.icon} aria-hidden="true">
        <svg viewBox="0 0 100 100" role="presentation">
          <defs>
            <radialGradient id="kit-gel" cx="38%" cy="32%" r="75%">
              <stop offset="0" stopColor="#ffd9cc" />
              <stop offset="0.55" stopColor="#f08a6c" />
              <stop offset="1" stopColor="#b9573f" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="30" fill="url(#kit-gel)" />
          <circle cx="80" cy="76" r="7" fill="url(#kit-gel)" />
        </svg>
      </div>
      <div className={cardStyles.meta}>
        <span>Kit</span>
        <Badge tone="accent">Built</Badge>
      </div>
      <h3 className={cardStyles.name}>
        <a href={KIT.href} className={cardStyles.link}>
          {KIT.name}
        </a>
      </h3>
      <p className={cardStyles.note}>{KIT.note}</p>
    </article>
  );
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const { kind = "all", q = "" } = await searchParams;
  const groups: HubGroup[] = [
    {
      kind: "lib",
      label: "Library",
      entries: [
        {
          id: "matterism-kit",
          built: true,
          haystack: `${KIT.name} ${KIT.note} lumorphism`.toLowerCase(),
          card: <KitCard />,
        },
      ],
    },
  ];

  const mosaic = MOSAIC.flatMap((slug) => PIECES.filter((piece) => piece.slug === slug));

  return (
    <>
      <section className={styles.hero} aria-labelledby="hero-title">
        <div className={styles.heroCopy}>
          <Badge tone="lab" live>
            Quartifex Lab · open source
          </Badge>
          <h1 id="hero-title" className={styles.title}>
            Cinematic launch kit, built in the open.
          </h1>
          <p className={styles.lede}>
            The Matterism Kit, a design language of poured matter, and Artifex: full-screen works
            that run live on your graphics card. Browse freely; sign in to save what you like and
            raise a ticket.
          </p>
          <div className={styles.cta}>
            <Button href={KIT.href} cta>
              Open the Matterism Kit
            </Button>
            <Button href="/lab" variant="soft">
              See Artifex
            </Button>
          </div>
        </div>
        <ul className={styles.mosaic} aria-hidden="true">
          {mosaic.map((piece) => (
            <li
              key={piece.slug}
              style={{
                backgroundImage: `url(${posterUrl(piece)})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            />
          ))}
        </ul>
      </section>
      <div id="catalog">
        <Hub key={`${kind}|${q}`} groups={groups} initialKind={kind} initialQuery={q} />
      </div>
    </>
  );
}
