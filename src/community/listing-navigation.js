// Keep direct visits and detail/form links native. The home and two public
// listing pages can switch within the already bootstrapped site.
export const listingPages = {
  players: () => import('./players/PlayersPage'),
  plaza: () => import('./plaza/PlazaPage'),
};

const listParams = new Set(['from', 'q', 'filter', 'category', 'source', 'sort']);
function landing(url) {
  if (url.origin !== location.origin) return null;
  const path = url.pathname.replace(/\/$/, '');
  const section = path.slice(1);
  if (Object.hasOwn(listingPages, section) && [...url.searchParams.keys()].every(key => listParams.has(key))) return section;
  if (['', '/strategy', '/cooperation', '/join'].includes(path) && !url.search) return 'home';
  return null;
}

function canWarm() {
  const network = navigator.connection;
  return !document.hidden && !network?.saveData && !['slow-2g', '2g'].includes(network?.effectiveType);
}
function warmListing(section) {
  if (!Object.hasOwn(listingPages, section) || !canWarm()) return;
  listingPages[section]().catch(() => {});
  import('./listing-warmup.js').then(module => module.warmCommunityListing(section)).catch(() => {});
}

// Run after the home page has painted. Intent listeners below also cover a
// keyboard selection or a tap before the idle work gets a chance to run.
export function warmHomeListings() {
  const network = navigator.connection;
  // On slower links, leave bandwidth to the visible homepage until the visitor
  // points to a destination. Chrome reports downlink in megabits per second.
  if (!canWarm() || network?.effectiveType === '3g' || (network?.downlink > 0 && network.downlink < 3)) return;
  let idle;
  const prepare = () => {
    if (landing(new URL(location.href)) !== 'home') return;
    for (const section of Object.keys(listingPages)) warmListing(section);
  };
  const timer = setTimeout(() => {
    if (window.requestIdleCallback) idle = window.requestIdleCallback(prepare, { timeout: 1200 });
    else prepare();
  }, 950);
  return () => {
    clearTimeout(timer);
    if (idle !== undefined) window.cancelIdleCallback(idle);
  };
}

export function enableListingNavigation(loadHome, show) {
  if (!landing(new URL(location.href))) return;
  let activeEntry = history.state?.clubEntry;
  let sequence = 0;
  let pending = 0;
  let used = Boolean(activeEntry);
  const positions = new Map();
  const newEntry = () => performance.timeOrigin + '/' + (++sequence);

  function destination(event) {
    const link = event.target.closest?.('a[href]');
    if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
    const url = new URL(link.href);
    const section = landing(url);
    if (!section || (section === 'home' && landing(new URL(location.href)) === 'home')) return null;
    if (url.hash && section !== 'home') return null;
    return { link, url, section };
  }

  function intent(event) {
    const target = destination(event);
    if (target && !(event.relatedTarget instanceof Node && target.link.contains(event.relatedTarget))) warmListing(target.section);
  }

  async function open(url, section, restoring) {
    const request = ++pending;
    if (section !== 'home') warmListing(section);
    try {
      const { default: Page } = await (section === 'home' ? loadHome() : listingPages[section]());
      if (request !== pending) return;
      if (!restoring) {
        if (!activeEntry) {
          activeEntry = newEntry();
          history.replaceState({ ...history.state, clubEntry: activeEntry }, '');
        }
        positions.set(activeEntry, [scrollX, scrollY]);
        activeEntry = newEntry();
        history.pushState({ clubEntry: activeEntry }, '', url);
      }
      used = true;
      show(Page, section, activeEntry, restoring ? positions.get(activeEntry) : undefined);
    } catch {
      if (request === pending) {
        if (restoring) location.reload();
        else location.assign(url);
      }
    }
  }

  document.addEventListener('pointerover', intent);
  document.addEventListener('focusin', intent);
  document.addEventListener('pointerdown', intent, { passive: true });
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    ++pending;
    if (event.defaultPrevented) return;
    const target = destination(event);
    if (!target) return;
    event.preventDefault();
    void open(target.url, target.section, false);
  });
  window.addEventListener('popstate', () => {
    ++pending;
    if (!used || history.state?.clubEntry === activeEntry) return;
    positions.set(activeEntry, [scrollX, scrollY]);
    activeEntry = history.state?.clubEntry;
    const url = new URL(location.href);
    const section = landing(url);
    if (section) void open(url, section, true);
    else location.reload();
  });
  window.addEventListener('pagehide', () => { ++pending; });
}
