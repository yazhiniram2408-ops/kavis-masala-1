import { Router } from "express";
import crypto from "crypto";

const router = Router();

function getRazorpay() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  const Razorpay = require("razorpay");
  return { instance: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId, keySecret };
}

router.get("/config", (_req, res) => {
  const rz = getRazorpay();
  return res.json({
    razorpayEnabled: !!rz,
    razorpayKeyId: rz?.keyId || null,
    ownerUpiId: process.env.OWNER_UPI_ID || "kavismasala@upi",
    ownerName: process.env.OWNER_NAME || "Kavis Masala",
  });
});

router.post("/create-razorpay-order", async (req, res) => {
  const rz = getRazorpay();
  if (!rz) {
    return res.status(503).json({ error: "Razorpay not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET." });
  }

  const { amount } = req.body;
  if (!amount || amount < 1) {
    return res.status(400).json({ error: "Invalid amount" });
  }

  try {
    const order = await rz.instance.orders.create({
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: `km_${Date.now()}`,
    });
    return res.json({ razorpayOrderId: order.id, keyId: rz.keyId, amount, currency: "INR" });
  } catch (err: any) {
    req.log.error({ err }, "Razorpay order creation failed");
    return res.status(500).json({ error: "Payment gateway error" });
  }
});

router.post("/verify-razorpay", (req, res) => {
  const rz = getRazorpay();
  if (!rz) return res.status(503).json({ error: "Razorpay not configured" });

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: "Missing payment details" });
  }

  const hmac = crypto.createHmac("sha256", rz.keySecret);
  hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
  const expectedSig = hmac.digest("hex");

  if (expectedSig !== razorpay_signature) {
    return res.status(400).json({ error: "Payment verification failed" });
  }

  return res.json({ verified: true, paymentId: razorpay_payment_id });
});

export default router;
