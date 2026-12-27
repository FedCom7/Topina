/**
 * Magazine Voices — la "voce" del Topina Weekly, in inglese come il resto del
 * sito. Qui ci sono solo frasi: i fatti (e la scelta della notizia) stanno in
 * magazine-desk.js. La scelta della variante è deterministica: la stessa
 * edizione stampa sempre le stesse parole, due edizioni di fila mai.
 *
 * Le squadre sono sempre al plurale ("Sommo have"). Le frasi fra virgolette
 * sono degli allenatori della lega, che sono personaggi: ai giocatori NFL
 * veri non si mettono parole in bocca.
 */

export const pickSeeded = (arr, seed) => arr[Math.abs(seed) % arr.length];

/** Genitivo: Lasers' / Capi dei Pianeti's */
export const poss = (n) => `${n}${/s$/i.test(n) ? "'" : "'s"}`;
const s = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** I numeri piccoli in lettere, come nei giornali */
export const inWords = (n) => NUM[n] ?? String(n);
export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;

/* ───────────────────────────────────────────────────────────────
   LE NOTIZIE. Una voce per ogni taglio che la redazione può dare a
   una partita:
     heads  titolo in due righe   deck  sommario sotto il titolo
     lede   attacco del pezzo     body  la stessa notizia detta di passaggio
            (non contiene il punteggio: lo aggiunge la redazione)
   c: { w, l, W, L (nomi corti per i titoli), sw, sl, m (margine), n, … }
   I campi in più di ogni taglio li mette la redazione: vedi `tagli()`.
   ─────────────────────────────────────────────────────────────── */
