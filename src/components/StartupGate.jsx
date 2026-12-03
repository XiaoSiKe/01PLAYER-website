import { useLanguage } from '../Language';
import { useEffect, useState } from 'react';
import UniqueLoading from './UniqueLoading';

export default function StartupGate({ loadPage, projectId, skipIntro = false }) {
  const { t } = useLanguage();
  const [Page, setPage] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadPage().then(module => {
      if (!active) return;
      performance.mark('site:first-screen-ready');
      setPage(() => module.default);
    })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [loadPage]);

  if (Page) return <Page projectId={projectId} />;
  if (skipIntro && !failed) return null;
  return <main className="project-loading startup-loading" aria-busy={!failed} data-startup-state={failed ? 'error' : 'loading'}>
    <div className="startup-loading__content">
      <UniqueLoading text={t(failed ? '加载遇到问题' : '正在准备首屏')} />
      {failed && <>
        <p className="startup-loading__title">{t("加载遇到问题")}</p>
        <p className="startup-loading__hint" role="alert">{t("请检查网络连接，再试一次。")}</p>
        <button className="startup-loading__retry" onClick={() => window.location.reload()}>{t("重新加载")}</button>
      </>}
    </div>
  </main>;
}
