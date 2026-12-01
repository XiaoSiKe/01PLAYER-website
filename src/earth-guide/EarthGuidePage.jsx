import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FiArrowLeft, FiArrowRight, FiFolder, FiGithub, FiSearch, FiX } from 'react-icons/fi';
import SiteNavigation, { MENU_COLORS, SiteReturn } from '../components/SiteNavigation';
import StaggeredMenu from '../StaggeredMenu';
import useMediaQuery from '../components/useMediaQuery';
import { mobileReturnStyle } from '../components/useReturnControl';
import SpecularButton from '../SpecularButton';
import { AccountHeading } from '../community/account/AccountAccess';
import { useLanguage } from '../Language';
import { useGuideContent } from './useGuideContent';
import GuideOutline from './GuideOutline';
import GuideFolders from './GuideFolders';
import { guideCollections, guideFolderTree, visibleGuideGroups } from './guideStructure';
import { findArticleHeading, GuideHeading, GuideMarkdown, readArticle } from './GuideMarkdown';
import './earth-guide.css';

const emptyGroups = [];
const title = '「零一玩家」地球生存攻略';
const homeId = 'overview';
const repository = 'https://github.com/XiaoSiKe/01player-earth-survival-guide';
function ChapterDirectory({ groups, current, homeTitle, onNavigate, animated = false }) {
  const label = text => animated ? <span className="sm-panel-itemLabel">{text}</span> : text;
  const renderGroup = (group, nested = false) => {
    const Heading = nested ? 'h3' : 'h2';
    return <section key={group.id}>
      <Heading><a href={`#${group.id}`} onClick={onNavigate}>{label(group.title)}</a></Heading>
      {group.chapters.map(chapter => <a key={chapter.id} href={`#${chapter.id}`}
        aria-current={chapter.id === current ? 'page' : undefined} onClick={onNavigate}>{label(chapter.title)}</a>)}
    </section>;
  };
  return <nav aria-label="章节导航" className="guide-directory">
    <a className="guide-home-link" href={`#${homeId}`} aria-current={!current ? 'page' : undefined}
      onClick={onNavigate}>{label(homeTitle)}</a>
    {guideCollections(groups).map(section => section.title
      ? <section key={section.id} className="guide-directory-collection">
        <h2><a href={`#${section.id}`} onClick={onNavigate}>{label(section.title)}</a></h2>
        {section.groups.map(group => renderGroup(group, true))}
      </section>
      : section.groups.map(group => renderGroup(group)))}
  </nav>;
}

function GuideOverview({ groups, article, focusId }) {
  const folders = useMemo(() => guideFolderTree(groups), [groups]);
  return <article id={homeId} className="guide-article">
    <h1>{title}</h1>
    {article ? (article.body && <GuideMarkdown chapterId={homeId} body={article.body} />)
      : <p className="guide-lead">一本面向大学生的学习、生活与 AI 实践指南。</p>}
    <section className="guide-reading" aria-labelledby="reading">
      <h2 id="reading">章节目录</h2>
      {groups.length ? <GuideFolders groups={folders} focusId={focusId} /> : <p>暂无已发布文章。</p>}
    </section>
  </article>;
}

