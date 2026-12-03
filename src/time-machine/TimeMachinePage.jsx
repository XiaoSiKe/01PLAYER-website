import { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import ChoiceMenu from '../components/ChoiceMenu';
import SiteNavigation, { MENU_COLORS } from '../components/SiteNavigation';
import StaggeredMenu from '../StaggeredMenu';
import useMediaQuery from '../components/useMediaQuery';
import SpecularButton from '../SpecularButton';
import { imageDimensions, imageOriginal } from '../components/imageSource';
import PhantomGallery from './PhantomGallery';
import ArchiveActions from './ArchiveActions';
import EventAlbumPhotoForm from './EventAlbums';
import { communityApi } from '../community/api';
import { AccountHeading } from '../community/account/AccountForms';
import { useLanguage } from '../Language';
import { archivePhotoCaption, combineArchiveAlbums, historicalPhotoId, timeMachinePhotos } from './photos';
import { archiveCategories as categories, archiveModules, archivePhotoCategory, archivePhotoMatches, archiveAlbumMatches } from '../../server/archive-categories.mjs';
import { eventCategories } from '../../server/event-categories.mjs';
import './time-machine.css';

const archiveCategories = { ...categories, ...archiveModules };

function ArchiveDirectory({ activeCategory, planSelected, series, seriesByCategory, onSelect, animated = false }) {
  const label = text => animated ? <span className="sm-panel-itemLabel">{text}</span> : text;
  const seriesList = type => seriesByCategory[type]?.length > 0 && <ul className="tm-directory-series" aria-label={archiveCategories[type] + '系列'}>
    {seriesByCategory[type].map(name => <li key={name}>
      <button type="button" aria-current={activeCategory === type && series === name ? 'true' : undefined}
        onClick={() => onSelect(type, '', name)}>{label(name)}</button>
    </li>)}
  </ul>;
  return <ul className="tm-directory-list" aria-label="影像分类">
    {Object.entries(archiveModules).map(([id, name]) => <li key={id}>
      <button type="button" aria-current={(id === 'plan' ? planSelected : activeCategory === id && !series) ? 'true' : undefined}
        onClick={() => onSelect(id)}>{label(name)}</button>
      {id === 'plan' && <ul className="tm-directory-types" aria-label="玩家计划分类">
        {Object.keys(eventCategories).map(type => <li key={type}>
          <button type="button" aria-current={activeCategory === type && !series ? 'true' : undefined}
            onClick={() => onSelect(type)}>{label(archiveCategories[type])}</button>
          {seriesList(type)}
        </li>)}
      </ul>}
      {id === 'team-building' && seriesList(id)}
    </li>)}
  </ul>;
}

export default function TimeMachinePage() {
  const { t } = useLanguage();
  const mobile = useMediaQuery('(max-width: 760px)');
  const title = t('零一时光机');
  const [albums, setAlbums] = useState([]);
  const [historicalEdits, setHistoricalEdits] = useState([]);
  const [admin, setAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const archive = useRef(null);
  const archiveAnchor = useRef(null);
  const management = useRef(null);
  const albumRequest = useRef(null);
  const [{ category, eventId, series }, setSelection] = useState(() => {
    const search = new URLSearchParams(location.search);
    const category = search.get('category');
    return {
      category: Object.hasOwn(archiveCategories, category) ? category : 'all',
      eventId: search.get('event') || '',
      series: search.get('series') || '',
    };
  });
  const allAlbums = useMemo(() => combineArchiveAlbums(albums), [albums]);
  const activeAlbum = eventId ? allAlbums.find(album => album.eventId === eventId || album.historicalEventId === eventId) : undefined;
  const publishedAlbum = activeAlbum && !activeAlbum.historical ? activeAlbum : null;
  const activeCategory = activeAlbum ? category !== 'all' && archiveAlbumMatches(activeAlbum,category) ? category : archivePhotoCategory(activeAlbum) : category;
  const planSelected = activeCategory === 'plan' || Object.hasOwn(eventCategories, activeCategory);
  const categoryLabel = series || (activeCategory === 'all' ? null
    : planSelected && !mobile ? archiveModules.plan : archiveCategories[activeCategory]);
  const categoryAlbums = useMemo(() => allAlbums
    .filter(album => (!series || series === album.series) && archiveAlbumMatches(album, activeCategory)),
  [allAlbums, activeCategory, series]);
  const seriesByCategory = useMemo(() => Object.fromEntries(Object.keys(categories).map(type => [
    type, [...new Set(allAlbums.filter(album => archivePhotoCategory(album) === type && album.series).map(album => album.series))],
  ])), [allAlbums]);
  const sessionAllLabel = !series && mobile && Object.hasOwn(eventCategories, activeCategory)
    ? '全部' + eventCategories[activeCategory] : '全部场次';
  const sessionOptions = useMemo(() => [{ id: '', label: sessionAllLabel }, ...categoryAlbums.map(album => ({
    id: album.eventId,
    label: album.name + (album.example ? '（示例）' : ''),
  }))], [categoryAlbums, sessionAllLabel]);

  function positionArchive() {
    const bounds = archiveAnchor.current.getBoundingClientRect();
    const width = Math.min(144, window.innerWidth - 16);
    const left = Math.max(8, Math.min(bounds.right - width, window.innerWidth - width - 8));
    archive.current.style.width = `${width}px`;
    archive.current.style.left = `${left}px`;
    const seriesCount = Object.values(seriesByCategory).reduce((total, names) => total + names.length, 0);
    const rows = Object.keys(archiveModules).length + Object.keys(eventCategories).length + seriesCount;
    archive.current.style.top = `${Math.min(bounds.bottom + 6, Math.max(8, window.innerHeight - (rows * 46 + 28)))}px`;
  }

  function openArchive() {
    if (archive.current.open) return;
    positionArchive();
    archive.current.showModal();
  }

  async function loadAlbums() {
    albumRequest.current?.abort();
    const request = new AbortController();
    albumRequest.current = request;
    communityApi('session', undefined, undefined, request.signal)
      .then(session => { if (!request.signal.aborted) setAdmin(session.user?.role === 'admin'); })
      .catch(() => { if (!request.signal.aborted) setAdmin(false); });
    try {
      const result = await communityApi('albums?historical=1', undefined, undefined, request.signal);
      if (request.signal.aborted) return;
      const { albums: next, historicalPhotos } = Array.isArray(result)
        ? { albums: result, historicalPhotos: [] }
        : result;
      setAlbums(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
      setHistoricalEdits(previous => JSON.stringify(previous) === JSON.stringify(historicalPhotos) ? previous : historicalPhotos);
      setError('');
    } catch (err) {
      if (!request.signal.aborted) setError(err.message);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    loadAlbums();
    const refresh = () => { if (!document.hidden) loadAlbums(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      albumRequest.current?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    document.title = `${title} · 零一玩家`;
  }, [title]);
  useEffect(() => {
    if (mobile) return;
    if (new URLSearchParams(location.search).get('view') === 'archive') openArchive();
    const reposition = () => { if (archive.current?.open) positionArchive(); };
    window.addEventListener('resize', reposition);
    return () => window.removeEventListener('resize', reposition);
  }, [mobile, seriesByCategory]);
  function selectGallery(nextCategory, nextEventId = '', nextSeries = '') {
    if (archive.current?.open) archive.current.close();
    const address = new URL(location.href);
    if (nextCategory === 'all') address.searchParams.delete('category');
    else address.searchParams.set('category', nextCategory);
    if (nextEventId) address.searchParams.set('event', nextEventId);
    else address.searchParams.delete('event');
    if (nextSeries) address.searchParams.set('series', nextSeries);
    else address.searchParams.delete('series');
    address.searchParams.delete('view');
    history.replaceState(history.state, '', address);
    if (nextCategory !== category || nextEventId !== eventId || nextSeries !== series) {
      startTransition(() => setSelection({ category: nextCategory, eventId: nextEventId, series: nextSeries }));
    }
  }
  const selectSeries = album => selectGallery(album.category, '', album.series);

  const items = useMemo(() => {
    const all = !eventId && !series && activeCategory === 'all';
    const visibleAlbums = eventId ? [activeAlbum].filter(Boolean) : categoryAlbums;
    const eventPhotos = visibleAlbums.flatMap(album => album.photos
      .filter(photo => photo.category !== 'certificate' && archivePhotoMatches(album, photo, activeCategory))
      .map(photo => ({ photo, album })));
    if (!all) return eventPhotos;
    const byPhoto = new Map(eventPhotos.map(item => [item.photo.id, item]));
    const originals = new Set(timeMachinePhotos.map(photo => photo.id));
    return [...timeMachinePhotos.map(photo => byPhoto.get(photo.id) || { photo, album: null }),
      ...eventPhotos.filter(item => !originals.has(item.photo.id))];
  }, [eventId, activeAlbum, activeCategory, series, categoryAlbums]);
  const galleryItems = useMemo(() => {
    const editsById = new Map(historicalEdits.map(photo => [photo.id, photo]));
    return items.map(({ photo, album }) => {
      const edit = editsById.get(historicalPhotoId(photo));
      const caption = edit && edit.title !== photo.title ? edit.title : archivePhotoCaption(photo, album);
      const label = archiveCategories[archivePhotoCategory(album || photo, photo)];
      const eventTitle = album?.name || photo.title;
      const originalSrc = photo.fullImage || photo.image;
      const fullSrc = imageOriginal(edit?.fullImage || originalSrc);
      const { width, height } = imageDimensions(fullSrc);
      const originalRatio = !edit || edit.fullImage === originalSrc ? photo.fullAspectRatio || photo.aspectRatio : undefined;
      return {
        title: caption || eventTitle,
        heading: label + '｜' + eventTitle,
        src: fullSrc,
        fullSrc,
        aspectRatio: width && height ? width / height : originalRatio,
        desc: [album || caption !== eventTitle ? caption : photo.organization, edit?.credit ?? photo.credit].filter(Boolean).join(' · '),
        album,
      };
    });
  }, [items, historicalEdits]);
  const archiveProps = { activeCategory, planSelected, series, seriesByCategory };
  const catalog = (!mobile || categoryLabel) && <div className="tm-catalog-controls">
    {categoryLabel && <ChoiceMenu compact openBelow className="tm-session-select" label="选择场次" options={sessionOptions}
      value={categoryAlbums.includes(activeAlbum) ? activeAlbum.eventId : ''}
      onChange={id => selectGallery(activeCategory, id, series)} />}
    {!mobile && <SpecularButton ref={archiveAnchor} size="sm" staticShine className="nav-control tm-catalog-toggle" aria-haspopup="dialog" title="影像目录"
      onClick={openArchive}>{categoryLabel || '影像目录'}</SpecularButton>}
  </div>;
  return <div className="time-machine time-machine--immersive">
    <SiteNavigation standalone mobileDetail showMenu={!mobile} headerBrand={<AccountHeading title={title} />}
      backHref={publishedAlbum ? '/players?event=' + encodeURIComponent(publishedAlbum.eventId) : '/#directions'}
      headerTools={catalog} headerTrailing={mobile ? <StaggeredMenu embedded className="tm-mobile-directory" menuLabel="目录"
        colors={MENU_COLORS} menuButtonColor="var(--site-ink)" changeMenuColorOnOpen={false}
        initiallyOpen={new URLSearchParams(location.search).get('view') === 'archive'}
        renderPanel={close => <ArchiveDirectory {...archiveProps} animated onSelect={(...args) => { close(); selectGallery(...args); }} />}
      /> : undefined} />
    <a className="skip-link" href="#time-machine-main">跳到照片墙</a>
    <main id="time-machine-main" tabIndex={-1}>
      {galleryItems.length > 0 ? <PhantomGallery items={galleryItems} tileScale={activeAlbum ? 1.3 : 1} mobile={mobile}
        renderActions={(item, close) => <ArchiveActions album={item.album} onSeriesSelect={album => { close(); selectSeries(album); }} />} />
        : <p className="tm-wall-status" role="status">{loading ? '正在加载影像…' : error || (activeAlbum ? '本场暂无影像。' : '没有找到公开的活动影像。')}</p>}
      {activeAlbum && <div className="tm-event-controls">
        <ArchiveActions album={activeAlbum} onSeriesSelect={selectSeries}>
          {admin && publishedAlbum && <SpecularButton size="sm" aria-haspopup="dialog"
            onClick={() => management.current.showModal()}>添加本场照片</SpecularButton>}
        </ArchiveActions>
      </div>}
    </main>
    {!mobile && <dialog ref={archive} className="tm-archive-menu" aria-label="影像目录"
      onClick={event => { if (event.currentTarget === event.target) archive.current.close(); }}>
      <ArchiveDirectory {...archiveProps} onSelect={selectGallery} />
    </dialog>}
    {admin && publishedAlbum && <dialog ref={management} className="tm-directory" aria-labelledby="tm-management-title">
      <div className="tm-directory-body">
        <header className="tm-header">
          <h2 id="tm-management-title">添加本场照片</h2>
          <SpecularButton size="sm" onClick={() => management.current.close()}>关闭</SpecularButton>
        </header>
        <EventAlbumPhotoForm key={publishedAlbum.eventId} album={publishedAlbum} onSaved={loadAlbums} />
      </div>
    </dialog>}
  </div>;
}
