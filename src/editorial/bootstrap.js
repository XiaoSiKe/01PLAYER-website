async function start() {
  const preview = new URLSearchParams(location.search).get('editPreview');
  const prepared = preview ? null : window.__clubContentRequest;
  delete window.__clubContentRequest;
  const controller = prepared?.controller || new AbortController();
  const timeout = setTimeout(() => controller.abort(), preview ? 12000 : 1100);
  const target = preview ? '/cms-api/site-preview?key=' + encodeURIComponent(preview) : '/site-content/manifest.json';
  // The archive owns replacements of shared photos. Read its small source map
  // alongside the CMS snapshot before any page derives its image references.
  const photoSources = fetch('/api/community/albums?view=photo-sources', { credentials: 'omit', signal: controller.signal })
    .then(response => response.ok ? response.json() : {})
    .catch(() => ({}));
  try {
    const response = await (prepared?.response || fetch(target, { credentials:'same-origin', signal:controller.signal }));
    if (response?.ok && response.headers.get('content-type')?.includes('application/json')) {
      const content = await response.json();
      if (!content || !content.sections || typeof content.sections !== 'object') throw Error('栏目内容暂时无法读取。');
      globalThis.__clubContent=content;
    } else if (preview) throw Error('请先登录运营后台，再打开草稿预览。');
  } catch (error) {
    if (preview) {
      document.getElementById('root').textContent = error.name==='AbortError' ? '预览连接超时，请刷新重试。' : error.message;
      return;
    }
  } finally {
    const sources = await photoSources;
    if (sources && typeof sources === 'object' && !Array.isArray(sources)) {
      const content = globalThis.__clubContent || { sections: {} };
      globalThis.__clubContent = { ...content, assets: { ...content.assets,
        ...Object.fromEntries(Object.entries(sources).filter(([, source]) => typeof source === 'string')) } };
    }
    clearTimeout(timeout);
  }
  await import('../main.jsx');
}
let departing = false;
const onPageHide = () => { departing = true; };
window.addEventListener('pagehide', onPageHide, { once: true });
start().catch(() => {
  // Leaving the document can cancel its module requests, especially in WebKit.
  if (departing) return;
  const root = document.getElementById('root');
  if (!root) return;
  const loading = root.querySelector('.project-loading') || root;
  const message = document.createElement('div');
  message.setAttribute('role', 'alert');
  const text = document.createElement('p');
  text.textContent = '页面暂时无法加载，请刷新重试。';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = '重新加载';
  retry.addEventListener('click', () => location.reload());
  message.append(text, retry);
  loading.setAttribute('aria-busy', 'false');
  loading.style.color = document.documentElement.dataset.theme === 'light' ? '#202024' : '#f5f5f5';
  loading.replaceChildren(message);
}).finally(() => window.removeEventListener('pagehide', onPageHide));
