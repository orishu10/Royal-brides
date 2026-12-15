import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { db, schema } from "@/lib/db";
import { formatShekels } from "@/lib/format";

export const metadata: Metadata = { title: "מוצרים | פורטל מנהלת" };

export default async function ProductsPage() {
  const products = await db
    .select()
    .from(schema.products)
    .orderBy(asc(schema.products.sortOrder), asc(schema.products.name));

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-3xl">מוצרים</h1>
        <Link href="/admin/products/new" className="btn-primary py-2">
          + מוצר חדש
        </Link>
      </div>
      <div className="overflow-x-auto rounded-xl bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-right text-sm">
          <thead className="bg-sand/60">
            <tr>
              <th className="w-16 px-4 py-3">
                <span className="sr-only">תמונה</span>
              </th>
              <th className="px-4 py-3">מוצר</th>
              <th className="px-4 py-3">קטגוריה</th>
              <th className="px-4 py-3">מחיר</th>
              <th className="px-4 py-3">מלאי</th>
              <th className="px-4 py-3">מידות / צבעים</th>
              <th className="px-4 py-3">מוצג לכלות</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className={`border-t border-sand/70 hover:bg-cream ${p.active ? "" : "text-muted"}`}>
                <td className="px-4 py-2">
                  {p.imageKey ? (
                    // eslint-disable-next-line @next/next/no-img-element -- our own image route
                    <img
                      src={`/product-images/${p.id}?v=${encodeURIComponent(p.imageKey)}`}
                      alt=""
                      className="h-11 w-11 rounded-lg border border-line object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-sand/50 text-[10px] text-muted">
                      אין
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 font-semibold">
                  <Link href={`/admin/products/${p.id}`} className="text-gold-dark hover:underline">
                    {p.name}
                  </Link>
                </td>
                <td className="px-4 py-3">{p.category}</td>
                <td className="px-4 py-3 tabular-nums">{formatShekels(p.priceAgorot)}</td>
                <td className="px-4 py-3 tabular-nums">
                  {p.stock == null ? (
                    <span className="text-muted">ללא הגבלה</span>
                  ) : p.stock === 0 ? (
                    <span className="font-semibold text-red-700">אזל</span>
                  ) : (
                    p.stock
                  )}
                </td>
                <td className="px-4 py-3 text-xs">{[p.sizes.join(", "), p.colors.join(", ")].filter(Boolean).join(" | ") || "—"}</td>
                <td className="px-4 py-3">{p.active ? "✓" : "מוסתר"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
