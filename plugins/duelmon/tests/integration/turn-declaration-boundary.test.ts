import { describe, expect, it } from 'bun:test';

import CombatInputBuilder from '../support/builders/combat-input.builders';
import { CombatStartBuilder } from '../support/builders/combat-start.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';

const PLUGIN = DuelmonCombatBuilder.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const SECOND_PLAYER_MOVE = 'tackle';

describe('Phase 1 turn declaration boundary', () => {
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
});
