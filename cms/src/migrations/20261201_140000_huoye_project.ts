import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite';
import catalog from '../content/catalog.json';
import { addHuoyeProject } from '../content/huoye-project.mjs';

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const row = catalog.find(section => section.key === 'businesses')?.rows.find(row => 'id' in row && row.id === 'huoye');
  if (!row) throw Error('零一活页项目缺少已提交的栏目资料');
  await addHuoyeProject(payload, row, req);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content can be edited after publication. Keep it when rolling back code;
  // the release coordinator restores a paired data snapshot on failed releases.
}
