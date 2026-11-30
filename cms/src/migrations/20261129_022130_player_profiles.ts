import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`staff\` ADD \`profile_name\` text;`)
  await db.run(sql`ALTER TABLE \`staff\` ADD \`profile_university\` text;`)
  await db.run(sql`ALTER TABLE \`staff\` ADD \`profile_public_contact\` text;`)
  await db.run(sql`ALTER TABLE \`staff\` ADD \`profile_avatar\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`staff\` DROP COLUMN \`profile_name\`;`)
  await db.run(sql`ALTER TABLE \`staff\` DROP COLUMN \`profile_university\`;`)
  await db.run(sql`ALTER TABLE \`staff\` DROP COLUMN \`profile_public_contact\`;`)
  await db.run(sql`ALTER TABLE \`staff\` DROP COLUMN \`profile_avatar\`;`)
}
