import archive from './business-archive.json' with { type: 'json' };

// Frozen 2026-12-12 snapshot of the seven former homepage projects.
// Roster profiles are attribution only. A display name is never a login credential.
export function importBusinessProjects(state) {
  if (state.businessArchiveImported) return;
  const existing = state.projects;
  const additions = archive.filter(row => !existing.some(p => p.id === row.id ||
    (p.name === row.name && p.demoUrl?.replace(/\/$/, '') === row.demoUrl.replace(/\/$/, ''))));
  state.projects = existing.concat(additions.map(row => {
    const author = row.team.map(member => member.name).join('、');
    return {
      ...row, author, ownerId: null, eventId: null, externalSource: '', example: false,
      description: row.summary + '\n\n项目团队：' + author + (row.id === 'business-smartbot' ? '\n\n零一玩家｜福理工分社' : ''),
      showcaseImages: [], recruitment: null, status: 'approved', reviewNote: '',
      createdAt: '2026-12-12T00:00:00+08:00',
    };
  }));
  state.businessArchiveImported = true;
}
