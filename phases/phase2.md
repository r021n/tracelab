# Fase 2 — First GraphQL Server

**Target:** membuat endpoint GraphQL `/graphql`, lalu menghubungkan schema dan resolver untuk query `health`.
**DoD:** query `health` berhasil dijalankan; schema dan resolver saling terhubung.

Fase ini hanya menyentuh backend. Frontend belum diubah.

## Versi stabil yang dipakai (Desember 2026)

| Paket | Versi |
|---|---|
| Node.js | 24.21.0 |
| graphql-yoga | 6.1.1 |
| graphql | 17.1.0 |

GraphQL Yoga 6 membutuhkan Node.js ≥ 22.15 dan GraphQL ≥ 16. Node 24 sudah memenuhi syarat.

Semua perintah dijalankan dari root project:

```bash
cd /Users/r021n/coding/practice/tracelab
```

---

## Struktur akhir Fase 2

```text
backend/src/
├── app.ts              # routing HTTP + endpoint GraphQL
├── config.ts
├── health.ts           # sumber data health (dipakai HTTP dan GraphQL)
├── index.ts
├── server.ts
└── graphql/
    ├── index.ts        # membuat schema + instance Yoga
    ├── resolvers.ts    # implementasi field
    └── schema.ts       # kontrak GraphQL (typeDefs)
```

Pembagian tugas:

- `schema.ts` — kontrak: field apa saja yang boleh diminta client.
- `resolvers.ts` — implementasi: fungsi yang mengisi nilai tiap field.
- `graphql/index.ts` — menggabungkan keduanya menjadi executable schema dan server Yoga.
- `health.ts` — satu sumber data health agar endpoint HTTP `/health` dan query GraphQL `health` tidak duplikat.

---

## Langkah 1 — Install dependency

```bash
npm install graphql-yoga@6.1.1 graphql@17.1.0 --workspace backend
```

Output yang muncul (jumlah paket bisa sedikit berbeda):

```text
added 24 packages, and audited 57 packages in 6s

9 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities
```

Perintah ini otomatis menambahkan `graphql` dan `graphql-yoga` ke `backend/package.json`. Tidak perlu mengedit file itu manual.

---

## Langkah 2 — Buat `backend/src/health.ts`

Buat file baru `backend/src/health.ts`:

```ts
export type Health = {
  status: "ok";
  service: "tracelab-backend";
};

export function getHealth(): Health {
  return { status: "ok", service: "tracelab-backend" };
}
```

---

## Langkah 3 — Buat schema

Buat file baru `backend/src/graphql/schema.ts`:

```ts
export const typeDefs = /* GraphQL */ `
  type Health {
    status: String!
    service: String!
  }

  type Query {
    health: Health!
  }
`;
```

Tanda `!` berarti field wajib selalu punya nilai (non-null).

---

## Langkah 4 — Buat resolver

Buat file baru `backend/src/graphql/resolvers.ts`:

```ts
import { getHealth } from "../health.ts";

export const resolvers = {
  Query: {
    health: getHealth,
  },
};
```

Resolver `Query.health` dipanggil setiap kali client meminta field `health`. Nilai yang dikembalikan `getHealth()` harus cocok dengan tipe `Health` di schema.

---

## Langkah 5 — Buat instance Yoga

Buat file baru `backend/src/graphql/index.ts`:

```ts
import { createSchema, createYoga } from "graphql-yoga";
import { resolvers } from "./resolvers.ts";
import { typeDefs } from "./schema.ts";

const schema = createSchema({ typeDefs, resolvers });

export const yoga = createYoga({
  schema,
  graphqlEndpoint: "/graphql",
  graphiql: true,
});
```

`createSchema` menyatukan `typeDefs` dan `resolvers`. `createYoga` membuat handler yang siap dipasang ke HTTP server Node.

---

## Langkah 6 — Ubah `backend/src/app.ts`

### 6a. Tambahkan import

Cari baris:

```ts
} from "node:http";
```

Letakkan dua baris berikut tepat di bawahnya:

```ts
import { yoga } from "./graphql/index.ts";
import { getHealth } from "./health.ts";
```

### 6b. Ganti fungsi `handleRequest`

Cari seluruh blok berikut:

```ts
function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): void {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );

  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, { status: "ok", service: "tracelab-backend" });
    return;
  }

  sendJson(response, 404, { error: "Not Found" });
}
```

Lalu ganti dengan:

