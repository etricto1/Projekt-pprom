import {
  ConflictError,
  ForbiddenOperationError,
  NotFoundError,
  ValidationError
} from "../domain/errors.js";
import type { CustomerDto } from "../domain/types.js";
import type { RepositoryContainer } from "../repositories/index.js";

export interface CreateCustomerInput {
  name: string;
  email: string;
  phone?: string;
  address?: string;
  note?: string;
}

export interface UpdateCustomerInput {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  note?: string;
}

export class CustomerService {
  constructor(private readonly repos: RepositoryContainer) {}

  async listCustomers(search?: string): Promise<CustomerDto[]> {
    return this.repos.customers.findAll(search);
  }

  async getCustomer(id: number): Promise<CustomerDto> {
    const customer = await this.repos.customers.findById(id);
    if (!customer) {
      throw new NotFoundError(`Zákazník s ID ${id} nebyl nalezen.`);
    }
    return customer;
  }

  async createCustomer(input: CreateCustomerInput): Promise<CustomerDto> {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();
    if (!name || !email) {
      throw new ValidationError("Jméno a e-mail zákazníka jsou povinné.");
    }

    const existing = await this.repos.customers.findByEmail(email);
    if (existing) {
      throw new ConflictError(`Zákazník s e-mailem "${email}" již existuje.`);
    }

    return this.repos.customers.create({
      name,
      email,
      phone: input.phone?.trim() ?? "",
      address: input.address?.trim() ?? "",
      note: input.note?.trim() ?? ""
    });
  }

  async updateCustomer(id: number, input: UpdateCustomerInput): Promise<CustomerDto> {
    const existing = await this.repos.customers.findById(id);
    if (!existing) {
      throw new NotFoundError(`Zákazník s ID ${id} nebyl nalezen.`);
    }

    const updates: Parameters<typeof this.repos.customers.update>[1] = {};
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new ValidationError("Jméno zákazníka nesmí být prázdné.");
      updates.name = name;
    }
    if (input.email !== undefined) {
      const email = input.email.trim().toLowerCase();
      if (!email) throw new ValidationError("E-mail zákazníka nesmí být prázdný.");
      if (email !== existing.email) {
        const dup = await this.repos.customers.findByEmail(email);
        if (dup) throw new ConflictError(`Zákazník s e-mailem "${email}" již existuje.`);
      }
      updates.email = email;
    }
    if (input.phone !== undefined) updates.phone = input.phone.trim();
    if (input.address !== undefined) updates.address = input.address.trim();
    if (input.note !== undefined) updates.note = input.note.trim();

    const updated = await this.repos.customers.update(id, updates);
    if (!updated) throw new NotFoundError(`Zákazník s ID ${id} nebyl nalezen.`);
    return updated;
  }

  async deleteCustomer(_id: number): Promise<never> {
    throw new ForbiddenOperationError(
      "Zákazníky nelze mazat — jejich historie musí zůstat zachována pro řešení reklamací."
    );
  }
}
