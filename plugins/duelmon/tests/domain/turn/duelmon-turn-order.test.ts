import type { AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combat, CombatantPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonTurnDeclarations, DuelmonTurnOrder } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatBuilder } from '../../support/builders/turn.builders';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const QUICK_JAB = 'quick-jab';

interface CombatantOptions {
	readonly attributes?: AttributeValues;
	readonly speed?: number;
}

interface CombatOptions {
	readonly opponent?: CombatantOptions;
	readonly opponentMoves?: readonly string[];
	readonly player?: CombatantOptions;
	readonly playerMoves?: readonly string[];
	readonly seed?: number;
}

function catalogMoves(ids: readonly string[]): CombatantPrimitives['creature']['moves'] {
	const catalog = DuelmonCombatStartBuilder.catalog();

	return ids.map(id => {
		const move = catalog.findMove(id);

		if (!move) {
			throw new Error(`Missing catalog move "${id}"`);
		}

		return move.toPrimitives();
	});
}

function combatWith(options: CombatOptions = {}): Combat {
	const primitives = CombatBuilder.combat({
		...(options.seed !== undefined && { seed: options.seed }),
	}).toPrimitives();
	const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
	const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

	if (!player || !opponent) {
		throw new Error('The turn combat requires two combatants');
	}

	if (options.player?.speed !== undefined) {
		player.attributes['speed'] = options.player.speed;
	}

	if (options.opponent?.speed !== undefined) {
		opponent.attributes['speed'] = options.opponent.speed;
	}

	Object.assign(player.attributes, options.player?.attributes ?? {});
	Object.assign(opponent.attributes, options.opponent?.attributes ?? {});

	const moves = new Map<string, CombatantPrimitives['creature']['moves']>();

	if (options.playerMoves) {
		moves.set(PLAYER, catalogMoves(options.playerMoves));
	}

	if (options.opponentMoves) {
		moves.set(OPPONENT, catalogMoves(options.opponentMoves));
	}

	return CombatEntity.fromPrimitives({
		...primitives,
		groups: primitives.groups.map(group => ({
			...group,
			combatants: group.combatants.map(combatant => {
				const creatureMoves = moves.get(combatant.id);

				return creatureMoves
					? { ...combatant, creature: { ...combatant.creature, moves: [...creatureMoves] } }
					: combatant;
			}),
		})),
	});
}

function orderOf(combat: Combat, playerMove = PLAYER_MOVE, opponentMove = OPPONENT_MOVE): DuelmonTurnOrder {
	const received = DuelmonTurnDeclarations.receive(DuelmonCombatStartBuilder.catalog(), combat, [
		{ actorId: PLAYER, moveId: playerMove, target: { id: OPPONENT, scope: 'combatant' } },
		{ actorId: OPPONENT, moveId: opponentMove, target: { id: PLAYER, scope: 'combatant' } },
	]);

	if (received.isLeft()) {
		throw new Error(
			received
				.getLeft()
				.map(error => error.message)
				.join('; ')
		);
	}

	return DuelmonTurnOrder.fromDeclarations(combat, received.getRight().declarations());
}

function orderIds(combat: Combat, playerMove = PLAYER_MOVE, opponentMove = OPPONENT_MOVE): readonly string[] {
	return orderOf(combat, playerMove, opponentMove)
		.ordered()
		.map(entry => entry.declaration.actor.id);
}