export const ANGLES = {
    title: {
        heads: [(c) => [`${c.W} win`, `Super Bowl ${c.roman}`], (c) => [`${c.W},`, 'champions'], (c) => ['The trophy goes', `to ${c.W}`], (c) => [`It belongs`, `to ${c.W}`]],
        deck: [(c) => `${c.titles === 1 ? 'A first title in franchise history' : `Title number ${inWords(c.titles)} for the franchise`}, won by ${c.m} points over ${c.l} in ${c.city}.`,
            (c) => `${c.l} are beaten by ${c.m} in ${c.city}, and the ${c.year} season has its champion.`],
        lede: [(c) => `The last game of the ${c.year} season is over, and the trophy is on its way to ${c.w}.`,
            (c) => `There is nobody left to play. After ${c.weeks} weeks, ${c.w} are the champions of the Topina League.`,
            (c) => `${cap(c.city)} had been waiting for a champion, and on the final weekend of the season ${c.w} gave it one.`],
        body: [(c) => `${c.titles === 1 ? 'It is the first championship the franchise has ever won.' : `It is championship number ${inWords(c.titles)} for the franchise.`}`],
    },
    playoff: {
        heads: [(c) => [`${c.W} are going`, 'to the Super Bowl'], (c) => [`${c.W} advance,`, `${c.L} go home`], (c) => ['One win away:', `${c.W} in the final`], (c) => [`End of the road`, `for ${c.L}`]],
        deck: [(c) => `${c.l} are out after a ${c.m}-point defeat. ${c.w} have one game left to win.`, (c) => `A semifinal decided by ${c.m} points sends ${c.w} to the title game.`],
        lede: [(c) => `A semifinal offers no second chances, and ${c.l} have used up theirs.`, (c) => `${c.w} will play for the championship.`, (c) => `One of them had to stop here. It is ${c.l}.`],
        body: [(c) => `${c.w} beat ${c.l} by ${c.m} in the other semifinal and will play for the title.`, (c) => `The other place in the final went to ${c.w}, ${c.m} points better than ${c.l}.`],
    },
    third: {
        heads: [(c) => [`${c.W} take`, 'third place']], deck: [(c) => `${c.l} finish fourth after losing by ${c.m}.`],
        lede: [(c) => `Nobody dreams of the third-place game, but somebody has to win it.`, (c) => `Before the main event there was the matter of third place.`],
        body: [(c) => `Third place went to ${c.w}, who beat ${c.l} by ${c.m}.`],
    },
    recordHigh: {
        heads: [(c) => ['A record falls:', `${c.W} score ${c.big}`], (c) => [`${c.big} points.`, 'Nobody ever had more'], (c) => [`${c.W} rewrite`, 'the record book']],
        deck: [(c) => `${c.sw} is the highest score in the history of the league. The old mark, ${c.old}, had stood since Week ${c.oldW} of ${c.oldY}.`],
        lede: [(c) => `Pull out the record book and a pencil: no team in this league has ever scored what ${c.w} scored this week.`, (c) => `The number is ${c.sw}, and it goes straight to the top of the all-time list.`],
        body: [(c) => `${poss(c.w)} ${c.sw} is a new league record, past the ${c.old} of Week ${c.oldW}, ${c.oldY}.`],
    },
    recordLow: {
        heads: [(c) => ['Rock bottom:', `${c.L} manage ${c.low}`], (c) => [`${c.L} sink to`, 'an all-time low'], (c) => [`${c.low} points?`, `${c.L} make history`]],
        deck: [(c) => `${c.sl} is the lowest score any team has posted since the league began in 2019.`],
        lede: [(c) => `History comes in two kinds. ${c.l} made the other one.`, (c) => `Somebody has to hold the record nobody wants, and as of this week it is ${c.l}.`],
        body: [(c) => `${poss(c.l)} ${c.sl} is the lowest total in league history.`],
    },
    seasonHigh: {
        heads: [(c) => [`${c.W} erupt`, `for ${c.big}`], (c) => ['The best score', `of ${c.year}`], (c) => [`${c.big} and counting:`, `${c.W} roll`], (c) => [`${c.W} hit`, 'another gear']],
        deck: [(c) => `No team has scored more this season. ${c.l}, on the wrong end of it, lost by ${c.m}.`, (c) => `The league's best total of the year so far, ${c.sw}, leaves ${c.l} with nothing to argue about.`],
        lede: [(c) => `Every season has one week when everything works at once. ${c.w} may just have had theirs.`, (c) => `The bar for the season has been moved, and it was ${c.w} who moved it.`, (c) => `${c.w} did not need all of their points. They scored them anyway.`],
        body: [(c) => `At ${c.sw}, ${c.w} now own the highest score of the season.`, (c) => `Nobody has scored more in ${c.year} than ${poss(c.w)} ${c.sw}.`],
    },
    seasonLow: {
        heads: [(c) => [`${c.L} go quiet,`, `${c.W} help themselves`], (c) => ['The lights go out', `on ${c.L}`], (c) => [`${c.L} hit`, 'the bottom'], (c) => [`${c.low}: a week`, `${c.L} will bury`]],
        deck: [(c) => `${c.sl} is the lowest score of the season by anyone, and ${c.w} were there to collect.`],
        lede: [(c) => `Bad weeks happen to everyone. None this season has been as bad as the one ${c.l} just had.`, (c) => `The offense never arrived. By the time ${c.l} went looking for it, the game was gone.`],
        body: [(c) => `No one has scored less this season than ${poss(c.l)} ${c.sl}.`, (c) => `For ${c.l}, ${c.sl} is a new low mark for the whole league this year.`],
    },
    photo: {
        heads: [(c) => [`${c.W} by`, `${c.mt}`], (c) => ['By a whisker:', `${c.W} edge ${c.L}`], (c) => ['Too close to call,', `until ${c.W} called it`], (c) => [`${c.W} survive,`, `${c.L} despair`], (c) => ['Photo finish', `falls to ${c.W}`]],
        deck: [(c) => `${c.m} points: that is all that separated ${c.w} from ${c.l}.`, (c) => `One more catch and this page would carry ${poss(c.l)} name. ${c.w} won by ${c.m}.`, (c) => `${c.l} came up ${c.m} points short, a distance you could cover with a single play.`],
        lede: [(c) => `They will be adding this one up again in ${poss(c.l)} office, just to be sure.`, (c) => `A game can turn on a dropped pass, a tackle at the one, a kick off the post. This one could have turned on any of them.`, (c) => `Nobody could breathe until the last whistle of the weekend, and then only half the room did.`, (c) => `Some wins are built. This one was stolen by the width of a goal post.`],
        body: [(c) => `${c.w} got past ${c.l} by just ${c.m} points.`, (c) => `Only ${c.m} points separated ${c.w} and ${c.l} at the end.`],
    },
    blowout: {
        heads: [(c) => [`${c.W} crush`, `${c.L}`], (c) => ['No contest:', `${c.W} by ${c.mi}`], (c) => [`${c.W} run over`, `${c.L}`], (c) => [`${c.L} flattened`, `by ${c.W}`], (c) => [`A rout, signed`, `${c.W}`], (c) => [`${c.W} leave`, 'no survivors']],
        deck: [(c) => `The gap was ${c.m} points, and it did not feel that close.`, (c) => `${c.l} were beaten in ${inWords(c.slotsW)} of nine lineup spots and by ${c.m} points overall.`, (c) => `A ${c.m}-point beating that was over long before the late games.`],
        lede: [(c) => `Mercy was not on the menu.`, (c) => `By the middle of the afternoon the only open question was how large the number would get.`, (c) => `${c.l} showed up. That is about the kindest thing to be said for them.`, (c) => `There are defeats that sting and defeats that teach. This one simply went on and on.`],
        body: [(c) => `${c.w} took ${c.l} apart by ${c.m}.`, (c) => `${c.l} lost by ${c.m}, and were second best nearly everywhere.`],
    },
    streakEnd: {
        heads: [(c) => ['The run is over:', `${c.W} stop ${c.L}`], (c) => [`${c.L} finally`, 'lose'], (c) => [`${c.W} end`, `the ${c.L} streak`], (c) => [`${cap(inWords(c.n))} straight,`, 'and then this']],
        deck: [(c) => `${c.l} had won ${inWords(c.n)} in a row. ${c.w} made sure there would not be another.`],
        lede: [(c) => `Every streak ends somewhere. ${poss(c.l)} ended here, at ${inWords(c.n)}.`, (c) => `${c.l} had forgotten what losing felt like. ${c.w} were kind enough to remind them.`],
        body: [(c) => `The defeat ends a run of ${inWords(c.n)} straight wins for ${c.l}.`],
    },
    streak: {
        heads: [(c) => [`${c.W} make it`, `${inWords(c.n)} straight`], (c) => ['Who is going to', `stop ${c.W}?`], (c) => [`${cap(inWords(c.n))} in a row`, `for ${c.W}`], (c) => [`${c.W} keep`, 'on winning'], (c) => [`Another week,`, `another ${c.W} win`]],
        deck: [(c) => `${c.l} are the latest to try, and the latest to fail, by ${c.m} points.`, (c) => `The winning run reaches ${inWords(c.n)}. ${c.l} could not get closer than ${c.m}.`],
        lede: [(c) => `It has become a habit, and nobody in the league seems to know how to break it.`, (c) => `Same story, new victim.`, (c) => `At this point the rest of the league is not chasing ${c.w} so much as watching them.`],
        body: [(c) => `That is ${inWords(c.n)} wins in a row for ${c.w}.`, (c) => `${c.w} have now won ${inWords(c.n)} straight.`],
    },
    skid: {
        heads: [(c) => [`${c.L} lose again,`, `make it ${inWords(c.n)}`], (c) => [`No way out`, `for ${c.L}`], (c) => [`${c.L} still falling,`, `${c.W} collect`], (c) => ['When will it end', `for ${c.L}?`]],
        deck: [(c) => `${cap(inWords(c.n))} defeats in a row now, the latest by ${c.m} points to ${c.w}.`],
        lede: [(c) => `The calendar turned another page and ${c.l} are still looking for a way out.`, (c) => `Losing can become a routine too. ${c.l} have been practicing.`],
        body: [(c) => `${c.l} have lost ${inWords(c.n)} in a row.`, (c) => `The losing run for ${c.l} stands at ${inWords(c.n)}.`],
    },
    firstWin: {
        heads: [(c) => ['At last:', `${c.W} win one`], (c) => [`${c.W} are off`, 'the mark'], (c) => ['Break out the', `cake for ${c.W}`]],
        deck: [(c) => `After ${inWords(c.n)} defeats to open the season, ${c.w} finally have something to put in the win column.`],
        lede: [(c) => `It took until Week ${c.week}, but the zero is gone.`, (c) => `Somewhere in ${poss(c.w)} building a very dusty bottle has been opened.`],
        body: [(c) => `It is the first win of the season for ${c.w}, after ${inWords(c.n)} defeats.`],
    },
    unbeaten: {
        heads: [(c) => [`${c.L} beaten`, 'for the first time'], (c) => ['Perfect no more:', `${c.L} go down`]],
        deck: [(c) => `${c.l} had started ${c.n}-0. ${c.w} put the first mark in the other column.`],
        lede: [(c) => `Perfection lasted ${inWords(c.n)} weeks.`, (c) => `The last unblemished record in the league now has a blemish.`],
        body: [(c) => `It is the first defeat of the season for ${c.l}, who had opened with ${inWords(c.n)} wins.`],
    },
    h2hEnd: {
        heads: [(c) => [`${c.W} finally`, `beat ${c.L}`], (c) => ['The curse breaks:', `${c.W} get ${c.L}`], (c) => ['Payback', `for ${c.W}`]],
        deck: [(c) => `${c.w} had lost ${inWords(c.n)} straight meetings with ${c.l}. Not this one.`],
        lede: [(c) => `Some opponents get into your head. ${c.l} had been living in ${poss(c.w)} for ${inWords(c.n)} meetings, rent free.`, (c) => `The bad dream had a name, and for ${inWords(c.n)} meetings it was ${c.l}.`],
        body: [(c) => `${c.w} had lost the previous ${inWords(c.n)} meetings with ${c.l}.`],
    },
    h2hOwn: {
        heads: [(c) => [`${c.W} own`, `${c.L}`], (c) => [`${c.L} fall`, `to ${c.W}, again`], (c) => ['Same pair,', `same ending`]],
        deck: [(c) => `That is ${inWords(c.n)} meetings in a row that have gone ${poss(c.w)} way.`],
        lede: [(c) => `${c.l} have tried everything against ${c.w} except winning.`, (c) => `A rivalry needs two sides. For ${inWords(c.n)} meetings now, this one has had one.`],
        body: [(c) => `${c.w} have won the last ${inWords(c.n)} meetings between the two.`],
    },
    monster: {
        heads: [(c) => [`${c.last}: ${c.pb}`, `points, one man`], (c) => [`The ${c.last}`, 'show'], (c) => [`${c.last} carries`, `${c.W} home`], (c) => ['Nobody could', `stop ${c.last}`], (c) => [`${c.last} explodes,`, `${c.W} win`]],
        deck: [(c) => `${c.p} alone put up ${c.pp} of ${poss(c.w)} ${c.sw} points: ${c.stat}.`, (c) => `${cap(c.stat)}: ${c.p} finished on ${c.pp} and ${c.l} never found an answer.`],
        lede: [(c) => `Football is a team game, except on the days when ${c.p} decides otherwise.`, (c) => `Everyone in the building knew where the ball was going. It went to ${c.p} anyway.`, (c) => `Start with ${c.p}, because everything did.`],
        body: [(c) => `${c.p} scored ${c.pp} for ${c.w}: ${c.stat}.`],
    },
    wasted: {
        heads: [(c) => [`${c.last} does it all,`, `${c.L} still lose`], (c) => [`${c.pb} points`, 'for nothing'], (c) => ['A masterpiece', `${c.L} threw away`]],
        deck: [(c) => `${c.p} gave ${c.l} ${c.pp} points. The rest of the lineup gave them a ${c.m}-point defeat.`],
        lede: [(c) => `Spare a thought for ${c.p}, who did everything a player can do and still walked off a loser.`, (c) => `One man cannot win it alone. ${c.p} came as close as anyone has.`],
        body: [(c) => `${c.p} scored ${c.pp} for ${c.l} and it was not enough.`],
    },
    bench: {
        heads: [(c) => [`${c.L} left`, 'the win on the bench'], (c) => ['Wrong nine?', `${c.L} had the points`], (c) => ['The answer was', 'sitting down'], (c) => [`${c.L} beaten`, `by ${c.L}`]],
        deck: [(c) => `The right lineup would have scored ${c.opt} and beaten ${c.w}. The one ${c.l} picked did not.`],
        lede: [(c) => `The points were there. They were wearing the right shirt and sitting in the wrong place.`, (c) => `${c.l} did not lose this one on the field. They lost it when the lineup was handed in.`],
        body: [(c) => `${c.l} left ${c.left} points on the bench; their best lineup, worth ${c.opt}, would have won.`],
    },
    unlucky: {
        heads: [(c) => ['Second best in the', `league, and beaten`], (c) => [`${c.L} score plenty,`, 'go home empty'], (c) => ['Right score,', 'wrong opponent']],
        deck: [(c) => `${poss(c.l)} ${c.sl} would have beaten either team in the other game. The schedule gave them ${c.w}.`],
        lede: [(c) => `There is losing, and there is losing with the second-best score of the week.`, (c) => `Any other opponent would have done. ${c.l} got ${c.w}.`],
        body: [(c) => `${poss(c.l)} ${c.sl} was the second-best score of the week, and worth nothing.`],
    },
    lucky: {
        heads: [(c) => [`${c.W} win ugly.`, 'It still counts'], (c) => [`A small score,`, `a big win`], (c) => [`${c.W} got away`, `with one`]],
        deck: [(c) => `${c.sw} would have lost to both teams in the other game. Against ${c.l} it was enough.`],
        lede: [(c) => `Nobody asks how, they only ask how many. That suits ${c.w} just fine.`, (c) => `The standings do not have a column for style.`],
        body: [(c) => `${c.w} won with ${c.sw}, a score that would have lost the other game.`],
    },
    revenge: {
        heads: [(c) => [`${c.last} comes back`, `to haunt ${c.L}`], (c) => ['Remember me?', `${c.last} does ${c.L} in`], (c) => [`${c.L} let him go.`, `He let them have it`]],
        deck: [(c) => `${c.p} was on ${poss(c.l)} roster as recently as Week ${c.until}. This week he scored ${c.pp} against them.`],
        lede: [(c) => `Teams should be careful whom they let out of the door. ${c.l} let out ${c.p}.`, (c) => `Ask ${c.l} about ${c.p}. Actually, do not.`],
        body: [(c) => `${c.p}, on ${poss(c.l)} roster until Week ${c.until}, scored ${c.pp} against them.`],
    },
    first: {
        heads: [(c) => [`${c.W} go`, 'to the top'], (c) => ['New leaders:', `${c.W} on top`], (c) => [`There is a new`, `name in first`]],
        deck: [(c) => `The win over ${c.l} makes ${c.w} the leaders of the league at ${c.rec}.`],
        lede: [(c) => `Turn to the standings and look at the first line. It has changed.`, (c) => `The view from first place now belongs to ${c.w}.`],
        body: [(c) => `${c.w} move into first place at ${c.rec}.`],
    },
    clinch: {
        heads: [(c) => ['Top seed', `for ${c.W}`], (c) => [`${c.W} lock up`, 'first place'], (c) => ['Nobody can', `catch ${c.W}`]],
        deck: [(c) => `At ${c.rec}, ${c.w} can no longer be overtaken and will be the No. 1 seed in the playoffs.`],
        lede: [(c) => `The race for first place is over, with ${c.left ? `${s(c.left, 'week')} to spare` : 'the last whistle of the regular season'}.`],
        body: [(c) => `${c.w} have clinched the No. 1 seed at ${c.rec}.`],
    },
    kicking: {
        heads: [(c) => ['Won with the foot', `and the defense`], (c) => [`The quiet men`, `win it for ${c.W}`], (c) => ['Defense and kicking', `beat ${c.L}`]],
        deck: [(c) => `${c.k} and the ${c.d} combined for ${c.kd} points, more than the final margin of ${c.m}.`],
        lede: [(c) => `Nobody buys the shirt of a kicker. ${c.w} might have to start.`, (c) => `The glamour positions had the weekend off, and ${c.w} won it at the bottom of the lineup card.`],
        body: [(c) => `${c.k} and the ${c.d} gave ${c.w} ${c.kd} points between them, more than the margin.`],
    },
    upset: {
        heads: [(c) => ['Upset:', `${c.W} topple ${c.L}`], (c) => [`${c.W} rip up`, 'the script'], (c) => ['Nobody saw it', `coming. ${c.W} did`], (c) => [`${c.L} humbled`, `by ${c.W}`]],
        deck: [(c) => `${c.w} came in at ${c.recW}, ${c.l} at ${c.recL}. The records stayed in the locker room.`],
        lede: [(c) => `On paper it was not a fair fight. Somebody forgot to show ${c.w} the paper.`, (c) => `The standings said one thing all week. The scoreboard, as usual, had the last word.`],
        body: [(c) => `${c.w} came in at ${c.recW} and beat a ${c.recL} team.`],
    },
    pickup: {
        heads: [(c) => [`Signed this week,`, `${c.last} wins it`], (c) => [`${c.last} arrives,`, `${c.W} win`], (c) => ['Off the wire', `and into the lineup`]],
        deck: [(c) => `${c.p} was not on the roster seven days ago. He scored ${c.pp} in his first start for ${c.w}.`],
        lede: [(c) => `He barely had time to learn the names in the locker room.`, (c) => `The best business of the week was done on a Wednesday.`],
        body: [(c) => `${c.p}, signed this week, scored ${c.pp} in his first start for ${c.w}.`],
    },
    rivalry: {
        heads: [(c) => ['Rivalry Week', `goes to ${c.W}`], (c) => [`Bragging rights:`, `${c.W}`], (c) => [`${c.W} take the one`, 'that matters']],
        deck: [(c) => `The one game a year nobody forgets ends with ${c.w} ahead of ${c.l} by ${c.m}.`],
        lede: [(c) => `The rivalry uniforms come out once a year, and only one set goes back in the closet with a smile.`, (c) => `Twelve months is a long time to hear about it. ${c.l} are about to find out how long.`],
        body: [(c) => `Rivalry Week bragging rights belong to ${c.w}, who beat ${c.l} by ${c.m}.`],
    },
    plain: {
        heads: [(c) => [`${c.W} get past`, `${c.L}`], (c) => [`${c.W} take care`, 'of business'], (c) => [`${c.L} have`, 'no answer'], (c) => [`${c.W} do`, 'what they had to'], (c) => [`${c.W} pull away`, `from ${c.L}`], (c) => ['Good enough', `for ${c.W}`]],
        deck: [(c) => `${c.w} win by ${c.m}, with ${c.p} leading the way on ${c.pp} points.`, (c) => `A ${c.m}-point win that ${c.w} controlled more than they enjoyed.`],
        lede: [(c) => `No fireworks, no drama, one more win.`, (c) => `It was not one for the museum, but ${c.w} will take it.`, (c) => `${c.l} stayed in it for a while. Then ${c.w} did the sensible things, one after another.`],
        body: [(c) => `${c.w} beat ${c.l} by ${c.m}.`, (c) => `The margin between ${c.w} and ${c.l} was ${c.m}.`],
    },
};

