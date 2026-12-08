// Ortak hesaplama mantığını Supabase edge fonksiyonuna kopyalar (Deno '.ts' uzantılı import ister).
import { readFileSync, writeFileSync } from 'node:fs'
const head = '// OTOMATİK KOPYA: src/lib altından scripts/copy-shared.mjs ile üretilir, elle düzenlemeyin.\n'
for (const f of ['logic', 'types']) {
  const src = readFileSync(`src/lib/${f}.ts`, 'utf8').replace(/from '\.\/(\w+)'/g, "from './$1.ts'")
  writeFileSync(`supabase/functions/reminders/${f}.ts`, head + src)
}
