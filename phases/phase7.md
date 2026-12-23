# Fase 7 — Update Service

**Target:** membuat input type `UpdateServiceInput` dan mutation `updateService` untuk mengubah informasi dan status service.
**DoD:** data service berhasil diperbarui; perubahan terlihat pada query berikutnya.

Fase ini hanya menyentuh backend. Frontend, schema database, dan migration tidak berubah.

Tidak ada dependency baru. Versi yang dipakai tetap `graphql` 17.1.0, `graphql-yoga` 6.1.1, dan `drizzle-orm` 0.45.4.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 7

```text
backend/
└── src/
    └── graphql/
        ├── schema.ts       # ditambah input UpdateServiceInput + updateService
        └── resolvers.ts    # validasi dipecah agar dipakai create & update
```

Pembagian tugas:

- `schema.ts` — mendefinisikan input opsional dan kontrak mutation.
- `resolvers.ts` — memvalidasi field yang dikirim, menjalankan update ke database, memperbarui `updatedAt`, dan menangani error.

---

## Langkah 1 — Tambahkan input dan mutation di schema

Buka `backend/src/graphql/schema.ts`.

Cari blok:

```ts
  input CreateServiceInput {
    name: String!
    description: String!
    status: ServiceStatus = operational
  }
```

Lalu letakkan kode berikut di bawahnya:

```ts
  input UpdateServiceInput {
    name: String
    description: String
    status: ServiceStatus
  }
```

Masih di file yang sama, cari:

```ts
  type Mutation {
    createService(input: CreateServiceInput!): Service!
  }
```

Lalu ganti dengan:

```ts
  type Mutation {
    createService(input: CreateServiceInput!): Service!
    updateService(id: ID!, input: UpdateServiceInput!): Service!
  }
```

Penjelasan singkat:

- Semua field `UpdateServiceInput` opsional, sehingga client bisa mengirim hanya field yang ingin diubah.
- `id` dan `input` wajib dikirim. `ServiceStatus` tetap membuat GraphQL menolak status di luar `operational`, `degraded`, dan `down` sebelum resolver berjalan.

---

## Langkah 2 — Tambahkan tipe untuk update

Buka `backend/src/graphql/resolvers.ts`.

Cari:

```ts
type CreateServiceInput = {
  name: string;
  description: string;
  status: ServiceStatus;
};
```

Lalu letakkan kode berikut di bawahnya:

```ts
type UpdateServiceInput = {
  name?: string | null;
  description?: string | null;
  status?: ServiceStatus | null;
};

type ServiceChanges = Partial<
  Pick<ServiceRow, "name" | "description" | "status">
>;
```

---

## Langkah 3 — Pecah validasi agar dipakai bersama

Masih di `backend/src/graphql/resolvers.ts`, cari seluruh fungsi `validateCreateServiceInput`:

```ts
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
```

Lalu ganti seluruh fungsi tersebut dengan:

```ts
function validateName(value: string): string {
  const name = value.trim();

  if (name.length === 0) {
    throw validationError("name", "Name is required.");
  }

  if (name.length > NAME_MAX_LENGTH) {
    throw validationError(
      "name",
      `Name must be at most ${NAME_MAX_LENGTH} characters.`,
    );
  }

  return name;
}

function validateDescription(value: string): string {
  const description = value.trim();

  if (description.length === 0) {
    throw validationError("description", "Description is required.");
  }

  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw validationError(
      "description",
      `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`,
    );
  }

  return description;
}

function validateCreateServiceInput(
  input: CreateServiceInput,
): CreateServiceInput {
  return {
    name: validateName(input.name),
    description: validateDescription(input.description),
    status: input.status,
  };
}

function validateUpdateServiceInput(
  input: UpdateServiceInput,
): ServiceChanges {
  const changes: ServiceChanges = {};

  if (input.name !== undefined) {
    if (input.name === null) {
      throw validationError("name", "Name cannot be null.");
    }

    changes.name = validateName(input.name);
  }

  if (input.description !== undefined) {
    if (input.description === null) {
      throw validationError("description", "Description cannot be null.");
    }

    changes.description = validateDescription(input.description);
  }

  if (input.status !== undefined) {
    if (input.status === null) {
      throw validationError("status", "Status cannot be null.");
    }

    changes.status = input.status;
  }

  if (Object.keys(changes).length === 0) {
    throw validationError("input", "At least one field must be provided.");
  }

  return changes;
}
```

Penjelasan singkat:

- `validateName` dan `validateDescription` dipakai ulang oleh create dan update (DRY).
- `validateUpdateServiceInput` hanya memvalidasi field yang dikirim. Field yang tidak dikirim tidak diubah.
- Nilai `null` ditolak karena kolom `name`, `description`, dan `status` di database wajib berisi nilai.
- Input kosong `{}` ditolak dengan `BAD_USER_INPUT` pada `field: "input"`.

---

## Langkah 4 — Rapikan error nama duplikat

