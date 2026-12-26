import { Request } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { query, withTransaction } from '../config/database.config';
import { supabaseAdmin } from '../config/supabase-client.config';
import { BusinessesDAO } from '../dao/businesses.dao';
import { EntityTransportRelationsDAO } from '../dao/entity-transport-relations.dao';
import { Actor } from '../helper/role.helper';
import { AppError } from '../utils/AppError';
import { processFile } from '../utils/fileProcessor';
import { registrationDraftSchema } from '../validation/registrars.validation';
import { createBusinessSchema } from '../validation/businesses.validation';
import { withAccountAdministrator } from './account-administration.service';
import { cleanupUploadedFiles, prepareMediaFiles } from './entity-creation.service';
import { EntityTransportRelationsService } from './entity-transport-relations.service';
import { RegistrarsService } from './registrars.service';
import { StorageService } from './storage.service';

type Draft = z.infer<typeof registrationDraftSchema>;
function canonical(value: any): any {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value==='object') return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return value;
}

export class BusinessRegistrationsService {
  private workers = new RegistrarsService();

  private async audit(actor:Actor,action:string,id:number,details:Record<string,unknown>={}) {
    await query("INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details) VALUES ($1,$2,'business_registration',$3,$4::jsonb)",
      [actor.id,action,id,JSON.stringify(details)]);
  }
  private async notify(actor:Actor,userId:string,id:number,title:string,message:string) {
    await query(`INSERT INTO notifications(user_id,sender_id,title,message,type,entity_type,entity_id,route)
      VALUES ($1,$2,$3,$4,'business','business_registration',$5,'/registrations')`,[userId,actor.id,title,message,id]);
  }

  private async publishedSnapshot(id:number) {
    const row=(await query(`SELECT jsonb_build_object('business',jsonb_build_object(
      'category_id',b.category_id,'owner_id',b.owner_id,'name',b.name,'nit',b.nit,'description',b.description,
      'phone',b.phone,'email',b.email,'business_type',b.business_type,'address',b.address,'website',b.website,
      'location',ST_AsText(b.location::geometry),'status',b.status,'validated',b.validated),
      'hours',(SELECT coalesce(jsonb_agg(jsonb_build_array(week_day,start_time,end_time) ORDER BY id),'[]'::jsonb)
        FROM opening_hours WHERE entity_type='business' AND entity_id=b.id),
      'socials',(SELECT coalesce(jsonb_agg(jsonb_build_array(platform,url) ORDER BY id),'[]'::jsonb) FROM social_links WHERE business_id=b.id),
      'media',(SELECT coalesce(jsonb_agg(jsonb_build_array(url,is_primary,display_order) ORDER BY id),'[]'::jsonb)
        FROM media WHERE entity_type='business' AND entity_id=b.id::text)) AS snapshot
      FROM businesses b WHERE b.id=$1 FOR UPDATE OF b`,[id])).rows[0];
    return row?.snapshot;
  }

  async get(actor: Actor, id: number, capability='registration.read_assigned', lock=false) {
    if (actor.role==='registrar') await this.workers.requireWorker(actor,capability,lock);
    else if (!['admin','master'].includes(actor.role??'')) throw new AppError('Forbidden',403);
    const row=(await query(`SELECT br.*,ra.manager_id FROM business_registrations br
      JOIN registrar_accounts ra ON ra.user_id=br.assigned_to
      WHERE br.id=$1 AND ($2='master' OR ($2='admin' AND ra.manager_id=$3) OR ($2='registrar' AND br.assigned_to=$3))
      ${lock ? 'FOR UPDATE OF br' : ''}`, [id,actor.role,actor.id])).rows[0];
    if (!row) throw new AppError('Ficha no encontrada',404);
    return row;
  }

