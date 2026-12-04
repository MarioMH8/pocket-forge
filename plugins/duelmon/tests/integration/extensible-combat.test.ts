import { CombatActionBindingSet, CombatOutcome } from '@pocket-forge/combat-engine/domain';
import { OneVersusOneCombatRule, ThresholdCombatCompletionRule } from '@pocket-forge/combat-engine/rules';
import { ModifyAttributeAction, ModifyAttributeConfig } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { ExtensibleCombatBuilder } from '../support/builders/action.builders';
import CombatInputBuilder from '../support/builders/combat-input.builders';
import DuelmonCombatBuilder from '../support/builders/duelmon-combat.builders';
import CombatAccessors from '../support/helpers/combat.accessors';

const MOVE_2_INPUT = {
	actorId: 'combatant-a',
	moveId: 'move-2',
	target: { id: 'group-a', scope: 'group' },
} as const;

const MOVE_1_INPUT = CombatInputBuilder.input('combatant-a', 'move-1', 'combatant-a');

describe('Extensible combat scenario', () => {
	it('hydrates the authored rules and builds the action bindings and completion rule', () => {
		const composition = ExtensibleCombatBuilder.createCompositionRule();

		expect(composition).toBeInstanceOf(OneVersusOneCombatRule);
		expect(composition).toMatchObject({ groupConstraints: OneVersusOneCombatRule.CONSTRAINTS });

		const plugin = DuelmonCombatBuilder.plugin();
		const actionBindingsResult = CombatActionBindingSet.create(
			{ bindings: ExtensibleCombatBuilder.bindings() },
			plugin.actions
		);

		expect(actionBindingsResult.isRight()).toBe(true);

		const actionBindings = actionBindingsResult.getRight();

		expect(actionBindings.bindings).toHaveLength(2);
		expect(actionBindings.find('move-1')?.actionId).toBe(ModifyAttributeAction.ID);
		expect(actionBindings.find('move-1')?.config.toPrimitives()[ModifyAttributeConfig.KEYS.scope]).toBe(
			'combatant'
		);
		expect(actionBindings.find('move-2')?.config.toPrimitives()[ModifyAttributeConfig.KEYS.scope]).toBe('group');
		expect(actionBindings.find('move-2')?.config.toPrimitives()[ModifyAttributeConfig.KEYS.probability]).toBe(1);

		const completion = ExtensibleCombatBuilder.createCompletionRule();

		expect(completion).toBeInstanceOf(ThresholdCombatCompletionRule);
	});

	it('rejects an unknown target without mutating the initial combat', () => {
		const { engine } = ExtensibleCombatBuilder.compose();
		const combat = DuelmonCombatBuilder.create();
		const before = combat.toPrimitives();

		const result = engine.resolve(combat, {
			actorId: 'combatant-a',
			moveId: 'move-2',
			target: { id: 'missing-group', scope: 'group' },
		});

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('invalid-target');
		expect(combat.toPrimitives()).toEqual(before);
	});

	it('replays a probabilistic modification from the same combat and RandomPocket state', () => {
		const { engine } = ExtensibleCombatBuilder.compose();
		const combat = DuelmonCombatBuilder.create();
		const initialRandomPocket = combat.randomPocket.toPrimitives();

		const first = engine.resolve(combat, MOVE_2_INPUT);
		const second = engine.resolve(combat, MOVE_2_INPUT);

		expect(first.isRight()).toBe(true);
		expect(second.isRight()).toBe(true);

		const firstResolution = first.getRight();
		const secondResolution = second.getRight();

		expect(firstResolution.events).toEqual(secondResolution.events);
		expect(firstResolution.combat.randomPocket.toPrimitives()).toEqual(
			secondResolution.combat.randomPocket.toPrimitives()
		);
		expect(firstResolution.combat.randomPocket.toPrimitives()).not.toEqual(initialRandomPocket);
		expect(CombatAccessors.groupPower(firstResolution.combat, 'group-a')).toBe(45);
		expect(CombatAccessors.combatPower(firstResolution.combat)).toBe(50);
	});

	it('crosses the completion threshold with attributes at combat, group, and combatant level', () => {
		const { engine } = ExtensibleCombatBuilder.compose();
		const combat = DuelmonCombatBuilder.create();

		const moved = engine.resolve(combat, MOVE_2_INPUT);

		expect(moved.isRight()).toBe(true);

		const activeCombat = moved.getRight().combat;
		const before = activeCombat.toPrimitives();

		const result = engine.resolve(activeCombat, MOVE_1_INPUT);

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight();

		expect(resolution.combat.status).toBe('completed');
		expect(resolution.outcome).toEqual(CombatOutcome.victory('group-a'));
		expect(resolution.events.map(event => event.type)).toEqual(['attribute-modified', 'combat-completed']);
		expect(resolution.events.map(event => event.sequence)).toEqual([1, 2]);
		expect(resolution.events[1]?.payload).toEqual({ status: 'victory', winnerGroupId: 'group-a' });
		expect(CombatAccessors.combatantPower(resolution.combat, 'combatant-a')).toBe(5);
		expect(CombatAccessors.groupPower(resolution.combat, 'group-a')).toBe(45);
		expect(CombatAccessors.combatPower(resolution.combat)).toBe(50);
		expect(activeCombat.toPrimitives()).toEqual(before);
	});

	it('rejects a resolution after completion without producing a successor', () => {
		const { engine } = ExtensibleCombatBuilder.compose();
		const moved = engine.resolve(DuelmonCombatBuilder.create(), MOVE_2_INPUT).getRight();
		const completed = engine.resolve(moved.combat, MOVE_1_INPUT).getRight();
		const before = completed.combat.toPrimitives();

		const result = engine.resolve(completed.combat, MOVE_1_INPUT);

		expect(result.isLeft()).toBe(true);
		expect(result.getLeft()[0]?.reason).toBe('combat-not-active');
		expect(completed.combat.toPrimitives()).toEqual(before);
	});
});
