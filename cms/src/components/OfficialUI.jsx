'use client';
import horizontalLogo from '../../../public/images/club-logo-horizontal-white.svg';
import Link from 'next/link';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiRefreshCw } from 'react-icons/fi';
import { useTheme as useAdminTheme } from '@payloadcms/ui';
import { ThemeContext, ThemeSwitch } from '../../../src/ThemeControl';
import { DeskLanguageProvider, useDeskLanguage } from './DeskLanguage';
import useReturnControl from '../../../src/components/useReturnControl';
import '../app/(payload)/official-controls.scss';

const storageKey = '01ai-theme';
const isTheme = (value) => value === 'light' || value === 'dark';
export const DeskHeaderContext = createContext(null);

export function OfficialTheme({ children }) {
  const [returnTarget, setReturnTarget] = useState(null);
  const [refreshTarget, setRefreshTarget] = useState(null);
  const { theme, setTheme } = useAdminTheme();
  const requestedTheme = useRef(null);
  const latestTheme = useRef(theme);
  latestTheme.current = theme;
  useEffect(() => {
    function syncFromWebsite() {
      let saved;
      try {
        saved = localStorage.getItem(storageKey);
      } catch {}
      const cookie = document.cookie
        .split('; ')
        .find((value) => value.startsWith('payload-theme='))
        ?.split('=')[1];
      const choice = isTheme(saved) ? saved : isTheme(cookie) ? cookie : 'dark';
      if (latestTheme.current !== choice) {
        requestedTheme.current = choice;
        setTheme(choice);
      }
    }
    syncFromWebsite();
    const onStorage = (event) => {
      if (event.key === storageKey || event.key === null) syncFromWebsite();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setTheme]);
  useEffect(() => {
    if (requestedTheme.current && requestedTheme.current !== theme) return;
    requestedTheme.current = null;
    try {
      localStorage.setItem(storageKey, theme);
    } catch {}
  }, [theme]);
  const toggleTheme = useCallback(
    () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    [theme, setTheme],
  );
  return <ThemeContext.Provider value={{ theme, toggleTheme }}><DeskLanguageProvider>
    <DeskHeaderContext.Provider value={{ returnTarget, setReturnTarget, refreshTarget, setRefreshTarget }}>{children}</DeskHeaderContext.Provider>
  </DeskLanguageProvider></ThemeContext.Provider>;
}

export function Action({ children, size = 'sm', href, disabled, type = 'button', className = '', ...props }) {
  const navigable = Boolean(href) && !disabled;
  const clientNavigation = navigable && href.startsWith('/admin');
  const Element = clientNavigation ? Link : navigable ? 'a' : 'button';
  return (
    <Element {...props}
      {...(navigable ? { href } : { type: href ? 'button' : type, disabled })}
      {...(clientNavigation ? { prefetch: false } : {})}
      className={`specular-button specular-button--${size} op-action${className ? ' ' + className : ''}`}>
      <span className="specular-button__label">{children}</span>
    </Element>
  );
}
export function ClubBrand() {
  return (
    <img className="op-official-logo" src={horizontalLogo.src} alt="零一玩家" width="1602" height="560" />
  );
}
export function DeskTitle({ title, subtitle, id, heading: Heading = 'h1', children }) {
  const { t } = useDeskLanguage();
  return (
    <header className="op-head">
      {subtitle ? <div className="op-title-group">
        <Heading id={id}>{t(title)}</Heading>
        <h2>{t(subtitle)}</h2>
      </div> : <Heading id={id}>{t(title)}</Heading>}
      {children}
    </header>
  );
}
export function DeskBack(props) {
  const { t } = useDeskLanguage();
  const control = useReturnControl(t('返回'));
  const header = useContext(DeskHeaderContext);
  const button = <Action {...props} aria-label={t('返回')} style={control.mobile ? { ...props.style, ...control.style } : props.style} className="op-back">{control.content}</Action>;
  return control.mobile && header?.returnTarget ? createPortal(button, header.returnTarget) : button;
}
export function DeskRefresh({ label = '刷新', mobileOnly = false, ...props }) {
  const { t } = useDeskLanguage();
  const control = useReturnControl(t(label));
  const header = useContext(DeskHeaderContext);
  const button = <Action {...props} aria-label={t(label)} title={t(label)}
    style={control.mobile ? { ...props.style, ...control.style } : props.style}
    className={'op-refresh' + (mobileOnly ? ' op-refresh--mobile-only' : '')}>
    <FiRefreshCw aria-hidden="true" />
  </Action>;
  return control.mobile && header?.refreshTarget ? createPortal(button, header.refreshTarget) : button;
}
export { ThemeSwitch };
