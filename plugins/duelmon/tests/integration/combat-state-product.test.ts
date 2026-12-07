import { Combat } from '@pocket-forge/combat/domain';
import {
	DuelmonCombat,
	DuelmonCombatHistory,
	DuelmonCombatReport,
	DuelmonCombatStart,
	DuelmonMove,
} from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import DuelmonCombatStartBuilder from '../support/builders/duelmon-combat-start.builders';
import { CombatBuilder, TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 3 battle state slice (#243).
 *
 * The scenarios start from the real content contract and compose the real
 * `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
 * The non-zero state is written into a started snapshot through the shared
 * builder because the mechanics that move it arrive in stories #233 and #234.
 * The suite covers the initial values, the report and history projection, the
 * complete serialization round trip, the documented stage bounds, and the
 * absence of new mechanics in a resolved turn.
 */

const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const OPPONENT_MOVE = 'aqua-burst';

const INITIAL_STAGES = {
	accuracy: 0,
	attack: 0,
	defense: 0,
	evasion: 0,
	special: 0,
	speed: 0,
} as const;

describe('Gen 1 battle state product scenarios', () => {
	it('starts every combatant with zero stages, no status, and zero counters', () => {
		const combatants = DuelmonCombat.fromCombat(CombatStartBuilder.started()).combatants();

		expect(combatants.map(combatant => combatant.id)).toEqual([PLAYER, OPPONENT]);

		for (const combatant of combatants) {
			expect(combatant.statStages()).toEqual(INITIAL_STAGES);
			expect(combatant.status).toBe('none');
			expect(combatant.sleepTurns).toBe(0);
			expect(combatant.toxicCounter).toBe(0);
		}
	});

	it('provides a stage-changing and a status-applying move for the next stories', () => {
		const catalog = DuelmonCombatStartBuilder.catalog();
		const stageMove = catalog.findMove('growl');
		const statusMove = catalog.findMove('flare');

		if (!stageMove || !statusMove) {
			throw new Error('Expected the fixture to expose the follow-up content');
		}

		expect(DuelmonMove.fromMove(stageMove).changesStages).toBe(true);
		expect(DuelmonMove.fromMove(statusMove).hasSecondaryEffect).toBe(true);
	});

	it('shows the status, counters, and stages in the report and the history', () => {
		const sleeping = DuelmonCombatBuilder.withCombatantAttributes(CombatStartBuilder.started(), PLAYER, {
			attackStage: 2,
			sleepTurns: 3,
			status: 'sleep',
		});
		const toxic = DuelmonCombatBuilder.withCombatantAttributes(sleeping, OPPONENT, {
			status: 'toxic',
			toxicCounter: 5,
		});
		const report = DuelmonCombatReport.fromCombat(toxic);
		const history = DuelmonCombatHistory.start(toxic);
		const [entry] = history.entries();

		expect(report.toString()).toContain('Status: asleep, 3 sleep turns left');
		expect(report.toString()).toContain('Stages: attack +2, defense 0, special 0, speed 0, accuracy 0, evasion 0');
		expect(report.toString()).toContain('Status: badly poisoned, toxic counter 5');
		expect(entry?.text).toBe(report.toString());
		expect(history.toString()).toBe(report.toString());
	});

	it('keeps the complete state through serialization and start validation', () => {
		const combat = DuelmonCombatBuilder.withCombatantAttributes(CombatStartBuilder.started(), PLAYER, {
			defenseStage: -2,
			sleepTurns: 4,
			status: 'sleep',
		});
		const report = DuelmonCombatReport.fromCombat(combat).toString();
		const restored = Combat.fromPrimitives(combat.toPrimitives());
		const started = DuelmonCombatStart.create(combat.toPrimitives(), DuelmonCombatStartBuilder.DEFINITIONS);

		expect(DuelmonCombatReport.fromCombat(restored).toString()).toBe(report);
		expect(started.isRight()).toBe(true);

		if (started.isLeft()) {
			throw new Error('Expected a valid serialized state');
		}

		expect(started.getRight().toPrimitives()).toEqual(combat.toPrimitives());

		const history = DuelmonCombatHistory.start(combat);
		const restoredHistory = DuelmonCombatHistory.fromPrimitives(history.toPrimitives());

		expect(restoredHistory.toString()).toBe(history.toString());
	});

	it('rejects a stage outside -6..+6 at start and saturates it in a raw snapshot', () => {
		for (const stage of [7, -7]) {
			const primitives = CombatStartBuilder.validPrimitives();

			CombatStartBuilder.attributes(primitives)['attackStage'] = stage;

			const rejected = CombatStartBuilder.fromPrimitives(primitives);

			expect(rejected.isLeft()).toBe(true);

			if (rejected.isRight()) {
				throw new Error(`Expected the start to reject stage ${String(stage)}`);
			}

			expect(rejected.getLeft().map(error => error.reason)).toContain('invalid-attribute');
		}

		const accepted = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.attributes(accepted)['attackStage'] = -6;

		expect(CombatStartBuilder.fromPrimitives(accepted).isRight()).toBe(true);

		const high = DuelmonCombatBuilder.withCombatantAttributes(CombatStartBuilder.started(), PLAYER, {
			attackStage: 9,
		});
		const low = DuelmonCombatBuilder.withCombatantAttributes(CombatStartBuilder.started(), PLAYER, {
			attackStage: -9,
		});

		expect(CombatAccessors.combatant(high, PLAYER).attackStage).toBe(6);
		expect(CombatAccessors.combatant(low, PLAYER).attackStage).toBe(-6);
		expect(DuelmonCombatReport.fromCombat(high).toString()).toContain(
			'Stages: attack +6, defense 0, special 0, speed 0, accuracy 0, evasion 0'
		);
		expect(DuelmonCombatReport.fromCombat(low).toString()).toContain(
			'Stages: attack -6, defense 0, special 0, speed 0, accuracy 0, evasion 0'
		);
	});

	it('rejects a status or secondary move before it can apply state', () => {
		for (const [moveId, reason] of [
			['oath', 'is a Status move'],
			['flare', 'has a secondary effect'],
		] as const) {
			const combat = CombatBuilder.combatWithKnownMoves(PLAYER, [moveId]);
			const result = TurnOrderScenarioBuilder.resolve(combat, moveId, OPPONENT_MOVE);

			expect(result.isLeft()).toBe(true);

			if (result.isRight()) {
				throw new Error(`Expected the turn to reject "${moveId}"`);
			}

			expect(CombatAccessors.failureIds(result.getLeft())).toContain(
				`rejected at declarations.0.input.moveId: Move "${moveId}" ${reason}, which is outside Phase 2`
			);
			expect(CombatAccessors.combatant(combat, PLAYER).status).toBe('none');
			expect(CombatAccessors.combatant(combat, PLAYER).statStages()).toEqual(INITIAL_STAGES);
		}
	});

	it('resolves a damaging turn without applying stages or a status', () => {
		const before = CombatStartBuilder.started();
		const result = TurnOrderScenarioBuilder.resolve(before, PLAYER_MOVE, OPPONENT_MOVE);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			throw new Error('Expected the damaging turn to resolve');
		}

		const turn = result.getRight();

		expect(turn.actions.map(action => action.actorId)).toEqual([PLAYER, OPPONENT]);

		for (const combatantId of [PLAYER, OPPONENT]) {
			const initial = CombatAccessors.combatant(before, combatantId);
			const after = CombatAccessors.combatant(turn.resolution.combat, combatantId);

			expect(after.statStages()).toEqual(initial.statStages());
			expect(after.status).toBe(initial.status);
			expect(after.sleepTurns).toBe(initial.sleepTurns);
			expect(after.toxicCounter).toBe(initial.toxicCounter);
		}

		expect(DuelmonCombatReport.fromCombat(turn.resolution.combat).toString()).toContain('Status: healthy');
	});
});
