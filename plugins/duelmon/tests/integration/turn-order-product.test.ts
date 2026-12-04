import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombat, DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import CombatInputFixture from '../support/fixtures/combat-input.fixtures';
import { CombatStartFixture } from '../support/fixtures/combat-start.fixtures';
import { CombatScenarioFixture, TurnOrderProductFixture } from '../support/fixtures/turn.fixtures';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 1 turn order (#128).
 *
 * Every scenario starts from the real content contract, composes the real
 * `DuelmonCombatPlugin`, the real action bindings, the real composition and
 * knockout rules, and the real `Gen1UseMoveMechanics`. Nothing in this file
 * replaces the engine, the plugin, or the actions with a double.
 *
 * Phase 1 has no Move priority, no stat stages, no paralysis, and no random
 * tie-break: only the raw `speed` attribute orders the turn. Those behaviours
 * belong to Phase 2 and are not simulated here.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const TACKLE = 'tackle';

describe('Phase 1 turn order product scenarios', () => {
	it('resolves the faster player first and reflects the state after each action', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();

		expect(actions.map(action => `${action.actorId}:${action.moveId}:${action.targetId}`)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}:${OPPONENT}`,
			`${OPPONENT}:${OPPONENT_MOVE}:${PLAYER}`,
		]);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);

		const [first, second] = actions;

		if (!first || !second) {
			throw new Error('Expected two resolved actions');
		}

		expect([CombatAccessors.hpOf(first.combat, PLAYER), CombatAccessors.hpOf(first.combat, OPPONENT)]).toEqual([
			99, 89,
		]);
		expect([CombatAccessors.hpOf(second.combat, PLAYER), CombatAccessors.hpOf(second.combat, OPPONENT)]).toEqual([
			57, 89,
		]);
		expect([
			CombatAccessors.hpOf(resolution.combat, PLAYER),
			CombatAccessors.hpOf(resolution.combat, OPPONENT),
		]).toEqual([57, 89]);
		expect(resolution.combat.status).toBe('active');
	});

	it('resolves the faster opponent first when the opponent has the higher Speed', () => {
		const combatState = CombatScenarioFixture.combat({ opponentSpeed: 100 });
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();

		expect(actions.map(action => action.actorId)).toEqual([OPPONENT, PLAYER]);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([
			`${OPPONENT}:${OPPONENT_MOVE}`,
			`${PLAYER}:${PLAYER_MOVE}`,
		]);

		const [first, second] = actions;

		if (!first || !second) {
			throw new Error('Expected two resolved actions');
		}

		expect([CombatAccessors.hpOf(first.combat, PLAYER), CombatAccessors.hpOf(first.combat, OPPONENT)]).toEqual([
			54, 104,
		]);
		expect([CombatAccessors.hpOf(second.combat, PLAYER), CombatAccessors.hpOf(second.combat, OPPONENT)]).toEqual([
			54, 90,
		]);
		expect(
			TurnOrderProductFixture.recorded(combatState, result)
				.entries()
				.map(entry => entry.action?.actorId ?? entry.kind)
		).toEqual(['start', OPPONENT, PLAYER]);
	});

	it('breaks equal Speed by the documented combat order regardless of the declaration order', () => {
		const inCombatOrder = CombatScenarioFixture.turn().resolve(
			CombatScenarioFixture.combat({ opponentSpeed: 70 }),
			[
				CombatInputFixture.input(OPPONENT, OPPONENT_MOVE, PLAYER),
				CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT),
			]
		);
		const reversedGroups = CombatScenarioFixture.turn().resolve(
			CombatScenarioFixture.combat({ opponentFirst: true, opponentSpeed: 70 }),
			CombatScenarioFixture.declarations()
		);

		expect(inCombatOrder.isRight()).toBe(true);
		expect(reversedGroups.isRight()).toBe(true);

		if (inCombatOrder.isLeft() || reversedGroups.isLeft()) {
			return;
		}

		expect(inCombatOrder.getRight().actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(reversedGroups.getRight().actions.map(action => action.actorId)).toEqual([OPPONENT, PLAYER]);
		expect(CombatAccessors.moveUsedPairs(inCombatOrder.getRight().resolution.events)).toEqual([
			`${PLAYER}:${PLAYER_MOVE}`,
			`${OPPONENT}:${OPPONENT_MOVE}`,
		]);
		expect(CombatAccessors.moveUsedPairs(reversedGroups.getRight().resolution.events)).toEqual([
			`${OPPONENT}:${OPPONENT_MOVE}`,
			`${PLAYER}:${PLAYER_MOVE}`,
		]);
	});

	it('keeps the equal-Speed order across different random seeds', () => {
		const orders = [7, 99].map(seed => {
			const result = CombatScenarioFixture.turn().resolve(
				CombatScenarioFixture.combat({ opponentSpeed: 70, seed }),
				CombatScenarioFixture.declarations()
			);

			expect(result.isRight()).toBe(true);

			return result.isRight() ? result.getRight().actions.map(action => action.actorId) : [];
		});

		expect(orders).toEqual([
			[PLAYER, OPPONENT],
			[PLAYER, OPPONENT],
		]);
	});

	it('is reproducible from the same starting point without mutating the combat', () => {
		const combatState = CombatScenarioFixture.combat({ opponentSpeed: 70 });
		const before = combatState.toPrimitives();
		const first = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());
		const second = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(first.isRight()).toBe(true);
		expect(second.isRight()).toBe(true);

		if (first.isLeft() || second.isLeft()) {
			return;
		}

		expect(first.getRight().resolution.combat.toPrimitives()).toEqual(
			second.getRight().resolution.combat.toPrimitives()
		);
		expect(first.getRight().resolution.events).toEqual(second.getRight().resolution.events);
		expect(TurnOrderProductFixture.recorded(combatState, first).toPrimitives()).toEqual(
			TurnOrderProductFixture.recorded(combatState, second).toPrimitives()
		);
		expect(combatState.toPrimitives()).toEqual(before);
	});

	it('stops after the faster player knocks the opponent out in the first action', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 15 });
		const result = CombatScenarioFixture.turn(TurnOrderProductFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();
		const [first] = actions;
		const history = TurnOrderProductFixture.recorded(combatState, result);

		expect(actions).toHaveLength(1);
		expect(actions.map(action => action.actorId)).toEqual([PLAYER]);
		expect(resolution.combat.status).toBe('completed');
		expect(resolution.outcome?.isVictory()).toBe(true);
		expect(resolution.outcome?.isVictory() ? resolution.outcome.winnerGroupId : undefined).toBe('player');
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
		expect(resolution.events.map(event => event.type)).toEqual(['move-used', 'combat-completed']);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
		expect(resolution.events.some(event => event.payload['attackerId'] === OPPONENT)).toBe(false);
		expect(history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(history.entries()[2]?.faint).toEqual({ combatantId: OPPONENT });
		expect(history.entries()[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'player' });
		expect(history.entries()[1]?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		expect([
			CombatAccessors.hpOf(resolution.combat, PLAYER),
			CombatAccessors.hpOf(resolution.combat, OPPONENT),
		]).toEqual([99, 0]);

		if (!first) {
			throw new Error('Expected the completing action');
		}

		expect(resolution.combat.toPrimitives()).toEqual(first.combat.toPrimitives());
		expect(resolution.combat.randomPocket.toPrimitives()).toEqual(first.combat.randomPocket.toPrimitives());
		expect(
			first.combat
				.toPrimitives()
				.groups.flatMap(group => group.combatants)
				.find(combatant => combatant.id === OPPONENT)?.attributes['movePp']
		).toBeUndefined();
	});

	it('does not resolve or draw randomness for the omitted action after the knockout', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 15 });
		const result = CombatScenarioFixture.turn(TurnOrderProductFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);
		const control = CombatScenarioFixture.turn(TurnOrderProductFixture.knockoutRules()).resolve(
			CombatScenarioFixture.combat({ opponentHp: 16 }),
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);
		expect(control.isRight()).toBe(true);

		if (result.isLeft() || control.isLeft()) {
			return;
		}

		const resolution = result.getRight().resolution;
		const controlResolution = control.getRight().resolution;

		/*
		 * The control keeps the same seed, content, rules, and first action, but
		 * lets the second action resolve. It proves the omitted action would have
		 * emitted an event and advanced the RandomPocket, so their absence after the
		 * knockout is a real guarantee instead of a coincidence.
		 */
		expect(control.getRight().actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(controlResolution.outcome).toBeUndefined();
		expect(controlResolution.combat.status).toBe('active');
		expect(CombatAccessors.moveUsedPairs(controlResolution.events)).toContain(`${OPPONENT}:${OPPONENT_MOVE}`);
		expect(control.getRight().actions[0]?.combat.randomPocket.toPrimitives()).toEqual(
			result.getRight().actions[0]?.combat.randomPocket.toPrimitives()
		);
		expect(controlResolution.combat.randomPocket.toPrimitives()).not.toEqual(
			resolution.combat.randomPocket.toPrimitives()
		);
		expect(resolution.combat.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 2_581_720_956 });

		/*
		 * Phase 1 does not model Move PP (see #125), so the product check for the
		 * omitted action is structural: no action, no event, no history entry, and no
		 * randomness draw. The final snapshot is exactly the first action's successor,
		 * so no attribute of the skipped actor changes.
		 */
		expect(result.getRight().actions).toHaveLength(1);
		expect(TurnOrderProductFixture.recorded(combatState, result).entries()).toHaveLength(4);
		expect(
			CombatEntity.fromPrimitives(resolution.combat.toPrimitives())
				.toPrimitives()
				.groups.flatMap(group => group.combatants)
				.map(combatant => [combatant.id, combatant.attributes['hp']])
		).toEqual([
			[PLAYER, 99],
			[OPPONENT, 0],
		]);
	});

	it('stops after the faster opponent knocks the player out in the first action', () => {
		const combatState = CombatScenarioFixture.combat({ opponentSpeed: 100, playerHp: 42 });
		const result = CombatScenarioFixture.turn(TurnOrderProductFixture.knockoutRules()).resolve(
			combatState,
			CombatScenarioFixture.declarations()
		);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();

		expect(actions.map(action => action.actorId)).toEqual([OPPONENT]);
		expect(resolution.combat.status).toBe('completed');
		expect(resolution.outcome?.isVictory() ? resolution.outcome.winnerGroupId : undefined).toBe('opponent');
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${OPPONENT}:${OPPONENT_MOVE}`]);
		expect([
			CombatAccessors.hpOf(resolution.combat, PLAYER),
			CombatAccessors.hpOf(resolution.combat, OPPONENT),
		]).toEqual([0, 104]);
		const history = TurnOrderProductFixture.recorded(combatState, result);

		expect(history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(history.entries()[2]?.faint).toEqual({ combatantId: PLAYER });
		expect(history.entries()[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'opponent' });
	});

	it('skips the second action when the first leaves the other at zero HP without a completion rule', () => {
		const combatState = CombatScenarioFixture.combat({ opponentHp: 15 });
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const { actions, resolution } = result.getRight();
		const history = TurnOrderProductFixture.recorded(combatState, result);

		expect(actions).toHaveLength(1);
		expect(actions.map(action => action.actorId)).toEqual([PLAYER]);
		expect(resolution.outcome).toBeUndefined();
		expect(resolution.combat.status).toBe('active');
		expect(CombatAccessors.hpOf(resolution.combat, OPPONENT)).toBe(0);
		expect(CombatAccessors.moveUsedPairs(resolution.events)).toEqual([`${PLAYER}:${PLAYER_MOVE}`]);
		expect(resolution.events.some(event => event.payload['attackerId'] === OPPONENT)).toBe(false);
		expect(history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'faint']);
		expect(history.entries()[1]?.action?.actorId).toBe(PLAYER);
		expect(history.entries().at(-1)?.faint).toEqual({ combatantId: OPPONENT });
		expect(history.entries().at(-1)?.combat).toEqual(resolution.combat.toPrimitives());

		const [only] = actions;

		if (!only) {
			throw new Error('Expected one resolved action');
		}

		expect(resolution.combat.toPrimitives()).toEqual(only.combat.toPrimitives());
	});

	it('rejects an absent declaration list without resolving or changing the combat', () => {
		const combatState = CombatStartFixture.started();
		const before = combatState.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, []);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'invalid-input at declarations: A Phase 1 turn requires exactly one declaration per group, received 0',
			'invalid-input at declarations: Missing declaration for group "player"',
			'invalid-input at declarations: Missing declaration for group "opponent"',
		]);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('rejects a missing declaration without resolving or changing the combat', () => {
		const combatState = CombatStartFixture.started();
		const before = combatState.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, [
			CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'invalid-input at declarations: A Phase 1 turn requires exactly one declaration per group, received 1',
			'invalid-input at declarations: Missing declaration for group "opponent"',
		]);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('rejects a duplicated declaration without resolving or changing the combat', () => {
		const combatState = CombatStartFixture.started();
		const before = combatState.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, [
			CombatInputFixture.input(PLAYER, PLAYER_MOVE, OPPONENT),
			CombatInputFixture.input(PLAYER, TACKLE, OPPONENT),
		]);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'invalid-input at declarations.1.input.actorId: Duplicate declaration for actor "player-emberling" (already declared at declarations.0)',
			'invalid-input at declarations: Missing declaration for group "opponent"',
		]);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('rejects an unknown or unknown-to-the-creature Move without resolving', () => {
		for (const [moveId, expected] of [
			[
				'missing-move',
				[
					'invalid-input at declarations.0.input.moveId: Unknown Move "missing-move" in the Duelmon catalog',
					'invalid-input at declarations: Missing declaration for group "player"',
				],
			],
			[
				OPPONENT_MOVE,
				[
					'rejected at declarations.0.input.moveId: Combatant "player-emberling" does not know Move "aqua-burst"',
					'invalid-input at declarations: Missing declaration for group "player"',
				],
			],
		] as const) {
			const combatState = CombatStartFixture.started();
			const before = combatState.toPrimitives();
			const result = CombatScenarioFixture.turn().resolve(
				combatState,
				CombatScenarioFixture.declarations(moveId)
			);

			expect(result.isLeft()).toBe(true);

			if (result.isRight()) {
				continue;
			}

			expect(CombatAccessors.failureIds(result.getLeft())).toEqual(expected);
			expect(combatState.toPrimitives()).toEqual(before);
			expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
		}
	});

	it('rejects an invalid target without resolving or changing the combat', () => {
		const combatState = CombatStartFixture.started();
		const before = combatState.toPrimitives();
		const result = CombatScenarioFixture.turn().resolve(combatState, [
			CombatInputFixture.input(PLAYER, PLAYER_MOVE, PLAYER),
			CombatInputFixture.input(OPPONENT, OPPONENT_MOVE, PLAYER),
		]);

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'invalid-target at declarations.0.input.target.id: Target "player-emberling" is not in the opposing group',
			'invalid-input at declarations: Missing declaration for group "player"',
		]);
		expect(combatState.toPrimitives()).toEqual(before);
		expect(combatState.randomPocket.toPrimitives()).toEqual({ seed: 42, state: 42 });
	});

	it('lets a reader explain the order from the history alone', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const [, first, second] = TurnOrderProductFixture.recorded(combatState, result).entries();

		expect(first?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		expect(second?.action).toEqual({
			actorId: OPPONENT,
			damage: 42,
			effectiveness: 2,
			moveId: OPPONENT_MOVE,
			speed: 48,
			targetId: PLAYER,
			tieBreak: false,
		});

		const explanation = [first?.text ?? '', second?.text ?? ''].join('\n');

		expect(explanation).toContain('(Speed 70 > 48)');
		expect(explanation).toContain('(Speed 48 < 70)');
		expect(first?.text.startsWith(`${PLAYER} acted first with ${PLAYER_MOVE} on ${OPPONENT}`)).toBe(true);
		expect(second?.text.startsWith(`${OPPONENT} acted second with ${OPPONENT_MOVE} on ${PLAYER}`)).toBe(true);
	});

	it('explains an equal-Speed tie from the history alone', () => {
		const combatState = CombatScenarioFixture.combat({ opponentSpeed: 70 });
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const [, first, second] = TurnOrderProductFixture.recorded(combatState, result).entries();

		expect(first?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: true,
		});
		expect(second?.action).toEqual({
			actorId: OPPONENT,
			damage: 42,
			effectiveness: 2,
			moveId: OPPONENT_MOVE,
			speed: 70,
			targetId: PLAYER,
			tieBreak: true,
		});
		expect(first?.text).toContain('(Speed 70 = 70, fixed combat order)');
		expect(second?.text).toContain('(Speed 70 = 70, fixed combat order)');
	});

	it('records the real order, identity, and successor snapshot of every action', () => {
		const combatState = CombatStartFixture.started();
		const result = CombatScenarioFixture.turn().resolve(combatState, CombatScenarioFixture.declarations());

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turnResult = result.getRight();
		const history = DuelmonCombatHistory.start(combatState).recordTurn(turnResult);
		const [start, first, second] = history.entries();

		expect(history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(start?.combat).toEqual(combatState.toPrimitives());
		expect(first?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		expect(second?.action).toEqual({
			actorId: OPPONENT,
			damage: 42,
			effectiveness: 2,
			moveId: OPPONENT_MOVE,
			speed: 48,
			targetId: PLAYER,
			tieBreak: false,
		});
		expect(
			history
				.entries()
				.slice(1)
				.map(entry => entry.action?.actorId)
		).toEqual(turnResult.actions.map(action => action.actorId));
		expect(
			history
				.entries()
				.slice(1)
				.map(entry => entry.action?.actorId)
		).toEqual([...CombatAccessors.eventAttackerIds(turnResult.resolution.events)]);

		const [firstAction, secondAction] = turnResult.actions;

		if (!first || !second || !firstAction || !secondAction) {
			throw new Error('Expected two action entries');
		}

		expect(first.combat).toEqual(firstAction.combat.toPrimitives());
		expect(second.combat).toEqual(secondAction.combat.toPrimitives());
		expect(history.entries().at(-1)?.combat).toEqual(turnResult.resolution.combat.toPrimitives());
		expect(CombatAccessors.hpOf(CombatEntity.fromPrimitives(first.combat), OPPONENT)).toBe(89);
		expect(CombatAccessors.hpOf(CombatEntity.fromPrimitives(first.combat), PLAYER)).toBe(99);
		expect(CombatAccessors.hpOf(CombatEntity.fromPrimitives(second.combat), PLAYER)).toBe(57);
		expect(CombatAccessors.hpOf(CombatEntity.fromPrimitives(second.combat), OPPONENT)).toBe(89);

		expect(first.text.startsWith(`${PLAYER} acted first with ${PLAYER_MOVE} on ${OPPONENT}`)).toBe(true);
		expect(first.text).toContain('(Speed 70 > 48)');
		expect(first.text).toContain('opponent-aquafin (aquafin) [Water] HP 89/104');
		expect(second.text.startsWith(`${OPPONENT} acted second with ${OPPONENT_MOVE} on ${PLAYER}`)).toBe(true);
		expect(second.text).toContain('(Speed 48 < 70)');
		expect(second.text).toContain('player-emberling (emberling) [Fire] HP 57/99');
		expect(second.text).toContain('opponent-aquafin (aquafin) [Water] HP 89/104');

		const primitives = history.toPrimitives();

		expect(DuelmonCombatHistory.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not depend on the declared Move or on speed stages', () => {
		const orders = [
			CombatScenarioFixture.declarations(),
			CombatScenarioFixture.declarations(TACKLE, OPPONENT_MOVE),
			CombatScenarioFixture.declarations(TACKLE, TACKLE),
		].map(list => {
			const result = CombatScenarioFixture.turn().resolve(CombatStartFixture.started(), list);

			expect(result.isRight()).toBe(true);

			return result.isRight() ? result.getRight().actions.map(action => action.actorId) : [];
		});

		expect(orders).toEqual([
			[PLAYER, OPPONENT],
			[PLAYER, OPPONENT],
			[PLAYER, OPPONENT],
		]);

		const staged = CombatScenarioFixture.turn().resolve(
			CombatScenarioFixture.combat({
				opponentAttributes: { speedStage: 6 },
				playerAttributes: { speedStage: -6 },
			}),
			CombatScenarioFixture.declarations()
		);

		expect(staged.isRight()).toBe(true);
		expect(staged.isRight() ? staged.getRight().actions.map(action => action.actorId) : []).toEqual([
			PLAYER,
			OPPONENT,
		]);

		const playerMoves = DuelmonCombat.fromCombat(CombatStartFixture.started())
			.group('player')
			?.activeCombatants()[0]
			?.moves();
		const opponentMoves = DuelmonCombat.fromCombat(CombatStartFixture.started())
			.group('opponent')
			?.activeCombatants()[0]
			?.moves();

		for (const move of [...(playerMoves ?? []), ...(opponentMoves ?? [])]) {
			expect(move.priority).toBe(0);
		}
	});
});
