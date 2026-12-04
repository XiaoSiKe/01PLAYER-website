import { projectCover } from './plaza/project-cover.js';
// This one-document handoff holds only anonymous, public list responses.
// Account details and each signed-in player's reactions are read at navigation.
import { communityMutationRevision } from './api.js';
import { imageSource } from '../components/imageSource.js';
import { featuredInSlots, newestProjectFirst } from './featured.js';
import { sampleEventPosters, sortCalendarEvents } from './players/events.js';

const feeds = new Map();
const lifetime = 15000;

function currentFeed(path) {
  const feed = feeds.get(path);
  return feed && feed.revision === communityMutationRevision && Date.now() < feed.expires ? feed : null;
}

function prepareCovers(path, rows) {
  if (document.hidden) return;
  const events = path === 'events';
  const featured = events ? featuredInSlots(sortCalendarEvents(rows), 2)
    : featuredInSlots([...rows].sort(newestProjectFirst), 3);
  const viewport = document.documentElement.clientWidth;
  const shell = viewport <= 760 ? viewport - 36 : Math.min(1512, viewport - Math.max(40, Math.min(156, viewport * .09)));
  const gap = Math.max(10, Math.min(18, viewport * .013));
  const available = events && viewport > 1050 ? Math.min((shell - gap) * .8, shell - gap - 292) : shell;
  const columns = events ? (viewport <= 600 ? 1 : featured.length)
    : Math.min(featured.length, viewport < 375 ? 1 : viewport <= 880 ? 2 : 3);
  const width = (available - (columns - 1) * gap) / Math.max(1, columns) - 2;
  const height = Math.min(196, width / 2.9);
  const images = [];
  for (const row of featured.slice(0, 2)) {
    const src = events ? row.coverUrl || (row.example && sampleEventPosters[row.id]?.src) : projectCover(row);
    if (!src || new URL(src, location.origin).origin !== location.origin) continue;
    const image = new Image();
    image.fetchPriority = 'low';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.src = imageSource(src, width, height, devicePixelRatio, 'cover');
    image.decode().catch(() => {});
    images.push(image);
  }
  return images;
}

function warmFeed(path, withCovers) {
  let feed = currentFeed(path);
  if (!feed) {
    feed = { revision: communityMutationRevision, expires: Date.now() + lifetime, rows: null, promise: null };
    feeds.set(path, feed);
    feed.timer = setTimeout(() => { if (feeds.get(path) === feed) feeds.delete(path); }, lifetime);
    feed.promise = fetch('/api/community/' + path + '?view=listing', { credentials: 'omit', signal: AbortSignal.timeout(6000) })
      .then(response => response.ok ? response.json() : null)
      .then(rows => {
        if (!Array.isArray(rows)) throw Error('Invalid public listing');
        feed.rows = rows;
        return rows;
      }).catch(() => {
        if (feeds.get(path) === feed) feeds.delete(path);
        return null;
      });
  }
  if (withCovers && !feed.preparingCovers) {
    feed.preparingCovers = true;
    feed.promise.then(rows => {
      if (rows && currentFeed(path) === feed) feed.images = prepareCovers(path, rows);
    }).catch(() => {});
  }
  return feed.promise;
}

export function warmCommunityListing(section) {
  const connection = navigator.connection;
  if (document.hidden || connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType)) return;
  if (section === 'players') return warmFeed('events', true);
  if (section === 'plaza') return Promise.all([warmFeed('events', false), warmFeed('projects', true)]);
}

export function listingWarmup(section) {
  return { events: currentFeed('events'), projects: section === 'plaza' ? currentFeed('projects') : null };
}

export function discardListingWarmup(prepared) {
  for (const [path, feed] of Object.entries(prepared)) {
    if (feed && feeds.get(path) === feed) { clearTimeout(feed.timer); feeds.delete(path); }
  }
}
