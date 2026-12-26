import { Request, Response } from 'express';
import { PUBLIC_LINKS } from '../generated/public-links';
import { PublicLinksService } from '../services/public-links.service';
import { handleError } from '../utils/handleError';

export class PublicLinksController {
  getProfile = async (req: Request, res: Response): Promise<void> => {
    const { type, id: rawId } = req.params;
    const id = Number(rawId);
    res.setHeader('Cache-Control', 'no-store');
    if (typeof type !== 'string' || typeof rawId !== 'string' ||
        !Object.prototype.hasOwnProperty.call(PUBLIC_LINKS.entities, type) ||
        !/^[1-9]\d*$/.test(rawId) || !Number.isSafeInteger(id)) {
      res.status(404).json({ error: 'Ficha no disponible.' });
      return;
    }
    try {
      // Deliberately ignores the caller's session: sharing never grants access.
      const profile = await new PublicLinksService().getProfile(type as keyof typeof PUBLIC_LINKS.entities, id);
      if (!profile) {
        res.status(404).json({ error: 'Esta ficha ya no está disponible públicamente.' });
        return;
      }
      res.json(profile);
    } catch (error) {
      handleError(res, error);
    }
  };
}