  async detail(actor: Actor,id: number) {
    const row=await this.get(actor,id);
    const photos=(await query('SELECT id,url FROM registration_assets WHERE registration_id=$1 AND is_evidence=false AND id=ANY($2::bigint[]) ORDER BY id',[id,row.photo_ids])).rows;
    const evidence=(await query('SELECT id,uploaded_by,created_at FROM registration_assets WHERE registration_id=$1 AND is_evidence=true ORDER BY id',[id])).rows;
    return {...row,photos,evidence};
  }

  async list(actor: Actor,before?:number) {
    if (actor.role==='registrar') await this.workers.requireWorker(actor,'registration.read_assigned');
    else if (!['admin','master'].includes(actor.role??'')) throw new AppError('Forbidden',403);
    const rows=(await query(`SELECT br.id,br.data,br.status,br.version,br.assigned_to,br.business_id,
      br.review_comment,br.updated_at,u.username AS assigned_name
      FROM business_registrations br JOIN registrar_accounts ra ON ra.user_id=br.assigned_to
      JOIN users u ON u.id=br.assigned_to
      WHERE ($1='master' OR ($1='admin' AND ra.manager_id=$2) OR ($1='registrar' AND br.assigned_to=$2))
        AND ($3::bigint IS NULL OR br.id<$3) ORDER BY br.id DESC LIMIT 51`,[actor.role,actor.id,before??null])).rows;
    return {items:rows.slice(0,50),next_cursor:rows.length>50 ? rows[49].id : null};
  }

  async save(req: Request, input: Draft, id?: number) {
    const actor=req.user!;
    const files=(req.files as Express.Multer.File[] | undefined)??[];
    const processed=await prepareMediaFiles(files);
    if (processed.some(file=>file.type!=='image')) throw new AppError('Las fotos de la ficha deben ser imágenes',400);
    const requestKey=z.string().uuid().parse(req.get('Idempotency-Key'));
    const scope=id ? `registration/update/${id}` : 'registration/create';
    const fingerprint=createHash('sha256').update(JSON.stringify(canonical(input)));
    files.forEach(file=>fingerprint.update(createHash('sha256').update(file.buffer).digest()));
    const hash=fingerprint.digest('hex');
    const uploaded:string[]=[];
    try {
      return await withTransaction(async()=>{
        await this.workers.requireWorker(actor,id?'registration.edit_assigned':'registration.create',true);
        // Authorize the current assignment before returning an idempotent response.
        const existing=id ? await this.get(actor,id,'registration.edit_assigned',true) : null;
        const reserved=await query(`INSERT INTO entity_creation_requests(user_id,scope,request_key,request_hash)
          VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING request_key`,[actor.id,scope,requestKey,hash]);
        if (!reserved.rowCount) {
          const previous=(await query('SELECT request_hash,response FROM entity_creation_requests WHERE user_id=$1 AND scope=$2 AND request_key=$3',[actor.id,scope,requestKey])).rows[0];
          if (previous.request_hash!==hash) throw new AppError('Idempotency key reused with different data',409);
          return previous.response;
        }
        if (existing) {
          this.version(existing,input.version);
          if (existing.status==='submitted') throw new AppError('La ficha está en revisión',409);
        } else if (input.keep_photo_ids.length) throw new AppError('Invalid media update',400);
        const row=existing ?? (await query(`INSERT INTO business_registrations(created_by,assigned_to,data,details)
          VALUES ($1,$1,$2::jsonb,$3::jsonb) RETURNING *`,[actor.id,JSON.stringify(input.data),JSON.stringify(input.details)])).rows[0];
        const kept=[...new Set(input.keep_photo_ids)];
        const found=(await query('SELECT id FROM registration_assets WHERE registration_id=$1 AND is_evidence=false AND id=ANY($2::bigint[])',[row.id,kept])).rows;
        if (found.length!==kept.length || kept.length+processed.length>6) throw new AppError('Invalid media update',400);
        for (const file of processed) {
          const path=`registration/${row.id}/${randomUUID()}.${file.extension}`;
          uploaded.push(path);
          // Public presentation photos; documentary evidence uses a separate private endpoint.
          const url=await StorageService.uploadFile({filePath:path,buffer:file.buffer,contentType:file.contentType,isPublic:true});
          const asset=(await query('INSERT INTO registration_assets(registration_id,uploaded_by,url) VALUES ($1,$2,$3) RETURNING id',[row.id,actor.id,url])).rows[0];
          kept.push(asset.id);
        }
        const result=(await query(`UPDATE business_registrations SET data=$2::jsonb,details=$3::jsonb,photo_ids=$4,
          status='draft',version=version+$5,updated_at=now() WHERE id=$1 RETURNING *`,
          [row.id,JSON.stringify(input.data),JSON.stringify(input.details),kept,existing?1:0])).rows[0];
        await this.audit(actor,'registration_draft_saved',row.id,{version:result.version,
          previous:existing ? {data:existing.data,details:existing.details,photo_ids:existing.photo_ids} : null,
          saved:{data:input.data,details:input.details,photo_ids:kept}});
        await query('UPDATE entity_creation_requests SET response=$4::jsonb WHERE user_id=$1 AND scope=$2 AND request_key=$3',
          [actor.id,scope,requestKey,JSON.stringify(result)]);
        return result;
      });
    } catch(error) { await cleanupUploadedFiles(uploaded); throw error; }
  }

