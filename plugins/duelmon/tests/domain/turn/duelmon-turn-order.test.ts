import { describe, expect, it } from 'bun:test';

import { TurnOrderScenarioBuilder } from '../../support/builders/turn.builders';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const QUICK_JAB = 'quick-jab';

describe('DuelmonTurnOrder', () => {
	it('reads priority from the declared Move and Speed from the battle state', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 10 },
			playerMoves: [QUICK_JAB],
		});
		const order = TurnOrderScenarioBuilder.order(combat, QUICK_JAB).ordered();

		expect(order.map(entry => [entry.declaration.actor.id, entry.priority, entry.speed])).toEqual([
			[PLAYER, 1, 10],
			[OPPONENT, 0, 100],
		]);
	});

	it('puts a priority +1 Move before a priority 0 Move even when its combatant is slower', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 10 },
			playerMoves: [QUICK_JAB],
		});

		expect(TurnOrderScenarioBuilder.orderIds(combat, QUICK_JAB)).toEqual([PLAYER, OPPONENT]);
	});

	it('puts the faster combatant first when the priorities match', () => {
		const combat = TurnOrderScenarioBuilder.combat({ opponent: { speed: 100 }, player: { speed: 10 } });

		expect(TurnOrderScenarioBuilder.orderIds(combat)).toEqual([OPPONENT, PLAYER]);
	});

	it('treats a Move without a positive or negative declaration as priority 0', () => {
		const order = TurnOrderScenarioBuilder.order(TurnOrderScenarioBuilder.combat()).ordered();

		expect(order.map(entry => entry.priority)).toEqual([0, 0]);
		expect(order.map(entry => entry.declaration.actor.id)).toEqual([PLAYER, OPPONENT]);
	});

	it('applies the speed stage before comparing the battle speed', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { attributes: { speedStage: -6 }, speed: 60 },
			player: { attributes: { speedStage: 6 }, speed: 50 },
		});

		expect(TurnOrderScenarioBuilder.orderIds(combat)).toEqual([PLAYER, OPPONENT]);
	});

	it('reverses the order when a speed stage lowers the faster combatant', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 60 },
			player: { attributes: { speedStage: -2 }, speed: 100 },
		});

		expect(TurnOrderScenarioBuilder.orderIds(combat)).toEqual([OPPONENT, PLAYER]);
	});

	it('ignores paralysis and compares the battle speed attribute', () => {
		const combat = TurnOrderScenarioBuilder.combat({ player: { attributes: { status: 'paralysis' } } });

		expect(TurnOrderScenarioBuilder.orderIds(combat)).toEqual([PLAYER, OPPONENT]);
	});

	it('resolves an exact priority and Speed tie with the combat random state', () => {
		const first = TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 42 });
		const second = TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 99 });

		expect(TurnOrderScenarioBuilder.orderIds(first)).toEqual([PLAYER, OPPONENT]);
		expect(TurnOrderScenarioBuilder.orderIds(second)).toEqual([OPPONENT, PLAYER]);
	});

	it('marks both combatants of an exact tie as a random tie-break', () => {
		const order = TurnOrderScenarioBuilder.order(
			TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 } })
		);

		expect(order.ordered().map(entry => entry.tieBreak)).toEqual([true, true]);
	});

	it('advances the random state only when there is an exact tie', () => {
		const noTie = TurnOrderScenarioBuilder.combat({ opponent: { speed: 100 }, player: { speed: 70 } });
		const tied = TurnOrderScenarioBuilder.combat({ opponent: { speed: 70 }, player: { speed: 70 } });
		const noTieOrder = TurnOrderScenarioBuilder.order(noTie);
		const tiedOrder = TurnOrderScenarioBuilder.order(tied);

		expect(noTieOrder.randomPocket.toPrimitives()).toEqual(noTie.randomPocket.toPrimitives());
		expect(tiedOrder.randomPocket.toPrimitives()).not.toEqual(tied.randomPocket.toPrimitives());
	});

	it('does not consume randomness when there is no exact tie', () => {
		const combat = TurnOrderScenarioBuilder.combat({ opponent: { speed: 100 }, player: { speed: 70 } });
		const order = TurnOrderScenarioBuilder.order(combat);

		expect(order.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
	});

	it('does not consume randomness when priority breaks a Speed tie', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 70 },
			playerMoves: [QUICK_JAB],
		});
		const order = TurnOrderScenarioBuilder.order(combat, QUICK_JAB);

		expect(order.ordered().map(entry => entry.tieBreak)).toEqual([false, false]);
		expect(order.ordered().map(entry => entry.declaration.actor.id)).toEqual([PLAYER, OPPONENT]);
		expect(order.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
	});

	it('is reproducible from the same starting point without mutating the state', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 100 },
			player: { speed: 10 },
			playerMoves: [QUICK_JAB],
		});
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.order(combat, QUICK_JAB);
		const second = TurnOrderScenarioBuilder.order(combat, QUICK_JAB);

		expect(first.ordered().map(entry => entry.declaration.actor.id)).toEqual(
			second.ordered().map(entry => entry.declaration.actor.id)
		);
		expect(first.randomPocket.toPrimitives()).toEqual(second.randomPocket.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});
});
