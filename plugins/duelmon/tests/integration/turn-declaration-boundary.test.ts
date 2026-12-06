import { describe, expect, it } from 'bun:test';

import CombatInputBuilder from '../support/builders/combat-input.builders';
import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import { TurnOrderScenarioBuilder } from '../support/builders/turn.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

const PLUGIN = DuelmonCombatBuilder.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const PLAYER_MOVE = 'ember-burst';
const SECOND_PLAYER_MOVE = 'tackle';
const OPPONENT_MOVE = 'aqua-burst';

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
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);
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

		expect(CombatAccessors.failureIds(result.getLeft())).toEqual([
			'rejected at input.moveId: Move "ember-burst" has no uses left',
		]);
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('rejects a turn with a spent Move without mutating the combat or the random state', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(CombatStartBuilder.started(), PLAYER, PLAYER_MOVE, 0);
		const before = combat.toPrimitives();
		const first = TurnOrderScenarioBuilder.resolve(combat, PLAYER_MOVE, OPPONENT_MOVE);
		const second = TurnOrderScenarioBuilder.resolve(combat, PLAYER_MOVE, OPPONENT_MOVE);

		expect(first.isLeft()).toBe(true);
		expect(second.isLeft()).toBe(true);

		if (first.isRight() || second.isRight()) {
			return;
		}

		expect(CombatAccessors.failureIds(first.getLeft())).toEqual([
			'rejected at declarations.0.input.moveId: Move "ember-burst" has no uses left',
		]);
		expect(CombatAccessors.failureIds(second.getLeft())).toEqual(CombatAccessors.failureIds(first.getLeft()));
		expect(combat.toPrimitives()).toEqual(before);
	});
});
