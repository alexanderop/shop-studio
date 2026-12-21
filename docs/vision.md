# Shop Studio

A shop owner clicks a beer card, asks for the existing age restriction to be visible, tries the result on a phone-sized screen and hands the exact change to a developer for review. They never have to identify the component or manage a branch.

## First demonstration

1. Open a trusted local grocery storefront. Select a product in a grid. Highlight other cards using the same component and ask whether the change applies to this item or all qualifying products.
2. Request “Show the age restriction on every alcoholic product card.” Use the catalog's supplied display rule. Never derive an age from a drink name. If data is missing, show the issue and ask for a decision.
3. Show accurate progress from observed actions. Let the owner watch the development preview update, cancel or request another iteration.
4. Present a fresh review preview with matching desktop and mobile before/after captures, changed files, behavior checks and any gaps. Include a non-alcoholic product, a discounted item and a search result.
5. Apply records acceptance of that candidate inside the proposal. A separate Create draft PR action publishes the accepted commit to the displayed destination. No direct merge or deployment.

First release scope is one person on one Mac, a known storefront and one active editing run per proposal. Hosted access, arbitrary repositories, multiplayer roles and plugin installation are outside this first experiment.

## Reading order

- [Pi findings](research/pi-roam.md) and [what ran](research/tests.md)
- [Architecture](architecture.md) and [domain model](domain-model.md)
- [Execution and recovery](execution-model.md) and [security](security-model.md)
- [Seven proposed decisions](decisions/001-local-first.md)
- [Test plan](testing-strategy.md)
