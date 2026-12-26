// Small helpers shared by the Lab's tools.
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function bytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function debounce(fn, ms = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export function download(data, name, type = "application/octet-stream") {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 15000);
}

/** Buttons with data-copy="#id" copy that element's text. */
export function copyButtons(root = document) {
  for (const button of $$("[data-copy]", root)) {
    const label = button.textContent;
    button.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($(button.dataset.copy).textContent);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Select and copy";
      }
      setTimeout(() => {
        button.textContent = label;
      }, 1400);
    });
  }
}

/** A row of buttons with data-tab; one is pressed at a time. Returns the current tab's name. */
export function tabs(row, onPick) {
  const buttons = $$("[data-tab]", row);
  const pick = (name) => {
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.tab === name));
    onPick(name);
  };
  for (const b of buttons) b.addEventListener("click", () => pick(b.dataset.tab));
  return () => buttons.find((b) => b.getAttribute("aria-pressed") === "true")?.dataset.tab;
}

/** Shows each control's value in the <output data-for="id"> beside it, and calls onChange. */
export function controls(onChange, root = document) {
  const show = () => {
    for (const out of $$("output[data-for]", root)) {
      const input = $(`#${out.dataset.for}`);
      out.textContent = `${input.value}${out.dataset.unit ?? ""}`;
    }
  };
  // File inputs are handled by drop(), not here.
  for (const input of $$("input:not([type=file]), select, textarea", root)) {
    input.addEventListener("input", () => {
      show();
      onChange(input);
    });
  }
  show();
}

/** A drop zone that wraps a file input. */
export function drop(zone, onFiles) {
  const input = $("input[type=file]", zone);
  input.addEventListener("change", () => {
    if (input.files.length) onFiles([...input.files]);
    input.value = "";
  });
  for (const type of ["dragenter", "dragover"]) {
    zone.addEventListener(type, (e) => {
      e.preventDefault();
      zone.setAttribute("data-over", "");
    });
  }
  for (const type of ["dragleave", "drop"]) {
    zone.addEventListener(type, (e) => {
      e.preventDefault();
      zone.removeAttribute("data-over");
      if (type === "drop" && e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
    });
  }
}

/** Draws `image` into a new canvas of w by h, stepping down by halves so small sizes stay crisp. */
export function resample(image, w, h) {
  let source = image;
  let sw = image.width;
  let sh = image.height;
  while (sw / 2 > w && sh / 2 > h) {
    const half = document.createElement("canvas");
    half.width = sw = Math.round(sw / 2);
    half.height = sh = Math.round(sh / 2);
    const c = half.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(source, 0, 0, sw, sh);
    source = half;
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  c.imageSmoothingQuality = "high";
  c.drawImage(source, 0, 0, w, h);
  return canvas;
}

export const toBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));
