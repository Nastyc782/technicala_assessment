import Database from "better-sqlite3";
import path from "node:path";

const dataDirectory = process.env.APP_DATA_DIR || process.cwd();
const db = new Database(path.join(dataDirectory, "assessment.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    appointment_date TEXT NOT NULL,
    appointment_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(appointment_date, appointment_time)
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL CHECK(price >= 0),
    quantity INTEGER NOT NULL CHECK(quantity >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 5
  );

  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    student_number TEXT NOT NULL UNIQUE,
    class_name TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    attendance_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('Present','Absent','Late')),
    UNIQUE(student_id, attendance_date),
    FOREIGN KEY(student_id) REFERENCES students(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    description TEXT NOT NULL,
    amount REAL NOT NULL CHECK(amount > 0),
    type TEXT NOT NULL CHECK(type IN ('Income','Expense')),
    category TEXT NOT NULL,
    transaction_date TEXT NOT NULL
  );
`);

const appointmentTable = db.prepare(
  "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'appointments'"
).get() as { sql: string } | undefined;

if (appointmentTable?.sql.includes("UNIQUE(appointment_date, appointment_time)")) {
  db.transaction(() => {
    db.exec(`
      ALTER TABLE appointments RENAME TO appointments_legacy;
      CREATE TABLE appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT,
        appointment_date TEXT NOT NULL,
        appointment_time TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Pending'
          CHECK(status IN ('Pending','Confirmed','Cancelled')),
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO appointments
        (id, customer_name, email, phone, appointment_date, appointment_time, status, created_at)
      SELECT id, customer_name, email, phone, appointment_date, appointment_time, status, created_at
      FROM appointments_legacy;
      DROP TABLE appointments_legacy;
    `);
  })();
}

db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_active_slot
    ON appointments (appointment_date, appointment_time)
    WHERE status <> 'Cancelled';

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    description TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_number TEXT NOT NULL UNIQUE,
    total_amount REAL NOT NULL CHECK(total_amount >= 0),
    sold_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE RESTRICT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_price REAL NOT NULL CHECK(unit_price >= 0),
    subtotal REAL NOT NULL CHECK(subtotal >= 0)
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    sale_id INTEGER REFERENCES sales(id) ON DELETE RESTRICT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    movement_type TEXT NOT NULL CHECK(movement_type IN ('stock_in','stock_out','adjustment','sale')),
    quantity_change INTEGER NOT NULL CHECK(quantity_change <> 0),
    quantity_before INTEGER NOT NULL CHECK(quantity_before >= 0),
    quantity_after INTEGER NOT NULL CHECK(quantity_after >= 0),
    notes TEXT,
    legacy_movement_id INTEGER UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin','staff')),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    csrf_token TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
const sessionColumns = new Set(
  (db.prepare("PRAGMA table_info(sessions)").all() as { name: string }[]).map(column => column.name)
);
if (!sessionColumns.has("csrf_token")) {
  db.exec("ALTER TABLE sessions ADD COLUMN csrf_token TEXT NOT NULL DEFAULT ''");
}
const saleColumns = new Set(
  (db.prepare("PRAGMA table_info(sales)").all() as { name: string }[]).map(column => column.name)
);
if (!saleColumns.has("sold_by")) db.exec("ALTER TABLE sales ADD COLUMN sold_by INTEGER REFERENCES users(id) ON DELETE SET NULL");
const movementColumns = new Set(
  (db.prepare("PRAGMA table_info(stock_movements)").all() as { name: string }[]).map(column => column.name)
);
if (!movementColumns.has("user_id")) db.exec("ALTER TABLE stock_movements ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL");

const productColumns = new Set(
  (db.prepare("PRAGMA table_info(products)").all() as { name: string }[]).map(column => column.name)
);
if (!productColumns.has("sku")) db.exec("ALTER TABLE products ADD COLUMN sku TEXT");
if (!productColumns.has("purchase_price")) {
  db.exec("ALTER TABLE products ADD COLUMN purchase_price REAL NOT NULL DEFAULT 0 CHECK(purchase_price >= 0)");
}
if (!productColumns.has("is_active")) {
  db.exec("ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1))");
}
if (!productColumns.has("description")) db.exec("ALTER TABLE products ADD COLUMN description TEXT");
if (!productColumns.has("image_path")) db.exec("ALTER TABLE products ADD COLUMN image_path TEXT");
if (!productColumns.has("category_id")) {
  db.exec("ALTER TABLE products ADD COLUMN category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL");
}
const categoryColumns = new Set(
  (db.prepare("PRAGMA table_info(categories)").all() as { name: string }[]).map(column => column.name)
);
if (!categoryColumns.has("description")) db.exec("ALTER TABLE categories ADD COLUMN description TEXT");
if (!categoryColumns.has("is_active")) {
  db.exec("ALTER TABLE categories ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1))");
}
const movementColumnsAfterMigration = new Set(
  (db.prepare("PRAGMA table_info(stock_movements)").all() as { name: string }[]).map(column => column.name)
);
if (!movementColumnsAfterMigration.has("legacy_movement_id")) {
  db.exec("ALTER TABLE stock_movements ADD COLUMN legacy_movement_id INTEGER");
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_movements_legacy_id ON stock_movements(legacy_movement_id) WHERE legacy_movement_id IS NOT NULL");
}
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku ON products(sku) WHERE sku IS NOT NULL;
  UPDATE products SET sku = 'LEGACY-' || id WHERE sku IS NULL;
  INSERT OR IGNORE INTO categories (name)
    SELECT DISTINCT category FROM products WHERE trim(category) <> '';
  UPDATE products SET category_id = (
    SELECT id FROM categories WHERE categories.name = products.category COLLATE NOCASE
  ) WHERE category_id IS NULL;
`);

