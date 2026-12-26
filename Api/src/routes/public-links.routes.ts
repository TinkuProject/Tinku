import { Router } from 'express';
import { PublicLinksController } from '../controllers/public-links.controller';

const router = Router();
const controller = new PublicLinksController();
router.get('/:type/:id', controller.getProfile);
export default router;