Cari fungsi `isUniqueConstraintError`, lalu letakkan kode berikut di bawahnya:

```ts
function serviceNameTaken(name: string): GraphQLError {
  return new GraphQLError(`Service with name '${name}' already exists.`, {
    extensions: {
      code: "SERVICE_NAME_TAKEN",
      field: "name",
      name,
    },
  });
}
```

Lalu cari fungsi `createService`, tepatnya blok `catch` berikut:

```ts
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new GraphQLError(
        `Service with name ${service.name} already exists.`,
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
```

Ubah bagian `throw new GraphQLError(...)` di dalam blok tersebut menjadi:

```ts
      throw serviceNameTaken(service.name);
```

Sehingga hasil akhirnya:

```ts
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw serviceNameTaken(service.name);
    }

    throw error;
  }
```

---

## Langkah 5 — Tambahkan resolver updateService

Cari fungsi `getService`, lalu letakkan kode berikut di bawahnya:

```ts
async function updateService(
  _parent: unknown,
  { id, input }: { id: string; input: UpdateServiceInput },
): Promise<ServiceRow> {
  const serviceId = parseServiceId(id);

  if (serviceId === null) {
    throw serviceNotFound(id);
  }

  const changes = validateUpdateServiceInput(input);

  try {
    const [updated] = await db
      .update(services)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(services.id, serviceId))
      .returning();

    if (!updated) {
      throw serviceNotFound(id);
    }

    return updated;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw serviceNameTaken(changes.name ?? "");
    }

    throw error;
  }
}
```

Penjelasan singkat:

- `parseServiceId` dan `serviceNotFound` dipakai ulang dari Fase 5.
- `db.update(services).set(...).where(...).returning()` hanya mengubah baris dengan `id` yang diminta dan mengembalikan baris terbaru.
- `updatedAt: new Date()` memperbarui waktu perubahan. `createdAt` tidak disentuh.
- Jika tidak ada baris yang cocok, `SERVICE_NOT_FOUND` dilempar.
- Jika `name` bentrok dengan service lain, constraint `UNIQUE` SQLite ditangkap dan diubah menjadi `SERVICE_NAME_TAKEN`.

---

## Langkah 6 — Daftarkan resolver di Mutation

Cari:

```ts
  Mutation: {
    createService,
  },
```

Lalu ganti dengan:

```ts
  Mutation: {
    createService,
    updateService,
  },
```

---

## Langkah 7 — Jalankan backend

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

## Langkah 8 — Uji updateService

Pastikan `id` yang dipakai ada di database Anda. Contoh di bawah memakai `id: "1"` (API Gateway).

### 8a. Update nama, deskripsi, dan status

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: { name: \"API Gateway v2\", description: \"Gateway utama versi baru\", status: degraded }) { id name description status createdAt updatedAt } }"}'
```

Output (sesuaikan `createdAt`/`updatedAt` dengan data Anda):

```json
{"data":{"updateService":{"id":"1","name":"API Gateway v2","description":"Gateway utama versi baru","status":"degraded","createdAt":"2026-12-11T07:57:38.000Z","updatedAt":"2026-12-22T07:55:26.000Z"}}}
```

### 8b. Update sebagian saja (status)

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: { status: down }) { id name description status } }"}'
```

Output:

```json
{"data":{"updateService":{"id":"1","name":"API Gateway v2","description":"Gateway utama versi baru","status":"down"}}}
```

Field yang tidak dikirim tetap memakai nilai lama. `name` dan `description` juga di-`trim`.

### 8c. Pastikan perubahan terlihat pada query berikutnya

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { service(id: \"1\") { id name description status } }"}'
```

Output:

```json
{"data":{"service":{"id":"1","name":"API Gateway v2","description":"Gateway utama versi baru","status":"down"}}}
```

Catatan: `updatedAt` disimpan dalam satuan detik. Dua update dalam detik yang sama bisa menghasilkan `updatedAt` yang sama.

---

## Langkah 9 — Uji input dan kondisi tidak valid

### 9a. Service tidak ditemukan

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"9999\", input: { status: down }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Service with id '9999' not found.","locations":[{"line":1,"column":12}],"path":["updateService"],"extensions":{"code":"SERVICE_NOT_FOUND","serviceId":"9999"}}],"data":null}
```

ID tidak valid (misalnya `"abc"`) menghasilkan error yang sama.

### 9b. Input kosong

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: {}) { id } }"}'
```

Output:

```json
{"errors":[{"message":"At least one field must be provided.","locations":[{"line":1,"column":12}],"path":["updateService"],"extensions":{"code":"BAD_USER_INPUT","field":"input"}}],"data":null}
```

### 9c. Nama kosong atau `null`

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: { name: \"   \" }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Name is required.","locations":[{"line":1,"column":12}],"path":["updateService"],"extensions":{"code":"BAD_USER_INPUT","field":"name"}}],"data":null}
```

