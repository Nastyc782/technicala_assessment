"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle, BarChart3, CalendarDays, CheckCircle2, GraduationCap, LayoutDashboard,
  LogOut, Package, Pencil, Plus, Trash2, TrendingUp, Users, WalletCards, X,
} from "lucide-react";

type Tab = "dashboard" | "appointments" | "inventory" | "attendance" | "expenses" | "reports" | "users" | "settings";
type User = { id: number; name: string; email: string; role: "admin" | "staff" };
type Appointment = { id: number; customer_name: string; email: string; phone: string; appointment_date: string; appointment_time: string; status: string };
type Product = { id: number; name: string; sku: string; category: string; price: number; purchase_price: number; quantity: number; low_stock_threshold: number; image_path: string | null };
type Student = { id: number; name: string; student_number: string; class_name: string; attendance_percentage: number | null; recorded_days: number };
type Attendance = { id: number; student_id: number; attendance_date: string; status: string; name: string; student_number: string };
type Transaction = { id: number; description: string; amount: number; type: "Income" | "Expense"; category: string; transaction_date: string };
type Category = { id: number; name: string };
type Sale = { id: number; sale_number: string; total_amount: number; created_at: string };
type ManagedUser = User & { is_active: number; created_at: string };
type ReportData = {
  appointmentStatuses: { status: string; count: number }[];
  attendanceStatuses: { status: string; count: number }[];
  transactionTotals: { type: string; total: number; count: number }[];
  sales: { count: number; total: number };
  inventory: { products: number; units: number; cost_value: number; retail_value: number; out_of_stock: number; low_stock: number };
  lowStockProducts: { id: number; name: string; sku: string; quantity: number; low_stock_threshold: number }[];
  outOfStockProducts: { id: number; name: string; sku: string; quantity: number; low_stock_threshold: number }[];
  productPerformance: { id: number; name: string; sku: string; quantity: number; quantity_sold: number; sales_total: number }[];
};
type ModalState = { kind: string; id?: number; values?: Record<string, string> };
type FieldConfig = { name: string; label: string; type?: string; defaultValue?: string; required?: boolean; min?: number; step?: string; options?: string[] };

const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

