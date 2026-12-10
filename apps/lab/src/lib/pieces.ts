// The authored pieces, as the Lab gallery shows them. Each runs full screen at /pieces/<slug>.
// `was` is the slug it had before the November 2026 renaming; next.config.ts redirects it here.

export type Realm = "terra" | "caelum" | "anima" | "materia";

export type Piece = {
  slug: string;
  name: string;
  was?: string;
  /** One line for the gallery. */
  line: string;
  realm: Realm;
  /** Two colours for the drawn poster shown until the captured one loads. */
  hues: [string, string];
};

export const REALMS: { id: Realm; name: string; line: string }[] = [
  { id: "terra", name: "Terra", line: "Land, water and weather" },
  { id: "caelum", name: "Caelum", line: "Sky and the deep beyond it" },
  { id: "anima", name: "Anima", line: "Things that move as if alive" },
  { id: "materia", name: "Materia", line: "Matter, ink, thread and law" },
];

// Held back from the gallery for now. Their pages still open at /pieces/<slug>.
// To be improved, then shown again: ferrum, photokosmos, logusma, latrunculi, trias.
const HELD = new Set([
  "noctiluca",
  "formica",
  "silva",
  "morphe",
  "nodus",
  "punctum",
  "abyssus",
  "physarum",
  "ferrum",
  "photokosmos",
  "logusma",
  "latrunculi",
  "trias",
]);

