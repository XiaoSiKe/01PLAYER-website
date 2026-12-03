import { useEffect, useState } from 'react';
import { guideContent } from '../../server/guide-content.mjs';

const refreshInterval = 120_000;

export function useGuideContent() {
  const [content, setContent] = useState(() => {
    const rows = globalThis.__clubContent?.sections?.earthGuide;
    return rows ? { revision: JSON.stringify(rows), ...guideContent(rows) } : null;
  });
  useEffect(() => {
    let request;
    let etag;
    async function refresh() {
      if (request || document.hidden) return;
      const controller = new AbortController();
      request = controller;
      const timeout = setTimeout(() => controller.abort(), 20000);
      try {
        const preview = new URLSearchParams(location.search).get('editPreview') === 'earthGuide';
        const response = await fetch(preview ? '/cms-api/site-preview?key=earthGuide' : '/site-content/earth-guide.json', {
          cache: 'no-store', signal: controller.signal,
          headers: !preview && etag ? { 'If-None-Match': etag } : undefined,
        });
        if (!response.ok) return;
        const data = await response.json();
        const next = preview ? { revision: JSON.stringify(data.sections?.earthGuide), ...guideContent(data.sections?.earthGuide ?? []) } : data;
        if (!controller.signal.aborted && typeof next?.revision === 'string' && Array.isArray(next.groups) && next.articles) {
          etag = preview ? null : response.headers.get('etag');
          setContent(current => current?.revision === next.revision ? current : next);
        }
      } catch {
        // An unavailable source leaves the last loaded articles readable.
      } finally {
        clearTimeout(timeout);
        request = null;
      }
    }
    refresh();
    const timer = window.setInterval(refresh, refreshInterval);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return content;
}
