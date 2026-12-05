import type { Combat } from '@pocket-forge/combat/domain';
import { DuelmonCombat, DuelmonCombatHistory, DuelmonCombatReport } from '@pocket-forge/duelmon/domain';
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

const combatWithPlayerUses = (current: number, moveId = SPENT_MOVE): Combat =>
	DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, moveId, current);

const combatWithAllPlayerUsesSpent = (): Combat => {
	const first = combatWithPlayerUses(0, SPENT_MOVE);

	return DuelmonCombatBuilder.withMovePpCurrent(first, PLAYER, OTHER_MOVE, 0);
};

const playerView = (combat: Combat) => {
	const view = DuelmonCombat.fromCombat(combat).combatant(PLAYER);

	if (!view) {
		throw new Error(`Missing combatant "${PLAYER}"`);
	}

	return view;
};

const failureDetails = (result: ReturnType<typeof TurnOrderScenarioBuilder.resolve>) => {
	if (result.isRight()) {
		throw new Error('Expected a rejected turn');
	}

	return result.getLeft().map(error => ({ message: error.message, path: error.path, reason: error.reason }));
};

describe('Move availability product scenarios', () => {
	it('does not let a Move with zero uses be selected', () => {
		const view = playerView(combatWithPlayerUses(0));

		expect(view.isMoveAvailable(SPENT_MOVE)).toBe(false);
		expect(view.availableMoves().map(move => move.id)).toEqual([OTHER_MOVE]);
	});

	it('keeps the other Moves with uses available and listed', () => {
		const view = playerView(combatWithPlayerUses(0));

		expect(view.isMoveAvailable(OTHER_MOVE)).toBe(true);
		expect(view.moves().map(move => move.id)).toEqual([SPENT_MOVE, OTHER_MOVE]);
	});

	it('rejects a declaration of the spent Move with a clear message', () => {
		const result = TurnOrderScenarioBuilder.resolve(combatWithPlayerUses(0), SPENT_MOVE, OPPONENT_MOVE);

		expect(failureDetails(result)).toContainEqual({
			message: 'Move "ember-burst" has no uses left',
			path: 'declarations.0.input.moveId',
			reason: 'rejected',
		});
	});

	it('leaves the combat and the random state intact after the rejection', () => {
		const combat = combatWithPlayerUses(0);
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);
		const second = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);

		expect(combat.toPrimitives()).toEqual(before);
		expect(second.isLeft()).toBe(true);
		expect(failureDetails(second)).toEqual(failureDetails(first));
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, SPENT_MOVE)).toBe(0);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, OTHER_MOVE)).toBe(35);
	});

	it('does not resolve another Move by default', () => {
		const combat = combatWithPlayerUses(0);
		const result = TurnOrderScenarioBuilder.resolve(combat, SPENT_MOVE, OPPONENT_MOVE);

		expect(result.isLeft()).toBe(true);
		expect(failureDetails(result).some(error => error.message.includes(OTHER_MOVE))).toBe(false);
		expect(CombatAccessors.movePpCurrent(combat, PLAYER, OTHER_MOVE)).toBe(35);
	});

	it('resolves the other Move when it is declared explicitly', () => {
		const result = TurnOrderScenarioBuilder.resolve(combatWithPlayerUses(0), OTHER_MOVE, OPPONENT_MOVE);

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
		const combat = combatWithPlayerUses(0);
		const report = DuelmonCombatReport.fromCombat(combat).toString();
		const history = DuelmonCombatHistory.start(combat);

		expect(report).toContain('ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)');
		expect(report).toContain('tackle (Normal / Physical / 35 power, PP 35/35)');
		expect(history.entries()[0]?.text).toContain('ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)');
	});

	it('rejects every declaration and invents no resource Move when no Move is available', () => {
		const combat = combatWithAllPlayerUsesSpent();
		const view = playerView(combat);
		const result = TurnOrderScenarioBuilder.resolve(combat, OTHER_MOVE, OPPONENT_MOVE);

		expect(view.availableMoves()).toEqual([]);
		expect(failureDetails(result)).toContainEqual({
			message: 'Move "tackle" has no uses left',
			path: 'declarations.0.input.moveId',
			reason: 'rejected',
		});
		expect(view.moves().map(move => move.id)).toEqual([SPENT_MOVE, OTHER_MOVE]);
	});
});
