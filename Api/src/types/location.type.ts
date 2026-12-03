import { z } from "zod";
import { businessLocationSchema } from "../generated/business-contract";

export const locationSchema = businessLocationSchema;

export type LocationInput = z.infer<typeof locationSchema>;
