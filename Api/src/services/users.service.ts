import { UsersDAO } from "../dao/users.dao";
import { MediaService } from "./media.service";
import { StorageService } from "./storage.service";
import { UserUpdateInput, UserIdInput } from "../validation/users.validation";
import { User } from "../dto/user.dto";
import { query } from '../config/database.config';
import { Actor } from '../helper/role.helper';
import { AppError } from '../utils/AppError';
import { assertAccountTarget, auditAccount, withAccountAdministrator } from './account-administration.service';
import { ACCESS_POLICY } from '../generated/access-policy';

export class UsersService {
  constructor(
    private readonly dao: UsersDAO,
    private readonly mediaService: MediaService
  ) { }

  async getAll(): Promise<User[]> {
    return this.dao.findAll();
  }

  async getProfilePicture(userId: string): Promise<string | null> {
    const media = await this.mediaService.getPrimaryByEntity(userId, "user");
    return media?.url ?? null;
  }

  async getById(input: UserIdInput): Promise<User> {
    const user = await this.dao.findById(input);

    if (!user) {
      throw new Error("User not found");
    }

    return user;
  }

  async getPublicProfilesByIds(ids: string[]): Promise<User[]> {
    return this.dao.findPublicProfilesByIds(ids);
  }

  async update(input: UserUpdateInput, actor?: Actor): Promise<User> {
    if (!actor) throw new AppError('Unauthorized', 401);
    if (input.id !== actor.id || input.role !== undefined || input.status !== undefined) {
      return withAccountAdministrator(actor, async role => {
        const target = await this.getById({id: input.id});
        await assertAccountTarget(actor, role, target, input.role);
        if (input.role === 'registrar' && target.role !== 'registrar') {
          // Only master reaches here: assigning a role must also establish its team.
          await query(`INSERT INTO registrar_accounts(user_id,manager_id,created_by,capabilities) VALUES ($1,$2,$2,$3)
            ON CONFLICT(user_id) DO UPDATE SET manager_id=EXCLUDED.manager_id,capabilities=EXCLUDED.capabilities,updated_at=now()`,
            [target.id,actor.id,[...ACCESS_POLICY.defaults]]);
          await auditAccount(actor.id,'registrar_role_assigned',target.id,{manager_id:actor.id,capabilities:ACCESS_POLICY.defaults});
        }
        if (input.email !== undefined && input.email.toLowerCase() !== target.email.toLowerCase()) throw new Error('Email changes require verification');
        // Reuse DAO for field mapping inside the serialized hierarchy transaction.
        const result = await this.dao.update(input);
        if (input.role !== undefined || input.status !== undefined) {
          await query('UPDATE users SET auth_version=auth_version+1 WHERE id=$1',[target.id]);
          await query('UPDATE user_refresh_tokens SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [target.id]);
        }
        await auditAccount(actor.id, 'user_updated', target.id, { previous_role: target.role, role: result.role, previous_status: target.status, status: result.status });
        return result;
      });
    }
    const exists = await this.dao.findById({ id: input.id });

    if (!exists) {
      throw new Error("User not found");
    }

    if (input.email !== undefined && input.email.toLowerCase() !== exists.email.toLowerCase()) {
      throw new Error("Email changes require verification");
    }
    return this.dao.update(input);
  }

  async delete(input: UserIdInput, actor: Actor): Promise<void> {
    return withAccountAdministrator(actor, async role => {
    const exists = await this.dao.findById(input);

    if (!exists) {
      throw new Error("User not found");
    }

    await assertAccountTarget(actor, role, exists);
    if (actor.id === input.id) throw new AppError('Forbidden', 403);
    if (exists.role === 'registrar') throw new AppError('Suspenda al registrador para conservar su historial', 409);
    await this.dao.delete(input);
    await auditAccount(actor.id, 'user_deleted', input.id, { role: exists.role });
    });
  }

  async updateProfilePicture(
    userId: string,
    file: {
      buffer: Buffer;
      originalName: string;
      mimeType: string;
    }
  ): Promise<string> {

    // validar usuario
    const exists = await this.dao.findById({ id: userId });
    if (!exists) {
      throw new Error("User not found");
    }

    const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowedMimeTypes.has(file.mimeType)) {
      throw new Error("Invalid profile image type");
    }

    // Conservamos la foto anterior hasta que la nueva esté subida y registrada.
    const current = await this.mediaService.getPrimaryByEntity(userId, "user");
    const filePath = StorageService.generateFilePath(
      "user",
      userId,
      file.originalName
    );

    const url = await StorageService.uploadFile({
      filePath,
      buffer: file.buffer,
      contentType: file.mimeType,
    });

    try {
      if (current) {
        await this.mediaService.update(current.id, { url, type: "image", is_primary: true });
      } else {
        await this.mediaService.create({
          entity_id: userId,
          entity_type: "user",
          url,
          type: "image",
          is_primary: true,
        });
      }
    } catch (error) {
      await StorageService.deleteFile(filePath).catch(() => undefined);
      throw error;
    }

    if (current) {
      await StorageService.deleteFile(
        StorageService.extractFilePath(current.url)
      ).catch((error) => {
        console.warn("Could not remove previous profile image:", error);
      });
    }

    return url;
  }
}
