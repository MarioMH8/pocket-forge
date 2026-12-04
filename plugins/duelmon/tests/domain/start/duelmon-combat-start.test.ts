import { describe, expect, it } from 'bun:test';

import EitherAssertions from '../../support/assertions/either.assertions';
import { CombatStartFixture } from '../../support/fixtures/combat-start.fixtures';

describe('DuelmonCombatStart.create', () => {
	it('hydrates a valid initial state', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const result = CombatStartFixture.fromPrimitives(primitives);

		expect(result.isRight()).toBe(true);
		expect(result.getRight().toPrimitives()).toEqual(primitives);
	});

	it('rejects a missing combat id', () => {
		const primitives = CombatStartFixture.validPrimitives();

		primitives.id = '';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'id',
			reason: 'invalid-combat',
		});
	});

	it('rejects a combat that is not active', () => {
		const primitives = CombatStartFixture.validPrimitives();

		primitives.status = 'completed';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'status',
			reason: 'invalid-combat',
		});
	});

	it('rejects an invalid random state', () => {
		const primitives = CombatStartFixture.validPrimitives();

		(primitives as { randomPocket?: unknown }).randomPocket = { seed: 1.5, state: 42 };

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'randomPocket',
			reason: 'invalid-random-pocket',
		});
	});

	it('rejects a combat without exactly two groups', () => {
		const primitives = CombatStartFixture.validPrimitives();

		primitives.groups.push(structuredClone(CombatStartFixture.group(primitives, 1)));

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups',
			reason: 'invalid-group-count',
		});
	});

	it('rejects a group without exactly one combatant', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.group(primitives, 1).combatants.push(
			structuredClone(CombatStartFixture.combatant(primitives, 0))
		);

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.1.combatants',
			reason: 'invalid-combatant-count',
		});
	});

	it('rejects duplicated group ids', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.group(primitives, 1).id = 'player';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.1.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects duplicated combatant ids', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 1).id = CombatStartFixture.combatant(primitives, 0).id;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects duplicated creature ids', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 1).creature.id = CombatStartFixture.combatant(
			primitives,
			0
		).creature.id;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.creature.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects a combatant that belongs to another group', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 0).groupId = 'opponent';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.groupId',
			reason: 'invalid-membership',
		});
	});

	it('rejects groups without exactly one active combatant', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const groupAttributes = CombatStartFixture.group(primitives, 0).attributes;

		groupAttributes['activeCombatantIds'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});

		groupAttributes['activeCombatantIds'] = ['player-emberling', 'opponent-aquafin'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});

		groupAttributes['activeCombatantIds'] = ['missing'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});
	});

	it('rejects missing and out-of-range battle attributes', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const combatantAttributes = CombatStartFixture.attributes(primitives);

		delete combatantAttributes['level'];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.level',
			reason: 'missing-attribute',
		});

		combatantAttributes['level'] = 0;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.level',
			reason: 'invalid-attribute',
		});

		combatantAttributes['movePp'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.movePp',
			reason: 'invalid-attribute',
		});
	});

	it('rejects current hp outside its valid range', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const combatantAttributes = CombatStartFixture.attributes(primitives);

		combatantAttributes['hp'] = 0;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.hp',
			reason: 'invalid-hp',
		});

		combatantAttributes['hp'] = 105;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.attributes.hp',
			reason: 'invalid-hp',
		});
	});

	it('rejects creatures without species or types', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const first = CombatStartFixture.combatant(primitives, 0);
		const second = CombatStartFixture.combatant(primitives, 1);

		first.creature.species.id = '';
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.id',
			reason: 'missing-species',
		});

		second.creature.species.attributes['types'] = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.1.combatants.0.creature.species.attributes.types',
			reason: 'missing-types',
		});
	});

	it('rejects missing, oversized, and duplicated loadouts', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const first = CombatStartFixture.combatant(primitives, 0);
		const [move] = first.creature.moves;

		if (!move) {
			throw new Error('Missing fixture move');
		}

		first.creature.moves = [];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves',
			reason: 'missing-moves',
		});

		first.creature.moves = Array.from({ length: 5 }, (_, index) => ({ ...move, id: `move-${String(index)}` }));
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves',
			reason: 'invalid-moves',
		});

		first.creature.moves = [move, { ...move }];
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.1',
			reason: 'invalid-moves',
		});
	});

	it('rejects species snapshots without their base stats', () => {
		const primitives = CombatStartFixture.validPrimitives();

		delete CombatStartFixture.combatant(primitives, 0).creature.species.attributes['baseHp'];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.attributes.baseHp',
			reason: 'missing-attribute',
		});
	});

	it('rejects species snapshots with invalid base stats', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 0).creature.species.attributes['baseHp'] = 0;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.species.attributes.baseHp',
			reason: 'invalid-attribute',
		});
	});

	it('rejects move snapshots without their attributes', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 0).creature.moves = [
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

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0.attributes.accuracy',
			reason: 'missing-attribute',
		});
	});

	it('rejects move snapshots outside the Phase 1 slice', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 0).creature.moves = [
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

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0',
			reason: 'unsupported-move',
		});
	});

	it('rejects move snapshots with unsupported flags', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const move = CombatStartFixture.combatant(primitives, 0).creature.moves[0];

		if (!move) {
			throw new Error('Missing fixture move');
		}

		CombatStartFixture.combatant(primitives, 0).creature.moves = [
			{ ...move, attributes: { ...move.attributes, flags: [{ name: 'charge', value: 1 }] } },
		];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.moves.0',
			reason: 'unsupported-move',
		});
	});

	it('rejects combat and creature attributes outside Phase 1', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const first = CombatStartFixture.combatant(primitives, 0);

		primitives.attributes = { power: 5 };
		first.creature.attributes = { power: 5 };
		first.creature.abilities = [{}] as never;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'attributes.power',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.attributes.power',
			reason: 'invalid-attribute',
		});
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.abilities',
			reason: 'invalid-combat',
		});
	});

	it('rejects a creature without an id', () => {
		const primitives = CombatStartFixture.validPrimitives();

		CombatStartFixture.combatant(primitives, 0).creature.id = '';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives)), {
			path: 'groups.0.combatants.0.creature.id',
			reason: 'missing-id',
		});
	});

	it('aggregates every violation instead of stopping at the first', () => {
		const primitives = CombatStartFixture.validPrimitives();
		const first = CombatStartFixture.combatant(primitives, 0);

		delete CombatStartFixture.attributes(primitives)['level'];
		CombatStartFixture.attributes(primitives)['hp'] = 0;
		first.groupId = 'missing';

		const errors = EitherAssertions.errorsOf(CombatStartFixture.fromPrimitives(primitives));

		expect(errors.length).toBeGreaterThanOrEqual(3);
		EitherAssertions.expectError(errors, { reason: 'missing-attribute' });
		EitherAssertions.expectError(errors, { reason: 'invalid-hp' });
		EitherAssertions.expectError(errors, { reason: 'invalid-membership' });
	});
});
