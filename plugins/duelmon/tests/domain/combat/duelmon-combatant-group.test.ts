import { CombatantGroup } from '@pocket-forge/combat/domain';
import { DuelmonCombatantGroup } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { CombatantGroupBuilder } from '../../support/builders/view.builders';

describe('DuelmonCombatantGroup', () => {
	it('exposes the group id and its active subset', () => {
		const view = CombatantGroupBuilder.group();

		expect(view.id).toBe('player');
		expect(view.activeCombatantIds).toEqual(['player-emberling']);
		expect(view.activeCombatants().map(combatant => combatant.id)).toEqual(['player-emberling']);
	});

	it('exposes every combatant in order', () => {
		expect(
			CombatantGroupBuilder.group()
				.combatants()
				.map(combatant => combatant.id)
		).toEqual(['player-emberling']);
		expect(
			CombatantGroupBuilder.group(1)
				.combatants()
				.map(combatant => combatant.id)
		).toEqual(['opponent-aquafin']);
	});

	it('finds a combatant by id', () => {
		expect(CombatantGroupBuilder.group().combatant('player-emberling')?.id).toBe('player-emberling');
		expect(CombatantGroupBuilder.group().combatant('missing')).toBeUndefined();
	});

	it('throws when the active subset is missing', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const first = primitives.groups[0];

		if (!first) {
			throw new Error('Missing group');
		}

		const view = DuelmonCombatantGroup.fromGroup(CombatantGroup.fromPrimitives({ ...first, attributes: {} }));

		expect(() => view.activeCombatantIds).toThrow();
	});
});
