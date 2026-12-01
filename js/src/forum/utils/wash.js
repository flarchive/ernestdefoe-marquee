/**
 * The wash over a theme-look card's background image, measured from the image
 * itself (Wlork, ernestdefoe.online d/135 posts 63, 66 and 70). For each piece
 * of text over the image, it works out how much of the page's colour the image
 * under it needs, in light or dark mode, for the text to keep 4.5:1: little
 * over a pale image in light mode or a dark one in dark mode, more over busy or
 * contrasting art. Those amounts are spread into one soft field, blurred far
 * wider than a line of text so it never outlines the words, and drawn as a
 * small image the browser stretches over the card (--mq-wash). Until it is
 * measured, or if the image can't be read, the CSS keeps its even wash.
 */
const STEP = 8; // px of the card per cell of the field
const SPREAD = 5; // cells: the field's blur radius (box blur, three passes)
const REACH = 3 * SPREAD; // cells around each word kept at full strength
const TARGET = 5.5; // contrast aimed for: a margin over 4.5:1, as the sample is a smaller copy
const WORST = 0.01; // the share of pixels under a word allowed to be worse

const LIN = Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const lum = (c) => 0.2126 * LIN[Math.round(c[0])] + 0.7152 * LIN[Math.round(c[1])] + 0.0722 * LIN[Math.round(c[2])];
const ratio = (a, b) => {
  const x = lum(a) + 0.05;
  const y = lum(b) + 0.05;
  return x > y ? x / y : y / x;
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** A CSS colour as [r, g, b], through a canvas so any syntax works. */
function rgb(ctx, css) {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  ctx.fillStyle = css;
  ctx.fillRect(0, 0, 1, 1);
  return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

/** A smaller copy of the same picture (same proportions): enough to measure, a few KB. */
function sampleUrl(src) {
  return src
    .replace(/(images\.igdb\.com\/igdb\/image\/upload\/)t_[a-z0-9_]+\//, '$1t_logo_med/')
    .replace(/(image\.tmdb\.org\/t\/p\/)[a-z0-9]+\//, '$1w300/')
    .replace(/(dzcdn\.net\/images\/[a-z]+\/[0-9a-f]+\/)\d+x\d+/, '$1250x250')
    .replace(/(covers\.openlibrary\.org\/.+)-L\.jpg$/, '$1-M.jpg');
}

/** Each piece of text over the image: its box, colour and how faded it is. */
function texts(card, ctx) {
  const inner = card.querySelector('.MarqueeHero-inner') || card;
  const walker = document.createTreeWalker(inner, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const found = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.textContent.trim() || el.closest('.MarqueeHero-shots, .MarqueeHero-poster')) continue;
    let opacity = 1;
    let ownBackground = false;
    for (let e = el; e && e !== card; e = e.parentElement) {
      const style = getComputedStyle(e);
      opacity *= +style.opacity;
      if (e !== inner && !/^(transparent|rgba\(.*,\s*0\))$/.test(style.backgroundColor)) ownBackground = true;
    }
    if (ownBackground) continue;
    const color = rgb(ctx, getComputedStyle(el).color);
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.width && r.height) found.push({ r, color, opacity });
  }
  return found;
}

/** How much of the base colour the pixels under one piece of text need. */
function needed(pixels, color, opacity, base) {
  const dark = lum(color) < lum(base);
  pixels.sort((a, b) => (dark ? a.y - b.y : b.y - a.y));
  const p = pixels[Math.floor(pixels.length * WORST)].c;
  const ok = (t) => {
    const under = mix(p, base, t);
    return ratio(mix(under, color, opacity), under) >= TARGET;
  };
  if (ok(0)) return 0;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i++) {
    const t = (lo + hi) / 2;
    if (ok(t)) hi = t;
    else lo = t;
  }
  return hi;
}

/** Three passes of a box blur, across then down. */
function blur(field, w, h) {
  const tmp = new Float32Array(field.length);
  const pass = (src, dst, len, count, stride, step) => {
    for (let k = 0; k < count; k++) {
      const start = k * stride;
      for (let i = 0; i < len; i++) {
        let sum = 0;
        for (let j = -SPREAD; j <= SPREAD; j++) sum += src[start + Math.min(len - 1, Math.max(0, i + j)) * step];
        dst[start + i * step] = sum / (2 * SPREAD + 1);
      }
    }
  };
  for (let n = 0; n < 3; n++) {
    pass(field, tmp, w, h, w, 1);
    pass(tmp, field, h, w, 1, w);
  }
}

function paint(card, backdrop, sample) {
  const box = backdrop.getBoundingClientRect();
  const width = Math.round(box.width);
  const height = Math.round(box.height);
  if (!width || !height) return;

  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const base = rgb(probe, getComputedStyle(card).getPropertyValue('--mq-base'));

  // The sample as the card draws its image: covering the box, placed by background-position.
  const sw = sample.naturalWidth;
  const sh = sample.naturalHeight;
  const scale = Math.max(width / sw, height / sh);
  const style = getComputedStyle(backdrop);
  const left = ((width - sw * scale) * parseFloat(style.backgroundPositionX)) / 100 || 0;
  const top = ((height - sh * scale) * parseFloat(style.backgroundPositionY)) / 100 || 0;
  const canvas = document.createElement('canvas');
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sample, 0, 0);
  const data = ctx.getImageData(0, 0, sw, sh).data;

  const gw = Math.ceil(width / STEP);
  const gh = Math.ceil(height / STEP);
  const field = new Float32Array(gw * gh);

  for (const { r, color, opacity } of texts(card, probe)) {
    const x0 = Math.max(0, Math.floor((r.left - box.left - left) / scale));
    const x1 = Math.min(sw, Math.ceil((r.right - box.left - left) / scale));
    const y0 = Math.max(0, Math.floor((r.top - box.top - top) / scale));
    const y1 = Math.min(sh, Math.ceil((r.bottom - box.top - top) / scale));
    if (x1 <= x0 || y1 <= y0) continue;

    const pixels = [];
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * sw + x) * 4;
        const c = [data[i], data[i + 1], data[i + 2]];
        pixels.push({ c, y: lum(c) });
      }
    }
    const amount = needed(pixels, color, opacity, base);
    if (!amount) continue;

    const cx0 = Math.max(0, Math.floor((r.left - box.left) / STEP) - REACH);
    const cx1 = Math.min(gw, Math.ceil((r.right - box.left) / STEP) + REACH);
    const cy0 = Math.max(0, Math.floor((r.top - box.top) / STEP) - REACH);
    const cy1 = Math.min(gh, Math.ceil((r.bottom - box.top) / STEP) + REACH);
    for (let y = cy0; y < cy1; y++) for (let x = cx0; x < cx1; x++) field[y * gw + x] = Math.max(field[y * gw + x], amount);
  }

  blur(field, gw, gh);

  const out = document.createElement('canvas');
  out.width = gw;
  out.height = gh;
  const octx = out.getContext('2d');
  const img = octx.createImageData(gw, gh);
  for (let i = 0; i < field.length; i++) {
    img.data.set(base, i * 4);
    img.data[i * 4 + 3] = Math.min(255, Math.ceil(field[i] * 255));
  }
  octx.putImageData(img, 0, 0);
  backdrop.style.setProperty('--mq-wash', `url("${out.toDataURL()}")`);
}

