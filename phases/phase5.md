# Fase 5 — Query Arguments

**Target:** membuat query `service(id)` untuk mengambil satu service berdasarkan ID, serta memahami GraphQL arguments dan variables.
**DoD:** query `service(id)` berfungsi; ID yang tidak ditemukan ditangani dengan baik.

Fase ini hanya menyentuh backend. Frontend belum diubah.

Fase ini **tidak menambah dependency**. Yang dipakai adalah `GraphQLError` dari `graphql` 17.1.0 (sudah terpasang) dan `eq` dari `drizzle-orm` 0.45.4.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 5

```text
backend/
└── src/
    └── graphql/
        ├── schema.ts       # ditambah query service(id: ID!)
        └── resolvers.ts    # ditambah helper + resolver service
```

Pembagian tugas:

- `schema.ts` — mendefinisikan argumen `id` dan tipe kembalian `Service` (nullable).
- `resolvers.ts` — memvalidasi ID, mengambil satu baris dari database, dan melempar `GraphQLError` jika tidak ditemukan.

---

## Langkah 1 — Tambahkan query `service` di schema

Buka `backend/src/graphql/schema.ts`, cari:

```ts
  type Query {
    health: Health!
    services: [Service!]!
  }
```

Lalu ganti dengan:

```ts
  type Query {
    health: Health!
    services: [Service!]!
    service(id: ID!): Service
  }
```

`id: ID!` berarti argumen `id` wajib diisi. Tipe `Service` sengaja dibuat nullable (tanpa `!`) agar saat service tidak ditemukan, field `service` bernilai `null` dan error tetap bisa dikirim di array `errors`.

---

## Langkah 2 — Tambahkan resolver `service`

Semua perubahan berikut ada di `backend/src/graphql/resolvers.ts`.

### 2a. Tambahkan import

Cari:

```ts
import { asc } from "drizzle-orm";
import { db } from "../db/client.ts";
```

Lalu ganti dengan:

```ts
import { asc, eq } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { db } from "../db/client.ts";
```

### 2b. Tambahkan helper dan fungsi `getService`

Cari:

```ts
type ServiceRow = typeof services.$inferSelect;
```

Lalu letakkan kode berikut di bawahnya:

```ts
function serviceNotFound(id: string): GraphQLError {
  return new GraphQLError(`Service with id '${id}' not found.`, {
    extensions: { code: "SERVICE_NOT_FOUND", serviceId: id },
  });
}

function parseServiceId(id: string): number | null {
  if (!/^[1-9]\d*$/.test(id)) {
    return null;
  }

  const value = Number(id);
  return Number.isSafeInteger(value) ? value : null;
}

async function getService(
  _parent: unknown,
  { id }: { id: string },
): Promise<ServiceRow> {
  const serviceId = parseServiceId(id);

  if (serviceId === null) {
    throw serviceNotFound(id);
  }

  const [service] = await db
    .select()
    .from(services)
    .where(eq(services.id, serviceId))
    .limit(1);

  if (!service) {
    throw serviceNotFound(id);
  }

  return service;
}
```

Penjelasan singkat:

- `parseServiceId` menolak ID yang bukan bilangan bulat positif (misalnya `"abc"`, `"0"`, `"-1"`) sebelum menyentuh database, sehingga ID aneh tetap menghasilkan error yang rapi.
- `eq(services.id, serviceId)` menghasilkan `WHERE id = ?` dengan parameter terikat.
- `GraphQLError` dipakai karena GraphQL Yoga menyamarkan error biasa menjadi `"Unexpected error."`; error yang di-lempar sebagai `GraphQLError` tetap tampil ke client beserta `extensions.code`.

### 2c. Daftarkan resolver di Query

Cari:

```ts
    services: () => db.select().from(services).orderBy(asc(services.id)),
```

Lalu letakkan kode berikut di bawahnya:

```ts
    service: getService,
```

Pastikan koma di akhir baris `services` tetap ada dan posisi `service: getService,` masih di dalam objek `Query`.

---

## Langkah 3 — Jalankan backend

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

Biarkan terminal ini berjalan. Semua perintah `curl` berikut dijalankan di **Terminal 2**.

---

## Langkah 4 — Cek ID yang tersedia

ID di database bisa berbeda dari contoh. Cek dengan:

```bash
sqlite3 backend/tracelab.db "select id, name from services order by id;"
```

Contoh output:

```text
11|API Gateway
12|User Service
13|Payment Service
14|Inventory Service
15|Notification Service
```

Gunakan salah satu ID dari output tersebut pada langkah berikutnya.

---

## Langkah 5 — Uji query dengan argument inline

