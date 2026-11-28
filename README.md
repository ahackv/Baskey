# BasketPilot

BasketPilot compares UK grocery baskets across Tesco, Sainsbury’s and Asda. Add your loyalty cards and groceries to compare single-shop and split-shop prices including delivery assumptions. The order review links to the matched retailer packs.

## Run locally

Use Node.js 22 or later. The app has no external npm dependencies.

```sh
npm run build
npm run dev
```

Open http://localhost:4173. You can choose another port with `npm run dev -- --port 4200`.

## How it works

- `dist/shop.mjs` runs the shopping flow. `dist/shop-quote.mjs` resolves the list to comparable packs and `dist/planning.mjs` evaluates retailer allocations.
- `dist/data/` contains the bundled prices. Read each offer’s retailer link and observation date. Delivery settings are estimates until you check your actual slot.
- `server/live.mjs` implements optional H Company browser checks. Read-only checks visit exact product URLs and return shelf evidence. Connected draft-basket checks require explicit consent and end before payment.
- The local preview works with the bundled observations. For a hosted H check, configure `HAI_API_KEY` as a private server secret and set `HAI_FREE_EVENT_CREDITS=confirmed` only with a confirmed no-charge event allocation. The hosted API requires a signed-in site user. Keep API keys and retailer browser profile identifiers out of the repository.
- `browser/` contains the source for the optional browser helper. Its packaged archive is provided under `dist/assets/`.

The published UK shelf observations come from [Yappman Data](https://data.yappman.com/using-the-data-in-your-app/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). BasketPilot matches packs, normalises prices to pence and computes basket comparisons. Zendesk Garden assets include their attribution and licence in `dist/assets/garden/`.
