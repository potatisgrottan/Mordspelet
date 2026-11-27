# Teknisk arkitektur och API-kontrakt

## Systemgränser
Next.js på Vercel, Supabase PostgreSQL och Realtime. App Router om befintlig kodbas använder det; annars motsvarande Pages Router API. Node runtime för serverfiler och kryptografi. Ingen långlivad minneslagring i Vercels funktioner. Alla muterbara speltillstånd i Supabase; ingen lagring av porträtt eller rolltexter i databasen. Inget konto som gästerna behöver registrera. Vercel och Supabase faktiska versioner/nyckeltyper verifieras vid implementation.

```
Spelare / GM → HTTPS Next.js API → service-only Supabase RPC + SELECT
              ↓ server-only innehåll        ↓ atomiskt tillstånd
              svar med filtrerad DTO         revision + signal_topic
              ↑                            ↓
              omhämtning ← Realtime { changed: true } + polling
```

### Speldata
Underlagets `server/catalogue` innehåller de tidigare public-filerna. Efter godkänd inträdeskod kan porträtt och offentliga karaktärsdata levereras via API eller kontrollerad serverrendering. `portrait` i käll-JSON är en äldre `/portraits/...`-sökväg, inte tillstånd att göra filen offentlig: resolva via serverns manifest till `/api/assets/portrait/{id}`. `publicIntroduction` är enda tillåtna offentliga introduktionsfältet, aldrig privat `introduction` från rollkortet. Privat rollkort läses efter rollkontroll. `server/clues` index, kort och originalbilder är privat; endast avslöjade kort returneras. `server/gm` endast GM, utom uttryckligen publicerad final. Fyndbild (inte tidigare offentlig) serveras efter L01, GM får alltid se. `reference` deployas aldrig. Kartor och inbjudan till deltagare efter gate. Källans innehåll ska inte skrivas om. Bevara original PNG; använd text från JSON separat. Verifiera att serverfiler verkligen inkluderas i Vercels output file tracing (vid fs-läsning använd explicit allowlist/tracing includes som passar Next-versionen, eller server-only statiska imports). Testa på deploy, inte enbart lokalt. Serverbilder får inte gå via publik Next Image-optimeringscache; använd vanlig img + skyddad URL och redan optimerat WebP där lämpligt.

