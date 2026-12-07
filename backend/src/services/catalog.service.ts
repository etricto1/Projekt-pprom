import { ConflictError, NotFoundError, ValidationError } from "../domain/errors.js";
import { czkToCents, type CategoryDto, type ProductDto, type WarehouseDto } from "../domain/types.js";
import type { RepositoryContainer } from "../repositories/index.js";

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export interface CreateProductInput {
  sku: string;
  name: string;
  description?: string;
  purchasePrice: number;
  sellingPrice: number;
  minStock: number;
  categoryIds: number[];
}

export interface UpdateProductInput {
  sku?: string;
  name?: string;
  description?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  minStock?: number;
  isActive?: boolean;
  categoryIds?: number[];
}

export class CatalogService {
  constructor(private readonly repos: RepositoryContainer) {}

  async listCategories(): Promise<CategoryDto[]> {
    return this.repos.categories.findAll();
  }

  async createCategory(input: { name: string; color?: string }): Promise<CategoryDto> {
    const name = input.name.trim();
    if (!name) {
      throw new ValidationError("Název kategorie nesmí být prázdný.");
    }
    const slug = slugify(name);
    if (!slug) {
      throw new ValidationError("Název kategorie musí obsahovat alespoň jedno písmeno nebo číslici.");
    }
    const existing = await this.repos.categories.findBySlug(slug);
    if (existing) {
      throw new ConflictError(`Kategorie "${existing.name}" již existuje.`);
    }
    return this.repos.categories.create({
      name,
      slug,
      color: input.color?.trim() || "#64748b"
    });
  }

  async listWarehouses(): Promise<WarehouseDto[]> {
    return this.repos.warehouses.findAll();
  }

  async listProducts(filter?: {
    search?: string;
    categoryId?: number;
    activeOnly?: boolean;
  }): Promise<ProductDto[]> {
    return this.repos.products.findAll(filter);
  }

  async getProduct(id: number): Promise<ProductDto> {
    const product = await this.repos.products.findById(id);
    if (!product) {
      throw new NotFoundError(`Produkt s ID ${id} nebyl nalezen.`);
    }
    return product;
  }

  async createProduct(input: CreateProductInput): Promise<ProductDto> {
    const sku = input.sku.trim().toUpperCase();
    const name = input.name.trim();
    if (!sku || !name) {
      throw new ValidationError("Kód (SKU) a název produktu jsou povinné.");
    }
    if (input.purchasePrice < 0 || input.sellingPrice < 0 || input.minStock < 0) {
      throw new ValidationError("Ceny a minimální zásoba nesmí být záporné.");
    }

    const uniqueCatIds = [...new Set(input.categoryIds)];

    return this.repos.transaction(async (tx) => {
      const existingSku = await this.repos.products.findBySku(sku, tx);
      if (existingSku) {
        throw new ConflictError(`Produkt s kódem (SKU) "${sku}" již existuje.`);
      }

      if (uniqueCatIds.length > 0) {
        const foundCats = await this.repos.categories.findByIds(uniqueCatIds, tx);
        if (foundCats.length !== uniqueCatIds.length) {
          throw new ValidationError("Některá ze zvolených kategorií neexistuje.");
        }
      }

      const allWarehouses = await this.repos.warehouses.findAll(tx);

      return this.repos.products.create(
        {
          sku,
          name,
          description: input.description?.trim() ?? "",
          purchasePriceCents: czkToCents(input.purchasePrice),
          sellingPriceCents: czkToCents(input.sellingPrice),
          minStock: Math.floor(input.minStock)
        },
        uniqueCatIds,
        allWarehouses.map((w) => w.id),
        tx
      );
    });
  }

  async updateProduct(id: number, input: UpdateProductInput): Promise<ProductDto> {
    return this.repos.transaction(async (tx) => {
      const existing = await this.repos.products.findById(id, tx);
      if (!existing) {
        throw new NotFoundError(`Produkt s ID ${id} nebyl nalezen.`);
      }

      const updates: Parameters<typeof this.repos.products.update>[1] = {};

      if (input.sku !== undefined) {
        const sku = input.sku.trim().toUpperCase();
        if (!sku) throw new ValidationError("Kód (SKU) nesmí být prázdný.");
        if (sku !== existing.sku) {
          const dup = await this.repos.products.findBySku(sku, tx);
          if (dup) throw new ConflictError(`Produkt s kódem "${sku}" již existuje.`);
        }
        updates.sku = sku;
      }

      if (input.name !== undefined) {
        const name = input.name.trim();
        if (!name) throw new ValidationError("Název produktu nesmí být prázdný.");
        updates.name = name;
      }

      if (input.description !== undefined) {
        updates.description = input.description.trim();
      }

      if (input.purchasePrice !== undefined) {
        if (input.purchasePrice < 0) throw new ValidationError("Nákupní cena nesmí být záporná.");
        updates.purchasePriceCents = czkToCents(input.purchasePrice);
      }

      if (input.sellingPrice !== undefined) {
        if (input.sellingPrice < 0) throw new ValidationError("Prodejní cena nesmí být záporná.");
        updates.sellingPriceCents = czkToCents(input.sellingPrice);
      }

      if (input.minStock !== undefined) {
        if (input.minStock < 0) throw new ValidationError("Minimální zásoba nesmí být záporná.");
        updates.minStock = Math.floor(input.minStock);
      }

      if (input.isActive !== undefined) {
        updates.isActive = input.isActive;
      }

      let categoryIds: number[] | undefined;
      if (input.categoryIds !== undefined) {
        categoryIds = [...new Set(input.categoryIds)];
        if (categoryIds.length > 0) {
          const foundCats = await this.repos.categories.findByIds(categoryIds, tx);
          if (foundCats.length !== categoryIds.length) {
            throw new ValidationError("Některá ze zvolených kategorií neexistuje.");
          }
        }
      }

      const updated = await this.repos.products.update(id, updates, categoryIds, tx);
      if (!updated) {
        throw new NotFoundError(`Produkt s ID ${id} nebyl nalezen.`);
      }
      return updated;
    });
  }
}