function GuideChapter({ chapter, chapters, article, homeTitle }) {
  const { body, author, university, uploadedAt } = readArticle(chapter.id, article);
  const index = chapters.indexOf(chapter);
  const opening = chapter.group.chapters[0];
  const previous = chapters[index - 1] ?? { id: homeId, title: homeTitle };
  const next = chapters[index + 1];
  return <article className="guide-article guide-article--chapter">
    <nav className="guide-breadcrumb" aria-label="所属分组">
      <a href={`#${chapter.group.collection ? chapter.group.id : opening.id}`} aria-label={`返回「${chapter.group.title}」${chapter.group.collection ? '文件夹' : '开篇'}`}>
        <FiFolder aria-hidden="true" />{chapter.group.title}
      </a>
    </nav>
    <GuideHeading as="h1" id={chapter.id} href={`#${chapter.id}`}>{chapter.title}</GuideHeading>
    <dl className="guide-article-meta">
      <div><dt>作者</dt><dd>{author || '待补充'}</dd></div>
      <div><dt>学校</dt><dd>{university || '待补充'}</dd></div>
      <div><dt>上传时间</dt><dd>{uploadedAt ? <time dateTime={uploadedAt}>{uploadedAt}</time> : '待发布'}</dd></div>
    </dl>
    <GuideMarkdown chapterId={chapter.id} body={body || '本章内容待补充。'} />
    <footer className="guide-chapter-footer">
      <nav className="guide-adjacent" aria-label="相邻章节">
        <SpecularButton size="sm" radius={12} href={`#${previous.id}`} rel="prev">
          <FiArrowLeft aria-hidden="true" />
          <span className="guide-adjacent-copy"><small lang="en">Previous</small><span>{previous.title}</span></span>
        </SpecularButton>
        {next && <SpecularButton size="sm" radius={12} href={`#${next.id}`} rel="next">
          <span className="guide-adjacent-copy"><small lang="en">Next</small><span>{next.title}</span></span>
          <FiArrowRight aria-hidden="true" />
        </SpecularButton>}
      </nav>
    </footer>
  </article>;
}

