import { Router, type IRouter } from "express";
import healthRouter from "./health";
import ordersRouter from "./orders";
import paymentsRouter from "./payments";
import stockRouter from "./stock";

const router: IRouter = Router();

router.use(healthRouter);
router.use(ordersRouter);
router.use("/payments", paymentsRouter);
router.use(stockRouter);

export default router;
