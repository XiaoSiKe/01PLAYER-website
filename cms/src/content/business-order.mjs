function orderedRows(rows) {
  const next = [...rows];
  const quick = next.findIndex(row => row.id === 'ezcut');
  if (quick > 0) next.unshift(...next.splice(quick, 1));

  const leaf = next.findIndex(row => row.id === 'huoye');
  const atlas = next.findIndex(row => row.id === 'architecture-atlas');
  if (leaf >= 0 && atlas >= 0 && leaf !== atlas - 1) {
    const [project] = next.splice(leaf, 1);
    next.splice(leaf < atlas ? atlas - 1 : atlas, 0, project);
  }

  return next.every((row, index) => row === rows[index]) ? rows : next;
}

export async function updateBusinessOrder(payload, req) {
  const query = { collection: 'sections', where: { sectionKey: { equals: 'businesses' } },
    limit: 1, depth: 0, overrideAccess: true, req };
  const published = (await payload.find({ ...query, draft: false })).docs[0];
  if (!published) return;
  const latest = (await payload.find({ ...query, draft: true })).docs[0];
  const rows = orderedRows(published.rows);
  const publishChanged = rows !== published.rows;
  if (publishChanged) {
    await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
      data: { rows, _status: 'published' } });
  }
  if (latest?._status === 'draft') {
    const draftRows = orderedRows(latest.rows);
    // Publishing replaces the latest version, so restore any saved draft.
    if (publishChanged || draftRows !== latest.rows) {
      await payload.update({ collection: 'sections', id: published.id, overrideAccess: true, req,
        draft: true, data: { rows: draftRows, _status: 'draft' } });
    }
  }
}
