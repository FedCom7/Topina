# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Topina League is an Italian-language fantasy football (NFL) statistics website for a 4-team league running since 2019. It's a static SPA hosted on GitHub Pages with Firebase Realtime Database as the backend.

**Teams:** Capi dei Pianeti, Lasers, Oscurus, Sommo
**Seasons:** 2019–2025

## Development

This is a **no-build static site** — open `html/index.html` directly in a browser or use any local HTTP server. There is no bundler, framework, or compilation step.

```bash
# Install dependencies (only needed for data upload scripts)
npm install

# Upload local JSON data to Firebase RTDB
npm run upload-data    # requires FIREBASE_SERVICE_ACCOUNT env var
```

There are no tests or linters configured.

## Architecture

### SPA Routing (`js/app.js`)
Hash-based router mapping `#section-name` to lazy-init functions. Each section initializes only once on first visit. Six sections: home, game-center, standings, draft, stats, history.

### Data Layer (`js/data.js`)
All Firebase RTDB reads go through this module. Key exports:
- `fetchFantasyData(season)` / `fetchDraftData(season)` — fetch with 10s timeout,
  **con cache condivisa**: una stagione chiusa non cambia più e si tiene per
  sempre, quella in corso scade dopo 5 minuti. Senza, la stessa stagione veniva
  riscaricata 3 volte da Stats e 4 volte in una sessione fra le sezioni (8,7 MB
  dal websocket per dati identici). In cache va la *promessa*, così anche le
  richieste partite insieme si agganciano alla prima.
- `processStandings(data, year)` — calculates W-L-PF-PA-streak from regular season only (excludes playoffs/SB)
- `getSeasonConfig(year)` — returns week boundaries; **2021 is a special case** (16 regular + week 17 playoffs + week 18 SB vs standard 15 + 16 + 17)
- `getSuperBowlMatchup(data, year)` — finds SB by first identifying playoff winners
- `displayName(raw)` — maps Firebase team keys to display names

### Data Flow
Firebase RTDB → `data.js` fetch/process → `sections/*.js` render to DOM

**Chi scrive su Firebase: solo l'Action `espn-live.yml`**, il martedì dopo
il Monday Night Football, tre giri: alle 05:20, alle 06:00 e alle 08:30 ora
ITALIANA. Quello delle 05:20 è tarato sul RITARDO di GitHub, misurato sulle
esecuzioni del repo: i cron di notte partono in media 2,7 ore dopo (mediana
1,75), quelli di mattina e di giorno 4,5-5 ore dopo — le 05:20 fanno arrivare
il dato verso le 8, le altre due arrivano a metà giornata. Il
cron di GitHub è in UTC e l'Italia cambia ora, quindi nel file ci sono gli
orari di entrambe le stagioni e un primo passo lascia passare solo quelli
giusti per l'offset di Roma di quel giorno. Il secondo giro è la rete del
primo (GitHub parte in ritardo, e la giornata può non essere ancora chiusa):
ogni giro ricostruisce tutto, due giri riscrivono gli stessi dati. Esegue
`scraper/run_espn.py` e carica il risultato CHIUSO della giornata, più il
segnaposto della settimana dopo. Il segnaposto della week N+1 esce solo se la
week N è chiusa (`_drop_early_placeholders` in `scraper/espn/fantasy_espn.py`):
l'esecuzione del 9/09/2026, a draft fatto e prima del kickoff, aveva pubblicato
una week 2 vuota e il sito mostrava una W2 mentre si giocava la 1. È l'unico
produttore: non aggiungerne altri, perché scrivono sugli stessi nodi e l'ultimo
sovrascrive l'altro (successo il 2026-08-04). `deploy-data.yml` resta
disattivato sull'automatico, solo avvio manuale per ricaricare gli storici.

**Le statistiche di squadra NFL le fa `build-nflverse.yml`, nel giro
GIORNALIERO.** `scripts/build-nfl-team-stats.mjs` scrive
`data/nfl/team_stats_{Y}.json` — attacco, difesa, fantasy concessi per ruolo,
rank 1-32, calendario — ed è la fonte di tutta la tab Stats della pagina
squadra, del contesto squadra nella pagina giocatore e delle bye week. Per un
anno intero non l'ha eseguito NESSUNA Action: il file della stagione in corso
nasceva `scheduleOnly` (solo calendario) prima del via e restava tale finché
qualcuno non lo rifaceva a mano, quindi da settembre a febbraio quei blocchi
erano vuoti. Sta nel giro giornaliero e non in quello del martedì perché cambia
dopo ogni partita — giovedì, domenica, lunedì. La sua riga va tenuta
nell'elenco dei file committati in fondo al workflow, altrimenti gira a vuoto.

Aggrega **solo le settimane chiuse**, squadra per squadra: Sleeper pubblica le
statistiche appena la partita finisce, il risultato ufficiale (da cui si
contano le partite giocate) arriva dopo. Il 18/09/2026, a giornata 2 appena
cominciata, Buffalo aveva le stats di due partite e una sola partita contata:
871 yard e 121 giochi *a partita*. Numeratore e denominatore devono venire
dalle stesse partite. A stagione chiusa il filtro non cambia niente (verificato
rigenerando il 2025 con e senza).

**Attenzione: `api.nfldata.org` non risponde più** (dicembre 2026: il dominio
non si risolve). Il builder ci legge il calendario ufficiale; senza, il filtro
sulle settimane chiuse è spento e `schedule` è quello di ripiego dalle DEF di
Sleeper — solo partite giocate, casa/trasferta sempre "@". Il ribbon
"Schedule · season" della pagina squadra NFL (`ribbonGames` in
`nfl-team-page.js`) completa per questo le giornate mancanti, la
casa/trasferta e i punteggi a metà dal calendario ESPN; non tocca
`ctx.opponents`, che SOS e analisi leggono sulle sole partite giocate.

Sul telefono (≤760px) il dettaglio di una partita del calendario non si apre
più sotto la riga ma in un foglio a tutto schermo (`openGameSheet`): la riga si
allarga fino a riempire lo schermo e chiudendo ci si richiude sopra; il tasto
indietro del telefono lo chiude (voce di cronologia con lo stesso indirizzo,
quindi niente `hashchange`). Su desktop resta l'apertura sotto la riga.

A una giornata giocata un rank NFL è quasi rumore, e il sito lo dichiara invece
di nasconderlo: `sampleTag()` in `player-page.js` mette " · N games" accanto
all'anno finché la stagione non è completa, e sotto le 4 partite
`smallSampleNote()` lo scrive nelle note. Sempre sotto le 4 partite la stagione
in corso **non entra nei grafici storici** (`MIN_TREND_GAMES` in
`nfl-team-page.js`): senza quel cancello una settimana finiva accanto alle
stagioni intere e la pagina annunciava "miglior difesa 2026 (97/100)" dopo una
partita sola.

**Prima del draft non si scrive niente.** Finché la lega non ha draftato, ESPN
riempie le squadre di rose segnaposto (`acquisitionType: null`): giocatori che
non sono di nessuno. `run_espn.py` se ne accorge da `draft_espn.draft_is_done()`
ed esce senza toccare né Firebase né `data/`; Live e Game Center le nascondono a
loro volta (vedi sotto). La seconda Action, `espn-draft-watch.yml`,
gira a mezzanotte nelle due settimane prima della week 1 con `WATCH_DRAFT=1`:
appena il draft esiste fa il sync completo e committa i JSON, e il file
committato è ciò che fa uscire subito le esecuzioni dei giorni dopo. Sta nello
stesso `concurrency: espn-sync` dell'altra.

**Le rose segnaposto di ESPN non si mostrano mai.** Finché la lega non ha
draftato, Live e Game Center buttano via quelle rose e compongono le formazioni
dalle scelte del draft su Firebase (`js/data/draft-lineups.js`). I numeri li
mettono poi i due riempitivi generici, che valgono per qualunque giocatore a
schermo: `fillFromEspn()` per i punti dal tabellino ufficiale e
`fillMissingProjections()` per le proiezioni. Quest'ultima non fa nulla quando
le formazioni vengono dalle rose ESPN, perché lì la proiezione arriva già nella
risposta della lega (27 KB); parte solo se un TITOLARE ne è privo, e legge il
listone di tutti i giocatori — 630 KB, quindi al massimo una volta al minuto,
mentre punti e statistiche seguono il polling della pagina (30 s).

**Proiezioni: fino al kickoff sono il punteggio, dopo sono un riferimento.**
Appena una partita dei nostri comincia (`giornataCominciata`, dal tabellone
NFL) il tabellone passa ai punti veri per TUTTI, zeri compresi. La previsione
non sparisce: resta in piccolo accanto al numero — sulle card, nel banner e
nella scheda del giocatore, dove ogni statistica porta accanto la sua. Il
numero vero sta sempre in un `<span class="pts-val">` a sé, perché le
animazioni di conteggio scrivono lì dentro e cancellerebbero la proiezione.

Se non c'è nemmeno il draft — o se nessuna fonte risponde — il campo si vede lo
stesso: nove maglie titolari e sei posti in panchina con la sagoma grigia,
trattini al posto di nome, punti e statistiche. Vale sia sul percorso ESPN sia
sul ripiego da Firebase.

### La percentuale nel banner è una probabilità di vittoria, e va calcolata

Il numero in mezzo al tabellone (home e Live, `js/ui/score-bug-current.js`) era
la QUOTA DI PUNTI già a referto, `s1 / (s1 + s2)`. Il 19/09/2026, col solo
Thursday Night giocato, diceva **100% a Sommo** — 58,50 contro 0,00 — mentre
restavano 142 punti proiettati da giocare. Il conto era giusto, la domanda
sbagliata: nel posto dove l'app ESPN mette la probabilità di vittoria, un
numero senza etichetta si legge come probabilità di vittoria.

Ora la calcola `js/data/win-prob.js`: ogni titolare che deve ancora giocare è
una variabile centrata sulla sua proiezione, chi ha finito porta punti certi e
varianza zero, la differenza fra i due totali è normale e la probabilità è la
sua coda. Quattro cose da non disfare:

1. **La dispersione è MISURATA, non scelta.**
   `scripts/build-winprob-calib.mjs` → `data/model/winprob_calib.json`: 4360
   titolare-settimana dal 2019, proiezione ESPN contro punti veri, `sd = a +
   b·proiezione` per ruolo. Le proiezioni storiche vengono da
   `leaguedefaults/3` (la nostra lega su ESPN nasce nel 2026; quel pool
   pubblico risponde anche per le stagioni chiuse) e i punti si **ricalcolano
   col punteggio della nostra lega**, così proiezione e realtà stanno sulla
   stessa scala. Chi tocca i parametri rilancia il builder e rilegge il report.
2. **La scala (1,13) si misura sui totali di squadra, non si stima sugli
   esiti.** Nove giocatori indipendenti darebbero sd 24,3; i totali veri
   sbagliano di 27,5, perché nella stessa settimana c'è dell'altro che si muove
   insieme. Il rapporto si misura su 444 squadra-settimana. La controprova —
   la scala che minimizzerebbe la log-loss sui 222 esiti veri — dà 1,20, e il
   builder la stampa apposta: se le due divergono c'è qualcosa che non torna.
