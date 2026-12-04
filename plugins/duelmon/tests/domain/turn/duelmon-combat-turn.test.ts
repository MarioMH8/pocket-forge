import type { CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { DuelmonCombatTurn } from '@pocket-forge/duelmon/domain';
import { DuelmonCombatMother, DuelmonCombatStartMother } from '@pocket-forge/duelmon/mother/domain';
import { describe, expect, it } from 'bun:test';

import { InconsistentEngine, StubResolver } from '../../support/doubles/combat.fakes';
import CombatInputFixture from '../../support/fixtures/combat-input.fixtures';
import { CombatScenarioFixture, CombatTurnFixture } from '../../support/fixtures/turn.fixtures';
import CombatAccessors from '../../support/helpers/combat.accessors';

const CATALOG = DuelmonCombatStartMother.catalog();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

describe('DuelmonCombatTurn', () => {
	it('resolves the fastest declared actor first and the slower one afterwards', () => {
		const resolver = new StubResolver({ damage: { [OPPONENT_MOVE]: 5, [PLAYER_MOVE]: 10 } });
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(resolver.calls.map(call => call.actorId)).toEqual([PLAYER, OPPONENT]);
	});

	it('threads the successor combat of each action into the next action', () => {
		const resolver = new StubResolver({ damage: { [OPPONENT_MOVE]: 5, [PLAYER_MOVE]: 10 } });
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		const secondCall = resolver.calls[1];

		expect(secondCall).toBeDefined();

		if (!secondCall) {
			return;
		}

		expect(CombatTurnFixture.activeCombatant(secondCall.combat, OPPONENT).hp).toBe(94);
		expect(CombatTurnFixture.activeCombatant(secondCall.combat, PLAYER).hp).toBe(99);

		const resolution = result.getRight().resolution;

		expect(CombatTurnFixture.activeCombatant(resolution.combat, OPPONENT).hp).toBe(94);
		expect(CombatTurnFixture.activeCombatant(resolution.combat, PLAYER).hp).toBe(94);
	});

	it('skips an actor that is no longer standing when its action comes up', () => {
		const resolver = new StubResolver({ damage: { [PLAYER_MOVE]: 10 } });
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat({ opponentHp: 5 }),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(resolver.calls.map(call => call.actorId)).toEqual([PLAYER]);

		const resolution = result.getRight().resolution;

		expect(CombatTurnFixture.activeCombatant(resolution.combat, OPPONENT).isFainted).toBe(true);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
	});

	it('stops the turn after the first action completes the combat', () => {
		const rules: readonly CombatRule[] = [DuelmonCombatMother.hpCompletionRule()];
		const resolver = new StubResolver({ damage: { [PLAYER_MOVE]: 10 } });
		const combatState = CombatTurnFixture.withMovePp(CombatScenarioFixture.combat({ opponentHp: 5 }), {
			[OPPONENT]: [{ current: 20, max: 20, moveId: OPPONENT_MOVE }],
			[PLAYER]: [{ current: 20, max: 20, moveId: PLAYER_MOVE }],
		});
		const first = CombatTurnFixture.engineWith(
			new StubResolver({ damage: { [PLAYER_MOVE]: 10 } }),
			[PLAYER_MOVE, OPPONENT_MOVE],
			rules
		)
			.resolve(combatState, CombatInputFixture.declaration(PLAYER, PLAYER_MOVE, OPPONENT))
			.getRight();
		const result = CombatTurnFixture.turnWith(resolver, [PLAYER_MOVE, OPPONENT_MOVE], rules).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const resolution = result.getRight().resolution;

		expect(resolver.calls.map(call => call.actorId)).toEqual([PLAYER]);
		expect(resolution.combat.status).toBe('completed');
		expect(resolution.combat.toPrimitives()).toEqual(first.combat.toPrimitives());
		expect(resolution.outcome).toEqual(CombatOutcome.victory('player'));
		expect(resolution.outcome?.isVictory() ? resolution.outcome.winnerGroupId : undefined).toBe('player');
		expect(CombatTurnFixture.activeCombatant(resolution.combat, OPPONENT).isFainted).toBe(true);
		expect(CombatTurnFixture.activeCombatant(resolution.combat, PLAYER).hp).toBe(99);
		expect(CombatAccessors.movePpCurrent(resolution.combat, PLAYER, PLAYER_MOVE)).toBe(19);
		expect(CombatAccessors.movePpCurrent(resolution.combat, OPPONENT, OPPONENT_MOVE)).toBe(20);
		expect(resolution.events.map(event => event.type)).toEqual([
			'move-used',
			'attribute-modified',
			'combat-completed',
		]);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2, 3]);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
		expect(resolution.events.some(event => event.payload['attackerId'] === OPPONENT)).toBe(false);
	});

	it('rejects a turn over a combat that already completed without resolving anything', () => {
		const resolver = new StubResolver({ damage: { [PLAYER_MOVE]: 10 } });
		const combatState = CombatTurnFixture.completed(CombatScenarioFixture.combat());
		const before = combatState.toPrimitives();
		const result = CombatTurnFixture.turnWith(resolver).resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('combat-not-active');
		expect(resolver.calls).toHaveLength(0);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('does not validate declarations after the combat completed', () => {
		const resolver = new StubResolver();
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatTurnFixture.completed(CombatScenarioFixture.combat()),
			undefined
		);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('combat-not-active');
		expect(resolver.calls).toHaveLength(0);
	});

	it('rejects a completed combat that the engine returned without an outcome', () => {
		const combatState = CombatScenarioFixture.combat();
		const result = new DuelmonCombatTurn(
			CATALOG,
			new InconsistentEngine(CombatTurnFixture.completed(combatState))
		).resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('invalid-outcome');
	});

	it('rejects an engine outcome that did not complete the combat', () => {
		const combatState = CombatScenarioFixture.combat();
		const result = new DuelmonCombatTurn(
			CATALOG,
			new InconsistentEngine(combatState, CombatOutcome.victory('player'))
		).resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('invalid-outcome');
	});

	it('resolves exactly the Move declared by each side and no other action', () => {
		const resolver = new StubResolver();
		const result = CombatTurnFixture.turnWith(resolver, [PLAYER_MOVE, OPPONENT_MOVE, 'tackle']).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(resolver.calls.map(call => call.moveId)).toEqual([PLAYER_MOVE, OPPONENT_MOVE]);
		expect(CombatAccessors.moveUsedPairs(result.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('merges and renumbers the events of every action continuously', () => {
		const resolver = new StubResolver();
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(result.getRight().resolution.events.map(event => event.sequence)).toEqual([1, 2, 3, 4]);
	});

	it('breaks equal speeds by the fixed combat order', () => {
		const first = new StubResolver();
		const firstResult = CombatTurnFixture.turnWith(first).resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70 }),
			CombatScenarioFixture.declarations()
		);

		expect(firstResult.isRight()).toBe(true);
		expect(first.calls.map(call => call.actorId)).toEqual([PLAYER, OPPONENT]);

		const reversed = new StubResolver();
		const reversedResult = CombatTurnFixture.turnWith(reversed).resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70, playerFirst: false }),
			CombatScenarioFixture.declarations()
		);

		expect(reversedResult.isRight()).toBe(true);
		expect(reversed.calls.map(call => call.actorId)).toEqual([OPPONENT, PLAYER]);
	});

	it('exposes the Speed read from the ordered state and whether a tie was broken', () => {
		const different = CombatTurnFixture.turnWith(new StubResolver()).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);
		const tied = CombatTurnFixture.turnWith(new StubResolver()).resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70 }),
			CombatScenarioFixture.declarations()
		);

		expect(different.isRight()).toBe(true);
		expect(tied.isRight()).toBe(true);

		if (different.isLeft() || tied.isLeft()) {
			return;
		}

		expect(different.getRight().actions.map(action => [action.actorId, action.speed, action.tieBreak])).toEqual([
			[PLAYER, 70, false],
			[OPPONENT, 48, false],
		]);
		expect(tied.getRight().actions.map(action => [action.actorId, action.speed, action.tieBreak])).toEqual([
			[PLAYER, 70, true],
			[OPPONENT, 70, true],
		]);
	});

	it('exposes the damage and effectiveness of the resolved move-used event', () => {
		const resolver = new StubResolver({
			damage: { [PLAYER_MOVE]: 10 },
			moveUsed: { [PLAYER_MOVE]: { damage: 7, effectiveness: 0.5 } },
		});
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();
		const [first] = actions;

		expect(first).toMatchObject({ damage: 7, effectiveness: 0.5 });
		expect(CombatTurnFixture.activeCombatant(resolution.combat, OPPONENT).hp).toBe(94);
		expect(resolution.events.find(event => event.type === 'move-used')?.payload).toMatchObject({
			damage: 7,
			effectiveness: 0.5,
		});
	});

	it('leaves damage and effectiveness absent for a missed action', () => {
		const resolver = new StubResolver({ missedMoveIds: [PLAYER_MOVE] });
		const result = CombatTurnFixture.turnWith(resolver).resolve(
			CombatScenarioFixture.combat(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();
		const [first] = actions;

		expect(first?.damage).toBeUndefined();
		expect(first?.effectiveness).toBeUndefined();
		expect(resolution.events[0]?.type).toBe('move-missed');
	});

	it('rejects a Status or non-zero priority Move at the turn boundary', () => {
		for (const [moveId, message] of [
			['oath', 'Move "oath" is a Status move, which is outside Phase 1'],
			['quick-jab', 'Move "quick-jab" has non-zero priority, which is outside Phase 1'],
		] as const) {
			const resolver = new StubResolver();
			const result = CombatTurnFixture.turnWith(resolver, [PLAYER_MOVE, OPPONENT_MOVE, moveId]).resolve(
				CombatScenarioFixture.combatWithKnownMoves(PLAYER, [moveId]),
				[
					CombatInputFixture.declaration(PLAYER, moveId, OPPONENT),
					CombatInputFixture.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
				]
			);

			expect(result.isLeft()).toBe(true);

			if (result.isRight()) {
				continue;
			}

			expect(
				result
					.getLeft()
					.some(
						error =>
							error.reason === 'rejected' &&
							error.path === 'declarations.0.input.moveId' &&
							error.message === message
					)
			).toBe(true);
			expect(resolver.calls).toHaveLength(0);
		}
	});

	it('rejects a Move outside the Phase 1 content set at the turn boundary', () => {
		for (const moveId of ['dragonrage', 'self-bash', 'seismictoss', 'thrash'] as const) {
			const resolver = new StubResolver();
			const combatState = CombatScenarioFixture.combatWithKnownMoves(PLAYER, [moveId]);
			const before = combatState.toPrimitives();
			const result = CombatTurnFixture.turnWith(resolver).resolve(combatState, [
				CombatInputFixture.declaration(PLAYER, moveId, OPPONENT),
				CombatInputFixture.declaration(OPPONENT, OPPONENT_MOVE, PLAYER),
			]);

			expect(result.isLeft()).toBe(true);

			if (result.isRight()) {
				continue;
			}

			expect(
				result
					.getLeft()
					.some(
						error =>
							error.reason === 'rejected' &&
							error.path === 'declarations.0.input.moveId' &&
							(error.message.includes('Phase 1 content set') || error.message.includes('targets'))
					)
			).toBe(true);
			expect(resolver.calls).toHaveLength(0);
			expect(combatState.toPrimitives()).toEqual(before);
			expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
		}
	});

	it('does not resolve anything or consume randomness when a declaration is invalid', () => {
		const resolver = new StubResolver();
		const combatState = CombatScenarioFixture.combat();
		const before = combatState.toPrimitives();
		const result = CombatTurnFixture.turnWith(resolver).resolve(combatState, [
			CombatInputFixture.declaration(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);
		expect(resolver.calls).toHaveLength(0);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('returns the engine failures instead of a partial resolution', () => {
		const resolver = new StubResolver({ rejectedMoveIds: [OPPONENT_MOVE] });
		const combatState = CombatScenarioFixture.combat();
		const before = combatState.toPrimitives();
		const result = CombatTurnFixture.turnWith(resolver).resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('rejected');
		expect(combatState.toPrimitives()).toEqual(before);
	});

	it('does not change the input combat', () => {
		const combatState = CombatScenarioFixture.combat();
		const before = combatState.toPrimitives();
		const result = CombatTurnFixture.turnWith(new StubResolver({ damage: { [PLAYER_MOVE]: 10 } })).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(combatState.toPrimitives()).toEqual(before);
	});
});
