import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import EcosystemFolder from '../components/EcosystemFolder';
import FolderDocument from '../components/FolderDocument';
import GuideFolderCover from './GuideFolderCover';
import { useTheme } from '../Theme';
import { useLanguage } from '../Language';

const spring = { type: 'spring', stiffness: 280, damping: 30, mass: .9 };

function FolderFace({ group, headingLevel }) {
  const { t } = useLanguage();
  return <span className="guide-ecosystem-face">
    <span className="guide-folder-title" id={group.id} role="heading" aria-level={headingLevel} tabIndex={-1}>{group.title}</span>
    <span className="guide-folder-caption">{t('{0} 篇文章', [group.chapters.length])}</span>
  </span>;
}

function NestedFolder({ group, width, open, onOpenChange, headingLevel, theme }) {
  const { t } = useLanguage();
  const items = useMemo(() => group.chapters.map((article, index) => ({
    id: article.id, title: article.title, href: '#' + article.id,
    content: <FolderDocument title={article.title} index={index} />,
  })), [group.chapters]);
  return <div className="guide-subfolder">
    <EcosystemFolder label={group.title} items={items} size={width / 224} color="#38383d" paperColor="#f2f2f0"
      theme={theme} stationary peek draggable={false} zoomOnClick={false} closeOnOutsideClick={false}
      documentScale={1.276} layout="row" open={open} onOpenChange={onOpenChange}
      frontContent={<FolderFace group={group} headingLevel={headingLevel} />} />
    {open && !items.length && <span className="guide-subfolder-empty" role="status">{t('暂无文章')}</span>}
  </div>;
}

export default function GuideCollectionFolder({ group, index, compact, activeFolder, onActivate, headingLevel, focusId }) {
  const stage = useRef(null);
  const [width, setWidth] = useState(compact ? 100 : 220);
  const [open, setOpen] = useState(false);
  const [bounds, setBounds] = useState({ left: 0, right: 0 });
  const [activeChild, setActiveChild] = useState(null);
  const [frontChild, setFrontChild] = useState(null);
  const { theme } = useTheme();
  const reduce = useReducedMotion();
  const folders = group.folders;
  const targetIndex = group.folders.findIndex(folder => folder.id === focusId);
  const childWidth = Math.max(67.2, width * (compact ? .84 : .68));
  const fileScale = compact ? .9 : .75;
  const scale = compact ? 1.1 : 1.5;
  const columns = compact ? 4 : 7;
  const rows = Math.ceil(folders.length / columns);
  const renderedWidth = childWidth * fileScale;
  const fanWidth = renderedWidth * (1 + (Math.min(columns, folders.length) - 1) * .6);
  const desiredCenter = width * (.5 + (compact ? (index % 2 ? 0 : .42) : (index % 3 === 2 ? -.06 : .22)));
  const half = fanWidth / 2 + 12;
  const center = bounds.right > bounds.left
    ? Math.max(bounds.left + half, Math.min(desiredCenter, bounds.right - half)) : desiredCenter;
  const offsetX = center - width / 2;
  const rowGap = childWidth * 196 / 224 * fileScale + 12;

  useLayoutEffect(() => {
    const node = stage.current;
    const grid = node.closest('.guide-folders');
    const measure = () => {
      const origin = node.getBoundingClientRect().left;
      const box = grid.getBoundingClientRect();
      setWidth(node.clientWidth);
      setBounds(previous => {
        const next = { left: box.left - origin + 12, right: box.right - origin - 12 };
        return previous.left === next.left && previous.right === next.right ? previous : next;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [compact, index]);

  useEffect(() => {
    if (targetIndex >= 0) {
      setOpen(true); setActiveChild(focusId); setFrontChild(focusId);
    } else if (focusId === group.id) setOpen(true);
  }, [focusId, group.id, targetIndex]);

  useEffect(() => {
    if (!open || targetIndex < 0) return;
    const frame = requestAnimationFrame(() => {
      const node = document.getElementById(focusId);
      node?.focus({ preventScroll: true });
      node?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, targetIndex, focusId]);

  function changeOpen(value) {
    setOpen(value);
    if (!value) setActiveChild(null);
  }

  return <section className="guide-folder guide-collection-folder" aria-labelledby={group.id}
    data-open={open || undefined} data-active={open && activeFolder || undefined}
    onPointerDownCapture={onActivate} onFocusCapture={onActivate}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return;
      event.stopPropagation();
      if (activeChild) setActiveChild(null);
      else changeOpen(false);
    }}>
    <div className="guide-folder-stage" ref={stage}>
      <GuideFolderCover group={group} open={open} onToggle={() => changeOpen(!open)} compact={compact}
        headingLevel={headingLevel} transition={reduce ? { duration: 0 } : spring} />
      <motion.div id={group.id + '-papers'} className="guide-collection-items" aria-hidden={!open} inert={!open}
        initial={false} animate={{ x: open ? offsetX : 0, opacity: open ? 1 : 0 }}
        style={{ visibility: open ? 'visible' : 'hidden' }} transition={reduce ? { duration: 0 } : spring}>
        {folders.map((folder, i) => {
          const row = Math.floor(i / columns);
          const rowCount = Math.min(columns, folders.length - row * columns);
          const offset = i % columns - (rowCount - 1) / 2;
          const turn = rowCount > 1 ? offset * 13 / (rowCount - 1) : 0;
          const arc = Math.abs(offset) / Math.max(1, (rowCount - 1) / 2) * 5;
          const rowLift = (rows - 1 - row) * rowGap;
          const lifted = frontChild === folder.id || activeChild === folder.id;
          return <motion.div key={folder.id} className="guide-collection-item" initial={false}
            style={{ width: childWidth, height: childWidth * 196 / 224, left: (width - childWidth) / 2, zIndex: frontChild === folder.id ? folders.length + 1 : i + 1 }}
            animate={{ x: open ? `${offset * 60 * fileScale}%` : '0%', y: open ? (lifted ? -68 : -56 + arc) * scale - rowLift : 0,
              rotate: reduce || lifted ? 0 : turn, scale: fileScale * (open && lifted && !reduce ? 1.06 : 1) }}
            transition={reduce ? { duration: 0 } : spring}
            onPointerDownCapture={() => setFrontChild(folder.id)} onFocusCapture={() => setFrontChild(folder.id)}
            onPointerEnter={event => { if (event.pointerType === 'mouse') setFrontChild(folder.id); }}
            onPointerLeave={() => setFrontChild(activeChild)}>
            <NestedFolder group={folder} width={childWidth} theme={theme} headingLevel={headingLevel + 1}
              open={activeChild === folder.id} onOpenChange={value => setActiveChild(value ? folder.id : null)} />
          </motion.div>;
        })}
      </motion.div>
    </div>

  </section>;
}
