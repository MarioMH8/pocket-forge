import { DuelmonCombatMother } from '@pocket-forge/duelmon/mother/domain';
import { describe, expect, it } from 'bun:test';

import CombatInputFixture from '../support/fixtures/combat-input.fixtures';
import { CombatStartFixture } from '../support/fixtures/combat-start.fixtures';

const PLUGIN = DuelmonCombatMother.plugin();
const PLAYER = 'player-emberling';
const OPPONENT = 'opponent-aquafin';
const SECOND_PLAYER_MOVE = 'tackle';

describe('Phase 1 turn declaration boundary', () => {
	it('accepts the second known Move of the active combatant without changing the combat', () => {
		const combat = CombatStartFixture.started();
		const before = combat.toPrimitives();
		const result = PLUGIN.resolve({
			actionBindings: DuelmonCombatMother.useMoveBindings([SECOND_PLAYER_MOVE]),
			combat,
			input: CombatInputFixture.input(PLAYER, SECOND_PLAYER_MOVE, OPPONENT),
		});

		expect(result.isRight()).toBe(true);
		expect(combat.toPrimitives()).toEqual(before);
	});
});
