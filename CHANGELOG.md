# Changelog

All notable changes to etappe are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Meal plan: dishes with ingredients and steps, your own recipes and ideas, one meal per day, and “cook today” on the Today screen
- Schematic overview map: country outlines, major cities, the route with all stops, progress and position. Works fully offline (outlines from Natural Earth, public domain)
- Search Google Maps for places around the day's destination (shared trips only): rating, opening hours, phone and website, through your own server (`server/functions/places`). Results are shown as a list and never stored
- Contributor licence agreement (`CLA.md`) and a detailed roadmap (`ROADMAP.md`)

### Changed

- The re-plan proposal compares planned and new places, says why a place is out of reach, and marks from when the original plan fits again
- Small country flags in front of the stops
- “Today” always jumps to the current day, or to the departure before the trip starts
- Re-planning looks at the whole stretch to the next fixed point instead of day by day, prefers the existing plan and only changes the days it has to
- The re-plan screen always offers something: places ahead, further ahead, a bit back, or staying where you are; it can also extend the trip when you don't make it home
- Arrival times, and the ferry arrival day shows the actual destination for the night

### Fixed

- Entering a departure time no longer replaces known overnight places
- Distances were wrong after a change on the previous day; places passed on both the outbound and return leg are told apart
- Moving the ferry also moves what was planned for the arrival day
- With thousands of offline places loaded, planning stays fast and the list shows the best 15
- Loading offline data no longer hangs when the OpenStreetMap servers are down, and continues later where it stopped
- If the browser storage is full, the plan is kept and offline data is dropped instead
- Edits were lost when the app was open in two windows, or when a form was closed with X instead of saved
- A typed start or destination address now also updates the coordinates

### Removed

- Animated van in the stage bar

### Added

- Demo mode with a sample trip (Hamburg – ferry to Oslo – Trondheim): opens without a password, via the start screen or `?demo`
- `build.py` works without password or private trip data
- Screenshots in the README
- Import places via link (`#import=…`, created with `tools/import-link.py`): adds them to your own places, nothing is sent to a server
- Shared trip: several phones and an assistant such as Claude work on the same trip through a small Supabase server (`server/schema.sql`), with offline use and undo; replaces the sync via GitHub Gist

## [0.1.0] – 2026-12-21

First public release.

### Added

- Trip planning as a sequence of daily stages with distance and driving time
- Short travel guide for each stage
- Overnight spots, fresh water and disposal points along the route
- Ferries as fixed points in the plan
- Re-planning of the remaining stages when a stage doesn't work out, keeping fixed points in place
- Installable PWA that works fully offline
- Backup and restore of trip data
- Encrypted embedding of trip data in the public build
- Unit tests for the planning core and automated test runs on GitHub
- Project documentation: README, contribution guide, code of conduct, security policy
- AGPL-3.0 licence

[Unreleased]: https://github.com/TERAcolors/etappe/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/TERAcolors/etappe/releases/tag/v0.1.0
