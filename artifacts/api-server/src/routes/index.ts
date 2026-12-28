import { Router, type IRouter } from "express";
import autoSchool55Router from "./auto-school-55";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(healthRouter);
router.use(autoSchool55Router);

export default router;
