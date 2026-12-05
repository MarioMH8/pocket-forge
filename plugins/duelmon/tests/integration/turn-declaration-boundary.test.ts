import { describe, expect, it } from 'bun:test';

import CombatInputBuilder from '../support/builders/combat-input.builders';
import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';

const PLUGIN = DuelmonCombatBuilder.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const SECOND_PLAYER_MOVE = 'tackle';
const OPPONENT_MOVE = 'aqua-burst';

const combatWithoutPlayerUses = () =>
	DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);

describe('Turn declaration boundary', () => {
	it('accepts the second known Move of the active combatant without changing the combat', () => {
		const combat = CombatStartBuilder.started();
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings([SECOND_PLAYER_MOVE]),
			combat,
			input: CombatInputBuilder.input(PLAYER, SECOND_PLAYER_MOVE, OPPONENT),
		});

		expect(result.isRight()).toBe(true);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects a Move with no uses left at the resolver boundary', () => {
		const combat = combatWithoutPlayerUses();
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatBuilder.useMoveBindings([PLAYER_MOVE]),
			combat,
			input: CombatInputBuilder.input(PLAYER, PLAYER_MOVE, OPPONENT),
		});

		expect(result.isLeft()).toBe(true);

		if (result.isRight()) {
			return;
		}

		expect(
			result.getLeft().map(error => ({ message: error.message, path: error.path, reason: error.reason }))
		).toEqual([{ message: 'Move "ember-burst" has no uses left', path: 'input.moveId', reason: 'rejected' }]);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects a turn with a spent Move without mutating the combat or the random state', () => {
		const combat = combatWithoutPlayerUses();
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.resolve(combat, PLAYER_MOVE, OPPONENT_MOVE);
		const second = TurnOrderScenarioBuilder.resolve(combat, PLAYER_MOVE, OPPONENT_MOVE);

		expect(first.isLeft()).toBe(true);
		expect(second.isLeft()).toBe(true);

		if (first.isRight() || second.isRight()) {
			return;
		}

		expect(
			first.getLeft().map(error => ({ message: error.message, path: error.path, reason: error.reason }))
		).toEqual([
			{
				message: 'Move "ember-burst" has no uses left',
				path: 'declarations.0.input.moveId',
				reason: 'rejected',
			},
			{
				message: 'Missing declaration for group "player"',
				path: 'declarations',
				reason: 'invalid-input',
			},
		]);
		expect(second.getLeft()).toEqual(first.getLeft());
		expect(combat.toPrimitives()).toEqual(before);
	});
});