/* ── Il resto del pezzo ───────────────────────────────────────── */

export const SCORE_LINES = [
    (c) => `The final was ${c.sw} to ${c.sl}.`,
    (c) => `${c.w} beat ${c.l} ${c.sw} to ${c.sl}, a margin of ${c.m}.`,
    (c) => `It ended ${c.sw} to ${c.sl} for ${c.w}.`,
    (c) => `When the counting stopped it read ${c.w} ${c.sw}, ${c.l} ${c.sl}.`,
    (c) => `Final score: ${c.w} ${c.sw}, ${c.l} ${c.sl}.`,
];
/** Il migliore dei vincitori. c: { p, pp, stat, rank } */
export const TOP_LINES = [
    (c) => `${c.p} led the way with ${c.pp} points (${c.stat}).`,
    (c) => `The damage was done mostly by ${c.p}: ${c.stat}, good for ${c.pp}.`,
    (c) => `${c.p} set the tone, finishing on ${c.pp} (${c.stat}).`,
    (c) => `Nobody on the winning side did more than ${c.p}, who had ${c.stat} and ${c.pp} points.`,
    (c) => `At the center of it was ${c.p}: ${c.stat}, ${c.pp} points in all.`,
];
/** Il secondo. c: { p, pp } */
export const SECOND_LINES = [
    (c) => `${c.p} added ${c.pp}.`, (c) => `Behind him came ${c.p} with ${c.pp}.`, (c) => `${c.p} was not far behind on ${c.pp}.`, (c) => `He had help from ${c.p}, who chipped in ${c.pp}.`,
];
/** Il migliore degli sconfitti */
export const LOSER_TOP_LINES = [
    (c) => `For ${c.l} the best of it was ${c.p}, with ${c.pp}.`, (c) => `${c.p} gave ${c.l} ${c.pp} and little company.`,
    (c) => `${c.l} got ${c.pp} from ${c.p}, and will wonder about the rest.`, (c) => `On the other side only ${c.p} (${c.pp}) could sleep well.`,
];
/** Chi è mancato. c: { p, pp, avg, t } */
export const FLOP_LINES = [
    (c) => `The hole in ${poss(c.t)} card had a name: ${c.p}, held to ${c.pp} against a season average of ${c.avg}.`,
    (c) => `${c.p} went missing. He averages ${c.avg}; this week ${c.t} got ${c.pp}.`,
    (c) => `${c.t} were counting on ${c.p} for something near his usual ${c.avg}. They received ${c.pp}.`,
    (c) => `Search parties are still out for ${c.p}, who scored ${c.pp} for ${c.t} (season average: ${c.avg}).`,
    (c) => `It did not help ${c.t} that ${c.p}, good for ${c.avg} a week, stopped at ${c.pp}.`,
];
/** Titolare in bye, o senza partita. c: { p, t } */
export const BYE_LINES = [
    (c) => `${c.t} also started ${c.p}, whose team had the week off. It is the kind of detail that ends up framed on a wall.`,
    (c) => `One line of ${poss(c.t)} card read ${c.p}, zero: he was on his bye.`,
];
/** Quanti punti dove. c: { slot, d, a, b } */
export const SLOT_LINES = [
    (c) => `The widest gap was at ${c.slot}, where ${c.a} outscored ${c.b} by ${c.d}.`,
    (c) => `The game tilted at ${c.slot}: ${c.a} over ${c.b}, a swing of ${c.d}.`,
    (c) => `If you want the turning point, look at ${c.slot}. ${c.a} beat ${c.b} there by ${c.d}.`,
];
/** Precedenti. c: { w, l, a, b, sa, sb } — bilancio di regular season, partita compresa */
export const SERIES_LINES = [
    (c) => (c.tied ? `The regular-season series between the two is now level at ${c.a}-${c.b}.` : `The all-time regular-season series now reads ${c.a}-${c.b} for ${c.lead}.`),
    (c) => (c.tied ? `All time, the two are dead even: ${c.a} wins each.` : `${c.lead} lead the all-time regular-season series ${c.a}-${c.b}.`),
    (c) => (c.tied ? `After all these years, ${c.w} and ${c.l} stand at ${c.a}-${c.b}.` : `Since 2019 ${c.lead} have won ${c.a} of the ${c.a + c.b} regular-season meetings.`),
];
/** Classifica dopo la partita. c: { w, rec, pos, l, recl, gap } */
export const TABLE_LINES = [
    (c) => `${c.w} are ${c.rec} and ${c.pos}; ${c.l} fall to ${c.recl}.`,
    (c) => `The win leaves ${c.w} ${c.pos} at ${c.rec}. ${c.l} are ${c.recl}.`,
    (c) => `In the standings that means ${c.rec} for ${c.w}, ${c.recl} for ${c.l}.`,
];
/** Si guarda avanti. c: { w, next, l, lnext } */
export const NEXT_LINES = [
    (c) => `Next up for ${c.w}: ${c.next}. ${c.l} get ${c.lnext}.`,
    (c) => `${c.w} see ${c.next} next week, ${c.l} see ${c.lnext}.`,
    (c) => `There is little time to dwell on it. ${c.w} have ${c.next} coming, ${c.l} have ${c.lnext}.`,
];
export const LAST_LINES = ['The season ends here. The arguments do not.', 'The lockers are empty now. See you at the draft.', 'That is the last word on this season.'];

