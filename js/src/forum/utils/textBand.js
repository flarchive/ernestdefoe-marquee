/**
 * Where a theme-look card's text runs over its background image, so light mode
 * can lift the image only there and leave the rest of it untouched (Wlork,
 * ernestdefoe.online d/135 posts 63 and 66). Each line of the card's text gets
 * a rectangle from the card's left edge to its rightmost word; together,
 * padded and blurred, they make a soft-edged mask (--mq-lift on the image).
 * The padding is wide enough that every word sits where the mask is solid.
 * The mask is set only once the image is drawn: the lift has nothing to blend
 * with over an image still loading, or one that failed, and would show as grey
 * blocks behind the text. Until then there is no lift, and no image under the
 * text either.
 */
const BLUR = 14; // px, the mask's soft edge
const PAD = 3 * BLUR; // the mask is solid this far around each word

/** The boxes of the card's words themselves (a heading's box spans the card). */
function textBoxes(card) {
  const walker = document.createTreeWalker(card.querySelector('.MarqueeHero-inner') || card, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const boxes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim() || node.parentElement.closest('.MarqueeHero-shots, .MarqueeHero-poster')) continue;
    range.selectNodeContents(node);
    boxes.push(...range.getClientRects());
  }
  return boxes;
}

export function measureTextBand(card) {
  const backdrop = card.querySelector('.MarqueeHero-backdrop');
  if (!backdrop || !card.classList.contains('MarqueeHero--theme')) return;

  const image = backdrop.getBoundingClientRect();
  const width = Math.round(image.width);
  const height = Math.round(image.height);
  if (!width || !height) return;

  const rows = textBoxes(card)
    .filter((r) => r.width && r.height && r.top < image.bottom && r.bottom > image.top)
    .map((r) => ({ top: r.top - image.top - PAD, bottom: r.bottom - image.top + PAD, right: r.right - image.left + PAD }))
    .sort((a, b) => a.top - b.top);

  // Words on the same line (starting above the middle of the last line) become
  // one row, out to the rightmost of them.
  const lines = [];
  for (const row of rows) {
    const last = lines[lines.length - 1];
    if (last && row.top + PAD < (last.top + last.bottom) / 2) {
      last.bottom = Math.max(last.bottom, row.bottom);
      last.right = Math.max(last.right, row.right);
    } else lines.push({ ...row });
  }

  const edge = 4 * BLUR; // the filter's room past the image, so its edges stay solid
  const rects = lines
    .map((r) => `<rect x="${-edge}" y="${Math.floor(r.top)}" width="${Math.ceil(r.right + edge)}" height="${Math.ceil(r.bottom - r.top)}"/>`)
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<filter id="b" filterUnits="userSpaceOnUse" x="${-edge}" y="${-edge}" width="${width + 2 * edge}" height="${height + 2 * edge}">` +
    `<feGaussianBlur stdDeviation="${BLUR}"/></filter><g filter="url(#b)">${rects}</g></svg>`;

  backdrop.marqueeLift = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const src = /url\(["']?(.+?)["']?\)/.exec(backdrop.style.backgroundImage)?.[1];
  if (src && backdrop.marqueeLiftSrc === src) {
    backdrop.style.setProperty('--mq-lift', backdrop.marqueeLift);
    return;
  }

  backdrop.style.removeProperty('--mq-lift');
  if (!src) return;
  const img = new Image();
  img.src = src;
  img.decode().then(
    () => {
      if (!backdrop.style.backgroundImage.includes(src)) return;
      backdrop.marqueeLiftSrc = src;
      backdrop.style.setProperty('--mq-lift', backdrop.marqueeLift);
    },
    () => backdrop.style.removeProperty('--mq-lift')
  );
}
