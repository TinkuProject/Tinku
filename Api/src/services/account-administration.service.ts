import { query, withTransaction } from '../config/database.config';
import { Actor } from '../helper/role.helper';
import { AppError } from '../utils/AppError';
import { UserRole } from '../constants/enums.constants';

// Serialize role/status mutations, including protection of the last active master.
export async function withAccountAdministrator<T>(actor: Actor, work: (role: UserRole) => Promise<T>): Promise<T> {
  return withTransaction(async () => {
    await query("SELECT pg_advisory_xact_lock(hashtext('tinku_user_hierarchy'))");
    const current = (await query("SELECT role FROM users WHERE id=$1 AND status='active' AND email_verified=true", [actor.id])).rows[0];
    if (!current || !['admin', 'master'].includes(current.role)) throw new AppError('Forbidden', 403);
    return work(current.role);
  });
}

export async function assertAccountTarget(actor: Actor, role: UserRole, target: { id: string; role: string; email?: string }, nextRole?: string) {
  if (target.email?.toLowerCase().endsWith('@tinku.local')) throw new AppError('Forbidden', 403);
  if (role === 'master') return;
  if (['admin', 'master'].includes(target.role) || (nextRole && ['admin', 'master'].includes(nextRole))) {
    throw new AppError('Forbidden', 403);
  }
  if (target.role === 'registrar') {
    const member = (await query('SELECT 1 FROM registrar_accounts WHERE user_id=$1 AND manager_id=$2', [target.id, actor.id])).rows[0];
    if (!member || (nextRole && nextRole !== 'registrar')) throw new AppError('Forbidden', 403);
  } else if (nextRole === 'registrar') {
    throw new AppError('Use el alta de registradores para asignar su equipo', 409);
  }
}

export async function auditAccount(actorId: string, action: string, targetId: string, details: Record<string, unknown> = {}) {
  await query('INSERT INTO audit_logs(user_id,action,entity_type,details) VALUES ($1,$2,\'user\',$3::jsonb)',
    [actorId, action, JSON.stringify({ target_id: targetId, ...details })]);
}