/* ── Conferenza stampa: gli allenatori della lega ─────────────── */
/** c: { me, them, m, p, n } */
export const QUOTES = {
    close: [
        (c) => `I have aged ten years. Ask me about it when I can feel my hands again.`,
        (c) => `People say luck. I say ${c.m} points, and they all count.`,
        (c) => `I stopped looking at the score around the fourth quarter. Somebody had to wake me up and tell me.`,
        (c) => `You win some of these and you lose some. We prefer this version.`,
        (c) => `Beautiful? No. Do I care? Also no.`,
    ],
    rout: [
        (c) => `We talked all week about starting fast. Nobody said anything about stopping.`,
        (c) => `I would like to thank ${c.them} for coming. I hope the drive home was pleasant.`,
        (c) => `I actually checked whether there was a rule against it. There is not.`,
        (c) => `When ${c.p} plays like that my job is to stand there and look like I planned it.`,
        (c) => `Keep the tape. It might be worth something one day.`,
    ],
    streak: [
        (c) => `Streak? What streak? We do not talk about it. And now you have made me talk about it.`,
        (c) => `Everybody has a plan for us until about two in the afternoon.`,
        (c) => `We are not better than everybody else. We have just beaten everybody else.`,
        (c) => `I have worn the same socks since this started. I will not be taking further questions.`,
    ],
    beaten: [
        (c) => `I looked at the lineup, I looked at the score, and then I looked for another job. Joking. Mostly.`,
        (c) => `We were one player short. Unfortunately it was a different player every ten minutes.`,
        (c) => `Give ${c.them} credit. Not too much, we play them again.`,
        (c) => `There are positives. Give me until Thursday and I will find one.`,
        (c) => `I am not going to blame anybody. You can read the box score yourselves.`,
    ],
    benched: [
        (c) => `Yes, I know what was on my bench. My family called to tell me. Twice.`,
        (c) => `The lineup looked perfect on Saturday night. It is a pity we played on Sunday.`,
        (c) => `Everyone is a genius on Tuesday. I have to pick them on Sunday.`,
    ],
    plain: [
        (c) => `Nobody hangs a banner for a win like this. Nobody gives it back either.`,
        (c) => `We did the simple things. The trouble is that the simple things are difficult.`,
        (c) => `Tell ${c.them} we said hello. We will be here all season.`,
        (c) => `Good win, bad coffee. Next question.`,
        (c) => `I enjoyed about an hour of it, which for a coach is a holiday.`,
        (c) => `${c.p} was terrific. Please do not print that, his agent can read.`,
    ],
    playoff: [
        (c) => `We have one game left. I plan on sleeping after it.`,
        (c) => `Nobody remembers who won the semifinal. So we had better win the next one.`,
        (c) => `Tomorrow we prepare. Tonight somebody is going to have to pull me off a table.`,
    ],
    title: [
        (c) => `They told us in September we had overpaid for half this roster. I kept the clipping. It is going in the trophy case.`,
        (c) => `Look at it. No, do not touch it. Just look at it.`,
        (c) => `Every bad week, every bye, every Sunday I swore I was done with this. I take it all back.`,
        (c) => `I had prepared a speech in case we lost. It was a very good speech. I am happy to throw it away.`,
    ],
};
export const QUOTE_HEADS = {
    win: [(t) => [`${poss(t)} coach`, 'in good humor'], (t) => ['Press room', `${t} speak first`], (t) => [`${poss(t)} coach`, 'has a word'], (t) => ['Overheard', `${t} after the win`], (t) => ['Postgame', `the winning side`]],
    loss: [(t) => ['Postgame', `the losing side`], (t) => [`${poss(t)} coach`, 'takes the blame'], (t) => ['Press room', `${t} explain themselves`]],
};