/** Every piece, newest first. */
const ALL: Piece[] = [
  {
    slug: "eremos",
    name: "Eremos",
    line: "A sea of dunes that marches with a wind you steer.",
    realm: "terra",
    hues: ["#3a1c0c", "#e9a25c"],
  },
  {
    slug: "silva",
    name: "Silva",
    line: "A forest that grows, burns and regrows from its own ash.",
    realm: "terra",
    hues: ["#0c1a08", "#ff7a1a"],
  },
  {
    slug: "formica",
    name: "Formica",
    line: "An ant colony laying scent trails from the nest to food.",
    realm: "anima",
    hues: ["#6b5a3c", "#3a2410"],
  },
  {
    slug: "ferrum",
    name: "Ferrum",
    line: "Ferrofluid rising into a crown of spikes under a magnet you move.",
    realm: "materia",
    hues: ["#020203", "#b9c4d6"],
  },
  {
    slug: "fractura",
    name: "Fractura",
    line: "A porcelain plate that shatters in slow motion and mends with seams of gold.",
    realm: "materia",
    hues: ["#1f1d1b", "#e9eaee"],
  },
  {
    slug: "logusma",
    name: "Logusma",
    line: "Words you type, gathered from grains, then let go as sand, smoke or water.",
    realm: "materia",
    hues: ["#0c0806", "#d9a45c"],
  },
  {
    slug: "prisma",
    name: "Prisma",
    line: "A solid of clear glass that splits white light into every colour.",
    realm: "materia",
    hues: ["#d9dad4", "#7d6bff"],
  },
  {
    slug: "latrunculi",
    name: "Latrunculi",
    line: "Chessmen turned in liquid metal, alone under studio lights.",
    realm: "materia",
    hues: ["#020203", "#dfe6f2"],
  },
  {
    slug: "punctum",
    name: "Punctum",
    line: "A sphere drawn only in points, its skin folding like cloth in slow water.",
    realm: "materia",
    hues: ["#02030a", "#4aa8ff"],
  },
  {
    slug: "abyssus",
    name: "Abyssus",
    line: "An endless fall through a fractal of spheres folded into spheres.",
    realm: "materia",
    hues: ["#120608", "#ff8a3d"],
  },
  {
    slug: "unda",
    name: "Unda",
    line: "A ripple tank: waves from points, meeting, cancelling and bending through slits.",
    realm: "materia",
    hues: ["#02101c", "#33bfe8"],
  },
  {
    slug: "morphe",
    name: "Morphe",
    line: "Spots and stripes growing on skin, from leopard to zebra, by Turing's rule.",
    realm: "anima",
    hues: ["#3a2408", "#e0a04c"],
  },
  {
    slug: "physarum",
    name: "Physarum",
    line: "Slime mould: a quarter of a million particles finding the shortest roads between crumbs.",
    realm: "anima",
    hues: ["#0a0700", "#ffe04a"],
  },
  {
    slug: "trias",
    name: "Trias",
    line: "Three suns bound by gravity, in a dance that never repeats.",
    realm: "caelum",
    hues: ["#03040a", "#ffb347"],
  },
  {
    slug: "noctiluca",
    name: "Noctiluca",
    was: "jugnu",
    line: "A small creature of glowing grains that watches you, purrs when petted and falls asleep when left alone.",
    realm: "anima",
    hues: ["#1b1440", "#8fd8ff"],
  },
  {
    slug: "textus",
    name: "Textus",
    was: "resham",
    line: "A length of silk, solved thread by thread: pull it, cut it, fly it in the wind.",
    realm: "materia",
    hues: ["#2a0b1e", "#e2557a"],
  },
  {
    slug: "matterism",
    name: "Matterism",
    line: "A design language of poured matter: controls and headlines of glowing gel, water, glass and metal.",
    realm: "materia",
    hues: ["#211a14", "#d97757"],
  },
  {
    slug: "fumarium",
    name: "Fumarium",
    was: "dhuan",
    line: "Smoke and ink in a glass box, as a real 3D fluid you can stir.",
    realm: "materia",
    hues: ["#0c0f14", "#9aa7b8"],
  },
  {
    slug: "alveus",
    name: "Alveus",
    was: "nadi",
    line: "Rain on new land, and the valleys, canyons and deltas it cuts.",
    realm: "terra",
    hues: ["#14110c", "#5fb3a1"],
  },
  {
    slug: "heliopolis",
    name: "Heliopolis",
    was: "shahar",
    line: "A real city in the real sun, from noon shadows to lit windows.",
    realm: "terra",
    hues: ["#1a1208", "#f2b45a"],
  },
  {
    slug: "pluviale",
    name: "Pluviale",
    was: "varsha",
    line: "A year of the monsoon, from thirty years of real wind and rain.",
    realm: "terra",
    hues: ["#08131c", "#4fa3d9"],
  },
  {
    slug: "vector",
    name: "Vector",
    was: "udaan",
    line: "A day of the world's flights, from the morning rush to the red-eyes.",
    realm: "anima",
    hues: ["#05070f", "#ffcf6e"],
  },
  {
    slug: "antennae",
    name: "Antennae",
    was: "sangam",
    line: "Two galaxies meet, and a million stars are flung into tails and bridges.",
    realm: "caelum",
    hues: ["#07050f", "#b48cff"],
  },
  {
    slug: "horizon",
    name: "Horizon",
    was: "krishnavivar",
    line: "A black hole, and the light it bends: put your own photograph behind it.",
    realm: "caelum",
    hues: ["#000000", "#ff9d4d"],
  },
  {
    slug: "vesper",
    name: "Vesper",
    was: "sandhya",
    line: "Dusk at sea, and a quarter of a million starlings turning as one.",
    realm: "anima",
    hues: ["#1d1430", "#f08a5d"],
  },
  {
    slug: "terra-infirma",
    name: "Terra Infirma",
    was: "prithvi",
    line: "The Earth, with a sea level you can move.",
    realm: "terra",
    hues: ["#020814", "#3d8fd1"],
  },
  {
    slug: "photokosmos",
    name: "Photokosmos",
    was: "brahmand",
    line: "Every photograph is a universe if you step to one side of it.",
    realm: "caelum",
    hues: ["#06040d", "#e86ad0"],
  },
  {
    slug: "montage",
    name: "Montage",
    was: "parvat",
    line: "A mountain range that does not exist, drawn from millions of points.",
    realm: "terra",
    hues: ["#0a0c12", "#c9d4e6"],
  },
  {
    slug: "lex-chaotica",
    name: "Lex Chaotica",
    was: "niyam",
    line: "Three short equations, and no two threads ever take the same path.",
    realm: "materia",
    hues: ["#05070a", "#7fe0c8"],
  },
  {
    slug: "nodus",
    name: "Nodus",
    was: "nada",
    line: "Sand on a plate finds where the silence is.",
    realm: "materia",
    hues: ["#100d0a", "#e6c58f"],
  },
  {
    slug: "atramentum",
    name: "Atramentum",
    was: "syahi",
    line: "Ink in still water. Stir it, and you can't take it back.",
    realm: "materia",
    hues: ["#f3efe6", "#1d2a4a"],
  },
];

/** The pieces the gallery shows, newest first. The first is featured at the top of the Lab. */
export const PIECES: Piece[] = ALL.filter((piece) => !HELD.has(piece.slug));

export const FEATURED: Piece = PIECES[0] as Piece;

/**
 * Where the captured posters and loops live: NEXT_PUBLIC_LAB_MEDIA (a folder URL on a media
 * host), or /pieces/media locally, which `node scripts/capture-pieces.mjs` fills and git
 * ignores. A card whose files are missing shows its drawn poster.
 */
const MEDIA = (process.env.NEXT_PUBLIC_LAB_MEDIA ?? "/pieces/media").replace(/\/$/, "");

/** The still, taken two seconds into the loop. */
export function posterUrl(piece: Piece): string {
  return `${MEDIA}/${piece.slug}.jpg`;
}

/** The short loop, H.264 MP4 so every browser plays it. */
export function loopUrl(piece: Piece): string {
  return `${MEDIA}/${piece.slug}.mp4`;
}
