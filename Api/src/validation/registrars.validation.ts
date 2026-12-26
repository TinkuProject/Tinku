import { z } from 'zod';
import { ACCESS_POLICY } from '../generated/access-policy';
import { adminCreateUserSchema } from './auth.validation';
import { createBusinessSchema } from './businesses.validation';
import { createOpeningHourSchema } from './opening-hours.validation';
import { createSocialLinkSchema } from './social-links.validation';

const capability = z.enum(Object.keys(ACCESS_POLICY.capabilities) as [string, ...string[]]);
export const registrarCapabilities = z.array(capability).max(5).transform(values => [...new Set([...ACCESS_POLICY.required, ...values])]);
export const registrarCreateSchema = adminCreateUserSchema.omit({ role: true, status: true, email_verified: true }).extend({
  manager_id: z.string().uuid().optional(), capabilities: registrarCapabilities.default([...ACCESS_POLICY.defaults]),
}).strict();
export const registrarUpdateSchema = z.object({
  capabilities: registrarCapabilities.optional(),
  status: z.enum(['active', 'suspended']).optional(),
  manager_id: z.string().uuid().optional(),
}).strict();
export const registrationIdSchema = z.object({ id: z.coerce.number().int().positive() });
export const registrationVersionSchema = z.object({version: z.number().int().positive()}).strict();
export const registrationReviewSchema = registrationVersionSchema.extend({
  approved: z.boolean(), comment: z.string().trim().min(1).max(500),
});
export const registrationAssignmentSchema = registrationVersionSchema.extend({assigned_to: z.string().uuid()});
export const registrationDraftSchema = z.object({
  data: createBusinessSchema.strict().transform(data=>({...data,name:data.name.trim(),address:data.address.trim()})).superRefine((data,ctx)=>{
    if(data.name.length<2)ctx.addIssue({code:'custom',path:['name'],message:'El nombre debe tener al menos dos caracteres'});
    if(data.address.length<3)ctx.addIssue({code:'custom',path:['address'],message:'La dirección debe tener al menos tres caracteres'});
  }),
  details: z.object({
    hours: z.array(createOpeningHourSchema.omit({entity_type:true, entity_id:true})).max(21).default([]).superRefine((hours,ctx)=>{
      for(let index=0;index<hours.length;index++) {
        const current=hours[index]!;
        if(hours.slice(0,index).some(previous=>previous.week_day===current.week_day && previous.start_time<current.end_time && current.start_time<previous.end_time)) {
          ctx.addIssue({code:'custom',message:'Los horarios del mismo día no pueden superponerse',path:[index]});
        }
      }
    }),
    socials: z.array(createSocialLinkSchema.omit({business_id:true})).max(10).default([]),
  }).strict().default({hours:[], socials:[]}),
  keep_photo_ids: z.array(z.number().int().positive()).max(6).default([]),
  version: z.number().int().positive().optional(),
}).strict();
