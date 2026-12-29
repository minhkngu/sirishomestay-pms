import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

/**
 * globalSetup của Vitest: chạy migration một lần cho cả lượt, ghi bản chụp ra tệp tạm để mọi tệp test nạp lại.
 * Mỗi tệp test là một môi trường riêng, nên nhớ trong biến thì tệp nào cũng phải chạy lại toàn bộ migration.
 */
export default async function setup() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'siris-test-db-'))
  const file = path.join(dir, 'pgdata.tar')
  const client = new PGlite()
  await migrate(drizzle(client), { migrationsFolder: path.resolve(process.cwd(), 'drizzle') })
  const dump = await client.dumpDataDir('none')
  await client.close()
  await writeFile(file, Buffer.from(await dump.arrayBuffer()))
  process.env.TEST_DB_SNAPSHOT = file
  return () => rm(dir, { recursive: true, force: true })
}
