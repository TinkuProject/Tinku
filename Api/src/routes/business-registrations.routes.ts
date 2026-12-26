import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth.middleware';
import { checkUploadLength, entityCreateUpload, mediaUpload } from '../middlewares/entity-create-upload.middleware';
import { RegistrarsController } from '../controllers/registrars.controller';
import { RequestHandler } from 'express';

const capture:RequestHandler=(req,res,next)=>{
  const capability=req.method==='POST'?'registration.create':'registration.edit_assigned';
  if (req.user?.role!=='registrar' || !req.user.permissions.includes(capability)) {
    res.status(403).json({error:'Forbidden'});return;
  }
  next();
};
const evidence:RequestHandler=(req,res,next)=>{
  if (req.user?.role==='registrar' && !req.user.permissions.includes('registration.attach_evidence')) {
    res.status(403).json({error:'Forbidden'});return;
  }
  if (!['registrar','admin','master'].includes(req.user?.role??'')) {
    res.status(403).json({error:'Forbidden'});return;
  }
  next();
};

const router=Router();
const controller=new RegistrarsController();
router.use(authMiddleware);
router.get('/',controller.listRegistrations);
router.post('/',capture,...entityCreateUpload,controller.createDraft);
router.get('/:id',controller.detail);
router.put('/:id',capture,...entityCreateUpload,controller.updateDraft);
router.post('/:id/submit',controller.submit);
router.post('/:id/sync-published',controller.syncPublished);
router.post('/:id/review',controller.review);
router.patch('/:id/assignment',controller.reassign);
router.post('/:id/evidence',evidence,checkUploadLength,mediaUpload.single('file'),controller.attachEvidence);
router.get('/:id/evidence/:assetId',controller.evidenceUrl);
export default router;
