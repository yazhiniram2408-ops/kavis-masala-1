import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "../../data");
const STOCK_FILE = path.join(DATA_DIR, "stock.json");

function readStock(): any[] {
  try {
    return JSON.parse(fs.readFileSync(STOCK_FILE, "utf-8"));
  } catch {
    return [];
  }
}

function writeStock(stock: any[]) {
  fs.writeFileSync(STOCK_FILE, JSON.stringify(stock, null, 2), "utf-8");
}

// GET all stock
router.get("/stock", (_req, res) => {
  const stock = readStock();
  const alerts = stock.filter((p) => p.stock <= p.threshold);
  return res.json({ stock, alerts, alertCount: alerts.length });
});

// PATCH update stock quantity + threshold for a product
router.patch("/stock/:name", (req, res) => {
  const name = decodeURIComponent(req.params.name);
  const { stock, threshold } = req.body;
  const items = readStock();
  const idx = items.findIndex((p) => p.name === name);
  if (idx === -1) return res.status(404).json({ error: "Product not found" });
  if (stock !== undefined) items[idx].stock = Math.max(0, Number(stock));
  if (threshold !== undefined) items[idx].threshold = Math.max(1, Number(threshold));
  writeStock(items);
  return res.json({ success: true, item: items[idx] });
});

// POST deduct stock when order is delivered (called internally)
router.post("/stock/deduct", (req, res) => {
  const { items } = req.body;
  if (!Array.isArray(items)) return res.status(400).json({ error: "items array required" });
  const stock = readStock();
  for (const ordered of items) {
    const idx = stock.findIndex((p) => p.name === ordered.name);
    if (idx !== -1) {
      stock[idx].stock = Math.max(0, stock[idx].stock - (ordered.qty || 1));
    }
  }
  writeStock(stock);
  return res.json({ success: true });
});

export default router;
