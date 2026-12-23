import app from 'flarum/forum/app';
import extractText from 'flarum/common/utils/extractText';

export const t = (key, params) => app.translator.trans(`ernestdefoe-marquee.forum.${key}`, params);
export const text = (key, params) => extractText(t(key, params));

const TMDB_IMAGES = 'https://image.tmdb.org/t/p/';
const IGDB_IMAGES = 'https://images.igdb.com/igdb/image/upload/';

// The nearest IGDB size for each TMDB size used here (api-docs.igdb.com#images).
const IGDB_SIZES = { w92: 'cover_small_2x', w185: 'thumb_2x', w300: 'screenshot_med', w342: 'cover_big_2x', w780: 'screenshot_big', w1280: '1080p' };

/**
 * An image URL at one of the TMDB sizes (w92, w185, w300, w342, w780, w1280).
 * IGDB images are stored as `igdb:{image_id}` and mapped to IGDB's own sizes.
 */
// Deezer serves any square size; these match the TMDB sizes used here.
const DEEZER_SIZES = { w92: 120, w185: 250, w300: 500, w342: 500, w780: 1000, w1280: 1000 };

// Open Library covers come in S, M and L; M is about 180px wide, L about 500px.
const OPEN_LIBRARY_SIZES = { w92: 'M', w185: 'M' };

export const img = (path, size) => {
  if (!path) return null;
  if (path.startsWith('ol:')) {
    const [, type, id] = path.split(':');
    return `https://covers.openlibrary.org/${type}/id/${id}-${OPEN_LIBRARY_SIZES[size] || 'L'}.jpg`;
  }
  if (path.startsWith('igdb:')) return `${IGDB_IMAGES}t_${IGDB_SIZES[size] || 'cover_big'}/${path.slice(5)}.jpg`;
  if (path.startsWith('deezer:')) {
    const [, type, md5] = path.split(':');
    const px = DEEZER_SIZES[size] || 500;
    return `https://cdn-images.dzcdn.net/images/${type}/${md5}/${px}x${px}-000000-80-0-0.jpg`;
  }
  return TMDB_IMAGES + size + path;
};

export const pad = (n) => String(n).padStart(2, '0');

export const runtime = (minutes) => {
  if (!minutes) return null;
  if (minutes < 60) return text('meta.runtime_minutes', { minutes });
  if (minutes % 60 === 0) return text('meta.runtime_hours_only', { hours: minutes / 60 });
  return text('meta.runtime_hours', { hours: Math.floor(minutes / 60), minutes: minutes % 60 });
};

export const date = (value) => (value ? dayjs(value).format('LL') : null);

export const sourceName = (kind) => ({ game: 'IGDB', music: 'Deezer', book: 'Open Library' })[kind] || 'TMDB';

/** Kind (movie | tv | game | music | book) for the first tag that has a source, if any. */
export const kindForTags = (tags) => {
  const map = app.forum.attribute('marqueeTags') || {};
  return (tags || []).map((tag) => map[tag.id()]).find(Boolean);
};

export const tagForKind = (kind) => {
  const map = app.forum.attribute('marqueeTags') || {};
  const id = Object.keys(map).find((tagId) => map[tagId] === kind);
  return id ? app.store.getById('tags', id) : null;
};

/** Whether titles carry the year: "Final Fantasy VII Remake (2020)". */
export const titleYear = () => app.forum.attribute('marqueeTitleYear') !== false;

/**
 * The discussion title for a title, one of its seasons, or one episode.
 * withYear overrides the admin switch.
 */
export const titleFor = ({ title, year, artist }, season, episode, withYear = titleYear()) => {
  const name = artist ? `${artist} – ${title}` : title;
  const base = year && withYear ? `${name} (${year})` : name;
  if (season && episode) return text('title.episode', { base, season: pad(season), episode: pad(episode.n), name: episode.title });
  if (season) return text('title.season', { base, number: season });
  return base;
};

