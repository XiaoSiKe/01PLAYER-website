'use client';
import DeskSelect from './DeskSelect';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FiPlus } from 'react-icons/fi';
import { archiveCategories, archivePhotoCategory, archiveAlbumMatches, archiveAlbumAcceptsModule } from '../../../server/archive-categories.mjs';
import { useDeskLanguage } from './DeskLanguage';
import { Action, DeskRefresh, DeskTitle } from './OfficialUI';
import { desk, uploadDeskImage } from './desk';
import { combineArchiveAlbums, historicalArchiveAlbums, historicalArchivePhotos } from '../../../src/time-machine/photos';
import { imageSource } from '../../../src/components/imageSource';

const filters = ['all', ...Object.keys(archiveCategories)];
const emptyPhoto = { title: '', description: '', credit: '', category: '', imageUrl: '' };
const pageSize = 24;
const historicalIds = new Set(historicalArchivePhotos.map(photo => photo.id));

export default function AlbumEditor({ title, events, eventsLoading, eventsError, onRefresh }) {
  const { t } = useDeskLanguage();
  const [category, setCategory] = useState('all');
  const [event, setEvent] = useState('');
  const [rows, setRows] = useState([]);
  const [editing, setEditing] = useState(null);
  const [formModule, setFormModule] = useState('');
  const fileInput = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const albums = useMemo(() => combineArchiveAlbums(events.filter(item => item.hasAlbum)
    .map(item => ({ ...item, eventId: item.id, photos: [] })), historicalArchiveAlbums), [events]);
  const albumById = useMemo(() => new Map(albums.flatMap(item => [
    [item.id, item], ...(item.historicalEventId ? [[item.historicalEventId, item]] : []),
  ])), [albums]);
  const photos = useMemo(() => {
    const savedPhotos = new Map(rows.map(photo => [photo.id, photo]));
    return [
      ...historicalArchivePhotos.map(photo => ({ ...photo, ...savedPhotos.get(photo.id) })),
      ...rows.filter(photo => !historicalIds.has(photo.id)),
    ];
  }, [rows]);
  const groupedPhotos = useMemo(() => {
    const groups = new Map();
    for (const photo of photos) {
      const album = albumById.get(photo.eventId);
      if (!groups.has(album)) groups.set(album, []);
      groups.get(album).push(photo);
    }
    return groups;
  }, [photos, albumById]);
  const filteredAlbums = useMemo(() => category === 'all' ? albums : albums.filter(item =>
    archiveAlbumMatches(item, category, groupedPhotos.get(item) || [])), [albums, category, groupedPhotos]);
  const writableAlbums = useMemo(() => albums.filter(item => item.historical || item.publicationStatus === 'published'), [albums]);
  const shown = useMemo(() => photos.filter(photo => {
    const album = albumById.get(photo.eventId);
    return album && (!event || album.id === event) && (category === 'all' || archivePhotoCategory(album,photo) === category);
  }), [photos, albumById, event, category]);
  const totalPages = Math.ceil(shown.length / pageSize);
  const currentPage = Math.min(page, totalPages || 1);
  const pictures = shown.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const editingAlbum = albumById.get(editing?.eventId);
  const moduleAlbums = writableAlbums.filter(album => archiveAlbumAcceptsModule(album, formModule));
  const historicalPhoto = historicalIds.has(editing?.id);
  const originalPhoto = useMemo(() => editing?.id && photos.find(photo => photo.id === editing.id), [photos, editing?.id]);
  const readOnly = originalPhoto && !writableAlbums.includes(albumById.get(originalPhoto.eventId));
  const hasTitleAndAlbum = Boolean(formModule && editing?.eventId && editing.title.trim());
  const needsDescription = !originalPhoto || originalPhoto.imageUrl !== editing.imageUrl;
  const hasDescription = Boolean(editing?.description?.trim());
  const canUpload = hasTitleAndAlbum && hasDescription;

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setError('');
    desk('staff/photos', undefined, undefined, request.signal)
      .then(photos => { if (!request.signal.aborted) setRows(photos); })
      .catch(error => { if (!request.signal.aborted) setError(error.message); })
      .finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [revision]);

  function refresh() {
    onRefresh();
    setRevision(value => value + 1);
  }
  function change(key, value) {
    setEditing(current => ({ ...current, [key]: value }));
  }
  function changeModule(value) {
    setFormModule(value);
    const keepAlbum = editingAlbum && archiveAlbumAcceptsModule(editingAlbum, value);
    setEditing(current => ({ ...current, category: value, eventId: keepAlbum ? current.eventId : '' }));
  }
  function close() {
    setEditing(null);
    setError('');
  }
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || uploading || !canUpload) return;
    setUploading(true);
    setError('');
    try {
      const media = await uploadDeskImage(file, editing.title.trim());
      setEditing(current => ({ ...current, imageUrl: media.url, fullImage: media.url }));
    } catch (error) {
      setError(error.message);
    } finally {
      setUploading(false);
    }
  }
  async function save(remove = false) {
    if (busy || uploading || readOnly || !editing.eventId) return;
    if (remove && !window.confirm(t('移除后该照片将从零一时光机撤下。确认移除？'))) return;
    setBusy(true);
    setError('');
    try {
      const path = 'staff/photos' + (editing.id ? '/' + editing.id : '') + (remove ? '/remove' : '');
      const saved = await desk(path, editing);
      setRows(current => remove
        ? current.filter(photo => photo.id !== editing.id)
        : current.some(photo => photo.id === saved.id)
          ? current.map(photo => photo.id === saved.id ? saved : photo)
          : [...current, saved]);
      if (!remove && (!originalPhoto || saved.eventId !== originalPhoto.eventId
        || archivePhotoCategory(albumById.get(originalPhoto.eventId), originalPhoto) !== formModule)) {
        const destination = albumById.get(saved.eventId) || editingAlbum;
        const index = photos.findIndex(photo => photo.id === saved.id);
        const preceding = index < 0 ? photos : photos.slice(0, index);
        const precedingCount = preceding.filter(photo => albumById.get(photo.eventId) === destination
          && archivePhotoCategory(destination, photo) === formModule).length;
        setCategory(formModule);
        setEvent(destination.id);
        setPage(Math.floor(precedingCount / pageSize) + 1);
      }
      close();
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  const loadingAlbum = eventsLoading || loading;

  return (
    <>
      <div className="op-album-toolbar">
        <DeskTitle title={title}>
          <div className="op-line op-album-actions">
            <DeskRefresh disabled={busy || Boolean(editing)} onClick={refresh} />
            <Action disabled={busy || Boolean(editing) || eventsLoading || Boolean(eventsError) || !writableAlbums.length}
              onClick={() => {
                setError('');
                const selected = writableAlbums.find(item => item.id === event);
                const module = category === 'all' ? (selected ? archivePhotoCategory(selected) : '') : category;
                setFormModule(module);
                setEditing({ ...emptyPhoto, category: module, eventId: selected?.id || '' });
              }}>
              <FiPlus aria-hidden="true" /> {t('添加照片')}
            </Action>
          </div>
        </DeskTitle>
        {!editing && <>
          <div className="op-tabs op-category-tabs" role="group" aria-label={t('相册分类')}>
            {filters.map(key => <button key={key} type="button" aria-pressed={category === key} onClick={() => {
              setCategory(key);
              setEvent('');
              setPage(1);
            }}>{t(key === 'all' ? '全部' : archiveCategories[key])}</button>)}
          </div>
          <div className="op-filters op-album-filters">
            <label className="community-field">
              <span className="op-album-filter-label">{t('选择活动')}</span>
              <DeskSelect aria-label={t('选择活动')} value={event} onChange={changeEvent => {
                setEvent(changeEvent.target.value);
                setPage(1);
              }}>
                <option value="">{t('所有活动')}</option>
                {filteredAlbums.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </DeskSelect>
            </label>
            {!loadingAlbum && !error && !eventsError && <span role="status">{t('{0} 张照片', [shown.length])}</span>}
          </div>
        </>}
      </div>
      {editing ? (
        <fieldset disabled={busy || uploading} className="op-photo-form op-editor-fields op-form-section">
          <h2>{t(editing.id ? '编辑照片' : '添加照片')}</h2>
          {error && <p role="alert">{t(error)}</p>}
          {readOnly && <p>{t('活动已下架，照片仅供查看。')}</p>}
          <div className="op-photo-form-body">
            <div className="op-photo-fields">
              <label className="community-field">
                {t('所属模块')}
                <DeskSelect aria-label={t('所属模块')} value={formModule} required disabled={Boolean(readOnly)}
                  onChange={event => changeModule(event.target.value)}>
                  <option value="" disabled>{t('选择模块')}</option>
                  {Object.entries(archiveCategories).map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}
                </DeskSelect>
              </label>
              <label className="community-field">
                {t('所属活动')}
                <DeskSelect aria-label={t('所属活动')} value={editingAlbum?.id || ''} required disabled={Boolean(readOnly) || !formModule}
                  onChange={event => {
                    const eventId = event.target.value;
                    setEditing(current => ({ ...current, eventId, category: formModule }));
                  }}>
                  <option value="" disabled>{t('选择活动')}</option>
                  {(editingAlbum && !moduleAlbums.includes(editingAlbum) ? [editingAlbum, ...moduleAlbums] : moduleAlbums).map(item =>
                    <option key={item.id} value={item.id}>{t(item.name)}</option>)}
                </DeskSelect>
              </label>
              <label className="community-field">
                {t('照片标题')}
                <input value={editing.title} required readOnly={Boolean(readOnly)} onChange={event => change('title', event.target.value)} maxLength={250} />
              </label>
              <label className="community-field">
                {t('照片简介')}
                <textarea value={editing.description || ''} required={needsDescription} readOnly={Boolean(readOnly)} onChange={event => change('description', event.target.value)}
                  rows={3} maxLength={1000} />
              </label>
              <label className="community-field">
                {t('摄影署名')}
                <input value={editing.credit || ''} readOnly={Boolean(readOnly)} onChange={event => change('credit', event.target.value)} maxLength={100} />
              </label>
            </div>
            {editing.imageUrl && <a className="op-photo-preview" href={editing.fullImage || editing.imageUrl}
              target="_blank" rel="noreferrer" aria-label={t('查看原图')}>
              <img src={imageSource(editing.imageUrl, 320, 240, 1)} alt={t('所选图片')} decoding="async" />
            </a>}
          </div>
          {!readOnly && !canUpload && <small id="photo-upload-help">{t('上传前请选择所属模块和活动，并填写照片标题和简介。')}</small>}
          <div className={readOnly ? 'op-line' : 'op-photo-actions'}>
            {!readOnly && <>
              <Action disabled={!canUpload} aria-describedby={!canUpload ? 'photo-upload-help' : undefined}
                onClick={() => fileInput.current?.click()}>{t(uploading ? '正在上传图片…' : '上传图片')}</Action>
              <input ref={fileInput} type="file" hidden disabled={!canUpload} aria-label={t('上传图片')}
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={upload} />
              <Action disabled={!hasTitleAndAlbum || !editing.imageUrl || (needsDescription && !hasDescription)} onClick={() => save()}>
                {t('保存照片')}
              </Action>
            </>}
            <Action onClick={close}>{t('取消')}</Action>
          </div>
          {editing.id && !readOnly && !historicalPhoto &&
            <div className="op-line"><Action onClick={() => save(true)}>{t('移出相册')}</Action></div>}
        </fieldset>
      ) : (
        <section className="op-album" aria-label={t('活动相册')}>
          {(eventsError || error) && <p role="alert">{t(eventsError || error)}</p>}
          {pictures.length ? <ul className="op-album-grid">
              {pictures.map(photo => {
                const album = albumById.get(photo.eventId);
                return <li key={photo.id}>
                  <button type="button" className={historicalIds.has(photo.id) ? 'op-album-archive-photo' : undefined}
                    disabled={loadingAlbum || Boolean(error || eventsError)}
                    onClick={() => { setError(''); setFormModule(archivePhotoCategory(album, photo)); setEditing(photo); }}>
                    <img src={imageSource(photo.imageUrl || photo.image, 240, 180, 1, 'cover')} alt="" loading="lazy" decoding="async" />
                    <strong>{photo.title}</strong>
                    <small>{t(album.name)}</small>
                  </button>
                </li>;
              })}
            </ul> : loadingAlbum ? <p role="status">{t('正在读取本场照片…')}</p>
              : !eventsError && !error && <p className="op-empty">{t(albums.length ? '当前分类暂无照片。' : '发布活动后可以维护本场相册。')}</p>}
          {totalPages > 1 && <nav className="cu-pagination" aria-label={t('相册分页')}>
            <Action disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>{t('上一页')}</Action>
            <span>{t('第 {0} 页 / 共 {1} 页', [currentPage, totalPages])}</span>
            <Action disabled={currentPage >= totalPages} onClick={() => setPage(currentPage + 1)}>{t('下一页')}</Action>
          </nav>}
        </section>
      )}
    </>
  );
}
