import { Combat } from '@pocket-forge/combat/domain';
import { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';
import { DuelmonCombatStart, Gen1BattleState, Phase2MoveConstraints } from '@pocket-forge/duelmon/domain';
import { DuelmonDatasetMother } from '@pocket-forge/duelmon-dataset/mother/domain';
import { describe, expect, it } from 'bun:test';

import EitherAssertions from '../../support/assertions/either.assertions';
import { CombatStartContentBuilder } from '../../support/builders/combat-start.builders';
import DuelmonCombatStartBuilder from '../../support/builders/duelmon-combat-start.builders';

describe('DuelmonCombatStart.fromContent', () => {
	it('builds the initial state from valid content', () => {
		const result = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request());

		expect(result.isRight()).toBe(true);
		expect(result.getRight().toPrimitives()).toEqual(DuelmonCombatStartBuilder.primitives());
	});

	it('assigns the Phase 1 level to every combatant', () => {
		const combat = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request()).getRight();

		expect(combat.groups.map(groupEntry => groupEntry.combatants[0]?.attributes.toPrimitives()['level'])).toEqual([
			50, 50,
		]);
	});

	it('produces the same state twice and survives a round trip', () => {
		const first = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request()).getRight().toPrimitives();
		const second = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request()).getRight().toPrimitives();

		expect(second).toEqual(first);
		expect(Combat.fromPrimitives(first).toPrimitives()).toEqual(first);
	});

	it('only carries the Phase 3 battle attributes', () => {
		const primitives = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request())
			.getRight()
			.toPrimitives();

		expect(Object.keys(primitives.attributes)).toEqual([]);

		for (const groupEntry of primitives.groups) {
			expect(Object.keys(groupEntry.attributes)).toEqual(['activeCombatantIds']);

			for (const combatantEntry of groupEntry.combatants) {
				expect(
					Object.keys(combatantEntry.attributes).toSorted((left, right) => left.localeCompare(right))
				).toEqual([
					'accuracyStage',
					'attack',
					'attackStage',
					'defense',
					'defenseStage',
					'evasionStage',
					'hp',
					'level',
					'maxHp',
					'movePp',
					'sleepTurns',
					'special',
					'specialStage',
					'speed',
					'speedStage',
					'status',
					'toxicCounter',
				]);
				expect(combatantEntry.attributes['movePp']).toBeDefined();
			}
		}
	});

	it('initializes the Gen 1 battle state on every combatant', () => {
		const primitives = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request())
			.getRight()
			.toPrimitives();
		const combatants = primitives.groups.flatMap(groupEntry => groupEntry.combatants);

		for (const combatantEntry of combatants) {
			for (const [key, value] of Object.entries(Gen1BattleState.initialValues())) {
				expect(combatantEntry.attributes[key]).toBe(value);
			}
		}
	});

	it('initializes the Move PP from the catalog maximum', () => {
		const primitives = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request())
			.getRight()
			.toPrimitives();
		const combatants = primitives.groups.flatMap(groupEntry => groupEntry.combatants);

		for (const combatantEntry of combatants) {
			const movePp = combatantEntry.attributes['movePp'];

			expect(Array.isArray(movePp)).toBe(true);

			for (const move of combatantEntry.creature.moves) {
				const catalogMove = CombatStartContentBuilder.moveView(move.id);

				expect(movePp).toContainEqual({
					current: catalogMove.pp,
					max: catalogMove.pp,
					moveId: move.id,
				});
			}
		}
	});

	it('keeps one Move PP record per known Move without duplicates', () => {
		const primitives = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request())
			.getRight()
			.toPrimitives();
		const combatants = primitives.groups.flatMap(groupEntry => groupEntry.combatants);

		for (const combatantEntry of combatants) {
			const movePp = combatantEntry.attributes['movePp'];
			const moveIds = combatantEntry.creature.moves.map(move => move.id);

			expect(Array.isArray(movePp)).toBe(true);

			if (!Array.isArray(movePp)) {
				continue;
			}

			const records = movePp as { moveId: string }[];

			expect(records.map(record => record.moveId)).toEqual(moveIds);
			expect(new Set(records.map(record => record.moveId)).size).toBe(records.length);
		}
	});

	it('uses the request seed for the random state', () => {
		const primitives = CombatStartContentBuilder.start(DuelmonCombatStartBuilder.request({ seed: 7 }))
			.getRight()
			.toPrimitives();

		expect(primitives.randomPocket).toEqual({ seed: 7, state: 7 });
	});

	it('rejects a duplicated loadout without throwing', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = ['tackle', 'tackle'];

		expect(() => CombatStartContentBuilder.start(request)).not.toThrow();
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			reason: 'invalid-moves',
		});
	});

	it('rejects a loadout above four Moves without throwing', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = [
			'tackle',
			'ember-burst',
			'ember-spark',
			'aqua-burst',
			'quick-jab',
		];

		expect(() => CombatStartContentBuilder.start(request)).not.toThrow();
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			reason: 'invalid-moves',
		});
	});

	it('rejects unknown species', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).speciesId = 'missing';

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.0.combatants.0.creature.species.id',
			reason: 'unknown-species',
		});
	});

	it('rejects unknown moves', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = ['tackle', 'missing'];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.0.combatants.0.creature.moves.1',
			reason: 'unknown-move',
		});
	});

	it('rejects moves outside the Phase 1 slice', () => {
		for (const moveId of [
			'dragonrage',
			'flare',
			'nightshade',
			'oath',
			'petaldance',
			'psywave',
			'rage',
			'seismictoss',
			'self-bash',
			'thrash',
		] as const) {
			const request = CombatStartContentBuilder.valid();

			CombatStartContentBuilder.combatant(request, 0).moveIds = [moveId];

			EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
				path: 'groups.0.combatants.0.creature.moves.0',
				reason: 'unsupported-move',
			});
		}
	});

	it('rejects duplicated creature ids without creating a partial combat', () => {
		const request = CombatStartContentBuilder.valid();
		const first = CombatStartContentBuilder.combatant(request, 0);
		const second = CombatStartContentBuilder.combatant(request, 1);

		second.creatureId = first.creatureId;

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.1.combatants.0.creature.id',
			reason: 'duplicate-id',
		});
	});

	it('rejects moves with flags outside the Phase 1 slice', () => {
		const charge = {
			accuracy: true as const,
			category: 'Special' as const,
			flags: { charge: 1 },
			id: 'solar-beam',
			name: 'Solar Beam',
			power: 120,
			pp: 10,
			priority: 0,
			target: 'normal',
			type: 'Grass' as const,
		};
		const catalog = DuelmonCatalog.fromDataset(
			DuelmonDatasetMother.create({ moves: [...DuelmonDatasetMother.moves(), charge] })
		).getRight();
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = ['solar-beam'];

		const result = DuelmonCombatStart.fromContent(request, catalog, DuelmonCombatStartBuilder.DEFINITIONS);

		expect(result.isLeft()).toBe(true);

		const [error] = result.getLeft();

		expect(error?.reason).toBe('unsupported-move');
		expect(error?.path).toBe('groups.0.combatants.0.creature.moves.0');
		expect(error?.message).toContain('charge');
	});

	it('rejects a missing loadout', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = [];

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.0.combatants.0.creature.moves',
			reason: 'missing-moves',
		});
	});

	it('rejects a malformed request', () => {
		const request = CombatStartContentBuilder.valid();

		request.seed = 1.5;
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'seed',
			reason: 'invalid-request',
		});

		CombatStartContentBuilder.combatant(request, 0).speciesId = '';
		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.0.combatants.0.speciesId',
			reason: 'invalid-request',
		});
	});

	it('aggregates every content failure', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).speciesId = 'missing-species';
		CombatStartContentBuilder.combatant(request, 1).moveIds = ['tackle', 'missing-move'];

		expect(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)).length).toBeGreaterThanOrEqual(2);
	});

	it('rejects a request without exactly two groups', () => {
		const request = CombatStartContentBuilder.valid();

		request.groups.splice(1);

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups',
			reason: 'invalid-group-count',
		});
	});

	it('rejects a request with more than one active combatant', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.group(request, 0).activeCombatantIds.push('other');

		EitherAssertions.expectError(EitherAssertions.errorsOf(CombatStartContentBuilder.start(request)), {
			path: 'groups.0.attributes.activeCombatantIds',
			reason: 'invalid-active-combatant',
		});
	});

	it('aggregates structural request errors with content errors', () => {
		const request = CombatStartContentBuilder.valid();
		const extraGroup = structuredClone(CombatStartContentBuilder.group(request, 1));

		extraGroup.id = 'extra';
		extraGroup.activeCombatantIds = ['extra-combatant'];

		const [extraCombatant] = extraGroup.combatants;

		if (!extraCombatant) {
			throw new Error('Missing extra combatant');
		}

		extraCombatant.id = 'extra-combatant';
		request.groups.push(extraGroup);
		CombatStartContentBuilder.combatant(request, 0).moveIds = ['ember-burst', 'missing'];

		const errors = EitherAssertions.errorsOf(CombatStartContentBuilder.start(request));

		EitherAssertions.expectError(errors, { path: 'groups', reason: 'invalid-group-count' });
		EitherAssertions.expectError(errors, {
			path: 'groups.0.combatants.0.creature.moves.1',
			reason: 'unknown-move',
		});
	});
});

