# Fase 4 — Service Query

**Target:** menambahkan data service contoh, lalu membuat query `services` yang membaca data dari SQLite.
**DoD:** query `services` mengembalikan data dari database; response hanya berisi field yang diminta.

Fase ini hanya menyentuh backend. Frontend belum diubah.

Fase ini **tidak menambah dependency**. Versi tetap mengikuti Fase 2–3: `drizzle-orm` 0.45.4, `drizzle-kit` 0.31.11, `graphql-yoga` 6.x, dan `graphql` 17.1.0.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 4

```text
backend/
├── package.json                       # ditambah script db:seed
└── src/
    ├── db/
    │   └── seed.ts                    # data service contoh (baru)
    └── graphql/
        ├── schema.ts                  # ditambah tipe Service + query services
        └── resolvers.ts               # ditambah resolver services
```

Pembagian tugas:

- `seed.ts` — mengisi data contoh secara idempotent (aman dijalankan berulang).
- `schema.ts` — mendefinisikan tipe `Service` dan field `services`.
- `resolvers.ts` — mengambil data dari database, lalu mengubah `Date` menjadi string ISO.

---

## Langkah 1 — Tambahkan script seed

Di `backend/package.json`, cari:

```json
    "db:migrate": "drizzle-kit migrate"
```

Lalu ganti dengan:

```json
    "db:migrate": "drizzle-kit migrate",
    "db:seed": "node src/db/seed.ts"
```

Jangan lupa koma di akhir baris `db:migrate`.

---

## Langkah 2 — Buat file seed

Buat file baru `backend/src/db/seed.ts`:

```ts
import { db } from "./client.ts";
import { services } from "./schema.ts";

const sampleServices: (typeof services.$inferInsert)[] = [
  {
    name: "API Gateway",
    description: "Titik masuk utama untuk seluruh request klien.",
    status: "operational",
  },
  {
    name: "User Service",
    description: "Mengelola autentikasi dan profil pengguna.",
    status: "operational",
  },
  {
    name: "Payment Service",
    description: "Memproses pembayaran dan refund.",
    status: "degraded",
  },
  {
    name: "Inventory Service",
    description: "Menyimpan stok dan ketersediaan produk.",
    status: "operational",
  },
  {
    name: "Notification Service",
    description: "Mengirim email dan notifikasi push.",
    status: "down",
  },
];

const inserted = await db
  .insert(services)
  .values(sampleServices)
  .onConflictDoNothing({ target: services.name })
  .returning({ id: services.id });

console.log(`Seed selesai: ${inserted.length} service baru ditambahkan.`);
```

`onConflictDoNothing({ target: services.name })` membuat seed aman dijalankan berulang: service dengan nama yang sama tidak dimasukkan dua kali.

---

## Langkah 3 — Jalankan seed

```bash
npm run db:seed --workspace backend
```

Output pertama:

```text
> backend@0.1.0 db:seed
> node src/db/seed.ts

Seed selesai: 5 service baru ditambahkan.
```

Jalankan sekali lagi untuk memastikan idempotent:

```bash
npm run db:seed --workspace backend
```

Output:

```text
Seed selesai: 0 service baru ditambahkan.
```

Cek isi database:

```bash
sqlite3 backend/tracelab.db "select id, name, status from services order by id;"
```

Output:

```text
1|API Gateway|operational
2|User Service|operational
3|Payment Service|degraded
4|Inventory Service|operational
5|Notification Service|down
```

---

## Langkah 4 — Tambahkan tipe Service di schema

Buka `backend/src/graphql/schema.ts`, cari:

```ts
  type Query {
    health: Health!
  }
```

Lalu ganti dengan:

```ts
  enum ServiceStatus {
    operational
    degraded
    down
  }

  type Service {
    id: ID!
    name: String!
    description: String!
    status: ServiceStatus!
    createdAt: String!
    updatedAt: String!
  }

  type Query {
    health: Health!
    services: [Service!]!
  }
```

`[Service!]!` berarti hasilnya selalu berupa list (bukan null), dan setiap item selalu ada. Nilai enum ditulis lowercase agar sama persis dengan nilai yang disimpan Drizzle.

---

## Langkah 5 — Tambahkan resolver services

### 5a. Tambahkan import dan tipe baris database

Di `backend/src/graphql/resolvers.ts`, cari:

```ts
import { getHealth } from "../health.ts";
```

Lalu ganti dengan:

```ts
import { asc } from "drizzle-orm";
import { db } from "../db/client.ts";
import { services } from "../db/schema.ts";
import { getHealth } from "../health.ts";

type ServiceRow = typeof services.$inferSelect;
```

### 5b. Tambahkan query services

Masih di file yang sama, cari:

```ts
    health: getHealth,
```

Lalu ganti dengan:

```ts
    health: getHealth,
    services: () => db.select().from(services).orderBy(asc(services.id)),
```

### 5c. Tambahkan resolver untuk createdAt dan updatedAt

Cari:

```ts
    services: () => db.select().from(services).orderBy(asc(services.id)),
  },
};
```

