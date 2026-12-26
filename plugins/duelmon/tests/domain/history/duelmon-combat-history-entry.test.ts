import { Combat } from '@pocket-forge/combat/domain';
import { DuelmonCombatHistoryEntry, DuelmonCombatReport, DuelmonCombatStart } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

import DuelmonCombatBuilder from '../../support/builders/duelmon-combat.builders';
import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';
import { HistoryBuilder, HistoryEntryBuilder } from '../../support/builders/history.builders';
import { CombatStateAccessors } from '../../support/helpers/combat-state.accessors';

const EXPECTED_TEXT = [
	'Combat "combat-1"',
	'',
	'Group "player" (active: player-emberling)',
	'  * player-emberling (emberling) [Fire] HP 99/99',
	'      Status: no condition (sleep turns 0, toxic counter 0)',
	'      Stages: attack 0, defense 0, special 0, speed 0, accuracy 0, evasion 0',
	'      - ember-burst (Fire / Special / 40 power, PP 25/25)',
	'      - tackle (Normal / Physical / 35 power, PP 35/35)',
	'',
	'Group "opponent" (active: opponent-aquafin)',
	'  * opponent-aquafin (aquafin) [Water] HP 104/104',
	'      Status: no condition (sleep turns 0, toxic counter 0)',
	'      Stages: attack 0, defense 0, special 0, speed 0, accuracy 0, evasion 0',
	'      - aqua-burst (Water / Special / 40 power, PP 25/25)',
	'      - tackle (Normal / Physical / 35 power, PP 35/35)',
].join('\n');

const EXCLUDED_DETAILS: readonly string[] = [...CombatStateAccessors.internalKeys(), 'priority', 'seed', 'level'];

const EXCLUDED_VALUES = ['48', '50', '57', '65', '70'];

const ACTION = {
	actorId: 'player-emberling',
	moveId: 'ember-burst',
	order: 0,
	priority: 0,
	speed: 70,
	targetId: 'opponent-aquafin',
	tieBreak: false,
};

const ACTION_WITH_DAMAGE = {
	...ACTION,
	damage: 20,
	effectiveness: 2,
};

const FAINT = { combatantId: 'opponent-aquafin' };

const VICTORY = { status: 'victory', winnerGroupId: 'player' } as const;

const DRAW = { status: 'draw' } as const;

