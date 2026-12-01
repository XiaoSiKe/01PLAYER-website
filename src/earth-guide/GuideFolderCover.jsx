import { motion } from 'framer-motion';
import { FiArrowRight, FiFolder, FiMinus, FiPlus } from 'react-icons/fi';
import { useLanguage } from '../Language';

export default function GuideFolderCover({ group, open, onToggle, compact, headingLevel, transition }) {
  const { t } = useLanguage();
  const folders = Boolean(group.folders);
  const count = folders ? group.folders.length : group.chapters.length;
  const caption = t(folders ? '{0} 个文件夹' : '{0} 篇文章', [count]);
  const sleeveOffset = compact ? (open ? '-13.2px' : '0px') : (open ? '-22%' : '0%');
  const controls = group.id + '-papers';
  return <>
    <motion.button className="guide-folder-tray" type="button" initial={false}
      animate={{ x: open ? '22%' : '0%' }} transition={transition}
      aria-label={`${open ? '收起' : '打开'}「${group.title}」文件夹`}
      aria-expanded={open} aria-controls={controls} onClick={onToggle}>
      <svg className="guide-folder-pocket" viewBox="0 0 292 84" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0 H122 A24 22 0 0 0 170 0 H292 V70 A14 14 0 0 1 278 84 H14 A14 14 0 0 1 0 70 Z" />
      </svg>
      <span className="guide-folder-tab" aria-hidden="true">{open ? <FiMinus /> : <FiPlus />}</span>
    </motion.button>
    <motion.button className="guide-folder-sleeve" type="button" initial={false}
      animate={{ x: sleeveOffset }} transition={transition} onClick={onToggle}
      aria-expanded={open} aria-controls={controls}
      aria-label={`${open ? '收起' : '打开'}「${group.title}」文件夹，${caption}`}>
      <FiFolder className="guide-folder-icon" aria-hidden="true" />
      <span className="guide-folder-title" id={group.id} tabIndex={-1} role="heading" aria-level={headingLevel}>{group.title}</span>
      <span className="guide-folder-caption">{caption}<FiArrowRight aria-hidden="true" /></span>
    </motion.button>
  </>;
}
