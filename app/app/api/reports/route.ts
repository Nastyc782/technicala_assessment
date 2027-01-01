import { NextRequest, NextResponse } from "next/server";
import { authorizationError } from "@/lib/auth";
import db from "@/lib/db";
import { isValidDate } from "@/lib/validation";

export async function GET(request: NextRequest) {
  const denied = authorizationError(request);
  if (denied) return denied;
  const from = request.nextUrl.searchParams.get("from");
  const to = request.nextUrl.searchParams.get("to");
  if ((from && !isValidDate(from)) || (to && !isValidDate(to)) || (from && to && from > to)) {
    return NextResponse.json({ error: "Use valid dates and ensure the start date is not after the end date." }, { status: 400 });
  }
  const dates = [from, from, to, to];
  const appointmentStatuses = db.prepare(`SELECT status, COUNT(*) AS count FROM appointments
    WHERE (? IS NULL OR appointment_date>=?) AND (? IS NULL OR appointment_date<=?)
    GROUP BY status`).all(...dates);
  const attendanceStatuses = db.prepare(`SELECT status, COUNT(*) AS count FROM attendance
    WHERE (? IS NULL OR attendance_date>=?) AND (? IS NULL OR attendance_date<=?)
    GROUP BY status`).all(...dates);
  const transactionTotals = db.prepare(`SELECT type, ROUND(SUM(amount),2) AS total, COUNT(*) AS count
    FROM transactions
    WHERE (? IS NULL OR transaction_date>=?) AND (? IS NULL OR transaction_date<=?)
    GROUP BY type`).all(...dates);
  const sales = db.prepare(`SELECT COUNT(*) AS count, ROUND(COALESCE(SUM(total_amount),0),2) AS total
    FROM sales WHERE (? IS NULL OR date(created_at)>=?) AND (? IS NULL OR date(created_at)<=?)`).get(...dates);
  const inventory = db.prepare(`SELECT COUNT(*) AS products, COALESCE(SUM(quantity),0) AS units,
    ROUND(COALESCE(SUM(quantity*purchase_price),0),2) AS cost_value,
    ROUND(COALESCE(SUM(quantity*price),0),2) AS retail_value,
    SUM(CASE WHEN quantity=0 THEN 1 ELSE 0 END) AS out_of_stock,
    SUM(CASE WHEN quantity>0 AND quantity<=low_stock_threshold THEN 1 ELSE 0 END) AS low_stock
    FROM products WHERE is_active=1`).get();
  const lowStockProducts = db.prepare(`SELECT id,name,sku,quantity,low_stock_threshold FROM products
    WHERE is_active=1 AND quantity>0 AND quantity<=low_stock_threshold ORDER BY quantity,name`).all();
  const outOfStockProducts = db.prepare(`SELECT id,name,sku,quantity,low_stock_threshold FROM products
    WHERE is_active=1 AND quantity=0 ORDER BY name`).all();
  const productPerformance = db.prepare(`SELECT p.id,p.name,p.sku,p.quantity,
      COALESCE(performance.quantity_sold,0) AS quantity_sold,
      COALESCE(performance.sales_total,0) AS sales_total
    FROM products p
    LEFT JOIN (
      SELECT i.product_id,SUM(i.quantity) AS quantity_sold,ROUND(SUM(i.subtotal),2) AS sales_total
      FROM sale_items i JOIN sales s ON s.id=i.sale_id
      WHERE (? IS NULL OR date(s.created_at)>=?) AND (? IS NULL OR date(s.created_at)<=?)
      GROUP BY i.product_id
    ) performance ON performance.product_id=p.id
    WHERE p.is_active=1 ORDER BY quantity_sold DESC,p.name LIMIT 50`)
    .all(...dates);
  return NextResponse.json({
    from, to, appointmentStatuses, attendanceStatuses, transactionTotals, sales, inventory,
    lowStockProducts, outOfStockProducts, productPerformance,
  });
}
