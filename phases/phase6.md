# Fase 6 — Create Service

**Target:** membuat input type `CreateServiceInput` dan mutation `createService` beserta validasi input.
**DoD:** service dapat dibuat melalui GraphQL; input tidak valid ditolak.

Fase ini hanya menyentuh backend. Frontend, schema database, dan migration tidak berubah.

Tidak ada dependency baru. Yang dipakai tetap `graphql` 17.1.0, `graphql-yoga` 6.1.1, dan `drizzle-orm` 0.45.4.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 6

```text
backend/
└── src/
    └── graphql/
        ├── schema.ts       # ditambah input CreateServiceInput + tipe Mutation
        └── resolvers.ts    # ditambah validasi + resolver createService
```

Pembagian tugas:

- `schema.ts` — mendefinisikan bentuk input, field wajib, default status, dan kontrak mutation.
- `resolvers.ts` — menormalkan input, memvalidasi aturan bisnis, menyimpan ke database, dan mengubah error unik SQLite menjadi `GraphQLError`.

---

## Langkah 1 — Tambahkan input dan mutation di schema

Buka `backend/src/graphql/schema.ts`, cari:

```ts
  type Query {
    health: Health!
    services: [Service!]!
    service(id: ID!): Service
  }
```

Lalu ganti dengan:

```ts
  input CreateServiceInput {
    name: String!
    description: String!
    status: ServiceStatus = operational
  }

  type Query {
    health: Health!
    services: [Service!]!
    service(id: ID!): Service
  }

  type Mutation {
    createService(input: CreateServiceInput!): Service!
  }
```

Penjelasan singkat:

- `input` dipakai untuk data yang masuk ke server; `type` dipakai untuk data yang keluar.
- `name` dan `description` wajib diisi. `status` opsional dan otomatis bernilai `operational` jika tidak dikirim.
- `ServiceStatus` membuat GraphQL menolak status di luar `operational`, `degraded`, dan `down` sebelum resolver berjalan.
- Tipe kembalian `Service!` berarti mutation selalu mengembalikan service yang berhasil dibuat.

---

## Langkah 2 — Tambahkan import di resolvers

Buka `backend/src/graphql/resolvers.ts`, cari:

```ts
import { services } from "../db/schema.ts";
```

Lalu ganti dengan:

```ts
import {
  services,
  type ServiceStatus,
} from "../db/schema.ts";
```

---

## Langkah 3 — Tambahkan validasi dan resolver createService

Masih di `backend/src/graphql/resolvers.ts`, cari:

```ts
type ServiceRow = typeof services.$inferSelect;
```

Lalu letakkan kode berikut tepat di bawahnya:

```ts
type CreateServiceInput = {
  name: string;
  description: string;
  status: ServiceStatus;
};

const NAME_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 500;

function validationError(field: string, message: string): GraphQLError {
  return new GraphQLError(message, {
    extensions: { code: "BAD_USER_INPUT", field },
  });
}

function validateCreateServiceInput(
  input: CreateServiceInput,
): CreateServiceInput {
  const name = input.name.trim();
  const description = input.description.trim();

  if (name.length === 0) {
    throw validationError("name", "Name is required.");
  }

  if (name.length > NAME_MAX_LENGTH) {
    throw validationError(
      "name",
      `Name must be at most ${NAME_MAX_LENGTH} characters.`,
    );
  }

  if (description.length === 0) {
    throw validationError("description", "Description is required.");
  }

  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw validationError(
      "description",
      `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`,
    );
  }

  return { name, description, status: input.status };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as { code?: unknown; cause?: unknown };

  if (candidate.code === "SQLITE_CONSTRAINT_UNIQUE") {
    return true;
  }

  return isUniqueConstraintError(candidate.cause);
}

async function createService(
  _parent: unknown,
  { input }: { input: CreateServiceInput },
): Promise<ServiceRow> {
  const service = validateCreateServiceInput(input);

  try {
    const [created] = await db
      .insert(services)
      .values(service)
      .returning();

    if (!created) {
      throw new Error("Service insert did not return a row.");
    }

    return created;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new GraphQLError(
        `Service with name '${service.name}' already exists.`,
        {
          extensions: {
            code: "SERVICE_NAME_TAKEN",
            field: "name",
            name: service.name,
          },
        },
      );
    }

    throw error;
  }
}
```

