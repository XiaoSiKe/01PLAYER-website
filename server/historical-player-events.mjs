import { historicalTimeMachineAlbums, matchingArchiveEvents } from '../src/time-machine/photos.js';
import { eventCategories } from './event-categories.mjs';

// Dates and descriptions are from the community activity records. Photo IDs and
// covers come from the original albums, including their existing gallery URLs.
const details = {
  'history:kaiwu': { date: '2026.11.07 — 11.08', description: '零一玩家参与协办开物·福州高校黑客松。相册收录比赛现场、社长零一扬的演讲和社区合照。' },
  'history:research-review': { date: '2026.10.17', location: '福建理工大学南教101', description: '本期围绕「论文是 AI 写的，科研是谁做的？」讨论研究者的判断、贡献和署名。' },
  'history:campus-club-fair': { date: '2026.10.11', location: '福州大学', description: '零一玩家在福州大学社团巡礼摆摊纳新。相册记录了展位交流、饮品制作和当天的合影。' },
  'history:business-review': { date: '2026.10.05', location: '福州大学建筑学院320教室', description: '第一期锐评会从调水机等项目出发，讨论「到底谁会用？谁会掏钱？」。' },
  'history:first-team-dinner': { date: '2026.09', description: '零一玩家成立后的第一次聚餐。大家围坐在一起，留下了这张合影。' },
  'history:first-ai-salon': { date: '2026.09.18', location: '福州大学', description: '在福州大学的这场 AI 沙龙，大家从自己的专业和选择聊起，一起讨论「AI 时代，除了成为好学生，我们还能成为谁？」' },
};

export function backfillHistoricalEvents(existing) {
  const events = [...existing];
  for (const [archiveId, detail] of Object.entries(details)) {
    const album = historicalTimeMachineAlbums.find(item => item.eventId === archiveId);
    if (!album) continue;
    const matches = matchingArchiveEvents(album, events);
    if (matches.length) {
      // Keep previous IDs, drafts, and editorial decisions, including an archived event.
      if (matches.length === 1 && matches[0].id !== album.playerEventId && !matches[0].historicalEventId) {
        events[events.indexOf(matches[0])] = { ...matches[0], historicalEventId: archiveId };
      }
      continue;
    }
    const team = album.category === 'team-building';
    events.push({
      id: album.playerEventId, name: album.name, type: team ? '团建' : eventCategories[album.category],
      category: team ? 'activity' : album.category, series: album.series || '', ...detail,
      coverUrl: album.photos[0].fullImage || album.photos[0].image, rules: [], formFields: [],
      status: 'ended', submissionsOpen: false, example: false, publicationStatus: 'published', managedBy: 'archive',
    });
  }
  return events.length === existing.length && events.every((event, i) => event === existing[i]) ? existing : events;
}
