# Technická dokumentace — Dřevěnka s.r.o.

## 1. Přehled systému

Aplikace řeší skladovou evidenci, správu produktů a kategorií, příjem objednávek zákazníků, přesuny mezi dvěma sklady (Hlavní sklad Hradec a Garáž Třebechovice), inventurní korekce, úplnou auditní historii pohybů a měsíční přehledy obratu podle kategorií.

## 2. Třívrstvá architektura a směry závislostí

Backend je rozčleněn do vrstev s přísně jednosměrnými závislostmi:

```text
[ Presentation: src/api ]
           │
           ▼
[ Business Logic: src/services ]
           │
           ▼
[ Data Access: src/repositories + src/db ]
           │
           ▼
[ Domain Core: src/domain ]
```

- **`src/domain/`**: Entity DTO, výpočtové funkce (`centsToCzk`, `computeHealthStatus`), doménové výjimky (`InsufficientStockError`, `ConflictError`, `ForbiddenOperationError`, `NotFoundError`, `ValidationError`). Neimportuje žádnou jinou vrstvu.
- **`src/db/` & `src/repositories/`**: Drizzle ORM schéma (`schema.ts`), připojení k PostgreSQL / PGlite (`client.ts`), SQL migrace (`drizzle/`) a repozitáře zapouzdřující SQL dotazy a transakce.
- **`src/services/`**: Aplikační služby (`CatalogService`, `StockService`, `CustomerService`, `OrderService`, `ReportService`). Vynucují obchodní pravidla v databázových transakcích a neimportují `api/` ani přímo `db/`.
- **`src/api/`**: Express routery, Zod validace vstupních payloadů a globální `errorHandler`. Komunikuje výhradně přes `ServiceContainer`.

Dodržování jednosměrnosti závislostí je ověřováno automatizovaným testem `backend/tests/architecture.test.ts`.

## 3. Datový model (ER diagram)

Schéma obsahuje 11 tabulek včetně vazby M:N (`product_categories`) a cizích klíčů s `ON DELETE RESTRICT` pro ochranu historie.

```mermaid
erDiagram
    CATEGORIES ||--o{ PRODUCT_CATEGORIES : "patří do"
    PRODUCTS ||--o{ PRODUCT_CATEGORIES : "má kategorie (M:N)"
    PRODUCTS ||--o{ STOCK_LEVELS : "evidováno v"
    WAREHOUSES ||--o{ STOCK_LEVELS : "drží zásoby"
    PRODUCTS ||--o{ STOCK_MOVEMENTS : "mění stav"
    WAREHOUSES ||--o{ STOCK_MOVEMENTS : "místo pohybu"
    CUSTOMERS ||--o{ ORDERS : "vytváří (RESTRICT)"
    ORDERS ||--o{ ORDER_ITEMS : "obsahuje"
    PRODUCTS ||--o{ ORDER_ITEMS : "položka"
    ORDER_ITEMS ||--o{ ORDER_ITEM_ALLOCATIONS : "alokováno z"
    WAREHOUSES ||--o{ ORDER_ITEM_ALLOCATIONS : "výdejní sklad"
    STOCK_TRANSFERS ||--o{ STOCK_MOVEMENTS : "generuje 2 pohyby"
    ORDERS ||--o{ STOCK_MOVEMENTS : "váže pohyby"
```

## 4. Životní cyklus zásob a objednávek

```mermaid
flowchart LR
    A["Příjem na sklad (RECEIPT)"] -->|"quantity +N"| B["Volná zásoba"]
    B -->|"Přijetí objednávky (ORDER_RESERVE)"| C["Rezervováno (CONFIRMED)"]
    C -->|"Expedice (ORDER_SHIP)"| D["Vydáno zákazníkovi (SHIPPED)"]
    C -->|"Storno (ORDER_RELEASE)"| B
    B -->|"Přesun mezi sklady (TRANSFER_OUT / IN)"| B
    B -->|"Inventura (INVENTORY_ADJUST)"| B
```

### Klíčové invarianty vynucené aplikací i databází

