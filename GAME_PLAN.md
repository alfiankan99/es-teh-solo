# Es Teh Solo: game plan

Status: **playable** in `game.html` (29 December 2026). It replaces the flood game. Older versions are in `backup/`.

## The game
You start on Monday 1 March 2027 with Rp5,000,000. Rent a place in Cengkareng, buy a small es teh franchise booth, and grow to many booths. All game text is Indonesian.

- **Clock:** 1 hour = 1 hour, 1 minute or 1 second, plus pause and "Lewati malam". The rules run in steps of 30 game seconds, so the speed does not change the result. Time stops when the page is closed. The game is saved in the browser every game hour.
- **Places:** 18 real places (`spots.json`, positions from OpenStreetMap). Each has its own rent, busy hours, weekend, price sense and flood risk.
- **Buyers:** place × hour × weekend × heat × rain × price × rating × promotion × booth size, with chance on top. People leave when the queue is long or the stock is empty, and that lowers the rating.
- **Serving time:** a cup takes 3 minutes alone in a small booth, less with an employee, a bigger booth, or bought equipment (cup rack, large tap, automatic sealer). Every buyer has their own patience. They leave when the line is too long or the wait is over, and the rating drops. The money changes at the moment the cup is handed over.
- **Open or closed:** "Tutup toko" closes a shop until "Buka toko". The automatic door (Rp1,000,000 a booth) keeps chosen hours and closes while something is sold out.
- **Stock:** tea, sugar, ice and cups from three suppliers with their own price, quality and delivery time. Ice melts, so it can be brought in parts at chosen hours. A daily order can be set.
- **Tools:** sealer, tea dispenser and ice box wear out and break. Repair is cheap, new lasts longer.
- **Promotion:** three kinds with a chance result that fades over days.
- **Booths:** small, medium, dine-in. One employee per booth. Every booth the player does not run needs one.
- **Weather** (`weather.ts`): seasons, afternoon rain, heat. **Flood** (`model.ts`): calculated rivers and streets. Low places close above 10 cm.
- **Money trouble:** one loan of Rp1,000,000 at a time (Rp1,100,000 back, 20% of sales). Stuck again before it is paid back means bankrupt.

## Sourced and estimated
- Sourced (IDN Times, Kitalulus, Mojok): package Rp3.8 to 4.9 million, cup Rp3,000 to 5,000, ingredients Rp1,400 to 1,500 a cup, 50 to 150 cups a day.
- Estimated: rents, wages, tool prices and lifetimes, promotion, busy hours, reaction of buyers, rainy days per month, river sizes, city pumps. They are tables at the top of `shop.ts`, `weather.ts` and `model.ts`.

## Balance (simulated players)
A sensible first booth sells about 65 to 115 cups a day and earns back its price in about 25 to 50 days. A growing player has 2 booths after two months and all 18 after about seven. No supplier or price is always best.

## Files (`src/game/`)
`shop.ts` rules · `weather.ts` days and speeds · `model.ts` water · `spots.json` places · `stand.ts` booth models and making a cup · `booth3d.ts` booths and buyers on the map · `world.ts` map scene · `main.ts` screen · `pad.ts` iPad · `sound.ts` sound.

## Not built
Rival sellers, other drinks, online delivery, permits and tax, more than one employee per booth, phone layout.

## Publish
`npm run build` makes `dist/`, a static site with only the game. It also works in a subfolder. The published copy is the `gh-pages` branch.
