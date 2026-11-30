import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`staff\` ADD \`community_user_id\` text;`)
  await db.run(sql`CREATE UNIQUE INDEX \`staff_community_user_id_idx\` ON \`staff\` (\`community_user_id\`);`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP INDEX \`staff_community_user_id_idx\`;`)
  await db.run(sql`ALTER TABLE \`staff\` DROP COLUMN \`community_user_id\`;`)
}