  private version(row:any,version:number|undefined) {
    if (version!==row.version) throw new AppError('La ficha cambió. Actualizá antes de guardar.',409);
  }

  private async validateCategory(data:any) {
    const row=(await query("SELECT 1 FROM categories WHERE id=$1 AND status='active' AND entity_type='business' AND business_type=$2",[data.category_id,data.business_type])).rows[0];
    if(!row) throw new AppError('Seleccioná una categoría activa del tipo correspondiente',400);
  }

  async submit(actor: Actor,id:number,version:number) {
    return withTransaction(async()=>{
      const row=await this.get(actor,id,'registration.submit',true);
      if (actor.role!=='registrar') throw new AppError('Forbidden',403);
      if (row.status==='submitted' && row.version===version+1) return row;
      this.version(row,version);
      if (!['draft','rejected'].includes(row.status)) throw new AppError('La ficha no puede enviarse en este estado',409);
      registrationDraftSchema.parse({data:row.data,details:row.details});
      await this.validateCategory(row.data);
      if (!row.details.hours.length) throw new AppError('Agregue al menos un horario de apertura',400);
      const result=(await query(`UPDATE business_registrations SET status='submitted',submitted_at=now(),version=version+1,
        updated_at=now() WHERE id=$1 RETURNING *`,[id])).rows[0];
      await this.audit(actor,'registration_submitted',id,{version:result.version});
      await this.notify(actor,row.manager_id,id,'Ficha pendiente de revisión',`${row.data.name} fue enviada a revisión.`);
      return result;
    });
  }

