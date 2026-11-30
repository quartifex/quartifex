import type { Metadata } from "next";
import Link from "next/link";
import styles from "./pieces.module.css";

export const metadata: Metadata = {
  title: "Pieces",
  description: "Full-screen works from the Quartifex Lab: one idea each, made to be played with.",
};

const pieces = [
  {
    slug: "jugnu",
    title: "Jugnu",
    line: "A small creature of glowing grains that watches you, purrs when petted and falls asleep when left alone.",
  },
  {
    slug: "resham",
    title: "Resham",
    line: "A length of silk, solved thread by thread: pull it, cut it, fly it in the wind.",
  },
  {
    slug: "matterism",
    title: "Matterism",
    line: "A design language of poured matter: controls and headlines of glowing gel, water, glass and metal.",
  },
  {
    slug: "dhuan",
    title: "Dhuān",
    line: "Smoke and ink in a glass box, as a real 3D fluid you can stir.",
  },
  {
    slug: "nadi",
    title: "Nadī",
    line: "Rain on new land, and the valleys, canyons and deltas it cuts.",
  },
  {
    slug: "shahar",
    title: "Shahar",
    line: "A real city in the real sun, from noon shadows to lit windows.",
  },
  {
    slug: "varsha",
    title: "Varsha",
    line: "A year of the monsoon, from thirty years of real wind and rain.",
  },
  {
    slug: "udaan",
    title: "Udaan",
    line: "A day of the world's flights, from the morning rush to the red-eyes.",
  },
  {
    slug: "sangam",
    title: "Sangam",
    line: "Two galaxies meet, and a million stars are flung into tails and bridges.",
  },
  {
    slug: "krishnavivar",
    title: "Kṛṣṇavivar",
    line: "A black hole, and the light it bends: put your own photograph behind it.",
  },
  {
    slug: "sandhya",
    title: "Sandhyā",
    line: "Dusk at sea, and a quarter of a million starlings turning as one.",
  },
  {
    slug: "prithvi",
    title: "Prithvi",
    line: "The Earth, with a sea level you can move.",
  },
  {
    slug: "brahmand",
    title: "Brahmānd",
    line: "Every photograph is a universe if you step to one side of it.",
  },
  {
    slug: "parvat",
    title: "Parvat",
    line: "A mountain range that does not exist, drawn from millions of points.",
  },
  {
    slug: "niyam",
    title: "Niyam",
    line: "Three short equations, and no two threads ever take the same path.",
  },
  { slug: "nada", title: "Nāda", line: "Sand on a plate finds where the silence is." },
  {
    slug: "syahi",
    title: "Syāhi",
    line: "Ink in still water. Stir it, and you can't take it back.",
  },
];

export default function Page() {
  return (
    <main className={styles.page}>
      <p className={styles.mono}>Quartifex Lab · Personal Concepts</p>
      <h1 className={styles.title}>Pieces</h1>
      <ol className={styles.list}>
        {pieces.map((piece, index) => (
          <li key={piece.slug}>
            <Link href={`/pieces/${piece.slug}`} className={styles.item}>
              <span className={styles.mono}>{String(index + 1).padStart(2, "0")}</span>
              <span className={styles.name}>{piece.title}</span>
              <span className={styles.line}>{piece.line}</span>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
