import { DuelmonDatasetBuilder, DuelmonGen1Normalizer } from '@pocket-forge/duelmon-dataset';
import { describe, expect, it } from 'bun:test';

import TablesBuilder from './support/builders/tables.builders';

describe('DuelmonDatasetBuilder.build', () => {
	it('keeps only the 151 Gen 1 species and merges inherited stats', () => {
		const dataset = DuelmonDatasetBuilder.build({ commit: 'builder-commit', tables: TablesBuilder.tables() });

		expect(dataset.species.map(species => species.id)).toEqual(['emberling', 'aquafin', 'stonelet']);
		expect(dataset.species[0]).toEqual({
			baseStats: TablesBuilder.stats({ atk: 77 }),
			id: 'emberling',
			name: 'Emberling',
			num: 1,
			types: ['Fire'],
		});
		expect(dataset.species[1]?.baseStats).toMatchObject({ spa: 80, spd: 80 });
	});

	it('keeps only Gen 1 moves, merges overrides, and derives the category', () => {
		const dataset = DuelmonDatasetBuilder.build({ commit: 'builder-commit', tables: TablesBuilder.tables() });
		const moves = new Map(dataset.moves.map(move => [move.id, move]));

		expect(dataset.moves.map(move => move.id)).toEqual(['strike', 'spark', 'oath', 'ward', 'wild']);
		expect(moves.get('strike')).toMatchObject({
			accuracy: 100,
			boosts: { def: -1 },
			category: 'Physical',
			critRatio: 2,
			drain: [1, 2],
			flags: { contact: 1 },
			multihit: [2, 5],
			power: 40,
			recoil: [33, 100],
			secondary: { chance: 10, status: 'burn' },
			status: 'paralysis',
			volatileStatus: 'struck',
		});
	});

	it('uses the base category and the merged type to classify a move', () => {
		const dataset = DuelmonDatasetBuilder.build({ commit: 'builder-commit', tables: TablesBuilder.tables() });
		const moves = new Map(dataset.moves.map(move => [move.id, move]));

		expect(moves.get('spark')).toMatchObject({
			accuracy: 90,
			category: 'Special',
			power: 40,
			priority: 1,
			secondary: { boosts: { spe: -1 }, chance: 33 },
			target: 'all',
			type: 'Water',
		});
		expect(moves.get('oath')).toMatchObject({ category: 'Status', name: 'Oath', pp: 10 });
		expect(moves.get('wild')).toMatchObject({ category: 'Special', type: 'Water' });
	});

	it('drops Fairy and falls back to Normal when no Gen 1 type remains', () => {
		const tables = TablesBuilder.tables();
		const dataset = DuelmonDatasetBuilder.build({
			commit: 'builder-commit',
			tables: {
				...tables,
				pokedex: {
					...tables.pokedex,
					aquafin: {
						...(tables.pokedex['aquafin'] as Record<string, unknown>),
						types: ['Water', 'Fairy'],
					},
					emberling: {
						...(tables.pokedex['emberling'] as Record<string, unknown>),
						types: ['Fairy'],
					},
				},
			},
		});
		const species = new Map(dataset.species.map(entry => [entry.id, entry]));

		expect(species.get('emberling')?.types).toEqual(['Normal']);
		expect(species.get('aquafin')?.types).toEqual(['Water']);
	});

	it('normalizes ??? move types to Normal', () => {
		const tables = TablesBuilder.tables();
		const dataset = DuelmonDatasetBuilder.build({
			commit: 'builder-commit',
			tables: {
				...tables,
				moves: {
					...tables.moves,
					bide: {
						accuracy: 100,
						basePower: 0,
						category: 'Physical',
						flags: {},
						name: 'Bide',
						num: 6,
						pp: 10,
						priority: 0,
						target: 'self',
						type: '???',
					},
				},
			},
		});
		const moves = new Map(dataset.moves.map(move => [move.id, move]));

		expect(moves.get('bide')).toMatchObject({ category: 'Physical', power: 0, type: 'Normal' });
	});

	it('drops non-Gen 1 types from the chart and from every damage table', () => {
		const dataset = DuelmonDatasetBuilder.build({ commit: 'builder-commit', tables: TablesBuilder.tables() });

		expect(Object.keys(dataset.typechart)).toHaveLength(15);
		expect(dataset.typechart).not.toHaveProperty('dark');
		expect(dataset.typechart).not.toHaveProperty('fairy');
		expect(dataset.typechart).not.toHaveProperty('steel');
		expect(Object.keys(dataset.typechart['Bug'] ?? {})).toHaveLength(15);
		expect(dataset.typechart['Bug']).toEqual(TablesBuilder.gen1Damage({ Bug: 2, Ghost: 3, Poison: 1 }));
		expect(dataset.typechart['Fire']).toEqual(TablesBuilder.gen1Damage({ Fire: 2, Water: 1 }));
	});

	it('pins the source and omits Gen 1 abilities', () => {
		const dataset = DuelmonDatasetBuilder.build({ commit: 'builder-commit', tables: TablesBuilder.tables() });

		expect(dataset).toMatchObject({
			abilities: [],
			generation: 1,
			source: { commit: 'builder-commit', repository: 'smogon/pokemon-showdown' },
		});
	});

	it('rejects an empty commit', () => {
		expect(() => DuelmonDatasetBuilder.build({ commit: ' ', tables: TablesBuilder.tables() })).toThrow(
			'Showdown commit'
		);
	});
});

describe('DuelmonGen1Normalizer.moveTarget', () => {
	it('maps every raw Showdown target to the neutral vocabulary', () => {
		const cases = [
			['all', 'allOpponents'],
			['allAdjacent', 'allAdjacent'],
			['allAdjacentFoes', 'allOpponents'],
			['allySide', 'ownSide'],
			['allyTeam', 'ownSide'],
			['any', 'anyOpponent'],
			['normal', 'singleOpponent'],
			['randomNormal', 'randomOpponent'],
			['scripted', 'scripted'],
			['self', 'self'],
		] as const;

		for (const [raw, expected] of cases) {
			expect(DuelmonGen1Normalizer.moveTarget(raw)).toBe(expected);
		}
	});

	it('rejects an unknown raw target', () => {
		expect(() => DuelmonGen1Normalizer.moveTarget('unknown')).toThrow('Unknown Duelmon move target "unknown"');
	});
});
