import { CombatMother } from '@pocket-forge/combat/mother/domain';
import { CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { describe, expect, it } from 'bun:test';

import { DrawRule, LastGroupRule, NoOutcomeRule } from '../../support/doubles/completion-rule.fakes';

describe('CombatCompletionHook', () => {
	it('returns a victory outcome for the last group', () => {
		const combat = CombatMother.create();
		const last = combat.groups.at(-1);

		if (!last) {
			throw new Error('Expected the combat to have a group');
		}

		expect(new LastGroupRule().evaluateCompletion(combat)).toEqual(CombatOutcome.victory(last.id));
	});

	it('returns a draw outcome', () => {
		expect(new DrawRule().evaluateCompletion(CombatMother.create())).toEqual(CombatOutcome.draw());
	});

	it('returns undefined while combat continues', () => {
		expect(new NoOutcomeRule().evaluateCompletion(CombatMother.create())).toBeUndefined();
	});
});
