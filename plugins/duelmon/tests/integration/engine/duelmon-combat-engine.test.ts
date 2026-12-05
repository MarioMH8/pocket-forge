import type { CombatRule } from '@pocket-forge/combat-engine/domain';
import { CombatActionBindingSet, CombatEngine, CombatSetup } from '@pocket-forge/combat-engine/domain';
import { CombatRuleMother } from '@pocket-forge/combat-engine/mother/domain';
import { OneVersusOneCombatRule } from '@pocket-forge/combat-engine/rules';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import CombatAccessors from '../../support/helpers/combat.accessors';

describe('Duelmon combat through CombatEngine', () => {
	it('preserves a modifyAttribute successor across the full composition', () => {
		const composition = OneVersusOneCombatRule.create(
			CombatRuleMother.primitives({
				groupConstraints: { ...OneVersusOneCombatRule.CONSTRAINTS },
			}),
			[...DuelmonCombatBuilder.ATTRIBUTE_DEFINITIONS]
		).getRight();
		const plugin = DuelmonCombatBuilder.plugin();
		const actionBindings = CombatActionBindingSet.create(
			{ bindings: DuelmonCombatBuilder.bindings() },
			plugin.actions
		).getRight();
		const rules: readonly CombatRule[] = [composition];
		const engine = new CombatEngine(CombatSetup.create({ actionBindings, actions: plugin, rules }));
		const combat = DuelmonCombatBuilder.create();
		const before = combat.toPrimitives();

		expect(engine.validateComposition(combat).isRight()).toBe(true);

		const result = engine.resolve(combat, {
			actorId: 'combatant-a',
			moveId: 'move-1',
			target: { id: 'combatant-a', scope: 'combatant' },
		});

		expect(result.isRight()).toBe(true);

		const resolution = result.getRight();

		expect(resolution.outcome).toBeUndefined();
		expect(CombatAccessors.combatantPower(resolution.combat, 'combatant-a')).toBe(35);
		expect(resolution.events).toHaveLength(1);
		expect(resolution.events[0]?.type).toBe('attribute-modified');
		expect(engine.validateComposition(resolution.combat).isRight()).toBe(true);
		expect(combat.toPrimitives()).toEqual(before);
	});
});
