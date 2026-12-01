import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FiArrowLeft, FiArrowRight } from 'react-icons/fi';
import useMediaQuery from '../components/useMediaQuery';
import FolderDocument from '../components/FolderDocument';
import GuideCollectionFolder from './GuideCollectionFolder';
import GuideFolderCover from './GuideFolderCover';
import './guide-folders.css';

const traySpring = { type: 'spring', stiffness: 280, damping: 30, mass: 0.9 };
const paperSpring = { type: 'spring', stiffness: 320, damping: 28, mass: 0.85 };

function GuideFolder({ group, index, compact, activeFolder, onActivate, headingLevel }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(null);
  const [sheetPage, setSheetPage] = useState(0);
  const reduce = useReducedMotion();
  const pageCount = Math.max(1, Math.ceil(group.chapters.length / 3));
  const currentPage = Math.min(sheetPage, pageCount - 1);
  const preview = group.chapters.slice(currentPage * 3, currentPage * 3 + 3);
  const panelId = group.id + '-papers';
  const instant = { duration: 0 };
  const drawerTransition = reduce ? instant : traySpring;
  const scale = compact ? 1.1 : 1.5;
  const fileScale = compact ? .9 : .75;
  const spread = 60 * fileScale;
  const paperOffset = compact ? (index % 2 ? '0%' : '42%') : (index % 3 === 2 ? '-6%' : '22%');
  const toggle = () => { setOpen(current => !current); setActive(null); setSheetPage(0); };

  return <section className="guide-folder"
    data-open={open || undefined} data-active={open && activeFolder || undefined} aria-labelledby={group.id}
    onPointerDownCapture={onActivate} onFocusCapture={onActivate}
    onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        event.currentTarget.querySelector('.guide-folder-sleeve').focus();
      }
    }}>
    <div className="guide-folder-stage">
      <GuideFolderCover group={group} open={open} onToggle={toggle} compact={compact}
        headingLevel={headingLevel} transition={drawerTransition} />
        <motion.div id={panelId} className="guide-folder-papers" aria-hidden={!open} inert={!open}
          initial={false} animate={{ x: open ? paperOffset : '0%' }} transition={drawerTransition}>
          {preview.map((chapter, index) => {
            const offset = index - (preview.length - 1) / 2;
            const lifted = open && active === chapter.id;
            const transform = reduce ? (open ? `translate(${offset * spread}%, ${-56 * scale}px) scale(${fileScale})` : `translate(0%, ${12 * scale}px) scale(${.6 * fileScale})`) : open
              ? `translate(${offset * spread}%, ${(lifted ? -68 : -56 + Math.abs(offset) * 5) * scale}px) rotate(${lifted ? 0 : offset * 6.5}deg) scale(${(lifted ? 1.06 : 1) * fileScale})`
              : `translate(${offset * 28}%, ${12 * scale}px) rotate(${offset * 2}deg) scale(${.6 * fileScale})`;
            return <motion.a key={chapter.id} href={`#${chapter.id}`} title={chapter.title} aria-label={chapter.title} className="guide-folder-paper"
              initial={false} animate={{ transform }} transition={reduce ? instant : paperSpring}
              style={{ zIndex: lifted ? 5 : index + 1 }}
              tabIndex={open ? 0 : -1} onFocus={() => setActive(chapter.id)} onBlur={() => setActive(null)}
              onPointerEnter={event => { if (event.pointerType === 'mouse' && open) setActive(chapter.id); }}
              onPointerLeave={() => setActive(null)}>
              <FolderDocument title={chapter.title} index={currentPage * 3 + index} />
            </motion.a>;
          })}
        </motion.div>

    </div>
    {pageCount > 1 && <nav className="guide-folder-pagination" aria-hidden={!open} inert={!open} style={{visibility:open ? 'visible' : 'hidden'}} aria-label={`「${group.title}」文件翻页`}>
      <button type="button" aria-label={`「${group.title}」上一页文章`} disabled={currentPage === 0}
        onClick={() => { setSheetPage(currentPage - 1); setActive(null); }}><FiArrowLeft aria-hidden="true" /></button>
      <span role="status">{currentPage + 1} / {pageCount}</span>
      <button type="button" aria-label={`「${group.title}」下一页文章`} disabled={currentPage === pageCount - 1}
        onClick={() => { setSheetPage(currentPage + 1); setActive(null); }}><FiArrowRight aria-hidden="true" /></button>
    </nav>}

  </section>;
}

export default function GuideFolders({ groups, headingLevel = 3, focusId }) {
  const compact = useMediaQuery('(max-width: 760px)');
  const [activeFolder, setActiveFolder] = useState(null);
  return <div className="guide-folders">
    {groups.map((group, index) => group.folders
      ? <GuideCollectionFolder key={group.id} group={group} index={index} compact={compact} headingLevel={headingLevel}
        focusId={focusId} activeFolder={activeFolder === group.id} onActivate={() => setActiveFolder(group.id)} />
      : <GuideFolder key={group.id} group={group} index={index} compact={compact} headingLevel={headingLevel}
        activeFolder={activeFolder === group.id} onActivate={() => setActiveFolder(group.id)} />)}
  </div>;
}
