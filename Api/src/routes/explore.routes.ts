import { Router } from "express";
import { ExploreController } from "../controllers/explore.controller";
import { optionalAuthMiddleware } from '../middlewares/auth.middleware';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const router = Router();
const controller = new ExploreController();

router.get("/feed", optionalAuthMiddleware, controller.getFeed);
router.get('/opening-status',controller.openingStatus);
router.post('/engagement',optionalAuthMiddleware,rateLimit({
  windowMs:60_000,limit:60,standardHeaders:'draft-8',legacyHeaders:false,
  keyGenerator:req=>req.user ? `user:${req.user.id}` : ipKeyGenerator(req.ip ?? 'unknown'),
}),controller.recordEngagement);

export default router;
