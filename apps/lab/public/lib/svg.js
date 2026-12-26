// svg.js: two string helpers for SVG. Shorten path data without changing the
// drawing, and turn an SVG into a compact CSS data URI. No dependencies.
// MIT licence. From the Quartifex Lab, lab.quartifex.com/lib/

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i;

function trim(n, places) {
  let s = n.toFixed(places);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  if (s === "-0") s = "0";
  return s.replace(/^(-?)0\./, "$1.");
}

/**
 * Rounds every number in an SVG path's `d` to `places` decimals and removes
 * spare separators. Reads arc flags correctly, including the compact form.
 * Returns the input unchanged if it cannot be read.
 */
export function roundPath(d, places = 2) {
  let i = 0;
  let out = "";
  const skip = () => {
    while (i < d.length && /[\s,]/.test(d[i])) i++;
  };
  while (true) {
    skip();
    if (i >= d.length) break;
    const letter = d[i];
    const size = ARGS[letter.toLowerCase()];
    if (size === undefined) return d;
    i++;
    out += letter;
    if (size === 0) continue;
    let last = "";
    let afterFlag = false;
    let count = 0;
    while (true) {
      skip();
      if (i >= d.length || /[a-z]/i.test(d[i])) break;
      let text;
      const slot = count % size;
      const flag = size === 7 && (slot === 3 || slot === 4);
      if (flag) {
        if (d[i] !== "0" && d[i] !== "1") return d;
        text = d[i++];
      } else {
        const match = NUMBER.exec(d.slice(i));
        if (!match) return d;
        i += match[0].length;
        text = trim(Number(match[0]), places);
      }
      // A separator is needed unless the value follows an arc flag, starts with
      // a minus sign, or starts with a point after a number that already has one.
      const joined = afterFlag || text[0] === "-" || (text[0] === "." && last.includes("."));
      out += last && !joined ? ` ${text}` : text;
      last = text;
      afterFlag = flag;
      count++;
    }
    if (count === 0 || count % size) return d;
  }
  return out;
}

/** An SVG string as a CSS-ready data URI, escaped as little as browsers allow. */
export function svgToDataUri(svg) {
  const body = svg
    .replace(/\s+/g, " ")
    .replace(/> </g, "><")
    .trim()
    .replace(/"/g, "'")
    .replace(/[%#<>{}|\\^`]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `data:image/svg+xml,${body}`;
}
