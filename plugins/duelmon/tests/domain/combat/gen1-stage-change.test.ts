import type { Gen1Stat } from '@pocket-forge/duelmon/domain';
import { Gen1StageChange } from '@pocket-forge/duelmon/domain';
import { describe, expect, it } from 'bun:test';

const NEUTRAL_STAGES: Readonly<Record<Gen1Stat, number>> = {
	accuracy: 0,
	attack: 0,
	defense: 0,
	evasion: 0,
	special: 0,
	speed: 0,
};

describe('Gen1StageChange', () => {
	it('applies each boost to its stat and keeps the declaration order', () => {
		const changes = Gen1StageChange.apply(
			[
				{ stages: 2, stat: 'atk' },
				{ stages: 1, stat: 'spe' },
			],
			'player',
			NEUTRAL_STAGES
		);

		expect(changes.map(change => [change.stat, change.before, change.after, change.delta])).toEqual([
			['attack', 0, 2, 2],
			['speed', 0, 1, 1],
		]);
		expect(changes.map(change => change.attributeKey)).toEqual(['attackStage', 'speedStage']);
		expect(changes.map(change => change.targetId)).toEqual(['player', 'player']);
	});

	it('applies two boosts on the same stat in sequence', () => {
		const changes = Gen1StageChange.apply(
			[
				{ stages: 1, stat: 'atk' },
				{ stages: 1, stat: 'attack' },
			],
			'player',
			NEUTRAL_STAGES
		);

		expect(changes.map(change => [change.before, change.after])).toEqual([
			[0, 1],
			[1, 2],
		]);
	});

	it('applies two boosts that collapse into the special stat in sequence', () => {
		const changes = Gen1StageChange.apply(
			[
				{ stages: 1, stat: 'spa' },
				{ stages: 1, stat: 'spd' },
			],
			'player',
			NEUTRAL_STAGES
		);

		expect(changes.map(change => [change.stat, change.before, change.after])).toEqual([
			['special', 0, 1],
			['special', 1, 2],
		]);
	});

	it('reports the applied amount when the change saturates', () => {
		const changes = Gen1StageChange.apply([{ stages: 3, stat: 'attack' }], 'opponent', {
			...NEUTRAL_STAGES,
			attack: 5,
		});

		expect(changes).toHaveLength(1);
		expect(changes[0]).toMatchObject({ after: 6, before: 5, delta: 1, stat: 'attack', targetId: 'opponent' });
	});

	it('drops a boost that saturates into the current stage', () => {
		expect(
			Gen1StageChange.apply([{ stages: 1, stat: 'attack' }], 'player', { ...NEUTRAL_STAGES, attack: 6 })
		).toEqual([]);
		expect(
			Gen1StageChange.apply([{ stages: -1, stat: 'defense' }], 'player', { ...NEUTRAL_STAGES, defense: -6 })
		).toEqual([]);
	});

	it('lowers a stage down to the -6 bound', () => {
		const changes = Gen1StageChange.apply([{ stages: -2, stat: 'special' }], 'opponent', {
			...NEUTRAL_STAGES,
			special: -5,
		});

		expect(changes[0]).toMatchObject({ after: -6, before: -5, delta: -1 });
	});

	it('rejects a boost that names an unknown stat', () => {
		expect(() => Gen1StageChange.apply([{ stages: 1, stat: 'hp' }], 'player', NEUTRAL_STAGES)).toThrow(
			'A Move boost names the unknown stat "hp"'
		);
	});
});
