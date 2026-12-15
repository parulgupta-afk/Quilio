/**
 * Helper utilities for post URLs and reading-time estimates.
 */
/**
 * Return the canonical client route path for a post.
 * @param {object} post
 * @returns {string}
 */
export function postHref(post) {
  return post?.slug ? `/post/${post.slug}` : `/post/${post?._id}`;
}

/**
 * Estimate reading time in minutes at 200 words per minute.
 * @param {object} post
 * @returns {number}
 */
export function readingMinutes(post) {
  const text = `${post?.title || ''} ${post?.excerpt || ''} ${post?.content || ''}`;
  const words = text.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/**
 * Strip markdown/HTML and truncate post text to a clean excerpt.
 * @param {object} post
 * @param {number} [max=140]
 * @returns {string}
 */
export function cleanExcerpt(post, max = 140) {
  const raw = (post?.excerpt || post?.content || '')
    .replace(/#{1,6}\s*/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\n+/g, ' ')
    .trim();
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max)}…`;
}

/**
 * Derive an uppercase category label from the post's primary tag.
 * @param {object} post
 * @returns {string}
 */
export function categoryLabel(post) {
  const tag = post?.tags?.[0];
  if (tag) return String(tag).replace(/-/g, ' ').toUpperCase();
  return 'KNOWLEDGE';
}