describe('DuelmonCombatHistoryEntry', () => {
	it('records a start entry', () => {
		expect(HistoryEntryBuilder.entry().kind).toBe('start');
	});

	it('keeps the same combat snapshot the start returns', () => {
		const combat = DuelmonCombatStartBuilder.combat();

		expect(DuelmonCombatHistoryEntry.start(combat).combat).toEqual(combat.toPrimitives());
	});

	it('renders the same readable text as the combat report', () => {
		const combat = DuelmonCombatStartBuilder.combat();

		expect(DuelmonCombatHistoryEntry.start(combat).text).toBe(DuelmonCombatReport.fromCombat(combat).toString());
	});

	it('renders the active combatants, HP, types, and moves', () => {
		expect(HistoryEntryBuilder.entry().text).toBe(EXPECTED_TEXT);
	});

	it('marks a Move with no uses left in the entry report', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			'player-emberling',
			'ember-burst',
			0
		);

		expect(DuelmonCombatHistoryEntry.start(combat).text).toContain(
			'ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)'
		);
	});

	it('inherits the unavailable marker in an action entry report', () => {
		const combat = DuelmonCombatBuilder.withMovePpCurrent(
			DuelmonCombatStartBuilder.combat(),
			'player-emberling',
			'ember-burst',
			0
		);

		expect(DuelmonCombatHistoryEntry.action(combat, ACTION).text).toContain(
			'ember-burst (Fire / Special / 40 power, PP 0/25, no uses left)'
		);
	});

	it('does not expose internal details in the start text', () => {
		const text = HistoryEntryBuilder.entry().text;

		for (const excluded of EXCLUDED_DETAILS) {
			expect(text).not.toContain(excluded);
		}

		for (const value of EXCLUDED_VALUES) {
			expect(text).not.toContain(value);
		}
	});

	it('keeps the readable text consistent with its serialized snapshot', () => {
		const entry = DuelmonCombatHistoryEntry.start(DuelmonCombatStartBuilder.combat());

		expect(DuelmonCombatReport.fromCombat(Combat.fromPrimitives(entry.combat)).toString()).toBe(entry.text);
	});

	it('round-trips through primitives', () => {
		const primitives = HistoryEntryBuilder.entry().toPrimitives();

		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its snapshot with the caller', () => {
		const entry = DuelmonCombatHistoryEntry.start(DuelmonCombatStartBuilder.combat());
		const returned = entry.combat as { id: string };

		returned.id = 'mutated';

		expect(entry.combat.id).toBe('combat-1');

		const primitives = entry.toPrimitives();
		const hydrated = DuelmonCombatHistoryEntry.fromPrimitives(primitives);

		(primitives as { combat: { id: string } }).combat.id = 'mutated-again';

		expect(hydrated.combat.id).toBe('combat-1');
	});

	it('builds from the combat returned by the start contract', () => {
		const combat = DuelmonCombatStart.fromContent(
			DuelmonCombatStartBuilder.request(),
			DuelmonCombatStartBuilder.catalog(),
			DuelmonCombatStartBuilder.DEFINITIONS
		).getRight();

		const entry = DuelmonCombatHistoryEntry.start(combat);

		expect(entry.combat).toEqual(combat.toPrimitives());
		expect(entry.text).toBe(EXPECTED_TEXT);
	});

	it('records an action entry with its actor, Move, and target', () => {
		const entry = HistoryEntryBuilder.actionEntry();

		expect(entry.kind).toBe('action');
		expect(entry.action).toEqual(ACTION);
	});

	it('keeps the successor snapshot produced by the action', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();

		expect(DuelmonCombatHistoryEntry.action(combat, ACTION).combat).toEqual(combat.toPrimitives());
	});

	it('identifies the action and explains its order in the readable text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION);

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Priority 0, Speed 70 > 48)');
		expect(entry.text).toContain(DuelmonCombatReport.fromCombat(combat).toString());
		expect(entry.text).toContain('opponent-aquafin (aquafin) [Water] HP 84/104');
	});

	it('keeps the action text consistent with its serialized snapshot', () => {
		const entry = HistoryEntryBuilder.actionEntry();
		const report = DuelmonCombatReport.fromCombat(Combat.fromPrimitives(entry.combat)).toString();

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nember-burst has 24/25 uses left.\n\n${report}`
		);
	});

	it('records the remaining uses of the resolved Move', () => {
		const entry = HistoryEntryBuilder.actionEntry();

		expect(entry.text).toContain('ember-burst has 24/25 uses left.');
	});

	it('omits the remaining uses when the snapshot has no Move PP', () => {
		const primitives = HistoryBuilder.combatWithHp(99, 84).toPrimitives();

		for (const groupEntry of primitives.groups) {
			for (const combatantEntry of groupEntry.combatants) {
				delete combatantEntry.attributes['movePp'];
			}
		}

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), ACTION);

		expect(entry.text).not.toContain('uses left');
	});

	it('explains an equal-Speed tie as a random tie-break', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!opponent) {
			throw new Error('The start combat is missing the opponent combatant');
		}

		opponent.attributes['speed'] = 70;

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), {
			...ACTION,
			tieBreak: true,
		});

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Priority 0, Speed 70 = 70, random tie-break)');
	});

	it('explains the order with the effective Speed of the other combatant', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!player || !opponent) {
			throw new Error('The start combat is missing a combatant');
		}

		player.attributes['speedStage'] = 6;
		opponent.attributes['speedStage'] = -2;

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), {
			...ACTION,
			speed: 280,
		});

		expect(entry.text).toContain('(Priority 0, Speed 280 > 24)');
	});

	it('renders one line per stage change with its direction and values', () => {
		const entry = DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), {
			...ACTION,
			stages: [
				{ after: -1, attributeKey: 'attackStage', before: 0, targetId: 'opponent-aquafin' },
				{ after: 2, attributeKey: 'speedStage', before: 1, targetId: 'player-emberling' },
			],
		});

		expect(entry.text).toContain('attack fell by 1 (stage 0 → -1).');
		expect(entry.text).toContain('opponent-aquafin');
		expect(entry.text).toContain('speed rose by 1 (stage 1 → 2).');
		expect(entry.text).toContain('player-emberling');
	});

	it('rejects a repeated stage change for the same combatant and attribute', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), {
				...ACTION,
				stages: [
					{ after: -1, attributeKey: 'attackStage', before: 0, targetId: 'opponent-aquafin' },
					{ after: -2, attributeKey: 'attackStage', before: -1, targetId: 'opponent-aquafin' },
				],
			})
		).toThrow('A recorded action cannot repeat a stage change for the same combatant');
	});

	it('rejects a stage change that carries a non-stage attribute', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), {
				...ACTION,
				stages: [{ after: 10, attributeKey: 'hp', before: 20, targetId: 'opponent-aquafin' }],
			})
		).toThrow('A recorded stage change requires a stage attribute');
	});

	it('shows the declared priority in the action text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, { ...ACTION, priority: 1 });

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Priority +1, Speed 70 > 48)');
	});

	it('explains a slower action as acting second', () => {
		const primitives = DuelmonCombatStartBuilder.primitives();
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!opponent) {
			throw new Error('The start combat is missing the opponent combatant');
		}

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), {
			actorId: 'opponent-aquafin',
			moveId: 'aqua-burst',
			order: 1,
			priority: 0,
			speed: 48,
			targetId: 'player-emberling',
			tieBreak: false,
		});

		expect(entry.text.startsWith('opponent-aquafin acted second with aqua-burst on player-emberling')).toBe(true);
		expect(entry.text).toContain('(Priority 0, Speed 48 < 70)');
	});

	it('explains neutral damage in the action text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 20,
			effectiveness: 1,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nIt dealt 20 damage.\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains super effective damage in the action text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION_WITH_DAMAGE);

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nIt dealt 20 damage. It was super effective.\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains not very effective damage in the action text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 20,
			effectiveness: 0.5,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nIt dealt 20 damage. It was not very effective.\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains an immune action as having no effect', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 0,
			effectiveness: 0,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nIt had no effect.\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains a missed action without damage or effectiveness', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, { ...ACTION, missed: true });

		expect(entry.action).toEqual({ ...ACTION, missed: true });
		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nIt missed.\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
		expect(entry.text).not.toContain('It dealt');
		expect(entry.text).not.toContain('no effect');
	});

	it('adds no outcome line when the action has no damage', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION);

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Priority 0, Speed 70 > 48)\nember-burst has 24/25 uses left.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('does not expose internal formulas in the action text', () => {
		const combat = HistoryEntryBuilder.combatAfterHit();
		const actions = [
			ACTION,
			{ ...ACTION, missed: true as const },
			ACTION_WITH_DAMAGE,
			{ ...ACTION, damage: 0, effectiveness: 0 },
			{ ...ACTION, damage: 20, effectiveness: 0.5 },
		];

		for (const action of actions) {
			const text = DuelmonCombatHistoryEntry.action(combat, action).text;

			for (const excluded of [
				'effectiveness',
				'multiplier',
				'level',
				'formula',
				...CombatStateAccessors.internalKeys(),
			]) {
				expect(text).not.toContain(excluded);
			}
		}
	});

	it('round-trips action primitives', () => {
		const primitives = HistoryEntryBuilder.actionEntry().toPrimitives();

		expect(primitives.action).toEqual(ACTION);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its action identifiers or snapshot with the caller', () => {
		const entry = HistoryEntryBuilder.actionEntry();
		const returnedAction = entry.action as { actorId: string };

		returnedAction.actorId = 'mutated';

		expect(entry.action?.actorId).toBe(ACTION.actorId);

		const primitives = entry.toPrimitives();
		const hydrated = DuelmonCombatHistoryEntry.fromPrimitives(primitives);

		(primitives.action as { actorId: string }).actorId = 'mutated-again';
		(primitives.combat as { id: string }).id = 'mutated-combat';

		expect(hydrated.action?.actorId).toBe(ACTION.actorId);
		expect(hydrated.combat.id).toBe('combat-1');
	});

	it('rejects an action entry without action identifiers', () => {
		const primitives = HistoryEntryBuilder.actionEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects a start entry with action identifiers', () => {
		const primitives = HistoryEntryBuilder.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, action: ACTION })).toThrow();
	});

	it('records an action entry with damage and effectiveness', () => {
		const entry = HistoryEntryBuilder.actionEntryWithDamage();

		expect(entry.action).toEqual(ACTION_WITH_DAMAGE);
	});

	it('round-trips action primitives with damage and effectiveness', () => {
		const primitives = HistoryEntryBuilder.actionEntryWithDamage().toPrimitives();

		expect(primitives.action).toEqual(ACTION_WITH_DAMAGE);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('round-trips missed action primitives', () => {
		const entry = DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), {
			...ACTION,
			missed: true,
		});
		const primitives = entry.toPrimitives();

		expect(primitives.action).toEqual({ ...ACTION, missed: true });
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('records a faint entry with its combatant', () => {
		const entry = HistoryEntryBuilder.faintEntry();

		expect(entry.kind).toBe('faint');
		expect(entry.faint).toEqual(FAINT);
		expect(entry.action).toBeUndefined();
		expect(entry.result).toBeUndefined();
	});

	it('records a victory result entry with its winner', () => {
		const entry = HistoryEntryBuilder.victoryEntry();

		expect(entry.kind).toBe('result');
		expect(entry.result).toEqual(VICTORY);
		expect(entry.action).toBeUndefined();
		expect(entry.faint).toBeUndefined();
	});

	it('records a draw result entry', () => {
		const entry = HistoryEntryBuilder.drawEntry();

		expect(entry.kind).toBe('result');
		expect(entry.result).toEqual(DRAW);
	});

	it('renders the faint text followed by the report', () => {
		const combat = HistoryEntryBuilder.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.faint(combat, FAINT);

		expect(entry.text).toBe(
			`${FAINT.combatantId} fainted.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('renders the victory text followed by the report', () => {
		const combat = HistoryEntryBuilder.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.result(combat, VICTORY);

		expect(entry.text).toBe(`Group "player" wins.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`);
	});

	it('renders the draw text followed by the report', () => {
		const combat = HistoryEntryBuilder.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.result(combat, DRAW);

		expect(entry.text).toBe(`The combat ended in a draw.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`);
	});

	it('does not expose internal formulas in the faint or result text', () => {
		for (const entry of [
			HistoryEntryBuilder.faintEntry(),
			HistoryEntryBuilder.victoryEntry(),
			HistoryEntryBuilder.drawEntry(),
		]) {
			expect(entry.text).not.toContain('damage');
			expect(entry.text).not.toContain('effectiveness');
			expect(entry.text).not.toContain('multiplier');
		}
	});

	it('round-trips faint primitives', () => {
		const primitives = HistoryEntryBuilder.faintEntry().toPrimitives();

		expect(primitives.faint).toEqual(FAINT);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('round-trips victory result primitives', () => {
		const primitives = HistoryEntryBuilder.victoryEntry().toPrimitives();

		expect(primitives.result).toEqual(VICTORY);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('round-trips draw result primitives', () => {
		const primitives = HistoryEntryBuilder.drawEntry().toPrimitives();

		expect(primitives.result).toEqual(DRAW);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its faint payload or snapshot with the caller', () => {
		const entry = HistoryEntryBuilder.faintEntry();
		const returnedFaint = entry.faint as { combatantId: string };

		returnedFaint.combatantId = 'mutated';

		expect(entry.faint?.combatantId).toBe(FAINT.combatantId);

		const primitives = entry.toPrimitives();
		const hydrated = DuelmonCombatHistoryEntry.fromPrimitives(primitives);

		(primitives.faint as { combatantId: string }).combatantId = 'mutated-again';
		(primitives.combat as { id: string }).id = 'mutated-combat';

		expect(hydrated.faint?.combatantId).toBe(FAINT.combatantId);
		expect(hydrated.combat.id).toBe('combat-1');
	});

	it('does not share its result payload or snapshot with the caller', () => {
		const entry = HistoryEntryBuilder.victoryEntry();
		const returnedResult = entry.result as { winnerGroupId: string };

		returnedResult.winnerGroupId = 'mutated';

		expect(entry.result).toEqual(VICTORY);

		const primitives = entry.toPrimitives();
		const hydrated = DuelmonCombatHistoryEntry.fromPrimitives(primitives);

		(primitives.result as { winnerGroupId: string }).winnerGroupId = 'mutated-again';
		(primitives.combat as { id: string }).id = 'mutated-combat';

		expect(hydrated.result).toEqual(VICTORY);
		expect(hydrated.combat.id).toBe('combat-1');
	});

	it('rejects a faint entry without faint identifiers', () => {
		const primitives = HistoryEntryBuilder.faintEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects a result entry without result identifiers', () => {
		const primitives = HistoryEntryBuilder.victoryEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects an action entry with faint identifiers', () => {
		const primitives = HistoryEntryBuilder.actionEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects an action entry with result identifiers', () => {
		const primitives = HistoryEntryBuilder.actionEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: VICTORY })).toThrow();
	});

	it('rejects a missed action that carries damage or effectiveness', () => {
		const primitives = HistoryEntryBuilder.actionEntryWithDamage().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				...primitives,
				action: { ...ACTION_WITH_DAMAGE, missed: true },
			})
		).toThrow();
	});

	it('rejects a faint entry with result identifiers', () => {
		const primitives = HistoryEntryBuilder.faintEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: DRAW })).toThrow();
	});

	it('rejects a result entry with faint identifiers', () => {
		const primitives = HistoryEntryBuilder.victoryEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects a start entry with faint identifiers', () => {
		const primitives = HistoryEntryBuilder.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects a start entry with result identifiers', () => {
		const primitives = HistoryEntryBuilder.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: DRAW })).toThrow();
	});

	it('rejects an action with damage but no effectiveness', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), { ...ACTION, damage: 20 })
		).toThrow();
	});

	it('rejects an action with effectiveness but no damage', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryBuilder.combatAfterHit(), { ...ACTION, effectiveness: 2 })
		).toThrow();
	});
});
