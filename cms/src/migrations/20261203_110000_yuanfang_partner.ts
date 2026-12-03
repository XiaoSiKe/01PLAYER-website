import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite';
import row from './20261203_110000_yuanfang_partner.json';
import { addYuanfangPartner } from '../content/yuanfang-partner.mjs';

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  await addYuanfangPartner(payload, row, req);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // Keep subsequent operator edits. Failed releases restore the paired data snapshot.
}
