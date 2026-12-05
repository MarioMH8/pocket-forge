import type { AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import type { CombatantPrimitives, CombatPrimitives } from '@pocket-forge/combat/domain';
import { Combat as CombatEntity } from '@pocket-forge/combat/domain';
import { DuelmonCatalog } from '@pocket-forge/duelmon/catalog';
import type { DuelmonCombatStartDefinitions, DuelmonCombatStartRequest } from '@pocket-forge/duelmon/domain';
import { DuelmonMove, DuelmonMovePp, Gen1BattleStats } from '@pocket-forge/duelmon/domain';
import { DuelmonDatasetMother } from '@pocket-forge/duelmon-dataset/mother/domain';
import { RandomPocketMother } from '@pocket-forge/rng/mother/domain';

const EMBERLING_MOVES = ['ember-burst', 'tackle'] as const;
const AQUAFIN_MOVES = ['aqua-burst', 'tackle'] as const;

const EMBERLING_ATTRIBUTES: AttributeValues = {
	attack: 57,
	defense: 48,
	hp: 99,
	level: 50,
	maxHp: 99,
	special: 65,
	speed: 70,
};

const AQUAFIN_ATTRIBUTES: AttributeValues = {
	attack: 53,
	defense: 70,
	hp: 104,
	level: 50,
	maxHp: 104,
	special: 55,
	speed: 48,
};

/**
 * Scenario builder for the initial combat start contract.
 *
 * The default starting point is a Phase 1 demo: emberling on the player side
 * and aquafin on the opponent side, both at level 50 with a fixed seed. The
 * expected primitives pin the derived Gen 1 battle stats while the embedded
 * species and move snapshots come from the dataset catalog.
 */
export default class DuelmonCombatStartBuilder {
	/**
	 * Definitions that govern the initial combat state.
	 */
	static readonly DEFINITIONS: DuelmonCombatStartDefinitions = {
		combatant: [...Gen1BattleStats.DEFINITIONS, DuelmonMovePp.DEFINITION],
		group: [...Gen1BattleStats.GROUP_DEFINITIONS],
	};

	private static catalogCache: DuelmonCatalog | undefined;

	/**
	 * Returns the catalog built from the dataset.
	 *
	 * @returns The validated Duelmon catalog.
	 */
	static catalog(): DuelmonCatalog {
		this.catalogCache ??= DuelmonCatalog.fromDataset(DuelmonDatasetMother.create()).getRight();

		return this.catalogCache;
	}

	/**
	 * Builds the expected initial combat from the start primitives.
	 *
	 * @param overrides - Combat primitive fields to replace.
	 * @returns The initial combat.
	 */
	static combat(overrides: Partial<CombatPrimitives> = {}): CombatEntity {
		return CombatEntity.fromPrimitives(this.primitives(overrides));
	}

	/**
	 * Builds one creature snapshot from catalog content.
	 *
	 * @param id - Creature instance identifier.
	 * @param speciesId - Species identifier from the dataset.
	 * @param moveIds - Loadout move identifiers.
	 * @returns Creature primitives with embedded species and moves.
	 */
	static creature(id: string, speciesId: string, moveIds: readonly string[]): CombatantPrimitives['creature'] {
		const catalog = this.catalog();
		const species = catalog.findSpecies(speciesId);

		if (!species) {
			throw new Error(`Missing catalog species "${speciesId}"`);
		}

		const moves = moveIds.map(moveId => {
			const move = catalog.findMove(moveId);

			if (!move) {
				throw new Error(`Missing catalog move "${moveId}"`);
			}

			return move.toPrimitives();
		});

		return {
			abilities: [],
			attributes: {},
			id,
			moves,
			species: species.toPrimitives(),
		};
	}

	/**
	 * Builds the initial Move PP records for a loadout.
	 *
	 * @param moveIds - Loadout Move identifiers.
	 * @returns One record per Move with its catalog maximum.
	 */
	static movePp(moveIds: readonly string[]): AttributeRecord[] {
		const moves = moveIds.map(moveId => {
			const move = this.catalog().findMove(moveId);

			if (!move) {
				throw new Error(`Missing catalog move "${moveId}"`);
			}

			return DuelmonMove.fromMove(move);
		});

		return [...DuelmonMovePp.fromMoves(moves).toPrimitives()] as unknown as AttributeRecord[];
	}

	/**
	 * Builds the expected initial combat snapshot.
	 *
	 * @param overrides - Combat primitive fields to replace.
	 * @returns Initial combat primitives.
	 */
	static primitives(overrides: Partial<CombatPrimitives> = {}): CombatPrimitives {
		return {
			attributes: {},
			groups: [
				{
					attributes: { activeCombatantIds: ['player-emberling'] },
					combatants: [
						{
							attributes: {
								...EMBERLING_ATTRIBUTES,
								movePp: this.movePp(EMBERLING_MOVES),
							},
							creature: this.creature('emberling-1', 'emberling', EMBERLING_MOVES),
							groupId: 'player',
							id: 'player-emberling',
						},
					],
					id: 'player',
				},
				{
					attributes: { activeCombatantIds: ['opponent-aquafin'] },
					combatants: [
						{
							attributes: {
								...AQUAFIN_ATTRIBUTES,
								movePp: this.movePp(AQUAFIN_MOVES),
							},
							creature: this.creature('aquafin-1', 'aquafin', AQUAFIN_MOVES),
							groupId: 'opponent',
							id: 'opponent-aquafin',
						},
					],
					id: 'opponent',
				},
			],
			id: 'combat-1',
			randomPocket: RandomPocketMother.fixed().toPrimitives(),
			status: 'active',
			...overrides,
		};
	}

	/**
	 * Builds the Phase 1 demo start request.
	 *
	 * @param overrides - Start request fields to replace.
	 * @returns The authored starting point.
	 */
	static request(overrides: Partial<DuelmonCombatStartRequest> = {}): DuelmonCombatStartRequest {
		return {
			groups: [
				{
					activeCombatantIds: ['player-emberling'],
					combatants: [
						{
							creatureId: 'emberling-1',
							id: 'player-emberling',
							moveIds: [...EMBERLING_MOVES],
							speciesId: 'emberling',
						},
					],
					id: 'player',
				},
				{
					activeCombatantIds: ['opponent-aquafin'],
					combatants: [
						{
							creatureId: 'aquafin-1',
							id: 'opponent-aquafin',
							moveIds: [...AQUAFIN_MOVES],
							speciesId: 'aquafin',
						},
					],
					id: 'opponent',
				},
			],
			id: 'combat-1',
			seed: 42,
			...overrides,
		};
	}
}
