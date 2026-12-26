import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.middleware';
import { RegistrarsController } from '../controllers/registrars.controller';

const router=Router();
const controller=new RegistrarsController();
router.use(authMiddleware);
router.get('/me',controller.current);
router.get('/managers',controller.managers);
router.get('/',controller.list);
router.post('/',controller.create);
router.patch('/:id',controller.update);
export default router;
