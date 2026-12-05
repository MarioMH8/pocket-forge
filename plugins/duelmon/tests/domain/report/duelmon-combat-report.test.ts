import type { AttributeRecord } from '@pocket-forge/attribute/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCombat, DuelmonCombatReport, DuelmonCombatStart } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';

const EXPECTED_LINES = [
	'Combat "combat-1"',
	'',
	'Group "player" (active: player-emberling)',
	'  * player-emberling (emberling) [Fire] HP 99/99',
	'      - ember-burst (Fire / Special / 40 power, PP 25/25)',
	'      - tackle (Normal / Physical / 35 power, PP 35/35)',
	'',
	'Group "opponent" (active: opponent-aquafin)',
	'  * opponent-aquafin (aquafin) [Water] HP 104/104',
	'      - aqua-burst (Water / Special / 40 power, PP 25/25)',
	'      - tackle (Normal / Physical / 35 power, PP 35/35)',
];

describe('DuelmonCombatReport', () => {
	it('renders the initial HP, active combatant, types, moves, and PP', () => {
		expect(DuelmonCombatReport.fromCombat(DuelmonCombatStartBuilder.combat()).lines()).toEqual(EXPECTED_LINES);
	});

	it('joins the lines into a readable text', () => {
		expect(DuelmonCombatReport.fromCombat(DuelmonCombatStartBuilder.combat()).toString()).toBe(
			EXPECTED_LINES.join('\n')
		);
	});

	it('builds from an existing Duelmon Combat view', () => {
		const combat = DuelmonCombat.fromCombat(DuelmonCombatStartBuilder.combat());

		expect(DuelmonCombatReport.fromDuelmonCombat(combat).lines()).toEqual(EXPECTED_LINES);
	});

	it('does not render information outside Phase 2', () => {
		const text = DuelmonCombatReport.fromCombat(DuelmonCombatStartBuilder.combat()).toString();

		for (const excluded of ['accuracy', 'priority', 'status', 'seed', 'attack', 'defense', 'speed', 'level']) {
			expect(text).not.toContain(excluded);
		}

		for (const stat of ['48', '50', '57', '65', '70']) {
			expect(text).not.toContain(stat);
		}
	});

	it('renders the current PP when it is below the maximum', () => {
		const primitives = structuredClone(DuelmonCombatStartBuilder.primitives());
		const player = primitives.groups
			.flatMap(groupEntry => groupEntry.combatants)
			.find(combatantEntry => combatantEntry.id === 'player-emberling');
		const movePp = player?.attributes['movePp'];

		expect(Array.isArray(movePp)).toBe(true);

		if (!Array.isArray(movePp)) {
			return;
		}

		const records = movePp as AttributeRecord[];
		const [first] = records;

		if (!first) {
			return;
		}

		records[0] = { ...first, current: 24 };

		const text = DuelmonCombatReport.fromCombat(CombatEntity.fromPrimitives(primitives)).toString();

		expect(text).toContain('ember-burst (Fire / Special / 40 power, PP 24/25)');
	});

	it('keeps the previous Move line for a combat without Move PP', () => {
		const primitives = structuredClone(DuelmonCombatStartBuilder.primitives());

		for (const groupEntry of primitives.groups) {
			for (const combatantEntry of groupEntry.combatants) {
				delete combatantEntry.attributes['movePp'];
			}
		}

		const lines = DuelmonCombatReport.fromCombat(CombatEntity.fromPrimitives(primitives)).lines();

		expect(lines).toContain('      - ember-burst (Fire / Special / 40 power)');
	});

	it('is deterministic for the same combat state', () => {
		expect(DuelmonCombatReport.fromCombat(DuelmonCombatStartBuilder.combat()).lines()).toEqual(
			DuelmonCombatReport.fromCombat(DuelmonCombatStartBuilder.combat()).lines()
		);
	});

	it('reads the same combat state that the start returns', () => {
		const started = DuelmonCombatStart.fromContent(
			DuelmonCombatStartBuilder.request(),
			DuelmonCombatStartBuilder.catalog(),
			DuelmonCombatStartBuilder.DEFINITIONS
		).getRight();

		expect(DuelmonCombatReport.fromCombat(started).lines()).toEqual(EXPECTED_LINES);
	});
});