async function readJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : `Request failed (${response.status}).`);
  }
  return data as T;
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [user, setUser] = useState<User | null>(null);
  const [demoCredentials, setDemoCredentials] = useState<{ email: string; password: string } | null>(null);
  const [csrfToken, setCsrfToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [uploadingImageId, setUploadingImageId] = useState<number | null>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [productCategory, setProductCategory] = useState("");
  const [transactionCategory, setTransactionCategory] = useState("");
  const [transactionFrom, setTransactionFrom] = useState("");
  const [transactionTo, setTransactionTo] = useState("");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [report, setReport] = useState<ReportData | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    let active = true;
    fetch("/api/auth/demo-credentials", { cache: "no-store" })
      .then(async response => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`Could not load local demo credentials (${response.status}).`);
        const credentials: unknown = await response.json();
        if (typeof credentials !== "object" || credentials === null ||
            !("email" in credentials) || typeof credentials.email !== "string" ||
            !("password" in credentials) || typeof credentials.password !== "string") {
          throw new Error("Local demo credentials response is invalid.");
        }
        return { email: credentials.email, password: credentials.password };
      })
      .then(credentials => {
        if (active && credentials) setDemoCredentials(credentials);
      })
      .catch(reason => {
        if (active) console.error("Unable to load local demo credentials.", reason);
      });
    return () => { active = false; };
  }, []);

  async function refresh() {
    const [a, p, s, at, t, c, sl] = await Promise.all([
      fetch("/api/appointments", { cache: "no-store" }).then(readJson<Appointment[]>),
      fetch("/api/products", { cache: "no-store" }).then(readJson<Product[]>),
      fetch("/api/students", { cache: "no-store" }).then(readJson<Student[]>),
      fetch("/api/attendance", { cache: "no-store" }).then(readJson<Attendance[]>),
      fetch("/api/transactions", { cache: "no-store" }).then(readJson<Transaction[]>),
      fetch("/api/categories", { cache: "no-store" }).then(readJson<Category[]>),
      fetch("/api/sales", { cache: "no-store" }).then(readJson<Sale[]>),
    ]);
    setAppointments(a); setProducts(p); setStudents(s); setAttendance(at);
    setTransactions(t); setCategories(c); setSales(sl);
  }

  async function loadUsers() {
    setManagedUsers(await fetch("/api/users", { cache: "no-store" }).then(readJson<ManagedUser[]>));
  }

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const session = await fetch("/api/auth/session", { cache: "no-store" }).then(readJson<{ user: User | null; csrfToken: string | null }>);
        if (!active) return;
        setCurrentDate(new Date().toISOString().slice(0, 10));
        setUser(session.user);
        setCsrfToken(session.csrfToken ?? "");
        if (session.user) await refresh();
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load the application.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => { active = false; };
  }, []);

  const filteredProducts = useMemo(() => products.filter(product =>
    (!productCategory || product.category === productCategory) &&
    (!productSearch || `${product.name} ${product.sku}`.toLowerCase().includes(productSearch.toLowerCase()))
  ), [products, productCategory, productSearch]);
  const filteredTransactions = useMemo(() => transactions.filter(transaction =>
    (!transactionCategory || transaction.category === transactionCategory) &&
    (!transactionFrom || transaction.transaction_date >= transactionFrom) &&
    (!transactionTo || transaction.transaction_date <= transactionTo)
  ), [transactions, transactionCategory, transactionFrom, transactionTo]);
  const totalIncome = transactions.filter(item => item.type === "Income").reduce((sum, item) => sum + item.amount, 0);
  const totalExpenses = transactions.filter(item => item.type === "Expense").reduce((sum, item) => sum + item.amount, 0);
  const currentMonth = currentDate.slice(0, 7);
  const monthlyIncome = transactions.filter(item => item.type === "Income" && item.transaction_date.startsWith(currentMonth)).reduce((sum, item) => sum + item.amount, 0);
  const monthlyExpenses = transactions.filter(item => item.type === "Expense" && item.transaction_date.startsWith(currentMonth)).reduce((sum, item) => sum + item.amount, 0);
  const lowStock = products.filter(product => product.quantity > 0 && product.quantity <= product.low_stock_threshold).length;
  const outOfStock = products.filter(product => product.quantity === 0).length;
  const inventoryValue = products.reduce((sum, product) => sum + product.quantity * product.purchase_price, 0);

  async function mutate(url: string, method: string, body?: unknown, close = true) {
    setError(""); setNotice("");
    try {
      const headers: Record<string, string> = {};
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (method !== "GET") headers["X-CSRF-Token"] = csrfToken;
      const response = await fetch(url, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await readJson<Record<string, unknown>>(response);
      if (url === "/api/auth/password" && typeof data.csrfToken === "string") setCsrfToken(data.csrfToken);
      await refresh();
      if (user?.role === "admin" && tab === "users") await loadUsers();
      if (close) setModal(null);
      setNotice("Saved successfully.");
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed.");
      return false;
    }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    const form = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const data = await fetch("/api/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      }).then(readJson<{ user: User; csrfToken: string }>);
      setUser(data.user); setCsrfToken(data.csrfToken);
      await refresh();
      setTab("dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sign-in failed.");
    }
  }

  async function logout() {
    setError(""); setNotice("");
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
        body: JSON.stringify({}),
      }).then(readJson<{ success: boolean }>);
      setUser(null); setCsrfToken(""); setTab("dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out.");
    }
  }

  async function uploadImage(productId: number, file: File | null) {
    if (!file) return;
    setError(""); setNotice(""); setUploadingImageId(productId);
    try {
      const form = new FormData();
      form.append("image", file);
      await fetch(`/api/products/${productId}/image`, {
        method: "POST", headers: { "X-CSRF-Token": csrfToken }, body: form,
      }).then(readJson<{ imagePath: string }>);
      await refresh();
      setNotice("Product image uploaded.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Image upload failed.");
    } finally {
      setUploadingImageId(null);
    }
  }

  async function removeImage(productId: number) {
    if (!window.confirm("Remove this product image?")) return;
    setError(""); setNotice("");
    try {
      await fetch(`/api/products/${productId}/image`, {
        method: "DELETE", headers: { "X-CSRF-Token": csrfToken },
      }).then(readJson<{ success: boolean }>);
      await refresh();
      setNotice("Product image removed.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove product image.");
    }
  }

  async function saveModal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!modal) return;
    const raw = Object.fromEntries(new FormData(event.currentTarget).entries());
    const method = modal.id ? "PATCH" : "POST";
    let url = "";
    let body: Record<string, unknown> = raw;
    switch (modal.kind) {
      case "appointment": url = modal.id ? `/api/appointments/${modal.id}` : "/api/appointments"; break;
      case "product":
        url = modal.id ? `/api/products/${modal.id}` : "/api/products";
        body = { ...raw, price: Number(raw.sellingPrice), purchasePrice: Number(raw.purchasePrice), quantity: Number(raw.quantity), threshold: Number(raw.threshold) };
        break;
      case "student": url = modal.id ? `/api/students/${modal.id}` : "/api/students"; break;
      case "attendance":
        url = modal.id ? `/api/attendance/${modal.id}` : "/api/attendance";
        body = { ...raw, studentId: Number(raw.studentId) };
        break;
      case "transaction":
        url = modal.id ? `/api/transactions/${modal.id}` : "/api/transactions";
        body = { ...raw, amount: Number(raw.amount) };
        break;
      case "sale":
        url = "/api/sales";
        body = { items: [{ productId: Number(raw.productId), quantity: Number(raw.quantity) }] };
        break;
      case "stock":
        url = "/api/stock";
        body = raw.movementType === "adjustment"
          ? { ...raw, productId: Number(raw.productId), quantityChange: Number(raw.quantity) }
          : { ...raw, productId: Number(raw.productId), quantity: Number(raw.quantity) };
        break;
      case "category": url = modal.id ? `/api/categories/${modal.id}` : "/api/categories"; break;
      case "user": url = "/api/users"; break;
      case "password": url = "/api/auth/password"; break;
      default: return;
    }
    await mutate(url, modal.kind === "password" ? "PATCH" : method, body);
  }

  async function remove(url: string, label: string) {
    if (!window.confirm(`Delete or archive this ${label}?`)) return;
    await mutate(url, "DELETE", undefined, false);
  }

  async function runReport() {
    setError(""); setReport(null);
    const query = new URLSearchParams();
    if (reportFrom) query.set("from", reportFrom);
    if (reportTo) query.set("to", reportTo);
    try {
      setReport(await fetch(`/api/reports?${query}`, { cache: "no-store" }).then(readJson<ReportData>));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not generate report.");
    }
  }

  if (loading) return <div className="loading-screen">Loading application...</div>;
  if (!user) {
    return <main className="login-shell">
      <form className="login-card" onSubmit={login}>
        <div className="brand-mark">M</div><p className="eyebrow">UNIFIED MANAGEMENT</p><h1>Welcome back</h1>
        <p className="muted">Sign in to manage appointments, inventory, attendance and expenses.</p>
        {demoCredentials && <p className="muted"><strong>Local demo email:</strong> <code>{demoCredentials.email}</code><br /><strong>Temporary password:</strong> <code>{demoCredentials.password}</code></p>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <Field label="Email"><input name="email" type="email" autoComplete="username" defaultValue={demoCredentials?.email ?? ""} required /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" defaultValue={demoCredentials?.password ?? ""} required /></Field>
        <button className="primary full-width">Sign in</button>
      </form>
    </main>;
  }

  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard /> },
    { id: "appointments", label: "Appointments", icon: <CalendarDays /> },
    { id: "inventory", label: "Inventory", icon: <Package /> },
    { id: "attendance", label: "Attendance", icon: <GraduationCap /> },
    { id: "expenses", label: "Expenses", icon: <WalletCards /> },
    { id: "reports", label: "Reports", icon: <BarChart3 /> },
    ...(user.role === "admin" ? [{ id: "users" as Tab, label: "User Management", icon: <Users /> }] : []),
    { id: "settings", label: "Settings", icon: <Pencil /> },
  ];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">M</div><span>Managely</span></div>
      <nav aria-label="Main navigation">
        {tabs.map(item => <button key={item.id} aria-label={item.label} title={item.label} className={tab === item.id ? "active" : ""} onClick={() => {
          setTab(item.id); setError(""); setNotice("");
          if (item.id === "users") loadUsers().catch(reason => setError(reason instanceof Error ? reason.message : "Could not load users."));
        }}>
          {item.icon}<span>{item.label}</span>
        </button>)}
      </nav>
      <div className="sidebar-footer">
        <div className="avatar">{user.name.split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase()}</div>
        <div><b>{user.name}</b><small>{user.role}</small></div>
        <button className="logout-button" aria-label="Log out" title="Log out" onClick={logout}><LogOut /></button>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div><p className="eyebrow">MANAGEMENT CONSOLE</p><b>{tabs.find(item => item.id === tab)?.label}</b></div><div className="top-user">{user.email}</div></header>
      {error && <div className="alert error-alert" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X /></button></div>}
      {notice && <div className="alert success-alert" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X /></button></div>}

      {tab === "dashboard" && <section>
        <div className="page-heading"><div><p className="eyebrow">OVERVIEW</p><h1>Business dashboard</h1><p className="muted">Current totals across all four modules.</p></div></div>
        <div className="stat-grid">
          <Stat label="Appointments" value={appointments.filter(item => item.status !== "Cancelled" && item.appointment_date >= currentDate).length} icon={<CalendarDays />} />
          <Stat label="Products" value={products.length} icon={<Package />} />
          <Stat label="Units in stock" value={products.reduce((sum, product) => sum + product.quantity, 0)} icon={<TrendingUp />} />
          <Stat label="Students" value={students.length} icon={<GraduationCap />} />
          <Stat label="Inventory cost value" value={money(inventoryValue)} icon={<TrendingUp />} />
          <Stat label="Low stock" value={lowStock} icon={<AlertTriangle />} />
          <Stat label="Out of stock" value={outOfStock} icon={<X />} />
          <Stat label="Income (all time)" value={money(totalIncome)} icon={<CheckCircle2 />} />
          <Stat label="Expenses (all time)" value={money(totalExpenses)} icon={<WalletCards />} />
          <Stat label="Sales total" value={money(sales.reduce((sum, sale) => sum + sale.total_amount, 0))} icon={<BarChart3 />} />
        </div>
        <div className="two-column">
          <div className="panel"><div className="panel-heading"><h2>Upcoming bookings</h2><button className="text-button" onClick={() => setTab("appointments")}>View appointments</button></div>
            <div className="table-wrap"><table><thead><tr><th>Customer</th><th>Date</th><th>Status</th></tr></thead><tbody>
              {appointments.filter(item => item.status !== "Cancelled" && item.appointment_date >= currentDate).slice(0, 5).map(item => <tr key={item.id}><td>{item.customer_name}</td><td>{item.appointment_date} {item.appointment_time}</td><td><Status value={item.status} /></td></tr>)}
            </tbody></table></div>
          </div>
          <div className="panel"><div className="panel-heading"><h2>Inventory alerts</h2><button className="text-button" onClick={() => setTab("inventory")}>View stock</button></div>
            <div className="table-wrap"><table><thead><tr><th>Product</th><th>Stock</th><th>Alert</th></tr></thead><tbody>
              {products.filter(item => item.quantity <= item.low_stock_threshold).slice(0, 5).map(item => <tr key={item.id}><td>{item.name}</td><td>{item.quantity}</td><td><Status value={item.quantity ? "Low stock" : "Out of stock"} /></td></tr>)}
            </tbody></table></div>
          </div>
        </div>
      </section>}

      {tab === "appointments" && <section>
        <PageHeading eyebrow="BOOKING MANAGEMENT" title="Appointments" onAdd={() => setModal({ kind: "appointment" })} addLabel="New appointment" />
        <div className="stat-grid compact-stats">
          <Stat label="Total" value={appointments.length} icon={<CalendarDays />} />
          <Stat label="Confirmed" value={appointments.filter(item => item.status === "Confirmed").length} icon={<CheckCircle2 />} />
          <Stat label="Pending" value={appointments.filter(item => item.status === "Pending").length} icon={<TrendingUp />} />
          <Stat label="Cancelled" value={appointments.filter(item => item.status === "Cancelled").length} icon={<X />} />
        </div>
        <div className="panel"><TableHeader title="Booking schedule" count={`${appointments.length} bookings`} /><div className="table-wrap"><table><thead><tr><th>Customer</th><th>Date</th><th>Time</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {appointments.map(item => <tr key={item.id}><td><b>{item.customer_name}</b><small>{item.email} {item.phone}</small></td><td>{item.appointment_date}</td><td>{item.appointment_time}</td><td><select aria-label={`Status for ${item.customer_name}`} className="row-select" value={item.status} onChange={event => void mutate(`/api/appointments/${item.id}`, "PATCH", { status: event.target.value }, false)}><option>Pending</option><option>Confirmed</option><option>Cancelled</option></select></td><td><RowActions edit={() => setModal({ kind: "appointment", id: item.id, values: { customerName: item.customer_name, email: item.email, phone: item.phone ?? "", date: item.appointment_date, time: item.appointment_time, status: item.status } })} remove={() => void remove(`/api/appointments/${item.id}`, "appointment")} /></td></tr>)}
        </tbody></table></div></div>
      </section>}

      {tab === "inventory" && <section>
        <PageHeading eyebrow="STOCK MANAGEMENT" title="Inventory" onAdd={() => setModal({ kind: "product" })} addLabel="Add product" />
        <div className="stat-grid compact-stats">
          <Stat label="Active products" value={products.length} icon={<Package />} />
          <Stat label="Units available" value={products.reduce((sum, product) => sum + product.quantity, 0)} icon={<TrendingUp />} />
          <Stat label="Low / out of stock" value={`${lowStock} / ${outOfStock}`} icon={<AlertTriangle />} />
          <Stat label="Stock cost value" value={money(inventoryValue)} icon={<WalletCards />} />
        </div>
        <div className="panel"><div className="panel-heading panel-tools"><h2>Products</h2><div className="toolbar">
          <input aria-label="Search products" placeholder="Search name or SKU" value={productSearch} onChange={event => setProductSearch(event.target.value)} />
          <select aria-label="Filter products by category" value={productCategory} onChange={event => setProductCategory(event.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item.id}>{item.name}</option>)}</select>
          {user.role === "admin" && <button className="text-button" onClick={() => setModal({ kind: "category" })}><Plus />Category</button>}
          <button className="small-button" onClick={() => setModal({ kind: "sale" })}>Record sale</button>
          <button className="small-button" onClick={() => setModal({ kind: "stock" })}>Stock movement</button>
        </div></div><div className="table-wrap"><table><thead><tr><th>Product / SKU</th><th>Category</th><th>Sell price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {filteredProducts.map(item => <tr key={item.id}><td className="product-identity">{item.image_path ? <Image unoptimized className="product-thumb" src={`/api/products/${item.id}/image`} width={42} height={42} alt="" onError={event => { event.currentTarget.hidden = true; }} /> : <div className="product-thumb empty-thumb"><Package /></div>}<div><b>{item.name}</b><small>{item.sku}</small></div></td><td>{item.category}</td><td>{money(item.price)}</td><td>{item.quantity}</td><td><Status value={item.quantity === 0 ? "Out of stock" : item.quantity <= item.low_stock_threshold ? "Low stock" : "Healthy"} /></td><td className="action-cell"><button className="small-button" disabled={!item.quantity} onClick={() => void mutate(`/api/products/${item.id}`, "PATCH", { saleQuantity: 1 }, false)}>Sell 1</button><ImageControls hasImage={Boolean(item.image_path)} busy={uploadingImageId === item.id} onUpload={file => void uploadImage(item.id, file)} onRemove={() => void removeImage(item.id)} /><RowActions edit={() => setModal({ kind: "product", id: item.id, values: { sku: item.sku, name: item.name, category: item.category, sellingPrice: String(item.price), purchasePrice: String(item.purchase_price), quantity: String(item.quantity), threshold: String(item.low_stock_threshold) } })} remove={() => void remove(`/api/products/${item.id}`, "product")} /></td></tr>)}
        </tbody></table></div></div>
        <div className="two-column gap-top">
          <div className="panel"><TableHeader title="Recent sales" count={`${sales.length} recorded`} /><div className="table-wrap"><table><thead><tr><th>Receipt</th><th>Date</th><th>Total</th><th>Action</th></tr></thead><tbody>{sales.slice(0, 8).map(sale => <tr key={sale.id}><td>{sale.sale_number}</td><td>{sale.created_at}</td><td>{money(sale.total_amount)}</td><td><a className="text-link" href={`/api/sales/${sale.id}/receipt`} target="_blank" rel="noreferrer">Print receipt</a></td></tr>)}</tbody></table></div></div>
          {user.role === "admin" && <div className="panel"><TableHeader title="Categories" count={`${categories.length} categories`} /><div className="table-wrap"><table><thead><tr><th>Name</th><th>Actions</th></tr></thead><tbody>{categories.map(category => <tr key={category.id}><td>{category.name}</td><td><RowActions edit={() => setModal({ kind: "category", id: category.id, values: { name: category.name } })} remove={() => void remove(`/api/categories/${category.id}`, "category")} /></td></tr>)}</tbody></table></div></div>}
        </div>
      </section>}

      {tab === "attendance" && <section>
        <PageHeading eyebrow="STUDENT MONITORING" title="Attendance" onAdd={() => setModal({ kind: "attendance" })} addLabel="Record attendance" />
        <div className="stat-grid compact-stats"><Stat label="Students" value={students.length} icon={<Users />} /><Stat label="Present today" value={attendance.filter(item => item.attendance_date === currentDate && item.status === "Present").length} icon={<CheckCircle2 />} /><Stat label="Absent today" value={attendance.filter(item => item.attendance_date === currentDate && item.status === "Absent").length} icon={<X />} /><Stat label="Late today" value={attendance.filter(item => item.attendance_date === currentDate && item.status === "Late").length} icon={<TrendingUp />} /></div>
        <div className="panel"><div className="panel-heading"><h2>Student records</h2><button className="text-button" onClick={() => setModal({ kind: "student" })}><Plus />Register student</button></div><div className="table-wrap"><table><thead><tr><th>Name / Number</th><th>Class</th><th>Recorded days</th><th>Attendance %</th><th>Actions</th></tr></thead><tbody>
          {students.map(student => <tr key={student.id}><td><b>{student.name}</b><small>{student.student_number}</small></td><td>{student.class_name}</td><td>{student.recorded_days}</td><td><div className="progress"><span style={{ width: `${student.attendance_percentage ?? 0}%` }} /></div>{student.attendance_percentage ?? 0}%</td><td><RowActions edit={() => setModal({ kind: "student", id: student.id, values: { name: student.name, studentNumber: student.student_number, className: student.class_name } })} remove={() => void remove(`/api/students/${student.id}`, "student and their attendance records")} /></td></tr>)}
        </tbody></table></div></div>
        <div className="panel gap-top"><TableHeader title="Attendance records" count={`${attendance.length} entries`} /><div className="table-wrap"><table><thead><tr><th>Student</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{attendance.slice(0, 50).map(item => <tr key={item.id}><td>{item.name} <small>{item.student_number}</small></td><td>{item.attendance_date}</td><td><Status value={item.status} /></td><td><RowActions edit={() => setModal({ kind: "attendance", id: item.id, values: { studentId: String(item.student_id), date: item.attendance_date, status: item.status } })} remove={() => void remove(`/api/attendance/${item.id}`, "attendance record")} /></td></tr>)}</tbody></table></div></div>
      </section>}

      {tab === "expenses" && <section>
        <PageHeading eyebrow="PERSONAL FINANCE" title="Income and expenses" onAdd={() => setModal({ kind: "transaction" })} addLabel="Add transaction" />
        <div className="stat-grid compact-stats"><Stat label="Income this month" value={money(monthlyIncome)} icon={<TrendingUp />} /><Stat label="Expenses this month" value={money(monthlyExpenses)} icon={<WalletCards />} /><Stat label="Monthly balance" value={money(monthlyIncome - monthlyExpenses)} icon={<CheckCircle2 />} /></div>
        <div className="panel"><div className="panel-heading panel-tools"><h2>Transactions</h2><div className="toolbar">
          <select aria-label="Filter transactions by category" value={transactionCategory} onChange={event => setTransactionCategory(event.target.value)}><option value="">All categories</option>{Array.from(new Set(transactions.map(item => item.category))).sort().map(item => <option key={item}>{item}</option>)}</select>
          <label className="filter-field">From <input type="date" value={transactionFrom} onChange={event => setTransactionFrom(event.target.value)} /></label>
          <label className="filter-field">To <input type="date" value={transactionTo} onChange={event => setTransactionTo(event.target.value)} /></label>
        </div></div><div className="table-wrap"><table><thead><tr><th>Description</th><th>Category</th><th>Date</th><th>Type</th><th>Amount</th><th>Actions</th></tr></thead><tbody>
          {filteredTransactions.map(item => <tr key={item.id}><td>{item.description}</td><td>{item.category}</td><td>{item.transaction_date}</td><td><Status value={item.type} /></td><td className={item.type === "Income" ? "income" : "expense"}>{item.type === "Income" ? "+" : "-"}{money(item.amount)}</td><td><RowActions edit={() => setModal({ kind: "transaction", id: item.id, values: { description: item.description, amount: String(item.amount), type: item.type, category: item.category, date: item.transaction_date } })} remove={() => void remove(`/api/transactions/${item.id}`, "transaction")} /></td></tr>)}
        </tbody></table></div></div>
      </section>}

      {tab === "reports" && <section>
        <div className="page-heading"><div><p className="eyebrow">BUSINESS REPORTING</p><h1>Reports</h1><p className="muted">Generate date-range summaries from persisted module records.</p></div></div>
        <div className="panel report-panel"><div className="toolbar"><label className="filter-field">From <input type="date" value={reportFrom} onChange={event => setReportFrom(event.target.value)} /></label><label className="filter-field">To <input type="date" value={reportTo} onChange={event => setReportTo(event.target.value)} /></label><button className="primary" onClick={() => void runReport()}><BarChart3 />Generate report</button></div></div>
        {report && <div className="gap-top">
          <div className="stat-grid">
            <Stat label="Products" value={report.inventory.products} icon={<Package />} />
            <Stat label="Units in stock" value={report.inventory.units} icon={<TrendingUp />} />
            <Stat label="Inventory cost value" value={money(report.inventory.cost_value)} icon={<WalletCards />} />
            <Stat label="Sales total" value={`${report.sales.count} · ${money(report.sales.total)}`} icon={<BarChart3 />} />
            <Stat label="Low stock" value={report.inventory.low_stock} icon={<AlertTriangle />} />
            <Stat label="Out of stock" value={report.inventory.out_of_stock} icon={<X />} />
          </div>
          <div className="two-column">
            <SummaryPanel title="Appointments" rows={report.appointmentStatuses} />
            <SummaryPanel title="Attendance" rows={report.attendanceStatuses} />
            <SummaryPanel title="Income and expenses" rows={report.transactionTotals.map(row => ({ status: row.type, count: row.count, total: row.total }))} showTotal />
          </div>
          <div className="two-column gap-top">
            <ProductSummary title="Low-stock products" products={report.lowStockProducts} />
            <ProductSummary title="Out-of-stock products" products={report.outOfStockProducts} />
          </div>
          <div className="panel gap-top"><TableHeader title="Product performance" count={`${report.productPerformance.length} products`} /><div className="table-wrap"><table><thead><tr><th>Product / SKU</th><th>Qty sold</th><th>Sales total</th><th>Current stock</th></tr></thead><tbody>{report.productPerformance.map(product => <tr key={product.id}><td>{product.name}<small>{product.sku}</small></td><td>{product.quantity_sold}</td><td>{money(product.sales_total)}</td><td>{product.quantity}</td></tr>)}</tbody></table></div></div>
        </div>}
      </section>}

      {tab === "users" && user.role === "admin" && <section>
        <PageHeading eyebrow="ACCESS CONTROL" title="User management" onAdd={() => setModal({ kind: "user" })} addLabel="Create user" />
        <div className="panel"><TableHeader title="Application users" count={`${managedUsers.length} accounts`} /><div className="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>{managedUsers.map(item => <tr key={item.id}><td>{item.name}</td><td>{item.email}</td><td>{item.role}</td><td><Status value={item.is_active ? "Active" : "Disabled"} /></td><td><button className="small-button" disabled={item.id === user.id || (!item.is_active && item.role === "admin")} onClick={() => void mutate(`/api/users/${item.id}`, "PATCH", { isActive: !item.is_active }, false)}>{item.is_active ? "Disable" : "Enable"}</button></td></tr>)}</tbody></table></div></div>
      </section>}

      {tab === "settings" && <section>
        <div className="page-heading"><div><p className="eyebrow">ACCOUNT</p><h1>Settings</h1><p className="muted">Manage your sign-in credentials and session.</p></div></div>
        <div className="panel settings-panel"><h2>Signed in as {user.name}</h2><p>{user.email} · {user.role}</p><button className="primary" onClick={() => setModal({ kind: "password" })}>Change password</button><button className="small-button" onClick={() => void logout()}><LogOut /> Sign out</button></div>
      </section>}
    </main>

    {modal && <Modal title={modalTitle(modal.kind, Boolean(modal.id))} onClose={() => setModal(null)} error={error}>
      {modal.kind === "sale"
        ? <SaleForm products={products} onSubmit={items => mutate("/api/sales", "POST", { items })} />
        : <DataForm fields={fieldsFor(modal, categories, students, products, currentDate)} onSubmit={saveModal} submitLabel={modalSubmitLabel(modal.kind, Boolean(modal.id))} />}
    </Modal>}
  </div>;
}

