export function visibleGuideGroups(groups) {
  return groups.filter(group => !(group.chapters.length === 1 && group.chapters[0].id === 'overview'))
    .map(group => ({ ...group, chapters: group.chapters.filter(article => article.id !== 'overview') }));
}

export function guideCollections(groups) {
  const sections = [];
  for (const group of groups) {
    const title = group.collection?.trim() || '';
    const previous = sections[sections.length - 1];
    if (previous?.title === title) previous.groups.push(group);
    else sections.push({ id: 'collection-' + group.id, title, groups: [group] });
  }
  return sections;
}

export function guideFolderTree(groups) {
  return guideCollections(groups).flatMap(section => section.title
    ? [{ id: section.id, title: section.title, chapters: [], folders: section.groups }]
    : section.groups);
}