Argument ditulis langsung di dalam query (`service(id: "11")`):

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { service(id: \"11\") { id name status createdAt } }"}'
```

Output (sesuaikan `id` dan `createdAt` dengan data Anda):

```json
{"data":{"service":{"id":"11","name":"API Gateway","status":"operational","createdAt":"2026-12-11T07:57:38.000Z"}}}
```

Field selection tetap berlaku: minta hanya `name`, maka response hanya berisi `name`.

---

## Langkah 6 — Uji ID yang tidak ditemukan

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { service(id: \"999\") { id name } }"}'
```

Output:

```json
{"errors":[{"message":"Service with id '999' not found.","locations":[{"line":1,"column":9}],"path":["service"],"extensions":{"code":"SERVICE_NOT_FOUND","serviceId":"999"}}],"data":{"service":null}}
```

Hal yang perlu dipahami:

- `data.service` bernilai `null` karena tipe `Service` nullable.
- `errors[0].message` berisi pesan yang jelas, bukan `"Unexpected error."`.
- `errors[0].extensions.code` bernilai `SERVICE_NOT_FOUND` sehingga frontend bisa membedakan "tidak ditemukan" dari error lain.

Uji juga ID yang bukan angka:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { service(id: \"abc\") { id name } }"}'
```

Output:

```json
{"errors":[{"message":"Service with id 'abc' not found.","locations":[{"line":1,"column":9}],"path":["service"],"extensions":{"code":"SERVICE_NOT_FOUND","serviceId":"abc"}}],"data":{"service":null}}
```

---

## Langkah 7 — Uji query dengan variables

Dengan variables, query ditulis sekali dengan placeholder `$id`, lalu nilainya dikirim terpisah di field `variables`:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query ServiceById($id: ID!) { service(id: $id) { id name status } }","variables":{"id":"13"}}'
```

Output (sesuaikan ID dengan data Anda):

```json
{"data":{"service":{"id":"13","name":"Payment Service","status":"degraded"}}}
```

Di GraphiQL (`http://127.0.0.1:4000/graphql`), query yang sama ditulis di panel kiri:

```graphql
query ServiceById($id: ID!) {
  service(id: $id) {
    id
    name
    status
  }
}
```

Lalu isi panel **Variables** di bawahnya:

```json
{
  "id": "13"
}
```

Perbedaan arguments dan variables:

- **Arguments** — nilai ditulis langsung di query, cocok untuk eksperimen cepat.
- **Variables** — nilai dikirim terpisah sebagai JSON, query bisa dipakai ulang untuk ID berbeda dan nilainya tidak perlu di-escape manual.

---

## Langkah 8 — Pastikan query lama tetap berfungsi

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { services { id name } }"}'
```

Output (sesuaikan ID dengan data Anda):

```json
{"data":{"services":[{"id":"11","name":"API Gateway"},{"id":"12","name":"User Service"},{"id":"13","name":"Payment Service"},{"id":"14","name":"Inventory Service"},{"id":"15","name":"Notification Service"}]}}
```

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

## Langkah 9 — Quality check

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

1. `schema.ts` mendefinisikan field `service(id: ID!): Service`; GraphQL memvalidasi bahwa argumen `id` selalu ada.
2. `resolvers.Query.service` menerima `(parent, args)`; `args.id` adalah string karena bertipe `ID`.
3. `parseServiceId` mengubah `args.id` menjadi angka yang aman atau langsung melempar error `SERVICE_NOT_FOUND`.
4. Drizzle menjalankan `select ... where id = ? limit 1` dengan parameter terikat.
5. Jika tidak ada baris, resolver melempar `GraphQLError`; Yoga menampilkannya di `errors` dan mengisi `data.service` dengan `null`.

---

## Checklist DoD

- [ ] `backend/src/graphql/schema.ts` memiliki field `service(id: ID!): Service` di `Query`.
- [ ] `backend/src/graphql/resolvers.ts` memiliki `serviceNotFound`, `parseServiceId`, `getService`, dan `service: getService`.
- [ ] Query `service(id)` dengan ID valid mengembalikan data service yang benar.
- [ ] Query dengan ID yang tidak ada mengembalikan `data.service: null` dan error `SERVICE_NOT_FOUND`.
- [ ] Query dengan ID bukan angka (`"abc"`) juga ditangani dengan error `SERVICE_NOT_FOUND`.
- [ ] Query dengan variables `$id` berjalan dan mengembalikan service yang diminta.
- [ ] Query `services` dan `health` lama tetap berfungsi.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `Cannot query field "service"` | Pastikan `schema.ts` sudah diubah dan backend sudah restart |
| `Field "service" argument "id" of type "ID!" is required` | Sertakan argumen `id`, misalnya `service(id: "11")` atau gunakan variables |
| `Unexpected error.` saat ID tidak ditemukan | Pastikan error dilempar dengan `new GraphQLError(...)`, bukan `new Error(...)` |
| `extensions.code` tidak muncul | Pastikan `extensions: { code: "SERVICE_NOT_FOUND", serviceId: id }` tidak dihapus |
| ID dari contoh mengembalikan `null` | Cek ID yang ada dengan `sqlite3 backend/tracelab.db "select id, name from services order by id;"` |
| Error TypeScript pada `getService` | Pastikan `type ServiceRow = typeof services.$inferSelect;` masih ada |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |
| Perubahan tidak terdeteksi | `node --watch` restart otomatis; kalau tidak, hentikan lalu jalankan ulang |

---

## Referensi

- GraphQL Arguments & Variables: https://graphql.org/learn/queries/#arguments
- GraphQL Variables: https://graphql.org/learn/queries/#variables
- GraphQL Errors (Spec 2026): https://spec.graphql.org/September2026/#sec-Errors
- GraphQL Yoga Error Masking & `GraphQLError`: https://the-guild.dev/graphql/yoga-server/docs/features/error-masking
- Drizzle ORM SQLite Select Filters: https://orm.drizzle.team/docs/sqlite/select#filters
- Drizzle ORM Operators (`eq`): https://orm.drizzle.team/docs/sqlite/operators