export default function EarthGuidePage() {
  const { t } = useLanguage();
  const page = useRef(null);
  const main = useRef(null);
  const searchDialog = useRef(null);
  const searchInput = useRef(null);
  const [hash, setHash] = useState(() => location.hash.slice(1));
  const [query, setQuery] = useState('');
  const content = useGuideContent();
  const publishedGroups = content?.groups ?? emptyGroups;
  const homeArticle = content?.articles?.[homeId];
  const homeTitle = homeArticle?.title || '攻略首页';
  const groups = useMemo(() => visibleGuideGroups(publishedGroups), [publishedGroups]);
  const chapters = useMemo(() => groups.flatMap(group => group.chapters.map(chapter => ({ ...chapter, group }))), [groups]);
  const [chapterHash, headingHash] = hash.split('/', 2);
  const chapter = chapters.find(item => item.id === chapterHash);
  const chapterId = chapter?.id;
  const chapterTitle = chapter?.title;
  const article = chapter && content?.articles[chapterId];
  const fragmentArticle = headingHash ? article ?? (chapterHash === homeId ? homeArticle : undefined) : undefined;
  const groupId = groups.find(group => group.id === hash)?.id || guideCollections(groups).find(section => section.title && section.id === hash)?.id;
  const mobile = useMediaQuery('(max-width: 760px)');
  const backHref = chapter ? (chapter.group.collection ? '#' + chapter.group.id : '#reading') : '/#directions';
  const matchedItems = mobile && !query.trim() ? [] : [{ id: homeId, title: homeTitle }, ...chapters]
    .filter(item => (item.title + (item.group?.title || '')).toLowerCase().includes(query.trim().toLowerCase()));

  useLayoutEffect(() => {
    const root = page.current;
    const header = root.querySelector('.staggered-menu-header');
    if (!header) return;
    const measure = () => root.style.setProperty('--guide-header-height', `${header.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    measure();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function navigate() {
      setHash(location.hash.slice(1));
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useLayoutEffect(() => {
    document.title = chapterTitle ? `${chapterTitle} · ${title}` : title;
    const articleHeading = (chapterId || chapterHash === homeId) && headingHash && findArticleHeading(headingHash);
    if (articleHeading) {
      articleHeading.focus({ preventScroll: true });
      articleHeading.scrollIntoView();
    } else if (groupId) {
      const heading = document.getElementById(groupId);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView();
    } else if (hash === 'reading') {
      document.getElementById(hash)?.scrollIntoView();
    } else if (chapterId || chapterHash === homeId) {
      main.current.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [chapterId, chapterHash, chapterTitle, hash, headingHash, groupId, fragmentArticle]);

  const openSearch = useCallback(() => {
    const dialog = searchDialog.current;
    if (dialog.open) {
      searchInput.current.focus();
      return;
    }
    setQuery('');
    dialog.showModal();
    searchInput.current.focus();
  }, []);

  useEffect(() => {
    function keydown(event) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        openSearch();
      }
    }
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [openSearch]);

  const searchButton = <SpecularButton size="sm" className={mobile ? 'nav-control guide-header-icon' : undefined}
    staticShine={mobile} style={mobile ? mobileReturnStyle : undefined}
    aria-haspopup="dialog" aria-keyshortcuts="Control+F Meta+F" ariaLabel={mobile ? t('搜索') : undefined} onClick={openSearch}>
    <FiSearch aria-hidden="true" />
    {!mobile && <>搜索<kbd className="guide-search-shortcut" aria-hidden="true">Ctrl+F</kbd></>}
  </SpecularButton>;
  const githubButton = <SpecularButton size="sm" className={mobile ? 'nav-control guide-header-icon' : 'guide-github'}
    staticShine={mobile} style={mobile ? mobileReturnStyle : undefined}
    href={repository} target="_blank" rel="noopener noreferrer" ariaLabel="GitHub">
    <FiGithub size={18} aria-hidden="true" />
  </SpecularButton>;

  return <div className="earth-guide" ref={page}>
    <a className="skip-link" href="#guide-content" onClick={event => {
      event.preventDefault();
      main.current.focus({ preventScroll: true });
      main.current.scrollIntoView();
    }}>跳到正文</a>
    <SiteNavigation standalone mobileDetail showMenu={!mobile} headerBrand={<AccountHeading title={t(mobile ? '攻略' : '地球生存攻略')} as="span" />}
      headerReturn={mobile ? <div className="guide-mobile-actions">
        {searchButton}
        {githubButton}
        <SiteReturn href={backHref} className="guide-header-icon" />
      </div> : <SiteReturn href={backHref} />}
      headerTrailing={mobile ? <StaggeredMenu embedded className="guide-directory-menu" menuLabel="目录" colors={MENU_COLORS}
        menuButtonColor="var(--site-ink)" changeMenuColorOnOpen={false}
        renderPanel={close => <ChapterDirectory groups={groups} current={chapterId} homeTitle={homeTitle} onNavigate={close} animated />} /> : undefined} />
    <div className={chapter ? 'guide-layout guide-layout--chapter' : 'guide-layout'}>
      <aside className="guide-directory-desktop">
        <ChapterDirectory groups={groups} current={chapterId} homeTitle={homeTitle} />
      </aside>
      <main id="guide-content" ref={main} tabIndex={-1} lang="zh-CN">
        {!mobile && <div className="guide-toolbar">
          <div className="guide-tools">
            {searchButton}
            {githubButton}
          </div>
        </div>}
        {chapter ? <GuideChapter chapter={chapter} chapters={chapters} article={article} homeTitle={homeTitle} />
          : <GuideOverview groups={groups} article={homeArticle} focusId={hash} />}
      </main>
      {chapter ? <GuideOutline key={chapter.id} chapter={chapter} article={article} main={main} /> : <aside className="guide-outline" aria-label="本页目录">
        <p>本页目录</p>
        <nav aria-label="首页小节"><a href="#reading">章节目录</a>{groups.map(group => <a key={group.id} href={`#${group.id}`} style={{'--outline-level':1}}>{group.title}</a>)}</nav>
      </aside>}
    </div>
    <dialog ref={searchDialog} className="guide-search-dialog" aria-labelledby="guide-search-title" onClose={() => setQuery('')}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) { event.stopPropagation(); return; }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); searchDialog.current.close(); }
      }}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="guide-search-panel">
        <header>
          <h2 id="guide-search-title">搜索攻略</h2>
          <SpecularButton size="sm" ariaLabel="关闭搜索" onClick={() => searchDialog.current.close()}><FiX aria-hidden="true" /></SpecularButton>
        </header>
        <label className="guide-search-label">
          <FiSearch aria-hidden="true" />
          <input ref={searchInput} type="search" aria-label="章节或 Skill 名称" placeholder="输入章节或 Skill 名称…" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        {matchedItems.length ? <ul className="guide-search-results">
          {matchedItems.map(item => <li key={item.id}><a href={`#${item.id}`} onClick={() => searchDialog.current.close()}>{item.title}</a></li>)}
        </ul> : query.trim() && <p className="guide-search-empty" role="status">没有匹配的章节。</p>}
      </div>
    </dialog>
  </div>;
}
