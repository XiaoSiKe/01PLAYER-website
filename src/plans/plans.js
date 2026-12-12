import { pagePaths } from '../data/page-paths.js';

export const plans = [
  {
    id: 'rebirth', title: '重生计划', english: 'Rebirth', code: 'A',
    subtitle: '把注意力收回来，重新为自己安排生活。',
    options: ['初升', '原标', '破茧', '新芽', '五日', '归心', '双向', '回旋', '五叶', '复始'],
    choice: 2, markRevision: 'original',
  },
  {
    id: 'wallbreakers', title: 'AI 破壁者计划', english: 'AI Wallbreakers', code: 'B',
    subtitle: '只有你，是你自己的「破壁者」！',
    options: ['越界', '裂隙', '穿墙', '出格', '破浪', '断面', '劈山', '错层', '凿光', '突围'],
    choice: 2,
  },
  {
    id: 'creators', title: '创造者计划', english: 'Creators', code: 'C',
    subtitle: '做出作品，找到愿意付费的用户。',
    options: ['成形', '原型', '拼构', '灵光', '迭代', '折角', '合页', '积木', '开盒', '榫合'],
    choice: 6, firstRoundChoice: 1, markRevision: '6',
  },
].map(plan => ({ ...plan, href: pagePaths[plan.id] }));

export const markStorageKey = plan => '01player-plan-r2-' + plan.id + (plan.markRevision ? '-' + plan.markRevision : '');

export function selectedMark(plan) {
  let number = plan.choice;
  if (import.meta.env?.DEV) {
    try {
      const pick = Number(localStorage.getItem(markStorageKey(plan)));
      if (Number.isInteger(pick) && pick > 0 && pick <= plan.options.length) number = pick;
    } catch { /* Local previews also work without storage. */ }
  }
  return number;
}
export const markPath = (plan, number = selectedMark(plan)) => '/images/plans/' + plan.code + number + '.svg';
export const carouselPlans = plans.map(plan => ({
  ...plan, src: markPath(plan), alt: plan.title, cutout: true, imageScale: 1,
}));
