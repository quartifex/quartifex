// sequence.js: plays a numbered run of images on a canvas, driven by scroll or by any number.
// The usual way to scrub a film with the scrollbar. No dependencies.
// MIT licence. From the Quartifex Lab, lab.quartifex.com/lib/

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ count: number, url: (index: number) => string, fit?: "cover" | "contain" }} options
 *   `url` gets a frame number from 0 and returns that frame's address.
 */
export function createSequence(canvas, { count, url, fit = "cover" }) {
  const context = canvas.getContext("2d");
  const frames = new Array(count);
  let shown = -1;
  let wanted = 0;

  function paint(index) {
    // Fall back to the nearest frame that has arrived.
    let i = index;
    for (let d = 0; d < count && !frames[i]; d++) {
      if (frames[index - d]) i = index - d;
      else if (frames[index + d]) i = index + d;
    }
    const image = frames[i];
    if (!image) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * ratio);
    const h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const size = fit === "cover" ? Math.max : Math.min;
    const k = size(w / image.width, h / image.height);
    context.clearRect(0, 0, w, h);
    context.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
    shown = i;
  }

  /** Loads every frame. Resolves when all have arrived; the first is drawn as soon as it has. */
  function load(onProgress) {
    let done = 0;
    return Promise.all(
      frames.fill(null).map(async (_, i) => {
        const image = new Image();
        image.decoding = "async";
        image.src = url(i);
        await image.decode().catch(() => {});
        if (image.naturalWidth) frames[i] = image;
        done++;
        onProgress?.(done / count);
        if (i === wanted || shown < 0) paint(wanted);
      }),
    );
  }

  /** Shows the frame at `progress`, from 0 (first) to 1 (last). */
  function draw(progress) {
    wanted = Math.round(Math.min(1, Math.max(0, progress)) * (count - 1));
    if (wanted !== shown) paint(wanted);
  }

  /**
   * Ties the sequence to how far `section` has scrolled through the window: 0 when its top
   * reaches the top of the window, 1 when its bottom reaches the bottom. Make the section
   * taller than the window and the canvas `position: sticky` inside it.
   * Returns a function that undoes the tie.
   */
  function bindScroll(section) {
    let queued = false;
    const update = () => {
      queued = false;
      const box = section.getBoundingClientRect();
      const run = box.height - window.innerHeight;
      draw(run > 0 ? -box.top / run : 0);
    };
    const ask = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    };
    const repaint = () => {
      shown = -1;
      ask();
    };
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", repaint);
    update();
    return () => {
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", repaint);
    };
  }

  return { load, draw, bindScroll };
}
