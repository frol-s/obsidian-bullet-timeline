# Bullet Timeline examples

Eight timelines to copy into a note and adapt. The [README](../README.md) explains the syntax, and the [reference](reference.md) has every rule.

- [Project roadmap](#project-roadmap): sections you can collapse, tasks, compact spacing and a dashed line
- [World history](#world-history): eras as colored periods, with events on alternating sides
- [Trip itinerary](#trip-itinerary): a period for each city, with days above and below a horizontal line
- [Daily schedule](#daily-schedule): times as labels and no line
- [Recipe](#recipe): numbered steps, an intro, a dotted line and relaxed spacing
- [Arabic history](#arabic-history): right to left
- [Changelog](#changelog): newest first, with a break for a long pause
- [School year](#school-year): a horizontal line, with a period for each term

Examples without `line`, `spacing` or `order` use the defaults: `line: solid`, `spacing: normal` and `order: normal`. Every timeline with details or collapsible sections gets a double arrow at the start of its line that collapses or expands everything at once.

## Project roadmap

Headings group the work by quarter, checkboxes track what's done, `layout: stacked` puts each date above its
title, `spacing: compact` tightens the rows, and `line: dashed` makes the rail less prominent. Click a quarter's arrow to hide everything in it.

````markdown
```bullet-timeline
layout: stacked
line: dashed
spacing: compact
## Q1 2025
- [x] Jan 15 | Kickoff
	- Goals and scope agreed
- [x] Mar 10 | Beta launch
## Q2 2025
- [ ] May 5 | Public release
	- Press kit
	- Launch post
- [ ] Jun 30 | Retrospective
```
````

<img src="images/roadmap.png" alt="A stacked roadmap with a dashed line, compact spacing, Q1 and Q2 headings with arrows to collapse them, checked and open tasks, and dates above the titles" width="275">

## World history

Periods mark the eras, each in its own color, and `layout: alternating` puts the line in the middle with events on either side. Labels can be dates in any format.

````markdown
```bullet-timeline
layout: alternating
::: Antiquity {orange}
- c. 3000 BC | Writing appears in Mesopotamia
- 776 BC | First Olympic Games
- AD 79 | Eruption of Vesuvius
::: Middle Ages {green}
- 800 | Charlemagne crowned emperor
- 1066 | Norman conquest of England
- 1215 | Magna Carta
::: Modern era {blue}
- 1492 | Columbus reaches the Americas
- 1789 | French Revolution
- 1969 | First Moon landing
```
````

<img src="images/history.png" alt="World history in three colored eras: Antiquity, Middle Ages and Modern era, with events on alternating sides of a central line" width="671">

## Trip itinerary

A period for each city, and each day's plans in its details. `layout: horizontal-alternating` puts the days above and below the line, so long details don't crowd each other.

````markdown
```bullet-timeline
layout: horizontal-alternating
::: Lisbon {orange}
- Day 1 | ✈️ Arrive
	- Check in at the hotel in Alfama
	- Dinner: grilled sardines
- Day 2 | 🏰 Sintra
	- Pena Palace in the morning
::: Porto {blue}
- Day 3 | 🚆 Train to Porto
- Day 4 | 🍷 Douro Valley
	- Wine tasting at a quinta
```
````

<img src="images/trip.png" alt="A four-day trip along a horizontal line, with days alternating above and below it, under an orange Lisbon band and a blue Porto band" width="881">

## Daily schedule

Times as labels, a task to check off at the end of the day, and `line: none` for a plain agenda without the line.

````markdown
```bullet-timeline
line: none
- 08:30 | Breakfast
- 09:00 | Standup
- 10:30 | Design review
	- Bring the latest mockups
- 12:00 | 🍕 Lunch
- 14:00–15:30 | Workshop
- [ ] 17:00 | Send the weekly update
```
````

<img src="images/schedule.png" alt="A day's agenda with times as labels and no line between the markers" width="373">

## Recipe

Numbered bullets get numbered markers, and the text before the first bullet becomes an intro. `line: dotted` draws a lighter line, and `spacing: relaxed` gives each step more room.

````markdown
```bullet-timeline
line: dotted
spacing: relaxed
Pancakes for four.

1. Mix the dry ingredients
	- 200 g flour, 1 tsp baking powder, a pinch of salt
2. Whisk in the wet ingredients
	- 2 eggs and 300 ml milk
3. Rest the batter for 10 minutes
4. Cook in a hot pan
	- About a minute per side
5. Serve with berries
```
````

<img src="images/recipe.png" alt="Five numbered recipe steps below an intro line, joined by a dotted line with relaxed spacing" width="441">

## Arabic history

`direction: rtl` draws a timeline right to left: the line, the dates and the period are on the right, and the period's name reads downward.

````markdown
```bullet-timeline
direction: rtl
::: العصر العباسي {green}
- ٧٦٢ | تأسيس بغداد
- ٨٢٠ | الخوارزمي وكتاب الجبر
- ٨٣٠ | بيت الحكمة
- ١٢٥٨ | سقوط بغداد
:::
- ١٤٥٣ | فتح القسطنطينية
```
````

<img src="images/arabic-history.png" alt="An Arabic timeline drawn right to left, with a green band for the Abbasid era on the right" width="296">

## Changelog

`order: reverse` shows the newest release first, without reordering the note. The `---` break marks a long pause between releases.

````markdown
```bullet-timeline
order: reverse
- v1.0 | First release
	- Import from CSV
- v1.1 | Dark mode
---
- v2.0 | New sync engine
	- Works offline
- v2.1 | Shared workspaces
```
````

<img src="images/changelog.png" alt="A changelog with the newest release first, v2.1 down to v1.0, and a break of three dots between v2.0 and v1.1" width="258">

## School year

`layout: horizontal` runs the line left to right, with one column per entry. Periods become bands above the line, and the timeline scrolls sideways when it doesn't fit.

````markdown
```bullet-timeline
layout: horizontal
::: Fall term {orange}
- Sep 2 | Classes start
- Oct 14 | Midterms
	- Math and history
- Dec 16 | Finals
::: Spring term {green}
- Jan 12 | Classes start
- Jun 20 | 🎓 Graduation
```
````

<img src="images/school-year.png" alt="A school year along a horizontal line, with an orange Fall term band and a green Spring term band above the line, and a light stem from each marker down along its date and title" width="750">
