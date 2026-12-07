import { DuelmonCombat, DuelmonCombatHistory, DuelmonCombatReport } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import { CombatStartBuilder, CombatStartContentBuilder } from '../support/builders/combat-start.builders';
import { CombatStateAccessors } from '../support/helpers/combat-state.accessors';

describe('Combat start product scenarios', () => {
	it('starts a valid one-on-one combat with two minimum-set creatures', () => {
		const combat = DuelmonCombat.fromCombat(CombatStartBuilder.started());

		expect(combat.id).toBe('combat-1');
		expect(combat.groups().map(combatGroup => combatGroup.id)).toEqual(['player', 'opponent']);

		const player = CombatStartBuilder.requireGroup(combat, 'player');
		const opponent = CombatStartBuilder.requireGroup(combat, 'opponent');
		const playerCombatant = CombatStartBuilder.requireActiveCombatant(player);
		const opponentCombatant = CombatStartBuilder.requireActiveCombatant(opponent);

		expect(player.activeCombatantIds).toEqual(['player-emberling']);
		expect(opponent.activeCombatantIds).toEqual(['opponent-aquafin']);

		expect(playerCombatant.id).toBe('player-emberling');
		expect(playerCombatant.species().id).toBe('emberling');
		expect(playerCombatant.species().types).toEqual(['Fire']);
		expect([playerCombatant.hp, playerCombatant.maxHp]).toEqual([99, 99]);
		expect(playerCombatant.moves().map(move => move.id)).toEqual(['ember-burst', 'tackle']);

		expect(opponentCombatant.id).toBe('opponent-aquafin');
		expect(opponentCombatant.species().id).toBe('aquafin');
		expect(opponentCombatant.species().types).toEqual(['Water']);
		expect([opponentCombatant.hp, opponentCombatant.maxHp]).toEqual([104, 104]);
		expect(opponentCombatant.moves().map(move => move.id)).toEqual(['aqua-burst', 'tackle']);
	});

	it('renders the started state as readable text', () => {
		const text = DuelmonCombatReport.fromCombat(CombatStartBuilder.started()).toString();

		expect(text).toContain('player-emberling (emberling) [Fire] HP 99/99');
		expect(text).toContain('opponent-aquafin (aquafin) [Water] HP 104/104');
		expect(text).toContain('ember-burst (Fire / Special / 40 power, PP 25/25)');
		expect(text).toContain('aqua-burst (Water / Special / 40 power, PP 25/25)');
		expect(text).toContain('tackle (Normal / Physical / 35 power, PP 35/35)');
	});

	it('rejects incomplete content with a clear message and no combat', () => {
		const request = CombatStartBuilder.validRequest();

		CombatStartContentBuilder.combatant(request, 0).moveIds = ['ember-burst', 'missing'];

		const result = CombatStartBuilder.fromContent(request);

		expect(result.isLeft()).toBe(true);

		const [error] = result.getLeft();

		expect(error?.reason).toBe('unknown-move');
		expect(error?.path).toBe('groups.0.combatants.0.creature.moves.1');
		expect(error?.message).toContain('Unknown move "missing"');
	});

	it('rejects a loadout without moves', () => {
		const request = CombatStartBuilder.validRequest();

		CombatStartContentBuilder.combatant(request, 0).moveIds = [];

		const result = CombatStartBuilder.fromContent(request);

		expect(result.isLeft()).toBe(true);

		const [error] = result.getLeft();

		expect(error?.reason).toBe('missing-moves');
		expect(error?.path).toBe('groups.0.combatants.0.creature.moves');
		expect(error?.message).toContain('at least one move');
	});

	it('rejects out-of-phase content without a partial combat', () => {
		for (const [moveId, unsupported] of [
			['oath', 'Status move'],
			['flare', 'secondary effect'],
		] as const) {
			const request = CombatStartBuilder.validRequest();

			CombatStartContentBuilder.combatant(request, 0).moveIds = [moveId];

			const result = CombatStartBuilder.fromContent(request);

			expect(result.isLeft()).toBe(true);

			const [error] = result.getLeft();

			expect(error?.reason).toBe('unsupported-move');
			expect(error?.path).toBe('groups.0.combatants.0.creature.moves.0');
			expect(error?.message).toContain(moveId);
			expect(error?.message).toContain(unsupported);
			expect(error?.message).toContain('outside Phase 2');
		}
	});

	it('exposes only the defined combat state', () => {
		const combat = DuelmonCombat.fromCombat(CombatStartBuilder.started());
		const combatants = combat.groups().flatMap(combatGroup => combatGroup.combatants());

		expect(combatants).toHaveLength(2);

		for (const combatantView of combatants) {
			expect(Object.keys(combatantView.attributes).toSorted((left, right) => left.localeCompare(right))).toEqual([
				...CombatStateAccessors.attributeKeys(),
			]);
			expect(combatantView.status).toBe('none');
			expect(combatantView.movePp().entries).toHaveLength(combatantView.moves().length);
			expect(combatantView.movePp().entries.map(entry => entry.moveId)).toEqual(
				combatantView.moves().map(move => move.id)
			);

			for (const move of combatantView.moves()) {
				expect(move.isStatus).toBe(false);
				expect(move.hasPrimaryStatus).toBe(false);
				expect(move.hasVolatileStatus).toBe(false);
				expect(move.hasSecondaryEffect).toBe(false);
				expect(move.changesStages).toBe(false);
				expect(move.drains).toBe(false);
				expect(move.recoils).toBe(false);
				expect(move.isMultiHit).toBe(false);
				expect(move.hasHighCritRatio).toBe(false);
				expect(move.accuracy).toBe(100);
				expect(move.priority).toBe(0);
			}
		}
	});

	it('renders the battle state without internal details', () => {
		const combat = CombatStartBuilder.started();
		const text = DuelmonCombatReport.fromCombat(combat).toString();
		const historyText = DuelmonCombatHistory.start(combat).entries()[0]?.text;

		expect(text).toContain('Status: none, sleep turns 0, toxic counter 0');
		expect(text).toContain('Stages: attack 0, defense 0, special 0, speed 0, accuracy 0, evasion 0');
		expect(historyText).toContain('Status: none, sleep turns 0, toxic counter 0');
		expect(historyText).toContain('Stages: attack 0, defense 0, special 0, speed 0, accuracy 0, evasion 0');

		for (const detail of [
			'priority',
			'seed',
			'level',
			'movePp',
			'attackStage',
			'defenseStage',
			'specialStage',
			'speedStage',
			'accuracyStage',
			'evasionStage',
			'sleepTurns',
			'toxicCounter',
		]) {
			expect(text).not.toContain(detail);
			expect(historyText).not.toContain(detail);
		}
	});

	it('records the start in the history from the same combat', () => {
		const combat = CombatStartBuilder.started();
		const history = DuelmonCombatHistory.start(combat);
		const entries = history.entries();

		expect(entries).toHaveLength(1);

		const [entry] = entries;

		expect(entry?.kind).toBe('start');
		expect(entry?.combat).toEqual(combat.toPrimitives());
		expect(entry?.text).toBe(DuelmonCombatReport.fromCombat(combat).toString());
		expect(history.toPrimitives().entries).toHaveLength(1);
	});
});
