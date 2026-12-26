import { DuelmonCombatHistory, DuelmonCombatReport } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

/*
 * Product tests for the Phase 2 Move Availability slice (#208).
 *
 * The scenarios start from the real content contract and compose the real
 * `DuelmonCombatPlugin`, action bindings, rules, and `Gen1UseMoveMechanics`.
 * The spent uses are set on the started snapshot through the shared builder to
 * reach zero without running the Move 25 times.
 * The suite covers zero uses, the remaining available Move, the declaration
 * rejection with its message, the intact state and random pocket, the absence of
 * a default Move, the report and history text, and the documented no-resource
 * case.
 */

const PLAYER = 'player-emberling';
const SPENT_MOVE = 'ember-burst';
const OTHER_MOVE = 'tackle';
const OPPONENT_MOVE = 'aqua-burst';

describe('Move availability product scenarios', () => {
	it('does not let a Move with zero uses be selected', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const view = CombatAccessors.combatant(combat, PLAYER);

		expect(view.isMoveAvailable(SPENT_MOVE)).toBe(false);
		expect(view.availableMoves().map(move => move.id)).toEqual([OTHER_MOVE]);
	});

	it('keeps the other Moves with uses available and listed', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const view = CombatAccessors.combatant(combat, PLAYER);

		expect(view.isMoveAvailable(OTHER_MOVE)).toBe(true);
		expect(view.moves().map(move => move.id)).toEqual([SPENT_MOVE, OTHER_MOVE]);
	});

	it('rejects a declaration of the spent Move with a clear message', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const result = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);

		if (result.isRight()) {
			throw new Error('Expected a rejected turn');
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at declarations.0.input.moveId: Move "ember-burst" has no uses left',
		]);
	});

	it('leaves the combat and the random state intact after the rejection', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);
		const second = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);

		if (first.isRight() || second.isRight()) {
			throw new Error('Expected rejected turns');
		}

		expect(combat.toPrimitives()).toEqual(before);
		expect(CombatAccessors.failureIds(second.getLeft())).toEqual(CombatAccessors.failureIds(first.getLeft()));
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, SPENT_MOVE)).toBe(0);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, OTHER_MOVE)).toBe(35);
	});

	it('does not resolve another Move by default', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const result = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);

		if (result.isRight()) {
			throw new Error('Expected a rejected turn');
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at declarations.0.input.moveId: Move "ember-burst" has no uses left',
		]);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, OTHER_MOVE)).toBe(35);
	});

	it('resolves the other Move when it is declared explicitly', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const result = TurnOrderScenarioBuilder.resolve(combat, OTHER_MOVE, OPPONENT_MOVE);

		expect(result.isRight()).toBe(true);

		if (result.isLeft()) {
			return;
		}

		const turn = result.getRight();

		expect(turn.actions.map(action => action.moveId)).toContain(OTHER_MOVE);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, OTHER_MOVE)).toBe(34);
		expect(CombatAccessors.movePpCurrent(turn.resolution.combat, PLAYER, SPENT_MOVE)).toBe(0);
	});

	it('marks the spent Move in the report and the history', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, SPENT_MOVE, 0);
		const report = DuelmonCombatReport.fromCombat(combat).toString();
		const history = DuelmonCombatHistory.start(combat);

		expect(report).toContain('ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)');
		expect(report).toContain('tackle (Normal / Physical / 35 power, PP 35/35)');
		expect(history.entries()[0]?.text).toContain('ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)');
	});

	it('rejects every declaration and invents no resource Move when no Move is available', () => {
		const withoutPlayerMove = DuelmonCombatBuilder.withMovePpCurrent(
			CombatStartBuilder.started(),
			PLAYER,
			SPENT_MOVE,
			0
		);
		const combat = DuelmonCombatBuilder.withMovePpCurrent(withoutPlayerMove, PLAYER, OTHER_MOVE, 0);
		const view = CombatAccessors.combatant(combat, PLAYER);
		const result = TurnOrderScenarioBuilder.resolve(combat, OTHER_MOVE, OPPONENT_MOVE);

		expect(view.availableMoves()).toEqual([]);
		expect(view.moves().map(move => move.id)).toEqual([SPENT_MOVE, OTHER_MOVE]);

		if (result.isRight()) {
			throw new Error('Expected a rejected turn');
		}

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at declarations.0.input.moveId: Move "tackle" has no uses left',
		]);
	});
});