const count = (table: string) =>
  (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;

if (count("appointments") === 0) {
  const insert = db.prepare("INSERT INTO appointments (customer_name,email,phone,appointment_date,appointment_time,status) VALUES (@name,@email,@phone,@date,@time,@status)");
  insert.run({ name: "Amina Uwase", email: "amina@example.com", phone: "0788000001", date: "2026-12-31", time: "09:00", status: "Confirmed" });
  insert.run({ name: "Eric Niyonzima", email: "eric@example.com", phone: "0788000002", date: "2026-12-31", time: "11:30", status: "Pending" });
  insert.run({ name: "Sandrine Mukamana", email: "sandrine@example.com", phone: "0788000003", date: "2027-01-02", time: "14:00", status: "Confirmed" });
}

if (count("products") === 0) {
  const insert = db.prepare("INSERT INTO products (name,category,price,quantity,low_stock_threshold) VALUES (@name,@category,@price,@quantity,@threshold)");
  [
    ["Wireless Mouse", "Electronics", 18, 48, 10],
    ["Notebook", "Stationery", 3.5, 8, 12],
    ["USB-C Cable", "Electronics", 12, 4, 8],
    ["Water Bottle", "Accessories", 9, 32, 10],
  ].forEach(([name, category, price, quantity, threshold]) =>
    insert.run({ name, category, price, quantity, threshold })
  );
}

if (count("students") === 0) {
  const insert = db.prepare("INSERT INTO students (name,student_number,class_name) VALUES (@name,@number,@className)");
  insert.run({ name: "Alice Niyonsaba", number: "ST-001", className: "S5 Science" });
  insert.run({ name: "Brian Mugisha", number: "ST-002", className: "S5 Science" });
  insert.run({ name: "Chantal Uwimana", number: "ST-003", className: "S5 Science" });

  const attendance = db.prepare("INSERT INTO attendance (student_id,attendance_date,status) VALUES (@studentId,@date,@status)");
  [1, 2, 3].forEach((studentId, index) =>
    attendance.run({ studentId, date: "2026-12-31", status: index === 2 ? "Late" : "Present" })
  );
}

if (count("transactions") === 0) {
  const insert = db.prepare("INSERT INTO transactions (description,amount,type,category,transaction_date) VALUES (@description,@amount,@type,@category,@date)");
  insert.run({ description: "Monthly salary", amount: 5050, type: "Income", category: "Salary", date: "2026-12-28" });
  insert.run({ description: "Groceries", amount: 320, type: "Expense", category: "Food", date: "2026-12-29" });
  insert.run({ description: "Coffee", amount: 18, type: "Expense", category: "Food", date: "2026-12-30" });
  insert.run({ description: "Internet", amount: 75, type: "Expense", category: "Utilities", date: "2026-12-31" });
}

db.exec(`
  INSERT OR IGNORE INTO categories (name)
    SELECT DISTINCT category FROM products WHERE trim(category) <> '';
  UPDATE products SET category_id = (
    SELECT id FROM categories WHERE categories.name = products.category COLLATE NOCASE
  ) WHERE category_id IS NULL;
`);

export default db;