describe('DuelmonTurnOrder', () => {
	it('reads priority from the declared Move and Speed from the battle state', () => {
		const combat = combatWith({ opponent: { speed: 100 }, player: { speed: 10 }, playerMoves: [QUICK_JAB] });
		const order = orderOf(combat, QUICK_JAB).ordered();

		expect(order.map(entry => [entry.declaration.actor.id, entry.priority, entry.speed])).toEqual([
			[PLAYER, 1, 10],
			[OPPONENT, 0, 100],
		]);
	});

	it('puts a priority +1 Move before a priority 0 Move even when its combatant is slower', () => {
		const combat = combatWith({ opponent: { speed: 100 }, player: { speed: 10 }, playerMoves: [QUICK_JAB] });

		expect(orderIds(combat, QUICK_JAB)).toEqual([PLAYER, OPPONENT]);
	});

	it('puts the faster combatant first when the priorities match', () => {
		const combat = combatWith({ opponent: { speed: 100 }, player: { speed: 10 } });

		expect(orderIds(combat)).toEqual([OPPONENT, PLAYER]);
	});

	it('treats a Move without a positive or negative declaration as priority 0', () => {
		const combat = combatWith({ opponent: { speed: 48 }, player: { speed: 70 } });
		const order = orderOf(combat).ordered();

		expect(order.map(entry => entry.priority)).toEqual([0, 0]);
		expect(order.map(entry => entry.declaration.actor.id)).toEqual([PLAYER, OPPONENT]);
	});

	it('ignores speed stages and compares the battle speed attribute', () => {
		const combat = combatWith({
			opponent: { attributes: { speedStage: -6 }, speed: 60 },
			player: { attributes: { speedStage: 6 }, speed: 50 },
		});

		expect(orderIds(combat)).toEqual([OPPONENT, PLAYER]);
	});

	it('ignores paralysis and compares the battle speed attribute', () => {
		const combat = combatWith({ player: { attributes: { status: 'paralysis' } } });

		expect(orderIds(combat)).toEqual([PLAYER, OPPONENT]);
	});

	it('resolves an exact priority and Speed tie with the combat random state', () => {
		const first = combatWith({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 42 });
		const second = combatWith({ opponent: { speed: 70 }, player: { speed: 70 }, seed: 99 });

		expect(orderIds(first)).toEqual([PLAYER, OPPONENT]);
		expect(orderIds(second)).toEqual([OPPONENT, PLAYER]);
	});

	it('marks both combatants of an exact tie as a random tie-break', () => {
		const order = orderOf(combatWith({ opponent: { speed: 70 }, player: { speed: 70 } }));

		expect(order.ordered().map(entry => entry.tieBreak)).toEqual([true, true]);
	});

	it('advances the random state only when there is an exact tie', () => {
		const noTie = combatWith({ opponent: { speed: 100 }, player: { speed: 70 } });
		const tied = combatWith({ opponent: { speed: 70 }, player: { speed: 70 } });
		const noTieOrder = orderOf(noTie);
		const tiedOrder = orderOf(tied);

		expect(noTieOrder.randomPocket.toPrimitives()).toEqual(noTie.randomPocket.toPrimitives());
		expect(tiedOrder.randomPocket.toPrimitives()).not.toEqual(tied.randomPocket.toPrimitives());
	});

	it('does not consume randomness when there is no exact tie', () => {
		const combat = combatWith({ opponent: { speed: 100 }, player: { speed: 70 } });
		const order = orderOf(combat);

		expect(order.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
	});

	it('does not consume randomness when priority breaks a Speed tie', () => {
		const combat = combatWith({
			opponent: { speed: 70 },
			player: { speed: 70 },
			playerMoves: [QUICK_JAB],
		});
		const order = orderOf(combat, QUICK_JAB);

		expect(order.ordered().map(entry => entry.tieBreak)).toEqual([false, false]);
		expect(order.ordered().map(entry => entry.declaration.actor.id)).toEqual([PLAYER, OPPONENT]);
		expect(order.randomPocket.toPrimitives()).toEqual(combat.randomPocket.toPrimitives());
	});

	it('is reproducible from the same starting point without mutating the state', () => {
		const combat = combatWith({ opponent: { speed: 100 }, player: { speed: 10 }, playerMoves: [QUICK_JAB] });
		const before = combat.toPrimitives();
		const first = orderOf(combat, QUICK_JAB);
		const second = orderOf(combat, QUICK_JAB);

		expect(first.ordered().map(entry => entry.declaration.actor.id)).toEqual(
			second.ordered().map(entry => entry.declaration.actor.id)
		);
		expect(first.randomPocket.toPrimitives()).toEqual(second.randomPocket.toPrimitives());
		expect(combat.toPrimitives()).toEqual(before);
	});
});
