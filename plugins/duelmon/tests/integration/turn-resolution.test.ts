import { CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { describe, expect, it } from 'bun:test';

import CombatInputBuilder from '../support/builders/combat-input.builders';
import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import { CombatBuilder, TurnResolutionBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

describe('Phase 1 turn resolution', () => {
	it('resolves the faster combatant first and the slower one afterwards', () => {
		const result = CombatBuilder.turn().resolve(CombatStartBuilder.started(), CombatBuilder.declarations());

		expect(result.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(result.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('updates the battle state after each action', () => {
		const combatState = CombatStartBuilder.started();
		const engineInstance = CombatBuilder.engine();
		const first = engineInstance
			.resolve(combatState, CombatInputBuilder.input(PLAYER, PLAYER_MOVE, OPPONENT))
			.getRight();
		const second = engineInstance
			.resolve(first.combat, CombatInputBuilder.input(OPPONENT, OPPONENT_MOVE, PLAYER))
			.getRight();
		const result = CombatBuilder.turn().resolve(combatState, CombatBuilder.declarations());

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight().resolution;

		expect(resolution.combat.toPrimitives()).toEqual(second.combat.toPrimitives());
		expect(resolution.events.map(event => event.payload)).toEqual(
			[...first.events, ...second.events].map(event => event.payload)
		);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
	});

	it('resolves exactly the Move declared by each side', () => {
		const result = CombatBuilder.turn().resolve(CombatStartBuilder.started(), CombatBuilder.declarations());

		expect(result.isRight()).toBe(true);
		expect(CombatAccessors.moveUsedPairs(result.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
	});

	it('does not resolve actions outside the declarations', () => {
		const result = CombatBuilder.turn().resolve(CombatStartBuilder.started(), CombatBuilder.declarations());

		expect(result.isRight()).toBe(true);

		const declared = new Set([`${OPPONENT}:${OPPONENT_MOVE}`, `${PLAYER}:${PLAYER_MOVE}`]);

		for (const pair of CombatAccessors.moveUsedPairs(result.getRight().resolution.events)) {
			expect(declared.has(pair)).toBe(true);
		}
	});

	it('resolves an equal priority and Speed tie with the combat random state', () => {
		const playerFirst = CombatBuilder.turn().resolve(
			CombatBuilder.combat({ opponentSpeed: 70, seed: 42 }),
			CombatBuilder.declarations()
		);
		const opponentFirst = CombatBuilder.turn().resolve(
			CombatBuilder.combat({ opponentSpeed: 70, seed: 99 }),
			CombatBuilder.declarations()
		);

		expect(playerFirst.isRight()).toBe(true);
		expect(opponentFirst.isRight()).toBe(true);

		if (playerFirst.isLeft() || opponentFirst.isLeft()) {
			return;
		}

		expect(CombatAccessors.moveUsedPairs(playerFirst.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
		expect(CombatAccessors.moveUsedPairs(opponentFirst.getRight().resolution.events)).toEqual([
			`${OPPONENT}:${OPPONENT_MOVE}`,
			`${PLAYER}:${PLAYER_MOVE}`,
		]);
	});

	it('does not resolve anything or consume randomness when a declaration is invalid', () => {
		const combatState = CombatStartBuilder.started();
		const before = combatState.toPrimitives();
		const result = CombatBuilder.turn().resolve(combatState, [
			CombatInputBuilder.input(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('keeps the engine outcome and stops when an action completes the combat', () => {
		const result = CombatBuilder.turn(TurnResolutionBuilder.knockoutRules()).resolve(
			CombatBuilder.combat({ opponentHp: 1 }),
			CombatBuilder.declarations()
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
		const result = CombatBuilder.turn(TurnResolutionBuilder.drawRules()).resolve(
			CombatBuilder.combat({ opponentHp: 40, playerHp: 40 }),
			CombatBuilder.declarations()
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
		const combatState = CombatBuilder.combat({ opponentHp: 1 });
		const first = CombatBuilder.engine(TurnResolutionBuilder.knockoutRules())
			.resolve(combatState, CombatInputBuilder.input(PLAYER, PLAYER_MOVE, OPPONENT))
			.getRight();
		const result = CombatBuilder.turn(TurnResolutionBuilder.knockoutRules()).resolve(
			combatState,
			CombatBuilder.declarations()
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
		const completed = CombatBuilder.turn(TurnResolutionBuilder.knockoutRules())
			.resolve(CombatBuilder.combat({ opponentHp: 1 }), CombatBuilder.declarations())
			.getRight().resolution;
		const before = completed.combat.toPrimitives();
		const result = CombatBuilder.turn(TurnResolutionBuilder.knockoutRules()).resolve(
			completed.combat,
			CombatBuilder.declarations()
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