/* ── La colonna di destra ─────────────────────────────────────── */
/** Arrivi e partenze. c: { t, add, drop } (liste già scritte) */
export const MOVE_BOTH = [(c) => `${c.t} signed ${c.add} and let go of ${c.drop}.`, (c) => `In at ${c.t}: ${c.add}. Out: ${c.drop}.`, (c) => `${c.t} were busy, bringing in ${c.add} and releasing ${c.drop}.`];
export const MOVE_ADD = [(c) => `${c.t} added ${c.add}.`, (c) => `New at ${c.t}: ${c.add}.`];
export const MOVE_DROP = [(c) => `${c.t} parted ways with ${c.drop}.`, (c) => `Leaving ${c.t}: ${c.drop}.`];
export const NO_MOVES = ['Not one signing all week. The phones at the league office have been checked and they do work.', 'All four front offices stayed quiet. Either everyone is satisfied or everyone is asleep.', 'The wire was silent: no team touched its roster.'];

/* Lettere: firmate da tifosi inventati, su fatti veri */
export const LETTERS = {
    bench: [(c) => [`I have had season tickets since 2019 and I could have told them to start ${c.p}. My dog could have told them.`, 'Section 104'], (c) => [`${c.pp} points from ${c.p}, on the bench. I would like a refund, and an explanation, in that order.`, 'Still angry, row F']],
    flop: [(c) => [`Regarding ${c.p}: I left ${poss(c.t)} game to buy a sandwich and missed nothing.`, 'Hungry and disappointed'], (c) => [`My son asked for a ${c.last} shirt for his birthday. After this week he is getting a book.`, 'A concerned parent']],
    win: [(c) => [`I would like it on the record that I believed in ${c.t} all along. Please ignore my last four letters.`, 'Loyal again'], (c) => [`I watched the whole ${c.t} game standing up because I was winning when I stood up. My knees are finished. Worth it.`, 'Superstitious, upper deck']],
    loss: [(c) => [`Is it too late in the season to support somebody else? I am asking for a friend who owns a ${c.t} scarf.`, 'Name withheld by request'], (c) => [`${poss(c.t)} loss ruined a very good lasagna. I hold the coach responsible.`, 'Sunday cook']],
    paper: [(c) => [`Your paper picked ${c.t} last week. I followed your advice. We are no longer friends.`, 'Former subscriber']],
};
/* Annunci: battute sui fatti della settimana */
export const ADS = {
    flop: [(c) => `<b>FOR SALE.</b> One ${c.pos}, answers to ${c.last}. Averages ${c.avg}, delivered ${c.pp}. Will consider swaps. Ask for ${c.t}.`, (c) => `<b>LOST.</b> ${c.p}, last seen before kickoff. If found, return to ${c.t}.`],
    left: [(c) => `<b>FOUND.</b> ${c.left} points on ${poss(c.t)} bench. Owner may collect them, but too late.`, (c) => `<b>STORAGE.</b> ${c.t} have ${c.left} unused points and nowhere to put them. Offers welcome.`],
    skid: [(c) => `<b>WANTED.</b> A win, any size, any condition. Contact ${c.t}, evenings.`, (c) => `<b>HELP WANTED.</b> Fortune teller, no experience needed. Must like ${c.t}.`],
    top: [(c) => `<b>PIANO MOVER.</b> Carries anything, carried ${c.t} for ${c.pp} points on Sunday. ${c.p}, references available.`],
    kick: [(c) => `<b>SHOE REPAIR.</b> Kicking boots, any model. ${c.p} was in on Monday after ${c.pp} points.`],
    filler: ['<b>LESSONS.</b> Learn to read a waiver wire in ten minutes. First lesson free, second lesson regret.', '<b>FOR RENT.</b> Quiet room, ideal for watching close games alone. Soft walls.', '<b>NOTICE.</b> The person who took the league office stapler is known to us.', '<b>PERSONAL.</b> To whoever offered me two kickers for a receiver: no.', '<b>FOR SALE.</b> Lucky hat. Lost its powers around Week 3. Best offer.', '<b>SERVICES.</b> Excuses written to order, one paragraph or full page. Ask for the Sunday rate.', '<b>LOST.</b> One sense of perspective, somewhere between the early games and the late ones.'],
};

