import { CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { describe, expect, it } from 'bun:test';

import { CompletionBuilder, RulesBuilder } from '../support/builders/rules.builders';

const BOUNDARY = 30;

describe('ThresholdCombatCompletionRule.evaluateCompletion', () => {
	it('returns no outcome before the boundary', () => {
		const outcome = CompletionBuilder.rule({ comparison: 'lt', threshold: BOUNDARY }).evaluateCompletion(
			RulesBuilder.builtInCombat()
		);

		expect(outcome).toBeUndefined();
	});

	it('rewards the threshold group when it reaches an inclusive boundary', () => {
		const outcome = CompletionBuilder.rule({
			comparison: 'lte',
			threshold: BOUNDARY,
			winnerPolicy: 'threshold-group',
		}).evaluateCompletion(RulesBuilder.builtInCombat());

		expect(outcome).toEqual(CombatOutcome.victory('group-a'));
	});

	it('rewards the opposing group when the threshold group reaches an inclusive boundary', () => {
		const outcome = CompletionBuilder.rule({
			comparison: 'lte',
			threshold: BOUNDARY,
			winnerPolicy: 'opposing-group',
		}).evaluateCompletion(RulesBuilder.builtInCombat());

		expect(outcome).toEqual(CombatOutcome.victory('group-b'));
	});

	it('rewards the threshold group when it exceeds an exclusive boundary', () => {
		const outcome = CompletionBuilder.rule({
			comparison: 'gt',
			threshold: BOUNDARY,
			winnerPolicy: 'threshold-group',
		}).evaluateCompletion(RulesBuilder.builtInCombat());

		expect(outcome).toEqual(CombatOutcome.victory('group-b'));
	});

	it('draws when both groups satisfy an inclusive boundary', () => {
		const combat = RulesBuilder.builtInCombat();

		expect(
			CompletionBuilder.rule({
				comparison: 'gte',
				threshold: BOUNDARY,
				winnerPolicy: 'threshold-group',
			}).evaluateCompletion(combat)
		).toEqual(CombatOutcome.draw());
		expect(
			CompletionBuilder.rule({
				comparison: 'gte',
				threshold: BOUNDARY,
				winnerPolicy: 'opposing-group',
			}).evaluateCompletion(combat)
		).toEqual(CombatOutcome.draw());
	});

	it('skips a combatant without the observed attribute', () => {
		const combat = CompletionBuilder.withCombatantPower(
			RulesBuilder.builtInCombat(),
			{ 'combatant-a': 5 },
			'combatant-b'
		);
		const outcome = CompletionBuilder.rule({ comparison: 'lte', threshold: 10 }).evaluateCompletion(combat);

		expect(outcome).toEqual(CombatOutcome.victory('group-a'));
	});

	it('skips a non-numeric observed attribute value', () => {
		const combat = CompletionBuilder.withCombatantPower(RulesBuilder.builtInCombat(), {
			'combatant-a': 'high',
			'combatant-b': 5,
		});
		const outcome = CompletionBuilder.rule({ comparison: 'lte', threshold: 10 }).evaluateCompletion(combat);

		expect(outcome).toEqual(CombatOutcome.victory('group-b'));
	});

	it('does not mutate the evaluated combat', () => {
		const combat = RulesBuilder.builtInCombat();
		const before = combat.toPrimitives();

		CompletionBuilder.rule({ comparison: 'lte', threshold: BOUNDARY }).evaluateCompletion(combat);

		expect(combat.toPrimitives()).toEqual(before);
	});
});