function modalTitle(kind: string, editing: boolean) {
  const labels: Record<string, string> = {
    appointment: "Appointment", product: "Product", student: "Student", attendance: "Attendance",
    transaction: "Transaction", sale: "Sale", stock: "Stock movement",
    category: "Category", user: "User", password: "Change password",
  };
  if (kind === "password") return labels[kind];
  if (kind === "sale") return "Record sale";
  return `${editing && kind !== "password" ? "Edit" : "New"} ${labels[kind] ?? "record"}`;
}

function modalSubmitLabel(kind: string, editing: boolean) {
  if (kind === "password") return "Update password";
  if (kind === "sale") return "Complete sale";
  if (kind === "stock") return "Save stock movement";
  return editing ? "Save changes" : "Save";
}

function fieldsFor(modal: ModalState, categories: Category[], students: Student[], products: Product[], currentDate: string): FieldConfig[] {
  const values = modal.values ?? {};
  const value = (name: string, fallback = "") => values[name] ?? fallback;
  switch (modal.kind) {
    case "appointment": return [
      { name: "customerName", label: "Customer name", defaultValue: value("customerName"), required: true },
      { name: "email", label: "Email", type: "email", defaultValue: value("email"), required: true },
      { name: "phone", label: "Phone", defaultValue: value("phone") },
      { name: "date", label: "Date", type: "date", defaultValue: value("date", currentDate), required: true },
      { name: "time", label: "Time", type: "time", defaultValue: value("time", "09:00"), required: true },
      { name: "status", label: "Status", type: "select", defaultValue: value("status", "Pending"), options: ["Pending", "Confirmed", "Cancelled"] },
    ];
    case "product": return [
      { name: "sku", label: "SKU / code", defaultValue: value("sku"), required: true },
      { name: "name", label: "Product name", defaultValue: value("name"), required: true },
      { name: "category", label: "Category", type: "select", defaultValue: value("category", categories[0]?.name ?? ""), options: categories.map(item => item.name), required: true },
      { name: "sellingPrice", label: "Selling price", type: "number", min: 0, step: "0.01", defaultValue: value("sellingPrice", "0"), required: true },
      { name: "purchasePrice", label: "Purchase price", type: "number", min: 0, step: "0.01", defaultValue: value("purchasePrice", "0"), required: true },
      { name: "quantity", label: "Quantity", type: "number", min: 0, step: "1", defaultValue: value("quantity", "0"), required: true },
      { name: "threshold", label: "Low-stock threshold", type: "number", min: 0, step: "1", defaultValue: value("threshold", "5"), required: true },
    ];
    case "student": return [
      { name: "name", label: "Full name", defaultValue: value("name"), required: true },
      { name: "studentNumber", label: "Student number", defaultValue: value("studentNumber"), required: true },
      { name: "className", label: "Class", defaultValue: value("className"), required: true },
    ];
    case "attendance": return [
      { name: "studentId", label: "Student", type: "select", defaultValue: value("studentId"), options: students.map(item => `${item.id}|${item.name} (${item.student_number})`), required: true },
      { name: "date", label: "Date", type: "date", defaultValue: value("date", currentDate), required: true },
      { name: "status", label: "Status", type: "select", defaultValue: value("status", "Present"), options: ["Present", "Absent", "Late"] },
    ];
    case "transaction": return [
      { name: "description", label: "Description", defaultValue: value("description"), required: true },
      { name: "amount", label: "Amount", type: "number", min: 0.01, step: "0.01", defaultValue: value("amount"), required: true },
      { name: "type", label: "Type", type: "select", defaultValue: value("type", "Expense"), options: ["Expense", "Income"] },
      { name: "category", label: "Category", defaultValue: value("category"), required: true },
      { name: "date", label: "Date", type: "date", defaultValue: value("date", currentDate), required: true },
    ];
    case "sale": return [];
    case "stock": return [
      { name: "productId", label: "Product", type: "select", options: products.map(item => `${item.id}|${item.name} - ${item.quantity} in stock`), required: true },
      { name: "movementType", label: "Operation", type: "select", options: ["stock_in", "stock_out", "adjustment"], defaultValue: "stock_in" },
      { name: "quantity", label: "Quantity (adjustments may be negative)", type: "number", step: "1", defaultValue: "1", required: true },
      { name: "notes", label: "Notes" },
    ];
    case "category": return [{ name: "name", label: "Category name", defaultValue: value("name"), required: true }];
    case "user": return [
      { name: "name", label: "Full name", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "password", label: "Temporary password (12+ characters)", type: "password", required: true },
      { name: "role", label: "Role", type: "select", options: ["staff", "admin"], defaultValue: "staff" },
    ];
    case "password": return [
      { name: "currentPassword", label: "Current password", type: "password", required: true },
      { name: "newPassword", label: "New password (12+ characters)", type: "password", required: true },
    ];
    default: return [];
  }
}

