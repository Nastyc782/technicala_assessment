import assert from "node:assert/strict";
import { randomBytes, scryptSync } from "node:crypto";
import Database from "better-sqlite3";
import { unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const baseUrl = process.env.BASE_URL ?? "http://localhost:3000";
const token = `qa-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
let cookie = "";
let csrfToken = "";
let adminCookie = "";
let adminCsrfToken = "";
let sessionUser = null;
const created = { appointments: [], products: [], students: [], transactions: [], categories: [], users: [], sales: [] };
let checks = 0;

async function request(method, path, body, options = {}) {
  const headers = { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(options.headers ?? {}) };
  if (options.auth !== false && cookie) headers.Cookie = cookie;
  if (options.mutation && options.auth !== false && options.csrf !== false && csrfToken) headers["X-CSRF-Token"] = csrfToken;
  if (options.mutation) headers.Origin = baseUrl;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "manual",
  });
  const text = await response.text();
  let data = text;
  try { data = text ? JSON.parse(text) : null; } catch {}
  return { status: response.status, data, text, response };
}

function check(condition, label) {
  checks += 1;
  assert.ok(condition, label);
  console.log(`PASS ${label}`);
}

async function expectStatus(method, path, body, expected, options = {}) {
  const result = await request(method, path, body, options);
  check(result.status === expected, `${method} ${path} -> ${expected}, got ${result.status}`);
  return result;
}

async function uploadImage(productId, content, mimeType, expectedStatus) {
  const form = new FormData();
  form.append("image", new Blob([content], { type: mimeType }), "qa-image.png");
  const response = await fetch(`${baseUrl}/api/products/${productId}/image`, {
    method: "POST",
    headers: { Cookie: cookie, "X-CSRF-Token": csrfToken, Origin: baseUrl },
    body: form,
  });
  const text = await response.text();
  let data = text;
  try { data = text ? JSON.parse(text) : null; } catch {}
  check(response.status === expectedStatus, `image upload expected ${expectedStatus}, got ${response.status}`);
  return { response, data };
}

function createTestAdmin() {
  const email = `${token}-admin@example.test`;
  const password = randomBytes(32).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
  const db = new Database(fileURLToPath(new URL("../assessment.db", import.meta.url)));
  try {
    const result = db.prepare("INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')")
      .run("Temporary QA Administrator", email, passwordHash);
    created.users.push(Number(result.lastInsertRowid));
  } finally {
    db.close();
  }
  return { email, password };
}

async function login(email, password) {
  const result = await request("POST", "/api/auth/login", { email, password }, { auth: false, mutation: true });
  check(result.status === 200, `login ${email}`);
  const setCookies = result.response.headers.getSetCookie();
  cookie = setCookies.map(value => value.split(";", 1)[0]).join("; ");
  csrfToken = result.data.csrfToken;
  sessionUser = result.data.user;
  if (sessionUser.role === "admin") { adminCookie = cookie; adminCsrfToken = csrfToken; }
  check(Boolean(cookie.includes("assessment_session=") && cookie.includes("assessment_csrf=")), "session and CSRF cookies issued");
}

async function cleanup() {
  const db = new Database(fileURLToPath(new URL("../assessment.db", import.meta.url)));
  db.pragma("foreign_keys = ON");
  db.transaction(() => {
    for (const id of created.sales) {
      db.prepare("DELETE FROM stock_movements WHERE sale_id=?").run(id);
      db.prepare("DELETE FROM sale_items WHERE sale_id=?").run(id);
      db.prepare("DELETE FROM sales WHERE id=?").run(id);
    }
    for (const id of created.products) {
      const image = db.prepare("SELECT image_path FROM products WHERE id=?").get(id)?.image_path;
      if (typeof image === "string" && path.basename(image) === image && image.startsWith(`${id}-`)) {
        try { unlinkSync(path.join(fileURLToPath(new URL("../storage/product-images/", import.meta.url)), image)); }
        catch (error) { if (error.code !== "ENOENT") throw error; }
      }
      db.prepare("DELETE FROM stock_movements WHERE product_id=?").run(id);
      db.prepare("DELETE FROM products WHERE id=?").run(id);
    }
    for (const id of created.students) {
      db.prepare("DELETE FROM attendance WHERE student_id=?").run(id);
      db.prepare("DELETE FROM students WHERE id=?").run(id);
    }
    for (const id of created.appointments) db.prepare("DELETE FROM appointments WHERE id=?").run(id);
    for (const id of created.transactions) db.prepare("DELETE FROM transactions WHERE id=?").run(id);
    for (const id of created.users) {
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(id);
      db.prepare("DELETE FROM users WHERE id=?").run(id);
    }
    for (const id of created.categories) db.prepare("DELETE FROM categories WHERE id=?").run(id);
  })();
  db.close();
}

try {
  await expectStatus("GET", "/api/products", undefined, 401, { auth: false });
  const testAdmin = createTestAdmin();
  await expectStatus("POST", "/api/auth/login", {
    email: testAdmin.email, password: randomBytes(24).toString("base64url"),
  }, 401, { auth: false, mutation: true });
  await login(testAdmin.email, testAdmin.password);
  check(sessionUser.role === "admin", "temporary account has administrator role");
  await expectStatus("POST", "/api/appointments", {}, 403, { mutation: true, csrf: false });
  await expectStatus("GET", "/api/products", undefined, 200);

  const date = "2033-06-15";
  let result = await expectStatus("POST", "/api/appointments", {
    customerName: `QA ${token}`, email: `${token}@example.test`, date, time: "09:17",
  }, 201, { mutation: true });
  const firstAppointmentId = result.data.id;
  created.appointments.push(firstAppointmentId);
  result = await expectStatus("POST", "/api/appointments", {
    customerName: "Duplicate slot", email: "slot@example.test", date, time: "09:17",
  }, 409, { mutation: true });
  await expectStatus("PATCH", `/api/appointments/${firstAppointmentId}`, {
    status: "Cancelled", customerName: `Edited ${token}`,
  }, 200, { mutation: true });
  result = await expectStatus("POST", "/api/appointments", {
    customerName: "Rebooked", email: "rebook@example.test", date, time: "09:17",
  }, 201, { mutation: true });
  created.appointments.push(result.data.id);
  await expectStatus("POST", "/api/appointments", {
    customerName: "Invalid date", email: "bad@example.test", date: "2033-02-31", time: "09:17",
  }, 400, { mutation: true });

  const category = await expectStatus("POST", "/api/categories", { name: `Category ${token}` }, 201, { mutation: true });
  created.categories.push(category.data.id);
  await expectStatus("POST", "/api/categories", { name: `cATEGORY ${token}` }, 409, { mutation: true });
  const product = await expectStatus("POST", "/api/products", {
    sku: `SKU-${token}`, name: `QA product ${token}`, category: category.data.name,
    sellingPrice: 7.25, purchasePrice: 4, quantity: 3, threshold: 1,
  }, 201, { mutation: true });
  created.products.push(product.data.id);
  const secondProduct = await expectStatus("POST", "/api/products", {
    sku: `SKU2-${token}`, name: `Second QA product ${token}`, category: category.data.name,
    sellingPrice: 3.5, purchasePrice: 2, quantity: 2, threshold: 1,
  }, 201, { mutation: true });
  created.products.push(secondProduct.data.id);
  await expectStatus("POST", "/api/products", {
    sku: `SKU-${token}`, name: "Duplicate SKU", category: category.data.name,
    price: 2, quantity: 1,
  }, 409, { mutation: true });
  await expectStatus("PATCH", `/api/products/${product.data.id}`, { name: `Edited ${token}` }, 200, { mutation: true });
  await uploadImage(product.data.id, Buffer.from("not-an-image"), "image/png", 400);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX3sAAAAASUVORK5CYII=", "base64");
  await uploadImage(product.data.id, png, "image/png", 200);
  const oversized = Buffer.alloc(2 * 1024 * 1024 + 1);
  png.copy(oversized);
  await uploadImage(product.data.id, oversized, "image/png", 400);
  const image = await request("GET", `/api/products/${product.data.id}/image`);
  check(image.status === 200 && image.response.headers.get("content-type") === "image/png", "authenticated product image is served as PNG");
  await expectStatus("DELETE", `/api/products/${product.data.id}/image`, undefined, 200, { mutation: true });
  await expectStatus("POST", "/api/stock", {
    productId: product.data.id, movementType: "stock_in", quantity: 1, notes: "QA refill",
  }, 201, { mutation: true });
  await expectStatus("POST", "/api/stock", {
    productId: product.data.id, movementType: "stock_out", quantity: 1,
  }, 201, { mutation: true });
  await expectStatus("POST", "/api/stock", {
    productId: product.data.id, movementType: "adjustment", quantityChange: -1,
  }, 201, { mutation: true });
  await expectStatus("POST", "/api/stock", {
    productId: product.data.id, movementType: "stock_out", quantity: 99,
  }, 409, { mutation: true });
  const sale = await expectStatus("POST", "/api/sales", {
    items: [
      { productId: product.data.id, quantity: 1 },
      { productId: product.data.id, quantity: 1 },
      { productId: secondProduct.data.id, quantity: 1 },
    ],
  }, 201, { mutation: true });
  created.sales.push(sale.data.id);
  check(sale.data.totalAmount === 18, "multi-product sale total is exact and duplicate product lines combine");
  const productsAfterSale = await request("GET", "/api/products");
  check(productsAfterSale.data.find(item => item.id === product.data.id).quantity === 0, "sale deducts stock atomically");
  check(productsAfterSale.data.find(item => item.id === secondProduct.data.id).quantity === 1, "multi-product sale deducts every line");
  const report = await request("GET", "/api/reports");
  const performance = report.data.productPerformance.find(item => item.id === product.data.id);
  check(report.status === 200 && performance.quantity_sold === 2 && performance.sales_total === 14.5, "date-range product performance report includes recorded sales");
  await expectStatus("PATCH", `/api/products/${product.data.id}`, { saleQuantity: 1 }, 409, { mutation: true });
  await expectStatus("GET", `/api/sales/${sale.data.id}/receipt`, undefined, 200);
  await expectStatus("DELETE", `/api/categories/${category.data.id}`, undefined, 409, { mutation: true });
  await expectStatus("DELETE", `/api/products/${product.data.id}`, undefined, 200, { mutation: true });
  await expectStatus("DELETE", `/api/products/${secondProduct.data.id}`, undefined, 200, { mutation: true });
  await expectStatus("DELETE", `/api/categories/${category.data.id}`, undefined, 200, { mutation: true });
  const movements = await request("GET", `/api/stock?productId=${product.data.id}`);
  check(movements.status === 200 && movements.data.length >= 4, "stock movement ledger records opening, adjustments and sale");

  const student = await expectStatus("POST", "/api/students", {
    name: `QA Student ${token}`, studentNumber: `ST-${token}`, className: "QA",
  }, 201, { mutation: true });
  created.students.push(student.data.id);
  await expectStatus("POST", "/api/students", {
    name: "Duplicate", studentNumber: `ST-${token}`, className: "QA",
  }, 409, { mutation: true });
  await expectStatus("PATCH", `/api/students/${student.data.id}`, { name: "Edited QA Student" }, 200, { mutation: true });
  const present = await expectStatus("POST", "/api/attendance", {
    studentId: student.data.id, date, status: "Present",
  }, 201, { mutation: true });
  await expectStatus("POST", "/api/attendance", {
    studentId: student.data.id, date, status: "Late",
  }, 409, { mutation: true });
  await expectStatus("PATCH", `/api/attendance/${present.data.id}`, { status: "Late" }, 200, { mutation: true });
  const studentRows = await request("GET", "/api/students");
  check(studentRows.data.find(item => item.id === student.data.id).attendance_percentage === 100, "late attendance counts in the attendance percentage");
  await expectStatus("DELETE", `/api/attendance/${present.data.id}`, undefined, 200, { mutation: true });

  const income = await expectStatus("POST", "/api/transactions", {
    description: `QA income ${token}`, amount: 100, type: "Income", category: `QA-${token}`, date,
  }, 201, { mutation: true });
  created.transactions.push(income.data.id);
  const expense = await expectStatus("POST", "/api/transactions", {
    description: `QA expense ${token}`, amount: 25, type: "Expense", category: `QA-${token}`, date,
  }, 201, { mutation: true });
  created.transactions.push(expense.data.id);
  const filtered = await request("GET", `/api/transactions?category=QA-${token}&from=${date}&to=${date}`);
  check(filtered.status === 200 && filtered.data.length === 2, "expense filtering matches date and category");
  await expectStatus("PATCH", `/api/transactions/${income.data.id}`, { amount: -1 }, 400, { mutation: true });
  await expectStatus("PATCH", `/api/transactions/${income.data.id}`, { amount: 120 }, 200, { mutation: true });
  await expectStatus("DELETE", `/api/transactions/${expense.data.id}`, undefined, 200, { mutation: true });

  const staffPassword = randomBytes(32).toString("base64url");
  const managed = await expectStatus("POST", "/api/users", {
    name: `QA Staff ${token}`, email: `${token}-staff@example.test`, password: staffPassword, role: "staff",
  }, 201, { mutation: true });
  created.users.push(managed.data.id);
  await login(`${token}-staff@example.test`, staffPassword);
  await expectStatus("GET", "/api/users", undefined, 403);
  await expectStatus("POST", "/api/categories", { name: "Forbidden" }, 403, { mutation: true });
  await expectStatus("GET", "/api/products", undefined, 200);
  cookie = adminCookie; csrfToken = adminCsrfToken;

  console.log(`PASS ${checks} API integration checks`);
} finally {
  await cleanup();
}
