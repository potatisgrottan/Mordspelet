# Acceptanstester – före julafton
Ingen av UI-testerna är körd eftersom repo och Supabase inte är anslutna. Utvecklaren ska implementera automatiska enhets-/integrationstester och Playwright där möjligt, och fylla i faktiskt utfall. Kör SQL smoke test efter migration. Använd separat testläge och helst separat Supabase-projekt för utveckling. Följande är bindande godkännandekriterier; samtliga P0 måste passera.

| ID | Prioritet | Test | Förväntat resultat |
|---|---|---|---|
| S01 | P0 | Inventera repo, baseline och diff | Befintlig funktionalitet återanvänds; build/lint/typecheck passerar eller kvarstående avvikelse dokumenteras |
| S02 | P0 | Dataimport: 13 roles, 19 medlemmar, 20 öppningsporträtt inkl värd, 2 hemliga tomteporträtt, 15 clues | Matchar manifestet; inga tappade texter eller bilder |
| S03 | P0 | Granska Julknas, Snöslir, Brevsnok och facit efter import | Skimrande förgrenat sigill, två paketslädar/P7, Brevsnok ingen exakt tid, nisseidentitet ej krav, 1869–1887 |
| S04 | P0 | Zooma L05/L06/L10 och jämför original-PNG | Silverhalvmåne, dubbel kvadrat och vila-symboler bevarade; inga extra symboltolkningar före rätt kort |
| A01 | P0 | Öppna utan join-kod; fel kod, korrekt kod | Ingen person-/privatdata före gate; rätt kod visar 14 alternativ |
| A02 | P0 | Två klienter väljer samma roll samtidigt | En lyckas, en 409; global upptagen status |
| A03 | P0 | Samma session försöker välja en annan roll via POST | Avvisas; samma roll-retry idempotent |
| A04 | P0 | Refresh, back, direkt URL till annans roll | Egen roll kvar; inga andra privata uppgifter |
| A05 | P0 | GM återställer roll, gamla klienten försöker läsa/rösta | Privat åtkomst förloras, token kan inte rösta utan aktiv claim; ny enhet kan låsa ledig roll |
| A06 | P0 | Fel GM-PIN, manipulation av GM-flagga, direkt GM-API | 403/401; rätt PIN öppnar endast rätt mode; rate limit 429 |
| A07 | P0 | Ändrad cookie, expiry, stale generation, cross-mode | Avvisas; ingen privat data |
| A08 | P0 | Direkt Supabase Data API med publishable/anon och authenticated | Inga spelrader, tokens, ballots; inga bj_* RPC-anrop |
| A09 | P0 | Inspektera byggassets, source maps, RSC, network, public, next/image, reference paths | Inga hemliga roller/facit/kartor/dolda clues/PIN/service secret före behörighet |
| A10 | P0 | CSRF POST från annan origin, fel content type, GET mutation, ID/path traversal | Nekas utan mutation eller filläckage |
| C01 | P0 | Initialt inga clues, GM avslöjar L10 först, därefter L01 | Endast två syns; valfri ordning tillåten, visningsordning korrekt |
| C02 | P0 | GM döljer L10 när spelaren zoomar | Kort/dialog försvinner; direkt bild/text API nekas, no-store |
| C03 | P0 | GM visar R03; skiftar akt utan att avslöja fler | Reserv synlig; aktbyte förändrar inte clue-status |
| C04 | P0 | Realtime normalfall på 13 browser contexts | Samtliga får korrekt ny status, utan refresh; mål ≤2 s under bra nät |
| C05 | P0 | Blockera Realtime, skicka falsk signal, offline/online | Polling konvergerar ≤5 s efter återanslutning i degraderat läge; falsk signal ändrar inget |
| C06 | P0 | Samtidig reveal/hide, reset, försenat state-svar | Revision/generation skyddar mot gammalt svar; slutligt DB-state vinner |
| V01 | P0 | Omröstning stängd, försök rösta via API | Nekas; inga candidates i röstvyn före öppning |
| V02 | P0 | Öppna huvudrunda med 13 claims | 13 rösträtter, 12 kandidater per spelare (egen exkluderad), inga barn/GM/tomtar |
| V03 | P0 | Välj flera (A+B), bekräfta; dubbla klick/retry | En ballot, A och B +1 vardera, samma retry idempotent |
| V04 | P0 | Tom lista, dubblett, egen roll, okänd kandidat, fel runda/mode | Avvisas, ingen röständring |
| V05 | P0 | Samtidigt två olika ballots från samma roll | Exakt en vinner; annan 409 BALLOT_LOCKED |
| V06 | P0 | Telefonbyte efter skickad ballot | Ny rollsession ser redan röstat; kan inte ändra eller rösta igen |
| V07 | P0 | Räkna {A,B},{B,C},{A} från skilda behöriga roller | A=2, B=2, C=1, 3 inlämnade; inte kombinationsröster |
| V08 | P0 | GM-vy live + spelarnas network | GM ser aggregat + count; inte voter→choices, spelare ser inte tally förrän publicerad |
| V09 | P0 | Stäng med saknade röster | 409 tills GM uttryckligen bekräftar; inga nya ballots efter stängning |
| V10 | P0 | Lika relevanta positiva poäng, ny skiljerunda | Exakt hela tie-gruppen, egen roll exkluderad, samma eligible snapshot, separata tally |
| V11 | P0 | Försök runoff med olika poäng, utomstående, nolltie, ofullständig tie-grupp | Nekas; beslutspåverkande ties hanteras manuellt |
| V12 | P1 | Upprepad tie eller flera tie-grupper i tidigare rundor | GM kan använda stängd källrunda, inga automatiska top-2; diskussion kan avgöra |
| V13 | P0 | Publicera/dölj stängd tally; öppna ny runda | Endast avsiktlig publicering syns, gammal tally avpubliceras vid nästa runda |
| F01 | P0 | Försök final före låst slutanklagelse eller medan runda öppen | Nekas; ingen lösning i spelarnas payload |
| F02 | P0 | Lås korrekt mängd i hemligt facit; inte reveal | Ingen score/facit för spelare |
| F03 | P0 | Reveal exakt rätt mängd, delvis, rätt + oskyldig, ingen | Vinst, oavgjort, oavgjort, förlust; ordning oviktig |
| F04 | P0 | Efter reveal läs final/porträtt | Tillåten slutberättelse och score; andra privata rollkort fortfarande skyddade |
| R01 | P0 | Reset test medan live har data; stale cookie | Test rensas, live orört, gamla sessioner ogiltiga, dubbel bekräftelse |
| R02 | P0 | Reset under röstande/reveal; två GM-enheter | Atomiskt state, ingen röst från gammal generation; verifiera live separat |
| U01 | P1 | 320–1440 px, iOS/Android, zoom och rotation | Läsbar, ingen sidscroll, bottennav, 44px knappar, keyboard och tydliga fokus |
| U02 | P1 | prefers-reduced-motion, låg prestanda, 3G | Ingen störande animation; inga dolda assets hämtas; lazy load och användbar fallback |
| U03 | P1 | 19 deltagare i 13 roller, full playthrough | Alla ledtrådar kan levereras, flexibelt tempo, komplett final, ingen spoiler |

### Praktiskt testprotokoll
1. Kör SQL smoke test (`002_smoke_test.sql`), kontrollera logg och rollback. Kör migrationsgranskning och negativa SQL-grants på riktiga Supabase-versionen.
2. Enhetstest DTO filtering, signature/expiry, set comparison scoring, ID validation, tie selection, route authorization, clue visibility; testa alla 13 roller mot alla andra 12 och samtliga dolda clues.
3. Playwright: 14 contexts (13 roller + GM); två parallella rollval, 13 ballots, dölja ledtråd, offline och reset. Testa finalens tre utfall i separata testkörningar. Testa separat klient utanför gate.
4. Produktionslik Vercel preview: no-store på känsliga endpoints, secret images i server deploy, Broadcast + polling, iOS Safari och Android Chrome; verifiera Supabase-free kvoter/aktivitet. Ingen produktionsrelease före P0-godkännande.
5. Dokumentera datum, commit, miljö, test-ID, PASS/FAIL, faktisk observation och eventuell avvikelse. Värden testar kontrollpanelen med minst två fysiska telefoner före julafton. Ha utskriven PDF-ledtrådar och pappersröster som reserv.
