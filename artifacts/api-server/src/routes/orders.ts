import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "../../data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ORDERS_FILE)) fs.writeFileSync(ORDERS_FILE, "[]", "utf-8");
}

function readOrders(): any[] {
  ensureDataDir();
  try {
    return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function writeOrders(orders: any[]) {
  ensureDataDir();
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), "utf-8");
}

// Create order
router.post("/orders", (req, res) => {
  const { customerName, phone, address, items, total, paymentMethod, paymentId } = req.body;

  if (!customerName || !phone || !address || !items || !total) {
    return res.status(400).json({ error: "All fields are required" });
  }

  const orders = readOrders();
  const orderId = `KM${Date.now()}`;
  const newOrder = {
    orderId,
    customerName,
    phone,
    address,
    items,
    total,
    paymentMethod: paymentMethod || "COD",
    paymentId: paymentId || null,
    status: "Pending",
    notes: "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  orders.push(newOrder);
  writeOrders(orders);

  req.log.info({ orderId, paymentMethod }, "New order placed");
  return res.status(201).json({ success: true, orderId, order: newOrder });
});

// Statistics endpoint — must come BEFORE /:orderId
router.get("/orders/stats", (req, res) => {
  const orders = readOrders();
  const now = new Date();

  const startOfDay = new Date(now); startOfDay.setHours(0,0,0,0);
  const startOfWeek = new Date(now); startOfWeek.setDate(now.getDate() - now.getDay()); startOfWeek.setHours(0,0,0,0);
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const active = orders.filter(o => o.status !== "Cancelled");

  // Status breakdown
  const byStatus: Record<string, number> = {};
  for (const o of orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;

  // Payment breakdown
  const byPayment: Record<string, { count: number; revenue: number }> = {};
  for (const o of active) {
    const pm = o.paymentMethod || "COD";
    if (!byPayment[pm]) byPayment[pm] = { count: 0, revenue: 0 };
    byPayment[pm].count++;
    byPayment[pm].revenue += o.total || 0;
  }

  // Top products
  const productMap: Record<string, { qty: number; revenue: number }> = {};
  for (const o of active) {
    for (const item of (o.items || [])) {
      if (!productMap[item.name]) productMap[item.name] = { qty: 0, revenue: 0 };
      productMap[item.name].qty += item.qty || 1;
      productMap[item.name].revenue += (item.price || 0) * (item.qty || 1);
    }
  }
  const topProducts = Object.entries(productMap)
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 8);

  // Period counts
  const todayOrders = orders.filter(o => new Date(o.createdAt) >= startOfDay);
  const weekOrders  = orders.filter(o => new Date(o.createdAt) >= startOfWeek);
  const monthOrders = orders.filter(o => new Date(o.createdAt) >= startOfMonth);

  // Last 14 days trend
  const trendMap: Record<string, { orders: number; revenue: number }> = {};
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    trendMap[key] = { orders: 0, revenue: 0 };
  }
  for (const o of active) {
    const key = new Date(o.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    if (trendMap[key]) { trendMap[key].orders++; trendMap[key].revenue += o.total || 0; }
  }

  const totalRevenue = active.reduce((s, o) => s + (o.total || 0), 0);
  const avgOrder = active.length ? Math.round(totalRevenue / active.length) : 0;

  return res.json({
    totals: {
      all: orders.length,
      today: todayOrders.length,
      week: weekOrders.length,
      month: monthOrders.length,
      revenue: totalRevenue,
      avgOrder,
    },
    byStatus,
    byPayment,
    topProducts,
    trend: Object.entries(trendMap).map(([date, v]) => ({ date, ...v })),
  });
});

// CSV Export — must come BEFORE /:orderId
router.get("/orders/export", (req, res) => {
  const orders = readOrders();
  const sorted = [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const csvRows = [
    ["Order ID", "Customer Name", "Phone", "Address", "Items", "Total (₹)", "Payment", "Status", "Notes", "Date"].join(","),
    ...sorted.map((o) => {
      const itemsStr = (o.items || [])
        .map((i: any) => `${i.name} x${i.qty}`)
        .join("; ");
      const date = new Date(o.createdAt).toLocaleString("en-IN");
      return [
        o.orderId,
        `"${o.customerName}"`,
        o.phone,
        `"${o.address}"`,
        `"${itemsStr}"`,
        o.total,
        o.paymentMethod || "COD",
        o.status,
        `"${o.notes || ""}"`,
        `"${date}"`,
      ].join(",");
    }),
  ].join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="kavis-masala-orders-${Date.now()}.csv"`);
  return res.send(csvRows);
});

// Get all orders (admin)
router.get("/orders", (req, res) => {
  const orders = readOrders();
  const sorted = [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  return res.json({ orders: sorted, total: sorted.length });
});

// Get single order (customer tracking)
router.get("/orders/:orderId", (req, res) => {
  const { orderId } = req.params;
  const orders = readOrders();
  const order = orders.find((o) => o.orderId === orderId.toUpperCase());
  if (!order) return res.status(404).json({ error: "Order not found" });
  return res.json({ order });
});

// Update status
router.patch("/orders/:orderId/status", (req, res) => {
  const { orderId } = req.params;
  const { status } = req.body;

  if (!["Pending", "Confirmed", "Packed", "Shipped", "Delivered", "Cancelled"].includes(status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  const orders = readOrders();
  const idx = orders.findIndex((o) => o.orderId === orderId);
  if (idx === -1) return res.status(404).json({ error: "Order not found" });

  orders[idx].status = status;
  orders[idx].updatedAt = new Date().toISOString();
  writeOrders(orders);

  return res.json({ success: true, order: orders[idx] });
});

// Update notes (admin delivery notes)
router.patch("/orders/:orderId/notes", (req, res) => {
  const { orderId } = req.params;
  const { notes } = req.body;

  const orders = readOrders();
  const idx = orders.findIndex((o) => o.orderId === orderId);
  if (idx === -1) return res.status(404).json({ error: "Order not found" });

  orders[idx].notes = notes || "";
  orders[idx].updatedAt = new Date().toISOString();
  writeOrders(orders);

  return res.json({ success: true, order: orders[idx] });
});

export default router;
