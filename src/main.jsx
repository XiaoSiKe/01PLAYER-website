import { StrictMode, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from './Theme';
import { LanguageProvider } from './Language';
import { enableListingNavigation, listingPages } from './community/listing-navigation';
import StartupGate from './components/StartupGate';
import { homeSectionPaths, pageFromPath, pagePaths } from './data/page-paths';
import { trafficPages } from './data/traffic-pages';
import './styles.css';
import './theme.css';

const loadPlan = () => import('./plans/PlanPage');
const pages = {
  rebirth: loadPlan,
  wallbreakers: loadPlan,
  creators: loadPlan,
  ...(import.meta.env.DEV ? { 'plan-marks': () => import('./plans/MarkPicker') } : {}),
  'time-machine': () => import('./time-machine/TimeMachinePage'),
  ...listingPages,
  earth: () => import('./earth-guide/EarthGuidePage'),
  research: () => import('./ResearchPage'),
  mentors: () => import('./MentorsPage'),
  leadership: () => import('./LeadershipPage'),
  pioneers: () => import('./PioneersPage'),
};
function reportPageView(trafficPage) {
  if (!globalThis.crypto?.randomUUID || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  const storageKey = '01player-visitor';
  let visitor = crypto.randomUUID();
  try {
    visitor = localStorage.getItem(storageKey) || visitor;
    localStorage.setItem(storageKey, visitor);
  } catch { /* A visit can still be counted when storage is unavailable. */ }
  void fetch('/api/community/page-view', {
    method: 'POST', credentials: 'omit', keepalive: true,
    headers: { 'content-type': 'application/json', 'x-community-request': '1' },
    body: JSON.stringify({ page: trafficPage, id: crypto.randomUUID(), visitor }),
  }).catch(() => {});
}

const loadHome = () => import('./App');

function LandingPage({ Page, position }) {
  useLayoutEffect(() => {
    const [left, top] = position || [0, 0];
    const restore = () => window.scrollTo({ top, left, behavior: 'instant' });
    restore();
    const main = document.querySelector('#community-main, #hero-title');
    main?.focus({ preventScroll: true });
    // A returning list may need its records before it has enough height.
    if (!top || scrollY >= top - 1) return;
    const observer = new ResizeObserver(() => {
      restore();
      if (scrollY >= top - 1) stop();
    });
    const stop = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const type of ['pointerdown', 'wheel', 'keydown']) window.removeEventListener(type, stop);
    };
    const timer = setTimeout(stop, 3000);
    for (const type of ['pointerdown', 'wheel', 'keydown']) window.addEventListener(type, stop, { passive: true });
    observer.observe(document.getElementById('root'));
    return stop;
  }, [position]);
  return <Page restorePosition={Boolean(position)} />;
}

export function mountSite() {
  const address = new URL(window.location.href);
  const legacyPage = address.searchParams.get('page');
  const legacySection = address.pathname === '/' && legacyPage === null && !address.searchParams.has('project')
    ? address.hash.slice(1)
    : null;
  const shortPage = pageFromPath(address.pathname)
    ?? (Object.hasOwn(pagePaths, legacyPage) ? legacyPage : null)
    ?? (Object.hasOwn(homeSectionPaths, legacySection) ? legacySection : null);
  const pageId = shortPage ?? legacyPage;
  const isHomeSection = Object.hasOwn(homeSectionPaths, shortPage);
  const projectId = isHomeSection ? null : address.searchParams.get('project');
  if (shortPage) {
    address.pathname = pagePaths[shortPage];
    address.searchParams.delete('page');
    if (isHomeSection && address.hash === `#${shortPage}`) address.hash = '';
    if (address.href !== window.location.href) {
      window.history.replaceState(window.history.state, '', address);
    }
  }

  const homepage = !Object.hasOwn(pages, pageId) && projectId === null;
  const trafficPage = Object.hasOwn(trafficPages, pageId) ? pageId : homepage ? 'home' : 'project';
  if (document.prerendering) {
    document.addEventListener('prerenderingchange', () => reportPageView(trafficPage), { once: true });
  } else {
    reportPageView(trafficPage);
  }

  const loadPage = Object.hasOwn(pages, pageId) ? pages[pageId]
    : projectId !== null ? () => import('./ProjectPage') : loadHome;
  const root = createRoot(document.getElementById('root'));
  const render = child => root.render(
    <StrictMode>
      <LanguageProvider>
        <ThemeProvider>
          {child}
        </ThemeProvider>
      </LanguageProvider>
    </StrictMode>,
  );
  render(<StartupGate loadPage={loadPage} projectId={projectId} skipIntro={pageId === 'time-machine' || pageId === 'earth'} />);
  enableListingNavigation(loadHome, (Page, section, entry, position) => {
    render(<LandingPage Page={Page} key={entry} position={position} />);
    reportPageView(section);
  });
}