```ts
async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(
    request.url ?? "/",
    `http://${request.headers.host ?? "localhost"}`,
  );

  if (url.pathname === "/graphql") {
    await yoga(request, response);
    return;
  }

  if (request.method === "GET" && url.pathname === "/health") {
    sendJson(response, 200, getHealth());
    return;
  }

  sendJson(response, 404, { error: "Not Found" });
}
```

### 6c. Ganti `createApp`

Cari blok:

```ts
export function createApp() {
  return createServer(handleRequest);
}
```

Lalu ganti dengan:

```ts
export function createApp() {
  return createServer((request, response) => {
    handleRequest(request, response).catch((error: unknown) => {
      console.error("Request failed:", error);

      if (!response.headersSent) {
        sendJson(response, 500, { error: "Internal Server Error" });
        return;
      }

      response.end();
    });
  });
}
```

`server.ts`, `config.ts`, dan `index.ts` tidak berubah.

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

**Terminal 2**, jalankan pengujian berikut.

### 7a. Query `health`

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { health { status service } }"}'
```

Output:

```json
{"data":{"health":{"status":"ok","service":"tracelab-backend"}}}
```

Di **Terminal 1** akan muncul log Yoga:

```text
INF Request processed
  requestId: "..."
  method: "POST"
  path: "/graphql"
  operationType: "query"
  status: 200
  errorCount: 0
  durationMs: 12
```

### 7b. Pastikan endpoint HTTP lama tetap jalan

```bash
curl -s http://127.0.0.1:4000/health
```

Output:

```json
{"status":"ok","service":"tracelab-backend"}
```

### 7c. Uji field yang tidak ada di schema

```bash
curl -s -X POST http://127.0.0.1:4000/graphql \
  -H 'content-type: application/json' \
  --data '{"query":"query { unknownField }"}'
```

Output:

```json
{"errors":[{"message":"Cannot query field \"unknownField\" on type \"Query\".","locations":[{"line":1,"column":9}],"extensions":{"code":"GRAPHQL_VALIDATION_FAILED"}}]}
```

Error ini membuktikan schema bekerja sebagai kontrak: field di luar schema ditolak.

### 7d. GraphiQL (opsional)

Buka `http://127.0.0.1:4000/graphql` di browser, lalu jalankan query yang sama.

Catatan: halaman GraphiQL memuat asetnya dari CDN, jadi butuh koneksi internet. Untuk pengujian offline, gunakan `curl`.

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

## Memahami schema dan resolver

- `typeDefs` mendefinisikan bentuk response. Client hanya bisa meminta field yang ada di schema.
- `resolvers.Query.health` adalah fungsi yang menghasilkan data untuk field `health`.
- `createSchema` mengikat kontrak dan implementasi. Jika resolver tidak ada, GraphQL memakai nilai default; jika field tidak ada di schema, query ditolak.
- Endpoint `POST /graphql` menerima `{ "query": "..." }` dan mengembalikan JSON `{ "data": ... }` atau `{ "errors": ... }`.

---

## Checklist DoD

- [ ] `graphql-yoga` dan `graphql` terpasang di workspace `backend`.
- [ ] File `backend/src/graphql/schema.ts`, `resolvers.ts`, dan `index.ts` tersedia.
- [ ] `npm run dev:backend` menampilkan `Backend ready at http://127.0.0.1:4000`.
- [ ] `POST /graphql` dengan query `health` mengembalikan `{"data":{"health":{"status":"ok","service":"tracelab-backend"}}}`.
- [ ] `GET /health` lama tetap mengembalikan JSON yang sama.
- [ ] Query dengan field tidak dikenal menghasilkan `GRAPHQL_VALIDATION_FAILED`.
- [ ] `npm run lint`, `npm run typecheck`, dan `npm run build` lolos.

---

## Troubleshooting

| Masalah | Solusi |
|---|---|
| `Cannot find module 'graphql-yoga'` | Jalankan install dari root: `npm install graphql-yoga@6.1.1 graphql@17.1.0 --workspace backend` |
| `EADDRINUSE` port 4000 | `lsof -ti :4000 \| xargs kill` lalu jalankan ulang |
| GraphQL membalas `Cannot query field ...` | Pastikan nama field ada di `schema.ts` dan resolver ditulis di `Query` |
| GraphiQL kosong | Halaman GraphiQL butuh internet untuk memuat aset CDN; gunakan `curl` |
| `ERR_UNKNOWN_FILE_EXTENSION` | Pastikan Node ≥ 24 dan `"type": "module"` ada di `backend/package.json` |
| Perubahan tidak terdeteksi | `node --watch` restart otomatis; kalau tidak, hentikan lalu jalankan ulang |

---

## Referensi

- GraphQL Yoga Quick Start: https://the-guild.dev/graphql/yoga-server/docs
- GraphQL Yoga Schema: https://the-guild.dev/graphql/yoga-server/docs/features/schema
- GraphQL Execution: https://graphql.org/learn/execution/
- GraphQL Yoga v6 release notes: https://the-guild.dev/graphql/hive/product-updates/2026-10-24-yoga-adopts-hive-logger-support-latest-defer-steam-spec-drops-legacy-node-and-graphql