/** La striscia alta. c: { … } */
export const PICK_LINES = [
    (c) => `Our desk takes <b>${c.f}</b> over ${c.u}${c.at}, something like ${c.a}-${c.b}.`,
    (c) => `${c.f} should have enough for ${c.u}${c.at}. The Weekly says <b>${c.f}, ${c.a}-${c.b}</b>.`,
    (c) => `<b>${c.f}</b>, because the numbers say so: ${c.a}-${c.b} against ${c.u}${c.at}.`,
    (c) => `It will be tighter than the standings suggest${c.at}, but the pick is <b>${c.f}</b> over ${c.u}, ${c.a}-${c.b}.`,
];
export const CORRECTIONS = [
    (c) => `Last week this newspaper told its readers that ${c.f} would beat ${c.u}. ${c.u} disagreed, by ${c.m}. We regret the error.`,
    (c) => `A prediction on last week's front page described ${c.f} as the likely winners over ${c.u}. They lost by ${c.m}. The desk has been spoken to.`,
];
export const VINDICATIONS = [(c) => `We picked both games correctly last week. We mention it only because nobody else has.`, (c) => `Two picks last week, two winners. Readers may send flowers.`];

/** Le orecchie della testata */
export const EARS = [
    ['All the points', 'that are fit to print'], ['Printed on Monday,', 'argued about until Sunday'], ['Four teams,', 'one trophy'], ['Read by winners,', 'blamed by losers'], ['No refunds', 'on bad lineups'], ['Independent since 2019,', 'impartial since never'], ['Set your lineup', 'before you read this'],
];
export const PRICES = ['Two waiver claims', 'One backup kicker', 'Three points per copy', 'Free to the champions', 'One future excuse', 'Half a bye week'];
export const BYLINES = ['the Weekly Desk', 'our Sunday correspondent', 'the Night Editor', 'our man in the press box', 'the Statistics Desk'];

