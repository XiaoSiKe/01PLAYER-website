import type { MigrateUpArgs, MigrateDownArgs } from '@payloadcms/db-sqlite';
import { updateBusinessOrder } from '../content/business-order.mjs';

export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  await updateBusinessOrder(payload, req);
}

export async function down(_args: MigrateDownArgs): Promise<void> {
  // The release coordinator restores the paired snapshot when a deploy fails.
}