function DataForm({ fields, onSubmit, submitLabel }: { fields: FieldConfig[]; onSubmit: (event: FormEvent<HTMLFormElement>) => void; submitLabel: string }) {
  return <form onSubmit={onSubmit}><div className="form-grid">
    {fields.map(field => <Field key={field.name} label={field.label}>
      {field.type === "select" ? <select name={field.name} defaultValue={field.defaultValue ?? field.options?.[0]?.split("|")[0] ?? ""} required={field.required}>
        {!field.required && <option value="">Select an option</option>}
        {field.options?.map(option => {
          const [optionValue, ...rest] = option.split("|");
          return <option key={option} value={rest.length ? optionValue : option}>{rest.length ? rest.join("|") : option}</option>;
        })}
      </select> : <input name={field.name} type={field.type ?? "text"} defaultValue={field.defaultValue} required={field.required} min={field.min} step={field.step} autoComplete={field.type === "password" ? "new-password" : undefined} />}
    </Field>)}
  </div><button className="primary form-submit">{submitLabel}</button></form>;
}

function SaleForm({ products, onSubmit }: { products: Product[]; onSubmit: (items: { productId: number; quantity: number }[]) => Promise<boolean> }) {
  const [lines, setLines] = useState([0]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const items = lines.flatMap(line => {
      const productId = Number(form.get(`product-${line}`));
      const quantity = Number(form.get(`quantity-${line}`));
      return Number.isSafeInteger(productId) && productId > 0 && Number.isSafeInteger(quantity) && quantity > 0
        ? [{ productId, quantity }]
        : [];
    });
    if (items.length) void onSubmit(items);
  }
  return <form onSubmit={submit}>
    {lines.map((line, index) => <div className="sale-line" key={line}>
      <Field label={`Product ${index + 1}`}><select name={`product-${line}`} required={index === 0} defaultValue="">
        <option value="">Select product</option>
        {products.filter(item => item.quantity > 0).map(item => <option key={item.id} value={item.id}>{item.name} ({item.quantity} available)</option>)}
      </select></Field>
      <Field label="Quantity"><input name={`quantity-${line}`} type="number" min="1" step="1" defaultValue="1" /></Field>
      {lines.length > 1 && <button type="button" className="small-button danger-button" aria-label="Remove item" onClick={() => setLines(lines.filter(value => value !== line))}><Trash2 /></button>}
    </div>)}
    <button type="button" className="text-button" onClick={() => setLines([...lines, Math.max(...lines) + 1])}><Plus />Add another product</button>
    <button className="primary form-submit">Complete sale</button>
  </form>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function PageHeading({ eyebrow, title, onAdd, addLabel }: { eyebrow: string; title: string; onAdd: () => void; addLabel: string }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div><button className="primary" onClick={onAdd}><Plus />{addLabel}</button></div>;
}

function TableHeader({ title, count }: { title: string; count: string }) {
  return <div className="panel-heading"><h2>{title}</h2><span>{count}</span></div>;
}

function SummaryPanel({ title, rows, showTotal = false }: { title: string; rows: { status: string; count: number; total?: number }[]; showTotal?: boolean }) {
  return <div className="panel"><TableHeader title={title} count={`${rows.reduce((sum, row) => sum + row.count, 0)} records`} /><div className="table-wrap"><table><thead><tr><th>Type</th><th>Count</th>{showTotal && <th>Total</th>}</tr></thead><tbody>{rows.map(row => <tr key={row.status}><td>{row.status}</td><td>{row.count}</td>{showTotal && <td>{money(row.total ?? 0)}</td>}</tr>)}</tbody></table></div></div>;
}

function ProductSummary({ title, products }: { title: string; products: ReportData["lowStockProducts"] }) {
  return <div className="panel"><TableHeader title={title} count={`${products.length} products`} /><div className="table-wrap"><table><thead><tr><th>Product / SKU</th><th>Stock</th><th>Threshold</th></tr></thead><tbody>{products.map(product => <tr key={product.id}><td>{product.name}<small>{product.sku}</small></td><td>{product.quantity}</td><td>{product.low_stock_threshold}</td></tr>)}</tbody></table></div></div>;
}

function Stat({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return <div className="stat-card"><div className="stat-icon">{icon}</div><div><small>{label}</small><strong>{value}</strong></div></div>;
}

function Status({ value }: { value: string }) {
  const type = value.toLowerCase().replace(/\s+/g, "-");
  return <span className={`status ${type}`}>{value}</span>;
}

function RowActions({ edit, remove }: { edit: () => void; remove: () => void }) {
  return <div className="row-actions"><button className="small-button" aria-label="Edit" title="Edit" onClick={edit}><Pencil /></button><button className="small-button danger-button" aria-label="Delete or archive" title="Delete or archive" onClick={remove}><Trash2 /></button></div>;
}

function ImageControls({ hasImage, busy, onUpload, onRemove }: { hasImage: boolean; busy: boolean; onUpload: (file: File | null) => void; onRemove: () => void }) {
  return <div className="image-controls"><label className="small-button">{busy ? "Uploading..." : "Image"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => { onUpload(event.target.files?.[0] ?? null); event.currentTarget.value = ""; }} /></label>{hasImage && <button className="small-button danger-button" title="Remove image" aria-label="Remove image" onClick={onRemove}><Trash2 /></button>}</div>;
}

function Modal({ title, error, onClose, children }: { title: string; error: string; onClose: () => void; children: ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><h2 id="modal-title">{title}</h2><button onClick={onClose} aria-label="Close dialog"><X /></button></div>{error && <div className="form-error" role="alert">{error}</div>}<div className="form-content">{children}</div></div>
  </div>;
}
