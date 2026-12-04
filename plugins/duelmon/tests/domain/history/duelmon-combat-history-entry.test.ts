import { Combat } from '@pocket-forge/combat/domain';
import { DuelmonCombatHistoryEntry, DuelmonCombatReport, DuelmonCombatStart } from '@pocket-forge/duelmon/domain';
import { DuelmonCombatStartMother } from '@pocket-forge/duelmon/mother/domain';
import { describe, expect, it } from 'bun:test';

const EXPECTED_TEXT = [
	'Combat "combat-1"',
	'',
	'Group "player" (active: player-emberling)',
	'  * player-emberling (emberling) [Fire] HP 99/99',
	'      - ember-burst (Fire / Special / 40 power)',
	'      - tackle (Normal / Physical / 35 power)',
	'',
	'Group "opponent" (active: opponent-aquafin)',
	'  * opponent-aquafin (aquafin) [Water] HP 104/104',
	'      - aqua-burst (Water / Special / 40 power)',
	'      - tackle (Normal / Physical / 35 power)',
].join('\n');

const EXCLUDED_DETAILS = [
	'PP',
	'accuracy',
	'priority',
	'status',
	'seed',
	'attack',
	'defense',
	'special',
	'speed',
	'level',
];

const EXCLUDED_VALUES = ['48', '50', '57', '65', '70'];

const ACTION = {
	actorId: 'player-emberling',
	moveId: 'ember-burst',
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

class HistoryEntryFixture {
	static actionEntry(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.action(this.combatAfterHit(), ACTION);
	}

	static actionEntryWithDamage(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.action(this.combatAfterHit(), ACTION_WITH_DAMAGE);
	}

	static combatAfterFaint(): Combat {
		return this.combatWithHp(99, 0);
	}

	static combatAfterHit(): Combat {
		return this.combatWithHp(99, 84);
	}

	static combatWithHp(playerHp: number, opponentHp: number): Combat {
		const primitives = DuelmonCombatStartMother.primitives();
		const player = primitives.groups.find(group => group.id === 'player')?.combatants[0];
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!player || !opponent) {
			throw new Error('Start fixture is missing a combatant');
		}

		player.attributes['hp'] = playerHp;
		opponent.attributes['hp'] = opponentHp;

		return Combat.fromPrimitives(primitives);
	}

	static drawEntry(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.result(this.combatAfterFaint(), DRAW);
	}

	static entry(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.start(DuelmonCombatStartMother.combat());
	}

	static faintEntry(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.faint(this.combatAfterFaint(), FAINT);
	}

	static victoryEntry(): DuelmonCombatHistoryEntry {
		return DuelmonCombatHistoryEntry.result(this.combatAfterFaint(), VICTORY);
	}
}

