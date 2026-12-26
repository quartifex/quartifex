import { PiecesGallery } from "@/components/PiecesGallery";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { PIECES, posterUrl } from "@/lib/pieces";
import styles from "./page.module.css";

type SearchParams = Promise<{ kind?: string; q?: string }>;

const KIT_HREF = "/lumorphism/kit.html";

// The posters shown beside the headline.
const MOSAIC = [
  "horizon",
  "textus",
  "prisma",
  "vesper",
  "atramentum",
  "heliopolis",
  "antennae",
  "fumarium",
  "terra-infirma",
];

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const { kind = "all", q = "" } = await searchParams;
  const mosaic = MOSAIC.flatMap((slug) => PIECES.filter((piece) => piece.slug === slug));
  // The Library link and a search both go straight to the library, without the headline above it.
  const libraryOnly = kind === "lib" || q.trim() !== "";

  return (
    <>
      {!libraryOnly && (
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <Badge tone="lab" live>
              Quartifex Lab · open source
            </Badge>
            <h1 id="hero-title" className={styles.title}>
              Cinematic launch kit, built in the open.
            </h1>
            <p className={styles.lede}>
              One library: working tools and small code modules to take away, design kits to build
              with, and full-screen works that run live on your graphics card. Browse freely; sign
              in to save what you like and raise a ticket.
            </p>
            <div className={styles.cta}>
              <Button href="#catalog" cta>
                Browse the library
              </Button>
              <Button href={KIT_HREF} variant="soft">
                Open the Matterism Kit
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
      )}
      <div id="catalog">
        <PiecesGallery key={q} embedded={!libraryOnly} query={q} />
      </div>
    </>
  );
}
