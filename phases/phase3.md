# Fase 3 — Local Database

**Target:** menyiapkan SQLite + Drizzle ORM, membuat model `Service`, lalu menjalankan migration.
**DoD:** database `tracelab.db` dan tabel `services` tersedia; backend dapat membuka koneksi database.

Fase ini hanya menyentuh backend. Frontend belum diubah.

## Versi stabil yang dipakai (Desember 2026)

| Paket | Versi |
|---|---|
| Node.js | 24.21.0 |
| drizzle-orm | 0.45.4 |
| drizzle-kit | 0.31.11 |
| better-sqlite3 | 13.2.0 |
| @types/better-sqlite3 | 9.6.0 |

Drizzle ORM v1 masih berstatus RC/beta, jadi panduan ini memakai rilis stabil `0.45.x`.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 3

```text
backend/
├── drizzle.config.ts          # konfigurasi drizzle-kit
├── drizzle/                   # hasil generate (di-commit)
│   ├── 0000_<nama_acak>.sql
│   └── meta/
├── tracelab.db                # database lokal (tidak di-commit)
└── src/
    ├── config.ts              # ditambah path database
    └── db/
        ├── client.ts          # koneksi SQLite + Drizzle
        └── schema.ts          # model Service
```

Pembagian tugas:

- `schema.ts` — sumber kebenaran struktur tabel.
- `client.ts` — membuka file SQLite dan membungkusnya dengan Drizzle.
- `drizzle.config.ts` — memberi tahu drizzle-kit lokasi schema, migration, dan database.
- `config.ts` — satu tempat untuk konfigurasi, termasuk path database.

---

## Langkah 1 — Install dependency

```bash
npm install drizzle-orm@0.45.4 better-sqlite3@13.2.0 --workspace backend
npm install -D drizzle-kit@0.31.11 @types/better-sqlite3@9.6.0 --workspace backend
```

Output yang muncul (jumlah paket bisa berbeda):

```text
added 3 packages, and audited 61 packages in 13s
found 0 vulnerabilities

added 17 packages, and audited 78 packages in 6s
4 moderate severity vulnerabilities
```

Peringatan `4 moderate severity vulnerabilities` berasal dari dependency internal `drizzle-kit` (esbuild lama) yang hanya dipakai saat development. Cek dengan:

```bash
npm audit --omit=dev
```

Output:

```text
found 0 vulnerabilities
```

Jangan jalankan `npm audit fix --force`; perintah itu menurunkan versi `drizzle-kit`.

---

## Langkah 2 — Tambahkan path database di `backend/src/config.ts`

Cari baris:

```ts
const DEFAULT_PORT = 4000;
```

Lalu ganti dengan:

```ts
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_PORT = 4000;
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
```

Cari bagian:

```ts
  port: parsePort(process.env.PORT),
} as const;
```

Lalu ganti dengan:

```ts
  port: parsePort(process.env.PORT),
  dbFile: process.env.DATABASE_URL ?? resolve(backendRoot, "tracelab.db"),
} as const;
```

Path dibuat absolut supaya database selalu berada di `backend/tracelab.db`, walaupun perintah dijalankan dari folder berbeda.

---

## Langkah 3 — Buat model Service

Buat file baru `backend/src/db/schema.ts`:

```ts
import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const SERVICE_STATUSES = ["operational", "degraded", "down"] as const;

export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const services = sqliteTable("services", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  description: text("description").notNull(),
  status: text("status", { enum: SERVICE_STATUSES })
    .notNull()
    .default("operational"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
```

Penjelasan singkat:

- `id` — primary key auto-increment.
- `name` — wajib dan unik.
- `description` — wajib.
- `status` — hanya boleh `operational`, `degraded`, atau `down`; default `operational`.
- `createdAt` / `updatedAt` — timestamp Unix, otomatis terisi saat insert.

---

## Langkah 4 — Buat koneksi database

Buat file baru `backend/src/db/client.ts`:

```ts
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { config } from "../config.ts";
import * as schema from "./schema.ts";

const sqlite = new Database(config.dbFile);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle({ client: sqlite, schema });
```

`journal_mode = WAL` membuat baca/tulis lebih aman saat development. `foreign_keys = ON` mengaktifkan pengecekan relasi untuk fase berikutnya.

---

## Langkah 5 — Buat konfigurasi drizzle-kit

Buat file baru `backend/drizzle.config.ts`:

```ts
import { defineConfig } from "drizzle-kit";
import { config } from "./src/config.ts";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: config.dbFile,
  },
});
```

Konfigurasi ini memakai `config.ts` yang sama dengan aplikasi, sehingga path database tidak ditulis dua kali.

---

## Langkah 6 — Tambahkan script database

Di `backend/package.json`, cari:

```json
    "typecheck": "tsc -p tsconfig.json --noEmit"
```

Lalu ganti dengan:

```json
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate"
```

---

## Langkah 7 — Abaikan file database dari Git

Di `.gitignore` root, cari:

```gitignore
*.log
```

Lalu letakkan kode berikut di bawahnya:

```gitignore
*.db
*.db-shm
*.db-wal
```

File migration di `backend/drizzle/` tetap di-commit. Hanya file database lokal yang diabaikan.

---

## Langkah 8 — Generate migration

```bash
npm run db:generate --workspace backend
```

Output:

```text
> backend@0.1.0 db:generate
> drizzle-kit generate

No config path provided, using default 'drizzle.config.ts'
Reading config file '.../backend/drizzle.config.ts'
1 tables
services 6 columns 1 indexes 0 fks

[✓] Your SQL migration file ➜ drizzle/0000_<nama_acak>.sql 🚀
```

