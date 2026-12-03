'use client';
import React, { useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth, useNav, usePreferences, useWindowInfo } from '@payloadcms/ui';
import { PREFERENCE_KEYS } from 'payload/shared';
import { FiActivity, FiArrowLeft, FiAward, FiBookOpen, FiCalendar, FiChevronsLeft, FiGrid, FiImage, FiLayers, FiLogOut, FiMenu, FiPlus, FiRefreshCw, FiUser, FiUsers, FiX } from 'react-icons/fi';
import { mobileDeskTitles, operationsName } from '../branding.mjs';
import { Action, ClubBrand, DeskHeaderContext, ThemeSwitch } from './OfficialUI';
import { ThemeToggle } from '../../../src/Theme';
import useReturnControl, { mobileReturnStyle } from '../../../src/components/useReturnControl';
import { deskHref, deskSections, deskTabs, sectionForTab } from './desk';
import { useDeskLanguage } from './DeskLanguage';
import { communityApi } from '../../../src/community/api';
import { announceSessionChange } from '../../../src/community/account/navigation';

const icons = { events: FiCalendar, projects: FiLayers, photos: FiImage, status: FiActivity };
const pageTitles = {
  '/admin': operationsName,
  '/admin/research': '零一科研与竞赛',
  '/admin/guide': '地球生存攻略',
  '/admin/community-users': '玩家管理',
  '/admin/content-preview': '手机预览',
  '/admin/forgot': '找回运营账号',
};

export default function DeskNav() {
  const { t } = useDeskLanguage();
  const path = usePathname();
  const requestedTab = useSearchParams().get('tab');
  const tab = Object.hasOwn(deskTabs, requestedTab) ? requestedTab : 'events';
  function link(href, label, Icon, current) {
    const samePage = href.split('?')[0] === path;
    const Element = samePage ? 'a' : Link;
    return (
      <Element key={href} href={href} {...(samePage ? {} : { prefetch: false })}
        className="op-nav__link" aria-current={current ? 'page' : undefined}>
        <Icon aria-hidden="true" />
        <span>{t(label)}</span>
      </Element>
    );
  }
  function sectionLink(key) {
    return link(deskHref(key), deskSections[key].label, icons[key], path === '/admin/operations' && sectionForTab(tab) === key);
  }
  return (
    <div className="op-nav" id="op-navigation">
      <a className="op-nav__brand" href="https://club.01aiedu.com/" aria-label={t('零一玩家官网')}>
        <ClubBrand />
      </a>
      {link('/admin', operationsName, FiGrid, path === '/admin')}
      <div className="op-nav__section" role="group" aria-label={t('社区运营')}>
        <span className="op-nav__label" aria-hidden="true">{t('社区运营')}</span>
        {['events', 'projects', 'status'].map(sectionLink)}
        {link('/admin/community-users', '玩家管理', FiUsers, path === '/admin/community-users')}
        {sectionLink('photos')}
        {link('/admin/research', '零一科研与竞赛', FiAward, path === '/admin/research')}
        {link('/admin/guide', '地球生存攻略', FiBookOpen, path === '/admin/guide')}
      </div>
    </div>
  );
}

function useChangeNav() {
  const { setNavOpen } = useNav();
  const { setPreference } = usePreferences();
  const { breakpoints: { l: compact } } = useWindowInfo();
  return (open, focusTarget) => {
    setNavOpen(open);
    if (!compact) void setPreference(PREFERENCE_KEYS.NAV, { open }, true);
    const target = focusTarget === '.op-nav__expand' && window.matchMedia('(max-width: 760px)').matches
      ? '.op-mobile-nav-toggle' : focusTarget;
    requestAnimationFrame(() => document.querySelector(target)?.focus());
  };
}

