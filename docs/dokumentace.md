# Dokumentace semestrálního projektu

**Předmět:** Pokročilé programování (PPRO), zimní semestr 2026/2027  
**Fakulta:** Fakulta informatiky a managementu, Univerzita Hradec Králové

| Položka | Hodnota |
| --- | --- |
| **Název projektu** | Dřevěnka s.r.o. |
| **Zvolené zadání** | B |
| **Jméno a příjmení** | Tomáš Etrich |
| **Repozitář na GitHubu** | https://github.com/etricto1/Projekt-pprom |
| **Datum poslední úpravy** | 13.12.2026 |

---

## 1. Popis řešení

Aplikace slouží ke správě zásob a objednávek pro malý e-shop s dřevěnými hračkami Dřevěnka s.r.o. Je určena majiteli a skladníkům, kteří obsluhují dva sklady (Hlavní sklad Hradec a Garáž Třebechovice). Řeší hlavní problém provozu dvou skladů – ztrátu přehledu o reálně dostupném zboží a riziko dvojího prodeje. Systém hlídá dostupné kusy (fyzický stav minus rezervace), při objednávce zboží ihned zarezervuje (případně rozdělí mezi oba sklady), hlídá minimální zásoby a eviduje historii pohybů, zákazníky i měsíční obrat.

Technicky je aplikace rozdělena na frontend a backend:

- Frontend je responzivní webová aplikace v Reactu a TypeScriptu (Vite).
- Backend je Node.js / Express REST API s vrstvami `api -> services -> repositories -> domain` a validací přes Zod.
- Komunikace probíhá přes HTTP/JSON na rozhraní `/api` (lokálně přes Vite proxy, v Dockeru přes Nginx).
- Data jsou uložena v relační databázi PostgreSQL pomocí Drizzle ORM (v Dockeru jako samostatný kontejner PostgreSQL 16, lokálně bez Dockeru ve vestavěné databázi).

---

## 2. Rozhodnutí

| Č. | Rozhodnutí | Důvod | Datum |
| --- | --- | --- | --- |
| R1 | Jazyk: TypeScript (frontend i backend) | Statická typová kontrola snižuje riziko chyb při práci se skladovými stavy a objednávkami a umožňuje sdílet stejný jazyk napříč celým projektem. | 13.12.2026 |
| R2 | Framework: React + Vite (frontend), Express (backend) | Zadání žádá relační databázi v kontejneru; PostgreSQL má oficiální obraz a běží stejně u mě i u vyučujícího. | 13.12.2026 |
| R3 | Rozdělení do vrstev: `api -> services -> repositories -> domain` | Přísně jednosměrné závislosti oddělují obchodní logiku a transakce (rezervace, expedice, přesuny) od HTTP vrstvy a databázových dotazů, což usnadňuje údržbu i testování. | 13.12.2026 |
| R4 | Knihovny: Drizzle ORM, Zod, pg / @electric-sql/pglite, lucide-react | Drizzle ORM poskytuje typově bezpečnou práci s PostgreSQL a SQL migracemi; Zod validuje vstupy na API; @electric-sql/pglite umožňuje spustit aplikaci lokálně bez Dockeru; lucide-react dodává jednotné ikony. | 13.12.2026 |
| R5 | Způsob testování: Vitest + Supertest nad @electric-sql/pglite | Testy běží proti reálným PostgreSQL migracím v embedded databázi (bez nutnosti mockovat SQL) a součástí je i automatický test `architecture.test.ts`, který hlídá jednosměrné závislosti mezi vrstvami. | 13.12.2026 |
| R6 | Responzivní, v hnědé paletě s ostrými hranami | Čistý pracovní vzhled v odstínech hnědé a krémové bez rušivých barev a s minimálním zaoblením (4px). Přehled Upozornění s KPI kartami a tabulkami se na mobilu přepíná do karet pro pohodlnou práci přímo ve skladu. | 13.12.2026 |

---

## 3. Změny požadované klientem

| Č. | Datum | Požadavek klienta | Řešení a dopad na návrh | Stav |
| --- | --- | --- | --- | --- |
| Z1 | 13. 12. 2026 | „Potřeboval bych aby stránka měla hnědé barvy, a ne tak zaoblené hrany“ | UI změněno do hnědých barev a hrany méně zaoblené | hotovo |
| Z1 | 13. 12. 2026 | „Co hoří přejmenuj na ‚Upozornění‘“ | Přejmenoval „Co hoří“ na „Upozornění“ | hotovo |
| Z1 | 13. 12. 2026 | „Víc hnědé“ | „Přidal ještě víc hnědé barvy, hlavně do tlačítek“ | hotovo |