describe('Phase 1 minimum content set', () => {
	const catalog = DuelmonCombatStartBuilder.catalog();
	const SPECIES_IDS = ['aquafin', 'emberling', 'sprout'] as const;
	const MOVE_IDS = ['aqua-burst', 'ember-burst', 'leaf-lash', 'quick-jab', 'shade', 'tackle'] as const;
	const LOADOUTS = {
		aquafin: ['aqua-burst', 'tackle'],
		emberling: ['ember-burst', 'tackle'],
		sprout: ['leaf-lash', 'tackle'],
	} as const;

	it('provides three creatures with distinct types', () => {
		const types = SPECIES_IDS.flatMap(id => CombatStartContentBuilder.speciesView(id).types);

		expect(SPECIES_IDS).toHaveLength(3);
		expect(new Set(types).size).toBeGreaterThanOrEqual(2);
	});

	it('provides four to six simple moves with physical and special categories', () => {
		const moves = MOVE_IDS.map(id => CombatStartContentBuilder.moveView(id));

		expect(moves.length).toBeGreaterThanOrEqual(4);
		expect(moves.length).toBeLessThanOrEqual(6);

		for (const move of moves) {
			expect(Phase2MoveConstraints.unsupportedReason(move)).toBeUndefined();
		}

		expect(moves.some(move => move.category === 'Physical')).toBe(true);
		expect(moves.some(move => move.category === 'Special')).toBe(true);
		expect(moves.some(move => move.priority > 0)).toBe(true);
	});

	it('includes an affinity case and loadouts drawn from the minimum set', () => {
		expect(catalog.typeMultipliers('Fire', ['Water'])).toEqual([0.5]);
		expect(catalog.typeMultipliers('Water', ['Fire'])).toEqual([2]);

		for (const id of Object.values(LOADOUTS).flat()) {
			expect(MOVE_IDS).toContain(id);
		}
	});
});