  async review(actor:Actor,id:number,version:number,approved:boolean,comment:string) {
    if (!['admin','master'].includes(actor.role??'')) throw new AppError('Forbidden',403);
    return withAccountAdministrator(actor,async role=>{
      actor={...actor,role};
      const row=await this.get(actor,id,'',true);
      this.version(row,version);
      if (row.status!=='submitted') throw new AppError('La ficha no está pendiente de revisión',409);
      let businessId=row.business_id;
      if (approved) {
        const input=registrationDraftSchema.parse({data:row.data,details:row.details});
        await this.validateCategory(input.data);
        const dao=new BusinessesDAO(supabaseAdmin);
        if (businessId) {
          const snapshot=await this.publishedSnapshot(businessId);
          if (JSON.stringify(canonical(snapshot))!==JSON.stringify(canonical(row.published_snapshot))) {
            throw new AppError('El negocio publicado cambió. Revise los cambios antes de reemplazar su ficha.',409);
          }
          const business=await dao.findById({id:businessId});
          if (!business || business.status!=='active' || !business.validated) throw new AppError('El negocio cambió de estado. Requiere revisión administrativa.',409);
          await dao.update({id:businessId,...input.data});
        } else {
          businessId=(await dao.create({...input.data,owner_id:null,status:'active',validated:true})).id;
        }
        await query("DELETE FROM opening_hours WHERE entity_type='business' AND entity_id=$1",[businessId]);
        for (const hour of input.details.hours) await query(`INSERT INTO opening_hours(entity_type,entity_id,week_day,start_time,end_time)
          VALUES ('business',$1,$2,$3,$4)`,[businessId,hour.week_day,hour.start_time,hour.end_time]);
        await query('DELETE FROM social_links WHERE business_id=$1',[businessId]);
        for (const social of input.details.socials) await query('INSERT INTO social_links(business_id,platform,url) VALUES ($1,$2,$3)',[businessId,social.platform,social.url]);
        await query("DELETE FROM media WHERE entity_type='business' AND entity_id=$1 AND type='image'",[businessId]);
        const photos=(await query('SELECT url FROM registration_assets WHERE registration_id=$1 AND is_evidence=false AND id=ANY($2::bigint[]) ORDER BY id',[id,row.photo_ids])).rows;
        for (const [index,photo] of photos.entries()) await query(`INSERT INTO media(entity_type,entity_id,url,type,is_primary,display_order)
          VALUES ('business',$1,$2,'image',$3,$4)`,[businessId,photo.url,index===0,index]);
        await new EntityTransportRelationsService(new EntityTransportRelationsDAO(supabaseAdmin)).refreshNearby({
          entityType:'business',entityId:businessId,latitude:input.data.location.latitude,longitude:input.data.location.longitude,
        });
      }
      const snapshot=approved ? await this.publishedSnapshot(businessId) : row.published_snapshot;
      const result=(await query(`UPDATE business_registrations SET status=$2,business_id=$3,review_comment=$4,
        reviewed_by=$5,reviewed_at=now(),updated_at=now(),version=version+1,published_snapshot=$6::jsonb WHERE id=$1 RETURNING *`,
        [id,approved?'approved':'rejected',businessId,comment,actor.id,JSON.stringify(snapshot)])).rows[0];
      await this.audit(actor,approved?'registration_approved':'registration_rejected',id,
        {assigned_to:row.assigned_to,business_id:businessId,version:result.version,comment});
      await this.notify(actor,row.assigned_to,id,approved?'Ficha aprobada':'Ficha para corregir',`${row.data.name}: ${comment}`);
      return result;
    });
  }

  async reassign(actor:Actor,id:number,version:number,assignedTo:string) {
    if (!['admin','master'].includes(actor.role??'')) throw new AppError('Forbidden',403);
    return withAccountAdministrator(actor,async role=>{
      actor={...actor,role};
      const row=await this.get(actor,id,'',true);
      this.version(row,version);
      const target=await this.workers.requireWorker({id:assignedTo,role:'registrar'},'registration.read_assigned',true);
      if (actor.role!=='master' && target.manager_id!==actor.id) throw new AppError('Forbidden',403);
      const result=(await query('UPDATE business_registrations SET assigned_to=$2,version=version+1,updated_at=now() WHERE id=$1 RETURNING *',[id,assignedTo])).rows[0];
      await this.audit(actor,'registration_reassigned',id,{assigned_to:assignedTo,previous:row.assigned_to});
      await this.notify(actor,assignedTo,id,'Ficha asignada',`Se te asignó la ficha ${row.data.name}.`);
      return result;
    });
  }

