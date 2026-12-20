import { DbClient } from "../types/db-client";
import { Discount } from "../dto/discount.dto";
import { DiscountCreateInput, DiscountUpdateInput } from "../validation/discounts.validation";
import { query } from "../config/database.config";

export class DiscountsDAO {
  private table = "discounts";
  constructor(private db: DbClient) {}

  private mapToDomain(row: any): Discount {
    if (!row) return row;

    return {
      ...row,
      start_date: new Date(row.start_date),
      end_date: new Date(row.end_date),
      created_at: new Date(row.created_at),
      updated_at: row.updated_at ? new Date(row.updated_at) : null,
    };
  }

  async create(data: DiscountCreateInput): Promise<Discount> {
    const { data: result, error } = await this.db
      .from(this.table)
      .insert(data)
      .select()
      .single();

    if (error) throw error;
    return this.mapToDomain(result);
  }

  async createWithCharge(data: DiscountCreateInput, userId: string) {
    const { data: result, error } = await this.db.rpc(
      "create_discount_with_charge",
      {
        p_user_id: userId,
        p_business_id: data.business_id,
        p_description: data.description ?? null,
        p_discount_percent: data.discount_percent,
        p_start_date: data.start_date,
        p_end_date: data.end_date,
        p_status: data.status ?? "active",
      }
    );

    if (error) throw error;

    return this.mapToDomain(result);
  }

  async getAll(): Promise<Discount[]> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data || []).map((row) => this.mapToDomain(row));
  }

  async getById(id: number): Promise<Discount | null> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) throw error;
    return data ? this.mapToDomain(data) : null;
  }

  async getMine(userId: string): Promise<Discount[]> {
    const result = await query(
      `SELECT d.*
       FROM discounts d
       JOIN businesses b ON b.id = d.business_id
       WHERE b.owner_id = $1
       ORDER BY d.created_at DESC`,
      [userId]
    );

    return result.rows.map((row) => this.mapToDomain(row));
  }

  async getByBusinessId(businessId: number): Promise<Discount[]> {
    const { data, error } = await this.db
      .from(this.table)
      .select("*")
      .eq("business_id", businessId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data || []).map((row) => this.mapToDomain(row));
  }

  private async activeForBusinesses(ids?: number[]): Promise<Discount[]> {
    if(ids && !ids.length)return [];
    const {rows}=await query(`SELECT d.* FROM discounts d JOIN businesses b ON b.id=d.business_id
      WHERE d.status='active' AND d.start_date<=CURRENT_TIMESTAMP AND d.end_date>CURRENT_TIMESTAMP
      AND b.status='active' AND b.validated=true AND ($1::bigint[] IS NULL OR d.business_id=ANY($1::bigint[]))
      ORDER BY d.created_at DESC,d.id DESC`,[ids ?? null]);
    return rows.map(row=>this.mapToDomain(row));
  }

  getActive(): Promise<Discount[]> {return this.activeForBusinesses();}
  getActiveByBusinessId(id:number): Promise<Discount[]> {return this.activeForBusinesses([id]);}

  async getByBusinessIds(businessIds: number[],activeOnly=false): Promise<Record<string,Discount[]>> {
    const ids=[...new Set(businessIds)];
    if(!ids.length)return {};
    let rows:Discount[];
    if(activeOnly) rows=await this.activeForBusinesses(ids);
    else {
      const {data,error}=await this.db.from(this.table).select('*').in('business_id',ids).order('created_at',{ascending:false});
      if(error)throw error;
      rows=(data ?? []).map(row=>this.mapToDomain(row));
    }
    const result:Record<string,Discount[]>={};
    for(const row of rows)(result[row.business_id] ??= []).push(row);
    return result;
  }

  async update(id: number, updates: DiscountUpdateInput): Promise<Discount> {
    const { data, error } = await this.db
      .from(this.table)
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return this.mapToDomain(data);
  }

  async softDelete(id: number): Promise<Discount> {
    const { data, error } = await this.db
      .from(this.table)
      .update({
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;

    return this.mapToDomain(data);
  }
}
