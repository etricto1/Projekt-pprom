# Dřevěnka s.r.o. — Sklad a objednávky (PPRO, Zadání B)

Webová aplikace pro řízení skladu a objednávek malého e-shopu s dřevěnými hračkami (**Dřevěnka s.r.o.**), provozujícího dva sklady (**Hlavní sklad Hradec** a **Garáž Třebechovice**).

## Spuštění pomocí Docker Compose

Požadavek pro spuštění jedním příkazem:

```bash
docker compose up --build
```

Po spuštění jsou služby dostupné na:
- **Webová aplikace (Frontend + API proxy):** `http://localhost:8080`
- **Backend REST API:** `http://localhost:3000/api/health`
- **PostgreSQL 16:** `localhost:5432` (databáze `drevenka`)

Při startu backend automaticky aplikuje SQL migrace z `backend/drizzle/` a při prázdné databázi nahraje syntetická ukázková data (`SEED_ON_START=true`).

## Lokální spuštění pro vývoj (bez Dockeru)

Pokud nemáte lokálně spuštěný Docker / PostgreSQL, backend podporuje i lokální embedded PostgreSQL (`@electric-sql/pglite` do složky `backend/.pglite`):

```bash
# 1. Backend (port 3000)
cd backend
npm install
npm run dev

# 2. Frontend (port 5173, v novém terminálu)
cd frontend
npm install
npm run dev
```

## Spuštění testů

Testy běží proti reálným PostgreSQL migracím (přes `@electric-sql/pglite`) a kontrolují i jednosměrné závislosti mezi vrstvami:

```bash
cd backend
npm test
```

## Architektura projektu

Backend je rozdělen do tří vrstev s přísně jednosměrnými závislostmi (`api -> services -> repositories -> domain`), což je ověřeno automatickým testem `backend/tests/architecture.test.ts`:
- `backend/src/domain/` — doménové typy, výpočty a výjimky (bez závislostí na ostatních vrstvách).
- `backend/src/repositories/` + `backend/src/db/` — relační databázové schéma (Drizzle ORM + PostgreSQL migrace) a datové operace.
- `backend/src/services/` — aplikační a obchodní logika v transakcích (rezervace, expedice, přesuny, inventury, výkazy).
- `backend/src/api/` — REST API v Expressu s validací pomocí Zod a mapováním doménových chyb na HTTP kódy.
- `frontend/` — responzivní React + TypeScript SPA optimalizovaná pro počítač i mobil ve skladu.

Podrobná technická dokumentace včetně ER diagramu je v souboru [docs/architecture.md](docs/architecture.md).  
Semestrální dokumentace projektu (popis řešení, architektonická rozhodnutí a změny požadované klientem) je v souboru [docs/Dokumentace semestrálního projektu.md](docs/Dokumentace%20semestrálního%20projektu.md).

## Rozhodnutí

1. **Objednávka ze dvou skladů naráz:** Povolili jsme rozdělení položky objednávky mezi oba sklady — systém prioritně alokuje z hlavního skladu v Hradci a chybějící kusy doplní z garáže v Třebechovicích (případně dle ruční preference skladu). Každý výdej má v tabulce `order_item_allocations` a v pohybech přesně zaznamenáno, ze kterého skladu se fyzicky vydalo, aniž by se zbytečně odmítla objednávka, když zboží na garáži leží.
2. **Co znamená „dost zásob“ a okamžik odečtení:** Dostupná zásoba je počítána jako fyzický stav minus rezervace potvrzených, dosud neexpedovaných objednávek (`available = quantity - reserved_quantity`). Při přijetí objednávky se kusy ihned v transakci zablokují (`ORDER_RESERVE`) a fyzicky odečtou až při expedici (`ORDER_SHIP`), čímž systém brání dvojímu prodeji i v době před zabalením balíku a zároveň zachovává přesný fyzický stav v regálech.
3. **Záporný stav:** Záporná zásoba je přísně zakázána v aplikační logice i databázovým omezením (`CHECK (quantity >= 0 AND reserved_quantity <= quantity)`). Pokud fyzický počet v garáži nesedí se systémem, narovná se inventurní korekcí (`INVENTORY_ADJUST`) s povinným textovým důvodem do auditního deníku pohybů.
4. **Varianty produktu:** Každá barevná nebo jiná varianta (např. červená a modrá káča) je vedena jako samostatný produkt s vlastním kódem SKU, cenou a skladovými stavy a sdílí společné kategorie. V malém skladu se každá varianta fyzicky počítá a naskladňuje zvlášť, takže tento model udržuje evidenci přehlednou bez duplicitních větví kódu.
5. **Změna objednávky po zaplacení / potvrzení:** Potvrzenou objednávku nelze zpětně tiše přepisovat ani v položkách, ani v cenách. Pokud zákazník před expedicí požaduje změnu, objednávka se stornuje (čímž se uvolní rezervace a zůstane dohledatelná stopa) a vytvoří se nová; po expedici je objednávka neměnná.
