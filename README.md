# Mordet på tomten – En stygg jul (Bjällerholms herrgård 1887)

En mobil-först Next.js-webbapp för rollspelet *Mordet på tomten – En stygg jul*.
Anpassat för **19 deltagare, 13 roll-/röstenheter, 4 familjer, 9 individuella vuxenroller och 1 spelledare**.

---

## Översikt & Arkitektur

- **13 Rollalternativ & 4 Familjegrupper**: Familjer (`Julknas`, `Snöslir`, `Degbuk`, `Brevsnok`) delar ett rollkort på en mobil och har en gemensam anonym röstsedel.
- **Ture Julfrid (Spelledare & Värd)**: Separat åtkomst via PIN-kod och dedikerad kontrollpanel (`/spelledare`).
- **Gemensam inträdeskod (`GAME_JOIN_CODE`)**: Skyddar porträtt och rollval mot utomstående.
- **Atomiskt lås**: När en roll bekräftas förseglas den till enheten via HMAC-signerad HttpOnly-cookie och låses i databasen så att ingen annan kan välja samma roll.
- **Mobil Bottom Navigation (5 flikar)**:
  1. **Min roll**: Introduktionsstöd, familjemedlemmar och sex expanderbara sektioner (alibi, faktiska handlingar, hemligheter, observationer, kunskap om andra, mål).
  2. **Ledtrådar**: Endast avslöjade ledtrådar syns (L01–L10 och reserver R01–R05). Zoomdialog med original-PNG och läsbar textkopia. Om spelledaren döljer ett kort försvinner det direkt.
  3. **Karta**: Spelarkarta över godset och gårdsplanen.
  4. **Gäster**: Porträttgalleri med 19 gäster och offentlig presentation (inga hemligheter).
  5. **Rösta**: Öppnas när spelledaren startar omröstning. 12 kandidater per spelare (egen roll utesluts automatiskt). Multi-val ("Klicka i den eller dem du tror är skyldiga"). Förseglad röstsedel ger kvitto.
- **Spelledarkontrollpanel (`/spelledare`)**:
  - Manuell aktstyrning (Akt I, Akt II, Akt III).
  - Utdelning och döljande av ledtrådar (L01–L10 och R01–R05).
  - Live anonym röstsammanräkning i realtid.
  - Skiljeomröstning vid lika röstetal mellan misstänkta.
  - Låsning av gruppens gemensamma slutanklagelse.
  - Finalavslöjande med automatiskt poängutfall (*vinst*, *oavgjort*, *förlust*), tomtens replik och facit.
  - Fullständigt manus (10 sidor), tidslinje, beviskedjor och hemlig karta.
  - Återställning av enskild roll samt total återställning med dubbel bekräftelse ("ÅTERSTÄLL LIVE" / "ÅTERSTÄLL TEST").

---

## Snabbstart lokalt

Kräver Node.js 20.9 eller senare.

```bash
# 1. Installera beroenden
npm install

# 2. Skapa lokal miljöfil
cp .env.example .env.local
```

Öppna `.env.local` och fyll i:
```env
SESSION_SECRET=minst_32_slumpmassiga_tecken_eller_hex
GM_PIN=1887
GAME_JOIN_CODE=bjallerholm
APP_ORIGIN=http://localhost:3000
ALLOWED_GAME_MODES=live,test
```

> **Obs:** Om Supabase-nycklar inte anges körs appen automatiskt mot den inbyggda in-memory testlagringen som upprätthåller exakt samma PostgreSQL-invarianter och RPC-logik.

```bash
# Kör tester
npm test

# Kör datavalidering mot manifest
npm run verify-data

# Starta utvecklingsserver
npm run dev
```

Öppna [http://localhost:3000](http://localhost:3000) i webbläsaren.

---

## Databas & Supabase Setup

För produktion i Supabase:
1. Skapa ett gratis projekt på [Supabase](https://supabase.com).
2. Gå till **SQL Editor** och kör migrationen i `teknik/001_bjallerholm.sql`.
3. Kör därefter `teknik/002_smoke_test.sql` för att verifiera alla säkerhetsprivilegier och tabellinvarianter.
4. Hämta projektets URL och Secret Key (eller Service Role Key) under **Settings > API Keys**.
5. Lägg in miljövariablerna i Vercel / `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SECRET_KEY` (eller `SUPABASE_SERVICE_ROLE_KEY`)
   - `SESSION_SECRET`
   - `GM_PIN`
   - `GAME_JOIN_CODE`
   - `APP_ORIGIN`
   - `ALLOWED_GAME_MODES=live,test`

---

## Säkerhets- och dataskyddsfunktioner

1. **Inga hemligheter i klientkod**: Inga privata rollkort, facit, dolda ledtrådar eller hemliga bilder finns i publika mappar eller klient-bundles.
2. **DTO Whitelist & Server-only**: All privat data levereras via auktoriserade server-endpoints (`/api/game/[mode]/...`) som verifierar sessionen och rollanspråket.
3. **Brute-Force & Rate Limiting**: Pseudonymiserad IP-spärr (`bj_take_login_attempt`) på inträdeskod och GM PIN.
4. **CSRF & Origin-kontroll**: Samtliga mutationer (POST) kräver exakt matchning mot `APP_ORIGIN`.
5. **No-Store Headers**: `Cache-Control: private, no-store, max-age=0, must-revalidate` på alla privata och dynamiska endpoints.
