/**
 * Where a theme-look card's text runs over its background image, so light mode
 * can wash the image only there and leave the rest of it crisp (Wlork,
 * ernestdefoe.online d/135 post 63). On a wide screen most text sits in a left
 * column; only a few rows (chips, credits) reach right across the image. Three
 * custom properties on the image describe that: --mq-band-top and
 * --mq-band-bottom, the rows reaching past REACH of the card's width, and
 * --mq-col, how far right the rest of the text goes. Without them (before the
 * first measure) the CSS washes the whole image, which is safe. Text low enough
 * that the image has faded out under it (FADED of its height) doesn't count.
 */
const REACH = 0.7;
const FADED = 0.85;

/** The boxes of the card's words themselves (a heading's box spans the card). */
function textBoxes(card) {
  const walker = document.createTreeWalker(card.querySelector('.MarqueeHero-inner') || card, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  const boxes = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim() || node.parentElement.closest('.MarqueeHero-shots, .MarqueeHero-poster')) continue;
    range.selectNodeContents(node);
    boxes.push(range.getBoundingClientRect());
  }
  return boxes;
}

export function measureTextBand(card) {
  const backdrop = card.querySelector('.MarqueeHero-backdrop');
  if (!backdrop || !card.classList.contains('MarqueeHero--theme')) return;

  const box = card.getBoundingClientRect();
  const image = backdrop.getBoundingClientRect();
  const texts = textBoxes(card)
    .filter((r) => r.width && r.height && r.top - image.top < image.height * FADED)
    .map((r) => ({ top: r.top - image.top, bottom: r.bottom - image.top, right: r.right - box.left }));

  const far = texts.filter((r) => r.right > box.width * REACH);
  const top = far.length ? Math.min(...far.map((r) => r.top)) : -1e4;
  const bottom = far.length ? Math.max(...far.map((r) => r.bottom)) : -1e4;
  const col = Math.max(0, ...texts.filter((r) => r.bottom < top || r.top > bottom).map((r) => r.right));

  backdrop.style.setProperty('--mq-band-top', `${Math.floor(top)}px`);
  backdrop.style.setProperty('--mq-band-bottom', `${Math.ceil(bottom)}px`);
  backdrop.style.setProperty('--mq-col', `${Math.ceil((col / box.width) * 100)}%`);
}
