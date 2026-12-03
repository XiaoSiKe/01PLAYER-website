export function timeMachineHref({ eventId, category, series } = {}) {
  const query = new URLSearchParams({ page: 'time-machine' });
  if (category && category !== 'all') query.set('category', category);
  if (series) query.set('series', series);
  if (eventId) query.set('event', eventId);
  return '/?' + query.toString();
}
