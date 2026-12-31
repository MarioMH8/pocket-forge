import { DuelmonCombat } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';

describe('DuelmonCombat', () => {
	it('exposes the combat id and its groups in order', () => {
		expect(DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat()).id).toBe('combat-1');
		expect(
			DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat())
				.groups()
				.map(group => group.id)
		).toEqual(['player', 'opponent']);
	});

	it('finds a group by id', () => {
		expect(DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat()).group('player')?.id).toBe('player');
		expect(DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat()).group('opponent')?.id).toBe('opponent');
		expect(DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat()).group('missing')).toBeUndefined();
	});

	it('wraps the combatants of every group', () => {
		const duelmonCombat = DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat());

		expect(
			duelmonCombat
				.group('player')
				?.combatants()
				.map(combatant => combatant.id)
		).toEqual(['player-emberling']);
		expect(
			duelmonCombat
				.group('opponent')
				?.combatants()
				.map(combatant => combatant.id)
		).toEqual(['opponent-aquafin']);
	});
});
