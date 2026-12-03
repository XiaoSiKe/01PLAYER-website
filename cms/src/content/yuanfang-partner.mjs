// Append once to the published roster and retain any independently saved draft.
export async function addYuanfangPartner(payload, row, req) {
  const query = { collection: 'sections', where: { sectionKey: { equals: 'partners' } },
    limit: 1, depth: 0, overrideAccess: true, req };
  const published = (await payload.find({ ...query, draft: false })).docs[0];
  if (!published) return; // New installations seed the complete catalog on init.
  const latest = (await payload.find({ ...query, draft: true })).docs[0];
  const add = rows => rows.some(item => item.id === row.id) ? rows : [...rows, row];
  const rows = add(published.rows);
  const changed = rows !== published.rows;
  if (changed) {
    await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
      data: { rows, _status: 'published' } });
  }
  if (latest?._status === 'draft') {
    const draftRows = add(latest.rows);
    if (changed || draftRows !== latest.rows) {
      await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
        draft: true, data: { rows: draftRows, _status: 'draft' } });
    }
  }
}