/* ───────────────────────────────────────────────────────────────
   PAGINA ANALISI PARTITA — recapArticle() in matchup-analysis.js.

   Banche dedicate e IN INGLESE, come tutto quello che il sito mostra.
   Restano separate da quelle del Magazine perché la stessa partita non deve
   leggersi identica aperta in Analisi e in Magazine.
   ─────────────────────────────────────────────────────────────── */

/** Margine risicato. {margin}, {loser} */
export const AN_MARGIN_THRILLER = [
    `Just {margin} points in it: the kind of weekend you follow with one eye on the scoreboard until the last Monday-night snap.`,
    `{margin} points between joy and despair — a game that wore out sofas, fingernails and friendships.`,
    `A {margin}-point margin is nothing, and this time it caught {loser} right on the finish line.`,
    `Decided by a bare {margin} points: one of those games you retell for years, assuming the heart holds up.`,
    `The final board says {margin} points, and says nothing about the ten times {loser} thought it was won.`,
    `A coin left spinning for three days, landing the right way up: {margin} points, and it was over only when it was truly over.`,
];

/** Margine larghissimo. {margin}, {loser} */
export const AN_MARGIN_BLOWOUT = [
    `{margin} points of margin: not a game, a statement.`,
    `A {margin}-point gap turned the weekend into a formality, and {loser} into a spectator.`,
    `Never a contest: {margin} points is the distance between a plan that worked and one that never started.`,
    `{loser} was out of it by Sunday afternoon — {margin} points is a verdict, not a scoreline.`,
    `The kind of {margin}-point afternoon that gets filed away quickly by whoever lost it.`,
];

/** Margine normale. {margin}, {loser} */
export const AN_MARGIN_NORMAL = [
    `A solid {margin}-point win: no fireworks, just a job seen through from start to finish.`,
    `{margin} points is a comfortable distance — enough to control the weekend without ever sweating it.`,
    `Won by {margin}: the lead was built early and never really threatened.`,
    `{margin} points of daylight, and {loser} never found the run it needed.`,
    `Not a thriller and not a rout: {margin} points, decided by the better lineup.`,
];

/** Il protagonista. {top}, {pts}, {stat} */
export const AN_TOP_PHRASES = [
    `{top} carried it: {pts} points, {stat}.`,
    `The afternoon belonged to {top} — {pts} points and the feeling the field was his: {stat}.`,
    `{pts} points from {top}, and the box score explains why: {stat}.`,
    `{top} was the difference: {stat}, for {pts} points.`,
    `Everything ran through {top}: {stat}, {pts} points on the board.`,
];

/** c: { nW, nL } — playoff */
export const AN_STAKES_PLAYOFF = [
    (c) => `A Super Bowl place was on the line: ${c.nW} punches the ticket, ${c.nL}'s season ends here.`,
    (c) => `Win or go home: ${c.nW} moves on to the final, ${c.nL} packs up.`,
    (c) => `The winner went to the Super Bowl, the loser went home — ${c.nW} picked the right door.`,
    (c) => `Only one team could keep dreaming about the title: ${c.nW}, while ${c.nL} starts taking stock.`,
    (c) => `Semifinals take no prisoners: ${c.nW} survives and advances, ${c.nL} watches the final from the couch.`,
    (c) => `${c.nW} handles the pressure of a one-off and reaches the final; ${c.nL} is left with the regrets.`,
];

/** c: { nW, year } — Super Bowl */
export const AN_STAKES_SB = [
    (c) => `This was the last game of the year, and ${c.nW} takes the ${c.year} title.`,
    (c) => `The Super Bowl, and it goes to ${c.nW}: the ${c.year} season closes with their name on it.`,
    (c) => `Champions of ${c.year}: ${c.nW} wins the one that counts.`,
    (c) => `Everything came down to this, and ${c.nW} took it — the ${c.year} crown is theirs.`,
    (c) => `A season of ${c.year} settled in a single weekend: ${c.nW} lifts the trophy.`,
];

/** c: { nW, w, l } — precedenti stagionali */
export const AN_SERIES_LINES = [
    (c) => `In the season series it is now ${c.w}-${c.l} for ${c.nW}.`,
    (c) => `${c.nW} keeps the upper hand in the head-to-head: ${c.w}-${c.l} on the year.`,
    (c) => `That makes the season series ${c.w}-${c.l} — this matchup has an owner.`,
    (c) => `Another one in the same direction: ${c.w}-${c.l} for ${c.nW} across the season.`,
    (c) => `The rivalry keeps leaning one way: ${c.w}-${c.l} in favour of ${c.nW}.`,
];