Nama file setelah `0000_` memang acak dan bisa berbeda setiap kali generate.

Buka file `backend/drizzle/0000_<nama_acak>.sql`. Isinya kurang lebih:

```sql
CREATE TABLE `services` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'operational' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `services_name_unique` ON `services` (`name`);
```

Jangan mengedit file SQL itu manual. Perubahan schema harus lewat `schema.ts`, lalu generate ulang.

Folder `backend/drizzle/meta/` berisi snapshot schema. Simpan folder `drizzle/` seluruhnya di Git.

---

## Langkah 9 — Jalankan migration

```bash
npm run db:migrate --workspace backend
```

Output:

```text
> backend@0.1.0 db:migrate
> drizzle-kit migrate

No config path provided, using default 'drizzle.config.ts'
Reading config file '.../backend/drizzle.config.ts'
[✓] migrations applied successfully!
```

Setelah ini muncul file `backend/tracelab.db`. File tersebut tidak masuk Git.

---

## Langkah 10 — Verifikasi database

Cek file database:

```bash
ls -la backend/tracelab.db
```

Output (ukuran bisa berbeda):

```text
-rw-r--r--  1 user  staff  24576 ... backend/tracelab.db
```

Cek tabel:

```bash
sqlite3 backend/tracelab.db ".tables"
```

Output:

```text
__drizzle_migrations  services
```

Cek struktur tabel:

```bash
sqlite3 backend/tracelab.db ".schema services"
```

Output:

```sql
CREATE TABLE `services` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`status` text DEFAULT 'operational' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE UNIQUE INDEX `services_name_unique` ON `services` (`name`);
```

Cek akses database dari kode backend:

```bash
node --input-type=module -e 'import { db } from "./backend/src/db/client.ts"; console.log(db.$client.prepare("select 1 as ok").get())'
```

Output:

```text
{ ok: 1 }
```

Terakhir, pastikan backend masih berjalan:

```bash
npm run dev:backend
```

Output:

```text
Backend ready at http://127.0.0.1:4000
```

Tekan `Ctrl+C` untuk berhenti.

---

## Langkah 11 — Quality check

```bash
npm run lint
npm run typecheck
npm run build
```

Output yang diharapkan: tidak ada error. Bagian akhir build terlihat seperti:

```text
> backend@0.1.0 build
> tsc -p tsconfig.json

> frontend@0.0.0 build
> tsc -b && vite build

vite v8.4.1 building client environment for production...
✓ built in ...
```

---

## Memahami alurnya

1. `schema.ts` adalah sumber kebenaran struktur tabel.
2. `drizzle-kit generate` membandingkan schema dengan snapshot terakhir, lalu menulis file SQL migration.
3. `drizzle-kit migrate` menjalankan file SQL yang belum pernah diterapkan dan mencatatnya di tabel `__drizzle_migrations`.
4. `client.ts` membuka file SQLite yang sama dan menyediakan objek `db` untuk query di fase berikutnya.
5. Perubahan schema berikutnya: ubah `schema.ts` → `npm run db:generate` → `npm run db:migrate`.

---

## Checklist DoD

- [ ] `drizzle-orm`, `drizzle-kit`, `better-sqlite3`, dan `@types/better-sqlite3` terpasang di workspace `backend`.
- [ ] `backend/src/db/schema.ts` berisi model `services`.
- [ ] `backend/src/db/client.ts` membuka koneksi database.
- [ ] `backend/drizzle.config.ts` tersedia.
- [ ] `npm run db:generate --workspace backend` menghasilkan file migration.
- [ ] `npm run db:migrate --workspace backend` menampilkan `migrations applied successfully!`.
- [ ] `sqlite3 backend/tracelab.db ".tables"` menampilkan tabel `services`.
- [ ] Pengecekan `select 1` dari `client.ts` menghasilkan `{ ok: 1 }`.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `Cannot find module 'better-sqlite3'` | Install dari root: `npm install better-sqlite3@13.2.0 --workspace backend` |
| `No config path provided` | Itu informasi normal, bukan error; drizzle-kit memakai `drizzle.config.ts` |
| `Cannot open database because the directory does not exist` | Pastikan `DATABASE_URL` menunjuk ke file, bukan folder; default sudah `backend/tracelab.db` |
| Tabel `services` tidak ada | Jalankan `npm run db:migrate --workspace backend` |
| Perubahan schema tidak terdeteksi | Jalankan `npm run db:generate --workspace backend`, lalu `npm run db:migrate --workspace backend` |
| `npm audit` melaporkan moderate | Berasal dari dependency development `drizzle-kit`; `npm audit --omit=dev` tetap `0 vulnerabilities` |
| `better-sqlite3` gagal build | Install Xcode Command Line Tools: `xcode-select --install`, lalu ulangi install |
| `database is locked` | Hentikan proses backend lain yang sedang memakai database yang sama |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |

---

## Referensi

- Drizzle ORM SQLite: https://orm.drizzle.team/docs/sqlite/get-started-sqlite
- Drizzle ORM schema SQLite: https://orm.drizzle.team/docs/sqlite/sql-schema-declaration
- Drizzle migrations: https://orm.drizzle.team/docs/sqlite/migrations
- Drizzle config file: https://orm.drizzle.team/docs/sqlite/drizzle-config-file
- better-sqlite3 API: https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md
- SQLite: https://www.sqlite.org/docs.html
