import { asc, count, eq, ilike, or } from "drizzle-orm";
import { customers, orders } from "../db/schema.js";
import type { CustomerDto } from "../domain/types.js";
import type { DbOrTx } from "./types.js";

export class CustomerRepository {
  constructor(private readonly db: DbOrTx) {}

  async findAll(search?: string, tx: DbOrTx = this.db): Promise<CustomerDto[]> {
    const whereClause = search
      ? or(
          ilike(customers.name, `%${search}%`),
          ilike(customers.email, `%${search}%`),
          ilike(customers.phone, `%${search}%`)
        )
      : undefined;

    const rows = await tx
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
        address: customers.address,
        note: customers.note,
        createdAt: customers.createdAt,
        orderCount: count(orders.id)
      })
      .from(customers)
      .leftJoin(orders, eq(orders.customerId, customers.id))
      .where(whereClause)
      .groupBy(customers.id)
      .orderBy(asc(customers.name));

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      address: r.address,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      orderCount: Number(r.orderCount)
    }));
  }

  async findById(id: number, tx: DbOrTx = this.db): Promise<CustomerDto | null> {
    const [r] = await tx.select().from(customers).where(eq(customers.id, id));
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      address: r.address,
      note: r.note,
      createdAt: r.createdAt.toISOString()
    };
  }

  async findByEmail(email: string, tx: DbOrTx = this.db): Promise<CustomerDto | null> {
    const [r] = await tx.select().from(customers).where(eq(customers.email, email));
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      address: r.address,
      note: r.note,
      createdAt: r.createdAt.toISOString()
    };
  }

  async create(
    data: { name: string; email: string; phone: string; address: string; note: string },
    tx: DbOrTx = this.db
  ): Promise<CustomerDto> {
    const [r] = await tx.insert(customers).values(data).returning();
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      address: r.address,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      orderCount: 0
    };
  }

  async update(
    id: number,
    data: Partial<{ name: string; email: string; phone: string; address: string; note: string }>,
    tx: DbOrTx = this.db
  ): Promise<CustomerDto | null> {
    const [r] = await tx.update(customers).set(data).where(eq(customers.id, id)).returning();
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      address: r.address,
      note: r.note,
      createdAt: r.createdAt.toISOString()
    };
  }
}