/**
 * Measure again for the card's current image and size. The sample loads once
 * per image; a resize repaints a moment after it settles, `now` at once.
 */
export function measureWash(card, now = false) {
  const backdrop = card.querySelector('.MarqueeHero-backdrop');
  if (!backdrop || !card.classList.contains('MarqueeHero--theme')) return;
  const src = /url\(["']?(.+?)["']?\)/.exec(backdrop.style.backgroundImage)?.[1];
  if (!src) return;

  if (backdrop.marqueeWashSrc !== src) {
    backdrop.marqueeWashSrc = src;
    backdrop.style.removeProperty('--mq-wash');
    const sample = new Image();
    sample.crossOrigin = 'anonymous';
    sample.src = sampleUrl(src);
    backdrop.marqueeWashSample = sample
      .decode()
      .then(() => sample)
      .catch(() => null);
  }

  const run = () =>
    backdrop.marqueeWashSample.then((sample) => {
      if (!sample || backdrop.marqueeWashSrc !== src) return;
      try {
        paint(card, backdrop, sample);
      } catch (error) {
        // A sample the browser won't let us read (no CORS): keep the even wash.
        backdrop.style.removeProperty('--mq-wash');
      }
    });

  clearTimeout(backdrop.marqueeWashTimer);
  if (now) run();
  else backdrop.marqueeWashTimer = setTimeout(run, 120);
}

/** The colours a wash is drawn for, which light and dark mode change. */
const colors = (card) => {
  const style = getComputedStyle(card);
  return `${style.getPropertyValue('--mq-base')}|${style.color}`;
};

/**
 * Keep a card's wash measured: when the card's size changes (a narrower window,
 * a season list opening), and when light and dark mode switch (Wlork,
 * ernestdefoe.online d/135 post 74). Themes switch by changing attributes on
 * <html> or <body>, or follow the system setting; the wash is drawn again from
 * the image already read, in the same task, so no frame shows the old colours.
 * Returns a function that stops watching.
 */
export function watchWash(card) {
  const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measureWash(card));
  resize?.observe(card);

  let drawnFor = colors(card);
  const recolor = () => {
    const now = colors(card);
    if (now === drawnFor) return;
    drawnFor = now;
    measureWash(card, true);
  };
  const attributes = new MutationObserver(recolor);
  attributes.observe(document.documentElement, { attributes: true });
  attributes.observe(document.body, { attributes: true });
  const system = window.matchMedia?.('(prefers-color-scheme: dark)');
  system?.addEventListener?.('change', recolor);

  return () => {
    resize?.disconnect();
    attributes.disconnect();
    system?.removeEventListener?.('change', recolor);
    clearTimeout(card.querySelector('.MarqueeHero-backdrop')?.marqueeWashTimer);
  };
}