/** c: { loser, name, pts, avg, extra } — il flop dello sconfitto */
export const AN_FLOP_WRAP = [
    (c) => `${c.loser} paid for ${c.name}'s afternoon: ${c.pts} points against a ${c.avg} average${c.extra}`,
    (c) => `Nothing came from ${c.name}, and ${c.loser} felt it: ${c.pts} points where ${c.avg} was the norm${c.extra}`,
    (c) => `The hole was ${c.name}: ${c.pts} points instead of the usual ${c.avg}, and ${c.loser} never covered it${c.extra}`,
    (c) => `${c.name} went missing — ${c.pts} points against ${c.avg} on the season — and ${c.loser} had no answer${c.extra}`,
    (c) => `When your ${c.avg}-a-week player brings ${c.pts}, the road gets steep: ask ${c.loser} and ${c.name}${c.extra}`,
];

/** c: { names, verb, nW } — chi è in fiducia */
export const AN_HOT_STREAK_LINES = [
    (c) => `Among the winners there are players running hot: ${c.names} added depth to ${c.nW}'s total.`,
    (c) => `${c.names} are travelling well above their own standard, and ${c.nW} is cashing it in.`,
    (c) => `Beyond the headline act, ${c.names} kept ${c.nW}'s afternoon comfortable.`,
    (c) => `${c.nW} also got change from ${c.names}, both above their season pace.`,
];

/** c: { facts, bits } — commento breve su un giocatore */
export const AN_COMMENT_WRAP = [
    (c) => `${c.facts}${c.bits ? `: ${c.bits}` : ''}.`,
    (c) => `Closes on ${c.facts}${c.bits ? `: ${c.bits}` : ''}.`,
    (c) => `${c.facts} on the board${c.bits ? ` — ${c.bits}` : ''}.`,
    (c) => `The box score reads ${c.facts}${c.bits ? `: ${c.bits}` : ''}.`,
    (c) => `Brings ${c.facts}${c.bits ? `, ${c.bits}` : ''}.`,
];

/** c: { pts, avg, statTail } — giornata storta */
export const AN_NOTE_BAD = [
    (c) => `A day to forget: ${c.pts} points against a season average of ${c.avg}.${c.statTail}`,
    (c) => `Nothing worked: ${c.pts} points, with the usual ${c.avg} nowhere in sight.${c.statTail}`,
    (c) => `Far more was expected: ${c.pts} points against an average of ${c.avg}.${c.statTail}`,
    (c) => `Stuck on ${c.pts} points, less than half his usual pace (${c.avg}).${c.statTail}`,
    (c) => `The line says ${c.pts} points: for someone who runs at ${c.avg}, an accident.${c.statTail}`,
    (c) => `One of those weekends when nothing lands: ${c.pts} points against the usual ${c.avg}.${c.statTail}`,
];

/* ───────────────────────────────────────────────────────────────
   EDIZIONE POST-DRAFT
   ─────────────────────────────────────────────────────────────── */

export const DRAFT_LEDES = ['The board is empty and the rosters are full.', 'The clock has stopped, the phones are quiet, and nobody has lost a game yet.', 'It is the one day of the year when all four teams are certain they will win.', 'The last name has been read out.'];

/** c: { team, letter, grade, best, rival } — il GM della pagella migliore */
export const DRAFT_GM_QUOTES = [
    (c) => `We had ${c.best} circled in red since July. If ${c.rival} only noticed when we called the name, that is hardly our fault.`,
    (c) => `A grade of ${c.letter}? We accept it with humility. Then you look at the other rosters and humility becomes difficult.`,
    (c) => `We do not draft for compliments in September. That said, please keep them coming.`,
    (c) => `Somebody laughed at one of our picks. Good. I run on that.`,
    (c) => `Everyone had the same board, the same clock and the same information. I will leave it there.`,
    (c) => `When ${c.best} was still there on our turn I asked for confirmation three times. Then I called it before anybody woke up.`,
    (c) => `If I had to do this draft again I would do it all the same. Including the pick you people in the press did not like.`,
];

/** c: { team, letter, grade, rival } — il GM dell'ultima pagella si difende */
export const DRAFT_GM_DEFENSE_QUOTES = [
    (c) => `I read the grades. I smiled, and I went back to work. We play on Sundays, not on a spreadsheet.`,
    (c) => `Write that number down, so that in January you have something embarrassing to read.`,
    (c) => `We got the players we wanted. If the algorithm does not love them, that is between the algorithm and its conscience.`,
    (c) => `The team that wins the draft and the team that wins the league are never the same. That is not an excuse, it is a hobby.`,
    (c) => `They say we are already finished. Perfect. It is much more relaxing to play that way.`,
    (c) => `${c.rival} can celebrate. My roster has not played a single minute yet and is therefore undefeated.`,
];

/** c: { player, pos, pick, round, pct, team } — il colpo del draft */
export const DRAFT_STEAL_LINES = [
    (c) => `The heist of the night was ${c.player} at No. ${c.pick}. The model gave him a ${c.pct}% chance of lasting until ${poss(c.team)} next turn.`,
    (c) => `If the rest of the league could have one pick back, it would be No. ${c.pick}: ${c.team} got ${c.player}, who had a ${c.pct}% chance of still being there a round later.`,
    (c) => `At No. ${c.pick} ${c.team} called ${c.player} and round ${c.round} turned into a chase. He would have survived to their next pick in ${c.pct}% of simulations.`,
];

/** c: { player, pick, alt, altPos, team } — la scelta che si poteva rimandare */
export const DRAFT_REACH_LINES = [
    (c) => `The one to regret may be No. ${c.pick}: ${c.team} took ${c.player} with ${c.alt} (${c.altPos}) still on the board and projected for more.`,
    (c) => `Not everything went to plan. At No. ${c.pick} ${c.team} preferred ${c.player} to ${c.alt}, and the board says there was better available.`,
    (c) => `Every draft has a pick made too soon. This time it was ${c.player} to ${c.team} at No. ${c.pick}, while ${c.alt} waited for anyone who wanted him.`,
];

export const DRAFT_CLOSERS = ['The rest is up to the season, the only judge nobody can appeal.', 'Grades are given in September and trophies in January.', 'For now it is all paper. Handsome paper, though.', 'From here on only real points count.'];
