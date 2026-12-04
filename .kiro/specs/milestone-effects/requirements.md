# Requirements — Milestone Effects

## R1 Milestone Celebrations
As a visitor, I want big haunted celebrations when the community counter hits iconic
numbers, so that clicking feels like a shared midnight ritual.
- WHEN the total count crosses `520`, `888`, `1314`, or `9999` THE SYSTEM SHALL play a
  full-screen Canvas celebration themed to the milestone.
- WHEN the total count crosses **666** THE SYSTEM SHALL play the headline effect:
  rolling gothic mist, moonlight flash, and rotating glowing pumpkin rain.
- WHEN an effect finishes THE SYSTEM SHALL cancel its animation loop, clear its Canvas,
  and remove the `<canvas>` node from the DOM, leaving zero residue.
- WHERE the visitor prefers reduced motion THE SYSTEM SHALL shorten effects (`<= 1.2s`)
  and halve particle counts.
- Effects SHALL NEVER block page interaction (`pointer-events: none`) and SHALL complete
  within `<= 2.8s`.
