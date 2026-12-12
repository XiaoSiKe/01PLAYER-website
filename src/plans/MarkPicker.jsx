import { useEffect, useState } from 'react';
import { plans, selectedMark, markPath, markStorageKey } from './plans';
import './plans.css';

const firstRound = [1, 2, 3, 4, 5];

export default function MarkPicker() {
  const [choices, setChoices] = useState(() => plans.map(selectedMark));
  const [dark, setDark] = useState(false);
  const [saved, setSaved] = useState(true);
  useEffect(() => { document.title = '计划图标选稿 · 第二轮｜零一玩家'; }, []);
  function pick(plan, i, num) {
    setChoices(old => old.map((value, index) => index === i ? num : value));
    try { localStorage.setItem(markStorageKey(plan), String(num)); }
    catch { setSaved(false); }
  }
  return <main className="mark-picker" data-dark={dark}>
    <div className="plan-wrap">
      <header><h1>计划图标选稿</h1>
        <button type="button" onClick={() => setDark(!dark)}>{dark ? '切换白底' : '切换黑底'}</button>
      </header>
      <p>第二轮 · 每组第一款为当前入选稿。{saved ? '点选后可在本机预览。' : '浏览器不允许保存，选择仅在本页可见。'}</p>
      {plans.map((plan, i) => {
        const firstPick = plan.firstRoundChoice ?? plan.choice;
        const previous = firstRound.filter(num => num !== firstPick);
        const shortlist = [firstPick, ...plan.options.map((_, j) => j + 1).slice(firstRound.length)];
        const current = [plan.choice, ...shortlist.filter(num => num !== plan.choice)];
        const option = num => <button key={num} aria-pressed={choices[i] === num} onClick={() => pick(plan, i, num)}>
          {num === plan.choice && <small>入选</small>}
          <img src={markPath(plan, num)} width="160" height="160" alt="" />
          <span>{plan.code}{num} <b>{plan.options[num - 1]}</b></span>
        </button>;
        return <section key={plan.id}>
          <header><h2>{plan.title}</h2><a href={plan.href}>预览详情 ↗</a></header>
          <div className="mark-options" role="group" aria-label={plan.title}>{current.map(option)}</div>
          <details open={previous.includes(choices[i])}>
            <summary>上轮其余 4 款</summary>
            <div className="mark-options">{previous.map(option)}</div>
          </details>
        </section>;
      })}
      <footer><output>{plans.map((p,i) => p.code + choices[i]).join('  /  ')}</output>
        <a href="/#business">在首页预览 ↗</a></footer>
    </div>
  </main>;
}
