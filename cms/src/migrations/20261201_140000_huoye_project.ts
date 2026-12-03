import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite';
import row from './20261201_140000_huoye_project.json';
import { addHuoyeProject } from '../content/huoye-project.mjs';

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  await addHuoyeProject(payload, row, req);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Content can be edited after publication. Keep it when rolling back code;
  // the release coordinator restores a paired data snapshot on failed releases.
}
