import { describe, expect, it } from 'bun:test';

import EitherAssertions from '../../support/assertions/either.assertions';
import { CombatStartBuilder } from '../../support/builders/combat-start.builders';

describe('DuelmonCombatStart.create', () => {
	it('hydrates a valid initial state', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const result = CombatStartBuilder.fromPrimitives(primitives);

		expect(result.isRight()).toBe(true);
		expect(result.getRight().toPrimitives()).toEqual(primitives);
	});

	it('rejects a state that is not the initial one', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const attributes = CombatStartBuilder.attributes(primitives);

		attributes['attackStage'] = 3;
		attributes['status'] = 'sleep';
		attributes['sleepTurns'] = 2;

		const errors = EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives));

		EitherAssertions.expectError(errors, {
			path: 'groups.0.combatants.0.attributes.attackStage',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(errors, {
			path: 'groups.0.combatants.0.attributes.status',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(errors, {
			path: 'groups.0.combatants.0.attributes.sleepTurns',
			reason: 'invalid-attribute',
		});
	});

	it('rejects a missing combat id', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		primitives.id = '';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'id',
			reason: 'invalid-combat',
		});
	});

	it('rejects a combat that is not active', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		primitives.status = 'completed';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'status',
			reason: 'invalid-combat',
		});
	});

	it('rejects an invalid random state', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		(primitives as { randomPocket?: unknown }).randomPocket = { seed: 1.5, state: 42 };

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'randomPocket',
			reason: 'invalid-random-pocket',
		});
	});

	it('rejects a combat without exactly two groups', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		primitives.groups.push(structuredClone(CombatStartBuilder.group(primitives, 1)));

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups',
			reason: 'invalid-group-count',
		});
	});

	it('rejects a group without exactly one combatant', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.group(primitives, 1).combatants.push(
			structuredClone(CombatStartBuilder.combatant(primitives, 0))
		);

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.1.combatants',
			reason: 'invalid-combatant-count',
		});
	});

	it('rejects duplicated group ids', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.group(primitives, 1).id = 'player';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.1.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects duplicated combatant ids', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 1).id = CombatStartBuilder.combatant(primitives, 0).id;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects duplicated creature ids', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 1).creature.id = CombatStartBuilder.combatant(
			primitives,
			0
		).creature.id;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.creature.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects a combatant that belongs to another group', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 0).groupId = 'opponent';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.groupId',
			reason: 'invalid-membership',
		});
	});

	it('rejects groups without exactly one active combatant', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const groupAttributes = CombatStartBuilder.group(primitives, 0).attributes;

		groupAttributes['activeCombatantIds'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});

		groupAttributes['activeCombatantIds'] = ['player-emberling', 'opponent-aquafin'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});

		groupAttributes['activeCombatantIds'] = ['missing'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});
	});

	it('rejects missing and out-of-range battle attributes', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const combatantAttributes = CombatStartBuilder.attributes(primitives);

		delete combatantAttributes['level'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.level',
			reason: 'missing-attribute',
		});

		combatantAttributes['level'] = 0;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.level',
			reason: 'invalid-attribute',
		});

		combatantAttributes['movePp'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-attribute',
		});
	});

	it('rejects missing, out-of-range, or unknown Gen 1 battle state', () => {
		const missingStage = CombatStartBuilder.validPrimitives();

		delete CombatStartBuilder.attributes(missingStage)['attackStage'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(missingStage)), {
			path: 'groups.0.combatants.0.attributes.attackStage',
			reason: 'missing-attribute',
		});

		const outOfRangeStage = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.attributes(outOfRangeStage)['speedStage'] = 7;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(outOfRangeStage)), {
			path: 'groups.0.combatants.0.attributes.speedStage',
			reason: 'invalid-attribute',
		});

		const unknownStatus = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.attributes(unknownStatus)['status'] = 'confusion';
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(unknownStatus)), {
			path: 'groups.0.combatants.0.attributes.status',
			reason: 'invalid-attribute',
		});

		const outOfRangeSleep = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.attributes(outOfRangeSleep)['sleepTurns'] = 8;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(outOfRangeSleep)), {
			path: 'groups.0.combatants.0.attributes.sleepTurns',
			reason: 'invalid-attribute',
		});

		const outOfRangeToxic = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.attributes(outOfRangeToxic)['toxicCounter'] = -1;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(outOfRangeToxic)), {
			path: 'groups.0.combatants.0.attributes.toxicCounter',
			reason: 'invalid-attribute',
		});
	});

	it('rejects a missing Move PP attribute', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		delete CombatStartBuilder.attributes(primitives)['movePp'];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'missing-attribute',
		});
	});

	it('rejects Move PP records that do not cover the known Moves', () => {
		const missing = CombatStartBuilder.validPrimitives();
		const missingRecords = CombatStartBuilder.movePp(missing);

		missingRecords.splice(1);

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(missing)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});

		const unknown = CombatStartBuilder.validPrimitives();
		const unknownRecords = CombatStartBuilder.movePp(unknown);

		unknownRecords[0] = { ...unknownRecords[0], moveId: 'shade' };
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(unknown)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});
	});

	it('rejects inconsistent or fractional Move PP records', () => {
		const duplicated = CombatStartBuilder.validPrimitives();
		const duplicatedRecords = CombatStartBuilder.movePp(duplicated);
		const [firstRecord] = duplicatedRecords;

		if (!firstRecord) {
			throw new Error('Missing Move PP record');
		}

		duplicatedRecords.push({ ...firstRecord });
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(duplicated)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});

		const aboveMaximum = CombatStartBuilder.validPrimitives();
		const aboveRecords = CombatStartBuilder.movePp(aboveMaximum);

		aboveRecords[0] = { ...aboveRecords[0], current: 30 };

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(aboveMaximum)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});

		const fractional = CombatStartBuilder.validPrimitives();
		const fractionalRecords = CombatStartBuilder.movePp(fractional);

		fractionalRecords[0] = { ...fractionalRecords[0], current: 1.5 };

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(fractional)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});
	});

	it('rejects a Move PP maximum that disagrees with the catalog snapshot', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const records = CombatStartBuilder.movePp(primitives);

		records[0] = { ...records[0], max: 60 };

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-move-pp',
		});
	});

	it('rejects current hp outside its valid range', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const combatantAttributes = CombatStartBuilder.attributes(primitives);

		combatantAttributes['hp'] = 0;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.hp',
			reason: 'invalid-hp',
		});

		combatantAttributes['hp'] = 105;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.hp',
			reason: 'invalid-hp',
		});
	});

	it('rejects creatures without species or types', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const first = CombatStartBuilder.combatant(primitives, 0);
		const second = CombatStartBuilder.combatant(primitives, 1);

		first.creature.species.id = '';
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.id',
			reason: 'missing-species',
		});

		second.creature.species.attributes['types'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.creature.species.attributes.types',
			reason: 'missing-types',
		});
	});

	it('rejects missing, oversized, and duplicated loadouts', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const first = CombatStartBuilder.combatant(primitives, 0);
		const [move] = first.creature.moves;

		if (!move) {
			throw new Error('Missing catalog move');
		}

		first.creature.moves = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves',
			reason: 'missing-moves',
		});

		first.creature.moves = Array.from({ length: 5 }, (_, index) => ({ ...move, id: `move-${String(index)}` }));
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves',
			reason: 'invalid-moves',
		});

		first.creature.moves = [move, { ...move }];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.1',
			reason: 'invalid-moves',
		});
	});

	it('rejects species snapshots without their base stats', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		delete CombatStartBuilder.combatant(primitives, 0).creature.species.attributes['baseHp'];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.attributes.baseHp',
			reason: 'missing-attribute',
		});
	});

	it('rejects species snapshots with invalid base stats', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 0).creature.species.attributes['baseHp'] = 0;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.attributes.baseHp',
			reason: 'invalid-attribute',
		});
	});

	it('rejects move snapshots without their attributes', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 0).creature.moves = [
			{
				attributes: {
					alwaysHits: true,
					category: 'Status',
					power: 0,
					pp: 30,
					priority: 0,
					target: 'self',
					type: 'Normal',
				},
				id: 'oath',
			},
		] as never;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0.attributes.accuracy',
			reason: 'missing-attribute',
		});
	});

	it('rejects move snapshots outside the Phase 1 slice', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 0).creature.moves = [
			{
				attributes: {
					accuracy: 100,
					alwaysHits: true,
					category: 'Status',
					power: 0,
					pp: 30,
					priority: 0,
					target: 'self',
					type: 'Normal',
				},
				id: 'oath',
			},
		] as never;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0',
			reason: 'unsupported-move',
		});
	});

	it('rejects move snapshots with unsupported flags', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const move = CombatStartBuilder.combatant(primitives, 0).creature.moves[0];

		if (!move) {
			throw new Error('Missing catalog move');
		}

		CombatStartBuilder.combatant(primitives, 0).creature.moves = [
			{ ...move, attributes: { ...move.attributes, flags: [{ name: 'charge', value: 1 }] } },
		];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0',
			reason: 'unsupported-move',
		});
	});

	it('rejects combat and creature attributes outside Phase 1', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const first = CombatStartBuilder.combatant(primitives, 0);

		primitives.attributes = { power: 5 };
		first.creature.attributes = { power: 5 };
		first.creature.abilities = [{}] as never;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'attributes.power',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.attributes.power',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.abilities',
			reason: 'invalid-combat',
		});
	});

	it('rejects a creature without an id', () => {
		const primitives = CombatStartBuilder.validPrimitives();

		CombatStartBuilder.combatant(primitives, 0).creature.id = '';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.id',
			reason: 'missing-id',
		});
	});

	it('aggregates every violation instead of stopping at the first', () => {
		const primitives = CombatStartBuilder.validPrimitives();
		const first = CombatStartBuilder.combatant(primitives, 0);

		delete CombatStartBuilder.attributes(primitives)['level'];
		CombatStartBuilder.attributes(primitives)['hp'] = 0;
		first.groupId = 'missing';

		const errors = EitherAssertions.errorsOf(CombatStartBuilder.fromPrimitives(primitives));

		expect(errors.length).toBeGreaterThanOrEqual(3);
		EitherAssertions.expectError(errors, { reason: 'missing-attribute' });
		EitherAssertions.expectError(errors, { reason: 'invalid-hp' });
		EitherAssertions.expectError(errors, { reason: 'invalid-membership' });
	});
});