describe('Phase 2 accuracy content', () => {
	const MISSABLE_MOVE = 'ember-spark';
	const ALWAYS_HITS_MOVE = 'ember-burst';

	it('includes a compatible move that can miss and an always-hitting move', () => {
		const missable = CombatStartContentBuilder.moveView(MISSABLE_MOVE);
		const alwaysHits = CombatStartContentBuilder.moveView(ALWAYS_HITS_MOVE);

		expect(missable.accuracy).toBeLessThan(100);
		expect(missable.alwaysHits).toBe(false);
		expect(missable.isDamaging).toBe(true);
		expect(missable.hasPrimaryStatus).toBe(false);
		expect(missable.hasVolatileStatus).toBe(false);
		expect(missable.hasSecondaryEffect).toBe(false);
		expect(missable.changesStages).toBe(false);
		expect(Phase2MoveConstraints.unsupportedReason(missable)).toBeUndefined();

		expect(alwaysHits.accuracy).toBe(100);
		expect(alwaysHits.alwaysHits).toBe(true);
		expect(Phase2MoveConstraints.unsupportedReason(alwaysHits)).toBeUndefined();
	});

	it('starts a combat with the missable move in a loadout', () => {
		const request = CombatStartContentBuilder.valid();

		CombatStartContentBuilder.combatant(request, 0).moveIds = [MISSABLE_MOVE, ALWAYS_HITS_MOVE];

		const result = CombatStartContentBuilder.start(request);

		expect(result.isRight()).toBe(true);

		const moves = result
			.getRight()
			.toPrimitives()
			.groups[0]?.combatants[0]?.creature.moves.map(move => move.id);

		expect(moves).toEqual([MISSABLE_MOVE, ALWAYS_HITS_MOVE]);
	});
});
