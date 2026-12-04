import { CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { describe, expect, it } from 'bun:test';

import CombatInputFixture from '../support/fixtures/combat-input.fixtures';
import { CombatStartFixture } from '../support/fixtures/combat-start.fixtures';
import { CombatScenarioFixture, TurnResolutionFixture } from '../support/fixtures/turn.fixtures';
import CombatAccessors from '../support/helpers/combat.accessors';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

describe('Phase 1 turn resolution', () => {
	it('resolves the faster combatant first and the slower one afterwards', () => {
		const result = CombatScenarioFixture.turn().resolve(
			CombatStartFixture.started(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(result.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('updates the battle state after each action', () => {
		const combatState = CombatStartFixture.started();
		const engineInstance = CombatScenarioFixture.engine();
		const first = engineInstance
			.resolve(combatState, CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT))
			.getRight();
		const second = engineInstance
			.resolve(first.combat, CombatInputFixture.input(OPPONENT, OPPONENT_MOVE, PLAYER))
			.getRight();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight().resolution;

		expect(resolution.combat.toPrimitives()).toEqual(second.combat.toPrimitives());
		expect(resolution.events.map(event => event.payload)).toEqual(
			[...first.events, ...second.events].map(event => event.payload)
		);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
	});

	it('resolves exactly the Move declared by each side', () => {
		const result = CombatScenarioFixture.turn().resolve(
			CombatStartFixture.started(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(result.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('does not resolve actions outside the declarations', () => {
		const result = CombatScenarioFixture.turn().resolve(
			CombatStartFixture.started(),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		const declared = new Set([`${OPPONENT}:${OPPONENT_MOVE}`, `${PLAYER}:${PLAYER_MOVE}`]);

		for (const pair of CombatAccessors.moveUsedPairs(result.getRight().resolution.events)) {
			expect(declared.has(pair)).toBe(true);
		}
	});

	it('applies the fixed tie order when both combatants have the same Speed', () => {
		const inCombatOrder = CombatScenarioFixture.turn().resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70 }),
			CombatScenarioFixture.declarations()
		);

		expect(inCombatOrder.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(inCombatOrder.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);

		const reversedGroups = CombatScenarioFixture.turn().resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70, playerFirst: false }),
			CombatScenarioFixture.declarations()
		);

		expect(reversedGroups.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(reversedGroups.getRight().resolution.events)).toEqual([
			`${OPPONENT}:${OPPONENT_MOVE}`,
			`${PLAYER}:${PLAYER_MOVE}`,
		]);
	});

	it('does not resolve anything or consume randomness when a declaration is invalid', () => {
		const combatState = CombatStartFixture.started();
		const before = combatState.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, [
			CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('keeps the engine outcome and stops when an action completes the combat', () => {
		const result = CombatScenarioFixture.turn(TurnResolutionFixture.knockoutRules()).resolve(
			CombatScenarioFixture.combat({ opponentHp: 1 }),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight().resolution;

		expect(resolution.combat.status).toBe('completed');
		expect(resolution.outcome).toEqual(CombatOutcome.victory('player'));
		expect(resolution.events.map(event => event.type)).toEqual(['move-used', 'combat-completed']);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
	});

	it('keeps a draw outcome without a winner and stops the turn', () => {
		const result = CombatScenarioFixture.turn(TurnResolutionFixture.drawRules()).resolve(
			CombatScenarioFixture.combat({ opponentHp: 40, playerHp: 40 }),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();

		expect(actions.map(action => action.actorId)).toEqual([PLAYER]);
		expect(resolution.combat.status).toBe('completed');
		expect(resolution.outcome).toEqual(CombatOutcome.draw());
		expect(resolution.outcome?.isDraw()).toBe(true);
		expect(resolution.outcome?.isVictory()).toBe(false);
		expect(resolution.events.map(event => event.type)).toEqual(['move-used', 'combat-completed']);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
		expect(resolution.events.some(event => event.payload['attackerId'] === OPPONENT)).toBe(false);
	});

	it('stops after the first action without resolving, emitting events for, or drawing randomness for the second', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 1 });
		const first = CombatScenarioFixture.engine(TurnResolutionFixture.knockoutRules())
			.resolve(combatState, CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT))
			.getRight();
		const result = CombatScenarioFixture.turn(TurnResolutionFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight().resolution;

		expect(resolution.combat.status).toBe('completed');
		expect(resolution.combat.toPrimitives()).toEqual(first.combat.toPrimitives());
		expect(resolution.combat.randomPocket.toPrimitives()).toEqual(first.combat.randomPocket.toPrimitives());
		expect(resolution.combat.randomPocket.toPrimitives()).not.toEqual({ seed: 42, state: 42 });
		expect(resolution.outcome).toEqual(CombatOutcome.victory('player'));
		expect(resolution.outcome?.isVictory() ? resolution.outcome.winnerGroupId : undefined).toBe('player');
		expect(resolution.events.map(event => event.payload)).toEqual(first.events.map(event => event.payload));
		expect(resolution.events.map(event => event.type)).toEqual(['move-used', 'combat-completed']);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
		expect(resolution.events.some(event => event.payload['attackerId'] === OPPONENT)).toBe(false);
	});

	it('rejects a turn over a completed combat without resolving or drawing randomness', () => {
		const completed = CombatScenarioFixture.turn(TurnResolutionFixture.knockoutRules())
			.resolve(CombatScenarioFixture.combat({ opponentHp: 1 }), CombatScenarioFixture.declarations())
			.getRight().resolution;
		const before = completed.combat.toPrimitives();
		const result = CombatScenarioFixture.turn(TurnResolutionFixture.knockoutRules()).resolve(
			completed.combat,
			CombatScenarioFixture.declarations()
		);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(result.getLeft()[0]?.reason).toBe('combat-not-active');
		expect(completed.combat.toPrimitives()).toEqual(before);
		expect(completed.combat.status).toBe('completed');
	});
});