Lalu ganti dengan:

```ts
    services: () => db.select().from(services).orderBy(asc(services.id)),
  },
  Service: {
    createdAt: (service: ServiceRow) => service.createdAt.toISOString(),
    updatedAt: (service: ServiceRow) => service.updatedAt.toISOString(),
  },
};
```

Drizzle mengembalikan kolom timestamp sebagai `Date`, sedangkan schema GraphQL memakai `String!`. Karena itu kedua field tersebut diubah ke ISO string.

---

## Langkah 6 — Jalankan dan uji query

**Terminal 1**, dari root project:

```bash
npm run dev:backend
```

Output:

```text
> tracelab@0.1.0 dev:backend
> npm run dev --workspace backend

> backend@0.1.0 dev
> node --watch src/index.ts

Backend ready at http://127.0.0.1:4000
```

**Terminal 2**, ambil daftar service:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { services { id name status } }"}'
```

Output:

```json
{"data":{"services":[{"id":"1","name":"API Gateway","status":"operational"},{"id":"2","name":"User Service","status":"operational"},{"id":"3","name":"Payment Service","status":"degraded"},{"id":"4","name":"Inventory Service","status":"operational"},{"id":"5","name":"Notification Service","status":"down"}]}}
```

Uji field selection — minta hanya `name`, maka response hanya berisi `name`:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { services { name } }"}'
```

Output:

```json
{"data":{"services":[{"name":"API Gateway"},{"name":"User Service"},{"name":"Payment Service"},{"name":"Inventory Service"},{"name":"Notification Service"}]}}
```

Uji field timestamp:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { services { id createdAt } }"}'
```

Output (tanggal mengikuti waktu seed):

```json
{"data":{"services":[{"id":"1","createdAt":"2026-12-10T03:33:15.000Z"},{"id":"2","createdAt":"2026-12-10T03:33:15.000Z"},{"id":"3","createdAt":"2026-12-10T03:33:15.000Z"},{"id":"4","createdAt":"2026-12-10T03:33:15.000Z"},{"id":"5","createdAt":"2026-12-10T03:33:15.000Z"}]}}
```

Pastikan query `health` lama masih berjalan:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { health { status service } }"}'
```

Output:

```json
{"data":{"health":{"status":"ok","service":"tracelab-backend"}}}
```

Tekan `Ctrl+C` di Terminal 1 untuk berhenti.

---

## Langkah 7 — Quality check

Dari root project:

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

1. `schema.ts` mendefinisikan kontrak `Service` dan field `services`.
2. `resolvers.Query.services` menjalankan `select` Drizzle ke tabel `services`, diurutkan berdasarkan `id`.
3. GraphQL hanya mengembalikan field yang diminta client; field yang tidak diminta tidak ikut dihitung/dikirim.
4. `resolvers.Service.createdAt` dan `updatedAt` mengubah `Date` dari database menjadi string ISO.
5. `seed.ts` mengisi data contoh dan tidak membuat duplikat karena `name` bersifat unik.

---

## Checklist DoD

- [ ] Script `db:seed` tersedia di `backend/package.json`.
- [ ] File `backend/src/db/seed.ts` berisi 5 service contoh.
- [ ] `npm run db:seed --workspace backend` menampilkan `Seed selesai: 5 service baru ditambahkan.`
- [ ] Seed kedua kali menampilkan `0 service baru ditambahkan`.
- [ ] `backend/src/graphql/schema.ts` berisi tipe `Service`, enum `ServiceStatus`, dan field `services`.
- [ ] `backend/src/graphql/resolvers.ts` mengambil data dari database.
- [ ] Query `services` mengembalikan 5 service dari database.
- [ ] Query `services { name }` hanya mengembalikan field `name`.
- [ ] Query `health` lama tetap berfungsi.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `SqliteError: no such table: services` | Jalankan `npm run db:migrate --workspace backend` |
| `Cannot query field "services"` | Pastikan `schema.ts` sudah diubah dan backend sudah restart |
| `services` mengembalikan `[]` | Jalankan `npm run db:seed --workspace backend` |
| Seed selalu menambah data | Pastikan `onConflictDoNothing({ target: services.name })` tidak dihapus |
| `createdAt` error saat di-query | Pastikan kolom memakai `mode: "timestamp"` di `schema.ts` dan resolver mengubahnya dengan `.toISOString()` |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |
| Perubahan tidak terdeteksi | `node --watch` restart otomatis; kalau tidak, hentikan lalu jalankan ulang |

---

## Referensi

- Drizzle ORM Select: https://orm.drizzle.team/docs/sqlite/select
- Drizzle ORM Insert & conflict handling: https://orm.drizzle.team/docs/sqlite/insert
- GraphQL Yoga Quick Start: https://the-guild.dev/graphql/yoga-server/docs
- GraphQL Yoga Schema: https://the-guild.dev/graphql/yoga-server/docs/features/schema
- GraphQL Execution: https://graphql.org/learn/execution/
- GraphQL Enums: https://graphql.org/learn/schema/#enumeration-types
