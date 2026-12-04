export function projectCover(project) {
  // Older projects may only have the original image.
  return project.bannerUrl || project.imageUrl;
}
