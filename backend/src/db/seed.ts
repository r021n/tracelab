import { db } from "./client.ts";
import { services } from "./schema.ts";

const sampleServices: (typeof services.$inferInsert)[] = [
  {
    name: "API Gateway",
    description: "Titik masuk utama untuk seluruh request client.",
    status: "operational",
  },
  {
    name: "User Service",
    description: "Mengelola autentikasi dan profil pengguna",
    status: "operational",
  },
  {
    name: "Payment Service",
    description: "Memproses pembayaran dan refund",
    status: "degraded",
  },
  {
    name: "Inventory Service",
    description: "Menyimpan stok dan ketersediaan produk",
    status: "operational",
  },
  {
    name: "Notification Service",
    description: "Mengirim email dan notifikasi push",
    status: "down",
  },
];

const inserted = await db
  .insert(services)
  .values(sampleServices)
  .onConflictDoNothing({ target: services.name })
  .returning({ id: services.id });

console.log(`Seed selesai: ${inserted.length} service baru telah ditambahkan`);