### Sessionsmodell och skydd
- Gemensam inträdeskod `GAME_JOIN_CODE` är ett tekniskt förslag för privat tillställning (separat från GM_PIN). Start visar stämning men inga riktiga namn före gate. GM går via Ture efter gate. Deltagare behöver inget konto. Koden skyddar mot utomstående men inte mot en annan inbjuden person som väljer fel roll medvetet; GM kan återställa. Behöver strikt personverifiering införs individuella koder först efter värdens godkännande.
- Server genererar kryptografiskt slumpmässig 32-byte token vid godkänd inträdeskod. Signerad, HttpOnly cookie innehåller token, typ (guest/player eller gm), mode, serverbestämt game-ID, generation och expiry. Signera HMAC-SHA-256 med minst 32-byte `SESSION_SECRET` via välbeprövat sessionsbibliotek eller granskad implementation; jämför signatur konstanttid och validera schema. Använd separata namn för live/test och gärna Path där det fungerar; sessionsscope bestäms på servern av route/mode, inte klientens JSON. Ingen token i URL/localStorage. Secure i HTTPS, SameSite=Lax eller Strict, HttpOnly, TTL ca 12 timmar, no Domain. Vid sessionexpiry måste värden återställa rollen om den förlorats; värdens egen PIN kan återge GM-åtkomst.
- Roll väljs med samma token som skapades vid inträde; SHA-256 av den slumpmässiga token lagras i `bj_role_claims`. `UNIQUE(game_id, token_hash)` och primärnyckel (game,role) ger en roll per session och endast en session per roll. Skicka inte rå token till Supabase/logg. GET och mutationer verifierar signerad cookie, expiry, generation, rätt mode, aktivt claim för token; klienten kan inte ange eget voter-ID. Efter GM-release förlorar sessionen omedelbart privat åtkomst och kan välja ny ledig roll. Release gäller även tidigare cookie trots att den ännu är signerad. Servern skickar aldrig ett annat rollkorts privata data på begäran från spelare.
- GM login: verifiera PIN på servern (konstanttidsjämförelse av hash i minnet); använd aldrig NEXT_PUBLIC_ för hemligheter. GM-cookie signeras separat och behörighet kontrolleras för varje GM-route. Inga identiteter eller adminflaggor från query/localStorage. GM kan logga in på flera egna enheter, men servern serialiserar mutationsanrop. Vid reset ogiltigförklaras alla sessioner för aktuellt mode via generation.
- Brute force: `bj_take_login_attempt` för HMAC-pseudonymiserad IP/scope (bara från verifierad proxy-header), separat scope för join/GM + mode, t.ex. 5 GM-försök per minut per IP och 30 per minut globalt; join något generösare pga delat wifi. Inkrementera innan jämförelse, returnera 429 med Retry-After; fail closed om DB är nere. Global gräns kan tillfälligt bromsa alla, visa begriplig hjälp. Ingen PIN i loggar, inga råa IP:n i databasen. Rensa äldre begränsningsrader efter festen; lägg inte själv in en ny dyr tjänst. Lägg Vercel firewall/rate limit om tillgängligt som extra skydd.
- Alla tillståndsändringar POST/PATCH/DELETE; CSRF via exakt Origin enligt `APP_ORIGIN` och cookie SameSite, reject saknad/felaktig origin för browser mutations; JSON content-type och begränsade payloads. Inga muterande GET. Sätt no-store, private, max-age=0 på alla privata/dynamiska svar inkl. bilder, RSC och resultatsidor; inga CDN/offline/service-worker caches av privat innehåll; undvik Link-prefetch av privata rutter. Kontrollera session vid återkomst/back-forward cache. Content Security Policy (same-origin, Supabase HTTPS/WSS som behövs), frame-ancestors none, nosniff, referrer policy no-referrer. Escape all text som textnoder, inte innerHTML. Ingen analytics med röster eller privata data.
- Supabase service secret bypassar RLS: central server-only client (`@supabase/supabase-js`, auth persistSession/autoRefreshToken=false), ingen användar-token på adminclient. Använd `SUPABASE_SECRET_KEY` eller legacy `SUPABASE_SERVICE_ROLE_KEY`, aldrig exponera. RLS deny by default och explicita grants i migration. Endast server anropar bj_* RPC. Ge inte klienten råa tabellrader eller funktioner. Privata referenser/facit får inte ligga i publik Git-historik, byggassets eller deploy logs. Om repo varit offentligt, gör privat först och inspektera gamla hemligheter; borttagning från senaste commit räcker inte.
- Privacy: GM-vy visar antal röster och aggregering, ingen ballot-tabell eller voter-identitet. Databasen behöver internt role-ID för dubblettskydd; inte kryptografiskt anonymt mot databasägaren. Radera röster vid reset och efter fest när de inte behövs. Röster, sessioner, förnamn och privata speltexter får inte hamna i loggar eller telemetry. Enskilda röster kan ibland härledas via live-förändringar i små grupper; använd inte per-röst tidsstämplar i GM-vy och undvik att koppla förändringar till identifierade deltagare. Live aggregate är uttryckligt önskemål.

## Databas
Migration `teknik/001_bjallerholm.sql` innehåller sex små tabeller med bj_-prefix. Två game_state-rader skapas: live/test. Alla mutationsfunktioner tar game-ID och generation och låser samma game_state-rad `FOR UPDATE`; varje förändring ökar revision (idempotenta retries kan behålla revision). Transaktion och unika constraints skyddar samtidiga anrop. Inga klientpolicyer. Inget facit i SQL.

