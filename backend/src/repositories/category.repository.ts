import { asc, eq, inArray } from "drizzle-orm";
import { categories } from "../db/schema.js";
import type { CategoryDto } from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export class CategoryRepository {
  constructor(private readonly db: DbOrTx) {}

  async findAll(tx: DbOrTx = this.db): Promise<CategoryDto[]> {
    const rows = await tx.select().from(categories).orderBy(asc(categories.name));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      color: r.color
    }));
  }

  async findById(id: number, tx: DbOrTx = this.db): Promise<CategoryDto | null> {
    const [row] = await tx.select().from(categories).where(eq(categories.id, id));
    if (!row) return null;
    return { id: row.id, name: row.name, slug: row.slug, color: row.color };
  }

  async findByIds(ids: number[], tx: DbOrTx = this.db): Promise<CategoryDto[]> {
    if (ids.length === 0) return [];
    const rows = await tx.select().from(categories).where(inArray(categories.id, ids));
    return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, color: r.color }));
  }

  async findBySlug(slug: string, tx: DbOrTx = this.db): Promise<CategoryDto | null> {
    const [row] = await tx.select().from(categories).where(eq(categories.slug, slug));
    if (!row) return null;
    return { id: row.id, name: row.name, slug: row.slug, color: row.color };
  }

  async create(
    data: { name: string; slug: string; color: string },
    tx: DbOrTx = this.db
  ): Promise<CategoryDto> {
    const [row] = await tx.insert(categories).values(data).returning();
    return { id: row.id, name: row.name, slug: row.slug, color: row.color };
  }
}
