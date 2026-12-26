import { z } from 'zod';
import { query, withTransaction } from '../config/database.config';
import { ACCESS_POLICY } from '../generated/access-policy';
import { Actor } from '../helper/role.helper';
import { AppError } from '../utils/AppError';
import { registrarCreateSchema, registrarUpdateSchema } from '../validation/registrars.validation';
import { auditAccount, assertAccountTarget, withAccountAdministrator } from './account-administration.service';
import { AuthService } from './auth.service';

export class RegistrarsService {
  async managers(actor: Actor) {
    if (actor.role!=='master') throw new AppError('Forbidden',403);
    return (await query("SELECT id,username,email FROM users WHERE role IN ('admin','master') AND status='active' AND email_verified=true ORDER BY username")).rows;
  }
  async list(actor: Actor) {
    if (!['admin','master'].includes(actor.role ?? '')) throw new AppError('Forbidden',403);
    return (await query(`SELECT u.id,u.username,u.email,u.first_name,u.last_name,u.role,u.status,
      ra.manager_id,ra.capabilities,ra.created_at,
      (SELECT count(*)::int FROM business_registrations br WHERE br.assigned_to=u.id) AS assigned_count
      FROM registrar_accounts ra JOIN users u ON u.id=ra.user_id
      WHERE u.role='registrar' AND ($1='master' OR ra.manager_id=$2) ORDER BY u.username`, [actor.role,actor.id])).rows;
  }

  async create(actor: Actor, input: z.infer<typeof registrarCreateSchema>) {
    return withAccountAdministrator(actor, async role => {
      const managerId = input.manager_id ?? actor.id;
      if (role !== 'master' && managerId !== actor.id) throw new AppError('Forbidden',403);
      await this.assertManager(managerId);
      const {capabilities,manager_id,...data} = input;
      const created = await AuthService.createUserByAdmin({...data,role:'registrar',email_verified:true},actor);
      await query('UPDATE registrar_accounts SET manager_id=$2,capabilities=$3,updated_at=now() WHERE user_id=$1',
        [created.id,managerId,capabilities]);
      await auditAccount(actor.id,'registrar_created',created.id,{manager_id:managerId,capabilities});
      return (await this.list({...actor,role})).find(row => row.id===created.id)!;
    });
  }

  async update(actor: Actor, userId: string, input: z.infer<typeof registrarUpdateSchema>) {
    return withAccountAdministrator(actor, async role => {
      const target = (await query("SELECT id,email,role,status FROM users WHERE id=$1 FOR UPDATE",[userId])).rows[0];
      if (!target || target.role!=='registrar') throw new AppError('Registrador no encontrado',404);
      await assertAccountTarget(actor,role,target);
      if (input.manager_id !== undefined) {
        if (role!=='master') throw new AppError('Forbidden',403);
        await this.assertManager(input.manager_id);
      }
      const previous = (await query('SELECT manager_id,capabilities FROM registrar_accounts WHERE user_id=$1 FOR UPDATE',[userId])).rows[0];
      if (!previous) throw new AppError('Registrador no encontrado',404);
      const unchanged=(input.status===undefined||input.status===target.status)&&
        (input.manager_id===undefined||input.manager_id===previous.manager_id)&&
        (input.capabilities===undefined||JSON.stringify([...input.capabilities].sort())===JSON.stringify([...previous.capabilities].sort()));
      if(unchanged)return (await this.list({...actor,role})).find(row=>row.id===userId)!;
      await query('UPDATE registrar_accounts SET capabilities=$2,manager_id=$3,updated_at=now() WHERE user_id=$1',
        [userId,input.capabilities ?? previous.capabilities,input.manager_id ?? previous.manager_id]);
      if (input.status) await query('UPDATE users SET status=$2,updated_at=now() WHERE id=$1',[userId,input.status],{userId:actor.id,role});
      await query('UPDATE user_refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',[userId]);
      await query('UPDATE users SET auth_version=auth_version+1 WHERE id=$1',[userId]);
      await auditAccount(actor.id,'registrar_access_changed',userId,{previous,...input});
      return (await this.list({...actor,role})).find(row=>row.id===userId)!;
    });
  }

  async assertManager(id: string) {
    const manager = (await query("SELECT 1 FROM users WHERE id=$1 AND role IN ('admin','master') AND status='active' AND email_verified=true",[id])).rows[0];
    if (!manager) throw new AppError('El responsable debe ser admin o máster activo',400);
  }

  async requireWorker(actor: Actor, capability: string, lock = false) {
    const worker = (await query(`SELECT u.role,ra.capabilities,ra.manager_id FROM users u
      JOIN registrar_accounts ra ON ra.user_id=u.id JOIN users manager ON manager.id=ra.manager_id
      WHERE u.id=$1 AND u.role='registrar' AND u.status='active' AND u.email_verified=true
        AND manager.status='active' AND manager.role IN ('admin','master')
      ${lock ? 'FOR SHARE OF u,ra,manager' : ''}`, [actor.id])).rows[0];
    if (!worker || !worker.capabilities.includes(capability)) throw new AppError('Forbidden',403);
    return worker;
  }

  async current(actor: Actor) {
    if (actor.role==='registrar') {
      const worker=await this.requireWorker(actor,'registration.read_assigned');
      return {role:actor.role,capabilities:worker.capabilities,manager_id:worker.manager_id,policy:ACCESS_POLICY};
    }
    if (!['admin','master'].includes(actor.role??'')) throw new AppError('Forbidden',403);
    return {role:actor.role,capabilities:Object.keys(ACCESS_POLICY.capabilities),policy:ACCESS_POLICY};
  }
}