Penjelasan singkat:

- `validateCreateServiceInput` melakukan `trim` pada `name` dan `description`, menolak teks kosong, lalu membatasi panjang `name` 100 karakter dan `description` 500 karakter.
- Pelanggaran validasi dilempar sebagai `GraphQLError` dengan `extensions.code: "BAD_USER_INPUT"` dan `extensions.field` agar client tahu field yang salah.
- Nama yang sudah ada tidak dicek dengan `select` terlebih dahulu; insert langsung dijalankan dan constraint `UNIQUE` SQLite yang menolaknya. Error `SQLITE_CONSTRAINT_UNIQUE` (termasuk yang dibungkus Drizzle di properti `cause`) diubah menjadi `GraphQLError` dengan `extensions.code: "SERVICE_NAME_TAKEN"`.

---

## Langkah 4 — Daftarkan resolver di Mutation

Cari bagian:

```ts
  Service: {
    createdAt: (service: ServiceRow) => service.createdAt.toISOString(),
    updatedAt: (service: ServiceRow) => service.updatedAt.toISOString(),
  },
```

Lalu letakkan kode berikut di atasnya:

```ts
  Mutation: {
    createService,
  },
```

Pastikan posisinya berada di dalam objek `resolvers`, sesudah blok `Query`, dan setiap blok dipisahkan koma.

---

## Langkah 5 — Jalankan backend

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

## Langkah 6 — Uji createService dengan input valid

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"Billing Service\", description: \"Menangani tagihan\", status: degraded }) { id name description status createdAt updatedAt } }"}'
```

Output (sesuaikan `id` dan timestamp dengan data Anda):

```json
{"data":{"createService":{"id":"6","name":"Billing Service","description":"Menangani tagihan","status":"degraded","createdAt":"2026-12-21T09:12:30.000Z","updatedAt":"2026-12-21T09:12:30.000Z"}}}
```

Uji juga default status dan `trim`:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"  Search Service  \", description: \"  Pencarian  \" }) { id name description status } }"}'
```

Output:

```json
{"data":{"createService":{"id":"7","name":"Search Service","description":"Pencarian","status":"operational"}}}
```

Spasi di awal/akhir `name` dan `description` dibuang, dan `status` otomatis `operational`.

Pastikan data tersimpan:

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { services { id name status } }"}'
```

Output akan berisi service lama ditambah `Billing Service` dan `Search Service`.

---

## Langkah 7 — Uji input tidak valid

### 7a. Nama kosong

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"   \", description: \"Valid\" }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Name is required.","locations":[{"line":1,"column":12}],"path":["createService"],"extensions":{"code":"BAD_USER_INPUT","field":"name"}}],"data":null}
```

Posisi `locations` bisa berbeda mengikuti teks query. Yang penting `data.createService` bernilai `null` dan `extensions.code` adalah `BAD_USER_INPUT` dengan `field: "name"`.

### 7b. Nama sudah dipakai

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"API Gateway\", description: \"Duplicate\" }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Service with name 'API Gateway' already exists.","locations":[{"line":1,"column":12}],"path":["createService"],"extensions":{"code":"SERVICE_NAME_TAKEN","field":"name","name":"API Gateway"}}],"data":null}
```

### 7c. Status di luar enum

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"X\", description: \"Valid\", status: unknown }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Value \"unknown\" does not exist in \"ServiceStatus\" enum.","locations":[{"line":1,"column":76}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}
```

Error ini berasal dari validasi schema GraphQL, jadi resolver tidak dijalankan dan tidak ada data yang ditulis.

