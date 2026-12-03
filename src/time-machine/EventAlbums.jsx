import { useState } from 'react';
import SpecularButton from '../SpecularButton';
import { communityApi } from '../community/api';
import { archiveAlbumAcceptsModule, archiveCategories } from '../../server/archive-categories.mjs';

export default function EventAlbumPhotoForm({ album, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const modules = Object.entries(archiveCategories).filter(([key]) => archiveAlbumAcceptsModule(album, key));

  async function addPhoto(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setMessage('');
    try {
      await communityApi('photos', { ...Object.fromEntries(new FormData(form)), eventId: album.eventId });
      form.reset();
      setMessage('照片已加入本场专题。');
      await onSaved();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <form className="tm-photo-form" onSubmit={addPhoto}>
    <p>{album.name}</p>
    <label>所属模块<select name="category" required defaultValue={modules.length === 1 ? modules[0][0] : ''}>
      <option value="" disabled>选择模块</option>
      {modules.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
    </select></label>
    <label>照片标题<input name="title" required maxLength={250} /></label>
    <label>照片简介<textarea name="description" required maxLength={1000} rows={3} /></label>
    <label>照片链接<input name="imageUrl" required placeholder="https://… 或已有 /images/… 路径" maxLength={2000} /></label>
    <label>摄影署名（选填）<input name="credit" maxLength={100} /></label>
    <p>请使用已获授权、可公开展示的图片。照片会公开到本活动专题。</p>
    <SpecularButton size="md" type="submit" disabled={busy}>{busy ? '正在保存…' : '添加照片'}</SpecularButton>
    {message && <p role="status">{message}</p>}
  </form>;
}
