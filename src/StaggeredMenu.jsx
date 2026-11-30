import { useLanguage } from './Language';
import React, { useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import ClubLogo from './components/ClubLogo';
import './StaggeredMenu.css';

const MENU_LABEL = '社区导航';
const CLOSE_LABEL = '关闭';
const OFFSCREEN_PERCENT = 110;
const identity = text => text;
const shouldReduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const StaggeredMenu = ({
  position = 'right',
  colors = ['#ffffff', '#8a8a8a', '#000000'],
  items = [],
  socialItems = [],
  displaySocials = true,
  displayItemNumbering = true,
  className,
  logoHref = '#top',
  menuButtonColor = '#fff',
  openMenuButtonColor = '#fff',
  accentColor = '#ffffff',
  changeMenuColorOnOpen = true,
  isFixed = false,
  closeOnClickAway = true,
  textOnly = false,
  headerBrand,
  headerActions,
  headerReturn,
  headerTrailing,
  embedded = false,
  menuLabel = MENU_LABEL,
  renderPanel,
  showMenu = true,
  initiallyOpen = false,
  onMenuOpen,
  onMenuClose
}) => {
  const t = useLanguage()?.t ?? identity;
  const [open, setOpen] = useState(initiallyOpen);
  const panelId = useId();
  const wrapperRef = useRef(null);
  const keyboardOpenRef = useRef(false);
  const openRef = useRef(initiallyOpen);
  const panelRef = useRef(null);
  const preLayersRef = useRef(null);
  const preLayerElsRef = useRef([]);
  const iconRef = useRef(null);
  const textInnerRef = useRef(null);
  const textWrapRef = useRef(null);
  const [textLines, setTextLines] = useState([initiallyOpen ? CLOSE_LABEL : menuLabel]);

  const openTlRef = useRef(null);
  const closeTweenRef = useRef(null);
  const spinTweenRef = useRef(null);
  const textCycleAnimRef = useRef(null);
  const colorTweenRef = useRef(null);
  const toggleBtnRef = useRef(null);
  const busyRef = useRef(false);
  const itemEntranceTweenRef = useRef(null);

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      const panel = panelRef.current;
      const preContainer = preLayersRef.current;
      const icon = iconRef.current;
      const textInner = textInnerRef.current;
      if (!panel || !icon || !textInner) return;

      let preLayers = [];
      if (preContainer) {
        preLayers = Array.from(preContainer.querySelectorAll('.sm-prelayer'));
      }
      preLayerElsRef.current = preLayers;

      const offscreen = position === 'left' ? -OFFSCREEN_PERCENT : OFFSCREEN_PERCENT;
      gsap.set([panel, ...preLayers], { xPercent: offscreen, opacity: 1 });
      if (openRef.current) {
        gsap.set(panel, { xPercent: 0 });
        gsap.set(preLayers, { opacity: 0 });
      }
      if (preContainer) {
        gsap.set(preContainer, { xPercent: 0, opacity: 1 });
      }
      gsap.set(icon, { rotate: openRef.current ? 225 : 0, transformOrigin: '50% 50%' });
      gsap.set(textInner, { yPercent: 0 });
      if (toggleBtnRef.current) gsap.set(toggleBtnRef.current, { color: menuButtonColor });
    });
    return () => ctx.revert();
  }, [menuButtonColor, position, showMenu]);

  React.useEffect(() => {
    const wrapper = wrapperRef.current;
    const header = wrapper.querySelector('.staggered-menu-header');
    if (!header) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      wrapper.style.setProperty('--nav-glass-opacity', String(Math.min(1, Math.max(0, window.scrollY / 96))));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const measure = () => wrapper.style.setProperty('--sm-header-height', `${header.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    observer.observe(header); measure(); update();
    window.addEventListener('scroll', schedule, {passive:true});
    return () => { observer.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule); };
  }, []);

  const buildOpenTimeline = useCallback(() => {
    const panel = panelRef.current;
    const layers = preLayerElsRef.current;
    if (!panel) return null;

    openTlRef.current?.kill();
    const interruptedClose = closeTweenRef.current?.isActive();
    if (closeTweenRef.current) {
      closeTweenRef.current.kill();
      closeTweenRef.current = null;
    }
    itemEntranceTweenRef.current?.kill();

    const itemEls = Array.from(panel.querySelectorAll('.sm-panel-itemLabel'));
    const numberEls = Array.from(panel.querySelectorAll('.sm-panel-list[data-numbering] .sm-panel-item'));
    const socialTitle = panel.querySelector('.sm-socials-title');
    const socialLinks = Array.from(panel.querySelectorAll('.sm-socials-link'));

    gsap.set(panel, { opacity: 1 });
    gsap.set(layers, { opacity: 1 });

    if (shouldReduceMotion()) {
      gsap.set(panel, { xPercent: 0, opacity: 1 });
      gsap.set(layers, { xPercent: 0, opacity: 0 });
      gsap.set(itemEls, { yPercent: 0, rotate: 0 });
      gsap.set(numberEls, { '--sm-num-opacity': 1 });
      if (socialTitle) gsap.set(socialTitle, { opacity: 1 });
      if (socialLinks.length) gsap.set(socialLinks, { y: 0, opacity: 1 });
      return null;
    }

    const offscreen = position === 'left' ? -OFFSCREEN_PERCENT : OFFSCREEN_PERCENT;
    const sweepExit = -offscreen;
    const layerStates = layers.map(el => ({ el, start: offscreen }));
    if (itemEls.length && !interruptedClose) {
      gsap.set(itemEls, { yPercent: 140, rotate: 10 });
    }
    if (numberEls.length && !interruptedClose) {
      gsap.set(numberEls, { '--sm-num-opacity': 0 });
    }
    if (socialTitle && !interruptedClose) {
      gsap.set(socialTitle, { opacity: 0 });
    }
    if (socialLinks.length && !interruptedClose) {
      gsap.set(socialLinks, { y: 25, opacity: 0 });
    }

    const tl = gsap.timeline({ paused: true }).timeScale(1.08);

    const layerStagger = 0.075;
    layerStates.forEach((ls, i) => {
      tl.fromTo(
        ls.el,
        { xPercent: ls.start },
        { xPercent: 0, duration: 0.54, ease: 'power3.out' },
        i * layerStagger
      );
    });
    const lastTime = layerStates.length ? (layerStates.length - 1) * layerStagger : 0;
    const panelInsertTime = lastTime + (layerStates.length ? 0.105 : 0);
    const panelDuration = 0.6;
    // A reversal begins at the panel's current presentation position.
    tl.to(
      panel,
      { xPercent: 0, duration: panelDuration, ease: 'power3.out' },
      interruptedClose ? 0 : panelInsertTime
    );
    if (layers.length) {
      tl.to(
        layers,
        {
          xPercent: sweepExit,
          duration: 0.49,
          ease: 'power3.inOut',
          stagger: { each: 0.045, from: 'start' }
        },
        panelInsertTime + panelDuration * 0.62
      );
      tl.set(layers, { opacity: 0 });
    }

    if (itemEls.length) {
      const itemsStartRatio = 0.15;
      const itemsStart = panelInsertTime + panelDuration * itemsStartRatio;
      tl.to(
        itemEls,
        {
          yPercent: 0,
          rotate: 0,
          duration: 0.675,
          ease: 'power3.out',
          stagger: { each: embedded ? Math.min(0.064, 0.38 / Math.max(1, itemEls.length - 1)) : 0.064, from: 'start' }
        },
        itemsStart
      );
      if (numberEls.length) {
        tl.to(
          numberEls,
          {
            duration: 0.41,
            ease: 'power2.out',
            '--sm-num-opacity': 1,
            stagger: { each: 0.06, from: 'start' }
          },
          itemsStart + 0.1
        );
      }
    }

    if (socialTitle || socialLinks.length) {
      const socialsStart = panelInsertTime + panelDuration * 0.4;
      if (socialTitle) {
        tl.to(
          socialTitle,
          {
            opacity: 1,
            duration: 0.375,
            ease: 'power2.out'
          },
          socialsStart
        );
      }
      if (socialLinks.length) {
        tl.to(
          socialLinks,
          {
            y: 0,
            opacity: 1,
            duration: 0.41,
            ease: 'power3.out',
            stagger: { each: 0.06, from: 'start' },
            onComplete: () => {
              gsap.set(socialLinks, { clearProps: 'opacity' });
            }
          },
          socialsStart + 0.03
        );
      }
    }

    openTlRef.current = tl;
    return tl;
  }, [position, embedded]);

  const playOpen = useCallback(() => {
    busyRef.current = true;
    const tl = buildOpenTimeline();
    if (tl) {
      tl.eventCallback('onComplete', () => {
        busyRef.current = false;
      });
      tl.play(0);
    } else {
      busyRef.current = false;
    }
  }, [buildOpenTimeline]);

  const playClose = useCallback(() => {
    openTlRef.current?.kill();
    openTlRef.current = null;
    itemEntranceTweenRef.current?.kill();

    const panel = panelRef.current;
    const layers = preLayerElsRef.current;
    if (!panel) return;

    closeTweenRef.current?.kill();
    const offscreen = position === 'left' ? -OFFSCREEN_PERCENT : OFFSCREEN_PERCENT;
    if (shouldReduceMotion()) {
      gsap.set(panel, { xPercent: offscreen });
      gsap.set(layers, { xPercent: offscreen, opacity: 0 });
      busyRef.current = false;
      return;
    }
    closeTweenRef.current = gsap.timeline({
      onComplete: () => {
        gsap.set(layers, { xPercent: offscreen, opacity: 0 });
        const itemEls = Array.from(panel.querySelectorAll('.sm-panel-itemLabel'));
        if (itemEls.length) {
          gsap.set(itemEls, { yPercent: 140, rotate: 10 });
        }
        const numberEls = Array.from(panel.querySelectorAll('.sm-panel-list[data-numbering] .sm-panel-item'));
        if (numberEls.length) {
          gsap.set(numberEls, { '--sm-num-opacity': 0 });
        }
        const socialTitle = panel.querySelector('.sm-socials-title');
        const socialLinks = Array.from(panel.querySelectorAll('.sm-socials-link'));
        if (socialTitle) gsap.set(socialTitle, { opacity: 0 });
        if (socialLinks.length) gsap.set(socialLinks, { y: 25, opacity: 0 });
        busyRef.current = false;
      }
    })
      .to(layers, { opacity: 0, duration: 0.16, ease: 'power2.out', overwrite: 'auto' }, 0)
      .to(panel, { xPercent: offscreen, duration: 0.34, ease: 'power3.inOut', overwrite: 'auto' }, 0);
  }, [position]);

  const animateIcon = useCallback(opening => {
    const icon = iconRef.current;
    if (!icon) return;
    spinTweenRef.current?.kill();
    if (shouldReduceMotion()) {
      gsap.set(icon, { rotate: opening ? 225 : 0 });
      return;
    }
    if (opening) {
      spinTweenRef.current = gsap.to(icon, { rotate: 225, duration: 0.49, ease: 'power3.out', overwrite: 'auto' });
    } else {
      spinTweenRef.current = gsap.to(icon, { rotate: 0, duration: 0.34, ease: 'power3.inOut', overwrite: 'auto' });
    }
  }, []);

  const animateColor = useCallback(
    opening => {
      const btn = toggleBtnRef.current;
      if (!btn) return;
      colorTweenRef.current?.kill();
      if (shouldReduceMotion()) {
        gsap.set(btn, { color: changeMenuColorOnOpen && opening ? openMenuButtonColor : menuButtonColor });
        return;
      }
      if (changeMenuColorOnOpen) {
        const targetColor = opening ? openMenuButtonColor : menuButtonColor;
        colorTweenRef.current = gsap.to(btn, {
          color: targetColor,
          delay: 0.09,
          duration: 0.26,
          ease: 'power2.inOut'
        });
      } else {
        gsap.set(btn, { color: menuButtonColor });
      }
    },
    [openMenuButtonColor, menuButtonColor, changeMenuColorOnOpen]
  );

  React.useEffect(() => {
    if (toggleBtnRef.current) {
      if (changeMenuColorOnOpen) {
        const targetColor = openRef.current ? openMenuButtonColor : menuButtonColor;
        gsap.set(toggleBtnRef.current, { color: targetColor });
      } else {
        gsap.set(toggleBtnRef.current, { color: menuButtonColor });
      }
    }
  }, [changeMenuColorOnOpen, menuButtonColor, openMenuButtonColor]);

  useLayoutEffect(() => {
    if (textLines.length === 1 && textInnerRef.current) {
      gsap.set(textInnerRef.current, { yPercent: 0 });
    }
  }, [textLines]);

  const animateText = useCallback(opening => {
    const inner = textInnerRef.current;
    if (!inner) return;
    textCycleAnimRef.current?.kill();

    const currentLabel = opening ? menuLabel : CLOSE_LABEL;
    const targetLabel = opening ? CLOSE_LABEL : menuLabel;
    if (shouldReduceMotion()) {
      setTextLines([targetLabel]);
      gsap.set(inner, { yPercent: 0 });
      return;
    }
    const cycles = 3;
    const seq = [currentLabel];
    let last = currentLabel;
    for (let i = 0; i < cycles; i++) {
      last = last === menuLabel ? CLOSE_LABEL : menuLabel;
      seq.push(last);
    }
    if (last !== targetLabel) seq.push(targetLabel);
    seq.push(targetLabel);
    setTextLines(seq);

    gsap.set(inner, { yPercent: 0 });
    const lineCount = seq.length;
    const finalShift = ((lineCount - 1) / lineCount) * 100;
    textCycleAnimRef.current = gsap.to(inner, {
      yPercent: -finalShift,
      duration: 0.34 + lineCount * 0.045,
      ease: 'power3.inOut',
      onComplete: () => setTextLines([targetLabel])
    });
  }, [menuLabel]);

  const toggleMenu = useCallback(event => {
    const target = !openRef.current;
    keyboardOpenRef.current = target && event?.detail === 0;
    openRef.current = target;
    setOpen(target);
    if (target) {
      onMenuOpen?.();
      playOpen();
    } else {
      onMenuClose?.();
      playClose();
    }
    animateIcon(target);
    animateColor(target);
    animateText(target);
  }, [playOpen, playClose, animateIcon, animateColor, animateText, onMenuOpen, onMenuClose]);

  const closeMenu = useCallback((restoreFocus = false) => {
    if (openRef.current) {
      if (restoreFocus && panelRef.current?.contains(document.activeElement)) {
        toggleBtnRef.current?.focus({ preventScroll: true });
      }
      openRef.current = false;
      setOpen(false);
      onMenuClose?.();
      playClose();
      animateIcon(false);
      animateColor(false);
      animateText(false);
    }
  }, [playClose, animateIcon, animateColor, animateText, onMenuClose]);

  React.useEffect(() => {
    if (!showMenu) {
      closeMenu();
      setTextLines([menuLabel]);
    }
  }, [showMenu, closeMenu, menuLabel]);

  React.useEffect(() => {
    if (!closeOnClickAway || !open) return;

    const handleClickOutside = event => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target) &&
        toggleBtnRef.current &&
        !toggleBtnRef.current.contains(event.target)
      ) {
        closeMenu(true);
      }
    };

    document.addEventListener('pointerdown', handleClickOutside);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
    };
  }, [closeOnClickAway, open, closeMenu]);

  React.useEffect(() => {
    if (!open) return;
    const handleEscape = event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, closeMenu]);

  React.useEffect(() => {
    if (!embedded || !open) return;
    const handleHashChange = () => closeMenu();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [embedded, open, closeMenu]);

  React.useEffect(() => {
    if (!open) return;
    if (keyboardOpenRef.current) {
      panelRef.current?.querySelector('a[href], button:not([disabled])')?.focus({ preventScroll: true });
      keyboardOpenRef.current = false;
    }
    // This is a navigation disclosure, so Tab can leave it naturally.
    const handleFocus = event => {
      if (!panelRef.current?.contains(event.target) && !toggleBtnRef.current?.contains(event.target)) {
        closeMenu();
      }
    };
    document.addEventListener('focusin', handleFocus);
    return () => document.removeEventListener('focusin', handleFocus);
  }, [open, closeMenu]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measurePanel = () => {
      preLayersRef.current?.style.setProperty('--sm-panel-height', `${panel.offsetHeight}px`);
    };
    const observer = new ResizeObserver(measurePanel);
    observer.observe(panel);
    measurePanel();
    return () => observer.disconnect();
  }, [showMenu]);

  React.useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const settleMotion = event => {
      if (!event.matches) return;
      [openTlRef, closeTweenRef, spinTweenRef, textCycleAnimRef, colorTweenRef, itemEntranceTweenRef]
        .forEach(ref => { ref.current?.kill(); ref.current = null; });
      const panel = panelRef.current;
      if (!panel) return;
      const isOpen = openRef.current;
      const offscreen = position === 'left' ? -OFFSCREEN_PERCENT : OFFSCREEN_PERCENT;
      gsap.set(panel, { xPercent: isOpen ? 0 : offscreen, opacity: 1 });
      gsap.set(preLayerElsRef.current, { xPercent: offscreen, opacity: 0 });
      const itemLabels = panel.querySelectorAll('.sm-panel-itemLabel');
      const menuItems = panel.querySelectorAll('.sm-panel-item');
      const socials = panel.querySelectorAll('.sm-socials-title, .sm-socials-link');
      if (itemLabels.length) gsap.set(itemLabels, { yPercent: 0, rotate: 0 });
      if (menuItems.length) gsap.set(menuItems, { '--sm-num-opacity': 1 });
      if (socials.length) gsap.set(socials, { y: 0, opacity: 1 });
      gsap.set(iconRef.current, { rotate: isOpen ? 225 : 0 });
      gsap.set(textInnerRef.current, { yPercent: 0 });
      gsap.set(toggleBtnRef.current, { color: isOpen && changeMenuColorOnOpen ? openMenuButtonColor : menuButtonColor });
      setTextLines([isOpen ? CLOSE_LABEL : menuLabel]);
      busyRef.current = false;
    };
    preference.addEventListener('change', settleMotion);
    return () => {
      preference.removeEventListener('change', settleMotion);
      [openTlRef, closeTweenRef, spinTweenRef, textCycleAnimRef, colorTweenRef, itemEntranceTweenRef]
        .forEach(ref => ref.current?.kill());
    };
  }, [position, menuButtonColor, openMenuButtonColor, changeMenuColorOnOpen, menuLabel]);

  const trigger = showMenu && (
    <button
      ref={toggleBtnRef}
      className="sm-toggle"
      aria-label={t(menuLabel === MENU_LABEL ? (open ? '关闭社区菜单' : '打开社区菜单') : menuLabel)}
      aria-expanded={open}
      aria-controls={panelId}
      onClick={toggleMenu}
      type="button"
    >
      <span ref={textWrapRef} className="sm-toggle-textWrap" aria-hidden="true">
        <span ref={textInnerRef} className="sm-toggle-textInner">
          {textLines.map((label, index) => (
            <span className="sm-toggle-line" key={index}>
              {label === MENU_LABEL ? <><span className="sm-menu-label-full">{t(label)}</span><span className="sm-menu-label-short">{t('导航')}</span></> : t(label)}
            </span>
          ))}
        </span>
      </span>
      <span ref={iconRef} className="sm-icon" aria-hidden="true">
        <span className="sm-icon-line" />
        <span className="sm-icon-line sm-icon-line-v" />
      </span>
    </button>
  );

  return (
    <div
      ref={wrapperRef}
      className={(className ? className + ' ' : '') + 'staggered-menu-wrapper' + (isFixed ? ' fixed-wrapper' : '')}
      style={accentColor ? { ['--sm-accent']: accentColor } : undefined}
      data-position={position}
      data-open={open || undefined}
    >
      {showMenu && <div ref={preLayersRef} className="sm-prelayers" aria-hidden="true">
        {(() => {
          const layers = colors && colors.length ? colors.slice(0, 4) : ['#ffffff', '#8a8a8a', '#000000'];
          return layers.map((color, index) => (
            <div key={index} className="sm-prelayer" style={{ background: color }} />
          ));
        })()}
      </div>}
      {embedded ? trigger : <>
        <div className="sm-header-glass" aria-hidden="true" />
        <header className={`staggered-menu-header${textOnly ? ' staggered-menu-header--text-only' : ''}${headerBrand ? ' staggered-menu-header--branded' : ''}${headerReturn ? ' staggered-menu-header--with-return' : ''}`} aria-label={t("零一玩家导航")}>
          <a className={headerBrand ? 'sm-branded-entry' : 'sm-logo'} href={logoHref} aria-label={t("返回零一玩家首页顶部")}>
            {headerBrand || <ClubLogo className="sm-logo-img" />}
          </a>
          <div className="sm-header-actions">
            {!textOnly && (headerBrand ? <div className="sm-brand-controls">{headerActions}</div> : headerActions)}
            {headerReturn && <div className="sm-header-return">{headerReturn}</div>}
            {trigger}
            {headerTrailing}
          </div>
        </header>
      </>}

      {showMenu && <aside
        id={panelId}
        ref={panelRef}
        className="staggered-menu-panel"
        aria-label={t(menuLabel)}
        aria-hidden={!open}
        inert={!open}
      >
        {renderPanel ? renderPanel(() => closeMenu(true)) : <div className="sm-panel-inner">
          <ul className="sm-panel-list" role="list" data-numbering={displayItemNumbering || undefined}>
            {items && items.length ? (
              items.map((it, idx) => (
                <li className="sm-panel-itemWrap" key={it.label + idx}>
                  <a
                    className="sm-panel-item"
                    href={it.link}
                    aria-label={t(it.ariaLabel)}
                    data-index={idx + 1}
                    onClick={() => closeMenu(true)}
                  >
                    <span className="sm-panel-itemLabel">{t(it.label)}</span>
                  </a>
                </li>
              ))
            ) : (
              <li className="sm-panel-itemWrap" aria-hidden="true">
                <span className="sm-panel-item">
                  <span className="sm-panel-itemLabel">No items</span>
                </span>
              </li>
            )}
          </ul>
          {displaySocials && socialItems && socialItems.length > 0 && (
            <div className="sm-socials" aria-label="Social links">
              <h3 className="sm-socials-title">Socials</h3>
              <ul className="sm-socials-list" role="list">
                {socialItems.map((s, i) => (
                  <li key={s.label + i} className="sm-socials-item">
                    <a href={s.link} target="_blank" rel="noopener noreferrer" className="sm-socials-link" onClick={() => closeMenu(true)}>
                      {t(s.label)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>}
      </aside>}
    </div>
  );
};

export default StaggeredMenu;
