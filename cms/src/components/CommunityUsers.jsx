'use client';
import DeskSelect from './DeskSelect';
import { useDeskLanguage } from './DeskLanguage';
import { Action, DeskBack, DeskTitle } from './OfficialUI';
import React, { useEffect, useRef, useState } from 'react';
import { Field, Form } from '../../../src/community/CommunityUi';
import { playerIdentityForAccount, playerIdentityLabels } from '../../../src/community/account/identity';
import { communityApi } from '../../../src/community/api';
import { PLAYER_BIO_MAX_LENGTH, prepareAvatar } from '../../../src/community/account/profile';
import { desk, readDeskJson } from './desk';
import UserActivity from './UserActivity';
import PlayerRecordEditor from './PlayerRecordEditor';

const directoryPath = '/admin/community-users';
const staffPrefix = 'staff:';
const statusLabel = { active: '正常', disabled: '已停用' };
const actionLabel = { disable: '停用账号', restore: '恢复账号', 'revoke-sessions': '退出全部设备' };
const auditLabel = {
  profile: '更新了玩家资料',
  level: '调整了玩家级别',
  disable: '停用了账号',
  restore: '恢复了账号',
  'revoke-sessions': '撤销了所有登录会话',
};
const timeFormat = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Shanghai',
});
function prettyTime(value) {
  const time = value && Date.parse(value);
  return Number.isFinite(time) ? timeFormat.format(time) : '暂无记录';
}
function Status({ value }) {
  const { t } = useDeskLanguage();
  return (
    <span className={'cu-status ' + (value === 'disabled' ? 'cu-disabled' : '')}>
      {t(statusLabel[value] || '未知')}
    </span>
  );
}
function listPath(key) {
  if (!key) return directoryPath;
  const administrator = key.startsWith(staffPrefix);
  const query = administrator ? 'admin=' + encodeURIComponent(key.slice(staffPrefix.length)) : 'user=' + encodeURIComponent(key);
  return directoryPath + '?' + query;
}
function UsersList({ filters, changeFilters, open, returnFocus, directoryRevision, selection, toggleSelection, deleting, currentAccount }) {
  const { t } = useDeskLanguage();
  const [input, setInput] = useState(filters.q),
    [result, setResult] = useState(null);
  const [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  const { q, status, role, page } = filters;
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError('');
    const query = new URLSearchParams({ q, status, role, page: String(page) });
    readDeskJson('/cms-api/player-directory?' + query, {}, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [q, status, role, page, revision, directoryRevision]);
  useEffect(() => {
    if (result && returnFocus.current) {
      document.getElementById('cu-user-' + returnFocus.current)?.focus();
      returnFocus.current = '';
    }
  }, [result, returnFocus]);
  const pageCount = result ? Math.max(1, result.totalPages) : 1;
  return (
    <>
      <form
        className="cu-search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          changeFilters({ ...filters, q: input.trim(), page: 1 });
        }}
      >
        <label className="community-field">{t("搜索账号")}<input
            type="search"
            maxLength={160}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("输入昵称、邮箱或账号 ID")}
          />
        </label>
        <label className="community-field">
          <span id="cu-role-label">{t("身份")}</span>
          <DeskSelect aria-labelledby="cu-role-label" value={role} onChange={(e) =>
            changeFilters({ ...filters, role: e.target.value, q: input.trim(), page: 1 })
          }>
            <option value="all">{t("全部身份")}</option>
            {Object.entries(playerIdentityLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </DeskSelect>
        </label>
        <label className="community-field">
          <span id="cu-status-label">{t("账号状态")}</span>
          <DeskSelect
            aria-labelledby="cu-status-label"
            value={status}
            onChange={(e) =>
              changeFilters({ ...filters, status: e.target.value, q: input.trim(), page: 1 })
            }
          >
            <option value="all">{t("全部状态")}</option>
            <option value="active">{t("正常")}</option>
            <option value="disabled">{t("已停用")}</option>
          </DeskSelect>
        </label>
        <Action type="submit">{t("搜索")}</Action>
      </form>
      {error ? (
        <div role="alert">
          <p>{t(error)}</p>
          <Action onClick={() => setRevision((n) => n + 1)}>{t("重试")}</Action>
        </div>
      ) : !result ? (
        <p role="status">{t("正在读取账号…")}</p>
      ) : (
        <>
          <p className="cu-count" role="status">
            {t('共 {0} 个账号', [result.total])}
          </p>
          {result.items.length ? (
            <ul className="cu-list">
              {result.items.map((person, index) => {
                const key = person.source === 'staff' ? staffPrefix + person.id : person.id;
                const details = <>
                  <span className="cu-identity">
                    <strong>{person.name}</strong>
                    <span>{person.email}</span>
                  </span>
                  <span className="cu-sequence">{(result.page - 1) * result.pageSize + index + 1}</span>
                  <span className="cu-login">{person.lastLoginAt
                    ? t('最近登录') + '　' + prettyTime(person.lastLoginAt)
                    : t('尚无登录时间记录')}</span>
                  <span className="cu-role">{t(playerIdentityLabels[person.identity])}</span>
                  <Status value={person.status} />
                </>;
                return (
                  <li key={key}>
                    {selection ? (
                      <label className="cu-row">
                        {details}
                        <input className="cu-select" type="checkbox"
                          aria-label={t('选择删除账号 {0}', [person.email])}
                          checked={selection.has(key)} disabled={deleting || key === currentAccount}
                          onChange={() => toggleSelection(key)} />
                      </label>
                    ) : (
                      <a className="cu-row" id={'cu-user-' + key} href={listPath(key)} onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        open(key);
                      }}>
                        {details}
                        <span aria-hidden="true" className="cu-arrow">→</span>
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="op-empty">{t("没有符合条件的账号。")}</div>
          )}
          {(pageCount > 1 || page > 1) && (
            <nav className="cu-pagination" aria-label={t("账号列表分页")}>
              <Action
                disabled={result.page <= 1}
                onClick={() => changeFilters({ ...filters, page: result.page - 1 })}
              >{t("上一页")}</Action>
              <span>
                {t('第 {0} 页 / 共 {1} 页', [result.page, pageCount])}
              </span>
              <Action
                disabled={result.page >= pageCount}
                onClick={() => changeFilters({ ...filters, page: result.page + 1 })}
              >{t("下一页")}</Action>
            </nav>
          )}
        </>
      )}
    </>
  );
}
function UserProfile({ person, isOwner, onSave }) {
  const { t } = useDeskLanguage();
  const avatar = person.avatar && <img className="cu-profile-avatar" src={person.avatar} alt={t('玩家头像')} width="64" height="64" />;
  if (!isOwner) {
    return <>
      {avatar}
      <dl className="cu-facts">
        <div><dt>{t('昵称')}</dt><dd>{(person.profileName ?? person.name) || t('未填写')}</dd></div>
        <div><dt>{t('大学')}</dt><dd>{person.university || t('未填写')}</dd></div>
        <div><dt>{t('玩家简介')}</dt><dd>{person.bio || t('未填写')}</dd></div>
      </dl>
    </>;
  }
  return (
    <Form key={person.profileRevision} submit={t('保存资料')} onSubmit={onSave}>
      {avatar}
      <Field name="avatar" label={t('更换头像')} type="file" accept="image/jpeg,image/png,image/webp" />
      <Field name="name" label={t('昵称')} defaultValue={person.profileName ?? person.name} required maxLength={40} />
      <Field name="university" label={t('大学')} defaultValue={person.university} maxLength={100} />
      <Field name="bio" label={t('玩家简介')} multiline rows={3} defaultValue={person.bio} maxLength={PLAYER_BIO_MAX_LENGTH} placeholder={t('用50字以内介绍自己')} />
    </Form>
  );
}

function UserDetail({ id, staffAccount, viewerId, viewerCommunityId, isOwner, activity, onEdit }) {
  const { t } = useDeskLanguage();
  const [person, setPerson] = useState(null),
    [revision, setRevision] = useState(0),
    [loadError, setLoadError] = useState('');
  const [pending, setPending] = useState(''),
    [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState('');
  const [settings, setSettings] = useState('account');
  const changing = useRef(false);
  const endpoint = 'staff/users/' + encodeURIComponent(id);
  const staffDetailUrl = '/cms-api/player-directory/staff/' + encodeURIComponent(id);
  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    setPerson(null);
    const detail = staffAccount
      ? readDeskJson(staffDetailUrl, {}, controller.signal)
      : desk(endpoint, undefined, undefined, controller.signal);
    detail
      .then((data) => {
        if (!controller.signal.aborted) setPerson(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(e.message);
      });
    return () => controller.abort();
  }, [endpoint, revision, staffAccount, staffDetailUrl]);
  async function perform(action) {
    if (changing.current) return;
    changing.current = true;
    setPending(action);
    setNotice(null);
    try {
      const updated = await desk(endpoint + '/' + action, { expectedRevision: person.accountRevision });
      setPerson(updated);
      setConfirm('');
      setNotice({
        text: {
          disable: '账号已停用，所有设备均已退出。',
          restore: '账号已恢复，玩家现在可以重新登录。',
          'revoke-sessions': '全部设备已退出，玩家可以重新登录。',
        }[action],
      });
    } catch (e) {
      setNotice({ error: true, stale: e.status === 409, text: e.message });
    } finally {
      changing.current = false;
      setPending('');
    }
  }
  async function saveProfile({ name, university, bio, avatar }) {
    if (changing.current) return;
    changing.current = true;
    setPending('profile');
    setNotice(null);
    try {
      const image = avatar?.size ? await prepareAvatar(avatar) : undefined;
      const profile = {
        name, university, bio, avatar: image, expectedProfileRevision: person.profileRevision,
      };
      if (!isOwner && !staffAccount && id === viewerCommunityId) {
        await communityApi('account/profile', profile, id);
        setRevision(value => value + 1);
        setNotice({ text: '玩家资料已保存。' });
        return;
      }
      const updated = staffAccount ? await readDeskJson(staffDetailUrl, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-01-desk': '1' },
        body: JSON.stringify(profile),
      }) : await desk(endpoint + '/profile', profile);
      setPerson(updated);
      setNotice({ text: '玩家资料已保存。' });
    } catch (error) {
      setNotice({ error: true, stale: error.status === 409,
        text: error instanceof DOMException ? '头像图片无法读取。' : error.message });
    } finally {
      changing.current = false;
      setPending('');
    }
  }
  async function saveCredentials(values) {
    if (changing.current) return;
    changing.current = true;
    setPending('credentials');
    setNotice(null);
    try {
      await writeStaffAccount(id, values);
      setRevision(value => value + 1);
      setNotice({ text: '运营账号已更新。' });
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      changing.current = false;
      setPending('');
    }
  }
  async function saveLevel({ identity }) {
    if (changing.current) return;
    changing.current = true;
    setPending('level');
    setNotice(null);
    try {
      const updated = staffAccount ? await readDeskJson(staffDetailUrl + '/level', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-01-desk': '1' },
        body: JSON.stringify({ identity, expectedProfileRevision: person.profileRevision }),
      }) : await desk(endpoint + '/level', { identity, expectedRevision: person.accountRevision });
      setPerson(updated);
      setNotice({ text: '玩家级别已保存。' });
    } catch (error) {
      setNotice({ error: true, stale: error.status === 409, text: error.message });
    } finally {
      changing.current = false;
      setPending('');
    }
  }
  if (loadError)
    return (
      <div role="alert">
        <p>{t(loadError)}</p>
        <Action onClick={() => setRevision((n) => n + 1)}>{t("重新读取")}</Action>
      </div>
    );
  if (!person) return <p role="status">{t("正在读取用户资料…")}</p>;
  const identity = playerIdentityForAccount(person);
  const isSelf = staffAccount ? id === viewerId : id === viewerCommunityId;
  const canEditLevel = isOwner && !isSelf;
  const facts = [
    ['账号 ID', person.id],
    ['身份', t(playerIdentityLabels[identity])],
    ['大学', person.university || t('未填写')],
    ['注册时间', t(prettyTime(person.createdAt))],
    ['最近登录', t(prettyTime(person.lastLoginAt))],
    ['有效登录会话', person.activeSessions ?? t('暂无记录')],
  ];
  if (person.status === 'disabled') facts.push(['停用时间', t(prettyTime(person.disabledAt))]);
  const descriptions = {
    disable: '停用后，官网和玩家系统会撤销这个账号的全部会话，阻止再次登录。已提交的内容会保留。',
    restore: '恢复后，玩家可以用原密码重新登录。之前退出的设备需要重新验证。',
    'revoke-sessions': '官网和玩家系统会撤销这个账号当前的全部会话。玩家仍可用原密码重新登录。',
  };
  return (
    <>
      <div className="cu-detail-head">
        <div>
          <h2>{person.name}</h2>
          {person.email !== person.name && <p>{person.email}</p>}
        </div>
        <Status value={person.status} />
      </div>
      <section aria-label={t("账号资料")}>
        <dl className="cu-facts">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {staffAccount ? <section className="cu-section">
        <h2>{t('玩家记录')}</h2>
        <p>{t('暂无关联的社区参与记录。')}</p>
      </section> : <UserActivity person={person} onEdit={isOwner ? onEdit : undefined} initialKind={activity} />}
      <section className="cu-section" aria-labelledby="cu-account-actions-title">
        <h2 id="cu-account-actions-title">{t("账号操作")}</h2>
        <div className="op-tabs" role="group" aria-labelledby="cu-account-actions-title">
          {[['profile', '玩家资料'], ['account', '账号设置']].map(([key, label]) => (
            <button type="button" key={key} id={'cu-action-' + key} aria-controls={'cu-settings-' + key}
              aria-pressed={settings === key} disabled={Boolean(pending)} onClick={() => {
                if (settings === key) return;
                setSettings(key);
                setConfirm('');
                setNotice(null);
              }}>{t(label)}</button>
          ))}
        </div>
        <div id="cu-settings-profile" role="region" aria-labelledby="cu-action-profile" hidden={settings !== 'profile'}>
          <UserProfile person={person} isOwner={isOwner || isSelf} onSave={saveProfile} />
        </div>
        <div id="cu-settings-account" role="region" aria-labelledby="cu-action-account" hidden={settings !== 'account'}>
          {canEditLevel ? <Form key={identity} submit={t('保存级别')} onSubmit={saveLevel}>
            <label className="community-field">
              <span>{t('玩家级别')}</span>
              <DeskSelect aria-label={t('玩家级别')} name="identity" defaultValue={identity} disabled={Boolean(pending)}>
                {Object.entries(playerIdentityLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </DeskSelect>
            </label>
          </Form> : <p>{t('玩家级别')} · {t(playerIdentityLabels[identity])}</p>}
          {isOwner && staffAccount && <StaffAccountForm account={person} onSubmit={saveCredentials} />}
          {isOwner && !staffAccount && (
            !confirm ? (
                <div className="op-line">
                  {!isSelf && <Action
                    onClick={() => {
                      setNotice(null);
                      setConfirm(person.status === 'disabled' ? 'restore' : 'disable');
                    }}
                  >
                    {person.status === 'disabled' ? t("恢复账号") : t("停用账号")}
                  </Action>}
                  {person.activeSessions > 0 && (
                    <Action
                      onClick={() => {
                        setNotice(null);
                        setConfirm('revoke-sessions');
                      }}
                    >{t("退出全部设备")}</Action>
                  )}
                </div>
              ) : (
                <div className="cu-confirm">
                  <p>{t(descriptions[confirm])}</p>
                  <div className="op-line">
                    <button
                      className="discovery-action"
                      disabled={Boolean(pending) || Boolean(notice?.stale)}
                      onClick={() => perform(confirm)}
                    >
                      {pending ? t('处理中…') : t('确认{0}', [t(actionLabel[confirm])])}
                    </button>
                    <Action
                      disabled={Boolean(pending)}
                      onClick={() => {
                        setConfirm('');
                        setNotice(null);
                      }}
                    >{t("取消")}</Action>
                  </div>
                </div>
              )
          )}
          {!isOwner && <p>{t(staffAccount
            ? '运营账号的登录设置由头号玩家管理。'
            : '先锋玩家可查看用户资料。账号状态与登录设备由头号玩家管理。')}</p>}
        </div>
        {notice && <p role={notice.error ? 'alert' : 'status'}>{t(notice.text)}</p>}
        {notice?.stale && (
          <Action
            onClick={() => {
              setConfirm('');
              setNotice(null);
              setRevision((n) => n + 1);
            }}
          >{t("读取最新资料")}</Action>
        )}
      </section>
      <section className="cu-section">
        <h2>{t("最近管理记录")}</h2>
        {person.accountHistory?.length ? (
          <ol className="cu-history">
            {person.accountHistory.map((entry, i) => (
              <li key={entry.at + '-' + i}>
                <span>
                  {t('头号玩家')} #{entry.actorId}　{t(auditLabel[entry.kind] || entry.kind)}
                </span>
                <time dateTime={entry.at}>{prettyTime(entry.at)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p>{t("暂无管理操作记录。")}</p>
        )}
      </section>
    </>
  );
}

function writeStaffAccount(id, { email, password, role, name }) {
  const endpoint = '/cms-api/staff' + (id ? '/' + encodeURIComponent(id) : '');
  const data = { email: email.trim(), ...(password ? { password } : {}), ...(role ? { role } : {}),
    ...(!id && name?.trim() ? { profile: { name: name.trim() } } : {}) };
  return readDeskJson(endpoint, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
}

function StaffAccountForm({ account, onSubmit }) {
  const { t } = useDeskLanguage();
  const creating = !account;
  return (
    <Form submit={creating ? t('创建零一账号') : t('保存账号')} onSubmit={onSubmit}>
      {creating && <Field label={t('昵称')} name="name" autoComplete="off" maxLength={40} />}
      <Field label={t('邮箱')} name="email" type="email" autoComplete="off" required defaultValue={account?.email} />
      {creating && <label className="community-field">
        <span id="cu-staff-role-label">{t('玩家级别')}</span>
        <DeskSelect name="role" aria-labelledby="cu-staff-role-label" defaultValue="player">
          <option value="player">{t(playerIdentityLabels.player)}</option>
          <option value="operator">{t(playerIdentityLabels.pioneer)}</option>
          <option value="owner">{t(playerIdentityLabels.head)}</option>
        </DeskSelect>
      </label>}
      <Field label={creating ? t('密码') : t('新密码（可选）')} name="password" type="password"
        autoComplete="new-password" required={creating} />
    </Form>
  );
}

function NewStaffAccount({ isOwner, onCreated }) {
  const { t } = useDeskLanguage();
  if (!isOwner) return <p role="alert">{t('请联系头号玩家新增零一账号。')}</p>;
  return <section className="cu-section">
    <h2>{t('新增零一账号')}</h2>
    <StaffAccountForm onSubmit={async values => {
      const result = await writeStaffAccount(null, values);
      onCreated(staffPrefix + result.doc.id);
    }} />
  </section>;
}

export default function CommunityUsers({ isOwner, viewerId, viewerCommunityId }) {
  const { t } = useDeskLanguage();
  const [selected, setSelected] = useState(undefined);
  const [record, setRecord] = useState(null);
  const [activity, setActivity] = useState('');
  const [filters, setFilters] = useState({ q: '', status: 'all', role: 'all', page: 1 });
  const [selection, setSelection] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deletion, setDeletion] = useState(null);
  const [directoryRevision, setDirectoryRevision] = useState(0);
  const returnFocus = useRef('');
  const currentAccount = viewerCommunityId || staffPrefix + viewerId;
  useEffect(() => {
    const read = () => {
      const query = new URLSearchParams(location.search);
      const admin = query.get('admin');
      setSelected(admin ? staffPrefix + admin : query.get('user') || '');
      const kind = query.get('edit');
      const id = query.get('record');
      setRecord(!admin && query.get('user') && ['projects', 'registrations'].includes(kind) &&
        /^[A-Za-z0-9_-]{1,120}$/.test(id || '') ? { kind, id } : null);
      setActivity(query.get('activity') || '');
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  function open(id) {
    returnFocus.current = id;
    history.pushState({ ...history.state, communityUsersDrilldown: true }, '', listPath(id));
    setSelected(id);
    setRecord(null);
    setActivity('');
    window.scrollTo(0, 0);
  }
  function back(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (history.state?.communityUsersDrilldown) history.back();
    else {
      history.replaceState(history.state, '', directoryPath);
      setSelected('');
      setRecord(null);
    }
  }
  function openRecord(kind, id) {
    history.replaceState(history.state, '', listPath(selected) + '&activity=' + kind);
    const query = new URLSearchParams({ user: selected, edit: kind, record: id });
    history.pushState({ ...history.state, communityUsersRecord: true }, '', directoryPath + '?' + query);
    setActivity(kind);
    setRecord({ kind, id });
    window.scrollTo(0, 0);
  }
  function closeRecord() {
    if (history.state?.communityUsersRecord) history.back();
    else {
      history.replaceState(history.state, '', listPath(selected) + '&activity=' + record.kind);
      setActivity(record.kind);
      setRecord(null);
    }
  }
  function toggleSelection(key) {
    setSelection(previous => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  async function deleteSelection() {
    if (deleting || !selection?.size) return;
    setDeleting(true);
    setDeletion(null);
    try {
      const result = await readDeskJson('/cms-api/player-directory/bulk-delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-01-desk': '1' },
        body: JSON.stringify({ keys: [...selection] }),
      });
      setDeletion({ count: result.deleted });
      setSelection(null);
    } catch (error) {
      setDeletion({ error: error.message });
    } finally {
      setDeleting(false);
      setDirectoryRevision(value => value + 1);
    }
  }
  return (
    <main className="community-page op-shell cu-shell">
      <DeskTitle title={t("玩家管理")}>
        {selected && !record ? (
          <DeskBack href={directoryPath} onClick={back} />
        ) : isOwner && selected === '' ? (
          <div className="op-line cu-title-actions">
            {selection ? <>
              <Action onClick={() => { setSelection(null); setDeletion(null); }} disabled={deleting}>{t('取消')}</Action>
              <Action onClick={deleteSelection} disabled={deleting || !selection.size}>
                {deleting ? t('正在删除…') : t('删除所选（{0}）', [selection.size])}
              </Action>
            </> : <>
              <Action href={listPath(staffPrefix + 'new')} onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                open(staffPrefix + 'new');
              }}>{t('新增')}</Action>
              <Action onClick={() => { setSelection(new Set()); setDeletion(null); }}>{t('删除')}</Action>
            </>}
          </div>
        ) : null}
      </DeskTitle>
      {selected === undefined ? (
        <p role="status">{t("正在读取…")}</p>
      ) : selected === staffPrefix + 'new' ? (
        <NewStaffAccount isOwner={isOwner}
          onCreated={(key) => {
            history.replaceState(history.state, '', listPath(key));
            setSelected(key);
          }} />
      ) : record ? (
        isOwner ? <PlayerRecordEditor key={record.kind + '/' + record.id} user={selected} kind={record.kind} id={record.id}
          onReturn={closeRecord} /> : <>
          <DeskBack href={listPath(selected)} />
          <p role="alert">{t('仅头号玩家可以修改玩家记录。')}</p>
        </>
      ) : selected ? (
        <UserDetail key={selected} id={selected.startsWith(staffPrefix) ? selected.slice(staffPrefix.length) : selected}
          staffAccount={selected.startsWith(staffPrefix)} viewerId={viewerId} viewerCommunityId={viewerCommunityId}
          isOwner={isOwner} activity={activity} onEdit={openRecord} />
      ) : (
        <>
          {deletion && (deletion.error ? <p role="alert">{t(deletion.error)}</p>
            : <p role="status">{t('已删除 {0} 个账号。', [deletion.count])}</p>)}
          <UsersList filters={filters} changeFilters={setFilters} open={open} returnFocus={returnFocus}
            directoryRevision={directoryRevision} selection={selection} toggleSelection={toggleSelection}
            deleting={deleting} currentAccount={currentAccount} />
        </>
      )}
    </main>
  );
}