export function DeskNavExpand() {
  const { language, t } = useDeskLanguage();
  const { hydrated, navOpen, setNavOpen } = useNav();
  const changeNav = useChangeNav();
  const header = useContext(DeskHeaderContext);
  const path = usePathname();
  const requestedTab = useSearchParams().get('tab');
  const tab = Object.hasOwn(deskTabs, requestedTab) ? requestedTab : 'events';
  const pageTitle = path === '/admin/operations' ? deskSections[sectionForTab(tab)].label : pageTitles[path] || operationsName;
  const control = useReturnControl(t('返回'));
  const [mobileReady, setMobileReady] = useState(false);
  const mobileNavOpen = mobileReady && navOpen;
  useEffect(() => {
    if (!control.mobile) { setMobileReady(false); return; }
    // Ignore the desktop sidebar preference until the mobile view is initialized.
    setNavOpen(false);
    setMobileReady(true);
  }, [control.mobile, setNavOpen]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const close = event => { if (event.key === 'Escape') changeNav(false, '.op-mobile-nav-toggle'); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [mobileNavOpen, changeNav]);
  return (
    <>
      <header className="op-mobile-header">
        <a className="op-mobile-brand" href="https://club.01aiedu.com/" aria-label={t('零一玩家官网')}><ClubBrand /></a>
        <span className="op-mobile-title" aria-hidden="true">{t(mobileDeskTitles[pageTitle] || pageTitle)}</span>
        <div className="op-mobile-header-actions">
          <div className="op-mobile-refresh" ref={header?.setRefreshTarget}>
            <Action className="op-mobile-refresh__fallback" aria-label={t('刷新')} title={t('刷新')}
              style={mobileReturnStyle} disabled={!hydrated || !mobileReady} onClick={() => location.reload()}>
              <FiRefreshCw aria-hidden="true" />
            </Action>
          </div>
          <div className="op-mobile-return" ref={header?.setReturnTarget}>
            <Action className="op-mobile-return__fallback" href={path === '/admin' ? '/' : '/admin'} aria-label={t('返回')} style={mobileReturnStyle}><FiArrowLeft aria-hidden="true" className="op-mobile-return-icon" /></Action>
          </div>
          <ThemeToggle translate={t} />
          <div className="op-mobile-nav-slot">
            <button type="button" className="op-mobile-nav-toggle" lang={language} aria-expanded={mobileNavOpen} aria-controls="op-navigation" disabled={!hydrated || !mobileReady}
              aria-label={t(mobileNavOpen ? '收起导航' : '展开导航')}
              onClick={() => changeNav(!mobileNavOpen, mobileNavOpen ? '.op-mobile-nav-toggle' : '.op-nav__link')}>
              <span>{t(mobileNavOpen ? '关闭' : '导航')}</span>
              {mobileNavOpen ? <FiX aria-hidden="true" /> : <FiPlus aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>
      {hydrated && !navOpen && <button type="button" className="op-nav__expand" aria-label={t('展开导航')} title={t('展开导航')}
        onClick={() => changeNav(true, '.op-nav__brand')}><FiMenu aria-hidden="true" /></button>}
      {mobileNavOpen && <button type="button" className="op-nav-scrim" aria-label={t('收起导航')}
        onClick={() => changeNav(false, '.op-mobile-nav-toggle')} />}
    </>
  );
}

export function DeskAccountControls() {
  const { user } = useAuth();
  const { language, t, toggleLanguage } = useDeskLanguage();
  const languageLabel = language === 'en' ? t('切换到中文') : '切换到英文';
  const changeNav = useChangeNav();
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [logoutError, setLogoutError] = React.useState('');
  const profileHref = user?.communityUserId ? '/admin/community-users?user=' + encodeURIComponent(user.communityUserId)
    : user?.id ? '/admin/community-users?admin=' + encodeURIComponent(user.id) : '/admin/community-users';
  async function signOutCommunity() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await communityApi('logout', {}, user.communityUserId);
      announceSessionChange();
      location.replace('/admin/login');
    } catch (error) {
      setLogoutError(error.message);
      setLoggingOut(false);
    }
  }
  return (
    <div className="op-nav__account">
      <a href={profileHref}
        className="op-nav__link op-nav__profile">
        <FiUser aria-hidden="true" />
        <span>{user?.email || t('我的账号')}</span>
      </a>
      {user?.communityUserId ? <button type="button" className="op-nav__link op-nav__logout" disabled={loggingOut}
        onClick={signOutCommunity} aria-label={t('登出')}><FiLogOut aria-hidden="true" /><span>{t('登出')}</span></button>
      : <Link className="op-nav__link op-nav__logout" href="/admin/logout" prefetch={false} aria-label={t('登出')}>
        <FiLogOut aria-hidden="true" /><span>{t('登出')}</span>
      </Link>}
      {logoutError && <p role="alert">{t(logoutError)}</p>}
      <div className="op-nav__footer">
        <button className="op-nav__link op-nav__collapse" type="button"
          onClick={() => changeNav(false, '.op-nav__expand')}>
          <FiChevronsLeft aria-hidden="true" />
          <span>{t('收起导航')}</span>
        </button>
        <ThemeSwitch translate={t} />
        <button className="theme-toggle op-nav__language" type="button" onClick={toggleLanguage}
          aria-label={languageLabel} title={languageLabel}>
          {language === 'en' ? 'EN' : '中'}
        </button>
      </div>
    </div>
  );
}
