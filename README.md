# etappe – the open-source road trip planner

[![Tests](https://github.com/TERAcolors/etappe/actions/workflows/test.yml/badge.svg)](https://github.com/TERAcolors/etappe/actions/workflows/test.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![PWA](https://img.shields.io/badge/PWA-offline--first-5a0fc8.svg)](https://teracolors.github.io/etappe/)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

**Try it:** [open the demo](https://teracolors.github.io/etappe/?demo) – a sample winter trip from Hamburg by ferry to Oslo and on to Trondheim, no sign-up needed. · **Status:** early development

| Map | Today | Re-plan |
|---|---|---|
| <img src="docs/screenshots/map.png" width="260" alt="Schematic map with country outlines, the route, all stops and today’s stage highlighted"> | <img src="docs/screenshots/today-view.png" width="260" alt="Today view with the day’s stage and travel guide"> | <img src="docs/screenshots/replan-view.png" width="260" alt="Re-planning: planned place, why it is out of reach, the alternative, and from when the plan fits again"> |
| **Map in dark mode** | **Route** | **Places** |
| <img src="docs/screenshots/map-dark.png" width="260" alt="The same map in dark mode"> | <img src="docs/screenshots/route-view.png" width="260" alt="Route view with fixed points such as the ferry"> | <img src="docs/screenshots/places-view.png" width="260" alt="List of overnight spots, water and disposal points"> |

> **Plan the whole trip – every stage, every place to sleep, every sight along the way. Works offline. Re-plans itself when the day doesn't go to plan.**

## What is etappe?

etappe (German for *stage* or *leg of a journey*) is an offline-first trip planner for road trips by camper van, motorhome and motorcycle. It breaks a route into daily stages and gives each stage everything a traveller actually needs on the road:

- **A day-by-day plan** with distance, driving time and a short travel guide for each stage
- **A schematic overview map** with country outlines, all stops, your progress and position – drawn by the app itself, so it works without a connection
- **Places to sleep** – campsites, motorhome stopovers, wild-camping spots where legal, and alternatives nearby
- **Service points** – fresh water, grey/black water disposal, fuel and charging
- **Sightseeing along the route** – viewpoints, towns, nature and detours worth taking
- **Automatic re-planning** – if a stage doesn't work out (weather, road closure, a full campsite, or simply a longer lunch), etappe recalculates the rest of the trip while keeping fixed points such as ferry departures and booked campsites in place

etappe is a Progressive Web App (PWA): it runs in any modern browser, can be installed on a phone like a native app, and keeps working without mobile signal – which is exactly where road trips tend to go.

## Why etappe exists

etappe was started by someone who has spent years touring Europe by motorcycle and camper van – and kept running into the same problems on every trip:

- Planning is spread across five or more apps: one for navigation, one for campsites, one for water and dump stations, one for ferries, plus notes, screenshots and bookmarks.
- Most of these apps need a data connection – and lose it in the mountains, in the far north or on a remote coast.
- Plans break. A late ferry, bad weather or a closed pass throws the whole schedule off, and nothing helps you rebuild the remaining days around the things you can't move.
- Good tools are increasingly locked behind subscriptions, sell user location data, or disappear.

etappe is the tool that was missing on those trips: one place for the whole journey, built around how road trips really work, and published as open source so that every traveller can use it, adapt it and improve it.

## Principles

- **Offline first.** Everything needed for the next days of the trip is stored on the device. No signal is the normal case, not an error.
- **Privacy by design.** Trips and locations stay on the user's device. No tracking, no ads, no selling of location data. Sharing is opt-in and runs on a server you control; location, photos and booking numbers never leave the phone.
- **Fixed points are sacred.** Ferries, reservations and appointments are anchors. Re-planning moves everything else around them.
- **Open data, open code.** Built on open sources such as OpenStreetMap, with clear attribution and licences. Contributions of data and code are welcome.
- **Made for real vehicles.** Vehicle height, length, weight and type (van, motorhome, motorcycle) shape the route and the places suggested.
- **Simple on the road.** Planning can be detailed at home; on the road, the app shows only what matters today.

## Current status

etappe is in an early, actively developed stage and is already being used to plan and run real trips. Today it can:

- Plan a road trip as a sequence of daily stages
- Show a short travel guide for each stage
- List overnight spots as well as water and disposal points along the way
- Handle ferries as fixed points in the plan
- Re-plan the remaining stages when one doesn't work out, keeping fixed points such as ferries and reservations
- Work fully offline as an installable PWA
- Meal plan: collect recipes and ideas, and pick what to cook on which day
- Back up and restore trip data
- Optionally share a trip between several phones through your own small server (Supabase, `server/schema.sql`) – and let an assistant such as Claude edit it with you
- **Demo mode** with a sample trip, so anyone can try the app without an account or password

The maintainer's own trip is embedded encrypted and opens only with its password. Everyone else gets the demo trip – which also serves as a template for the data format (`src/demo/data.js`).

## Vision

**One app for everyone who travels by road** – from a weekend motorcycle loop to a three-month van trip across Europe. Enter where you start, where you want to go and how you like to travel, and etappe builds a realistic plan: stages that fit your pace, a place to sleep every night, water and services when you need them, and the sights you'd otherwise drive past. When reality gets in the way, it adapts.

In the long run, etappe should become what OpenStreetMap is for maps: a shared, community-maintained foundation for road trip planning that no single company owns.

## Roadmap

### Phase 1 – Any trip, any route (next)

- Free choice of start, destination and waypoints, so any road trip can be planned – not just a predefined route
- Vehicle profiles: camper van, motorhome, motorcycle (with dimensions and preferences)
- Travel-style settings: daily distance or driving time, rest days, preferred types of overnight stay
- Import and export of routes (GPX) for use with navigation apps and devices
- English and German interface; groundwork for further languages

### Phase 2 – Better data, better plans

- Integration of open data sources for campsites, stopovers, water and dump stations, fuel and EV charging (OpenStreetMap first)
- Sightseeing suggestions along the route with optional detours and time estimates
- Offline map tiles and offline data packages per region or country
- Smarter re-planning: weather, opening seasons, ferry timetables and road restrictions (height, weight, winter closures)
- Notes, photos and a simple travel log per stage

### Phase 3 – Travel together

- Shared trips: travel companions see the same plan on their own phones
- End-to-end encrypted sync between devices, without a central account requirement where possible
- Self-hostable sync server for people who want full control
- Community contributions: report a closed site, confirm a water point, suggest a sight

### Phase 4 – Beyond the first trips

- Coverage beyond Europe
- Motorcycle-specific features: curvy-road preference, pass roads, gear and weather planning
- Plugin/data-source interface so others can add regional sources, booking links or vehicle types
- Accessibility review and performance tuning for older phones and slow devices

## Project structure

- `index.html`, `sw.js`, `manifest.webmanifest` – the built app, served via GitHub Pages
- `src/core.js` – planning logic (stages, fixed points, re-planning)
- `src/ui.js` – user interface
- `src/template.html` – HTML template
- `src/build.py` – build script that assembles the app (`python3 src/build.py`, works without any password)
- `src/demo/data.js` – the sample trip and reference for the trip data format
- `test/` – unit tests for the planning core (`npm test`)

## How Claude helps build etappe

etappe is developed with Claude as a day-to-day engineering partner – from architecture and offline storage to the re-planning logic and data integration. Higher usage limits would directly speed up the roadmap above: larger refactors, test coverage for the planning engine, integration of open data sources, and the documentation and issue triage needed to make it easy for new contributors to join.

## Get involved

etappe is open to contributions of every kind:

- **Travellers:** test the app on your next trip and report what works and what doesn't
- **Developers:** pick up an issue labelled *good first issue*
- **Data contributors:** help improve open data for campsites, water and disposal points in OpenStreetMap
- **Translators:** help bring etappe to more languages

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, and please follow our [Code of Conduct](CODE_OF_CONDUCT.md). Security issues go privately to etappe@teracolors.de – see [SECURITY.md](SECURITY.md).

## License

Copyright © 2026 TERAcolors

etappe is free software, licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).

You may use, study, modify and share it. If you distribute a modified version – or run one as a service that others use over a network – you must make your source code available under the same licence. That way, etappe and every improvement to it stay open for all travellers.

Country outlines on the overview map: [Natural Earth](https://www.naturalearthdata.com/), public domain.
