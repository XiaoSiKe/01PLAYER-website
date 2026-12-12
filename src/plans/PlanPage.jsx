import { useEffect, useRef } from 'react';
import SiteNavigation from '../components/SiteNavigation';
import useSectionPosition from '../components/useSectionPosition';
import { pageFromPath, pagePaths } from '../data/page-paths';
import { plans, markPath } from './plans';
import { content } from './plan-content';
import './plans.css';

const number = i => String(i + 1).padStart(2, '0');

function PlanSection({ section, id }) {
  const { title, paragraphs, rows, examples, note } = section;
  return <section id={id} className="plan-section">
    <h2>{title}</h2>
    {paragraphs?.map(text => <p key={text}>{text}</p>)}
    {rows && <dl>{rows.map(([label, text]) =>
      <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}</dl>}
    {examples?.map(([label, text], index) => <details key={label} open={index === 0}>
      <summary>{label}</summary><p>{text}</p>
    </details>)}
    {note && <p className="plan-note">{note}</p>}
  </section>;
}

export default function PlanPage() {
  const plan = plans.find(p => p.id === pageFromPath(location.pathname));
  const { sections, lead } = content[plan.id];
  const index = plans.indexOf(plan);
  const next = plans[(index + 1) % plans.length];
  const article = useRef(null);
  const ids = sections.map((_, i) => 'part-' + number(i));
  const { current, select } = useSectionPosition(ids, () => 146, article);
  useEffect(() => {
    document.title = plan.title + '｜零一玩家';
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [plan]);
  return <main className="plan-page" lang="zh-Hans">
    <SiteNavigation standalone backHref="/#business" />
    <article className="plan-wrap" ref={article}>
      <header className="plan-hero">
        <h1>{plan.title}</h1>
        <p>{lead}</p>
        <img className="plan-mark" width="260" height="260" src={markPath(plan)} alt="" />
      </header>
      <nav className="plan-next" aria-label="切换计划">
        <a href="/#business">全部计划</a>
        <a href={next.href}>{next.title}<span aria-hidden="true">→</span></a>
      </nav>
      <div className="plan-columns">
        <nav aria-label="计划目录">
          {sections.map((s, i) => <a key={ids[i]} href={'#' + ids[i]} aria-current={current === ids[i] ? 'location' : undefined}
            onClick={() => select(ids[i])}><span>{number(i)}</span>{s.title}</a>)}
          <a className="plan-join" href={pagePaths.join}>参与计划 <span aria-hidden="true">↗</span></a>
        </nav>
        <div>
          {sections.map((s, i) => <PlanSection key={ids[i]} section={s} id={ids[i]} />)}
          <a className="plan-action" href={pagePaths.join}>参与计划 <span aria-hidden="true">↗</span></a>
        </div>
      </div>
    </article>
  </main>;
}