  async syncPublished(actor:Actor,id:number,version:number) {
    if(!['admin','master'].includes(actor.role??''))throw new AppError('Forbidden',403);
    return withAccountAdministrator(actor,async role=>{
      actor={...actor,role};
      const row=await this.get(actor,id,'',true);
      this.version(row,version);
      if(!row.business_id)throw new AppError('La ficha todavía no tiene un negocio publicado',409);
      const snapshot=await this.publishedSnapshot(row.business_id);
      const business=await new BusinessesDAO(supabaseAdmin).findById({id:row.business_id});
      if(!business||business.status!=='active'||!business.validated)throw new AppError('El negocio debe estar activo y validado',409);
      const hours=(await query("SELECT week_day,start_time::text,end_time::text FROM opening_hours WHERE entity_type='business' AND entity_id=$1 ORDER BY id",[business.id])).rows;
      const socials=(await query('SELECT platform,url FROM social_links WHERE business_id=$1 ORDER BY id',[business.id])).rows;
      const data=createBusinessSchema.parse(business);
      const photos=(await query("SELECT url FROM media WHERE entity_type='business' AND entity_id=$1 AND type='image' ORDER BY display_order,id LIMIT 6",[business.id])).rows;
      const photoIds:number[]=[];
      for(const photo of photos) {
        let asset=(await query('SELECT id FROM registration_assets WHERE registration_id=$1 AND url=$2 AND is_evidence=false ORDER BY id LIMIT 1',[id,photo.url])).rows[0];
        asset??=(await query('INSERT INTO registration_assets(registration_id,uploaded_by,url) VALUES ($1,$2,$3) RETURNING id',[id,actor.id,photo.url])).rows[0];
        photoIds.push(asset.id);
      }
      const result=(await query(`UPDATE business_registrations SET data=$2::jsonb,details=$3::jsonb,photo_ids=$4,
        published_snapshot=$5::jsonb,status='draft',version=version+1,updated_at=now() WHERE id=$1 RETURNING *`,
        [id,JSON.stringify(data),JSON.stringify({hours,socials}),photoIds,JSON.stringify(snapshot)])).rows[0];
      await this.audit(actor,'registration_synced_from_published',id,{assigned_to:row.assigned_to,previous_data:row.data,version:result.version});
      return result;
    });
  }

  async attachEvidence(actor:Actor,id:number,file:Express.Multer.File|undefined) {
    if (!file) throw new AppError('Se requiere un documento',400);
    const processed=await processFile(file);
    if (!['image','file'].includes(processed.type) || (processed.type==='file' && processed.contentType!=='application/pdf')) throw new AppError('Solo imagen o PDF',400);
    const uploaded:string[]=[];
    try {
      return await withTransaction(async()=>{
        const row=await this.get(actor,id,'registration.attach_evidence',true);
        if (row.status==='submitted') throw new AppError('La ficha está en revisión',409);
        const count=(await query('SELECT count(*)::int AS count FROM registration_assets WHERE registration_id=$1 AND is_evidence=true',[id])).rows[0].count;
        const hash=createHash('sha256').update(processed.buffer).digest('hex');
        const previous=(await query('SELECT id,created_at FROM registration_assets WHERE registration_id=$1 AND is_evidence=true AND content_hash=$2',[id,hash])).rows[0];
        if(previous) return previous;
        if (count>=10) throw new AppError('Máximo diez documentos por ficha',400);
        const path=`registration-evidence/${id}/${randomUUID()}.${processed.extension}`;
        uploaded.push(path);
        const url=await StorageService.uploadFile({filePath:path,buffer:processed.buffer,contentType:processed.contentType,isPublic:false});
        const asset=(await query('INSERT INTO registration_assets(registration_id,uploaded_by,url,is_evidence,content_hash) VALUES ($1,$2,$3,true,$4) RETURNING id,created_at',[id,actor.id,url,hash])).rows[0];
        await this.audit(actor,'registration_evidence_attached',id,{assigned_to:row.assigned_to,asset_id:asset.id});
        return asset;
      });
    } catch(error) {await cleanupUploadedFiles(uploaded);throw error;}
  }

  async evidenceUrl(actor:Actor,id:number,assetId:number) {
    await this.get(actor,id);
    const asset=(await query('SELECT url FROM registration_assets WHERE registration_id=$1 AND id=$2 AND is_evidence=true',[id,assetId])).rows[0];
    if (!asset) throw new AppError('Documento no encontrado',404);
    return {url:await StorageService.signedReadUrl(asset.url)};
  }
}