| Tabell | Nyckel | Data |
|---|---|---|
| bj_game_state | id, unique mode | generation, revision, random signal_topic, act, final accusation, publiceringsstatus |
| bj_role_claims | game_id + role_id | hash av sessionstoken; unik per spel |
| bj_clue_status | game_id + clue_id | revealed, changed_at; saknad rad = dold |
| bj_voting_rounds | id, game_id+round_no | kandidater, eligible snapshot, main/runoff + källrunda, stängning |
| bj_votes | round_id + voter_role_id | unik vald mängd i text[], ingen klientåtkomst |
| bj_login_limits | scope | fast tidsfönster, attempts |

Använd mutationerna `bj_claim`, `bj_release_role`, `bj_set_clue`, `bj_set_act`, `bj_open_round`, `bj_cast_vote`, `bj_close_round`, `bj_publish_round`, `bj_lock_accusation`, `bj_unlock_accusation`, `bj_reveal_final`, `bj_reset_game`, `bj_take_login_attempt`. `bj_tally` aggregerar. `bj_valid_roles`, `bj_lock_game`, `bj_touch` är service-only hjälpmetoder, inte publika API:er. `bj_open_round` tar p_parent vid runoff (stängd källrunda, default senaste); alla kandidater som har samma positiva poäng där måste ingå. Om SQL-funktionen returnerar specifik domänfeltext, översätt till HTTP 409/403/422, aldrig rått DB-fel. Servern ska validera typer före RPC, reject okända nycklar, acceptera endast stabila ID:n. För reads: hämta game_state + tillåtna rader och kontrollera generation/revision igen; retry vid ändring; inga stale cross-game data. Vid skyddade bildförfrågningar läses tillstånd igen, inte bara listans tidigare behörighet.

### Realtime
Efter lyckad DB-mutation hämtar server revision + signal_topic och sänder Supabase Broadcast via server-HTTP (`channel.httpSend` om installerad version stöder det, annars officiell Broadcast REST). Topic `bj:<signal_topic>`; event `changed`; payload enbart `{revision: number}` eller `{changed:true}`. Ingen rad, roll-ID, röst, ledtråds-ID, facit eller användaridentifierare i signalen. Publik kanal får inte betraktas som säkerhetsgräns: publishable-key-hållare kan sända falska signaler. Klienten behandlar signal som uppmaning att hämta auktoritativt API-state, debounce ~300 ms, avvisa/ignorera okända payloads, rate-limit om signalstorm. Vid broadcast-fel är DB redan committad: svara lyckad mutation, logga enbart generiskt fel och låt polling återhämta sig. Serverlös Vercel behöver inte hålla egen WebSocket-server.

Klient efter gate ansluter med publishable key till sessionens topic. Vid subscribe, visibilitychange, online, reconnect och periodiskt (t.ex. 15 s vid frisk kanal, 3–5 s om den är nere) hämtas filtrerad state. Vid generation mismatch / reset: stäng kanal, rensa privata komponenter och gamla requests, gå till gate. Vid GM-rollrelease: server svarar med roll saknas, rensa privat data. AbortController och mode/revision-check för svar i fel ordning. Vid ledtråd dölj: ta bort bild, text, dialog och eventuell object URL. Inga spelare kan hindras från att minnas/skärmdumpa tidigare visad information.

## API-förslag (anpassa existerande routes)
Prefix `/api/game/[mode]/` (mode endast live/test). Alla nedan är no-store; GM-session får endast agera för sitt mode. POST-body får inte ange game-ID, voter-ID, generation eller GM-flagga som auktoritet. Server härleder från session. Tydliga svenska UI-fel från stabila maskinkoder. API-path är rekommendation; bevara befintliga routes om motsvarande säkerhet uppfylls.

