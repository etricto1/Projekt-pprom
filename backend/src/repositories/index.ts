import type { AppDb } from "../db/client.js";
import { CategoryRepository } from "./category.repository.js";
import { CustomerRepository } from "./customer.repository.js";
import { OrderRepository } from "./order.repository.js";
import { ProductRepository } from "./product.repository.js";
import { StockRepository } from "./stock.repository.js";
import { runInTransaction, type DbOrTx } from "./types.js";
import { WarehouseRepository } from "./warehouse.repository.js";

export interface RepositoryContainer {
  categories: CategoryRepository;
  warehouses: WarehouseRepository;
  products: ProductRepository;
  stock: StockRepository;
  customers: CustomerRepository;
  orders: OrderRepository;
  transaction: <T>(fn: (tx: DbOrTx) => Promise<T>) => Promise<T>;
}

export function createRepositories(db: AppDb): RepositoryContainer {
  return {
    categories: new CategoryRepository(db),
    warehouses: new WarehouseRepository(db),
    products: new ProductRepository(db),
    stock: new StockRepository(db),
    customers: new CustomerRepository(db),
    orders: new OrderRepository(db),
    transaction: <T>(fn: (tx: DbOrTx) => Promise<T>) => runInTransaction(db, fn)
  };
}

export type { DbOrTx };
