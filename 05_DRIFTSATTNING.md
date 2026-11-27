# Supabase och Vercel – installation

## 1. Förbered
- Gör befintligt repo privat om det inte redan är det. Skapa branch (t.ex. `bjallerholm-christmas-1887`). Spara backup av gamla spelet. Använd privat arbetskopia, inte public Git eller öppen upload av spelpaketet.
- Kontrollera Next.js-version, package manager och Node-version i repo, uppgradera bara om nödvändigt. Installera `@supabase/supabase-js` och valt sessions-/valideringsbibliotek som passar befintlig version. Lägg `.env.local` och andra riktiga `.env*` i .gitignore, behåll endast exempel. Lägg reference och ursprungszip utanför deploy. Kopiera endast manifestets serverdata.

## 2. Skapa Supabase
1. Skapa ett separat Supabase-projekt för mordgåtan. Välj region nära deltagarna om tillgängligt. Gratisnivån bör vara tillräcklig för liten, kortvarig fest; verifiera aktuella kvoter och eventuell paus/inaktivitet i Dashboard.
2. SQL Editor → New query → klistra in `teknik/001_bjallerholm.sql` → Run en gång. Det är en initial migration med avsiktligt fel vid andra körning; använd versionshanterade migrationsfiler för senare ändringar. Kör inte på en redan använd databas utan granskning/backup.
3. Kör `teknik/002_smoke_test.sql` separat. Den gör testmutationer i test-mode och slutar med ROLLBACK. Om den fallerar, rollback och granska; fortsätt inte förrän grön. Kontrollera Table Editor: två game_state-rader, övriga speltabeller tomma. RLS på alla sex, inga klientpolicyer, no anon/auth grants. Kontrollera Data API exposed schema public, men endast server-key får anropa spelobjekten.
4. Under Settings/API Keys eller Connect hämta project URL, publishable key och server secret. Legacy anon/service_role kan användas om befintligt projekt kräver. Aktivera Supabase Realtime och tillåt public Broadcast enbart för ofarliga förändringssignaler (se 03). Publicera inte speltabeller i `supabase_realtime` för klienter. Inga dataförändrings-payloads behövs.

## 3. Miljövariabler lokalt
Kopiera `teknik/.env.example` till `.env.local` i appens rot och ersätt platshållare.

| Variabel | Exponering | Kommentar |
|---|---|---|
| NEXT_PUBLIC_SUPABASE_URL | klient ok | project URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | klient ok | publishable/legacy anon |
| SUPABASE_SECRET_KEY | endast server | ny secret key; alternativt SUPABASE_SERVICE_ROLE_KEY (legacy) |
| SESSION_SECRET | endast server | `openssl rand -hex 32`, unik per miljö |
| GM_PIN | endast server | slumpmässig, helst 8+ siffror eller längre fras; säg inte till deltagarna |
| GAME_JOIN_CODE | endast server | separat gemensam festkod; dela privat med deltagare |
| APP_ORIGIN | server | exakt http://localhost:3000 eller HTTPS-domän, ingen slash sist |
| SESSION_TTL_HOURS | server | 12 rekommenderat |
| REALTIME_ENABLED | server | true; false för pollingtest |

Exempel `npm run dev`, `npm run build`, `npm run lint` (anpassa till faktiska scripts). Använd separat Supabase-projekt för utvecklingsmiljön om möjligt, annars separata mode-rader och tvinga preview/dev till test-only via serverkonfiguration. Lägg då till servervariabel `ALLOWED_GAME_MODES=test` och enforce i samtliga routes; i live `live,test`. Ha olika session secrets och PIN för preview/live. Kopiera inte riktiga hemligheter till AI-chat, README, git eller screenshots.

## 4. Vercel
- Befintligt Vercel-projekt → Settings → Environment Variables. Sätt ovanstående värden för rätt miljö (Production, Preview, Development); sätt `APP_ORIGIN` till exakt använd domän i respektive deploy. Preview med egen explicit origin; inte en godtycklig wildcard. Om gamla projektet har andra secrets, bevara bara nödvändiga och migrera försiktigt. Sätt `ALLOWED_GAME_MODES=test` för Preview och `live,test` för Production. Redeploy efter ändringar i env. Publishable-variabler inbäddas vid build; secret aldrig NEXT_PUBLIC.
- Testa preview med testläge, kontrollera Vercel runtime/logs, privata PNG och WebP via auth-route. Använd Supabase Broadcast REST från servern; testa att polling fungerar även om Realtime avstängt. Kör samtliga P0 i `04_ACCEPTANSTESTER.md` och dokumentera resultat. Värdens godkännande innan live release. Om det gamla spelet måste vara kvar: använd separat branch/projekt eller route namespace; låt AI föreslå utan att skriva över gamla produktionsspel okontrollerat.

## 5. Speldagen
- Några dagar före: verifiera Supabase är aktivt, Vercel production URL, mobilanslutning, PIN, ledtrådsbilder, 13 rollval och omröstningar i testläge. Kontrollera att live inte fått testdata. Ladda telefoner och ha stabilt wifi/mobildata; använd QR-kod till länken och dela inträdeskod privat. Ingen QR-kod med GM-PIN.
- Spelledaren väljer live, återställer endast om det behövs med dubbel bekräftelse, öppnar kontrollpanel. Alla deltagare väljer rätt roll. Undvik reset när spel pågår. Tydligt live/test-märke.
- Om servern är otillgänglig: fortsätt med utskrivna rollkort, ledtrådar och pappersröster; försök återansluta i paus. Inga automat-timers, ingen tvångspaus i det fysiska spelet. Efter festen kan GM återställa/radera speldata, begränsa åtkomst och ta bort inaktiva deployment. Återkalla/rotera secrets om läckta.