| Metod + path | Behörighet | Kontrakt |
|---|---|---|
| POST join | ingen | {code}; rate limit, signera guest-cookie, returnera status |
| POST gm/login | guest + PIN | {pin}; rate limit, signera GM-cookie |
| GET state | guest/role/GM | act, revision, generation/topic, egna roll-ID, upptagna roll-ID för chooser, revealed list för roll, vote state (ej privata tally), final status; ingen annan tokens/röst |
| GET catalogue | guest/roll/GM | DTO med offentlig roller/medlemmar, portraits, publicIntroduction; kandidatförnamn bara gated |
| POST claim | guest | {roleId}; bj_claim; redirect egen roll; 409 om upptagen |
| GET my-role | roll | lookup session→roleId, exakt egen privata JSON; ingen path för godtycklig roll |
| GET clues | roll/GM | endast avslöjade kort till roll, GM får alla; title/text/imageUrl/type |
| GET clues/:id/image | roll/GM | allowlist, kontroll revealed igen (GM undantag); PNG |
| GET assets/:kind/:id | guest/roll/GM | allowlist portrait, player-map, manor, salon, invitation; fyndbild efter L01 + roll; hemliga till GM/final only |
| GET rules | guest/roll/GM | digital regelbok |
| GET vote | roll/GM | öppen runda, tillåtna kandidater för roll, eligible + own submitted bool; aldrig andra röstsedlar; GM använder separat tally |
| POST vote | roll | {roundId, choices: roleId[]}; bj_cast_vote; kvitto accepted/already_accepted |
| GET published-results | roll/GM | bara GM-publicerad stängd rundas aggregate, annars tom/403 |
| GET final | roll/GM | roll endast om final_revealed; server score + publikt facit/tomtebilder; GM separat privatrutt |
| GET gm/dashboard | GM | spelstatus, rollstatus, samtliga clue status, rundor + tally endast aggregate |
| GET gm/manus | GM | manus/tidslinje/facit/hemlig karta, aldrig client för spelare |
| POST gm/role/release | GM | {roleId}, bj_release_role |
| POST gm/clue | GM | {clueId,revealed}, bj_set_clue |
| POST gm/act | GM | {act:1..3}, bj_set_act |
| POST gm/round/open | GM | {candidateIds, eligibleIds?, parentRoundId?}; bj_open_round, bekräfta avvikande närvaro |
| POST gm/round/close | GM | {roundId, allowIncomplete:false}; 409 PENDING_VOTES om inte bekräftat |
| POST gm/round/publish | GM | {roundId:null eller id}; bj_publish_round, null = dölj |
| POST gm/accusation/lock | GM | {choices}, bj_lock_accusation; returnera endast låst, inte score |
| POST gm/accusation/unlock | GM | explicit bekräftelse före final, bj_unlock_accusation |
| POST gm/final/reveal | GM | explicit bekräftelse efter fysiska entrén, bj_reveal_final; score därefter |
| POST gm/reset | GM | {confirmation: exakt ÅTERSTÄLL LIVE/TEST}; bj_reset_game; ny login |

HTTP 401 saknad/utgången session, 403 fel behörighet, 404 okänt/ej tillgängligt innehåll (samma svar för dold/okänd clue för att undvika enumeration), 409 konkurrens/föråldrad session/roll upptagen, 422 ogiltig input, 429 inloggningsbroms, 503 tillfällig DB-störning. Idempotent exakt retry av röst accepterar samma mängd, även om rundan hunnit stängas. Övriga förändringar är state-setters, inte toggle på servern. GM reset och round open behöver tydlig bekräftelse och state refresh innan nytt försök. Håll svar små, inga privata fält i state endpoint. Skilj öppna rundans state från published resultat.

## Officiella tekniska referenser (kontrollerade vid utarbetandet)
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/api/securing-your-api
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/realtime/broadcast
- https://supabase.com/docs/guides/realtime/settings
- https://nextjs.org/docs/app/guides/data-security
- https://nextjs.org/docs/app/getting-started/route-handlers
- https://nextjs.org/docs/app/guides/production-checklist
