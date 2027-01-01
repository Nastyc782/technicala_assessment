import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { positiveInteger } from "@/lib/validation";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const { id } = await params;
  const saleId = positiveInteger(id);
  if (!saleId) return new NextResponse("Invalid receipt id.", { status: 400 });
  const sale = db.prepare("SELECT sale_number,total_amount,created_at FROM sales WHERE id=?")
    .get(saleId) as { sale_number: string; total_amount: number; created_at: string } | undefined;
  if (!sale) return new NextResponse("Receipt not found.", { status: 404 });
  const items = db.prepare(`SELECT product_name,quantity,unit_price,subtotal
    FROM sale_items WHERE sale_id=? ORDER BY id`).all(saleId) as
    { product_name: string; quantity: number; unit_price: number; subtotal: number }[];
  const rows = items.map(item => `<tr><td>${escapeHtml(item.product_name)}</td><td>${item.quantity}</td><td>${item.unit_price.toFixed(2)}</td><td>${item.subtotal.toFixed(2)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Receipt ${escapeHtml(sale.sale_number)}</title><style>body{font:15px Arial,sans-serif;max-width:760px;margin:40px auto;padding:24px;color:#172033}header{display:flex;justify-content:space-between;align-items:center}h1{font-size:24px}table{width:100%;border-collapse:collapse;margin:24px 0}th,td{text-align:left;padding:12px;border-bottom:1px solid #ddd}th:last-child,td:last-child{text-align:right}.total{text-align:right;font-size:20px;font-weight:bold}.print{padding:10px 16px;border:0;border-radius:6px;background:#18a999;color:white;cursor:pointer}@media print{.print{display:none}body{margin:0}}</style><body><header><div><h1>Sales receipt</h1><p>${escapeHtml(sale.sale_number)}</p></div><p>${escapeHtml(sale.created_at)}</p></header><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table><p class="total">Total: $${sale.total_amount.toFixed(2)}</p><button class="print" onclick="window.print()">Print receipt</button></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
