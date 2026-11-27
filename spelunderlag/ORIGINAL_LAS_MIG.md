# Bjällerholm – digitalt spelunderlag, steg 10.3

**HEMLIGT. Hela paketet är enbart för spelledare och utvecklare.**

## Innehåll
- `public/`: 13 offentliga rollalternativ, 19 spelarkaraktärer och Ture, porträtt och miljöbilder, spelarkarta, offentliga regler. Porträtt hämtade från slutversionens rollkort; två tomtar ligger enbart i server/gm.
- `server/roles/`: 13 privata JSON-kort med sex tydligt separerade sektioner.
- `server/clues/`: 10 ordinarie och 5 reservkort som original-PNG och text-JSON. Index är också serverinternt. Visa endast avslöjade kort. Originalbilderna är auktoritativa för symboler.
- `server/gm/`: manus, facit, hemlig karta, tomteporträtt.
- `reference/`: kvalitetssäkrade originaldokument som källor. **Regelbok och playbook i reference innehåller den äldre kombinationsröstningen; använd de uppdaterade digitala versionerna i public/data och server/gm.**

## Åtkomst
Detta är ett dataunderlag, inte en färdig webbapplikation. Publicera aldrig zip-filen, reference eller server-mappen som statiska filer. Importera serverdata endast i server-only-moduler; servern måste verifiera session, roll, ledtrådsstatus, GM-behörighet och finalstatus före varje utlämning. Serverbilder serveras via behörighetskontrollerade endpoints utan publik cache. Fyndbilden är en illustration och bör visas vid fyndscenen, inte på startsidan. Undvik att publicera riktiga förnamn på en öppen webbplats; begränsa åtkomst till deltagarna.

## Ny röstningslogik
En röstsedel per aktiv roll per runda, en poäng per vald kandidat, inga dubbla markeringar, ingen egen kandidat, ingen fast maxgräns som avslöjar antal skyldiga. Familjer är en enhet; endast vuxna är kandidater enligt tidigare specifikation. Anonymt för deltagare och GM-vy (servern behöver kontrollera unikt rösträtts-ID). Vid beslutspåverkande lika resultat: ny runda med endast berörda kandidater. Tidigare resultat bevaras separat. GM och grupp väljer slutlig anklagelse; ingen automatisk topp-N. Facit utvärderas på servern först vid finalen. Vinstvillkor i server/gm/facit.json.

## Källor och redaktionella ändringar
Rolltexter och ledtrådar kommer från kvalitetssäkrade PDF:er; radbrytningar har behållits där användbara. L01:s inledningsstycke och L06:s textordning har återställts efter PDF-extraktion. Symbolbeskrivningar i hakparentes är tillgänglighetsstöd, originalkortet är avgörande. Esters privata introduktionsinstruktion visas inte i offentlig presentation. Inga nya alibin eller ledtrådar. Röstningsavsnitt i digital regelbok och manus ersatta enligt steg 10.2.

## Nästa steg
10.4 röstningsimplementation, 10.5 kontrollpanel, 10.6 SQL, integrationsprompt och acceptanstester för befintligt Next.js-projekt. Supabase har inte skapats och kodbasen har inte ändrats.
