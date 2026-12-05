import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombatHistory } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Integration coverage for the Phase 2 miss history (#196).
 *
 * The scenario resolves a real turn with the real plugin and mechanics, then
 * reads only the recorded entries. The miss entry must come from the real
 * `move-missed` event, carry no damage or effectiveness, explain the miss, and
 * match the successor combat.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const MISSABLE_MOVE = 'ember-spark';
const MISS_SEED = 4;

describe('Phase 2 accuracy history', () => {
	it('records the real miss once and explains it without damage or effectiveness', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 100 },
			playerMoves: [MISSABLE_MOVE],
			seed: MISS_SEED,
		});
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);
		const history = DuelmonCombatHistory.start(combat).recordTurn(turn);
		const entries = history.entries();
		const miss = entries[1];
		const response = entries[2];

		expect(entries.map(entry => entry.kind)).toEqual(['start', 'action', 'action']);
		expect(miss?.action).toMatchObject({
			actorId: PLAYER,
			missed: true,
			moveId: MISSABLE_MOVE,
			targetId: OPPONENT,
		});
		expect(miss?.action?.damage).toBeUndefined();
		expect(miss?.action?.effectiveness).toBeUndefined();
		expect(miss?.text).toContain('It missed.');
		expect(miss?.text).not.toContain('It dealt');
		expect(miss?.text).not.toContain('no effect');
		expect(response?.action?.damage).toBeGreaterThan(0);
		expect(entries.filter(entry => entry.kind === 'action')).toHaveLength(2);
		expect(entries.some(entry => entry.kind === 'faint')).toBe(false);
	});

	it('matches the real successor combat and round-trips through primitives', () => {
		const combat = TurnOrderScenarioBuilder.combat({
			opponent: { speed: 70 },
			player: { speed: 100 },
			playerMoves: [MISSABLE_MOVE],
			seed: MISS_SEED,
		});
		const turn = TurnOrderScenarioBuilder.resolved(combat, MISSABLE_MOVE);
		const history = DuelmonCombatHistory.start(combat).recordTurn(turn);
		const miss = history.entries()[1];
		const missCombat = CombatEntity.fromPrimitives(miss?.combat ?? combat.toPrimitives());

		expect(CombatAccessors.hpOf(missCombat, OPPONENT)).toBe(104);
		expect(CombatAccessors.hpOf(missCombat, PLAYER)).toBe(99);
		expect(DuelmonCombatHistory.fromPrimitives(history.toPrimitives()).toPrimitives()).toEqual(
			history.toPrimitives()
		);
	});
});
