'use client';
import DeskSelect from './DeskSelect';
import ProjectImageFields from '../../../src/community/plaza/ProjectImageFields';
import { useDeskLanguage } from './DeskLanguage';
import { useEffect, useRef, useState } from 'react';
import { Field } from '../../../src/community/CommunityUi';
import { Action, DeskBack, DeskTitle } from './OfficialUI';
import { desk, deskCreateLabels, readProjectUsers } from './desk';

export default function ProjectEditor({ item, events, guard, onBack, onSaved, correcting = false }) {
  const { t } = useDeskLanguage();
  const submissionId = useRef(item.id);
  const saving = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [eventId, setEventId] = useState(item.eventId ?? '');
  const [ownerId, setOwnerId] = useState(item.ownerId ?? '');
  const [users, setUsers] = useState(null);
  const [usersError, setUsersError] = useState('');
  const [usersRevision, setUsersRevision] = useState(0);
  const sourceName = item.eventName || events.find(event => event.id === item.eventId)?.name || item.externalSource;
  const title = correcting ? '修改作品' : item.id ? '编辑项目' : deskCreateLabels.projects;

  useEffect(() => {
    if (correcting) return;
    const request = new AbortController();
    setUsers(null);
    setUsersError('');
    readProjectUsers(request.signal).then(result => {
      if (!request.signal.aborted) setUsers(result);
    }).catch(error => {
      if (!request.signal.aborted) setUsersError(error.message);
    });
    return () => request.abort();
  }, [correcting, usersRevision]);

  useEffect(() => {
    guard.current = () => !saving.current && (!dirty || window.confirm('离开后将丢失尚未提交的作品内容。'));
    const beforeUnload = event => {
      if (!dirty && !saving.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      guard.current = null;
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [dirty, guard]);

  async function submit(event) {
    event.preventDefault();
    if (saving.current) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!correcting && (!users || !users.some(user => user.id === ownerId))) {
      setError('请选择用户。');
      return;
    }
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      submissionId.current ??= crypto.randomUUID();
      const path = item.id ? 'staff/projects/' + item.id + (correcting ? '/edit' : '') : 'staff/projects';
      const saved = await desk(path, { ...values, showcaseImages: JSON.parse(values.showcaseImages || '[]'), id: submissionId.current,
        ...(item.id && { expectedRevision: item.revision || item.reviewRevision }) });
      setDirty(false);
      onSaved(saved);
    } catch (error) {
      setError(error.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <form className="op-form-section op-project-editor" onChange={() => setDirty(true)} onSubmit={submit}>
      {onBack ? (
        <DeskTitle title={title} heading="h2">
          <DeskBack disabled={busy} onClick={onBack} />
        </DeskTitle>
      ) : <h2>{t(title)}</h2>}
      {item.reviewNote && <p>{t("退回原因：") + item.reviewNote}</p>}
      <fieldset disabled={busy} className="op-editor-fields op-project-fields">
        <Field label={t("项目名称")} name="name" defaultValue={item.name} required maxLength={80} />
        {correcting ? <Field label={t('用户')} value={item.author || ''} readOnly /> : <div className="community-field">
          <span id="project-user-label">{t('用户')}</span>
          <DeskSelect aria-labelledby="project-user-label" aria-describedby="project-user-help" name="ownerId"
            searchable required value={ownerId} disabled={!users}
            onChange={event => setOwnerId(event.target.value)}>
            <option value="">{t('请选择用户')}</option>
            {users?.map(user => <option key={user.id} value={user.id}>
              {user.name + ' · ' + user.email + ' · ' + user.id + (user.status === 'disabled' ? ' · ' + t('已停用') : '')}
            </option>)}
          </DeskSelect>
          <small id="project-user-help">{t('可搜索昵称、邮箱或账号 ID，公开署名使用所选用户的昵称。')}</small>
          {!users && !usersError && <span role="status">{t('正在读取用户列表…')}</span>}
          {usersError && <><span role="alert">{t(usersError)}</span>
            <Action onClick={() => setUsersRevision(value => value + 1)}>{t('重新读取')}</Action></>}
          {users?.length === 0 && <span role="status">{t('暂无可选用户，请先注册玩家账号。')}</span>}
        </div>}
        <Field label={t("项目简介")} name="summary" defaultValue={item.summary} required maxLength={20} />
        <Field label={t("项目介绍")} name="description" defaultValue={item.description} required multiline />
        <ProjectImageFields value={item} staffPreview allowMissingExisting={Boolean(item.id)} t={t} onDirty={() => setDirty(true)} />
        <div className="op-form-grid">
          
          <Field label={t("项目链接（选填）")} name="demoUrl" type="url" defaultValue={item.demoUrl} />
          {correcting ? sourceName && <p>{sourceName}</p> : <><label className="community-field">
            <span>{t("关联玩家计划（选填）")}</span>
            <DeskSelect aria-label={t('关联活动')} name="eventId" value={eventId} onChange={event => setEventId(event.target.value)}>
              <option value="">{t("自主投稿")}</option>
              {events.filter(event => event.publicationStatus === 'published' || event.id === item.eventId)
                .map(event => <option key={event.id} value={event.id}>{event.name}</option>)}
            </DeskSelect>
          </label>
          <div hidden={Boolean(eventId)}>
            <Field label={t("外部活动名称（选填）")} name="externalSource" defaultValue={item.externalSource} maxLength={100} disabled={Boolean(eventId)} />
          </div></>}
        </div>
        {error && <p role="alert">{t(error)}</p>}
        <div className="op-line">
          <Action type="submit" disabled={!correcting && !users?.length}>{busy ? t("正在提交…") : t(!item.id || (!correcting && item.status === 'returned') ? '直接发布' : '保存作品')}</Action>
        </div>
      </fieldset>
    </form>
  );
}
