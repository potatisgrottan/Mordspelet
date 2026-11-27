# Bjällerholm – teknisk överlämning 10.4–10.6
**HEMLIGT – endast värd och utvecklar-AI.** Mordet på tomten – En stygg jul, Bjällerholms herrgård, 24 december 1887.

## Börja här
1. Packa upp ZIP lokalt. Läs `01_MASTERPROMPT.md`, `02_FUNKTIONSSPECIFIKATION.md`, `03_TEKNISK_ARKITEKTUR.md` och `04_ACCEPTANSTESTER.md`.
2. Öppna den **befintliga** Next.js-kodbasen i utvecklar-AI:n (Claude, Antigravity eller motsvarande). Ge den masterprompten och detta paket som privat arbetsunderlag. Lägg inte hela paketet i repo eller public-katalogen.
3. Låt AI:n inventera kodbasen, bygga vidare på existerande UI, och implementera i en separat branch. Inget krav på nytt projekt eller ny frontend-ram.
4. Skapa ett gratis Supabase-projekt för spelet. Kör `teknik/001_bjallerholm.sql` en gång i SQL Editor. Kör därefter `002_smoke_test.sql` (transaktion som rullas tillbaka). Kopiera miljövariablerna enligt `05_DRIFTSATTNING.md`.
5. Utveckla och testkör med testläget. Kör acceptanstester innan produktionsdeploy. Kontrollera live/test-isolering och säkerhet på faktiskt Vercel-deploy.

## Innehåll och prioritet
- `spelunderlag/` är det faktiska digitala spelpaketet från steg 10.3, med enbart skyddad flytt av den tidigare public-mappen. Originalens texter och bilder är oförändrade. `manifest.json` beskriver sökvägar. Det finns 13 rollkort, 19 spelarkaraktärer, 1 värd, 2 hemliga tomteporträtt, 15 ledtrådskort, kartor och GM-material. `reference` innehåller äldre PDF-röstningsregler och används bara som referens.
- Funktion och röstning: **denna tekniska specifikation** är styrande; därefter digitala JSON-filer från 10.3. Inga ändringar av berättelsen, alibin eller ledtrådar. Vid verklig konflikt: rapportera till värden, gissa inte.
- Kandidat-ID är alltid `role-01` till `role-13` (inte `characterId`, trots otydlighet i game-config). Ett vuxet röstalternativ per roll; barn, värd och de två tomtarna är inte kandidater.
- Originalbilderna är auktoritativa för L05/L06/L10; textversionen är stöd.

## Status och begränsningar
SQL, testskript och tekniska instruktioner är levererade. Ingen faktisk repoåtkomst, Supabase-anslutning eller Vercel-deploy har gjorts. SQL har inte exekverats mot en riktig PostgreSQL-instans i detta arbete. AI:n måste köra migration, SQL-smoketest och UI-/säkerhetstester innan driftsättning. Detta är inte en färdig applikation.

## Tekniska val utöver uttryckliga krav
Gemensam inträdeskod (utan konton) rekommenderas och ingår för att skydda porträtt, förnamn och rollval. 6 små tabeller (5 spel + 1 inloggningsbroms). Realtime är en signal, inte dataauktoritet; polling reserv. Roll-ID är rösträtt även efter telefonbyte. Röstomgångar bevaras separat, bara beslutspåverkande positiva lika resultat används för skiljeomröstning. Test och live delar databas men aldrig tillstånd eller session. Inga påhittade speluppgifter.
