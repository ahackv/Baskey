# BasketPilot

![BasketPilot cover with a grocery basket and a £32.55 demo price tag](docs/images/basketpilot-cover.webp)

BasketPilot takes your shopping list and loyalty cards and works out where to buy the whole list, delivery included. It compares Tesco, Sainsbury’s and Asda, including combinations of shops. You can see what each pack costs, why a shop won, and which retailer pages to open.

## The agent at work

![H Platform session showing the agent’s actions, the Sainsbury’s coffee page and the itemised answer](docs/images/h-agent-sainsburys.webp)

In this H Platform session, `h/web-surfer-flash` opened Sainsbury’s listing for a 90 g jar of Nescafé Azera Americano. The retailer window shows **£3.65 with Nectar** and **£7.25 regular**. The answer panel also records the source and shelf price for eggs and pasta. H marked the overall task **Partial**.

## Try the shopping flow

![Four steps from choosing loyalty cards and writing a list to comparing packs and reviewing the delivered basket](docs/diagrams/shopping-flow.png)

Choose **Nectar**, continue to the list and select **Use example**. This ticks bread and milk and adds six jars of coffee. Choose **Compare my list** to see the delivered total, the one-shop alternatives and the item-by-item checks. **Review & buy** opens the retailer handoff, where you choose how to proceed.

![BasketPilot result showing Sainsbury’s at £32.55, Tesco at £54.50 and the itemised receipt](docs/images/basket-result.webp)

## Why one more jar can cost less

![Two demo baskets compared. With five jars Tesco wins at £47.25. With six jars Sainsbury’s qualifies for delivery and wins at £32.55.](docs/diagrams/delivery-threshold.png)

In the **28 November 2026** catalogue, five jars, bread and milk come to **£21.40** at Sainsbury’s with Nectar. That falls below the modelled **£25** delivery minimum. A sixth jar takes the groceries to **£25.05**, making Sainsbury’s eligible. Its **£32.55** delivered estimate beats Tesco’s **£54.50** for the same six-jar list by **£21.95**. Delivery fees depend on the slot. You can change the assumptions in the result.

## How the comparison works

![Two parallel paths from the shopping list. The browser matches and prices packs, while an optional H session checks retailer evidence. Applying checked prices reruns the comparison.](docs/diagrams/architecture.png)

| Part | What it does |
| --- | --- |
| [Shopping flow](dist/shop.mjs) | Loads the bundled offers and shows a basket estimate while an available H shelf check runs independently. |
| [Pack matching](dist/shop-quote.mjs) | Resolves names, quantities and barcodes to comparable retailer packs. An unmatched line blocks a complete-basket quote. |
| [Basket solver](dist/planning.mjs) | Compares allocations in whole pence, checks each shop’s minimum spend and adds its fees. It independently recalculates the winning carts. When the search is too large to enumerate, it labels the result as limited. |
| [H session API](server/live.mjs) and [price evidence](dist/shop-handoff.mjs) | Start with one eligible Tesco or Sainsbury’s pack. Check the returned URL, pack, price wording and time. Selecting **Use H-checked prices** applies accepted observations and recalculates the basket. |

Editable Excalidraw files: [shopping flow](docs/diagrams/shopping-flow.excalidraw) · [delivery minimum example](docs/diagrams/delivery-threshold.excalidraw) · [architecture](docs/diagrams/architecture.excalidraw).

## Run locally

Use Node.js 22 or later. The app has no external npm dependencies.

```sh
npm run build
npm run dev
```

Open [localhost:4173](http://localhost:4173). To use another port, run `npm run dev -- --port 4200`. The bundled comparison works locally without an API key.

For hosted H checks, configure `HAI_API_KEY` as a private server secret and set `HAI_FREE_EVENT_CREDITS=confirmed` only with a confirmed no-charge event allocation. The hosted API requires a signed-in site user. Connected draft-basket checks require explicit consent and stop before payment. Keep API keys and retailer browser profile identifiers private. The optional browser helper is available as [source](browser/) and a [packaged extension](dist/assets/basketpilot-browser.zip).

## Data and attribution

The bundled UK shelf observations come from [Yappman Data](https://data.yappman.com/using-the-data-in-your-app/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). BasketPilot matches packs, normalises prices to pence and computes the basket comparisons. Each offer includes a retailer link and observation date. [Bundled data](dist/data/) · [Zendesk Garden attribution](dist/assets/garden/ATTRIBUTION.txt) · [Garden licence](dist/assets/garden/LICENSE.md)
