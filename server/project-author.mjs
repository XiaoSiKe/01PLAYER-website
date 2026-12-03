// Preserve the public pages of historical works that predate required account links.
export function publicAuthorId(project) {
  return typeof project.ownerId === 'string' && project.ownerId ? project.ownerId : 'project-' + project.id;
}