describe('DuelmonCombatHistoryEntry', () => {
	it('records a start entry', () => {
		expect(HistoryEntryFixture.entry().kind).toBe('start');
	});

	it('keeps the same combat snapshot the start returns', () => {
		const combat = DuelmonCombatStartMother.combat();

		expect(DuelmonCombatHistoryEntry.start(combat).combat).toEqual(combat.toPrimitives());
	});

	it('renders the same readable text as the combat report', () => {
		const combat = DuelmonCombatStartMother.combat();

		expect(DuelmonCombatHistoryEntry.start(combat).text).toBe(DuelmonCombatReport.fromCombat(combat).toString());
	});

	it('renders the active combatants, HP, types, and moves', () => {
		expect(HistoryEntryFixture.entry().text).toBe(EXPECTED_TEXT);
	});

	it('does not expose information outside Phase 1', () => {
		const text = HistoryEntryFixture.entry().text;

		for (const excluded of EXCLUDED_DETAILS) {
			expect(text).not.toContain(excluded);
		}

		for (const value of EXCLUDED_VALUES) {
			expect(text).not.toContain(value);
		}
	});

	it('keeps the readable text consistent with its serialized snapshot', () => {
		const entry = DuelmonCombatHistoryEntry.start(DuelmonCombatStartMother.combat());

		expect(DuelmonCombatReport.fromCombat(Combat.fromPrimitives(entry.combat)).toString()).toBe(entry.text);
	});

	it('round-trips through primitives', () => {
		const primitives = HistoryEntryFixture.entry().toPrimitives();

		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its snapshot with the caller', () => {
		const entry = DuelmonCombatHistoryEntry.start(DuelmonCombatStartMother.combat());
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
			DuelmonCombatStartMother.request(),
			DuelmonCombatStartMother.catalog(),
			DuelmonCombatStartMother.DEFINITIONS
		).getRight();

		const entry = DuelmonCombatHistoryEntry.start(combat);

		expect(entry.combat).toEqual(combat.toPrimitives());
		expect(entry.text).toBe(EXPECTED_TEXT);
	});

	it('records an action entry with its actor, Move, and target', () => {
		const entry = HistoryEntryFixture.actionEntry();

		expect(entry.kind).toBe('action');
		expect(entry.action).toEqual(ACTION);
	});

	it('keeps the successor snapshot produced by the action', () => {
		const combat = HistoryEntryFixture.combatAfterHit();

		expect(DuelmonCombatHistoryEntry.action(combat, ACTION).combat).toEqual(combat.toPrimitives());
	});

	it('identifies the action and explains its order in the readable text', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION);

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Speed 70 > 48)');
		expect(entry.text).toContain(DuelmonCombatReport.fromCombat(combat).toString());
		expect(entry.text).toContain('opponent-aquafin (aquafin) [Water] HP 84/104');
	});

	it('keeps the action text consistent with its serialized snapshot', () => {
		const entry = HistoryEntryFixture.actionEntry();
		const report = DuelmonCombatReport.fromCombat(Combat.fromPrimitives(entry.combat)).toString();

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\n\n${report}`
		);
	});

	it('explains an equal-Speed tie with the fixed combat order', () => {
		const primitives = DuelmonCombatStartMother.primitives();
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!opponent) {
			throw new Error('Start fixture is missing the opponent combatant');
		}

		opponent.attributes['speed'] = 70;

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), {
			...ACTION,
			tieBreak: true,
		});

		expect(entry.text.startsWith('player-emberling acted first with ember-burst on opponent-aquafin')).toBe(true);
		expect(entry.text).toContain('(Speed 70 = 70, fixed combat order)');
	});

	it('explains a slower action as acting second', () => {
		const primitives = DuelmonCombatStartMother.primitives();
		const opponent = primitives.groups.find(group => group.id === 'opponent')?.combatants[0];

		if (!opponent) {
			throw new Error('Start fixture is missing the opponent combatant');
		}

		const entry = DuelmonCombatHistoryEntry.action(Combat.fromPrimitives(primitives), {
			actorId: 'opponent-aquafin',
			moveId: 'aqua-burst',
			speed: 48,
			targetId: 'player-emberling',
			tieBreak: false,
		});

		expect(entry.text.startsWith('opponent-aquafin acted second with aqua-burst on player-emberling')).toBe(true);
		expect(entry.text).toContain('(Speed 48 < 70)');
	});

	it('explains neutral damage in the action text', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 20,
			effectiveness: 1,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\nIt dealt 20 damage.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains super effective damage in the action text', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION_WITH_DAMAGE);

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\nIt dealt 20 damage. It was super effective.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains not very effective damage in the action text', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 20,
			effectiveness: 0.5,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\nIt dealt 20 damage. It was not very effective.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('explains an immune action as having no effect', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, {
			...ACTION,
			damage: 0,
			effectiveness: 0,
		});

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\nIt had no effect.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('adds no outcome line when the action has no damage', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const entry = DuelmonCombatHistoryEntry.action(combat, ACTION);

		expect(entry.text).toBe(
			`player-emberling acted first with ember-burst on opponent-aquafin (Speed 70 > 48)\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('does not expose internal formulas in the action text', () => {
		const combat = HistoryEntryFixture.combatAfterHit();
		const actions = [
			ACTION,
			ACTION_WITH_DAMAGE,
			{ ...ACTION, damage: 0, effectiveness: 0 },
			{ ...ACTION, damage: 20, effectiveness: 0.5 },
		];

		for (const action of actions) {
			const text = DuelmonCombatHistoryEntry.action(combat, action).text;

			expect(text).not.toContain('effectiveness');
			expect(text).not.toContain('multiplier');
			expect(text).not.toContain('attack');
			expect(text).not.toContain('defense');
			expect(text).not.toContain('special');
			expect(text).not.toContain('level');
			expect(text).not.toContain('formula');
		}
	});

	it('round-trips action primitives', () => {
		const primitives = HistoryEntryFixture.actionEntry().toPrimitives();

		expect(primitives.action).toEqual(ACTION);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its action identifiers or snapshot with the caller', () => {
		const entry = HistoryEntryFixture.actionEntry();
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
		const primitives = HistoryEntryFixture.actionEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects a start entry with action identifiers', () => {
		const primitives = HistoryEntryFixture.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, action: ACTION })).toThrow();
	});

	it('records an action entry with damage and effectiveness', () => {
		const entry = HistoryEntryFixture.actionEntryWithDamage();

		expect(entry.action).toEqual(ACTION_WITH_DAMAGE);
	});

	it('round-trips action primitives with damage and effectiveness', () => {
		const primitives = HistoryEntryFixture.actionEntryWithDamage().toPrimitives();

		expect(primitives.action).toEqual(ACTION_WITH_DAMAGE);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('records a faint entry with its combatant', () => {
		const entry = HistoryEntryFixture.faintEntry();

		expect(entry.kind).toBe('faint');
		expect(entry.faint).toEqual(FAINT);
		expect(entry.action).toBeUndefined();
		expect(entry.result).toBeUndefined();
	});

	it('records a victory result entry with its winner', () => {
		const entry = HistoryEntryFixture.victoryEntry();

		expect(entry.kind).toBe('result');
		expect(entry.result).toEqual(VICTORY);
		expect(entry.action).toBeUndefined();
		expect(entry.faint).toBeUndefined();
	});

	it('records a draw result entry', () => {
		const entry = HistoryEntryFixture.drawEntry();

		expect(entry.kind).toBe('result');
		expect(entry.result).toEqual(DRAW);
	});

	it('renders the faint text followed by the report', () => {
		const combat = HistoryEntryFixture.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.faint(combat, FAINT);

		expect(entry.text).toBe(
			`${FAINT.combatantId} fainted.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`
		);
	});

	it('renders the victory text followed by the report', () => {
		const combat = HistoryEntryFixture.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.result(combat, VICTORY);

		expect(entry.text).toBe(`Group "player" wins.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`);
	});

	it('renders the draw text followed by the report', () => {
		const combat = HistoryEntryFixture.combatAfterFaint();
		const entry = DuelmonCombatHistoryEntry.result(combat, DRAW);

		expect(entry.text).toBe(`The combat ended in a draw.\n\n${DuelmonCombatReport.fromCombat(combat).toString()}`);
	});

	it('does not expose internal formulas in the faint or result text', () => {
		for (const entry of [
			HistoryEntryFixture.faintEntry(),
			HistoryEntryFixture.victoryEntry(),
			HistoryEntryFixture.drawEntry(),
		]) {
			expect(entry.text).not.toContain('damage');
			expect(entry.text).not.toContain('effectiveness');
			expect(entry.text).not.toContain('multiplier');
		}
	});

	it('round-trips faint primitives', () => {
		const primitives = HistoryEntryFixture.faintEntry().toPrimitives();

		expect(primitives.faint).toEqual(FAINT);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('round-trips victory result primitives', () => {
		const primitives = HistoryEntryFixture.victoryEntry().toPrimitives();

		expect(primitives.result).toEqual(VICTORY);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('round-trips draw result primitives', () => {
		const primitives = HistoryEntryFixture.drawEntry().toPrimitives();

		expect(primitives.result).toEqual(DRAW);
		expect(DuelmonCombatHistoryEntry.fromPrimitives(primitives).toPrimitives()).toEqual(primitives);
	});

	it('does not share its faint payload or snapshot with the caller', () => {
		const entry = HistoryEntryFixture.faintEntry();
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
		const entry = HistoryEntryFixture.victoryEntry();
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
		const primitives = HistoryEntryFixture.faintEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects a result entry without result identifiers', () => {
		const primitives = HistoryEntryFixture.victoryEntry().toPrimitives();

		expect(() =>
			DuelmonCombatHistoryEntry.fromPrimitives({
				combat: primitives.combat,
				kind: primitives.kind,
				text: primitives.text,
			})
		).toThrow();
	});

	it('rejects an action entry with faint identifiers', () => {
		const primitives = HistoryEntryFixture.actionEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects an action entry with result identifiers', () => {
		const primitives = HistoryEntryFixture.actionEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: VICTORY })).toThrow();
	});

	it('rejects a faint entry with result identifiers', () => {
		const primitives = HistoryEntryFixture.faintEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: DRAW })).toThrow();
	});

	it('rejects a result entry with faint identifiers', () => {
		const primitives = HistoryEntryFixture.victoryEntry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects a start entry with faint identifiers', () => {
		const primitives = HistoryEntryFixture.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, faint: FAINT })).toThrow();
	});

	it('rejects a start entry with result identifiers', () => {
		const primitives = HistoryEntryFixture.entry().toPrimitives();

		expect(() => DuelmonCombatHistoryEntry.fromPrimitives({ ...primitives, result: DRAW })).toThrow();
	});

	it('rejects an action with damage but no effectiveness', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryFixture.combatAfterHit(), { ...ACTION, damage: 20 })
		).toThrow();
	});

	it('rejects an action with effectiveness but no damage', () => {
		expect(() =>
			DuelmonCombatHistoryEntry.action(HistoryEntryFixture.combatAfterHit(), { ...ACTION, effectiveness: 2 })
		).toThrow();
	});
});
