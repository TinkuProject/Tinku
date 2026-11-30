import { TouristPlaceTagsDAO } from "../dao/tourist-place-tags.dao";
import { TouristPlaceTagInput, TouristPlaceIdInput, TagIdInput,
} from "../validation/tourist-place-tags.validation";
import { TouristPlaceTag } from "../dto/tourist-place-tag.dto";

export class TouristPlaceTagsService {
  constructor(private readonly dao: TouristPlaceTagsDAO) {}

  async create(input: TouristPlaceTagInput): Promise<TouristPlaceTag> {
    const exists = await this.dao.exists(input);
    if (exists) {
      throw new Error("Tag already assigned to tourist place");
    }

    return this.dao.create(input);
  }

  async getByPlace(input: TouristPlaceIdInput): Promise<any[]> {
    const rows = await this.dao.findByPlace(input);

    return rows
      .map(r => r.tag)
      .filter(tag => tag && tag.status === "active");
  }

  async getByTag(input: TagIdInput): Promise<TouristPlaceTag[]> {
    return this.dao.findByTag(input);
  }

  async delete(input: TouristPlaceTagInput): Promise<void> {
    const exists = await this.dao.exists(input);
    if (!exists) {
      throw new Error("Relation not found");
    }

    await this.dao.delete(input);
  }

  async replaceTags(
    place: TouristPlaceIdInput,
    tagIds: number[]
  ): Promise<TouristPlaceTag[]> {
    const uniqueTagIds = [...new Set(tagIds)];
    const currentTagIds = await this.dao.findTagIds(place);
    const current = new Set(currentTagIds);
    const desired = new Set(uniqueTagIds);

    // Se insertan primero las nuevas para preservar las relaciones actuales si algo falla.
    const created = await Promise.all(
      uniqueTagIds
        .filter((tagId) => !current.has(tagId))
        .map((tag_id) => this.dao.create({
          tourist_place_id: place.tourist_place_id,
          tag_id,
        }))
    );

    await Promise.all(
      currentTagIds
        .filter((tagId) => !desired.has(tagId))
        .map((tag_id) => this.dao.delete({
          tourist_place_id: place.tourist_place_id,
          tag_id,
        }))
    );

    return created;
  }
}
