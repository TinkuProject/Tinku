import { Request, Response } from 'express';
import { z } from 'zod';
import { RegistrarsService } from '../services/registrars.service';
import { BusinessRegistrationsService } from '../services/business-registrations.service';
import { handleError } from '../utils/handleError';
import { registrarCreateSchema, registrarUpdateSchema, registrationAssignmentSchema, registrationDraftSchema,
  registrationIdSchema, registrationReviewSchema, registrationVersionSchema } from '../validation/registrars.validation';

export class RegistrarsController {
  private workers=new RegistrarsService();
  private registrations=new BusinessRegistrationsService();
  private action(work:(req:Request)=>Promise<unknown>,status=200) {
    return async(req:Request,res:Response):Promise<void>=>{
      try {res.status(status).json(await work(req));} catch(error) {handleError(res,error,req);}
    };
  }
  current=this.action(req=>this.workers.current(req.user!));
  list=this.action(req=>this.workers.list(req.user!));
  managers=this.action(req=>this.workers.managers(req.user!));
  create=this.action(req=>this.workers.create(req.user!,registrarCreateSchema.parse(req.body)),201);
  update=this.action(req=>this.workers.update(req.user!,z.string().uuid().parse(req.params.id),registrarUpdateSchema.parse(req.body)));
  listRegistrations=this.action(req=>this.registrations.list(req.user!,z.coerce.number().int().positive().optional().parse(req.query.before)));
  detail=this.action(req=>this.registrations.detail(req.user!,registrationIdSchema.parse(req.params).id));
  createDraft=this.action(req=>this.registrations.save(req,registrationDraftSchema.parse(req.body)),201);
  updateDraft=this.action(req=>this.registrations.save(req,registrationDraftSchema.parse(req.body),registrationIdSchema.parse(req.params).id));
  submit=this.action(req=>this.registrations.submit(req.user!,registrationIdSchema.parse(req.params).id,registrationVersionSchema.parse(req.body).version));
  syncPublished=this.action(req=>this.registrations.syncPublished(req.user!,registrationIdSchema.parse(req.params).id,registrationVersionSchema.parse(req.body).version));
  review=this.action(req=>{
    const input=registrationReviewSchema.parse(req.body);
    return this.registrations.review(req.user!,registrationIdSchema.parse(req.params).id,input.version,input.approved,input.comment);
  });
  reassign=this.action(req=>{
    const input=registrationAssignmentSchema.parse(req.body);
    return this.registrations.reassign(req.user!,registrationIdSchema.parse(req.params).id,input.version,input.assigned_to);
  });
  attachEvidence=this.action(req=>this.registrations.attachEvidence(req.user!,registrationIdSchema.parse(req.params).id,req.file),201);
  evidenceUrl=this.action(req=>this.registrations.evidenceUrl(req.user!,registrationIdSchema.parse(req.params).id,z.coerce.number().int().positive().parse(req.params.assetId)));
}
