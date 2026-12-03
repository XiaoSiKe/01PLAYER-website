'use client';
import DeskSelect from './DeskSelect';

import { useEffect, useRef, useState } from 'react';
import { Field } from '../../../src/community/CommunityUi';
import { desk, statuses } from './desk';
import { useDeskLanguage } from './DeskLanguage';
import { Action, DeskBack, DeskTitle } from './OfficialUI';
import ProjectEditor from './ProjectEditor';

function RegistrationQuestion({ field, value, t }) {
  const name = 'answer-' + field.id;
  if (field.type === 'multiselect') return <fieldset className="op-editor-fields">
    <legend>{field.label}</legend>
    {field.options.map(option => <label key={option}>
      <input type="checkbox" name={name} value={option} defaultChecked={value?.includes(option)} /> {option}
    </label>)}
  </fieldset>;
  if (field.type === 'select') return <label className="community-field">
    <span>{field.label}</span>
    <DeskSelect aria-label={field.label} name={name} defaultValue={value || ''} required={field.required}>
      <option value="">{t('请选择')}</option>
      {field.options.map(option => <option key={option}>{option}</option>)}
    </DeskSelect>
  </label>;
  return <Field name={name} label={field.label} defaultValue={value} required={field.required}
    multiline={field.type === 'textarea'} maxLength={field.type === 'textarea' ? 3000 : 300} />;
}

function RegistrationEditor({ item, path, onBack, onSaved }) {
  const { t } = useDeskLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = useRef(false);
  const saving = useRef(false);
  const fields = item.formFields || [];
  useEffect(() => {
    function warn(event) {
      if (!dirty.current && !saving.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (saving.current) return;
    const values = new FormData(event.currentTarget);
    const { name, phone, wechat, contact, note } = Object.fromEntries(values);
    const answers = Object.fromEntries(fields.map(field => {
      const key = 'answer-' + field.id;
      return [field.id, field.type === 'multiselect' ? values.getAll(key) : values.get(key) || ''];
    }));
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await desk(path, { name, phone, wechat, contact, note, expectedRevision: item.revision,
        ...(fields.length && { answers }) });
      dirty.current = false;
      onSaved(saved);
    } catch (error) {
      setError(error.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return <form className="op-form-section op-project-editor" onSubmit={submit} onChange={() => { dirty.current = true; }}>
    <DeskTitle heading="h2" title="修改报名">
      <DeskBack disabled={busy} onClick={() => {
        if (dirty.current && !window.confirm(t('离开后将丢失尚未保存的报名修改。'))) return;
        dirty.current = false;
        onBack();
      }} />
    </DeskTitle>
    <p>{[item.eventName, t(statuses[item.status] || item.status)].filter(Boolean).join(' · ')}</p>
    <fieldset className="op-editor-fields op-project-fields" disabled={busy}>
      <Field name="name" label={t('姓名或昵称')} defaultValue={item.name} required maxLength={60} />
      {item.phone ? <>
        <Field name="phone" label={t('电话号码')} type="tel" defaultValue={item.phone} required maxLength={30} />
        <Field name="wechat" label={t('微信')} defaultValue={item.wechat} maxLength={100} />
      </> : <Field name="contact" label={t('联系方式')} defaultValue={item.contact} required={Boolean(item.contact)} maxLength={250} />}
      <Field name="note" label={t('备注（选填）')} defaultValue={item.note} multiline rows={3} maxLength={1500} />
      {fields.map(field => <RegistrationQuestion key={field.id} field={field} value={item.answers?.[field.id]} t={t} />)}
      {!fields.length && Object.keys(item.answers || {}).length > 0 && <dl className="op-review-facts">
        {Object.entries(item.answers).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{Array.isArray(value) ? value.join('、') : value}</dd></div>)}
      </dl>}
      {error && <p role="alert">{t(error)}</p>}
      <div className="op-line"><Action type="submit">{t(busy ? '正在保存…' : '保存报名')}</Action></div>
    </fieldset>
  </form>;
}

export default function PlayerRecordEditor({ user, kind, id, onReturn }) {
  const { t } = useDeskLanguage();
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const guard = useRef(null);
  const project = kind === 'projects';
  const title = project ? '修改作品' : '修改报名';
  const path = 'staff/' + kind + '/' + encodeURIComponent(id) + '/edit';
  useEffect(() => {
    const request = new AbortController();
    desk(path, undefined, undefined, request.signal).then(record => {
      if (record.accountId !== user) throw Error('这条记录不属于当前玩家。');
      if (!request.signal.aborted) setItem(record);
    }).catch(error => {
      if (!request.signal.aborted) setError(error.message);
    });
    return () => request.abort();
  }, [path, user]);
  const onBack = () => {
    if (!guard.current || guard.current()) onReturn();
  };
  const onSaved = saved => {
    setItem(saved);
    setNotice(project ? '作品修改已保存。' : '报名修改已保存。');
  };
  if (!item) return <>
    <DeskTitle heading="h2" title={title}><DeskBack onClick={onReturn} /></DeskTitle>
    <p role={error ? 'alert' : 'status'}>{t(error || '正在读取…')}</p>
  </>;
  return <>
    {project ? <ProjectEditor key={item.revision} item={item} events={[]} correcting guard={guard} onBack={onBack} onSaved={onSaved} />
      : <RegistrationEditor key={item.revision} item={item} path={path} onBack={onBack} onSaved={onSaved} />}
    {notice && <p role="status">{t(notice)}</p>}
  </>;
}
