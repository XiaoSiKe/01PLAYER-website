'use client';
import React, { useState } from 'react';
import { useDeskLanguage } from './DeskLanguage';
import { posterFrameStyle } from '../../../src/community/players/poster-frame.js';
import { Action } from './OfficialUI';

export function posterPreviewUrl(url, width) {
  return /^\/cms-api\/media\/file\/[^/?#]+$/.test(url) ? url + '?previewWidth=' + width : url;
}

export default function PosterFraming({ url, position, onApply }) {
  const { t } = useDeskLanguage();
  const [draft, setDraft] = useState(null);
  const current = draft || position || { x: 50, y: 50 };
  if (!draft) return <Action onClick={() => setDraft(current)}>{t('调整展示区域')}</Action>;
  return <div className="op-poster-framing" role="group" aria-label={t('调整展示区域')}>
    <div className="op-poster-frame"><img src={posterPreviewUrl(url, 640)} style={posterFrameStyle(current)} alt={t('海报展示区域预览')} /></div>
    {Object.entries({ x: '水平位置', y: '垂直位置' }).map(([axis, title]) =>
      <label key={axis}>{t(title)} <input type="range" min="0" max="100" value={current[axis]}
        onChange={event => setDraft({ ...current, [axis]: Number(event.target.value) })} /></label>)}
    <label>{t('放大倍数')} <input type="range" min="1" max="3" step="0.1" value={current.zoom || 1}
      onChange={event => setDraft({ ...current, zoom: Number(event.target.value) })} /></label>
    <div><Action onClick={() => { onApply(current); setDraft(null); }}>{t('使用此区域')}</Action>
      <Action onClick={() => setDraft(null)}>{t('取消')}</Action></div>
  </div>;
}
