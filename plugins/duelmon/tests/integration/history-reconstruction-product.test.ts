import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatReport } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { HistoryReconstructionBuilder } from '../support/builders/history.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the basic combat history reconstruction (#151).
 *
 * Every scenario goes through the real product path: the dataset catalog and
 * content, `DuelmonCombatStart`, the composed `DuelmonCombatPlugin`, the real
 * action bindings, the real composition and knockout rules, and the real
 * `Gen1UseMoveMechanics`. Nothing in this file replaces the engine, the plugin,
 * the actions, or the recorded history with a double.
 *
 * A complete battle is played from the fixed starting point with a bounded loop
 * and recorded turn by turn. The reconstruction assertions read only the
 * recorded entries and the real final `Combat`; no hidden state is consulted to
 * explain the history.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';
const TACKLE = 'tackle';

describe('Basic combat history reconstruction product scenarios', () => {
	it('reconstructs a complete battle from the history alone', () => {
		const battle = HistoryReconstructionBuilder.play();
		const entries = battle.history.entries();
		const actions = entries.flatMap(entry => (entry.action ? [entry.action] : []));
		const resolvedActions = battle.turns.flatMap(turn => turn.actions);
		const [start] = entries;

		expect(start?.kind).toBe('start');
		expect(start?.combat).toEqual(battle.start.toPrimitives());
		expect(start?.text).toBe(DuelmonCombatReport.fromCombat(battle.start).toString());
		expect(entries.map(entry => entry.kind)).toEqual([
			'start',
			'action',
			'action',
			'action',
			'action',
			'action',
			'action',
			'faint',
			'result',
		]);
		expect(actions.map(action => `${action.actorId}:${action.moveId}:${action.targetId}`)).toEqual(
			resolvedActions.map(action => `${action.actorId}:${action.moveId}:${action.targetId}`)
		);
		expect(actions).toHaveLength(6);
		expect(actions.map(action => [action.damage, action.effectiveness])).toEqual([
			[15, 0.5],
			[42, 2],
			[14, 0.5],
			[41, 2],
			[14, 0.5],
			[44, 2],
		]);

		for (const action of resolvedActions) {
			expect(action.damage).toBeGreaterThan(0);
			expect(action.effectiveness).toBeGreaterThan(0);
		}

		for (const [index, entry] of entries.entries()) {
			if (!entry.action) {
				continue;
			}

			const previous = entries[index - 1];

			if (!previous) {
				throw new Error(`Missing snapshot before action entry ${String(index)}`);
			}

			const resolvedAction = resolvedActions[index - 1];

			if (!resolvedAction) {
				throw new Error(`Missing resolved action before action entry ${String(index)}`);
			}

			const before = CombatAccessors.hpOf(CombatEntity.fromPrimitives(previous.combat), entry.action.targetId);
			const after = CombatAccessors.hpOf(CombatEntity.fromPrimitives(entry.combat), entry.action.targetId);

			expect(after).toBe(Math.max(0, before - (entry.action.damage ?? 0)));
			expect(after).toBeGreaterThanOrEqual(0);
			expect(entry.combat).toEqual(resolvedAction.combat.toPrimitives());
		}

		const faintIndex = entries.findIndex(entry => entry.faint);
		const faint = entries[faintIndex];
		const beforeFaint = entries[faintIndex - 1];

		expect(faintIndex).toBeGreaterThan(0);
		expect(beforeFaint?.kind).toBe('action');
		expect(beforeFaint?.action?.targetId).toBe(faint?.faint?.combatantId);
		expect(faint?.faint).toEqual({ combatantId: PLAYER });
		expect(faint ? CombatAccessors.hpOf(CombatEntity.fromPrimitives(faint.combat), PLAYER) : undefined).toBe(0);
		expect(entries.filter(entry => entry.faint)).toHaveLength(1);

		const resultEntry = entries.at(-1);

		expect(resultEntry?.kind).toBe('result');
		expect(resultEntry?.result).toEqual({ status: 'victory', winnerGroupId: 'opponent' });
		expect(battle.outcome.isVictory() ? battle.outcome.winnerGroupId : undefined).toBe('opponent');
		expect(resultEntry?.combat).toEqual(battle.combat.toPrimitives());
		expect(entries.at(-2)?.kind).toBe('faint');

		const finalCombat = CombatEntity.fromPrimitives(entries.at(-1)?.combat ?? battle.combat.toPrimitives());

		expect(CombatAccessors.hpOf(finalCombat, PLAYER)).toBe(0);
		expect(CombatAccessors.hpOf(finalCombat, OPPONENT)).toBe(61);
		expect(battle.combat.status).toBe('completed');

		const finalTurn = battle.turns.at(-1);

		if (!finalTurn) {
			throw new Error('Expected at least one resolved turn');
		}

		expect(battle.combat.toPrimitives()).toEqual(finalTurn.resolution.combat.toPrimitives());
	});

	it('shows the complete battle in readable chronological order', () => {
		const text = HistoryReconstructionBuilder.play().history.toString();
		const fragments = [
			`${OPPONENT} (aquafin) [Water] HP 104/104`,
			`${PLAYER} acted first with ${PLAYER_MOVE} on ${OPPONENT} (Priority 0, Speed 70 > 48)\nIt dealt 15 damage. It was not very effective.`,
			`${OPPONENT} acted second with ${OPPONENT_MOVE} on ${PLAYER} (Priority 0, Speed 48 < 70)\nIt dealt 42 damage. It was super effective.`,
			'It dealt 44 damage. It was super effective.',
			`${PLAYER} fainted.`,
			'Group "opponent" wins.',
		];
		const positions = fragments.map(fragment => text.indexOf(fragment));

		expect(positions.every(position => position >= 0)).toBe(true);
		expect(positions).toEqual(positions.toSorted((first, second) => first - second));

		const history = HistoryReconstructionBuilder.play().history;

		for (const entry of history.entries()) {
			expect(entry.text).toContain(
				DuelmonCombatReport.fromCombat(CombatEntity.fromPrimitives(entry.combat)).toString()
			);
		}

		for (const excluded of [
			'stat stage',
			'seed',
			'formula',
			'multiplier',
			'level',
			'movePp',
			'attackStage',
			'defenseStage',
			'specialStage',
			'speedStage',
			'accuracyStage',
			'evasionStage',
			'sleepTurns',
			'toxicCounter',
		]) {
			expect(text).not.toContain(excluded);
		}

		expect(history.lines()).toEqual(text.split('\n'));
	});

	it('replays the same start and decisions with the same history and text', () => {
		const first = HistoryReconstructionBuilder.play();
		const second = HistoryReconstructionBuilder.play();

		expect(first.history.toPrimitives()).toEqual(second.history.toPrimitives());
		expect(first.history.toString()).toBe(second.history.toString());
		expect(first.combat.toPrimitives()).toEqual(second.combat.toPrimitives());
	});

	it('records exactly the first action when it completes the battle', () => {
		const battle = HistoryReconstructionBuilder.play({
			combat: HistoryReconstructionBuilder.combat({ opponentHp: 15 }),
		});
		const entries = battle.history.entries();

		expect(battle.turns).toHaveLength(1);
		expect(battle.turns[0]?.actions).toHaveLength(1);
		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'faint', 'result']);
		expect(entries[1]?.action).toEqual({
			actorId: PLAYER,
			damage: 15,
			effectiveness: 0.5,
			moveId: PLAYER_MOVE,
			order: 0,
			priority: 0,
			speed: 70,
			targetId: OPPONENT,
			tieBreak: false,
		});
		expect(entries[2]?.faint).toEqual({ combatantId: OPPONENT });
		expect(entries[3]?.result).toEqual({ status: 'victory', winnerGroupId: 'player' });
		expect(entries.at(-1)?.combat).toEqual(battle.combat.toPrimitives());
	});

	it('records a draw result without inventing a winner or a faint', () => {
		const battle = HistoryReconstructionBuilder.play({
			combat: HistoryReconstructionBuilder.combat({ opponentHp: 40, playerHp: 40 }),
			rules: HistoryReconstructionBuilder.drawRules(),
		});
		const entries = battle.history.entries();

		expect(battle.outcome.isDraw()).toBe(true);
		expect(battle.outcome.isVictory()).toBe(false);
		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'result']);
		expect(entries.some(entry => entry.kind === 'faint')).toBe(false);
		expect(entries.at(-1)?.result).toEqual({ status: 'draw' });
		expect(entries.at(-1)?.result).not.toHaveProperty('winnerGroupId');
		expect(entries.at(-1)?.combat).toEqual(battle.combat.toPrimitives());
		expect(battle.combat.status).toBe('completed');
	});

	it('records no result while the battle is still active', () => {
		const resolved = HistoryReconstructionBuilder.resolveTurn();

		expect(resolved.outcome).toBeUndefined();
		expect(resolved.combat.status).toBe('active');
		expect(resolved.history.entries().map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(resolved.history.entries().some(entry => entry.kind === 'result')).toBe(false);
		expect(resolved.history.entries().at(-1)?.combat).toEqual(resolved.combat.toPrimitives());
	});

	it('records an immune zero-damage action without a faint', () => {
		const resolved = HistoryReconstructionBuilder.resolveTurn({
			combat: HistoryReconstructionBuilder.combat({
				opponentMoveIds: [TACKLE],
				opponentSpeciesId: 'wisp',
				playerMoveIds: [TACKLE],
			}),
			opponentMove: TACKLE,
			playerMove: TACKLE,
		});
		const actions = resolved.history.entries().flatMap(entry => (entry.action ? [entry.action] : []));
		const [playerAction] = actions;

		expect(actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);
		expect(playerAction?.moveId).toBe(TACKLE);
		expect(playerAction?.damage).toBe(0);
		expect(playerAction?.effectiveness).toBe(0);
		expect(resolved.history.entries().some(entry => entry.kind === 'faint')).toBe(false);
		expect(resolved.history.entries()[1]?.text).toContain('It had no effect.');

		const finalCombat = CombatEntity.fromPrimitives(resolved.combat.toPrimitives());

		expect(CombatAccessors.hpOf(finalCombat, OPPONENT)).toBe(110);
	});
});
