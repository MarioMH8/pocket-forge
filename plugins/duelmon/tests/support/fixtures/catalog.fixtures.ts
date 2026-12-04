import type { AttributeValues } from '@pocket-forge/attribute/domain';
import { DuelmonAttributeDefinitions, DuelmonCatalog } from '@pocket-forge/duelmon/catalog';
import { DuelmonMove, DuelmonSpecies } from '@pocket-forge/duelmon/domain';
import type { DuelmonMove as DuelmonMoveDataset } from '@pocket-forge/duelmon-dataset';
import { DuelmonDatasetMother } from '@pocket-forge/duelmon-dataset/mother/domain';
import { Move } from '@pocket-forge/move/domain';

/**
 * Scenario builder over the neutral Duelmon catalog.
 */
class CatalogFixture {
	/**
	 * Builds the catalog from the Mother dataset.
	 *
	 * @returns The neutral catalog.
	 */
	static catalog(): DuelmonCatalog {
		return DuelmonCatalog.fromDataset(DuelmonDatasetMother.create()).getRight();
	}

	/**
	 * Builds the catalog from the Mother dataset with the given moves.
	 *
	 * @param moves - Dataset Moves that replace the Mother moves.
	 * @returns The neutral catalog.
	 */
	static catalogWith(moves: readonly DuelmonMoveDataset[]): DuelmonCatalog {
		return DuelmonCatalog.fromDataset(DuelmonDatasetMother.create({ moves })).getRight();
	}

	/**
	 * Builds one dataset Move with sensible defaults.
	 *
	 * @param overrides - Move fields that replace the defaults.
	 * @returns The dataset Move.
	 */
	static move(overrides: Partial<DuelmonMoveDataset> & Pick<DuelmonMoveDataset, 'id'>): DuelmonMoveDataset {
		return {
			accuracy: true,
			category: 'Physical',
			flags: {},
			name: overrides.id,
			power: 40,
			pp: 35,
			priority: 0,
			target: 'normal',
			type: 'Normal',
			...overrides,
		};
	}
}

/**
 * Scenario builder over the catalog Moves.
 */
class MoveFixture {
	/**
	 * Reads one catalog Move and wraps it in the semantic view.
	 *
	 * @param id - Move identifier.
	 * @returns The Move view.
	 */
	static catalogMove(id: string): DuelmonMove {
		const found = CatalogFixture.catalog().findMove(id);

		if (!found) {
			throw new Error(`Missing fixture move "${id}"`);
		}

		return DuelmonMove.fromMove(found);
	}

	/**
	 * Builds a synthetic Move with the `tackle` identifier, which the Phase 1
	 * content set accepts.
	 *
	 * @param overrides - Attributes that replace the defaults.
	 * @returns The Move view.
	 */
	static move(overrides: AttributeValues = {}): DuelmonMove {
		return this.build('tackle', overrides);
	}

	/**
	 * Builds a synthetic Move with every effect attribute available.
	 *
	 * @param overrides - Attributes that replace the defaults.
	 * @returns The Move view.
	 */
	static syntheticMove(overrides: AttributeValues = {}): DuelmonMove {
		return this.build('all-effects', overrides);
	}

	private static build(id: string, overrides: AttributeValues): DuelmonMove {
		return DuelmonMove.fromMove(
			Move.create(
				id,
				{
					accuracy: 100,
					alwaysHits: true,
					category: 'Physical',
					power: 40,
					pp: 35,
					priority: 0,
					target: 'singleOpponent',
					type: 'Normal',
					...overrides,
				},
				[...DuelmonAttributeDefinitions.MOVE]
			)
		);
	}
}

/**
 * Scenario builder over the catalog Species.
 */
class SpeciesFixture {
	/**
	 * Reads one catalog Species and wraps it in the semantic view.
	 *
	 * @param id - Species identifier.
	 * @returns The species view.
	 */
	static catalogSpecies(id: string): DuelmonSpecies {
		const found = CatalogFixture.catalog().findSpecies(id);

		if (!found) {
			throw new Error(`Missing fixture species "${id}"`);
		}

		return DuelmonSpecies.fromSpecies(found);
	}
}

export { CatalogFixture, MoveFixture, SpeciesFixture };