Jika `name: null` dikirim, outputnya:

```json
{"errors":[{"message":"Name cannot be null.","locations":[{"line":1,"column":12}],"path":["updateService"],"extensions":{"code":"BAD_USER_INPUT","field":"name"}}],"data":null}
```

### 9d. Nama sudah dipakai service lain

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: { name: \"Payment Service\" }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Service with name 'Payment Service' already exists.","locations":[{"line":1,"column":12}],"path":["updateService"],"extensions":{"code":"SERVICE_NAME_TAKEN","field":"name","name":"Payment Service"}}],"data":null}
```

### 9e. Status di luar enum

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"mutation { updateService(id: \"1\", input: { status: unknown }) { id } }"}'
```

Output:

```json
{"errors":[{"message":"Value \"unknown\" does not exist in \"ServiceStatus\" enum.","locations":[{"line":1,"column":53}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}
```

Error ini berasal dari validasi schema; resolver tidak dijalankan dan data tidak berubah.

Tekan `Ctrl+C` di Terminal 1 untuk berhenti.

---

## Langkah 10 — Quality check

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

1. GraphQL memvalidasi `id` wajib, `input` wajib, tipe field, dan enum `ServiceStatus` sebelum resolver berjalan.
2. `updateService` mem-parse `id` memakai `parseServiceId`, lalu memvalidasi input dengan `validateUpdateServiceInput`.
3. Hanya field yang dikirim yang dimasukkan ke objek `changes`; `trim` dan batas panjang memakai validator yang sama dengan `createService`.
4. `db.update(services).set({ ...changes, updatedAt: new Date() })...returning()` menyimpan perubahan dan mengembalikan baris terbaru.
5. Jika tidak ada baris yang cocok, `SERVICE_NOT_FOUND` dilempar. Jika nama bentrok, constraint `UNIQUE` SQLite dikenali `isUniqueConstraintError` dan dilempar sebagai `SERVICE_NAME_TAKEN`.

---

## Checklist DoD

- [ ] `backend/src/graphql/schema.ts` memiliki `input UpdateServiceInput` dan `updateService(id: ID!, input: UpdateServiceInput!): Service!`.
- [ ] `backend/src/graphql/resolvers.ts` memiliki `validateName`, `validateDescription`, `validateUpdateServiceInput`, `serviceNameTaken`, dan `updateService`.
- [ ] Mutation `updateService` terdaftar di `Mutation`.
- [ ] Update nama, deskripsi, dan status mengembalikan data terbaru.
- [ ] Update sebagian hanya mengubah field yang dikirim.
- [ ] Perubahan terlihat pada query `service(id)` berikutnya.
- [ ] `updatedAt` diperbarui dan `createdAt` tetap.
- [ ] `name`/`description` di-`trim`; nilai kosong, `null`, atau melebihi batas ditolak dengan `BAD_USER_INPUT`.
- [ ] Input kosong ditolak dengan `BAD_USER_INPUT` pada `field: "input"`.
- [ ] ID tidak ada/tidak valid ditolak dengan `SERVICE_NOT_FOUND`.
- [ ] Nama yang sudah dipakai ditolak dengan `SERVICE_NAME_TAKEN`.
- [ ] Status di luar enum ditolak dengan `GRAPHQL_VALIDATION_FAILED`.
- [ ] `createService`, `services`, `service(id)`, dan `health` lama tetap berfungsi.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `Cannot query field "updateService" on type "Mutation"` | Pastikan `schema.ts` sudah diubah dan backend sudah restart |
| `Field "updateService" argument "id" ... is required` | Kirim `id` dan `input`, misalnya `updateService(id: "1", input: { status: down })` |
| `At least one field must be provided.` | Isi minimal satu field di dalam `input` |
| `Unexpected error.` saat nama duplikat | Pastikan `serviceNameTaken` dan pengecekan `isUniqueConstraintError` tidak dihapus |
| `updatedAt` terlihat sama | Wajar jika dua update terjadi dalam detik yang sama; kolom memakai satuan detik |
| `SERVICE_NOT_FOUND` saat ingin mencoba sukses | Gunakan `id` yang ada; cek dengan query `services { id name }` |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |
| Perubahan tidak terdeteksi | `node --watch` restart otomatis; kalau tidak, hentikan lalu jalankan ulang |

---

## Referensi

- GraphQL Mutations: https://graphql.org/learn/mutations/
- GraphQL Input Object types: https://graphql.org/learn/schema/#input-object-types
- GraphQL Yoga Error Masking & `GraphQLError`: https://the-guild.dev/graphql/yoga-server/docs/features/error-masking
- Drizzle ORM SQLite Update & `returning`: https://orm.drizzle.team/docs/sqlite/update
- SQLite RETURNING: https://sqlite.org/lang_returning.html
- SQLite Result Codes (`SQLITE_CONSTRAINT_UNIQUE`): https://sqlite.org/rescode.html