### 7d. Field wajib tidak dikirim

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { createService(input: { name: \"Y\" }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Expected value of type \"CreateServiceInput\" to include required field \"description\", found: { name: \"Y\" }.","locations":[{"line":1,"column":33}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}
```

Tekan `Ctrl+C` di Terminal 1 untuk berhenti.

---

## Langkah 8 — Quality check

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

1. Schema mendefinisikan `CreateServiceInput` dan `Mutation.createService`; GraphQL menolak field wajib yang hilang dan nilai enum yang salah sebelum resolver berjalan.
2. Resolver menerima `args.input`, lalu `validateCreateServiceInput` melakukan `trim` dan mengecek panjang serta isi `name`/`description`.
3. Input yang valid diteruskan ke `db.insert(services).values(service).returning()` sehingga GraphQL menerima baris yang benar-benar tersimpan, termasuk `id`, `createdAt`, dan `updatedAt`.
4. Jika `name` sudah ada, constraint `UNIQUE` SQLite gagal; `isUniqueConstraintError` mengenali kodenya dan resolver melempar `GraphQLError` `SERVICE_NAME_TAKEN`.
5. `GraphQLError` dipakai agar pesan error tidak disamarkan Yoga menjadi `"Unexpected error."`.

---

## Checklist DoD

- [ ] `backend/src/graphql/schema.ts` memiliki `input CreateServiceInput` dan `type Mutation` dengan `createService(input: CreateServiceInput!): Service!`.
- [ ] `backend/src/graphql/resolvers.ts` memiliki `validationError`, `validateCreateServiceInput`, `isUniqueConstraintError`, `createService`, dan `Mutation: { createService }`.
- [ ] Mutation `createService` dengan input valid mengembalikan service baru beserta `id`, `status`, `createdAt`, dan `updatedAt`.
- [ ] `status` yang tidak dikirim otomatis menjadi `operational`.
- [ ] `name` dan `description` di-`trim` sebelum disimpan.
- [ ] `name` atau `description` kosong ditolak dengan `BAD_USER_INPUT` dan `field` yang sesuai.
- [ ] `name` lebih dari 100 karakter atau `description` lebih dari 500 karakter ditolak dengan `BAD_USER_INPUT`.
- [ ] Nama service duplikat ditolak dengan `SERVICE_NAME_TAKEN`.
- [ ] Status di luar enum atau field wajib yang hilang ditolak GraphQL dengan `GRAPHQL_VALIDATION_FAILED`.
- [ ] Query `services`, `service(id)`, dan `health` lama tetap berfungsi.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `Cannot query field "createService" on type "Mutation"` | Pastikan `schema.ts` sudah diubah dan backend sudah restart |
| `Field "createService" argument "input" of type "CreateServiceInput!" is required` | Kirim argumen `input`, misalnya `createService(input: { name: "...", description: "..." })` |
| `Unexpected error.` saat nama duplikat | Pastikan `isUniqueConstraintError` dan `throw new GraphQLError(...)` tidak dihapus |
| Duplikat tidak terdeteksi dan malah membuat baris baru | Pastikan kolom `name` di `schema.ts` database masih `.unique()` dan database memakai tabel `services` hasil migration |
| `BAD_USER_INPUT` tidak muncul | Pastikan validasi melempar `new GraphQLError(...)`, bukan `new Error(...)` |
| `GRAPHQL_VALIDATION_FAILED` muncul tanpa field `data` | Itu normal: error validasi schema terjadi sebelum resolver berjalan; error dari resolver seperti `BAD_USER_INPUT` menghasilkan `data: null` |
| `SERVICE_NAME_TAKEN` muncul saat ingin mencoba sukses | Gunakan nama yang belum ada di database, misalnya `Billing Service` atau `Search Service` |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |
| Perubahan tidak terdeteksi | `node --watch` restart otomatis; kalau tidak, hentikan lalu jalankan ulang |

---

## Referensi

- GraphQL Input Object types: https://graphql.org/learn/schema/#input-object-types
- GraphQL Mutations: https://graphql.org/learn/mutations/
- GraphQL Validation: https://graphql.org/learn/validation/
- GraphQL Yoga Error Masking & `GraphQLError`: https://the-guild.dev/graphql/yoga-server/docs/features/error-masking
- Drizzle ORM SQLite Insert & `returning`: https://orm.drizzle.team/docs/sqlite/insert
- SQLite Result Codes (`SQLITE_CONSTRAINT_UNIQUE`): https://sqlite.org/rescode.html