3. **Lo scarto per ruolo si applica.** ESPN è ottimista di due terzi di punto
   su ogni RB e WR. Nella differenza fra due squadre si annullerebbe — ma solo
   a parità di titolari ancora da giocare, che è esattamente il caso che qui
   non vale (una squadra ne ha nove, l'altra sette).
4. **Senza il tabellone NFL non si mostra nessuna probabilità.** Se `game_state`
   manca e un giocatore ha già punti, non si sa quanta partita gli resti:
   sommare la proiezione intera sopra i punti fatti li conta due volte (visto in
   locale, dove ESPN nega il CORS: Sommo proiettato a 199,7 invece di 157,8).
   `ready` diventa falso e il banner torna alla quota di punti.

La taratura è validata e il builder la ristampa a ogni giro: **prima del
kickoff la probabilità non sa niente** (Brier 0,251 contro 0,250 di un
testa-o-croce — con quattro rose così simili, la vigilia è davvero un lancio di
moneta), e diventa informativa man mano che la giornata avanza (0,190 a metà,
0,082 con un titolare per parte ancora in campo). Le percentuali si leggono
come si comportano.

Il file di calibrazione si rigenera **a mano**, come quello del Draft Grade, e
non da un'Action: le stagioni chiuse non cambiano più, e ogni esecuzione tira
giù un anno di proiezioni da ESPN. Vale la pena rilanciarlo a fine stagione,
quando ci sono diciassette settimane nuove da aggiungere al campione.

A giornata chiusa il numero torna a essere la **quota di punti**: lì la
probabilità sarebbe 0 o 100 — vera e inutile — mentre la quota dice quanto larga
è stata la vittoria. Il tooltip (`probTitle`) è l'unico posto dove il banner
dichiara quale dei due sta mostrando: se si aggiunge un terzo significato in
quel punto, va dichiarato lì.

**Draft di prova, TEMPORANEO — da cancellare a fine preseason 2026.**
`scripts/espn/draft_demo.py` **non è versionato** (sta nel `.gitignore`): scrive
sul nodo vero del draft, e nel repo sarebbe un modo per sovrascrivere il draft
della lega per sbaglio. Vive solo sulla macchina di chi lo usa.
Con `carica` / `mostra` / `cancella` scrive sul nodo
VERO `draft/draft_data_<anno>`, non su un nodo separato: il sito deve
comportarsi esattamente come a draft fatto. I giocatori sono le RISERVE prese
dalle depth chart ESPN — in preseason i titolari fanno una serie e si siedono —
scartando comunque le prime 150 scelte fantasy. Va
solo su Firebase, mai in `data/draft/`, altrimenti la sentinella salterebbe il
draft vero. Rimuoverlo con `cancella` appena finiscono i test.

**Il sito non aspetta Firebase per il live.** Da quando la lega ESPN è pubblica
(agosto 2026) l'API risponde senza cookie e con CORS aperto, quindi il browser
la legge da solo:

- `js/data/espn-fantasy.js` — lega, formazioni, proiezioni e punti ufficiali.
  Fonte primaria di `#live` (polling ogni 30s, `POLL_MS` in `live.js`; stesso
  passo per il play-by-play) e del Game Center sulla stagione in corso.
  È il porto in JS di `scraper/espn/{maps,normalize}.py`: se cambia una delle
  due, allineare l'altra.

  **Il giro del Live costa solo quando si gioca** (2026-12-14, come Game Day):
  30 s se una partita NFL e' in corso o comincia entro dieci minuti, se no un
  giro ogni tre minuti (`prossimoGiroLega`); un tabellone per giro, passato
  da `fetchLeagueWeek` a `hydrateScheduleAndRender` invece di riscaricarlo;
  il tabellino di una partita in corso si rilegge solo se le sue giocate sono
  cambiate (`firmaBox`, tetto due minuti — attenzione: `liveSchedule` ha una
  voce per SQUADRA, ogni partita passa due volte); le giocate dalla coda
  (`fetchPlaysTail`, tenute nell'ordine di ESPN in `codaDi`, mentre
  `giocateDi` e' la stessa lista ordinata per sequenza: ESPN mette la
  segnatura dopo il time-out che la segue). Una partita finita si rilegge
  per intero UNA volta (`finaleLetta`), o le giocate fra l'ultimo giro e il
  fischio finale andavano perse. Rientrando nella sezione o sulla scheda il
  giro riparte, e subito se l'ultimo e' vecchio: prima, tornando da
  un'altra sezione, il Live restava fermo.
- `js/data/nfl-plays.js` — play-by-play per le card delle giocate.
- `js/data/espn-boxscore.js` — rete di sicurezza: ricompone i totali dal
  tabellino ufficiale se una partita è iniziata ma i punti non arrivano.
  Validato sull'intera stagione 2025 con `scripts/espn/validate_boxscore.py`.
  Dalla stessa risposta ricava anche `usage`: bersagli, ricezioni e portate di
  ogni giocatore squadra per squadra, che alimentano il "dentro la partita" del
  Live — per ogni squadra NFL in cui ho qualcuno, chi sta prendendo i palloni e
  quanti punti sta facendo, col mio in evidenza (e in coda, spento, se nel
  tabellino non compare affatto). Dalla stessa risposta arrivano `teamStats` e
  `oppStats`, il confronto di squadra sotto ogni partita. Nessuna richiesta in
  più.

Firebase resta l'archivio: settimane chiuse e stagioni 2019-2025.

### Team Name Mapping
Firebase stores team names differently from display names (e.g., `riccardo97com` → `Oscurus`, `FedCom` → `Sommo`). Mapping lives in `data.js:TEAM_DISPLAY_NAMES`. Team keys, logos, and stadium images are in `js/data/team-config.js`.

### Home — home.js costruisce, home-v2.js rimaneggia

Il router chiama `initHomeV2()` (`js/sections/home-v2.js`), non `initHome()`.
home-v2 chiama il vero `initHome()` di home.js — che resta la fonte di fase
(MOSAIC, `?phase=` compreso), hero, classifica, numeri, franchigie e albo
d'oro — e poi RIORDINA il mosaico con una scaletta per fase (`SCALETTA`),
toglie le card sostituite e aggiunge quelle di `js/sections/home-cards.js`
(Game Center per sfida, classifiche verticali, waiver, forma, heatmap,
rivalità, dinastia…). Il CSS è in fondo a main.css, prefissi `hl-` e `hv2-`.

1. **Le card di home.js si trovano per TITOLO o occhiello** (`find` in
   `monta`). Cambiando un titolo in home.js la card non si aggancia più: non
   sparisce, finisce subito dopo il blocco della fase, fuori posto.
2. **Il mosaico di home.js resta nascosto finché non è rimaneggiato**
   (`.hv2-wait`, con lo SCHELETRO al suo posto: vedi "Caricamenti" sotto).
   Se le card nuove falliscono resta la home di home.js, completa.
3. **home-v2 importa home.js con una `?v=` sola**: app.js non lo importa più.
   Una seconda `?v=` caricherebbe il modulo due volte, con due `initialized`.
4. Le card compaiono entrando a schermo: una foto a pagina intera in headless
   le mostra vuote. Per verificarla si scorre davvero (rotella).

Nella SB week l'All-Pro non è più un campo ma l'annuncio alla NFL
(`cardAllProField` in home.js, CSS `.apx-*`): testata, First e Second Team in
figurine sul colore della squadra NFL, striscia della squadra di lega in fondo.
home-v2 la aggancia per titolo ("The All-Pro Team").

### Caricamenti — scheletro sulla home, allenamento altrove

- **Home**: lo scheletro della pagina (`scheletroHome` in
  `js/ui/skeleton.js`), stampato dallo script in fondo a index.html prima
  che arrivi app.js e ripreso da home-v2. Mosaico card per card con
  l'altezza del calco dell'ultima visita (`topina_homeforma_v1`, in
  storage.js), l'hero disegnato a contorno; all'arrivo LEAGUE si riempie e
  le card si mettono a fuoco. **Lo scheletro fa da sipario**: la home vera
  si scopre solo quando Night Recap e Final Whistle hanno lasciato il
  sipario (`scopri` in home-v2, `rilasciato('nr'|'wr')`). Non e' un
  `.loading-state`, o il sipario della pagina aspetterebbe se stesso.
  Aprendo il sito sulla home lo schermo parte dal colore della pagina (nero,
  bianco nel tema chiaro: `apertura-nero` dal `<head>`, tolto da
  `apriDaNero` in skeleton.js; dal `<head>` dopo 2,5 s se lo scheletro non
  arriva) e tutto si COSTRUISCE dal fondo. Prima la barra: un filo dal
  centro del bordo di sotto, poi si riempie salendo, logo, voci, bottoni (le
  sue animazioni sono `backwards`: un clip-path rimasto taglierebbe i menu).
  Poi le card, una dopo l'altra: il bordo si traccia (`.sk-filo`), il velo
  (`.sk-velo`) scopre il riempimento, poi i testi, per ultime le pillole.
  **La home vera aspetta che la costruzione delle card A SCHERMO sia finita**
  (`costruito` in home-v2.js, tetto 5 s), anche se e' pronta prima: le card
  piu' in basso finiscono quando nessuno le guarda.
- **I dati della home partono insieme** (`loadAll` in home-cards.js: ESPN,
  calibrazione, Firebase, premi, DNA e calendario in parallelo dopo la lega)
  e il **mercato non si aspetta**: la card Waiver wire entra dopo, al posto di
  un `<template data-dopo>` (`arrivi`). `getWaiverMoves` tiene la promessa
  per due minuti: la home lo chiedeva due volte, una ventina di richieste ESPN
  ciascuna. home.js, chiamata con `{ v2: true }`, non costruisce le quattro
  card che home-v2 butta via (sfide, risultati, prestazioni, mercato). Prima
  la home compariva a 6-8 s, ora a 3,5.
- **Se c'e' un Night Recap** e sotto c'e' lo scheletro, al replay si entra
  DENTRO la G di LEAGUE (`js/ui/tuffo-lettera.js`, chiamato da `riproduci`):
  la copia della scritta con gli stili calcolati sopra tutto, il punto piu'
  interno della lettera cercato sul canvas, lo schermo che diventa del
  colore della scritta (segue il tema da solo), i titoli del replay — mai il
  punteggio — e il colore che si apre sulla scena. Banco: Home card lab →
  Loading → Replay intro.
- **Altre pagine**: UNA scena sola al posto dello spinner, in mezzo allo
  spazio sotto titolo e selettori (alto fino al fondo dello schermo), scelta
  a caso a ogni caricamento fra le due storiche degli spinner (`run`,
  `pass`), mai la stessa due volte di fila (`js/ui/carica-pagina.js`).
  Scartati dall'utente, in quest'ordine: l'allenamento a tutto schermo come
  velo sopra la pagina, poi lo stesso allenamento con tutte le postazioni
  NELLA pagina, poi le postazioni una alla volta nel sorteggio (ramo
  `ALLENAMENTO`, spento: restano nel banco dei caricamenti, ci si lavora
  piu' avanti). Quale `.loading-state` e'
  della pagina si decide dalla MISURA (largo almeno il 60% della sezione,
  sopra al massimo titolo e selettori), non da chi lo scrive: quasi tutte le
  sezioni lo scrivono in JS. Un MutationObserver lo trasforma (`ls-pagina`)
  prima che si disegni. Gli spinner dentro card e schede, o sotto un
  contenuto gia' pronto, restano spinner. Il sipario d'apertura (solo per chi
  ha una squadra del cuore) mostra fuori dalla home la stessa scena che c'e'
  sotto nella pagina, cosi' quando si abbassa non cambia niente. I moduli dei
  caricamenti sono in `modulepreload` nel `<head>`.

Il banco di prova è `preview-home-lab.html`: la stessa home con le fasi a
pulsante, la galleria di tutte le card ("All cards") e i **temi speciali**
(Thanksgiving, Salute to Service, Crucial Catch, Playoffs, Super Bowl:
`js/lab/home-themes.js`, `css/home-themes*.css`), che per ora vivono SOLO lì
tranne **Playoffs**, acceso sul sito vero da `temaDiFase` in home-v2.js (2026-12-23):
vince sul Natale (`spegniNatale` in natale.js), la fase si ricorda in
`topina-tema-fase` (14 giorni) perché il `<head>` parta già col tema giusto.
I rossi che vogliono dire "male" (sconfitte, cali) restano rossi grazie a
`home-themes-reds.css`, GENERATO: cambiando main.css si rilancia
`python3 scripts/lab/build-theme-reds.py`.
In fase PLAYOFFS la card tabellone è tolta (bastano le due sfide) e le card a
mezza larghezza non hanno più il drift opposto, che le sfalsava di ~28px.

Il sorvolo di Salute to Service sono un F-35B (capofila) e un CF-18 Hornet
(gregario), SVG in `images/salute/` ricalcati da `scripts/salute/trace-jets.py`
sulle tavole di profilo di FighterStudios (scelte dall'utente; non nel repo):
in volo, cioè tettuccio chiuso, niente scaletta, carrello retratto, niente
nastri e pannelli aperti, e SCARICHI (chiesto dall'utente): niente serbatoi,
bombe, missili, pod del cannone, stiva dell'F-35 chiusa. Le tavole hanno il muso a SINISTRA e non si
specchiano (le scritte si rovescerebbero): si rovescia la tela, e la
formazione passa da destra a sinistra. Il punto `coda` di ogni aereo in
`JETS` deve coincidere con quello che lo script stampa.

### Super Bowl · Pregame — l'intro della card della finale

Nella settimana del Super Bowl la card "It all comes down to one night" sta
subito sotto l'hero e si apre con un'intro (`js/ui/sb-pregame.js`, montata da
`monta()` in home-v2.js): lo stadio dall'alto durante l'inno con la bandiera
stesa sul campo, il flyover del B-2 con la sua ombra sulle tribune, la
bandiera che si arrotola, poi la camera scende sul campo e si dissolve sul
campo della card, dove entrano i titolari.

1. **Stadio e campo sono FOTO**: le aeree del Rose Bowl 2024 di Mark
   Holtzman, date dall'utente (sono sotto copyright: scelta sua usarle).
   `scripts/pregame-photos.py` le prepara in `images/pregame/`: il campo
   senza i loghi Rose Bowl/Prudential/CFP (toppe clonate a 10 yard di
   distanza, stessa fase di bande e hash) e con le end zone ridotte alla
   sola luce, più una maschera delle due squadre; lo stadio ruotato di 180°.
   Le PERSONE sul campo si tolgono con la mediana, pixel per pixel, delle
   dieci copie del campo spostate di 10 yard (chi sta in un punto non sta
   negli altri nove); le bande dei numeri si coprono con l'erba vicina e
   le fasce bianche con una mediana mobile. Per questo i numeri delle yard
   (e le frecce) li ridipinge il sito (`NUMERI`, nelle righe della foto
   ritagliata), in yard vere e poi stretti in orizzontale: la card non è in
   scala, 7,5 unità per yard in lunghezza e di più in larghezza.
   Il sito rimette il colore delle finaliste, i nomi in Bevan, i loghi
   delle squadre, lo scudo NFL a metà campo e il logo del Super Bowl della
   stagione largo 10 yard sulle 25 (`Superbowl-logo/superbowl_{n}_logo.png`;
   ci sono fino all'VIII, dal III in poi esportati da `sb-logo-svg.js`; se manca, un disco col numero), prendendo la luce della foto pixel per
   pixel. Le linee delle foto sono misurate a mano (`FOTO`): se si cambiano
   le foto si rimisurano. Bandiera e B-2 sono SVG. La bandiera si chiude
   da un lato solo, raccolta dai volontari della laterale di sopra che
   attraversano il campo, e non al passo: il bordo ONDEGGIA (`bordo`). Per
   questo il telo è a `STRISCE` verticali, ognuna col suo passo e il suo
   pezzo di stoffa raccolta (`fascio`); in fondo la bandiera arrotolata
   esce dalla laterale di sotto (`TL.flagCarry`). Chiusa dai due lati è
   stata provata e scartata dall'utente. Niente
   fumi agli angoli del campo (tolti su richiesta).
2. **Il campo si costruisce UNA volta, nella geometria della card**
   (`preparaCampo`, end zone da 125, 560 di altezza), ed è lo stesso
   nell'intro e sulla card: la card in SB week ha la foto come prato
   (`vestiCard`, un `<img>` sotto lo SVG + il velo `.sbp-card-dim`, stessa
   tinta e opacità `DIM` del `.sbp-dusk` dell'intro). Nell'intro il campo
   parte schiacciato alle proporzioni vere della foto dello stadio (`Q`) e
   si allarga mentre la camera scende: l'ultimo fotogramma È la card. Se
   cambia `AP_FD` in field-allpro.js l'atterraggio va ricontrollato.
2-bis. **Niente che si ridisegna a ogni fotogramma.** Camera, foto, bandiera,
   B-2 e flash sono livelli a sé (`will-change`, elementi HTML con
   transform/opacity): in un unico SVG grande quanto il mondo ogni flash e
   ogni passo del B-2 ridipingevano tutto. Per la stessa ragione la foto
   della card sta FUORI dallo SVG: i titolari entrano animati lì dentro. Il
   campo si prepara al montaggio della card, a strisce di 64 righe
   (`respiro` fra l'una e l'altra), e lo scudo NFL arriva già ritagliato
   (`images/pregame/nfl.png`, dallo script).
2-ter. **Tutto il movimento è WAAPI dichiarato in anticipo, niente
   requestAnimationFrame.** Camera (campionata ogni 40 ms, tremito
   compreso), discesa sul campo, B-2, bandiera, luce: animazioni di sole
   transform/opacity, che esegue il compositor. Col ciclo rAF che
   riscriveva gli stili, WebKit — Safari e il Project Manager, dove
   l'utente lo guarda — ridipingeva B-2 e bandiera a ogni nuova scala della
   camera: il B-2 scattava e la discesa non era fluida. Per la stessa
   ragione il B-2 è disegnato già alla sua misura (non `scale()`), l'ombra
   è sfumata dentro lo SVG, la bandiera è fatta di livelli HTML (onde che
   scorrono di un periodo esatto, in giro; per ogni striscia una finestra
   che scende mentre il contenuto risale) e
   il sottopancia non ha `backdrop-filter`. Le parti a tempo (sottopancia,
   titolari, uscita) sono `setTimeout` partiti quando la camera è pronta.
3. Le finaliste arrivano dalla card (`data-sb-a` = end zone di sinistra,
   `data-sb-b`). Una volta al giorno (`topina-sb-pregame-v1`): quella volta
   la card si apre GIÀ sulla vista dall'alto — `montaPregame` mette la
   copertura (`.sbp.is-attesa`) al montaggio, quando la home è ancora
   nascosta, `scena()` la prepara ferma sul primo fotogramma e `avvia()`
   parte quando la card è visibile per metà e nessun sipario è su; il resto
   della giornata si vedono subito i titolari. Le misure della camera sono
   di LAYOUT (`offsetWidth`, rect divisi per la scala): al montaggio la card
   sta ancora entrando ingrandendosi, e misurata a schermo la camera
   atterrava qualche pixel fuori e il campo scattava al cambio; tasto "Pregame" per rivederla,
   `?pregame=1` la forza (banco: `preview-home-lab.html?phase=SB_WEEK&year=2025&pregame=1`).

### Super Bowl · Jumbotron — l'hero il giorno della finale

Il giorno del Super Bowl l'hero "Topina League" diventa il maxischermo LCD
dello stadio (`js/ui/sb-jumbotron.js`, montato da `jumbotron()` in
home-v2.js): punteggio della finale con chi ha giocato / chi è in campo, la
probabilità di vittoria di `win-prob.js` (FINAL a giornata chiusa), sotto un
pannello che gira ogni 9 s — i titolari delle due squadre con la loro riga di
statistiche, i tre migliori in campo, i punti per ruolo — e la striscia che
scorre con tutti i titolari. Pixel, vetro e cornice sono CSS (`.sbj-*`).

1. **Quando**: fase SB_WEEK, e la sfida ESPN delle due finaliste (le chiavi
   vengono da `data-sb-a/b` della card della finale) ha almeno un titolare
   sceso in campo. Resta fino alla chiusura della giornata, quando la fase
   passa all'offseason.
2. **Niente rete al montaggio**: usa `D.live`. Finché la finale è in corso
   rilegge la giornata ogni minuto (scheda visibile, card nel documento); la
   striscia si riscrive solo se il testo cambia, o ripartirebbe da capo.
3. Sul telefono le due rose sono due schermate distinte (`STRETTO`):
   impilate, il tabellone era alto mezzo metro.
4. Banco: `preview-home-lab.html?phase=SB_WEEK&jumbo=1` — la finale vera
   dall'archivio di Firebase (il Super Bowl 2025).

### Night Recap — il replay della notte, e il sipario che lo protegge

Le partite del turno primetime finiscono alle cinque del mattino ora italiana:
chi apre il sito la mattina trova il risultato già fatto. Il Night Recap glielo
RACCONTA invece di comunicarglielo — i suoi titolari in campo, il tabellone NFL
che avanza, i punti che salgono giocata per giocata, con gli effetti del Live
(anello arancione quando la sua squadra ha la palla, rosso in red zone,
coriandoli sul touchdown). Due file: `js/data/night-recap.js` (i conti, niente
DOM e niente rete) e `js/sections/night-recap.js` (la scena).

**Non è una sezione del router.** Sta in `js/sections/` per il peso che ha —
orchestra fetch, tiene lo stato della riproduzione — ma non ha un hash, non è
in `SECTIONS` e non espone un `initXxx()`. È un livello sopra tutto il sito, e
`boot()` in `app.js` lo chiama PRIMA di `navigate()`.

1. **Il sipario si alza in modo SINCRONO, e l'ordine in `boot()` è la
   funzionalità.** Sotto, `navigate()` disegna la home, e la home mostra il
   punteggio nel banner: tutta la suspense sta nel non averlo ancora visto.
   `alzaSipario()` non fa una sola richiesta di rete e legge solo
   `localStorage`; i dati arrivano dietro al sipario e, se non c'è niente da
   rivedere, il sipario si abbassa da solo. Un `await` messo prima di quella
   riga brucia la funzionalità senza rompere niente — non se ne accorgerebbe
   nessun test. Il sipario è quello condiviso con Final Whistle
   (`js/ui/sipario.js`, vedi sotto): il `.nr-overlay` nasce solo quando un
   replay c'è, in `riproduci()`.

2. **"Di notte" è il KICKOFF in ora italiana, non il giorno della settimana.**
   Dopo la mezzanotte: Thursday/Sunday/Monday Night sono alle 02:15 italiane, il
   tardo pomeriggio USA alle 22:25, Londra alle 15:30. Il giorno della settimana
   non basterebbe — a dicembre si gioca anche il sabato e a Natale. Verificato
   che la regola regge anche nelle due settimane di fine ottobre in cui ET e
   Roma sono sfasate di un'ora sola (il primetime scivola all'01:15, il
   pomeriggio al 21:25: restano dalle parti giuste della mezzanotte).

3. **Due cancelli prima del sipario** (`valeTentare()`): una volta al giorno;
   e — se `prossimaFine` lo sa già — niente sipario finché quel momento non è
   passato, qualunque sia l'ora. Solo se `prossimaFine` non si sa ANCORA
   (prima visita della settimana, o segnalibro azzerato) si ripiega su un'ora
   fissa, le 6 italiane: prima, una partita può essere ancora in corso, e per
   quello c'è il Live. Il conto vero (fine partita ≈ kickoff + 3h15) sta
   comunque in `prossimaFine`, non nell'ora fissa: è quello che tiene chiuso
   il sipario finché serve E lo riapre prima delle 7 quando il Monday Night è
   già finito. Prima c'era un terzo cancello, l'ora fissa a 7 SEMPRE
   applicata prima di guardare `prossimaFine`: bloccava un replay già pronto
   per un'ora buona (successo il 2026-09-29, aperto alle 6:xx dopo un Monday
   Night kickoff 02:15 finito verso le 5:30).
   `prossimaFine` si misura **solo sulle partite di notte**: prendendo la
   prossima partita qualunque, il venerdì mattina sarebbe la domenica
   pomeriggio, e il replay del Thursday Night non lo si vedrebbe mai. E si
   scrive **solo quando non c'era niente da rivedere**: scrivendolo anche
   quando un replay c'è, chi chiude la pagina a metà se lo perderebbe in
   silenzio.

4. **La finestra di freschezza è 48 ore, e non è un dettaglio.** Il segnalibro
   nasce vuoto: senza finestra, la prima apertura da un browser nuovo trova
   "mai viste" TUTTE le partite di notte delle settimane in esame e le mette in
   fila — provato, e il primo replay partiva dalla week 2 mentre era in corso
   la 3. Le partite scadute non si buttano: si segnano come viste, così non
   tornano a galla domani.

5. **L'agganciamento fra una nostra rosa e una giocata NFL passa da
   `espn_id`.** Il feed della lega e il play-by-play usano lo STESSO id atleta
   (verificato: 4430807 è Bijan Robinson in entrambe le API), quindi il campo
   è esposto da `normalizePlayer` in `espn-fantasy.js`. Non si usa
   `PLAYER_ID_MAP`: è generata da dati vecchi e i rookie non ci sono. Non c'è
   ripiego sul nome, e non è una dimenticanza — un contributo di `scorePlay`
   porta l'id, non il nome. Per questo `raccogli()` esce se la lega non ha
   draftato: le rose composte dalle scelte del draft non hanno l'id, e ne
   uscirebbe un replay di zeri.

6. **Il replay finisce ESATTAMENTE sul totale ufficiale.** Il ricalcolo per
   giocata non è il punteggio ufficiale (stessa ragione di `costruisciRace` in
   live-race.js), quindi in coda c'è un passo `assesta` che porta ogni titolare
   sul suo numero vero. Senza, il replay finirebbe su un numero diverso da
   quello che il sito mostra due secondi dopo.

7. **Il ritmo è a budget, e i momenti obbligati non si tagliano.** Novanta
   secondi in tutto, divisi fra i capitoli (una partita = un capitolo).
   Touchdown, calci e palle perse restano sempre passi pieni; le giocate minori
   si comprimono in blocchi `salta` che portano comunque i loro punti — il
   totale non deve MAI saltare un pezzo — mentre il tabellone NFL corre.
   Se anche così si sfora, `comprimi()` stringe i tempi con un pavimento per
   tipo: quello del touchdown è il più alto perché il timbro di `live-fx.js`
   resta cinque secondi, e comprimendolo si leggerebbe mezza parola.

   `comprimiGiocate: false` spegne i blocchi e fa di OGNI azione un passo —
   quelle senza i miei diventano passi `passa`, smorzati e rapidi. Si vede
   tutta la partita e i tocchi mostrati passano da 16 a 69, ma la durata
   triplica: su GB-DAL 2025 (221 giocate) sono 33 passi in 51s contro 222 in
   180s, e col budget da 75s il pavimento schiaccia i `passa` a 172ms, dove il
   testo non si legge più. Per ora vive solo nel banco di prova — il sito non
   passa l'opzione e resta compresso.

   Da lì è uscito un difetto che valeva per tutti: `contaSu` non si fermava
   quando un conteggio più nuovo partiva sullo stesso numero, e i due se lo
   riscrivevano a vicenda a ogni fotogramma. Con passi da 1,5 secondi non si
   vedeva; con quelli veloci il tabellone NFL ballava. Ora ogni conteggio
   marca l'elemento con un gettone e si ferma se viene superato, e la sua
   durata non eccede mai quella del passo che l'ha chiesto.

7-bis. **Il giocatore è un CERCHIO con le statistiche attorno, non una card.**
   L'anello è quello del campo del Live, e dal 2026-09-27 sta in
   `js/ui/stat-ring.js`, importato da tutti e due — `STATS_BY_ROLE`,
   `statValue`, `statVoci` e `statRingHTML` erano dentro `sections/live.js` e
   ora quel file li chiama da lì. La firma prende `(stats, role)` e non un
   giocatore apposta: la scelta fra statistiche vere e proiettate è roba del
   Live (prima del kickoff quelle vere sono tutte a zero) e resta là.

   Due differenze rispetto al campo, volute: nel Live l'anello è **nascosto
   sotto i 1000px** perché lì i giocatori sono nove e stretti, qui sono due o
   tre con la foto grande e si vede sempre, telefono compreso; e il
   riempimento del possesso **non è più un rettangolo** ma un alone attorno
   alla foto — tolta la card, quel rettangolo ambra era esattamente la cornice
   che si era appena tolta.

7-ter. **Più partite si vedono INSIEME, non una dopo l'altra.** Una notte può
   averne due (e a dicembre tre). Ogni gara ha il suo pannello — tabellone,
   campo, cronaca — impilati, e `intreccia()` fonde le sequenze in UNA linea
   del tempo ordinata sul cronometro di gara: si cammina da Q1 15:00 a Q4 0:00
   una volta sola e a ogni passo tocca alla partita che in quel momento aveva
   qualcosa da mostrare.

   Il cronometro si aggiorna su TUTTI i pannelli a ogni passo, non solo su
   quello che si è mosso: tenendolo per pannello, la partita ferma restava
   all'ora della sua ultima giocata — misurato, due orologi a schermo con
   quattro minuti di scarto, cioè esattamente la cosa che guardarle insieme
   dovrebbe evitare. Una gara che finisce prima passa a FINAL mentre l'altra
   continua. Il totale della squadra somma tutte le partite, perché i titolari
   stanno di qua e di là. Gli stacchi di fine quarto si fondono in uno solo:
   il quarto finisce per tutte nello stesso momento.

7-quater. **Quando non ci stanno, i cerchi diventano righe** — foto piccola,
   nome, statistiche, punti, come il confronto del Live — e le partite restano
   tutte a schermo, che è la priorità. La soglia la misura `adattaDensita()`,
   non una regola sul numero di partite: guarda la larghezza per giocatore
   (sotto 104px l'anello è illeggibile) E l'altezza del palco (tre gare da tre
   titolari sbordavano, e la terza finiva sotto il totale). Se non basta,
   un secondo livello (`nr-show--fitto`) toglie il testo dell'azione.

   La misura si ripete mentre il contenuto si assesta: al montaggio le foto
   non sono arrivate e gli anelli sono vuoti, quindi il palco non sborda
   ancora e una misura sola concludeva "ci stanno" — poi il contenuto cresceva
   e la terza partita usciva dal bordo.

   In riga il possesso illumina **tutta la riga** — ambra in campo, rossa in
   red zone — non un filetto sul bordo: lì la riga È il giocatore, e un alone
   attorno a una foto da 30px non si vede. Due trappole, tutt'e due già
   pestate:

   - il selettore porta `.nr-players` NON per decorazione ma per specificità:
     la regola dei cerchi (`.nr-players .formation-slot.live-slot--onball`,
     che spegne sfondo e bordo) sta più in basso nel file e a pari specificità
     vinceva lei — la riga non si accendeva mai;
   - il faro della festa (`is-festa`) abbassa gli altri al 30%, e una riga
     sottile a quel livello sparisce insieme al suo colore. In riga è più
     tenue (0.5): il protagonista si stacca lo stesso, restando l'unico a
     piena luce.

   Le statistiche non allargano la riga (`min-width: 0` + `overflow`):
   `nowrap` da solo spingeva il pannello oltre il bordo dello schermo.

7-quinquies. **Niente deve spostare le sezioni.** Con tre pannelli impilati
   qualunque elemento che cambia altezza fa ballare tutta la scena, e succede
   a ogni giocata. Due cose lo facevano:

   - il testo dell'azione andava a tre righe quando la cronaca era lunga.
     Ora `.nr-play` ha altezza FISSA (non `min-height`) e tronca coi puntini;
   - `.nr-dd` (down & distance) misurava 13px da vuoto e 18.9px col testo,
     perché `min-height: 1.1em` non corrispondeva all'interlinea ereditata
     (1.6). Il tabellone della partita che non aveva ancora down & distance
     era sei pixel più basso degli altri. Interlinea e altezza ora sono
     dichiarate e uguali, su `.nr-dd` e `.nr-clock`.

   Misurato: l'altezza della scena resta fissa a 817px per tutto il replay.
   L'unica misura che ancora varia è quella della card del protagonista di una
   festa (38 → 40.7px), ed è il `transform: scale(1.07)` del faro: non tocca
   il layout, infatti il palco non si muove.

7-sexies. **Stretti, la cronaca si RIASSUME invece di sparire.**
   `riassunto()` ricostruisce la giocata dalle statistiche che il passo porta
   già con sé — "Robinson · 17 yd catch", "Watson · 4 yd TD catch" — invece di
   tagliare la frase di ESPN, che anche tagliata resta lunga. Entra insieme
   alle righe compatte, cioè sulla stessa misura, e sta sempre in una riga
   sola.

7-septies. **Chi si fa male si vede nel momento in cui succede**
   (2026-12-21, `js/data/infortuni-partita.js`): St. Brown era uscito a metà
   di DET-MIN e dal replay non si capiva. Ogni episodio è un passo suo (`kind:
   'fisico'`, non si comprime): targhetta sulla foto (HURT, Q, OUT, BACK) che
   resta finché lo stato non cambia, la frase sotto il campo, la card spenta
   per chi è out, e una riga nel riassunto finale. Solo i titolari in scena.
   - **Due fonti**: il play-by-play dice "was injured during the play" / "has
     returned to the game", mai questionable né out; quelli vengono dalle
     notizie Rotowire del fantasy ESPN (`/news/players?playerId=`, una
     richiesta da ~12 KB a titolare), agganciate alle giocate col `wallclock`.
     Il momento è quello in cui la notizia è USCITA, qualche minuto dopo il
     fatto.
   - Di una notizia decide il TITOLO: il testo riassume anche il passato.
     "Returned to the sideline" non è un rientro.
   - Entro 10 minuti da un rientro un "questionable" è una notizia in ritardo
     e si ignora. Chi tocca palla è rientrato, qualunque cosa dica l'ultima.
   - Il Coin Toss non ha `wallclock` e `nfl-plays.js` ci mette l'ora di
     adesso: per questo l'ora di una giocata è la più bassa da lì in avanti.
   - HURT senza seguito vuol dire solo che nessuna fonte ha detto altro.
   Validato su 461 partite-giocatore dei titolari di lega del 2026 (29 con
   almeno un episodio, riletti contro la cronaca). ESPN nega il CORS a Chrome
   headless: nelle prove serve uno user agent normale.
   - **Sul campo e in panchina del Live la targhetta sta allo stesso posto**
     (`.live-inj`, chiesto dall'utente; prima era di fianco al nome e finiva
     sul vicino). Lo stato lo decide `injuryTagHTML`: prima quello di giornata,
     poi quello della settimana. Va riscritta anche in `refreshInPlace`, o chi
     si fa male a pagina aperta resta senza.

8. **Il tabellone è quello della diretta, e il cronometro SCORRE.** Down,
   distanza, punto del campo e freccia del possesso: sono tutti nel
   play-by-play, e la posizione si scrive alla maniera TV ("GB 34") partendo da
   `toEZ` — sotto le 50 yard la palla è nella metà di chi difende, sopra in
   quella di chi attacca. Il cronometro non mostra l'ora della giocata ma ci
   ARRIVA scendendo dentro il tempo del passo: mostrandola e basta stava fermo
   e poi saltava. A quarto nuovo riparte da 15:00 (10:00 nei supplementari) e
   scende fino alla prima azione, invece di comparire già a 13:43 perché è lì
   che capita la prima giocata non compressa.

   **Il tempo deve scorrere anche quando non succede niente**, ed è il motivo
   per cui un blocco compresso NON ha una durata fissa (`durataSalto`). Ne
   aveva una — 700 ms, che coprisse tre giocate o trentasei — e l'ultimo
   blocco prima dell'intervallo inghiottiva dieci minuti di partita in mezzo
   secondo: il cronometro sembrava saltare da 5:00 a HALFTIME. Ora il tempo a
   schermo è proporzionale ai minuti coperti (`RITMO_SALTO`, con pavimento e
   tetto), e il ritmo va da 40× a 147× invece che fino a 880×. Misurato a
   schermo: 821 valori di cronometro distinti contro 63, e il salto massimo
   fra due letture consecutive è di 12 secondi di partita. Costa una quindicina
   di secondi sul totale, ed è il prezzo del cronometro che scorre.

   **Durante una festa il cronometro si FERMA**, come in diretta: dopo un
   touchdown, un fumble o un intercetto l'orologio è spento. Nel passo con la
   festa il tempo corre solo per il tratto dell'azione (un quarto del passo,
   al massimo 600 ms) e poi resta immobile finché l'animazione non è finita —
   misurato: riparte 330 ms dopo che il timbro è sparito. Senza, il tempo
   scorreva sotto i coriandoli e la festa sembrava succedere mentre si
   giocava. Il cronometro fermo si dichiara col colore spento
   (`.nr-clock.is-fermo`), o sembrerebbe un'animazione inceppata.

   Da questo discende un vincolo: `DWELL.td/calcio/colpo` e i loro
   `PAVIMENTO` **non scendono sotto la durata dell'animazione** (2250 ms: 350
   di entrata + 1200 di tenuta + 700 di uscita del timbro). Se il passo
   finisse prima, il tempo ripartirebbe coi coriandoli ancora per aria.
   Toccando `FESTA_CORTA` vanno rifatti quei conti.

   Il ritmo **non** è uniforme, ed è voluto: sui momenti dei tuoi giocatori
   rallenta a 2-25×, sui vuoti corre. Renderlo davvero costante vorrebbe dire
   un fast-forward di tre minuti senza momenti.

   Un blocco non attraversa mai un cambio di quarto: `forseQuarto` lo chiude
   prima di mettere in scena il cartello, o si vedeva "HALFTIME" e subito dopo
   ancora azioni del secondo quarto.

   Sotto, al posto della vecchia barra di avanzamento — un rettangolo che si
   riempiva senza dire di cosa fosse la misura — c'è la **linea del tempo di
   gara** con le tacche dei quattro quarti e il puntino che cammina: dice a
   che punto della partita si è, che è quello che uno cerca guardando lì.

   La fine di ogni quarto è uno stacco a schermo pieno (`END OF 1ST`,
   `HALFTIME`, `END OF 3RD`). Non è decorazione: senza, il cronometro tocca
   0:00 e riparte da 15:00 nello stesso respiro, e quindici minuti di partita
   passano inosservati. La fine del quarto periodo non si segna — lì finisce la
   partita, e a dirlo c'è già l'assestamento.

8-bis. **Il testo dell'azione si scrive SOLO quando c'è dentro un mio
   giocatore.** Il resto della partita si legge dal tabellone, e una riga su
   un'azione che non mi riguarda toglie l'occhio proprio da lì.

   **Al posto della frase di ESPN c'è il CAMPO della giocata**, quello in
   prospettiva del Live: erba, end zone e loghi si disegnano una volta per
   pannello, e a ogni passo cambiano solo le tracce (`tracceRecapSVG` in
   field-strip.js, sullo stato di `statoPartita` come nel Live). Il drive
   fin lì resta spento dietro; in più, alla Madden, la scrimmage BLU (nel
   Live è rossa, ma qui il rosso è la perdita), la riga gialla del primo
   down e l'esito in fondo al tratto ("+17", "INC", "TD"). La frase resta
   come riga corta (`riassunto`) solo sulle giocate dei miei, che sono anche
   le sole con le foto. Tre cose da sapere:
   - l'animazione del Live dura 1,5 s fissi; qui segue il passo
     (`--nr-trat`), e le giocate vecchie del drive non si rianimano;
   - il campo è `height: auto` con un tetto: ad altezza fissa, sul telefono
     restava centrato in un riquadro più alto, con un vuoto sopra e sotto;
   - con tre partite su telefono non ci sta (`nr-show--fitto`) e torna la
     riga. Il banco può spegnerlo (`campo=0`) per confrontarlo col testo.

   **Sul telefono, sotto il campo, la RACE** (`js/ui/race-recap.js`): i due
   totali di giornata che salgono col replay, la "Score race" del Live in
   piccolo, coi badge TD. Asse = tempo di gioco, scala FISSA dal primo passo
   (i totali finali si sanno già). Per avere la linea dell'avversario i suoi
   titolari in campo stanotte si contano in OGNI replay (`rivali`, con
   `rivaliTd` per il badge), non solo nella notte decisiva. Su desktop non
   c'è; `adattaDensita` la toglie per prima se non ci sta. Il piede dice
   "tonight" accanto al nome: sopra la race mostra i totali di giornata, e
   due numeri diversi nello stesso colore si leggevano come un errore.

8-ter. **Il replay finisce su una SCHERMATA RIASSUNTIVA, e non si chiude da
   solo.** Il punteggio della sfida, ogni giocata dei titolari su un campo
   solo, e il pulsante per entrare nel sito. È l'ultima cosa che si guarda:
   sparire da sé sarebbe la cosa sbagliata.

   Tutte e due le squadre si mostrano col totale VERO di giornata, e sotto in
   piccolo i punti fatti stanotte **più quanti titolari devono ancora scendere
   in campo**. Prima a sinistra c'erano i soli punti della notte contro il
   totale dell'avversario: due misure diverse una contro l'altra. Il "da
   giocare" serve soprattutto all'avversario: dopo il Thursday Night è quasi
   sempre a zero con nove da giocare, e quello zero senza avviso sembrerebbe
   una vittoria schiacciante invece di una giornata appena cominciata.

   Il campo è `js/ui/ngs-chart.js`, nello stile delle mappe di NFL Next Gen
   Stats: tutte le giocate partono dalla linea di scrimmage, un colore per
   giocatore.

   **Cosa è vero e cosa è disegnato**, e la distinzione va tenuta:
   - VERI la LUNGHEZZA (le yard del referto — verificate: 29 corse e 194 yard
     di Bijan Robinson combaciano col tabellino ufficiale) e il VERSO, dalla
     frase di ESPN, nel 96% delle giocate;
   - DISEGNATA la FORMA. Il tracking con cui NGS fa le sue mappe non esiste in
     nessuna API pubblica, quindi la curva è una route plausibile scelta da un
     catalogo (slant, out, dig, comeback, corner, post) in base a ruolo,
     profondità e direzione. **La nota sotto il grafico lo dichiara e non va
     tolta**: senza, una curva inventata si legge come un dato.

   Due linguaggi diversi, come i due grafici di NGS: i ricevitori SALGONO e
   tagliano, i corridori SERPEGGIANO attorno alla linea prima di trovare il
   varco. Una corsa da due yard disegnata come una route corta racconterebbe
   una cosa che non è successa.

   Le tracce non si sovrappongono mai, ed è misurato: 51 tracce, zero
   duplicati esatti, zero coppie a distanza media sotto i 3px su 1275
   confronti. Il punto di rottura di ogni route scivola con l'indice dentro la
   sua famiglia, o venti route dello stesso tipo sarebbero venti copie.

   **Selezionando un giocatore** gli altri si spengono e il colore cambia
   significato: non più "di chi è la linea" — ce n'è una sola — ma quanto ha
   reso, nelle tre fasce del Carry Chart (rosso perdita, giallo 0-5, verde 5+
   o TD; le incomplete restano tratteggiate). Lo scambio lo fa il CSS leggendo
   `data-f`, senza ridisegnare niente. La legenda delle fasce compare solo a
   giocatore scelto: prima non significherebbe nulla.

   Il parser della direzione sta in `direzioneGiocata` (field-strip.js), dove
   già viveva: `corsia` è un campo in più accanto a `lato` e `profondita`, non
   un secondo lettore dello stesso testo. Attenzione al ramo `incomplete`:
   ESPN scrive "pass incomplete deep left", e senza quello tutti i passaggi
   sbagliati restavano senza corsia — cioè proprio quelli che sul grafico si
   vogliono vedere andare a vuoto.

   Le perdite nel totale yard si **sottraggono**, non si azzerano: clampandole
   a zero la serata risultava di 218 yard invece delle 213 vere.

8-quater. **Nella notte DECISIVA conta il margine, e il replay può essere
   dell'avversario.** Decisiva vuol dire che dopo stanotte nessun titolare
   delle due squadre ha più da giocare (`eDecisiva`, sullo stato NFL di ogni
   titolare) — non "l'ultima partita della settimana": se lunedì non gioca
   nessuno dei nostri, la decisiva è il Sunday Night. In quella notte:
   - **se gioco io**, il replay è il solito, ma il piede mostra il mio totale,
     il suo e il margine; i suoi titolari della stessa partita salgono
     insieme ai miei senza card (`rivali` in `costruisciSequenza`, che dà a
     ogni passo la sua quota in `passo.rivali` e li assesta anch'essi sul
     referto);
   - **se gioco solo lui**, il replay è il SUO: i suoi titolari in scena, la
     scena tinta nel colore della sua squadra (`.nr-overlay--rivale`,
     `--nr-rivale`), "Opponent watch" in testa. Il mio lato è spento, perché
     il mio numero non si muoverà.
   Ogni lato parte dal totale di giornata meno i punti che il replay sta per
   rimettere, quindi l'ultimo passo coincide coi totali ufficiali. Il margine
   è sempre dal MIO punto di vista, verde avanti e rosso dietro: per questo la
   scena dell'avversario non è rossa, o il rosso vorrebbe dire due cose. Una
   notte NON decisiva in cui gioca solo lui non si racconta.

9. **Gli effetti sono quelli del Live, non una copia — ma accorciati.**
   `live-slot--onball`,
   `live-slot--redzone`, `is-festa`, `.live-fx`: a quelle liste di selettori è
   stato aggiunto `.nr-players`, e la scena porta la classe `.live-stage`
   apposta per ereditare il faro. Tre cose sono però tarate sul campo del Live,
   che è largo quanto la pagina e alto il doppio, e nel recap vanno
   riproporzionate (lo fa il CSS, scoped a `.nr-stage`): il bagliore è un
   cerchio di 460px fissi e su un telefono diventava un rettangolo grigio su
   tutta la scena; il lampo è bianco pieno e trasformava il touchdown in uno
   schermo bianco; il timbro a `7.5vw` usciva da entrambi i lati.

   `FESTA_CORTA` taglia le misure: il Live è in diretta e sotto non scorre
   niente, qui il passo dopo arriva in due secondi e una festa da dieci
   restava addosso alle giocate seguenti — che passavano senza vedersi. Una
   sola ondata di coriandoli, un lampo solo (misurato: 206 ms, picco ~20% di
   bianco a schermo), timbro 1,2 s, niente fumetto. Le tre misure sono
   diventate campi della riga in `live-fx.js` (`tenuta`, `bolla`, `ondate`, e
   `lampo` che accetta anche un oggetto) con i valori del Live come
   predefiniti: chi non li passa vede esattamente quello che vedeva prima.

   Il livello degli effetti sta a `z-index: 9`, davanti alle card. `is-festa`
   porta il protagonista a 6 e il livello stava a 5: timbro e fumetto finivano
   dietro proprio alla card di chi aveva segnato, cioè sparivano nel momento
   in cui servivano.

10. **Un solo stile di punteggio, e lo mette sempre la card.** Cifre luminose
   senza riquadro — quello che prima si vedeva solo sul touchdown — accanto al
   giocatore che li ha fatti, con la sola misura a cambiare fra un TD e una
   ricezione da otto yard. Prima ce n'erano due: la pillola scura di
   `.live-pop` per i punti normali e il numero di `live-fx` per chi segnava,
   che per giunta vive nel livello degli effetti e finiva a mezzo schermo di
   distanza dal suo giocatore. Per questo `sparaEffetto` viene chiamata con
   `punti = 0`: il numero lo disegna `etichetta()`, non lei.

Senza squadra del cuore scelta non si apre niente: non si saprebbe di chi è il
replay.

**Il banco di prova è `preview-night-recap.html`**, e serve perché il Night
Recap va in onda solo quando si allineano tre cose — una partita di notte
finita, un tuo titolare dentro, la prima apertura del sito quella mattina —
cioè qualche martedì l'anno. Là lo si guarda a comando, su otto partite di
notte VERE (scelte per coprire la sparatoria, il pareggio, la gara difensiva,
quella di dicembre), scegliendo quanti giocatori mettere in campo e andando
avanti un passo per volta. Tre cose da sapere:

- **importa il modulo vero**, come `preview-stickers.html`: gli agganci
  `anteprimaRecap` / `anteprimaPasso` / `anteprimaAuto` / `anteprimaChiudi`
  mandano in onda la stessa scena del sito, e non toccano MAI il segnalibro —
  provare non deve consumare il replay vero;
- **non chiama `site.api.espn.com`**, che da localhost nega il CORS. Gli bastano
  le giocate (`sports.core.api.espn.com`, che risponde anche in locale): i
  "titolari" li pesca fra i protagonisti della partita invece che da una rosa
  di lega, ed è l'unico pezzo finto della pagina;
- **la scena vive dentro un iframe**, e il file ha due ruoli: senza parametri è
  la pulsantiera, con `?embed=1` è il replay e basta. Non è un vezzo —
  `@media (max-width: 560px)` e tutti i `clamp(…vw…)` di main.css guardano la
  FINESTRA, non il riquadro che li contiene, quindi rimpicciolire un div
  mostrerebbe una bugia: il layout da desktop, solo stretto. Dentro un iframe
  largo 390px il viewport è davvero 390px e le media query scattano come sul
  telefono (verificato: `matchMedia('(max-width:560px)')` è vero solo lì).
  Stessa ragione per cui `preview.html` incornicia `index.html`. I comandi
  passano per `postMessage`, e il telaio si scala per stare nella finestra
  dichiarando la percentuale — se no si crederebbe di guardare un 1600px;
- **"In contemporanea" prova la notte con più partite** (capita: giovedì e
  sabato di dicembre, o il lunedì doppio). Diventano capitoli in fila, e il
  budget si divide fra loro come fa il sito;
- i punti ufficiali che passa al motore sono il ricostruito **più 0,4**, così il
  passo `assesta` si vede invece di restare un ramo mai percorso.

### Standings e Playoff Picture — la corsa e la strada per il Super Bowl

Rifatte il 2026-12-23. `sections/standings.js` tiene solo anno, dati e quando
disegnare; i conti sono in `js/data/classifica.js`, le scene in
`js/ui/classifica.js` (Regular Season), `corsa-campo.js` e `strada-sb.js`
(Playoff Picture). CSS `.cl-*`, `.cc-*`, `.cd-*`, `.ss-*`.

1. **I numeri sono sempre solo il contorno**: oro, argento, bronzo, bianco
   (chiesto dall'utente). "Why this order" e' stato tolto su richiesta.
2. **La barra della corsa sta accanto all'anno** (tasto, settimana, cursore). Da
   sola parte una volta per giornata chiusa (`topina-corsa-v1`), solo sulla
   stagione in corso.
3. **La pagina nascosta non si disegna**: le scene si misurano a schermo. Si
   rifa' tornandoci, se l'anno e' cambiato.
4. **Playoff Picture e' un campo solo dipinto**: foto da `scripts/playoff-field.py`
   (`images/playoff/`, orizzontale e verticale sotto i 1000px) e per ogni squadra
   un `.ss-vernice` grande quanto la scena, tagliato da `sagoma()`: chi vince
   arriva a meta' campo, il campione prende il centro. Le percentuali di `sagoma`
   vengono dai ritagli dello script: cambiando i margini si rimisurano. I
   riquadri appoggiati sul prato sono stati scartati dall'utente; i loghi sul
   campo sono in filigrana bianca, sui caschi a colori.
5. **Il casco** (`js/ui/casco-svg.js`) e' disegnato su una foto scelta
   dall'utente; quello delle divise nella pagina squadra resta l'altro.
6. Le probabilita' (4.000 simulazioni) usano solo i punti a partita: sul
   2019-2025 valgono poco piu' di una moneta (Brier 0,246), e la nota lo dice.
7. Banco: `preview-standings.html`, locale e nel .gitignore.

### Tactics (#nfl-tactics) — tutti i dati di schema di nflverse

Come gioca ogni squadra NFL, attacco e difesa, stagioni 2016–oggi. Si entra
dalla pagina NFL Hub (riquadro sotto il tabellone) e dalla barra della pagina
squadra NFL: **il pannello del menu NFL Hub con le 32 squadre per division non
si tocca**.

1. **Una dimensione si definisce in UN posto**: `js/data/tactics-catalog.js`
   (filtro, valore, etichetta, fonte). Lo leggono il builder
   `scripts/build-nfl-tactics.mjs` e la pagina `js/sections/nfl-tactics.js`.
   Il builder salva somme grezze per valore (giocate, EPA, successi, yard,
   primi down, TD, palle perse, esplosive) e i rank fra le 32; la pagina
   divide e basta.
2. **Le fonti hanno anni diversi e la pagina lo dichiara**: pbp sempre,
   participation 2016–2025 (quella dell'anno in corso esce a fine stagione),
   FTN dal 2022, PFR dal 2018. Una dimensione senza fonte non si disegna
   vuota: dice perché manca.
3. **In difesa l'EPA è concesso**: buono = basso, e rank e colori si leggono
   al contrario (`rankBuono`). Sotto le 30 giocate un valore resta spento.
4. **Solo regular season** negli aggregati.
5. "Chi esegue" mostra TUTTE le colonne di NGS, PFR e snap count. In PFR chi
   ha cambiato squadra ha righe per squadra più una 2TM: si tengono le prime.
6. **Sala video** (`#nfl-tactics/{SIGLA}/{ANNO}/film/{game_id}`,
   `js/sections/nfl-film.js`, caricato solo quando la si apre): ogni snap con
   OGNI campo di pbp (372), participation (`part_*`) e FTN (`ftn_*`), da
   `scripts/build-nfl-plays.mjs` → `data/nfl/plays/{Y}/{game_id}.json.gz` +
   `index.json` coi nomi di colonna. **Solo dal 2023** (deciso con l'utente:
   prima la participation non ha i 22 per nome, e il peso raddoppia). Formato
   a colonne `{k}` costante / `{s}` sparsa / `{a}` piena, decimali a 4: ~420 KB
   a partita, 45 KB compressi, ~120 MB a stagione nel repo — il sito
   pubblicato sta sui 500 MB, il limite di GitHub Pages è 1 GB. I filtri
   sono le dimensioni del catalogo applicate alla giocata, quindi le righe
   decodificate restano STRINGHE come nel CSV. Sul kickoff `posteam` è chi
   riceve: il calcio va a sinistra.

   **In cima c'è il palco** (dal 2026-11-22): lo scorebug del Live
   (`scorebugHTML`, esportato da field-strip.js apposta) sopra il campo
   nella vista **All-22 dei coach** coi 22 in campo e l'azione animata —
   `js/ui/film-field.js`, i conti in `scenaGiocata` (niente DOM), il disegno
   in `filmSVG`, l'animazione in `montaFilm`. Due camere vere in prospettiva
   (`camera()`): "Sideline" (tribuna stampa, dalla sinistra dell'attacco, di
   base su desktop) e "End zone" (dietro l'attacco, di base sul telefono).
   Camera LONTANA e ALTA (120 yard, ~40°) e inquadratura stretta sui
   giocatori: vicina e bassa il campo davanti era enorme e i 22 finivano
   schiacciati in fondo. Niente barra di avanzamento (tolta su richiesta):
   play/pausa, giocata prima/dopo, velocità, tastiera. Sotto, filtri e lista
   a sinistra e dettaglio a destra (sul telefono il foglio "Play details").
   **"Coverage zones"** (`zoneCopertura`): le zone dello schema chiamato
   (participation) assegnate da manuale ai difensori veri — profonde ai DB
   per lato e profondità, sotto per ordine laterale, a uomo una linea al
   ricevitore, frecce per chi va in pressione. Le stesse zone guidano dove
   scende ogni difensore. Senza schema (corse, COMBO, BLOWN) il pulsante è
   spento. Una stagione senza participation (quella in corso) lo dichiara in
   testa con un rimando all'ultima completa, e la prima giocata scelta è la
   prima coi 22, non il kickoff. Tre cose da non disfare:
   - **cosa è vero e cosa è ricostruito lo dice `.fr-truth`**: veri i 22,
     formazione, backfield, hash, copertura, rusher, tempo al lancio, il
     TIPO di rotta del bersaglio (`part_route`), air yards, YAC, gap, punto
     finale, chi placca; ricostruiti allineamenti e movimenti (il tracking
     non è pubblico);
   - **le rotte dei NON bersagli non esistono in nessuna fonte pubblica**
     (cercato: nflverse/FTN no, NGS non scaricabile, PFF a pagamento, Big
     Data Bowl solo 2022 o solo il bersaglio, e con licenza da competizione).
     Deciso con l'utente: di base fanno solo il rilascio, sbiaditi;
     l'interruttore "Drawn routes" mette un concetto plausibile tratteggiato;
   - **chi fa la giocata copre il bersaglio**: placcatore, deviatore o
     intercettore (CB o safety) si allinea su di lui, se no partiva
     dall'altra parte del campo. La camera è ferma e taglia ai lati attorno
     ai giocatori: con tutti i 53 yard il riquadro veniva alto mille pixel.
   Special teams e giocate senza participation (la stagione in corso) hanno
   solo la palla, con lunghezze vere.
7. **Study of the Game** (`#nfl-tactics/{ATT}/{ANNO}/study/{DIF}`,
   `js/sections/nfl-study.js`, caricato solo quando lo si apre): due depth
   chart ESPN di OGGI (`getStudyDepth` in nfl-flip-card.js) uno contro
   l'altro. Personnel → chi entra, formazione → dove; fronte da ESPN (3-4 /
   4-3) con le sue varianti, pacchetto (nickel 4-3: esce il SAM; nickel
   3-4: esce il NT → 2-4-5; dime: entra il CB di riserva), copertura, blitz,
   protezione. Il motore assegna: a zona le zone sotto per ordine da sinistra
   a destra (così la SS del Cover 3 scende da sé), a uomo coppie al costo
   minimo tipo-ricevitore × famiglia-difensore, in protezione per vicinanza
   (chi resta libero è "hot"). Le frequenze vengono da Tactics, stagione
   scelta o la precedente se manca la participation. **Veri** giocatori,
   profondità, fronte base, misure, frequenze; **da manuale** allineamenti e
   regole: la nota sotto il campo lo dice, e anche che la scala vicino alla
   palla è allargata (in scala vera i lineman si coprono). Dal riquadro
   aperto della flip card a tutto schermo, "On the field ›" porta qui con
   le due squadre della partita (e chiude l'overlay).
8. Nel giro giornaliero di `build-nflverse.yml` (stagione in corso). La pagina
   giocatore NON usa ancora tutte le colonne NGS/PFR (vedi la tabella nella
   conversazione del 2026-10-19): da completare a parte.

### Honors (#nfl-honors) — Super Bowl e premi, SOLO da ESPN

L'albo d'oro: ogni stagione dal 1966 col suo Super Bowl e i premi di fine
stagione (MVP, OPOY, DPOY, OROY, DROY, Comeback, Coach, Man of the Year, Super
Bowl MVP). Si entra dal secondo riquadro accanto a "Study the game" nella
pagina NFL Hub; `#nfl-honors/{SIGLA}` filtra una squadra (i chip dei titoli).
`js/sections/nfl-honors.js` legge `data/nfl/honors.json`, scritto da
`scripts/espn/build_nfl_honors.py` (core API `seasons/{Y}/awards` + tabellone
`seasontype=3` per Super Bowl e playoff).

1. **Solo ESPN, deciso con l'utente.** Quello che ESPN non ha resta vuoto,
   non si completa da Wikipedia o altro — ma prima di dire "non c'è" si
   guarda bene: molti premi portano solo l'atleta, e la squadra sta nel suo
   profilo STAGIONALE (`seasons/{Y}/athletes/{id}` → `team`; recuperate 55
   su 70, Khalil Mack 2016 → OAK). I premi che l'API tiene vuoti
   (`winners: [{}]`, es. MVP 1976) si riempiono dagli **elenchi che ESPN
   pubblica sul sito** (MVP, Man of the Year, OROY, DROY: chiesti
   dall'utente), copiati in `scripts/espn/honors_liste_espn.json` con le URL
   — 42 vincitori, segnati `src: "espn-list"` e a schermo con †. Si usano
   SOLO dove l'API non ha il nome, e mai se l'API ha una squadra diversa
   (OROY 1970: API Buffalo, elenco Duane Thomas dei Cowboys — sono due
   premi diversi); le discordanze si stampano a ogni giro (DROY 1986: API
   Leslie O'Neal, elenco Offerdahl; resta l'API). Per Coach, OPOY, DPOY e
   Comeback ESPN non ha elenchi: i buchi restano. Del Coach of the Year
   l'API tiene quasi sempre solo la squadra, e il suo elenco allenatori per
   stagione restituisce quello di OGGI (Dallas 1985 → Schottenheimer): non
   si usa, e la pagina mostra logo e nome della squadra. Restano anche gli errori di ESPN, dichiarati nella nota a fondo
   pagina: stadi col nome di oggi, il Super Bowl XVIII al Superdome invece
   che a Tampa, un "Zek Parker" Coach of the Year 1982 e 1983, la finale AFC
   1970 datata 31 gennaio.
1-bis. **Le partite prima del 2000 ESPN le ha, ma non per giornata.**
   `seasontype=3&week=N` torna vuoto prima del 2000 e per un po' si è creduto
   che non ci fossero; chiedendo PER MESE (`dates=YYYYMM`, dicembre-febbraio,
   filtro su `season.year` e `season.type`) arrivano tutte fino al Super Bowl
   I. Senza giornata il turno si legge dalle note ("AFC Playoffs-Second
   Round"); 1966-69 è AFL contro NFL (ESPN scrive "NFC" anche per la NFL),
   fino al 1977 niente Wild Card (il primo turno è la Divisional), il 1982 ha
   sedici squadre. Game Day apre le partite per giornata, quindi quelle
   prima del 2000 nella pagina **non sono link**. Mancano partite in qualche
   anno (NFC 1975 e 1986): lì il tabellone ripiega sull'elenco per turno.
1-ter. **Filtro e titoli ragionano per franchigia** (`fr()`): ESPN scrive il
   nome giusto dell'epoca ma a volte la sigla di oggi, e "BAL" è sia i
   Baltimore Colts del 1970 sia i Ravens. La franchigia si decide prima dal
   nome (`FRANCHIGIA`) e poi dalla sigla (`SIGLA`, che vale anche per i
   vecchi indirizzi `#nfl-honors/OAK`); a schermo resta la sigla di ESPN.
   Dal colore della franchigia viene anche lo stendardo.
2. **Incrementale, nel giro giornaliero di `build-nflverse.yml`**: rifà le
   stagioni mancanti e le ultime due (~20 richieste), così Super Bowl e
   premi di febbraio compaiono da soli. `--all` rifà tutto (~1800).
3. La data del Super Bowl si scrive in ora di New York: in ora italiana il
   kickoff delle 18:30 ET cade il giorno dopo.
4. **Playoff picture** (`playoffs` nel JSON): si apre cliccando il
   riquadro del Super Bowl, in un OVERLAY su `body` (deciso con l'utente:
   prima si apriva sotto la stagione) — finestra al centro su desktop, tutto
   schermo sul telefono. Si chiude con X, velo, Esc e tasto indietro (voce di
   cronologia con lo stesso indirizzo, come `openGameSheet`); finché è aperto
   `history.scrollRestoration` è `manual`, se no tornando indietro il
   browser rimetteva il suo scorrimento e la pagina saltava. AFC (AFL prima
   del 1970) a sinistra, NFC (NFL) a destra in specchio, Super Bowl in mezzo;
   sotto i 1100px impilate e nello stesso verso. Le colonne sono i turni che
   quella conference ha giocato davvero, da uno a tre (`--pb-n`; la colonna
   in specchio è la classe `nh-pb-m*`). Dal 2000 la conference viene dalle
   note ESPN o, dove mancano, dal tabellone stesso (le partite prima del
   Super Bowl formano due gruppi; il nome a maggioranza sulle sigle NFC, così
   Seattle AFC fino al 2001 non sbaglia). L'ordine si ricava dai risultati;
   le **teste di serie ESPN non le dà** e non si scrivono; una "Bye" è una
   squadra entrata dalla Divisional, e c'è solo negli anni con la Wild Card.
5. **Lo stendardo è l'unica cosa a colori** (`stendardoHTML`): ogni stagione
   apre con lo stendardo dei campioni — coda di rondine nel colore di chi ha
   vinto (`getTeamIdentity`, bordo nel secondo colore, inchiostro bianco o
   nero secondo la luminanza) e il numero del Super Bowl in Bevan, ricavato
   dall'anno (stagione 1966 = I, il 50 in cifre). Senza partita resta
   tratteggiato e senza colore: il vincitore non si deduce dall'MVP. Il resto
   della pagina sta nei toni del sito: niente riquadri sfumati, niente
   etichette in maiuscolo. Il corpo del numero è una frazione della larghezza
   (`--nk`), così vale anche nello stendardo piccolo dell'overlay. Le linee
   del tabellone stanno sulle caselle `.nh-slot`, che occupano tutte le righe
   del loro turno; il tabellone di ripiego non le ha.
6. **La linea del tempo a destra** (`binarioHTML`, chiesta dall'utente al
   posto della barra dei decenni): una tacca per stagione, i decenni scritti
   (bottoni, per la tastiera), il segno dell'anno che si guarda; si tocca o
   si trascina. È **fissa**, non sticky: da sticky a inizio pagina stava più
   in basso e al primo trascinamento saliva sotto il dito, e l'anno saltava
   di vent'anni. La colonna le resta libera col padding di `.nh-wrap`. Due
   trappole: su un elemento fisso `offsetParent` è sempre null (la
   visibilità si guarda con `getClientRects()`), e il sito ha
   `scroll-behavior: smooth`, quindi trascinando si salta con `'instant'` —
   con `'auto'` la lista restava indietro rispetto al dito. Sul telefono i
   decenni sono a due cifre e l'anno compare solo trascinando.

### Pagina giocatore — tutte le colonne NGS e PFR

Il blocco "Advanced metrics" mostra poche colonne scelte per ruolo: sono le
stesse di `adv_players_{Y}.json`, che alimenta il modello (Player Context
Score, SOS+, Draft Grades) e **non va allargato**. Il blocco "Every Next Gen
Stats and PFR column" (`js/sections/player-advfull.js`) mostra tutto il
resto, con i nomi delle fonti, per stagione e per partita. I dati stanno in
`data/nfl/advfull/{Y}.json` e `advweek/{Y}.json` (`scripts/build-nfl-advfull.mjs`,
giro giornaliero), si scaricano solo all'apertura del blocco e il file delle
partite solo scegliendo l'anno. Le fonti mescolano percentuali 0–100 e
frazioni 0–1 con nomi quasi uguali (`drop_pct` stagione è 0–100,
`drop_percent` è 0–1): quali sono frazioni sta in `FRAZIONI`, scritto sui
dati — chi aggiunge colonne lo ricontrolla. Le righe si cercano per `gsis`
(NGS) e `pfr` (PFR) della riga di `adv_players`: i giocatori senza id e le
stagioni provvisorie non hanno il blocco. Resta fuori solo l'IDP, che il sito
non ha.

### Flip card — due modi, e non si mescolano

La tab "Flip Card" della pagina squadra NFL (`js/data/nfl-flip-card.js` +
i blocchi `flip*` in `sections/nfl-team-page.js`) rifà la scheda che le squadre
stampano il giorno della partita: schieramenti riga per riga di ENTRAMBE le
squadre, specialisti, rosa numerica con practice squad, arbitri. Una per
giornata, dalla barra delle settimane in testa al blocco.

1. **La card della settimana in arrivo e quella di una già giocata hanno
   fonti diverse, e la nota lo dichiara.** ESPN non conserva i depth chart
   storici (`/depthcharts` è solo la versione di oggi, e `/roster?season=2019`
   risponde con liste vuote): ristampare quello di oggi sopra una partita di
   ottobre sarebbe una bugia. Quindi il modo `projected` usa il depth chart
   live, il modo `played` ricostruisce la card dal ROSTER DI GARA
   (`competitors/{id}/roster`, che porta `starter` per i 22 titolari di quel
   giorno e `didNotPlay` per gli inattivi) raggruppato per ruolo. Il modo si
   decide sul dato, non sul calendario: se il roster di gara manca si ricade
   sul depth chart dichiarandolo.
   Il depth chart si legge dall'API **core**
   (`sports.core.api.espn.com/…/seasons/{Y}/teams/{id}/depthcharts`), non da
   `site.api…/teams/{id}/depthcharts`: quella risponde senza
   `Access-Control-Allow-Origin` (dal 2026-10 circa), il browser la scarta e
   la card della partita in arrivo spariva. Nel core i tre WR stanno sotto
   una chiave `wr` e si ridividono per `slot`; i nomi li mette la rosa.
1-bis. **Dal 2025 la card giocata ha le stesse righe di quella in arrivo.**
   nflverse fotografa il depth chart ESPN due volte al giorno
   (`depth_charts_{Y}.csv`); `scripts/build-nfl-depth.mjs` prende l'ultima
   foto prima di ogni kickoff → `data/nfl/depth/{Y}_{TEAM}.json` (chiave =
   id evento ESPN), nel giro GIORNALIERO di `build-nflverse.yml`. Sopra il
   depth chart il roster di gara mette il grassetto (chi è partito titolare,
   una volta sola e mai negli special teams) e il barrato (chi non era a
   referto). Un titolare che la foto non aveva va in coda alla riga della sua
   famiglia di ruolo. Serve il file per TUTTE E DUE le squadre, se no la card
   resta per ruolo; prima del 2025 il formato nflverse è un altro e resta per
   ruolo di proposito.
2. **La tabella delle posizioni ESPN è incorporata, e deve restarci.** Il
   roster di gara dà la posizione come `$ref` a `/positions/{id}`: risolverle
   costerebbe fino a 110 richieste per aprire una card. `ESPN_POS` è quella
   tabella (74 voci, immutabili — sono gli slot del football) con il reparto
   già ricavato risalendo i `parent`.
3. **Sulle stagioni passate i nomi arrivano da nflverse.** Il roster di gara
   porta solo il cognome ("20 Johnson"), e la rosa ESPN esiste solo per oggi.
   `roster_{Y}.json` riempie nome intero, college, altezza e peso agganciando
   per NUMERO DI MAGLIA con il cognome a fare da controprova. Misurato su una
   card 2024: 107 nomi interi su 110. L'età non c'è in nflverse e quella
   colonna resta vuota.
4. **`experience.years === 0` di ESPN è l'unico uso lecito di quel campo**
   (rookie sottolineato, la convenzione della card stampata): conta le stagioni
   attive e diverge da nflverse su chi ha saltato un anno, ma sui rookie le due
   fonti coincidono sempre. Nel modo `played` il rookie si decide comunque su
   `rookieYear` della STAGIONE DELLA PARTITA, o una card di due anni fa
   sottolineerebbe i rookie di quest'anno.
5. **Gli arbitri esistono solo dal giorno della partita.** `gameInfo.officials`
   è vuoto sulle gare future e pieno da quella in corso: il blocco compare da
   solo, non va inventato un ripiego.
6. **La giornata aperta per prima è la prima non ancora giocata.** È questo, e
   nient'altro, che fa avanzare la sezione ogni settimana.
7. **Caricamento pigro, e due guardie diverse sugli ascoltatori.** La card
   costa cinque-sette chiamate ESPN e parte solo all'apertura della tab
   (evento `nfl-sec`, emesso da `bindSectionNav`). Il click sulle pillole è
   agganciato a `#nfl-flip`, che sopravvive al cambio stagione; quello sul
   cambio tab a `#nfl-team-page`, che sopravvive anche al passaggio da una
   squadra all'altra — senza la sua guardia se ne accumulava uno per visita,
   tutti su contenitori ormai staccati, e dalla seconda squadra in poi la card
   non compariva più.

In locale `site.api.espn.com` nega il CORS (vedi il banco del Night Recap):
la tab si verifica intercettando quelle richieste e rifacendole da node.

### Final Whistle — hai vinto o hai perso

La prima volta che si apre il sito dopo che una giornata e' stata chiusa su
Firebase, una schermata racconta l'esito della squadra del cuore: i due
punteggi che salgono insieme, il verdetto (Victory/Defeat/Tie), record e posto
in classifica che tremano e poi scattano al valore nuovo, MVP, titolari.
Fuochi per chi vince, pioggia sul vetro per chi perde. Due file: i conti in
`js/data/week-result.js` (niente DOM ne' rete), la scena in
`js/sections/week-result.js`.

1. **Stesso schema del Night Recap, e parte DOPO di lui.** `boot()` chiama
   `avviaEsitoSettimana()` subito dopo `avviaNightRecap()`: sipario sincrono,
   dati dietro, sipario giu' se non c'e' niente. La sua scena (3990) sta un
   gradino sotto quella del Night Recap (4000): se partono tutti e due, il
   replay della notte va sopra e questa aspetta che il Night Recap abbia
   lasciato il sipario e che `.nr-overlay` non sia piu' nel DOM — non un
   evento: il Night Recap non sa che questa esiste.

   **Il sipario e' UNO solo** (`js/ui/sipario.js`), scritto in index.html e
   acceso dal `<head>` (classe `sipario-su`) per chi ha una squadra del
   cuore, e per tutti aprendo una pagina che non sia la home: c'e' dal primo
   istante, non da quando arriva app.js. Sulla home non si vede
   (`sipario-home`): li' fa da sipario lo scheletro (vedi "Caricamenti"). Lo tengono
   `nr`, `wr` e `pagina` (boot, finche' la sezione aperta non ha piu'
   `.loading-state`, tetto 8 s) e si abbassa quando l'ha lasciato l'ultimo.
   Le scene si montano SOPRA (3980 il sipario) e solo dopo lo lasciano.
   Prima ognuno alzava il suo "Loading..." e sotto c'era quello della home:
   all'apertura si vedevano tre caricamenti in fila (2026-12-09).
2. **Quando coprire la pagina si decide senza rete** (`valeControllare`): una
   giornata si chiude solo il martedi', quindi martedi' (dalle 6) e mercoledi'
   si copre al massimo una volta l'ora — il workflow arriva spesso tardi —
   e negli altri giorni solo se dall'ultimo controllo e' passato un martedi'.
   **Il cancello decide solo il sipario, non il controllo**: quello si fa a
   ogni apertura (sono i dati che la home scarica comunque) e di nuovo
   tornando sulla scheda, al massimo ogni 10 minuti. Prima il cancello
   fermava anche il controllo, e il 2026-10-13 chi aveva aperto il sito prima
   del workflow e ci era tornato entro l'ora non ha visto la week 5.
3. **Mai due volte la stessa giornata sullo stesso dispositivo**: segnalibro
   `topina-esito-v1` (non passa da storage.js, come quello del Night Recap: e'
   stato di chi guarda, non una cache). Si segna vista quando si preme "Go to
   the site". Alla prima apertura in assoluto si mostra solo di martedi' o
   mercoledi', se no la giornata si segna vista in silenzio.

4. **Si apre con lo stadio di chi gioca in casa** (`js/ui/intro-stadio.js`, chiesto
   dall'utente, 2026-12-27): cinque secondi dall'alto col passaggio degli aerei,
   poi i punteggi. Vale anche per il recap delle semifinali, non per il Super Bowl
   (campo neutro). Chi e' in casa lo dice `js/data/calendario-casa.js`, qui come nel Game
   Center. Video in `videos/stadi/`: `{key}.mp4` orizzontale, `{key}-4k.mp4`
   per gli schermi grandi (`js/ui/video-stadio.js`), `{key}-v.mp4`
   in piedi per il telefono (lo stesso girato di 90 gradi, aerei che salgono).
   Vengono dai modelli 3D, non dal repo. L'elenco e' `js/data/stadi.js` (lo
   stesso della foto in Teams): senza voce si va dritti ai punteggi. Se il video non parte entro sei
   secondi, dietro al sipario, l'intro salta. Il tutto sta in `racconta()`.

Il banco di prova e' `preview-week-result.html`, **locale e nel .gitignore**:
importa i moduli veri e manda in onda le giornate chiuse vere, per squadra,
dispositivo e tema.

### Live (#live) — tre visioni, una sola caricata

Rifatto il 2026-12-24. `sections/live.js` legge i dati e costruisce UNO stato
(`statoLive`, forma descritta in testa a `js/ui/live-scena.js`); a disegnarlo e'
la visione scelta in Settings (`vistaLive()`): `campo` sta in live.js, `lame`
(`live-lame.js`) e `zone` (`live-sezioni.js`) si importano solo se scelte e
portano il loro CSS. Il resto e' comune: tabellone, Compare, panchine, race,
ultime giocate (`live-scena.js`), "Inside the game" (`live-partita.js`), feste
(`live-feste.js`). CSS comune in fondo a main.css, tutto sotto `.lv`.

1. **Ogni visione risponde agli stessi comandi**: `aggiorna(s, prima)`,
   `mostra(lato, liscio)`, `misura()`, `bersaglio(lato, posto)`, `palco()`,
   `smonta()`. `bersaglio` da' il poligono da cui parte la festa: null se il
   giocatore non e' a schermo, e allora parte dalla sua meta' del tabellone.
2. **Un giro passa sempre da `avanza()`**, coi dati veri, col simulatore e con
   `?pbpdemo=`. La pagina si ricostruisce solo se cambiano le rose
   (`firmaDi`), se no si ritocca. Una festa sola per giro, la piu' importante.
3. **Numero blu = previsione** (`--prev`), in tutte le visioni (chiesto dall'utente, 2026-12-24; prima era solo contorno).
4. `--tx` e `--sf` sono testo e fondo: seguono il tema, ma nei pannelli coi
   colori delle squadre restano scuri. Dentro `.lv` non si scrive `#fff`.
5. Nelle lame le facce hanno tutte la stessa misura: il viso si trova con
   `misuraViso` (hall-testa.js) una volta per foto (`topina_visi_v1`).
6. Prova: `TOPINA_SIM(400)`, `TOPINA_FX('rec_td')`, `?fxdemo=`, `?pbpdemo=`.

### Il tabellone di Game Center e Live — uno solo

Scelto dall'utente (2026-12-24) nel banco `preview-tabellone.html` (locale, nel
.gitignore). `js/ui/tabellone.js`, CSS `.tbl`: nero, il colore di ogni squadra
dietro al suo logo che va a nero verso il centro, linea bianca obliqua che si
sposta verso chi e' dietro (probabilita' nel Live, quota di punti a referto).

1. **Solo nome e punteggio**: percentuali, "Winner" e scarto sono stati tolti
   dall'utente. Sul telefono niente nomi. Il nome intero sta in `data-nome`.
2. **Nel Live il logo della squadra che non si guarda e' spento**
   (`data-vede`), tranne nel confronto (`lv--conf`).
3. Lo stadio 3D legge da qui nomi, loghi, colori (`--i1`, `--i2`) e punti. Il
   vecchio `.gc-banner` resta solo per la home e lo scheletro.

### Settings (#settings)

L'ingranaggio in alto apre una pagina (`sections/settings.js`), non piu' un
riquadro: squadra, visione del Live (schizzi SVG in stile blueprint), tema.
Tutto si salva sul dispositivo con `js/utils/preferenze.js`, che avvisa chi e'
gia' a schermo con `topina:squadra`, `topina:vista`, `topina:theme`. Ripremendo
l'ingranaggio si torna alla pagina di prima (`initIngranaggio` in navbar.js).

### Game Center 3D — lo stadio sopra le card

`js/ui/gc-stadio.js` (CSS in fondo a main.css, "Game Center 3D") prende le card
che `game-center.js` disegna come sempre e ci costruisce sopra lo stadio: campo
sdraiato in prospettiva coi riflettori, giocatori in piedi, porte e panchine in
3D, gente a bordo campo nei colori delle squadre, tribune a due anelli con la
folla (un canvas WebGL, solo desktop), nastro LED, inno con la bandiera alla
prima apertura, coreografia dei cartoncini. Nato nel banco
`preview-gamecenter-3d.html` (locale, nel .gitignore). Sul telefono il campo
sta PIATTO, parallelo allo schermo (`--k: 0` nella media query, chiesto
dall'utente): l'inclinazione e' `--tilt * --k`, quindi resta piatto anche
durante l'intro. Nel tema chiaro la tribuna sfuma verso il BIANCO invece che
verso il nero (`uChiaro` e `luce()` nei tre fragment shader, ridisegno al
cambio di `data-theme`; la tribuna CSS di ripiego sfuma in trasparenza). Allo
stesso modo, nel chiaro, lo stadio spento o che si accende parte sbiadito e
non buio: velo `.g3-notte` bianco, filtri a opacita' invece che a luminosita',
spalti che entrano dopo l'inno solo in dissolvenza.

Durante l'intro lo stadio c'e' (prima si spegneva per non ridisegnarlo
mentre la camera scende): in penombra per l'inno (`g3-inno`), acceso
all'ingresso dei giocatori. Finche' dura la discesa la folla si ridisegna a
ogni fotogramma (`f._g3cam`) su un canvas FERMO grande quanto la finestra
(`G.fisso` in `disegnaFolla`): col riquadro calcolato a ogni passo il canvas
cambiava misura e riallocava i buffer sessanta volte al secondo. Misurato:
~0,5 ms in piu' a fotogramma, gli scatti isolati c'erano gia' prima.

1. **Si carica solo entrando nel Game Center** (import dinamico in
   `initGameCenter`), e la prima giornata aspetta il modulo con un tetto di 3 s
   (`STADIO_TIMEOUT_MS`): senza, le card comparivano piatte e poi diventavano
   3D. Il modulo avvolge le card gia' in pagina e quelle che arrivano dopo
   (MutationObserver su `#gc-matchup-grid`).
2. **`gc3d` e `in-piedi` sull'`<html>` restano anche uscendo**: tutto il CSS
   vale solo per gli elementi che costruisce lui (`.gc3d-on`, `.gc3d-plane`,
   `.g3-*`), e `avvolgi()` cerca SOLO dentro `#gc-matchup-grid` — Live, home e
   pagina partita hanno lo stesso campo e non vanno toccati.
3. **Una partita alla volta, anche sul telefono** (barra `.g3-partite` nella
   riga di settimana e anno; sul telefono una riga sua sotto): due stadi in
   pagina raddoppiavano la memoria video. La folla WebGL di una partita non
   vista non si costruisce (~40 MB a card). Si cambia anche con lo swipe
   sulla card (`bindTabSwipe` di `tab-swipe.js`, la card entra dal lato
   giusto: `data-verso`). A ogni giornata nuova si riparte dalla prima card,
   che e' quella della squadra del cuore (game-center.js la mette in cima).
   L'intro parte solo sulla partita a schermo: su quella nascosta restava a
   meta' e `adatta()` non la misurava mai.
4. **Coreografia**: il tasto "Choreography" (in basso a destra, solo desktop)
   alza UNA coreografia per dieci secondi (`DUR_TASTO`), la successiva a ogni
   pressione, e toglie il tabellone finche' i cartoncini sono su; ripremuto li
   abbassa. Per questo i disegni usano tutto l'anello basso di fronte
   (`Z.titolo`, scritta fino a 21 file, la riga grande e' sempre l'ultima:
   la parola che conta). Restando nel Game Center ne parte
   un pezzo da solo dopo un minuto, poi ogni quattro, **col tabellone al suo
   posto** (chiesto dall'utente). Se la squadra di casa e' ULTIMA col record
   negativo alla giornata guardata (`processStandings`), le coreografie
   diventano protesta contro l'allenatore, ma ogni due ne esce una **a
   sostegno della squadra**, nei suoi colori (`tipo: 'fede'` piu' `FEDE`,
   chiesto dall'utente, 2026-12-23). La striscia LED fra i due anelli tiene
   SEMPRE nomi e punteggio, anche coi cartoncini su: prima ci passava il coro
   del disegno, tolto su richiesta. Uscendo dalla sezione il tasto
   sparisce e i cartoncini si abbassano. In testa a `CARTELLI` ci sono le
   coreografie DISEGNATE (`DISEGNATE`, nate nel banco): ognuna con un
   disegno, e niente nome della lega (chiesto dall'utente). Quelle con
   `squadra` escono solo per quella squadra di casa; i `coach-*` sfottono
   l'allenatore avversario, le protesta il proprio (Lasers: "Missing: the
   lineup"). Il banco e il sito vanno tenuti uguali: il riscaldamento e'
   stato scritto direttamente in gc-stadio.js, quindi portare il banco sul
   sito alla cieca lo cancella (si fa un merge a tre).
5. **Le curve dietro le porte si leggono dal CAMPO** (chiesto dall'utente):
   lettere lungo la tribuna, piede verso il campo; dalla telecamera sono
   ruotate (a sinistra dal basso in su, a destra dall'alto in giu'). Parola
   principale nell'anello basso, la prima parola o le figure in quello alto
   (`PAROLE_LATI` = [alto, basso]).
6. **Settimane future e preparazione del campo.** Il selettore arriva fino
   al Super Bowl (" · upcoming"): le giornate non giocate sono card
   `.gc-futura` coi playoff proiettati dalla classifica di oggi
   (`preparaFutura`). `showMatchups` scrive su `#gc-matchup-grid` il
   `data-kickoff` = prima partita NFL della giornata (`primoKickoff`, il
   Thursday Night), e `statoCantiere` in gc-stadio.js ne ricava la fase
   (`ORE`): oltre 7 giorni prato e end zone senza colore col trattorino;
   da 7 giorni a 1 l'imbianchino dipinge end zone, nomi e loghi un pezzo
   alla volta; il giorno prima le lampade per l'erba; 6 ore prima gli
   idranti (gocce in 3D vero su una parabola, le file a bordo campo a mezzo
   cerchio verso l'interno); nelle ultime 3 ore lo stadio si accende e si
   riempie e le squadre si RISCALDANO (`riscaldamento()`): le postazioni
   dell'allenamento dei caricamenti (`practiceStation` di
   loading-practice.js, stesso motore) in piedi sul campo come il
   trattorino, tre per squadra nella sua meta', rivolte alla sua end zone,
   maglia e casco nel colore della squadra (`--wu-m`, da `popola`), QB in
   rosso; sul telefono ruotate per stare dritte e in colonna. Il field
   goal calcia nei pali DELLO STADIO (chiesto dall'utente): sta sulla
   linea di mezzo, allineato a `porta('right')` (`WU_FG_X`), i pali del
   disegno nascosti; sul telefono, dove un calcio di lato non arriva ai
   pali visti dall'alto, al suo posto c'e' `catch`. Lo specchio
   della squadra di sinistra si fa DENTRO lo SVG (`data-specchio`): uno
   scaleX(-1) CSS sotto il filtro di luce anneriva gli omini. Negli ultimi
   25 minuti (`ORE.bandiera`) la bandiera e' gia'
   stesa sul campo. Al kickoff parte l'intro, e alla fine dell'inno la
   bandiera non svanisce: la si raccoglie da un lato lungo (il bordo
   lontano attraversa il campo ondeggiando, la stoffa si ammucchia sul lato
   vicino: uniform `r` dello shader di `telo()`, `INTRO.racc`), poi il
   fascio sparisce. **I titolari entrano solo al kickoff** (`g3-prato` li nasconde
   restando nel layout). A pagina aperta la giornata si ridisegna da sola
   al cambio di fase (`prossimoCambio`, riclicca la week scelta), ogni 10
   minuti durante l'apertura. Nel banco `?ore=` forza le ore al kickoff
   (`window.__gc3dOre`) e `?week=` la giornata.
7. **Rivalita'** (`tipo: 'rivale'`): se l'avversario di oggi e' quello contro
   cui la squadra di casa ha la percentuale migliore (`preda`: sfotto') o
   peggiore (`bestia`: sfida), su tutte le stagioni fino alla giornata
   guardata (`rivalita()`, playoff compresi, almeno 4 partite). Col tasto alla
   seconda pressione e poi una su tre; mai in protesta. Ogni avversario ha il
   suo sfotto' e la sua sfida (`contro`).

8. **A meta' campo c'e' il logo della squadra di casa** (`team2`, quella del pubblico e
   del LED), lo scudetto NFL solo al Super Bowl (chiesto dall'utente, 2026-12-24). Sul
   telefono si raddrizza (`.gc-mid`).
9. **L'intro riparte a ogni partita che si apre**, anche tornando sulla stessa (`fermaIntro`
   ferma quella lasciata a meta'); il ridisegno della stessa giornata non la fa ripartire.
9-bis. **Ogni squadra ha i suoi spalti** (`PROFILI` in gc-stadio.js, chiesto dall'utente,
   2026-12-28), presi dai modelli 3D: Capi tre gradoni in un ovale, Lasers tre sui lati lunghi e
   due dietro le porte con la vetrata, Oscurus cinque piani ad angoli tagliati coi palchi rossi,
   Sommo gradinata, club e due piani di box chiari. Comanda la squadra di casa; al Super Bowl
   (`data-neutro`) resta lo stadio generico. Le file sono sempre 38 con uno stacco dopo la 24a:
   li' c'e' la striscia col punteggio e il vuoto nel disegno dei cartelli. Le altre strisce
   portano il nome. Il bordo interno non cambia, la pianta viene fuori allontanandosi dal campo
   (`puntoU`). Lo stadio CSS senza WebGL2 e' uguale per tutti.
9-ter. **Premendo Game Center si entra col volo sullo stadio** (`js/ui/volo-stadio.js`, video in
   `videos/volo/`, elenco `VOLI` in js/data/stadi.js; chiesto dall'utente, 2026-12-28): ultima
   giornata, partita della propria squadra per prima (anche se al Super Bowl gioca per il 3° posto),
   stadio di chi gioca in casa, nero al contatto, poi il campo si apre dalla bandiera e parte
   l'intro di sempre. Cambiando settimana o partita niente video: c'e' il tasto Flyover accanto a
   Choreography (sul telefono solo l'icona). Tornando dall'analisi resta tutto com'era; un link a una
   giornata precisa non vola. Video e campo disegnato **non si sfumano mai uno nell'altro** (provato
   e scartato: si vede che sono due stili), e nemmeno le schegge di vetro. Lo stadio si costruisce
   DOPO che il video e' a schermo (`visto`): costruirlo blocca la pagina. Se il video non arriva in
   4 s, o c'e' riduzione di movimento o di dati, si entra direttamente. Aspetta sipario e recap.
   Sugli schermi con almeno 2400 punti veri di larghezza si scarica `{key}-4k.mp4` (chiesto dall'utente,
   2026-12-29); se non e' pronto in 2,4 s si ripiega sul 1920. Sceglie `js/ui/video-stadio.js`, anche per i recap.
   Sul telefono il volo e' un altro (`{key}-v.mp4`): sale sopra lo stadio ed entra dal TETTO, fino alla
   bandiera col cantone in alto a destra, come nel campo in piedi. Oscurus arriva dal lato opposto agli
   altri, o il logo sul tetto si vedrebbe capovolto (scelto dall'utente, 2026-12-29).
9-quater. **Cambiando giornata** la partita di prima si spegne al clic (`gc-cambia`) e sul pulsante della
   settimana gira un anello (chiesto dall'utente, 2026-12-29). Le foto si aspettano fuori dal documento:
   mai `loading="lazy"` li', non partono e si aspetta sempre il tetto di 2,5 s.
10. **`#game-center/{anno}/{week}`** apre quella giornata: ci porta "See the game" di League
   History. Tornando dal menu si riparte dalla stagione in corso.

### Game Day ha un'icona sua sulla schermata Home

Aggiungendo Game Day alla Home dell'iPhone l'icona e' lo Scoreboard
(`icons/gameday-*.png`), il nome "Game Day" e il collegamento riapre Game
Day. Icona, manifesto (`manifest-gameday.webmanifest`) e
`apple-mobile-web-app-title` li decide uno script nel `<head>` di
`index.html`, DURANTE il caricamento: Game Day se la pagina si apre con
`?app=gameday` o su `#nfl-games`, Topina altrimenti.

1. **Non si cambiano dopo.** Da Safari 15 WebKit tiene il PRIMO manifesto
   della pagina per tutta la sua vita. La prima versione li scambiava con
   JavaScript entrando in Game Day: l'icona passava (iOS la legge quando si
   crea il collegamento), il manifesto no, e il collegamento ripartiva dalla
   home di Topina (2026-11-17).
2. **Per questo Game Day si apre ricaricando.** I link "Every game ›"
   dell'NFL Hub puntano a `./?app=gameday#nfl-games…`: la query fa un
   caricamento vero e il documento nasce col manifesto giusto. Da li' il
   titolo della barra porta altrove con un semplice cambio di hash, e quel documento
   resta "Game Day" finche' non si ricarica: un collegamento creato da li'
   riapre Game Day.
3. **Se iOS toglie il `#` allo `start_url`** resta `?app=gameday`, e lo
   stesso script riporta l'indirizzo su `#nfl-games`.

4. **La barra in alto dice "Game Day" dal primo disegno.** La classe
   `pg-gameday` sta sull'`<html>` e la mette lo stesso script del `<head>`
   (poi `navigate()`): messa solo da app.js, il logo Topina compariva e
   spariva. La settimana si aggiunge quando ESPN l'ha detta.
   Su questa pagina **il menu non c'e'**, a nessuna larghezza (chiesto
   dall'utente, 2026-12-23): solo "Game Day" e la settimana, e toccando il
   titolo si torna all'NFL Hub. Le frecce per cambiare settimana restano nel
   pannello Scores.
   **Niente temi della lega**: solo il classico o il Natale. Il tema playoff o
   Super Bowl si toglie entrando e torna uscendo (`js/ui/tema-pagina.js`, e il
   `<head>` per chi apre il sito direttamente li').

   **Niente recap** (chiesto dall'utente, 2026-12-30): Night Recap, Final
   Whistle e Honors non partono su Game Day, ne' aprendola ne' tornando sulla
   scheda, e il sipario non si alza. Restano in attesa (`recapInAttesa` in
   app.js) e partono passando al resto del sito, come se lo si aprisse allora.

5. **Il tabellone di destra** (`latoHTML` in `nfl-games.js`): tutte le
   partite della giornata in colonna, compatte, divise per fascia oraria
   d'inizio in ora italiana — le prime in alto. Su ogni schermo è un pannello
   che esce da destra, aperto dalla linguetta "Scores" sul bordo (la stessa
   forma di "Next up" nel Live, con il numero di partite in corso): la
   colonna fissa su desktop e il tasto in fondo alle pillole sono stati
   provati e scartati dall'utente. Si chiude scegliendo una partita, con la
   X, Esc, il velo o trascinandolo a destra. Si
   riscrive col polling solo se è cambiato qualcosa, tenendo il punto della
   lista.

6. **L'aggiornamento costa solo quando succede qualcosa** (`giro()` in
   `nfl-games.js`, 2026-12-14). Prima: ogni 30 s tabellone + tabellino +
   TUTTE le giocate, ~1,7 MB di JSON a giro anche a partita finita, e il
   tabellino a sua volta riscaricava di nuovo tutte le giocate per i field
   goal da 50+. E se la pagina si apriva prima del kickoff il polling non
   partiva mai. Ora:
   - passo 20 s se la partita scelta e' in corso, 30 s se lo sono altre;
     senza partite in corso si dorme fino al primo kickoff, poi un giro al
     minuto finche' ESPN non la da' cominciata; tutte finite = fermo;
   - le giocate si leggono dalla CODA (`fetchPlaysTail` in nfl-plays.js:
     pagine a passo fisso, si rilegge l'ultima con cinque giocate di
     ripasso per i ritocchi di ESPN), ~30 KB invece di 820;
   - il tabellino si riscarica solo se le giocate sono cambiate (tetto 2
     minuti); a partita finita una lettura completa e poi piu' niente;
   - scheda nascosta = nessun giro; tornandoci si aggiorna subito.
   I field goal da 50+ in `fetchBoxscoreTotals` vengono dalle
   `scoringPlays` del tabellino ("X 52 Yd Field Goal"), solo
   `Field Goal Good` — "Blocked Field Goal" e' il ritorno in meta della
   difesa. Validato su tutta la regular season 2025 contro il conteggio
   dalle giocate: 931 field goal, zero differenze. Le giocate restano il
   ripiego se i field goal letti non tornano col totale del kicker.

Le statistiche dei difensori (intercetti, sack, placcaggi) vengono dal
tabellino, in `usage[].players[].def`: fuori dalle chiavi fantasy, o
diventerebbero punti. I fumble forzati e recuperati no: si contano dalle
giocate (`play.fumble` in `nfl-plays.js`), perche' il tabellino non ha i
forzati e mescola ai recuperi quelli dei propri. `play.fumble` sta fuori da
`play.actors` di proposito: il Live accende i protagonisti leggendo tutti gli
`actors`.

**La pagina, rifatta il 2026-12-23** (`js/ui/gameday-scena.js`, CSS `.gd-*` e
`.gw-*`; banco `preview-gameday.html`, locale e nel .gitignore):

1. **Niente frasi** (chiesto dall'utente): solo grafica, numeri e nomi. Colori
   delle due squadre da `coloriPartita`, filigrane al tratto in
   `images/filigrana/nfl/` (da `scripts/loghi-tratto.py nfl`).
2. **Loghi sui caschi: specchiati e basta, mai ritoccati** (ridisegnare le
   lettere dentro un logo girato e' stato scartato). A destra si specchiano,
   tranne chi ha lettere da leggere (`CON_LETTERE`), dritto da tutti e due i
   lati; il logo ESPN degli Eagles guarda al contrario, e si specchia a
   sinistra. Vale anche per le filigrane.
3. **Starting lineup a righe per ruolo**, posti da `getStarters` in
   nfl-flip-card.js, con una barra fra titolari e riserve.
4. **A partita finita, scorrendo la timeline il punteggio e' quello di quel
   momento** (`rivista` in `statoPartita`, dai `punti` di `timelineDati`): vale
   anche per Live e Night Recap.
5. **Le settimane si cambiano dalle frecce nel pannello Scores**
   (`passaGiornata`). Una settimana da giocare non apre una partita ma il muro
   di tutte (`settimanaHTML`): lame affiancate, ospiti a sinistra, casa a
   destra, orario italiano e canale. Cliccando si apre la partita, e indietro
   riporta al muro; al primo kickoff si passa da soli alla partita.

6. **Sul telefono** (≤760px, chiesto dall'utente) la testata non ha i nomi delle
   squadre, le quattro card dei protagonisti non ci sono e Players ha lo sfondo
   delle formazioni: colore della squadra e filigrana (`.ng-team-fil`). Su
   computer resta tutto.
   **Col dito si cambia partita** (`partitaAccanto`): verso destra quella prima,
   verso sinistra quella dopo, nell'ordine delle pillole. Non sulla timeline
   (`touch-action: pan-y`) ne' sulle righe che scorrono. `overscroll-behavior-x:
   none` va tenuto: senza, Chrome con lo stesso gesto torna alla pagina prima.

**Il disegno del campo** (`field-strip.js`) e' lo stesso in Game Day, Live,
Night Recap e pagina squadra NFL: palla bianca, freccia che si assottiglia a
punta senza alette. Il drive fin li' (`storicoDrive`) e' una linea sottile
lungo la laterale di sotto, dritta per le corse e ad arco per i lanci, con una
lineetta fra le azioni, gialla per le penalita' e rossa per i sack; quando
torna indietro si sposta verso l'interno, cosi' non si accavalla. Linee
spesse, doppie o in mezzo al campo sono state scartate dall'utente.

I PNG si rifanno dalla proposta in `preview-gameday-icon.html` (locale, nel
.gitignore). Un collegamento gia' creato non si aggiorna: va ricreato.

### Tema di Natale — dal 1 dicembre al 1 gennaio, da solo

Uno script nel `<head>` di `index.html` guarda la data e mette `natale`
sull'`<html>`; app.js importa `js/ui/natale.js` (la neve) solo se c'e', e i
colori stanno in fondo a `main.css` sotto `html.natale`. Il 2 gennaio sparisce
da se' e l'anno dopo torna: non c'e' niente da togliere a mano.

- Il colpo d'occhio sta solo nella copertina della home, scura in tutti e due
  i temi (la neve bianca sul bianco non si vede). Altrove: rosso d'accento,
  barra rossa con le scritte bianche (token ridefiniti su `.navbar`), filo di
  neve sotto la barra, neve sulle scritte grandi (`TITOLI`) e cumuli
  nell'angolo delle card (`CARD`).
  Sui titoli piccoli e pieni NO: provato, mangia le lettere. I fiocchi cadono su TUTTE le pagine, Live compreso: deciso con
  l'utente.
- La neve sulle lettere segue il font vero: si ridisegnano di nascosto e si
  cercano le cime pixel per pixel. Cambiando font o parole si adatta da sola,
  ma il cappello sta sull'ULTIMA lettera della prima parola.
- Con le animazioni ridotte non nevica; le lettere restano innevate.
- Gli omini dei caricamenti hanno il cappello di Babbo Natale: è già
  nell'SVG di `js/ui/spinner.js` (`.tl-hat`, nel gruppo che si muove con la
  testa) e lo accende solo `html.natale`.

### Aprendo l'app mentre si gioca si va sul Live

`js/utils/apertura-live.js`, chiamato da `boot()` dopo i due sipari. Se c'e' una
partita NFL in corso della nostra stagione, l'apertura finisce su `#live`.

1. **Solo l'apertura.** Indirizzo vuoto o `#home`, caricamento vero: un link
   diretto porta dove dice, ricaricare resta dov'e', e Home dal menu durante la
   partita e' una scelta (cambio di hash: qui non passa).
2. **Si decide PRIMA di disegnare**, o la home lampeggerebbe. `boot()` tiene
   fermo `navigate()` per la risposta, con un tetto di 1,5 s
   (`getPartiteOra`): se ESPN non arriva si apre la home, e niente salto
   dopo. Il redirect e' un `replaceState`, cosi' indietro non riporta a una home
   mai vista. I sipari di Night Recap e Final Whistle restano sincroni: non
   va messo un `await` prima di loro.
3. **Fuori partita non si paga niente.** `topina_apertura_v1` ricorda quando
   riguardare: il prossimo kickoff, mai oltre 12 ore. Fino ad allora
   `controllaApertura()` risponde senza rete e senza attesa.
4. Contano le partite di tutta la NFL, non solo quelle dei nostri: restano
   fuori preseason, playoff NFL e le settimane oltre il Super Bowl della lega.

### Menu Players — quattro pagine, ognuna con le sue viste

Players (#leaders), Trends (#trends), NFL Teams (#depth), Waivers. Le prime tre
raccolgono quelle che fino al 2026-12-16 erano sei voci: "Player Stats" non
esiste più come pagina, i suoi blocchi sono divisi per argomento.

- `js/sections/players-hub.js` dichiara le viste, `js/ui/viste.js` fa schede,
  anno e indirizzi (`#depth/offenses`, `#trends/signals`…), i moduli di prima
  restano uno per argomento ed espongono un `mostraXxx(anno, filtri)`.
- **Players**: Ranking (con Compare) e All stats (frequenze + Big Board).
  **Trends**: Heating up, Cooling off, Signals, Consistency. **NFL Teams**:
  Depth charts, Starters & schedule, Who gets the ball, Offenses.
- I vecchi indirizzi `#playerstats` e `#offenses` funzionano ancora: stanno in
  `data-route` di index.html (più prefissi separati da spazi) e in `alias`.
- **Le difese stanno anche in Players (Ranking)**, filtro "DEF" e dentro "All
  positions" (chiesto dall'utente, 2026-12-20). I punti di lega li calcola
  `js/data/punti-difesa.js` (partite per fascia di punti concessi × punti della
  fascia + sack, intercetti, fumble, TD, safety), la stessa funzione di All
  stats: vale sulla stagione, sulla giornata e sulla somma delle ultime N, per
  questo "Last N games" funziona anche per loro. Possono sottostimare di un paio
  di punti, mai sovrastimare (la nota della pagina lo dice). Compare ha le sue
  righe (sack, intercetti, fumble, TD, punti concessi a partita: meno e' meglio).
- **Filtri in un posto solo** (`js/ui/filtri-giocatori.js`): ruolo e
  "Available" sono di pagina e passano da una vista all'altra. Anche la
  targhetta e il pallino della squadra di lega stanno lì. Numeri: sempre `fmt`.
- **Chi è il "1" di una squadra e quanto prende lo dice solo
  `caricaSquadreNfl()`** (depth-charts.js). Prima la classifica dei titolari
  usava il volume di stagione e dava un altro WR1 a nove squadre su 32, con
  quote diverse fino a 13 punti. Il WR1 è il più cercato dei tre ricevitori
  titolari (`ordinaWR`): nel depth chart ESPN wr1/wr2/wr3 sono posti in campo,
  non una graduatoria. Se il più usato non è il titolare di oggi la riga lo
  scrive ("most used so far"). Negli alberi il numero è la quota nelle partite
  giocate, la larghezza è la parte di stagione.
- **Sul telefono le tendine stanno accanto all'anno** (`sistemaTendine` in
  viste.js, chiesto dall'utente): il modulo disegna le sue `.an-controls` come
  su desktop e poi i nodi si spostano nella barra. Va chiamata DOPO
  `bindPickDropdown`, e chi cerca un comando lo cerca nella sezione, non nel
  suo riquadro. Le parole in `.vs-lungo` spariscono dal bottone sul telefono.
- Prima del 2025 il depth chart non c'è: i titolari sono i più usati, e la
  pagina lo dichiara.
- Consistency conta le stesse partite di Heating up (tabellini Sleeper chiusi):
  pavimento, tetto e linea da titolare devono combaciare fra le due viste.
- **"Schedule ahead" legge il calendario di Sleeper**, non lo `schedule` di
  team_stats, che porta solo le partite giocate: ne uscivano 4 squadre su 32.

### Trends (#trends, sotto Players) — chi sale, chi cala, perché

`js/data/player-trends.js` (conti puri) + `js/sections/player-trends.js`.
Confronta le ultime N partite GIOCATE di ogni giocatore (3/4/5, bye e assenze
escluse) con quelle di prima, dice perché è cambiato e cosa aspettarsi dalle
prossime quattro giornate.

1. **I dati sono i tabellini di giornata di Sleeper** (`getWeekStats` in
   `projections.js`, gli stessi del filtro "Last N games" di Players):
   avversario, target, portate, snap della squadra (`tm_off_snp`), air yards.
   Restano in memoria, NON in localStorage (diciotto risposte da ~100 KB: vedi
   la sezione su storage.js). Sulla stagione in corso entrano solo le
   giornate prima della settimana corrente di Sleeper: una partita a metà
   sporcherebbe proprio le "ultime partite".
2. **Il calendario futuro viene da Sleeper** (`/schedule/nfl/regular/{anno}`),
   non da `team_stats_{Y}.json`, che porta solo le partite giocate. Le sigle
   combaciano con quelle dei tabellini.
3. **Il perché è una scomposizione che torna**: Δ punti a partita = VOLUME
   (occasioni × valore medio del ruolo, `tassiLega`) + EFFICIENZA (il resto,
   TD compresi). Le quote (target, portate, snap, air yards) sono sulle somme
   di squadra delle stesse giornate. Il calendario affrontato e quello futuro
   si misurano coi punti concessi per ruolo calcolati dai tabellini stessi.
4. **La previsione è TARATA** (`MODELLO`, 10.036 casi 2022-2025, fuori
   campione): i punti delle ultime partite pesano quasi zero, il volume
   recente sì, il calendario poco (RB +9% per un calendario facile del 20%,
   gli altri +2-4%). La nota a fondo pagina riporta queste conclusioni: se si
   cambiano i pesi si cambia anche la nota. Il banco di taratura non è nel
   repo (gira nel browser coi moduli veri): rifarlo a fine stagione.
5. Il chi-ha-chi viene da `roseDellaLega()` esportata da `leaders.js`: stessa
   fonte e stessa chiave della lista Players.
6. **Quanto balla** (Steady / Normal / Swingy, `assegnaFasce`): scarto tipo
   delle partite attorno al livello, misurato DENTRO le due metà (chi ha solo
   cambiato livello non è "ballerino"), terzi per ruolo su scarto/media. Misurato
   su 2022-2025: la costanza di metà stagione non prevede l'altra metà
   (correlazione ~0, RB ~0,4), quindi descrive e basta. Il suo uso vero è il
   t delle due metà nel dettaglio: il cambio è dentro o fuori le oscillazioni
   normali del giocatore.

### Analysis — contro le proiezioni (solo dal 2026)

`js/data/proiezioni-lega.js` (conti puri) + il blocco "Against the
projections" nella vista League e la tab "Projections" nella vista squadra di
`sections/analysis.js`. Usa `projected_points`, che lo scraper ESPN archivia
per ogni giocatore di ogni rosa dal 2026: prima non c'e', e blocco e tab non
escono (`tabsDi`).

1. **Start/sit contro ESPN**: la formazione di ESPN e' la migliore della rosa
   ordinata per PROIEZIONE, con gli stessi slot e la stessa avidita' di
   `bestLineupPoints`. Lo scarto in punti veri dalla formazione schierata e'
   quanto valevano le scelte. Un titolare proiettato a 0 (fuori, bye) e' un
   **posto vuoto**, contato a parte: senza, una squadra lasciata andare per
   qualche giornata (Lasers 2026, W12-13) sembrava quella che sbaglia le scelte.
2. **Favoriti**: la probabilita' prima del via e' `matchupWinProb` di
   `win-prob.js` sulle due formazioni schierate, stessa calibrazione del
   banner. Prima del kickoff quel modello vale poco piu' di una moneta, e le
   note lo dicono. "Upset" = vince chi partiva al 45% o meno.
3. La proiezione archiviata e' l'ultima prima della partita: chi ha fatto la
   formazione giorni prima puo' averne vista un'altra. Dichiarato a schermo.
4. **Ogni domanda ha la sua forma**, e non si ripetono: start/sit = una riga
   per allenatore con un pallino per scelta, sui punti guadagnati o persi
   (`stripScelte`; verde/rosso/vuoto per i posti vuoti) e il saldo accanto —
   i waterfall per squadra sono stati provati e scartati dall'utente;
   sul telefono nome e saldo salgono sopra la riga; proiettato/reale = heatmap squadra × giornata divergente +
   scatter per giocatore con la diagonale; favoriti = le partite sull'asse
   della probabilita' (fascia 50-55% = testa o croce) + dot plot vinte/attese.
   Nella tab squadra: waterfall delle scelte per giornata e dumbbell
   reale/proiettato per giornata.
4-bis. **Heatmap e waterfall delle scelte mostrano TUTTA la stagione**: ogni
   giornata, playoff e Super Bowl compresi (`colonneStagione`), vuota finche'
   non e' giocata. Playoff e SB stanno sotto la graffa oro della striscia del
   record e restano FUORI dai totali: `analisiProiezioni` li riceve con
   `playoffDa`, li tiene in `giornate` marcati `playoff` e conta solo
   `regular`. Nel waterfall stanno dopo "Season", ognuno dallo zero
   (`extra`/`extraLabel` di `waterfall` in charts.js).
5. **Al passaggio sui grafici c'e' una card, non il riquadro del browser**:
   `js/ui/tooltip-ricco.js`, agganciato una volta a `#analysis-content`. Chi
   vuole il contenuto ricco (foto, numero grande, righe) mette `ttAttr({...})`
   sull'elemento — nello scatter di charts.js passa da `attrs` del punto. Tutti
   gli altri `<title>` degli SVG di Analysis vengono assorbiti da soli e
   mostrati nella stessa card: non serve toccare i grafici vecchi.

### Analysis · Team — chi c'e', quanto ha giocato, l'anno prima

1. **Una partita e' una partita GIOCATA** (`haGiocato`): bye e settimane da
   infortunato stanno in archivio a zero, e contate abbassavano la media (Drake
   Maye 2026: 13 a partita invece di 18). Vale per G e medie di tutta Analysis,
   League compresa. `agg.games` resta "settimane in rosa", `agg.played` le
   partite. Contro Sleeper, 2025-2026: 7 differenze su 1.917 settimane.
2. **La rosa di oggi e' quella di ESPN** (`aggiornaRose`, riscrive `pending`
   della settimana in corso): il segnaposto di Firebase e' del martedi' e non
   sa delle prese del mercoledi'. Lineup, Market e "Where to look for an
   upgrade" guardano SOLO chi c'e' (`rosaAttuale`), a stagione chiusa la rosa
   finale (chiesto dall'utente, 2026-12-21).
3. **"Unrostered" vale anche in Comparison**, in tutti e due gli anni: punti e
   numero di partite da libero stanno in viola sotto il totale. Le partite
   vengono da Sleeper (`caricaPartite`, una richiesta per giocatore e anno,
   K e DEF compresi) e sono le stesse del dettaglio settimana per settimana e
   di "Full NFL season". Spento, chi non era di nessuno dice "Not rostered".
4. **Il confronto e' A PARTITA**: sui totali una stagione a meta' perde sempre.
   Sotto le 4 partite la differenza e' spenta. Sul telefono le due stagioni
   stanno sotto il nome: prima l'anno passato non si vedeva proprio.
5. **Fra una stagione e l'altra il nome puo' cambiare** ("James Cook" →
   "James Cook III"): si cerca con `trovaNelModello`, mai con `players.get`.
6. Le targhette (arrivo, uscita, giro, verdetto) vengono da `targhettiere`,
   uguali in tutte le tab. "Traded" = la settimana dopo l'aveva un'altra squadra.
7. `render` ha un gettone (`giroDisegno`): dopo ogni `await` chi e' stato
   superato si ferma.

8. **Comparison: due pallini per riga** (chiesto dall'utente, 2026-12-21;
   `pistaConfronto`): media a partita dell'anno prima (grigio) e di quest'anno
   (colore della squadra) su una scala comune, con le tacche in testata; i
   numeri restano accanto. "Sort by Change" mette in fondo le differenze su
   poche partite. La frase in cima guarda solo i confronti solidi.
9. **Market: la linea del tempo** (`js/ui/market-timeline.js`, solo conti e
   HTML): una riga per arrivo e per scelta del draft poi lasciata andare,
   pieno = titolare, chiaro = panchina, sia sulle giornate sia sulla barra dei
   punti. Il numero sono i punti DA TITOLARE e combacia con "pickups" della
   vista League. Logo = la giornata prima o dopo era in un'altra squadra della
   lega; croce = di nessuno. Le rose sono quelle di giornata: chi entra ed esce
   fra due partite non si vede. Non ripete "Who has held a spot" di Trends.
10. **Le schede della squadra parlano la stessa lingua** (2026-12-21,
   `js/ui/squadra-schede.js`, solo HTML; i conti stanno in analysis.js): titolo
   piccolo, risposta calcolata, grafico. Una chiave sola ovunque, Market
   compreso: pieno = titolare, chiaro = panchina, grigio = in un'altra squadra
   della lega, viola = di nessuno (solo con Unrostered acceso).
   - **Roster** e' una scheda sola con un filtro (On the roster / Gone /
     Everyone): prima erano tre. Ogni riga (`listaGiocatori`, la stessa in
     Draft, Market e panchina di Lineup) porta la striscia della stagione, una
     colonna per giornata alta quanto i punti, su una scala comune. Le targhette
     Added / Dropped / On roster restano solo in Comparison.
   - **Draft**: ogni scelta contro quello che quella scelta rende di solito
     (`montaScelte`), con `contiDraft` e `motivo` di draft-value.js: gli stessi
     conti di "Draft: Value per Pick" di League, da non rifare a parte.
   - **Lineup**: i titolari restano a card (la formazione disegnata sul campo
     e' stata provata e scartata dall'utente); sotto, il confronto posto per
     posto con le altre tre (`repartiLega`, sempre senza le settimane da
     svincolato) e la panchina con le strisce.
   - **Projections**: favorita o no come grafico per giornata, sopra o sotto il
     50%, verde vinta e rosso persa.

### Analysis · League — prima la stagione raccontata, poi i dettagli

In cima alla vista League c'e' `js/ui/analysis-story.js` (montato da
`render()` in `#an-story`): ogni blocco e' una DOMANDA (titolo piccolo), una
RISPOSTA calcolata dai dati (la frase grande, coi nomi nel colore della
squadra) e il grafico che la dimostra — tabellone squadre x giornate, bump
della classifica, punti fatti/subiti a quadranti, vittorie attese contro vere,
mekko per ruolo, forma recente, panchina giornata per
giornata, tabellone del draft col senno di poi. Sotto, dal titolo "The
details", restano tutti i grafici di prima (deciso con l'utente: tenerli).
Ordine chiesto dall'utente (2026-12-15): i numeri di stagione e i grafici di
sempre fino a "Margin" stanno SOPRA la storia; sotto la storia, "The details"
riparte da "How the season is going".

**Il riquadro al passaggio e' uno solo per tutto Analysis**
(`js/ui/tooltip-ricco.js`, `data-tt` in JSON). La storia scrive i suoi testi
in mini-HTML e `tt()` li traduce in quella struttura (occhiello, titolo,
`linee`, pallino della squadra). Non va reintrodotto un riquadro a parte che
legga `data-tt`: i due si contendevano l'attributo, e sopra il testo
compariva una card scura vuota. Anche `.an-chart-tooltip` (le curve) ha la
stessa pelle.

1. **I grafici si misurano sulla larghezza vera** del contenitore e si rifanno
   al ridimensionamento: a viewBox fisso sul telefono le scritte venivano da
   cinque pixel.
2. **`KEYS` viene da `TEAM_PALETTE`, non da `TEAMS`**: team.js arriva in un
   giro di import circolare e al caricamento del modulo non e' pronto
   ("Cannot access 'TEAMS' before initialization").
3. Il banco e' `preview-analysis.html`, locale e nel .gitignore.
4. **La vista squadra ha la stessa voce** (`montaStoriaSquadra`, in cima alla
   tab Trends): ogni giornata come scarto finale, posto in classifica (bump con
   le altre tre spente), la stagione nel riquadro di Teams, treemap dei titolari, chi ha tenuto
   un posto (giocatori x giornate, oltre i primi 16 dietro "Show more"), draft o
   mercato giornata per giornata. Sotto, dal titolo "The details", i blocchi di
   sempre con la loro risposta (`risposteSquadra` in analysis.js, agganciata da
   `aggiungiRisposte` come in League). Il contenitore `.an-tv` porta lo stile
   dei titoli e delle note di `.an-league` su tutte le tab della squadra.

5. **Il riquadro "This season" e' UNO solo** e sta in `team.js`
   (`disegnaStagione`): la pagina squadra ci mette la stagione in corso,
   Analysis (`montaStagione`) quella scelta nel filtro. Dentro si cerca tutto
   da `box`, mai per id: le due pagine possono essere nel documento insieme.
   I dati di una stagione sola vengono da `getLeagueSeason` (league-data.js).
6. **"Scoring Consistency" sta fra i grafici in cima** (`#an-ridge`) ed e' la
   curva che nella storia si chiamava "Who can you count on?": nome vecchio,
   grafico nuovo (deciso con l'utente). La disegna comunque la storia, che si
   rifa' al ridimensionamento.
7. **Nella settimana del Super Bowl si gioca anche la finale per il 3° posto**:
   al Super Bowl c'e' solo chi ha `giornate[w].sb` (ha vinto il turno prima).
8. **"Draft: Value per Pick"** (`js/ui/draft-value.js`, 2026-12-16): ogni
   scelta contro la linea di quello che quella scelta rende di solito. Contano
   i punti fatti in una rosa della lega, di chiunque sia, titolare o in panchina,
   piu' le **ultime 4 settimane da svincolato prima che qualcuno lo riprenda**;
   attese piu' lunghe e quello che fa dopo il taglio definitivo no, ma si vede
   nel riquadro (deciso con l'utente, 2026-12-17: contando tutti i punti da
   svincolato la linea si appiattiva, due terzi sono di chi nessuno ha piu'
   voluto; togliendoli tutti, scelte giuste come Metcalf 2023 risultavano
   sbagliate). La linea si calcola allo stesso modo: cambiando uno va cambiato
   l'altro. **Mai medie riportate alle giornate** (chiesto dall'utente): linea e
   punti degli altri anni sono i punti VERI dopo lo stesso numero di giornate.
   Le settimane da svincolato vengono da
   `unrostered_scores_{Y}.json`; kicker, difese e chi non e' mai stato in una
   rosa da Sleeper (`puntiDaSvincolato` in analysis.js, `sleeper` nel builder: su
   484 settimane confrontate coi punti della lega 469 identiche). Chi va male e
   finisce in panchina deve restare segnato come negativo, col motivo accanto al
   nome (Benched / Let go / Missing / Never played). "Let down" = primi 5 giri, sotto meta' della linea,
   oppure almeno il 15% sotto e titolare al massimo meta' delle giornate (chi
   segna dalla panchina era una scelta giusta); "made the
   difference" = le 12 scelte sopra la linea, di qualunque giro, con piu' punti
   DA TITOLARE nelle giornate vinte (chiesto dall'utente: coi punti totali era
   evidenziato Kyren Williams, che segnava dalla panchina, e non Kenneth Walker). La linea viene da
   `data/model/draft_expected.json` (`scripts/build-draft-expected.py`, solo
   stagioni chiuse): si rilancia **a mano** a fine stagione. E' una sola per
   tutti i ruoli, quindi un QB di solito sta sopra (37 su 53 nel 2019-2025) e TE
   e DEF sotto (15 su 40, 10 su 29): la nota a schermo lo dice. E' la
   **mediana**, non la media, e comune a tutti i ruoli (deciso con l'utente,
   2026-12-17). Il **selettore per ruolo** toglie gli altri ruoli, da' il nome
   a tutti quelli dell'anno e mette dietro, in piccolo e in GRIGIO (chiesto
   dall'utente, non nel colore della squadra), quelli dello stesso ruolo negli
   altri draft chiusi (`scelte` nello stesso file); filtra anche gli elenchi e il riepilogo sotto. La
   linea e la frase in cima restano quelle di tutti.

8-bis. **Ogni grafico con le giornate sull'asse mostra TUTTA la stagione**
   (chiesto dall'utente, 2026-12-16): le settimane da giocare, i playoff (PO) e
   il Super Bowl (SB) hanno sempre il loro posto, tratteggiato. Le colonne
   vengono da un posto solo per file: `colonneStagione` in analysis.js (da
   passare a `lineChartHTML` come `stagione`) e `c.cols` in analysis-story.js.
   A playoff giocati quelle colonne portano i dati veri, in oro o a puntini
   (`po: true`), ma restano FUORI da record, medie, totali e risposte. Nel
   grafico della classifica dopo i playoff il posto e' il piazzamento finale
   (`bumpPo`). Vale anche per "Points by week" del riquadro This season, quindi
   pure nella pagina squadra.

9. **Nei tabelloni che scorrono (`.ls-sg-wrap`) le caselle sfumano prima di
   passare sotto i nomi**: colonna fissa alta quanto la riga e sfumatura che
   entra con lo scorrimento (`--sf`, scritta da analysis-story.js). Le barre di
   scorrimento sono scure in tutto il sito: la regola `:where(body *)` in
   main.css ha peso zero, chi vuole la barra nascosta mette
   `scrollbar-width: none`.

### All-Time Stats · record dei giocatori

Griglia (Per Game / Season / Career) e "Milestones" (partite da 100
e 300 yard, stagioni da 1.000, migliori prestazioni, strisce, imprese) vengono
tutti da `js/data/record-giocatori.js` (conti puri).

1. Quasi tutto e' statistiche NFL (yard, TD), non punti fantasy; quelli
   stanno nel solo gruppo "Fantasy Points" (chiesto dall'utente, 2026-12-22).
2. **Contano tutte le giornate in una rosa della lega**, panchina, playoff e
   Super Bowl compresi: sono regular season NFL, e senza mancavano i 6 TD di
   Kamara nella W16 2020. I totali di SQUADRA restano di sola regular season.
3. **Un giocatore si riconosce da `chiaveNome`**, mai dal nome scritto: "James
   Cook" e "James Cook III" erano due carriere. Vale anche per premi e anelli.
4. Le strisce stanno dentro una stagione: la lega non vede la week 18.
5. Rookie = primo anno NFL, da `data/model/rookies.json`
   (`scripts/build-rookies.mjs`, giro giornaliero): i roster interi pesano
   800 KB l'uno. "Fastest To" conta le partite dalla prima in una nostra rosa.
6. I field goal si contano con `fieldGoal()`: dal 2026 le fasce sono altre.
7. **Milestones e' divisa per STATISTICA** (Passing, Rushing, Receiving,
   Touchdowns, Fantasy, Kicking & Defense, Awards; `js/ui/milestones.js`), non
   per tipo di record: undici etichette sono state provate e scartate
   dall'utente. "Top 5 All-Time" non c'e' piu': e' tutto qui dentro (chiesto
   dall'utente, 2026-12-22), e "Wins and regrets" e' stato tolto. Le schede si
   compongono in fondo a `record-giocatori.js` (`schede`), pescando le
   classifiche per titolo: un titolo cambiato in una tabella e non li' ferma la
   pagina con un errore. Awards la compone stats.js (`riempiAlbo`), perche'
   legge gli honors di tutte le stagioni e arriva dopo.
8. **TD delle difese: `tdDifesa()`, mai `def_td` da solo.** Dal 2026 `def_td` e'
   il totale di ESPN, ritorni compresi; prima i ritorni stanno in `def_ret_td`.
9. **Le medie per settimana saltano bye e infortuni** (`haGiocato`): in archivio
   sono righe a zero. Accanto a premi e anelli vanno tutte le squadre con cui
   sono stati vinti; accanto alle carriere l'ultima.

### Breaking — un record della lega e' caduto

Chiesto dall'utente (2026-12-22), in cinque posti con la stessa grafica da
notiziario (`js/ui/breaking.js`, CSS `.bk-*`): card della home sotto l'hero
(solo se nell'ultima giornata chiusa e' caduto un record), riga del Final
Whistle (solo i record della mia squadra), Live (sottopancia di 9 s nel
momento in cui cade + striscia sotto il campo), targhetta NEW in All-Time Stats,
Game Center (riga sotto il banner della partita in cui e' caduto, anche nelle
giornate passate; 2019 escluso. Si legge prima di disegnare, perche' lo stadio 3D
si misura una volta sola).

1. **I conti stanno solo in `js/data/record-battuti.js`**: ripercorre
   l'archivio giornata per giornata coi record in vigore; il Live fa scorrere
   la giornata aperta su una copia. Valori e campioni devono restare quelli di
   All-Time Stats (`STAT_CATS`, ora in record-giocatori.js, e
   `calculateStats`): verificato su tutte e 60 le caselle dei giocatori e
   sugli otto record di squadra.
2. **Notizia** = in una partita qualunque miglioramento; in stagione e carriera
   solo se il record cambia MANO; a pari merito niente. Le voci che sono somme di
   altre (`DERIVATE`) non ripetono la stessa notizia. Titoli e vittorie di sempre
   restano fuori.
3. **NEW** = caduto nell'ultima stagione rispetto a com'era al suo INIZIO
   (`recordPrima`); al passaggio o al tocco la casella mostra il record vecchio.
   Per questo il vecchio valore puo' differire da quello della notizia, che e'
   della giornata prima.
4. **Il Live non scarica l'archivio da Firebase**: `registroLega({ leggero:
   true })` legge le stagioni chiuse da `data/fantasy/` (40 KB l'una), una volta
   per visita e solo a giornata cominciata. Se l'archivio non arriva alla
   giornata prima, nessun avviso. Il primo controllo riempie solo la striscia: il
   sottopancia e' per quelli caduti a pagina aperta. Niente scarti, strisce e
   punteggi bassi finche' si gioca.
5. Banco: home `?records=1`, Live `?recdemo=1` (gli ultimi caduti davvero).

### All-Time Stats · Trends — la stessa voce di Analysis

I grafici di `#stats` (`renderCharts` in `stats.js`) stanno in `#charts-block`
con la classe `.an-tv`: titolo piccolo, risposta calcolata in grande
(`titoloRisposta`), note dritte. Tre cose:

1. **La stagione in corso si dichiara** (`stagioneAperta`: meno giornate del
   Super Bowl della sua configurazione). Nei grafici per stagione il suo tratto
   e' tratteggiato e il punto vuoto, l'anno porta "*": senza, ogni linea
   crollava nell'ultimo anno. Accanto c'e' il ramo a puntini, il totale di
   questo passo (oggi x giornate totali / giocate, `passoAperta`; contano solo
   le giornate con punti, non il segnaposto della successiva). **Tutti e due i
   rami partono dall'ultima stagione chiusa** e finiscono sulla stessa colonna:
   farlo partire dal punto di oggi e' stato provato e scartato dall'utente,
   perche' a fine anno la linea andra' dal 2025 al totale. La legenda
   (`.st-passo`) sta sotto ogni grafico. Sulle stagioni chiuse i punti
   di squadra previsti alla W14 sbagliano in media del 2%, alla W4 del 7%. I record nelle risposte
   (`piccoSerie`) guardano solo le stagioni chiuse, tranne la panchina, che
   lo dice.
2. **Sul telefono la tela e' piu' stretta** (`STRETTO`, 460 invece di 800):
   scalati da 800 a 360px le scritte venivano da cinque pixel. Si decide al
   caricamento del modulo, e i nomi lunghi si accorciano (`nomeCorto`).
3. Le curve sono `curvaMonotona`, esportata da analysis.js: una copia sola.
4. "Starter points by position, year by year" (`renderRuoloAnni`) e' lo stesso
   grafico di "Points per Game by Season" (`buildPpgRidge`, con `opts` per
   fasce, unita' e nota): un ruolo alla volta dal selettore, solo titolari, flex
   compresi, con la scala di quel ruolo.

### Depth charts (#depth, in NFL Teams) — titolari, quote, infortuni

`js/data/depth-usage.js` (conti puri) + `js/sections/depth-charts.js`. Una card
per squadra NFL (per division): QB, RB1-2, WR1-3, TE dal depth chart, con la
quota di target (WR/TE) o di portate (RB) e la freccia ultime 3 contro
stagione; sotto un titolare fuori, il primo sano dietro di lui. Cliccando, un
popup con titolari e riserve, barre impilate target/portate partita per
partita, la tabella di chi ha toccato palla (col tabellino di ogni giornata) e
la storia dei titolari.

1. **Fonti**: depth chart = l'ultima foto pre-kickoff di
   `data/nfl/depth/{Y}_{TEAM}.json` (esiste dal 2025; prima valgono i piu'
   usati); quote = tabellini Sleeper via `partite()` di player-trends.js,
   SOLO giornate chiuse e SOLO partite con quella maglia; infortuni =
   `injuries_{Y}.json`, campo `espn` (report di oggi), solo stagione in corso.
2. **Depth (id ESPN) e tabellini (nome Sleeper) si agganciano per nome**
   senza suffissi (`chiaveNome`: "James Cook III" = "James Cook").
3. Le foto di regular season prendono il numero di giornata dal calendario
   Sleeper SOLO se il conto delle partite giocate combacia; se no, la data.
4. Colori delle barre impilate: palette dataviz validata (prime cinque, scale
   dark/light) + "Other" grigio; l'ordine e' quello di stagione, cosi' il
   colore segue il giocatore e non il rango della giornata.

### Offenses (#depth/offenses, in NFL Teams) — gli attacchi NFL e chi li ha

`js/data/attacchi-nfl.js` (conti puri) + `js/sections/offenses.js`. Quanti punti
di lega fa ogni attacco NFL a partita, per ruolo (QB/RB/WR/TE/K; le difese no),
e di chi sono: quota sui giocatori in una rosa di lega oggi (a stagione chiusa:
rosa di fine anno) e quota "Free". Sotto, rosa per rosa, da quali attacchi
arrivano i punti dei suoi giocatori, con gli stack QB + bersaglio.

1. **Fonti**: tabellini Sleeper (`getWeekStats`), solo giornate chiuse
   (`finestraStagione` di Trends), sigle passate da `canonAbbr`; chi ha chi da
   `roseDellaLega()`, come Players e Trends.
2. **I punti di un giocatore ceduto restano all'attacco per cui li ha fatti**;
   nelle card delle rose invece il giocatore sta sotto la sua squadra di oggi.
3. **Sono i punti dei giocatori, non quelli schierati**: chi e' arrivato in
   rosa a novembre porta anche settembre. La nota lo dice e rimanda ad
   Analysis, che conta le formazioni vere.
4. Ruoli = colori (`du-c1…c5`, la palette di Depth Charts), squadre di lega =
   loghi: l'arancio di Capi e l'oro di Lasers sono vicini a due colori dei
   ruoli, e due barre colorate affiancate si leggevano come la stessa misura.

### Area Draft — quattro sezioni sorelle

Il dropdown "Draft" del nav ha sei voci, tutte con `NAV_PARENT → 'draft'`:
`#draft` (Draft Recap, `sections/draft.js`), `#draftgrades` (le pagelle,
`sections/draftgrades.js` + la pagina squadra `draftgrade-team.js`),
`#draftreview` (Draft Review, vedi sotto), `#draftanalysis` (Analysis, prima
del draft, vedi sotto), `#projections`
(`sections/projections.js`) e `#managerdna` (Manager DNA,
`sections/managerdna.js` + la pagina allenatore `managerdna-team.js`).

### Draft Analysis (#draftanalysis) — la stagione prima che succeda

L'analisi da fare PRIMA del draft: chi avrà il pallone, in che squadra, con
che rischio, e chi arriva al mio turno. Diversa dal tab Pre-Draft di
Projections (il board operativo: tier, valore contro ADP, piano per giro), che
resta com'è. Builder offline `scripts/build-draft-forecast.mjs` →
`data/model/draft_forecast_{Y}.json` (2019-2027) + `draft_forecast_meta.json`
(storia, parametri, backtest); conti nel browser in `js/data/draft-forecast.js`
(what-if, simulatore); pagina `js/sections/draft-analysis.js`, CSS `da-*`.

1. **Modello top-down alla Mike Clay** (la sua guida ESPN è servita solo come
   metodo, nessun suo numero): volume di squadra regredito → quota di
   bersagli/portate/lanci (due anni, rookie dalla fascia di draft) →
   rinormalizzazione per squadra contro la somma TIPICA delle quote (S̄, non 1:
   ogni comparsa porta l'intercetta e la somma media è ~1,35; contro 1 il fit
   spegneva γ) → punti a partita = valore del volume + fpg degli ultimi due
   anni pesato sulle partite → partite. **Le partite non si prevedono**
   (correlazione ~0 fra chi ha un ruolo): media del ruolo, il modello ne sposta
   un terzo (`GAMES_KEEP`). La quota lanci del QB ha un tetto (`qbCap`, ~0,76):
   rinormalizzata andava al 100% e i QB valevano 17 partite contro le 12-14 di
   RB e WR.
2. **Backtest leave-one-season-out 2019-2025**, confrontato sull'insieme
   scelto dal MERCATO (primi 3×linea per ADP) — sceglierlo col modello lo
   penalizza. Dicembre 2026: batte "l'anno scorso" in QB/RB/WR, l'ADP in QB,
   pari in RB/TE, sotto in WR. Il blocco "Track record" lo dice a schermo: non
   si nasconde dove perde. Le probabilità sono calibrate (bins sulla diagonale).
3. **Probabilità di QUESTA lega**: starter = QB4/RB10/WR10/TE4, top = QB/TE 1-2
   e RB/WR 1-4, bust = oltre il doppio della linea. Si cambiano in un posto
   solo (`LINE`/`ELITE`/`BUST` nel builder).
4. **La stagione dopo si prevede con le rose di oggi** (roster_{Y-1}, liste IR,
   PUP e sospesi comprese: nel 2026 ci sono codici che nel 2025 non c'erano, e
   tenendo solo ACT/RES Puka Nacua risultava "andato via"). Free agency, draft
   NFL e allenatori entrano quando li portano le rose; la striscia in testa lo
   dichiara. Senza ADP il simulatore usa la proiezione per valore sopra il
   waiver come mercato.
5. **What-if = derivate del modello**: fpg = `base` + kT·bersagli + kC·portate
   + kQ·quota lanci (`model` nel file). Le probabilità si spostano lungo la
   curva del ruolo PARTENDO da quella simulata del giocatore: chi non si tocca
   resta identico al board.
6. **"You draw it"**: curve di carriera col metodo dei delta e selezione
   SIMMETRICA (media delle due stagioni ≥ 6 pt/partita): selezionando sulla
   stagione di partenza la catena eredita la regressione verso la media e la
   curva dei WR finiva sotto zero.
7. Gira nel giro GIORNALIERO di `build-nflverse.yml` (~10 s, niente rete).

### Draft Review (#draftreview) — il draft e il mercato col senno di poi

Draft Grades giudica il draft coi dati del giorno; Draft Review lo riguarda a
stagione CHIUSA, coi punti veri (una stagione in corso mostra solo quante
giornate mancano). Quattro schede: Overview (`sections/draft-review.js`, conti
in `data/draft-hindsight.js`: esiti delle scelte, infortuni, reparti, waiver),
Players, Moves e Teams (`sections/draft-review-more.js`, conti in
`data/season-moves.js`: risk/return, usage vs production, hexbin proiezione
contro realtà, beeswarm per ruolo, slopegraph, circle packing; timeline del
mercato, sankey, alluvial, rete, butterfly effect, waffle; timeline circolari,
streamgraph e calendario della rosa per squadra). Le tre schede nuove si
disegnano al primo clic: leggono i tabellini di giornata di Sleeper.

1. **Il voto del giorno non si ricalcola**: compare come lettera accanto a
   quello che è successo.
2. **Esito = per partita giocata, al netto della deriva dell'anno**: le
   proiezioni di una stagione sbagliano tutte nello stesso verso (nel 2019
   basse su tutto il board), quindi si divide per la mediana reale/atteso di
   chi ha giocato 6+ partite. Gli infortuni si contano a parte, in partite e
   punti lordi.
3. **Il mercato prima del 2026 è RICOSTRUITO dalle rose settimanali**
   (stint in rosa: chi arriva da un'altra rosa è uno scambio, da nessuna è
   waiver). `season-moves.js` riusa gli stint di `draft-hindsight.js`, non ne
   fa una seconda versione.
4. **Waiver in BLU (`--dr-waiver`), non ambra**: l'arancio di Capi e l'oro di
   Lasers sono già ambra, e in un grafico colorato per origine si leggevano
   come waiver. Ruoli = `--pc-*`, la palette di Depth Charts.
5. Il butterfly effect conta solo l'attacco: per K e DEF il "miglior
   panchinaro" quasi non esiste e ogni vittoria sembrava girata.

**Projections è il listone in chiaro**: le stesse proiezioni Sleeper/Rotowire
che alimentano `draft-grade.js`, per ruolo e in ordine di punti, con ADP e chi
ha preso chi. Esiste perché un voto si possa contestare guardando i numeri veri.
Se cambia il modo in cui il motore valorizza una pick, questa tabella va
allineata — altrimenti mostra numeri che non sono quelli usati per votare.
I kicker restano senza punti (Sleeper non li proietta a livello stagionale) e
si ordinano per ADP: il fallback storico da 125 pt vive solo dentro al motore,
a schermo sarebbe un numero inventato.

### Manager DNA — due cancelli, e non si tocca il voto

`#managerdna` descrive **come** drafta e come si muove sul mercato ciascun
allenatore, su tutte le stagioni. Non giudica le scelte: quello resta alle
Pagelle. Motore in `js/data/manager-dna.js`, builder offline in
`scripts/build-manager-dna.mjs` → `data/model/manager_dna.json` (committato,
rigenerato dal giro completo di `build-nflverse.yml`).

1. **È isolata dal motore del voto, di proposito.** Non importa `draftgrades.js`,
   `draft-grade.js` né `data.js`, e non c'è nessun tratto derivato da
   `score`/`survivalPct`/`need`. Tutto quello che mostra si calcola da file su
   disco (`data/draft/`, `adp_ffc_*`, `roster_*`, `injuries_*`, `fantasy_data_*`,
   `unrostered_scores_*`). Conseguenza voluta: **niente lettere, per
   costruzione** — il JSON non contiene `letter`/`score`/`grade`, quindi la
   regola dell'unico voto a schermo regge da sé. Se un domani servono tratti
   derivati dal motore, si aggiungono; non si rifattorizza Draft Grades.
2. **Due cancelli, non uno.** Un tratto diventa `signature` — e solo allora può
   diventare un'etichetta o una frase — se passa entrambi:
   *differenza* (permutazione delle etichette + Benjamini-Hochberg a q ≤ 0.10 su
   TUTTA la famiglia insieme) e *persistenza* (autocorrelazione lag-1 fra
   stagioni consecutive). Il secondo è quello che separa un'identità dalla
   fortuna: i colpi tardivi e gli infortuni passano il primo e falliscono il
   secondo, e infatti sono fortuna (r −0.18 e −0.02). Un tratto che passa solo
   il primo è `differs` e si mostra come numero, mai come abitudine.
3. **Due nulli diversi, uno per famiglia.** I tratti di draft si permutano
   **dentro il giro** (in uno snake a 4 ogni allenatore ha esattamente una pick
   per giro: rimescolare liberamente gonfia ogni tratto legato al timing); quelli
   di mercato **dentro la stagione**. Usare il nullo sbagliato invalida metà
   sezione.
4. **Ogni tratto di tipo-giocatore esiste in due unità**, `perPick` e
   `perPlayer` (deduplicando chi ricompare in più stagioni), e il gate guarda
   `perPlayer` per i gusti. Non è pignoleria: a livello di pick un allenatore
   sembrava il collezionista di veterani (34% contro 15%, q 0.04), ma sui
   giocatori unici il segnale sparisce (18% contro 11%, q 0.88) — non drafta
   veterani, **ridrafta gli stessi che invecchiano con lui**. Dove le due unità
   divergono, la divergenza si mostra.
5. **I movimenti di mercato si classificano.** Ricostruiti per differenza fra
   roster settimanali: 81% `clean` (vera decisione), 15% `boomerang` (rientro di
   uno già avuto: IR, bye), 4% `trade`. I tratti contano i soli `clean`, altrimenti
   chi parcheggia infortunati sembra un iperattivo del mercato.
6. **Passare i cancelli non basta per un archetipo.** Serve anche
   `archetype: true` nel catalogo: la concentrazione per college passa (q 0.057)
   su valori praticamente identici fra i quattro. Il gate dice se una differenza
   è reale, non se vale la pena raccontarla. La soglia `Z_APART` è 0.75 perché
   con quattro valori equispaziati gli z sono ±1.34 e ±0.45 — 0.75 separa
   l'estremo dagli altri tre.
7. **Ogni allenatore ha SEMPRE un nome, ma con la solidità dichiarata.**
   `archetypeFor` prova tre livelli sempre più larghi e restituisce il primo che
   combacia, marcandolo in `confidence`: `netta` (due tratti `signature` oltre
   `Z_APART`), `sfumata` (si accettano anche i `differs`, soglia 0.5σ), `debole`
   (solo la direzione). La UI mostra il badge accanto al nome: l'onestà sta lì,
   non nel negare l'etichetta. Il gruppo `luck` resta escluso a ogni livello —
   la fortuna non è un carattere.
8. Il builder **non usa la rete** e ha seed fisso: due esecuzioni di fila devono
   dare un file identico a meno di `generatedAt`. Aggiungere tratti al catalogo
   **peggiora le q di quelli già dentro** (BH su tutta la famiglia): dopo ogni
   aggiunta si rilegge il report per vedere se qualcosa è scivolato da
   `signature` a `differs`.
9. **Le stagioni si leggono da disco** (`data/draft/` + `data/fantasy/`), non da
   `SEASONS` di `scripts/lib/league.mjs`, che si ferma al 2025: per tutto il
   2026 il file era rimasto ai sette anni chiusi senza che nessuno se ne
   accorgesse (il giro del martedì girava, ma cambiava solo `generatedAt`, che
   il commit scarta). **Test e archetipi solo sulle stagioni CHIUSE** (la
   settimana del Super Bowl ha punti); quella in corso va in `current`, fuori
   dai cancelli, e alimenta la card "Are they playing to type?"
   (`js/ui/dna-season.js`, nelle due pagine): solo tratti `signature`,
   verdetto sul SEGNO dello z di quest'anno contro quello di carriera, nessun
   verdetto vicino a zero (|z| < 0.25). A Super Bowl giocato la stagione entra
   da sola nei test al giro del martedì: le q e gli archetipi possono cambiare.
10. Etichette dei tratti, archetipi e badge sono in inglese **nel catalogo**
   (`manager-dna.js`) e arrivano alla pagina dal JSON: cambiandole si rilancia
   il builder. Le frasi delle card che citano un tratto ("none of these
   passes", "it does not repeat") si calcolano dal `tier`, non si scrivono.

### Draft Grade — due voti per squadra: Decisions e Roster on paper

La pagina di lega (`#draftgrades`) è a grafici dal 2026-12-19:
`js/ui/draft-grade-charts.js`. Pagelle coi due voti, poi un blocco per domanda
(risposta calcolata + grafico + nota, come Draft Review): processo contro
risultato con i draft storici in grigio, cosa permetteva il posto nello snake
(`ceilingVOR` contro `starterVOR`), il board colorato pick per pick, il valore
lasciato sul tavolo cumulato, il tempismo (sopravvivenza della pick), reach e
steal contro l'ADP, le corse ai ruoli, la rosa per ruolo, il rischio dallo
storico. **Solo informazioni del giorno del draft**: i punti veri stanno in
Draft Review. In cima c'è la card riassuntiva di ogni squadra (i due voti, le
quote, i reparti, miglior e peggior scelta, il pronostico), UNA alla volta:
le pagelle (a misura piena, come prima: voti, frase, pronostico) fanno da
linguette — sul telefono scorrono in riga — e si scorre fra le quattro (frecce,
swipe, tastiera; `carosello`/`legaCarosello` in draftgrades.js). La squadra
mostrata si ricorda nel ridisegno (`_carKey`). Il dettaglio completo resta
la pagina squadra, a un clic dalla card. Gli SVG si disegnano sulla larghezza
vera del blocco (misurata dopo il primo disegno) e si rifanno al
ridimensionamento.

Il motore è `js/data/draft-grade.js`. Sostituisce due motori precedenti che
convivevano sulla stessa pagina (il "ratio vs slot atteso" e il Draft Score v2)
ed erano **scorrelati fra loro**: ρ 0.147 su 419 pick, 86% di disaccordo sulla
posizione di lega, con casi A+ contro F sullo stesso giocatore. Nessuno dei due
correlava con la stagione vera (ρ +0.03 e +0.11 contro i punti fatti).

Regole da non violare aggiungendo roba a questa pagina:

1. **Due voti di squadra, con due NOMI, e nient'altro in forma di lettera**
   (deciso con l'utente il 2026-12-19). **Decisions** = il punteggio di sempre
   (`t.letter`/`t.grade`/`t.score`): quanto erano giuste le scelte DAL POSTO in
   cui si pescava (quota del raggiungibile + voto delle pick). **Roster on
   paper** (`t.roster`): quanto è forte sulla carta la formazione uscita, VOR
   dei titolari contro la media di lega di quell'anno (`rosterIndex`: 50 =
   media, ±1 punto = ±1%). Sono domande diverse: dalla 4ª posizione di uno
   snake a 4 si può decidere bene e avere la rosa più corta (Capi 2026: B- / D).
   Misurato 2019-2025: roster ρ +0.46 coi punti veri, decisions +0.34, e fra
   loro la sola qualità delle pick correla appena (ρ 0.29). Tutto il resto —
   talento, efficienza, TSI, SOS+, risk — resta NUMERO. Chi mostra un voto
   solo (home, magazine, Draft Review, pagina squadra di Teams) mostra
   Decisions: va scritto così, non "Draft Grade" generico, quando ci si mette
   mano.
2. **La pick si giudica sul contro-fattuale, non sullo slot.** Il valore
   catturato rispetto a quello che ti aspettava comunque al turno successivo.
   Baseline diverse (es. "l'N-esimo miglior valore del pool") reintroducono la
   deriva di giro: il vecchio voto v1 correlava +0.39 col numero del giro, e
   nessuna pick di 1°/2° giro prendeva mai A+ mentre il 54% di quelle del 15° sì.
3. **Due livelli di replacement, distinti apposta.** `replacementLevels`
   (team-eval) = ultimo titolare di lega, per il TALENTO. `waiverLevels`
   (draft-grade) = miglior non draftato, per il voto delle singole pick. In una
   lega a 4 squadre il primo è così alto che dal 7° giro azzera il VOR di tutti.
4. **Due righelli diversi, e la differenza è voluta.** Le **pick** hanno soglie
   a quantili empirici, generate da `node scripts/build-draft-grade-calib.mjs`
   → `data/model/draft_grade_calib.json`: "questa scelta rispetto a tutte le
   scelte mai fatte" è una domanda relativa per natura. Lo script deve
   valorizzare le pick **esattamente come il sito** (blend storico K/DEF
   compreso): calibrare su una distribuzione diversa da quella votata sbaglia le
   lettere ai bordi. Stampa anche il backtest contro i punti veri — se
   `meanGradeRho` va sotto zero, il motore è rotto, non i pesi.
   Anche i due voti di **squadra** sono quantili, ma di TUTTI i draft di
   squadra delle stagioni chiuse (`decisionThresholds`, `rosterThresholds`, con
   le fasce `TEAM_BANDS`; la D parte da zero: una squadra non prende F). Fino
   al 2026-12 il righello di squadra era fisso a fasce di 5 punti (36 → 76):
   nel 2026 le pick sono state le più efficienti dello storico e tre squadre su
   quattro prendevano A — il voto non distingueva più. I quantili storici non
   dipendono da com'erano gli altri tre QUELL'anno (l'obiezione che aveva
   fatto scegliere il righello fisso), solo dallo storico. Il file porta anche
   `history` (decisions/roster di ogni draft dal 2019) per lo scatter della
   pagina. Si rigenera a mano a fine stagione: richiede rete (Sleeper), e in
   locale `NODE_USE_ENV_PROXY=1`.
4-bis. **Il talento è ASSOLUTO: quota del raggiungibile catturata.**
   `starterVOR / ceilingVOR`, dove il tetto è la miglior formazione titolare
   costruibile dai TUOI turni col board vero (`ceilingVOR` in `draft-grade.js`:
   condizione di Hall sui prefissi, avidità + scambi, partendo sia da zero sia
   dalla rosa vera così il tetto non può stare sotto il reale).
   **Non tornare alla quota di lega** (`50 + (share − 25%) × 400`): era a somma
   zero — le quattro quote fanno sempre 100%, quindi se draftavano bene tutti e
   quattro restavano tutti a 50, e "un draft da 10" non era esprimibile.
   Misurato su 28 draft con `scripts/analyze-absolute-scale.mjs`: capture si
   spande fra 41.8% e 91.9%, è quasi scorrelata dal turno di prima scelta
   (−0.14 contro −0.35 della vecchia quota, quindi più equa), e il backtest non
   peggiora in modo distinguibile (0.343 contro 0.429, t = −1.4 su 7 stagioni).
   I punti/settimana **non** possono essere la scala: il tetto medio di lega è
   passato da 43.8 pt/sett nel 2019 a 17.8 nel 2025, solo il rapporto è
   confrontabile fra stagioni.
5. I pesi talento/efficienza (0.6/0.4) sono una **scelta di design dichiarata**,
   non una taratura: con 28 team-stagione non è tarabile, e la nota a fondo
   pagina lo dice.
6. **Il numero mostrato non è il punteggio interno.** Dentro si ragiona in
   percentili (media storica ≈ 47); a schermo passa da `displayScore()`, che
   rimappa la fascia della lettera sugli ancoraggi di una pagella (A+ = 97 …
   D = 65). È una trasformazione monotona: l'ordine non cambia mai. Serve
   perché "A- · 65/100" si leggeva come una sufficienza risicata. Ogni nuovo
   punto a schermo deve usare `.grade`, mai `.score`.
7. **La sopravvivenza è TARATA, non a sentimento.** Validata su 420 pick e
   7350 coppie (per ogni pick, ogni candidato serio: è davvero arrivato al
   turno dopo?). Cosa dicono i numeri:
   - l'avversario si modella sull'**ordine di mercato (ADP) spinto dal
     fabbisogno**, mai sul VOR. Prevedere la scelta vera dell'avversario:
     VOR need-adjusted log-loss 5.306 / azzecca 14.5%; ADP puro 4.760 / 16.0%;
     **ADP + spinta need 4.632 / 16.9%** ← quella in uso. I drafter seguono il
     listone e lo piegano ai buchi di rosa, non calcolano il valore sopra il
     replacement — col VOR il motore preferiva un RB a un WR che proiettava di
     più e aveva un ADP migliore.
   - l'ADP porta quasi tutta la capacità di distinguere chi resta; il need ne
     aggiunge poca. Perciò `NEED_WEIGHT` sta a **0.25**.
   - **niente ricalibrazione a esponente.** Una versione precedente alzava le
     probabilità per far combaciare la media col tasso base (86% dei candidati
     sopravvive) e spostava la soglia a 0.88. Schiacciava tutto verso 1 e
     rendeva un testa-o-croce indistinguibile da una certezza, proprio sui
     giocatori di testa del board che sono gli unici che contano. Ora la soglia
     è 0.5, la stima resta un po' pessimista, e la **percentuale si mostra a
     schermo** in tre fasce (`survivalBand`: gone / tossup / lasted) invece di
     un sì/no che il modello non ha i numeri per sostenere.
   Se tocchi questi parametri rifai il test: qui l'intuito ha sbagliato più
   volte, la mia compresa.
7-bis. **Le frasi "il migliore / il peggiore della lega" leggono il RANK.**
   Il talento è assoluto (4-bis): sopra una soglia due squadre potevano essere
   entrambe "the thinnest roster in the league" nello stesso anno. Racconto
   (`buildNarrative`) e `teamWhy` girano DOPO `rankBy`, e sotto il primo/ultimo
   posto si dice la quota catturata. Provato anche lo sconto per rischio
   infortunio (partite saltate l'anno prima): peggiora la previsione delle
   pick (ρ 0.254 → 0.15-0.21 contro i punti veri), non adottato.
8. Il verdetto "potevi aspettare sul TE/QB?" (`positionalStrategy`) confronta
   **due piani su due turni**, mai VOR assoluti. Confrontare il giocatore preso
   col miglior altro-ruolo che spariva dava "troppo presto" su ogni singola
   pick, prima compresa: al primo giro sparisce sempre qualcuno di enorme.

### I colori di una squadra stanno in UN posto

`TEAM_PALETTE` in `js/data/team-config.js` dà tre ruoli per squadra:
`identity` (la franchigia: hero, sticker, bordi), `bright` (lo stesso colore
reso leggibile su fondo nero — per Oscurus e Sommo è diverso, perché un
bordeaux #800020 e un petrolio #1c4750 su un grafico nero spariscono) e `ink`
(la versione cupa, per le campiture larghe).

Prima ce n'era uno solo in `TEAMS[].color` più un secondo set **copiato
identico in due file** (`CHART_COLORS` in analysis.js e `CHART_COLORS_BY_KEY`
in stats.js). Ora quei due derivano dalla palette e `TEAMS[].color` è
`TEAM_PALETTE[key].identity`. **Non si reintroduce una tinta di squadra scritta
a mano da nessuna parte**: si aggiunge un ruolo alla palette. La pagina squadra
mostra i tre colori col loro codice esadecimale proprio per poterli correggere
lì e vederli cambiare ovunque.

Dal 2026-10-14 ogni squadra ha anche `secondary` e `tertiary`: sono il secondo
e il terzo colore della DIVISA, tinte diverse e non varianti di `identity` come
`bright` e `ink`. Sommo usa i tre degli Eagles (midnight green `#004C54`,
silver, black); le altre seguono la stessa struttura — il colore della
squadra, un neutro, uno scuro — su un abbinamento NFL: Capi arancio + navy +
bianco (Broncos), Lasers oro + bianco + nero (Saints), Oscurus bordeaux + oro
+ nero (Commanders). Il colore della squadra (`identity`) non si tocca: è
quello di tutto il sito. `throwback` è il colore della quarta divisa, quella
storica: il kelly green per Sommo, per le altre il colore delle loro prime
divise del 2019 (blu royal, antracite, rosso). `teamPaletteVars()` espone
secondario e terzo come `--team-2` e `--team-3`.

Anche le quattro divise di ogni squadra seguono lo schema di Sommo: Home nel
colore della squadra, Away bianca, terza, quarta storica col taglio del Kelly
(`cut: 'throwback'`). La terza è nera solo per Sommo; le altre hanno un Color
Rush a tinta unita nel colore della squadra.

**Le divise sono SVG** (`js/ui/uniform-svg.js`), non più i JPG di
`Team Uniform/`, che restano nella cartella ma non li legge più nessuno. Quattro
set per squadra, e ognuno è tre pezzi separati (casco, maglia, pantaloni con
calzettoni): la pagina squadra li lascia mescolare. Al posto dei marchi NFL e
Nike niente; al posto dell'aquila sulle maniche il logo della squadra.

Le FORME non si disegnano a mano: `js/ui/uniform-shapes.js` è **generato** da
`scripts/uniforms/trace-uniforms.py`, che le estrae pixel per pixel dalla
tavola delle divise Eagles 2026 di Wikipedia (PNG trasparente, non nel repo).
Per correggere una sagoma si corregge lo script e lo si rilancia. Sommo
riproduce la tavola uno a uno, le altre squadre ne usano la sagoma con le loro
tinte. Il Kelly Green ha pezzi suoi (`K*`: colletto e numeri), perché sulla
tavola ha un taglio diverso. Tutti i caschi sono a tinta unita col logo della
squadra sul fianco (niente ali, anelli o raggi), Sommo compreso: la casella del
logo si scala con `TEAM_LOGO_SCALE`, così i quattro loghi hanno la stessa
altezza disegnata. Le cifre del numero sono tratti su una griglia
100×200 (`DIGITS` in `uniform-svg.js`): nessun font somigliava al blocco degli
Eagles, che ha lo 0 rettangolare. Le sole tinte scritte nel
file sono il bianco e il nero; tutto il resto si legge da `TEAM_PALETTE`.

### Pagina squadra — capitoli sotto l'hero

`#team-{key}` (`sections/team.js`): l'hero resta com'era, sotto ci sono sette
capitoli con una barra fissa (This Season, Trophy Room, Year by Year, Roster,
Draft & Manager, Rivalries, Identity). La barra usa **bottoni che scorrono, non
link `#tp-…`**: il router è a hash e un link porterebbe via dalla pagina.

- Testo e linee sottili nel colore della squadra usano `--team-bright`, mai
  `--team-color`: midnight green e bordeaux su nero non si leggono.
- I voti del draft arrivano da `seasonDraftGrade(year)` in `draftgrades.js`,
  lo stesso percorso della home e del magazine, quindi coincidono con le
  Pagelle. Il modulo si importa in modo dinamico, solo quando il capitolo entra
  a schermo, e con la **stessa `?v=`** degli import statici: con una versione
  diversa il browser lo caricherebbe due volte, con due cache.
- I record di franchigia si calcolano per tutte e quattro le squadre, così il
  badge "League record" si decide confrontandoli. Quelli di stagione guardano
  solo le stagioni chiuse.

- **La foto dello stadio apre il capitolo Franchise** (chiesto dall'utente,
  2026-12-27): `STADI` in js/data/stadi.js, `images/stadi/{key}.webp` (2400px) e `-s.webp`
  (1200, telefono). Vengono dai modelli 3D, stessa inquadratura all'imbrunire per
  tutti e quattro.

### Trophy Room — trofei, anelli e lo spazio nero

Chiesto dall'utente (2026-12-24). Nella pagina squadra due teche una sopra l'altra
(`tecaHTML` con `cosa`: trofei, poi anelli), ferme; il pulsante "See them up close" apre lo
spazio nero (`js/ui/vetrina.js`, `js/ui/girevole.js`, CSS `.vt-*`) dove si girano.

1. **Un anello e un trofeo per finale, fatti in Blender dopo ogni Super Bowl** (mai in
   anticipo): `scripts/anelli/anello.py`, `trofeo.py`, `confeziona.py` →
   `images/anelli/{anno}.bin` e `t{anno}.bin` piu' le miniature. Poi si alza `MODELLATI` in
   girevole.js: finche' non succede, la teca mette la coppa di sempre e l'anello non c'e'.
2. **Trofeo**: specchio vero, quasi nero, un riflesso caldo nel colore di chi ha vinto e uno
   freddo. La folla la riflette solo la palla: sulla base sembrava granito.
3. Scartati dall'utente: parete da museo con le nicchie, base satinata, anelli quadrati.
4. Il recap del Super Bowl usa ancora la coppa di prima (`tecaHTML` senza `cosa`).
5. Banco: `preview-trophy-room.html`, locale e nel .gitignore.

### Sticker dell'hero squadra — due tinte, e l'impaginato dice il tipo

Gli adesivi della pagina squadra (`js/ui/badge-svg.js`) sono ricalcati sugli
helmet sticker dei Michigan Wolverines. Tre regole:

1. **Due tinte e basta.** `--stk-paint` è il fondo, `--stk-ink` l'inchiostro:
   niente sfumature, niente bordi, niente terza tinta. I dettagli dentro un
   marchio si ricavano per SOTTRAZIONE — buchi color fondo dentro la sagoma
   piena (classe `stk-lace`) — che è come si stampa un adesivo a due colori.
   Per questo le due tinte sono variabili CSS e non valori: i buchi devono
   sapere qual è il fondo.
2. **L'impaginato dice già di che si tratta**, prima che si leggano le parole.
   Sono nove (`COMPOSITIONS`) e ognuno ha il suo antenato sul casco: logo +
   numero è il conta-vittorie, «(540)» è il prefisso telefonico, «RAMPAGE 2023»
   è parola + anno, l'arco è «GUARDIANS OF VICTORY». Ogni badge dichiara il suo
   in `js/data/badges.js` (campo `comp`), e il numero che ci finisce dentro
   arriva da `iconText` sull'istanza — **non** dalla soglia del badge: sette
   stagioni di Club 150 con la soglia davano sette «(150)» identici, col
   punteggio vero danno sette adesivi diversi.
3. **Il testo si misura a schermo, non si stima.** Una parola lunga esce
   dall'ovale, e sul tracciato curvo viene TAGLIATA in silenzio dal `textPath`.
   `fitStickerTexts(root)` va chiamata dopo aver messo gli sticker nel
   documento, e riparte sempre dal corpo iniziale; aspetta anche il
   caricamento di Archivo Black, che si scarica quando serve — misurare prima
   significa misurare il ripiego, più stretto, e vedere il testo sforare appena
   arriva il font vero.

Il banco di prova è `preview-stickers.html`, che **importa il modulo vero**: non
tiene una copia dei marchi, perché due copie divergono. Quello che vive solo là
sono le proposte non adottate — le tre famiglie (a vita / stagionali che si
azzerano / in palio che cambiano mano) e gli adesivi segnati ✦.

### localStorage: tutto passa da `js/utils/storage.js`

Le cache del browser hanno spento il sito una volta (2026-08-23) e possono
rifarlo. L'SDK Firebase scrive `firebase:previous_websocket_failure` dentro
`WebSocketConnection.open` **senza try/catch**: a storage pieno quella setItem
lancia, la open si interrompe, il websocket non si apre e *ogni*
`fetchFantasyData` va in timeout — home, standings, storico, tutto vuoto. Le
nostre cache invece la quota la ignoravano (setItem già protette), quindi si
prendevano tutto lo spazio e a pagarla era l'unico che non sa difendersi.

Chi riempiva: la cache delle proiezioni Sleeper pesava **3,5 MB per anno**, di
cui l'86% varianti di ADP che non leggiamo (dynasty, 2QB, IDP, rookie, std,
half-PPR); le pagine giocatore aggiungevano una chiave per giocatore per
stagione, senza limite. Misurato su una pagina QB: 10,2 MB occupati.

Regole:

1. **Niente `localStorage` diretto per le cache.** Si usano `cacheGet(key, ttl)`
   e `cacheSet(key, data)`: tengono sempre libera una riserva per l'SDK e
   sfrattano da soli. Fa eccezione solo `topina-live-preseason` in `live.js`,
   che è un flag da pochi byte e non una cache.
2. **Chiave nuova = famiglia nuova in `FAMILIES`.** Fuori da quel registro una
   cache è invisibile allo sfratto: cresce e basta. Il `tier` dice cosa si
   butta per primo — 0 è quello che si rifà con una richiesta sola, 3 le mappe
   costruite un pezzo alla volta (foto, atleti ESPN).
3. **Bumpare la versione in una chiave (`_v4_` → `_v5_`) non basta**: i blob
   vecchi restavano per sempre. `FAMILIES.stale` li riconosce e `sweepStorage()`
   li cancella all'avvio — perciò la versione va cambiata **in tutti e due i
   posti**, nella chiave e in `FAMILIES.current`.
4. **`sweepStorage()` gira in `firebase-config.js` prima di `initializeApp`**,
   e deve restarci: è l'unico punto garantito prima che si apra il websocket.
5. **Si salva solo ciò che qualcuno legge.** `trimStats()` in `projections.js`
   tiene le sole statistiche usate da `SLEEPER_MAP` (scoring), `STAT_DEFS`
   (perf-explain) e `CATEGORIES` (player-page). Aggiungendo una statistica a
   una di quelle tre va aggiunta **anche a `KEPT_STATS`**, altrimenti dal vivo
   si vede e dalla cache no.
6. Il tetto `BUDGET_CHARS` (~4 MB) ce lo diamo noi, non lo impone il browser: la
   quota vera non è una costante — Chrome su localhost concede quasi 10 MB, il
   limite classico è 5, e su GitHub Pages l'origine è condivisa. Aspettare il
   muro vuol dire scoprire dov'è quando ci sbatte Firebase.

`storageReport()` da console stampa quanto occupa ogni famiglia.

### Cache Busting
ES module imports use query string versioning (`?v=28`). Bump the version number when changing a module to bust browser cache.

### Key Directories
- `js/sections/` — one file per SPA section, each exports an `initXxx()` function
- `js/data/` — team config, player mappings, Firebase data helpers
- `js/services/` — player image resolution (ESPN/Sleeper API with localStorage cache)
- `data/fantasy/` — season JSON files (`fantasy_data_YYYY.json`), uploaded to Firebase via CI
- `data/draft/` — draft JSON files
- `scripts/` — Node.js and Python utilities for data upload, API inspection, image validation
- `Wallpapers/` — Game Center field backgrounds named `GameCenterHorizontal_{TEAM1}_{TEAM2}.png`
- `Team Logo/` — team logos named `team_{key}_transparent.png`

### CI/CD
GitHub Actions workflow (`.github/workflows/deploy-data.yml`) auto-uploads data to Firebase RTDB when files in `data/` change on main. Uses `FIREBASE_SERVICE_ACCOUNT` secret.

### History, All-Pro, Honors, Hall of Fame — quando si popolano

Da sole, col giro ESPN del martedi': All-Pro dopo l'ultima giornata di regular
season (`rsComplete`), Honors con i soli candidati da li' e i vincitori dal mercoledi'
dopo le semifinali (`revealed`), History dopo il Super Bowl, la classe della Hall of Fame
quando la stagione nuova compare su Firebase.

1. **Un giocatore e' la sua `chiaveNome`** in honors.js e careers.js
   (2026-12-22): ESPN ha aggiunto i suffissi nel 2026 e James Cook, in lega dal
   2024, sarebbe stato il rookie dell'anno. `buildCareers()` e' una Map per
   `chiaveNome`: `careers.get(nome)` col nome scritto non trova niente.
2. **L'MVP di stagione e' uno**, quello di Honors (regular season): History lo
   legge da li'.
3. "Rookie" vuol dire primo anno nella NOSTRA lega, non in NFL.

### Topina Honors, la cerimonia — i premi consegnati in scena

Chiesta dall'utente (2026-12-22), sul modello di Night Recap e Final Whistle:
copertina, i cinque premi di ruolo in fila, poi un premio alla volta, MVP per ultimo, albo della serata per squadra. Il
cancello e' `js/ui/honors-avvio.js` (gira a ogni apertura e non costa niente), la
scena `js/sections/honors-ceremony.js` (si scarica solo quando serve); i premi
sono quelli di `getHonorsBundle`, gli stessi di `#honors`.

1. **Da sola va in onda una volta per stagione e dispositivo** (segnalibro
   `topina-honors-v1`), dal **mercoledi' prima della finale** (`serataHonors` in
   honors.js, il giorno dopo la chiusura delle semifinali: nel 2026 il 30
   dicembre; chiesto dall'utente) al 15 gennaio. Fino a quel giorno `revealed` e'
   falso e i vincitori restano nascosti in tutto il sito; la fase SB_WEEK della
   home segue invece `playoffsDone`, dal martedi'. La prima pagina e' l'attesa
   del Super Bowl, solo parole: i loghi delle finaliste e la fascia gialla
   sono stati scartati dall'utente (a finale giocata cambia frase). Si segna vista alla chiusura. Dopo si rivede dal tasto
   "Watch the ceremony" di `#honors`.
2. **Viene dopo Night Recap e Final Whistle** (z-index 3985, sopra il sipario
   3980): aspetta che abbiano lasciato il sipario e chiuso la scena. Tiene il
   sipario con `hn`, o la home farebbe vedere i vincitori prima.
3. La sala e' buia in tutti e due i temi, e il logo piccolo o la foto grande
   dipendono dallo spazio: `.hc-palco` ha una riga sola a misura
   (`minmax(0, 1fr)`), senza la quale il testo usciva dal fondo dello schermo.
4. **I premi di ruolo sono lame oblique a tutta altezza** (fasce sul telefono e
   sul tablet in piedi) che entrano gia' col vincitore. Le carte col ruolo
   sul dorso da girare e i fari a triangolo sono stati provati e scartati
   dall'utente: i fasci ora sono ventagli sfumati (`conic-gradient`).
5. **Ogni premio**: i candidati in grigio nelle stesse lame, una luce che li
   passa in rassegna, il buio, un lampo solo, e la lama del vincitore che copre
   lo schermo (`esplode`, un `clip-path` che parte dalla sua sagoma vera). Per
   l'MVP prima esce il terzo. La busta e i candidati in cerchietti sono stati
   scartati dall'utente. Fino al botto i fari restano oro e i candidati in
   ordine alfabetico: il colore o l'ordine direbbero chi vince.
6. **All-Pro Second e First Team** (chieste dall'utente) fra gli altri premi e
   l'MVP, dopo una pausa di quattro secondi (`respiro`): la difesa della First Team e' il DPOY, prima lo direbbe. Senza punti,
   o direbbero l'MVP.
7. Banco: `preview-honors.html`, locale e nel .gitignore (`prova: true` mostra
   anche la stagione in corso). Sul sito `?ceremony=2025` la forza senza
   segnarla vista.

### League History — gli stendardi e una scena per stagione

Rifatta il 2026-12-23. `sections/history.js` carica e basta; i conti in
`js/data/storia-lega.js`, il disegno in `js/ui/storia.js`, CSS `.sl-*`.

1. **Gli stendardi sono teli veri**, sul modello di quelli dei Patriots (foto data
   dall'utente): rettangolari, telaio di ferro, faretti, parete buia in tutti e due i
   temi, caratteri Cinzel. Quelli a coda di rondine sono stati scartati ("sembrano
   finti"). Sotto i 1000px una riga sola che scorre, aperta sugli ultimi.
2. **Solo la classifica finale**, regular season o dopo i playoff, una alla volta con
   due pulsanti; il grafico delle posizioni giornata per giornata e' stato scartato.
   Entrano tutte e due dal primo all'ultimo.
3. **Se manca una stagione la pagina non si disegna** (`caricaStoria`: Firebase, poi
   `data/fantasy/`, poi errore): titoli, strisce e "Up for grabs" sarebbero falsi.
4. Le filigrane (CHAMPION sul vincitore, MVP e l'edizione del Super Bowl sulle card) sono solo
   contorno, fatte con una maschera: col solo tratto si vedono i pezzi sovrapposti
   delle lettere.

### Hall of Fame (#halloffame) — la parete dei busti di Canton

Rifatta il 2026-12-24. `sections/halloffame.js` carica e basta; chi entra lo
decide `js/data/hall-of-fame.js`, la pagina la disegna `js/ui/hall.js`, la
parete `js/ui/hall-teche.js` (WebGL), le teste `js/ui/hall-testa.js`. CSS `.hf-*`.

1. **Si elegge solo chi si e' ritirato** (chiesto dall'utente):
   `data/model/retired.json`, da `scripts/espn/build_retired.py` (giro
   giornaliero). Vale lo stato "inactive" di ESPN, un annuncio messo a mano in
   `ANNUNCI`, o **due stagioni intere fuori da ogni rosa NFL**, practice squad
   comprese (deciso con l'utente per Dalvin Cook, eletto 2026). Restano i tre
   anni dall'ultima stagione nella NOSTRA lega.
2. **Una classe gia' eletta non cambia**: chi si ritira a stagione cominciata
   (da settembre) vale dalla classe dopo, chi torna a giocare prende `back`.
   Per questo `retired.json` **non si cancella per rifarlo**: gli anni della
   classe 2026 sono nati dal primo giro.
3. **La parete si sposta solo di lato.** Posti sfalsati come nella foto vera data
   dall'utente, si parte da sinistra, mensole vuote spente. Il primo eletto e' il
   primo a sinistra.
4. **Le teste sono i ritratti ESPN in bronzo scuro**, capelli e barba compresi, col
   collo vero della foto. Il viso si trova confrontandolo con un viso medio
   (`VISO`), cosi' hanno tutte la stessa misura: 118 foto su 118.
5. **La pagina e' sempre buia** (`salaBuia` in `tema-pagina.js`, e il `<head>` per
   chi apre l'indirizzo diretto): entrando il tema chiaro si toglie, uscendo torna,
   la scelta salvata non si tocca.
6. Scartati dall'utente: busto in rilievo, giacca, targa d'oro, teche a scatola,
   parete curva o che segue il mouse, zoom al clic, collo finto, bronzo chiaro,
   sezione "Still playing".
7. Banco: `preview-halloffame.html`, locale e nel .gitignore ("Parete piena"
   simula gli eletti fino a riempirla).

### Locker Room (#locker-room) — lo spogliatoio delle quattro rose

Chiesto dall'utente (2026-12-24). Nel menu Teams, piu' una fascia nel capitolo Roster
della pagina squadra (`montaFascia`). `sections/locker-room.js` carica e basta, i dati
sono in `js/data/spogliatoio.js` (ordine: punti di stagione in una nostra rosa), la scena
in `js/ui/spogliatoio.js` (WebGL). CSS `.lk-*`.

1. **L'armadietto e' un render scomposto in strati** (`images/locker/`): lo shader ci mette
   i colori delle divise (UNIFORMS), nome, numero e toppe. Maglia sui paraspalle ma distesa:
   nome e numero devono leggersi interi. I file Blender non sono nel repo.
2. **Il casco e' quello del sito** (`casco-svg.js`), girato finche' poggia sul ripiano:
   scartati dall'utente quello in 3D, il piedistallo e i caschi tutti neri della terza.
3. Fasce, bordi del numero e casco della terza maglia stanno in `divise()`, non in UNIFORMS.
4. Sempre buia (`salaBuia`), vista frontale, si scorre solo di lato e in tondo.
5. Banco: `preview-locker-room.html`, locale e nel .gitignore.

### Semifinali e Super Bowl — il recap al posto di Final Whistle

Chiesto dall'utente (2026-12-22): qualcosa di piu' pomposo per le due settimane
che contano. Conti in `js/data/playoff-recap.js`, scene in
`js/sections/playoff-recap.js` (si scarica solo in quelle settimane), CSS `.pf-*`.
La sceglie `risolvi()` di week-result.js, che tiene sipario, attesa del Night
Recap e segnalibro di sempre; se il modulo non si carica o manca qualcosa resta la
schermata normale.

1. **La regia e' una sola** (`js/ui/regia-scene.js`), condivisa con la cerimonia
   dei premi: scene, tacche, pausa, tocchi, tastiera, foto. Una modifica li' vale
   per tutti e due.
2. **La sfida si racconta posto per posto** (ordine a suspense, `suspense()` in
   playoff-recap.js, chiesto dall'utente: vantaggio piccolo fino alla fine e sorpassi;
   `passi` e' quest'ordine, `coppie` quello classico QB → DEF del tabellino finale) e ci si ferma prima
   dell'ultimo titolare. Il confine fra le meta' (`--x`) segue il vantaggio, con un
   tetto basso apposta: oltre, taglierebbe il nome dell'avversaria. L'ultimo passo
   porta sul punteggio UFFICIALE (2022 W17: i punti dei giocatori sono incompleti).
   Sotto a ogni titolare il **sottopancia** (`cartello`, chiesto dall'utente): punti
   che salgono sulla targa obliqua, nome, avversaria NFL e statistiche vere
   (`riga` in playoff-recap.js, tre voci al massimo). Chi vince il posto accende
   la targa nel colore della squadra, l'altro si smorza.
3. **Semifinale**: si apre col logo del Super Bowl in palio; chi vince si prende lo schermo e scopre l'avversaria; a chi
   perde si spengono le luci, con la pioggia di Final Whistle, poi il logo in grigio e
   "Try again next year" (la foto del migliore e' stata scartata dall'utente).
4. **Super Bowl: lo vedono tutti e quattro**, anche chi giocava per il 3° posto;
   il piazzamento di chi guarda arriva dopo la festa, e chi giocava per il 3° posto
   prima rivede la sua partita. Tutte le sfide, semifinali comprese, sono in nero, col logo
   delle squadre al tratto in filigrana dietro ai giocatori (`images/filigrana/`, da
   `scripts/loghi-tratto.py`: maschere, il colore lo mette il CSS; chiesto dall'utente). L'MVP della finale e' quello
   di History (miglior titolare delle due). La teca dei trofei (una coppa per titolo, sul piedistallo il logo di quell'edizione da `sb-logo-svg.js`, la nuova si posa e le ante si chiudono; al posto degli stendardi, scartati dall'utente) sta in `js/ui/teca.js` ed e' la stessa,
   ferma e chiusa (`.is-ferma`), della Trophy Room nella pagina squadra. Nel recap legge le stagioni
   chiuse da `data/fantasy/`: se ne manca una la scena salta, o il conto sarebbe
   sbagliato.
5. **Oro a chi vince, argento a chi arriva secondo, bronzo il numero del terzo** (chiesto dall'utente: nome,
   filigrana e testi; `.pf-oro`, `.pf-argento`; qui la filigrana e' il NOME, non il logo). Dietro il colore della squadra e'
   piu' scuro apposta, o l'oro su Capi e Lasers non si leggerebbe.
6. L'overlay e' `.pf-overlay`: cerimonia e pregame lo aspettano come gli altri.
7. Banco: `preview-playoff-recap.html`, locale e nel .gitignore.

### Il vetro — due ricette, e non si scambiano

Chiesto dall'utente (2026-12-22): tutte le card del sito hanno l'aspetto del
vetro Apple.

1. **Card dentro la pagina = lastra DISEGNATA**: `background: var(--tinta,
   none), var(--lastra), var(--surface-card)` + `box-shadow: var(--lastra-luce)`.
   Niente `backdrop-filter`: dietro c'e' la pagina a tinta unita, costerebbe
   una sfocatura per card senza mostrare niente. Chi ha un colore suo (squadra
   di lega o NFL) lo mette in `--tinta`.
2. **Cio' che si apre SOPRA la pagina = vetro vero** (`--vetro` +
   `--vetro-sfoca`, elenco in fondo a main.css: scheda giocatore, menu,
   riquadri, "Next up"). Un antenato con `backdrop-filter`, `opacity` o
   `transform` glielo spegne: per questo `.pm-overlay` non sfoca e in entrata
   sfuma il colore.
3. La riga dei record nel Game Center ha vetro vero coi colori delle due
   squadre, perche' dietro ha le tribune.
4. Tactics e sala video restano coi riquadri trasparenti di sempre.
5. La neve di Natale non va sui blocchi dentro la scheda giocatore: copriva le
   linguette.

### Scheda giocatore — una sola, ovunque si clicchi un giocatore

Rifatta il 2026-12-24 (proposta A scelta dall'utente). `components/player-modal.js` apre,
aggiorna e chiude; i conti sono in `js/data/scheda-giocatore.js`, il disegno in
`js/ui/scheda-giocatore.js`, CSS `.schg-*`.

1. **A sinistra il giocatore nei colori della squadra NFL, a destra la squadra di lega
   che ce l'ha** (taglio obliquo, filigrana, barre, nome in fondo con "since week N"). Se
   e' libero la destra resta neutra; gli eletti hanno la Hall of Fame.
2. **La finestra non cambia mai misura** mentre arrivano i dati: si disegna subito, stagione
   e carriera entrano dopo nello spazio che hanno gia'.
3. **Game** scompone i punti voce per voce (`vociPunti`): la somma deve fare il punteggio
   ufficiale, quello che non torna va in "other". La tacca bianca e' la proiezione; il numero
   col solo contorno e' un punteggio previsto, non fatto.
4. A scheda aperta i numeri si rileggono dal `data-game` dell'elemento cliccato, che
   Live riscrive a ogni giro: chi disegna un giocatore cliccabile lo tenga aggiornato.
   `sq` nel payload e' la squadra di lega di quella giornata.
5. Le filigrane passano da `filigrana()`, con l'indirizzo intero: un `url()` in una
   variabile CSS si risolve dal foglio di stile e non si trova.
6. `paniniCard`, `topinaBlock` e `awardsBlock` restano esportati: li usano altre pagine.
7. **Season porta le somme dell'anno** (`totaliStagione`, chiesto dall'utente, 2026-12-26). Target,
   tentativi e portate nell'archivio della lega ci sono solo dal 2026: prima li mette Sleeper
   (`conTentativi`). La riga Total del Game Log (`sommaPartite` in player-page.js) rifa' snap e rating
   dai conteggi, non li somma.

## Conventions

- **Everything the site shows is in English** — titoli, etichette, messaggi.
  I commenti nel codice restano in italiano. Restano in italiano anche alcune
  sezioni scritte prima di questa regola (`magazine.js`, parti di `game.js`,
  `player-page.js`, `nfl-team-page.js`): vanno tradotte quando ci si mette mano.
- All CSS is in a single `css/main.css` file (no preprocessor)
- Desktop: il titolo verticale delle sezioni sta FUORI dal contenuto, che
  resta centrato: `.section-inner:has(> .section-header)` ha due margini
  uguali `--tit-g` e il titolo sta nel margine di sinistra. Prima il titolo
  spingeva il contenuto ~30px a destra (si vedeva sullo stadio del Game Center)
- Firebase SDK loaded via CDN ESM imports, not npm
- Sections use a `loaded` flag to prevent re-initialization
- Image paths with spaces (e.g., `Team Logo/`) must be URL-encoded when used in CSS/HTML