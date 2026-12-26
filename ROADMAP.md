# Roadmap

Where etappe is heading, what comes first, and what we deliberately leave to others. This is a direction, not a promise: there are no dates, and the order can change with what travellers report from the road. Work that is ready to pick up is in the [issues](https://github.com/TERAcolors/etappe/issues).

## The idea

Plenty of apps plan a trip at the desk. etappe is meant to be the companion **while you travel**, for the moment the plan falls apart.

You pack up late at the campsite. You wait two hours for a rain shower to pass. By late afternoon it is clear that you won't reach tonight's place. Finding a new one now, and working out what that means for the rest of the trip, is tedious and slow, and worst of all on a motorcycle, in the rain, wearing gloves.

etappe already answers this today: tell it that you won't reach your place for the night, and it suggests where you can realistically sleep and how the remaining days still fit around your ferry and your bookings. The steps below make this work for any trip and add what is still missing on the road. Places to sleep are an important part of that, but only a part.

**Who it is for:** people travelling Europe by camper van, motorhome or motorcycle. Motorcyclists with a tent get special attention, because good places for them are hard to find.

## What etappe will not be

- **Not a navigation app.** Turn-by-turn directions stay with the app you already use.
- **Not a planner for scenic or curvy roads.** Doing that well is very hard, and specialised apps exist. You can bring your route as a GPX file, and etappe takes care of the stages, the nights and the re-planning. Riding style may at most influence how far a day's stage goes.

## Step 1: Any trip, anywhere in Europe

- Enter start, destination, must-see stops and vehicle type ([#1](https://github.com/TERAcolors/etappe/issues/1), [#2](https://github.com/TERAcolors/etappe/issues/2))
- Fixed points you enter yourself: ferries, bookings, "be there by" dates. There is no open timetable source for all European ferries that we know of.
- Automatic split into daily stages, based on the driving time or distance you want per day
- Import a route as GPX, and export it again ([#8](https://github.com/TERAcolors/etappe/issues/8))
- English and German interface ([#6](https://github.com/TERAcolors/etappe/issues/6))

This comes first because everything else builds on it. The hard part is the stage logic: it has to work for any route, not just one that was prepared by hand.

## Step 2: Places across Europe

- Campsites, motorhome stopovers, water and disposal points from OpenStreetMap ([#3](https://github.com/TERAcolors/etappe/issues/3))
- Sights along the route from open sources
- Details that matter for tents and motorcycles: are tents allowed, is there grass, can the bike stand next to the tent, is the ground firm enough for the side stand, is there somewhere dry
- A shared place database that gets better with every trip: open in winter, power, showers, closed for good
- Later, partnerships with existing campsite platforms. We don't scrape other services.

Loading the data is the easy part. Keeping it correct is ongoing work, and help is very welcome.

## Step 3: Weather along the route

Weather matters every day on the road, not only when a plan falls apart, and most of all on a motorcycle.

- The forecast for each part of the route at the time you will pass it, not just for the destination
- Rain radar as a layer on the overview map, so you can see where the rain is moving

## Step 4: Accounts and an AI assistant

- User accounts, so that trips are available on several devices and can be shared with travel companions ([#4](https://github.com/TERAcolors/etappe/issues/4))
- An AI assistant that researches places and helps to re-plan on demand. What it finds out about a place goes into the shared database, so the next traveller benefits too.
- Current opening hours and reviews looked up live where a provider's terms allow it
- Release in the app stores, starting with Google Play

Accounts, weather and AI need a connection and send data to a server. They will be optional. The plan itself keeps working offline, and we will say clearly what is sent where.

## Later

- Offline map tiles and data packages per region
- Opening seasons and road restrictions (height, weight, winter closures) in re-planning
- Notes, photos and a simple travel log
- Interface for further data sources, more languages, coverage beyond Europe
- Accessibility review and tuning for older phones

## Open source and money

The code stays open under the AGPL-3.0, and you can run etappe yourself. Servers, weather data and AI requests cost money, though, so TERAcolors may later offer a hosted version with a subscription for these extras. Contributions are voluntary and unpaid; the [contributor agreement](CLA.md) explains what that means for your work.

## How we work

etappe is built largely with AI, and we want to take that further step by step: AI agents with clearly defined jobs, starting with development (from an issue to a proposed change), then research to keep place data up to date. Agents make proposals. A human decides what is merged and published.

AI-assisted contributions are welcome too, as long as you say so and have reviewed the result yourself. See [CONTRIBUTING.md](CONTRIBUTING.md).
