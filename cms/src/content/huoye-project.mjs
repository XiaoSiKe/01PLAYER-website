// A one-time content upgrade keeps operator edits and unpublished drafts intact.
export async function addHuoyeProject(payload, row, req) {
  const query = { collection: 'sections', where: { sectionKey: { equals: 'businesses' } },
    limit: 1, depth: 0, overrideAccess: true, req };
  const published = (await payload.find({ ...query, draft: false })).docs[0];
  if (!published) return; // A new installation seeds the complete catalog on init.
  const latest = (await payload.find({ ...query, draft: true })).docs[0];
  const add = rows => rows.some(item => item.id === row.id) ? rows : [row, ...rows];
  const hasDraft = latest?._status === 'draft';
  const rows = add(published.rows);
  if (rows !== published.rows) {
    await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
      data: { rows, _status: 'published' } });
  }
  if (hasDraft) {
    await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
      draft: true, data: { rows: add(latest.rows), _status: 'draft' } });
  }
}