/** What a discussion is linked to, or null. */
export const linkFor = (discussion) => {
  const media = discussion.marqueeMedia && discussion.marqueeMedia();
  if (!media) return null;

  return {
    media,
    season: discussion.marqueeSeason() || null,
    episode: discussion.marqueeEpisode() || null,
    seasonData: discussion.marqueeSeasonData() || null,
  };
};

/** The plain object the composer keeps for a picked title. */
export const pickFromMedia = (media) => ({
  id: media.id(),
  kind: media.kind(),
  externalId: media.externalId(),
  title: media.title(),
  year: media.year(),
  poster: media.poster(),
  artist: media.artist() || null,
  seasons: media.details()?.seasons || null,
  season: null,
  episode: null,
});

/**
 * IGDB's genres and game modes are a short fixed list, translated by key
 * (forum.genre.<slug>, forum.mode.<slug>). Titles stored before the slugs were
 * kept get them from the English name; anything unknown stays as it came.
 */
export const igdbTerms = (group, names, slugs) =>
  (names || []).map((name, i) => {
    const slug =
      (slugs && slugs[i]) ||
      String(name)
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/'/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    const key = `ernestdefoe-marquee.forum.${group}.${slug}`;
    return app.translator.translations[key] ? extractText(app.translator.trans(key)) : name;
  });

/** Admin display switches (on unless turned off). */
export const showScores = () => app.forum.attribute('marqueeScores') !== false;
export const showSourceLink = () => app.forum.attribute('marqueeSourceLink') !== false;
/** A game card's background: artwork_screenshot | artwork | none. */
export const gameBackdrop = () => app.forum.attribute('marqueeGameBackdrop') || 'artwork_screenshot';
/** The colour of a card with no background image; null = the forum's colour, or the theme's look. */
export const backdropColor = () => app.forum.attribute('marqueeBackdropColor') || null;
/** The colour behind a card that has a background image; null = the forum's colour, or the theme's look. */
export const imageBackdropColor = () => app.forum.attribute('marqueeImageBackdropColor') || null;
export const backdropTagColor = () => !!app.forum.attribute('marqueeBackdropTagColor');

/**
 * The colour a card takes from its discussion's tags: the first coloured tag, a
 * top-level one first (as Skylight's discussion page). When the tags carry more
 * than one colour, `chosen` (the admin's card colour, or the forum's) instead, so
 * no single tag stands for all of them.
 */
export const tagColor = (tags, chosen) => {
  const colored = (tags || []).filter((tag) => tag && tag.color());
  if (!colored.length) return null;

  if (new Set(colored.map((tag) => String(tag.color()).toLowerCase())).size > 1) return chosen;

  return (colored.find((tag) => !tag.isChild()) || colored[0]).color();
};

/** The forum's banner colour (as the welcome banner), else its primary colour. */
export const forumColor = () => {
  const css = getComputedStyle(document.body);
  return hexColor(css.getPropertyValue('--hero-bg').trim()) || hexColor(css.getPropertyValue('--primary-color').trim());
};

/**
 * Whether the theme's banner is see-through (Skylight, Broadsheet, Duskline):
 * a card without a colour of its own then looks like the theme's header, its
 * text in the theme's colours (Wlork, ernestdefoe.online d/135 post 60).
 */
export const clearBanner = () => {
  const ctx = (hexColor.ctx ||= document.createElement('canvas').getContext('2d'));
  ctx.fillStyle = '#010203';
  ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--hero-bg').trim() || '#010203';
  return /^rgba\(.*, 0\)$/.test(ctx.fillStyle);
};

/** A CSS colour (a theme's custom property, say) as #rrggbb, or null when it isn't an opaque one. */
export const hexColor = (value) => {
  const ctx = (hexColor.ctx ||= document.createElement('canvas').getContext('2d'));
  ctx.fillStyle = '#010203';
  ctx.fillStyle = value;
  return value && ctx.fillStyle !== '#010203' && ctx.fillStyle[0] === '#' ? ctx.fillStyle : null;
};