1. **Nelze vydat víc, než je k dispozici:** V transakci se řádky `stock_levels` uzamknou (`SELECT ... FOR UPDATE`), zkontroluje se `quantity - reserved_quantity >= požadováno` a v databázi platí omezení `CHECK (quantity >= 0 AND reserved_quantity >= 0 AND reserved_quantity <= quantity)`.
2. **Neměnnost cen v objednávkách:** Tabulka `order_items` ukládá `unit_price_cents`, `product_name_snapshot` a `product_sku_snapshot` v okamžiku přijetí objednávky. Pozdější úprava ceníku v `products` existující objednávky nemění.
3. **Úplná dohledatelnost pohybů:** Žádný endpoint nemění `stock_levels.quantity` bez současného vložení záznamu do `stock_movements` v téže transakci.
4. **Ochrana zákazníků před smazáním:** `DELETE /api/customers/:id` vrací `403 Forbidden` a v DB je vazba `orders.customer_id` chráněna `ON DELETE RESTRICT`.

## 5. Rozvedení rozhodnutí k otevřeným bodům

1. **Objednávka ze dvou skladů naráz:** Oddělení zákaznické položky (`order_items`) od skladové alokace (`order_item_allocations`) umožňuje transparentně rozdělit výdej mezi Hradec a Třebechovice, aniž by se položka v košíku duplikovala. Pokud by v budoucnu klient zavedl samostatné poštovné za dva balíky, lze v `OrderService.createOrder` snadno omezit výběr na jediný sklad nebo na UI nabídnout přepínač.
2. **Okamžik odečtení zásoby:** Dvoufázový model (`reserved_quantity` při přijetí objednávky, odpočet `quantity` při expedici) řeší hlavní bolest klienta (souběžný prodej téhož kusu před expedicí) a zároveň udržuje přehled o fyzickém počtu kusů v regálu pro inventury a kontrolu skladu.
3. **Záporný stav vs. inventura:** Zákaz záporného stavu v kombinaci s `INVENTORY_ADJUST` zaručuje, že žádný překlep nezkreslí bilanci a každý rozdíl ze skladu má jasného původce a důvod.
4. **Varianty produktu:** Samostatný záznam produktu na variantu se stejným názvovým základem a sdílenými kategoriemi umožňuje evidovat odlišné skladové stavy i minimální zásoby pro každou barvu či velikost bez komplikace datového modelu.
5. **Změna objednávky po potvrzení:** Zákaz tiché editace potvrzené objednávky chrání auditní stopu pohybů a fixované ceny; náprava omylu probíhá stornem a vytvořením nové objednávky.

## 6. Přehled REST API endpointů

| Metoda | Endpoint | Popis |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Kontrola běhu backendu |
| `GET / POST` | `/api/categories` | Seznam a vytvoření kategorie |
| `GET` | `/api/warehouses` | Seznam skladů (Hradec, Třebechovice) |
| `GET / POST` | `/api/products` | Seznam (filtr dle názvu/kategorie) a vytvoření produktu |
| `GET / PATCH` | `/api/products/:id` | Detail a aktualizace produktu (včetně cen a M:N kategorií) |
| `POST` | `/api/stock/receipt` | Příjem zboží na vybraný sklad |
| `POST` | `/api/stock/transfer` | Transakční přesun volné zásoby mezi sklady |
| `POST` | `/api/stock/adjust` | Inventurní korekce fyzického stavu s důvodem |
| `GET` | `/api/stock/movements` | Auditní deník pohybů (filtr dle produktu, skladu, typu) |
| `GET / POST / PATCH` | `/api/customers` | Evidence zákazníků (`DELETE` vrací `403`) |
| `GET / POST` | `/api/orders` | Seznam a přijetí objednávky (kontrola a rezervace zásob) |
| `POST` | `/api/orders/:id/ship` | Expedice objednávky a fyzický odpočet zásob |
| `POST` | `/api/orders/:id/cancel` | Storno potvrzené objednávky a uvolnění rezervací |
| `GET` | `/api/reports/dashboard` | Souhrn pro úvodní obrazovku (pod minimem, obrat, pohyby) |
| `GET` | `/api/reports/low-stock` | Seznam produktů pod minimem s doporučením doobjednání |
| `GET` | `/api/reports/monthly-revenue` | Měsíční obrat celkový a rozpad podle kategorií (`?year=&month=`) |
