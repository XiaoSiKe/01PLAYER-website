// Motion values, springs and projection follow the user's supplied component.
import { motion, useTransform, useReducedMotion, useMotionValue, useSpring } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../Language';
import BorderGlow, { clearBorderGlow, updateBorderGlow } from '../../BorderGlow';
import ResponsiveImage from '../ResponsiveImage';
import ImageLightbox from '../ImageLightbox';
import { tunnelCardWidth, tunnelPhotos } from '../heroImages';
import './perspective-tunnel-hero.css';

const TUNNEL_CARDS = tunnelPhotos.map((item, index) => {
  const goldenAngle = index * 137.5 * (Math.PI / 180);
  return {
    item, index,
    angleCos: Math.cos(goldenAngle), angleSin: Math.sin(goldenAngle),
    radiusFactorX: 0.28 + (index % 3) * 0.08,
    radiusFactorY: 0.26 + (index % 2) * 0.09,
    rotationZ: (index % 2 === 0 ? 1 : -1) * (3 + (index % 5) * 2),
  };
});
const SPRING_CONFIG = { stiffness: 60, damping: 25, mass: 0.5 };
const SCROLL_SPRING_CONFIG = { stiffness: 260, damping: 23, mass: 0.5, restDelta: 0.0001 };

function useCameraParallax(enabled) {
  const rawX = useMotionValue(0), rawY = useMotionValue(0);
  const x = useSpring(rawX, SPRING_CONFIG), y = useSpring(rawY, SPRING_CONFIG);
  useEffect(() => {
    if (!enabled) return undefined;
    const onMove = event => {
      if (event.pointerType === 'touch' || window.scrollY > window.innerHeight) return;
      // Keep a photo still while the pointer is targeting its click area.
      if (event.target.closest?.('.tunnel-hero__card')) return;
      rawX.set((event.clientX / window.innerWidth - 0.5) * 2);
      rawY.set((event.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [enabled, rawX, rawY]);
  return { x, y };
}

function TunnelCard({ card, progress, scrollTarget, warmAhead, pointer, total, stage, reduce, onOpen }) {
  const { t } = useLanguage();
  const staggerSpan = 0.55;
  const start = (card.index / total) * (1 - staggerSpan);
  const end = start + staggerSpan;
  const localProgress = useTransform(progress, [start, end], [0, 1]);
  const [loadImage, setLoadImage] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  useEffect(() => {
    let previous;
    const prepare = () => {
      const visual = progress.get(), target = scrollTarget.get();
      const next = (target >= start - warmAhead && target < end + .04)
        || (visual >= start - .08 && visual < end + .02);
      if (next === previous) return;
      previous = next;
      setLoadImage(next);
      if (!next) setImageReady(false);
    };
    prepare();
    const stopTarget = scrollTarget.on('change', prepare);
    const stopVisual = progress !== scrollTarget && progress.on('change', prepare);
    return () => { stopTarget(); if (stopVisual) stopVisual(); };
  }, [progress, scrollTarget, warmAhead, start, end]);
  const farZ = stage.isMobile ? -1200 : -1700;
  const nearZ = stage.isMobile ? 350 : 500;
  const z = useTransform(localProgress, [0, 1], [farZ, nearZ]);
  const opacity = useTransform(localProgress, [0, 0.18, 0.82, 0.98], [0, 1, 1, 0]);
  const visibility = useTransform(localProgress, value => value > .001 && value < .98 ? 'visible' : 'hidden');
  const cardWidth = tunnelCardWidth(stage.width, card.item);
  const photoLabel = [card.item.title || card.item.alt, card.item.organization]
    .filter(Boolean).map(label => t(label)).join(' · ');
  const baseX = card.angleCos * (stage.width * card.radiusFactorX);
  const baseY = card.angleSin * (stage.height * card.radiusFactorY);
  const panStrength = stage.isMobile ? 20 : 45;
  const transform = useTransform([z, pointer.x, pointer.y], ([currZ, px, py]) => {
    const offsetX = baseX - px * panStrength;
    const offsetY = baseY - py * panStrength;
    return `translate3d(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px), ${reduce ? -400 : currZ}px) rotateZ(${reduce ? 0 : card.rotationZ}deg)`;
  });

  return <motion.button type="button" className="tunnel-hero__card"
    aria-label={t('查看照片 {0}：{1}', [card.index + 1, photoLabel])} aria-haspopup="dialog"
    data-image-ready={loadImage && imageReady || undefined}
    onClick={event => onOpen(card.item, event.currentTarget)}
    style={{ width: cardWidth, aspectRatio: `${card.item.width} / ${card.item.height}`, transform, opacity, visibility, zIndex: card.index + 1 }}>
    <div className="tunnel-hero__card-inner">
      <ResponsiveImage active={loadImage} eager src={card.item.src} alt="" width={card.item.width} height={card.item.height}
        fetchPriority="low" draggable={false} onLoad={() => setImageReady(true)} onError={() => setImageReady(false)} />
    </div>
    <BorderGlow as="span" className="media-edge-glow tunnel-hero__photo-glow" backgroundColor="transparent" borderRadius={16} glowRadius={24} glowIntensity={2.1} />
  </motion.button>;
}

export default function PerspectiveTunnelHero({ children }) {
  const trackRef = useRef(null);
  const stageRef = useRef(null);
  const containerRef = useRef(null);
  const glowPointerRef = useRef(null);
  const requestGlowRef = useRef(null);
  const reduce = useReducedMotion();
  const [warmAhead, setWarmAhead] = useState(.08);
  useEffect(() => {
    const connection = navigator.connection;
    if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType)) return;
    // The first three cards request immediately. The next group can use idle time
    // after first paint without blocking the navigation or loading every original.
    let idle;
    const prepare = () => { if (!document.hidden) setWarmAhead(.20); };
    const timer = window.setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(prepare, { timeout: 600 });
      else prepare();
    }, 250);
    document.addEventListener('visibilitychange', prepare);
    return () => {
      clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      document.removeEventListener('visibilitychange', prepare);
    };
  }, []);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const openerRef = useRef(null);
  const [stage, setStage] = useState(() => ({ width: window.innerWidth, height: window.innerHeight, isMobile: window.innerWidth < 768 }));
  useEffect(() => {
    const update = () => {
      const { innerWidth: width, innerHeight: height } = window;
      setStage(current => current.width === width && current.height === height ? current : {
        width, height, isMobile: width < 768,
      });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const rawProgress = useMotionValue(0);
  const smoothProgress = useSpring(rawProgress, SCROLL_SPRING_CONFIG);
  useEffect(() => {
    if (selectedPhoto) return undefined;
    const track = trackRef.current, stageElement = stageRef.current;
    let start, distance;
    const sync = () => rawProgress.set(Math.min(1, Math.max(0, (window.scrollY - start) / distance)));
    const measure = () => {
      start = track.getBoundingClientRect().top + window.scrollY;
      distance = Math.max(1, track.offsetHeight - stageElement.offsetHeight);
      sync();
    };
    // The sticky stage follows native scrolling so a swipe can carry on into the page.
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(track);
    resize.observe(stageElement);
    window.addEventListener('scroll', sync, { passive: true });
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', sync);
    };
  }, [rawProgress, selectedPhoto]);

  const pointer = useCameraParallax(!reduce && !selectedPhoto);
  const progress = reduce ? rawProgress : smoothProgress;
  const openPhoto = (item, opener) => {
    const position = progress.get();
    rawProgress.set(position);
    smoothProgress.jump(position);
    openerRef.current = opener;
    setSelectedPhoto({
      ...item,
      organization: item.organization || '零一玩家',
      title: item.title || item.alt,
      aspectRatio: item.width / item.height,
    });
  };
  const titleScale = useTransform(progress, [0, 0.5, 1], [1, 1.15, 1.35]);
  const titleOpacity = useTransform(progress, [0, 0.85, 1], [1, 1, 0]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const point = glowPointerRef.current;
      if (!point || !containerRef.current) return;
      // Measure only visible cards, then apply the paint changes together.
      const photos = Array.from(containerRef.current.querySelectorAll('.tunnel-hero__photo-glow'), node => {
        const card = node.parentElement;
        const visible = card.dataset.imageReady && card.style.visibility === 'visible' && Number(card.style.opacity) > .02;
        return { node, bounds: visible ? node.getBoundingClientRect() : null };
      });
      photos.forEach(({ node, bounds }) => {
        if (bounds) updateBorderGlow(node, point.x, point.y, bounds);
        else if (node.hasAttribute('data-pointer-active')) clearBorderGlow(node);
      });
    };
    const request = () => { if (!frame && glowPointerRef.current) frame = requestAnimationFrame(update); };
    requestGlowRef.current = request;
    const stopWatching = [progress, pointer.x, pointer.y].map(value => value.on('change', request));
    request();
    return () => {
      cancelAnimationFrame(frame);
      stopWatching.forEach(stop => stop());
      requestGlowRef.current = null;
    };
  }, [progress, pointer.x, pointer.y]);

  return <div ref={trackRef} id="introduction" className="tunnel-hero__track">
    <div ref={stageRef} className="hero-stage">
      <div ref={containerRef} className="tunnel-hero" style={{ perspective: stage.isMobile ? '900px' : '1200px', transformStyle: 'preserve-3d' }}
        onPointerMove={event => {
          if (selectedPhoto || event.pointerType === 'touch') return;
          glowPointerRef.current = { x: event.clientX, y: event.clientY };
          requestGlowRef.current?.();
        }}
        onPointerLeave={() => {
          glowPointerRef.current = null;
          containerRef.current?.querySelectorAll('.tunnel-hero__photo-glow[data-pointer-active]').forEach(clearBorderGlow);
        }}>
        <motion.div className="tunnel-hero__anchor" style={{ scale: reduce ? 1 : titleScale, opacity: reduce ? 1 : titleOpacity }}>
          {children}
        </motion.div>
        <div className="tunnel-hero__photos" role="group" aria-label="零一玩家活动照片">
          {TUNNEL_CARDS.map(card => <TunnelCard key={card.item.id} card={card} progress={progress} scrollTarget={rawProgress}
            warmAhead={warmAhead} pointer={pointer} total={TUNNEL_CARDS.length} stage={stage} reduce={reduce} onOpen={openPhoto} />)}
        </div>
      </div>
    </div>
    {selectedPhoto && <ImageLightbox item={selectedPhoto} opener={openerRef.current} onClose={() => setSelectedPhoto(null)} />}
  </div>;
}
