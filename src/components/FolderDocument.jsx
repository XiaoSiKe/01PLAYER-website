import { useLayoutEffect, useRef } from 'react';
import { useLanguage } from '../Language';
import './FolderDocument.css';

export default function FolderDocument({ title, index }) {
  const { t } = useLanguage();
  const documentRef = useRef(null);
  const bodyRef = useRef(null);
  const titleRef = useRef(null);

  useLayoutEffect(() => {
    const root = documentRef.current;
    const body = bodyRef.current;
    const heading = titleRef.current;
    let disposed = false;
    function fit() {
      if (disposed || !root.clientWidth || !root.clientHeight) return;
      root.dataset.density = root.clientWidth < 64 ? 'compact' : root.clientWidth < 100 ? 'dense' : 'roomy';
      const maximum = parseFloat(getComputedStyle(body).fontSize) || 16;
      const availableWidth = body.clientWidth;
      const availableHeight = body.clientHeight;
      if (!availableWidth || !availableHeight) return;
      const fits = size => {
        heading.style.fontSize = size + 'px';
        return heading.scrollWidth <= availableWidth + 1 && heading.scrollHeight <= availableHeight + 1;
      };
      if (!fits(maximum)) {
        let lower = Math.min(4, maximum), upper = maximum;
        for (let i = 0; i < 9; i++) {
          const middle = (lower + upper) / 2;
          if (fits(middle)) lower = middle;
          else upper = middle;
        }
        heading.style.fontSize = Math.floor(lower * 10) / 10 + 'px';
      }
      root.closest('.folder-root')?.dispatchEvent(new Event('folder-content-update'));
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(root);
    observer.observe(body);
    observer.observe(heading);
    window.addEventListener('resize', fit);
    document.fonts?.ready.then(fit);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      disposed = true;
      observer.disconnect();
      window.removeEventListener('resize', fit);
      document.fonts?.removeEventListener('loadingdone', fit);
    };
  }, [title, t]);

  return <span className="home-folder-document" ref={documentRef}>
    <span className="home-folder-document__masthead"><span>01PLAYER</span><span aria-hidden="true">↗</span></span>
    <span className="home-folder-document__rule" />
    <span className="home-folder-document__body" ref={bodyRef}>
      <strong className="home-folder-document__title" ref={titleRef}>{title}</strong>
    </span>
    <span className="home-folder-document__footer">
      <span className="home-folder-document__index">{String(index + 1).padStart(2, '0')}</span>
      <span>{t('阅读专栏')}</span>
    </span>
  </span>;
}
