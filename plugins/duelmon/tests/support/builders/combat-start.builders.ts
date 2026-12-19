import type { AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import type {
	Combat,
	CombatantGroupPrimitives,
	CombatantPrimitives,
	CombatPrimitives,
} from '@pocket-forge/combat/domain';
import type { DuelmonCombatant, DuelmonCombatantGroup, DuelmonCombatStartRequest } from '@pocket-forge/duelmon/domain';
import { DuelmonCombat, DuelmonCombatStart, DuelmonMove, DuelmonSpecies } from '@pocket-forge/duelmon/domain';

import DuelmonCombatStartBuilder from './duelmon-combat-start.builders';

type DeepMutable<T> = T extends readonly (infer U)[]
	? DeepMutable<U>[]
	: T extends object
		? { -readonly [K in keyof T]: DeepMutable<T[K]> }
		: T;

type MutableCombat = DeepMutable<CombatPrimitives>;

type MutableRequest = DeepMutable<DuelmonCombatStartRequest>;

type MutableRequestCombatant = MutableRequest['groups'][number]['combatants'][number];

type MutableRequestGroup = MutableRequest['groups'][number];

type StartResult = ReturnType<typeof DuelmonCombatStart.fromContent>;

/**
 * Scenario builder over the content-to-state start contract.
 */
class CombatStartContentBuilder {
	/**
	 * Reads one combatant inside the mutable start request.
	 *
	 * @param request - Mutable start request.
	 * @param groupIndex - Group position.
	 * @param combatantIndex - Combatant position inside the group.
	 * @returns The combatant request.
	 */
	static combatant(request: MutableRequest, groupIndex: number, combatantIndex = 0): MutableRequestCombatant {
		const value = this.group(request, groupIndex).combatants[combatantIndex];

		if (!value) {
			throw new Error(`Missing combatant at index ${String(combatantIndex)}`);
		}

		return value;
	}

	/**
	 * Reads one group inside the mutable start request.
	 *
	 * @param request - Mutable start request.
	 * @param index - Group position.
	 * @returns The group request.
	 */
	static group(request: MutableRequest, index: number): MutableRequestGroup {
		const value = request.groups[index];

		if (!value) {
			throw new Error(`Missing group at index ${String(index)}`);
		}

		return value;
	}

	/**
	 * Reads one Move from the dataset catalog.
	 *
	 * @param id - Move identifier.
	 * @returns The Move view.
	 */
	static moveView(id: string): DuelmonMove {
		const move = DuelmonCombatStartBuilder.catalog().findMove(id);

		if (!move) {
			throw new Error(`Missing catalog move "${id}"`);
		}

		return DuelmonMove.fromMove(move);
	}

	/**
	 * Reads one species from the dataset catalog.
	 *
	 * @param id - Species identifier.
	 * @returns The species view.
	 */
	static speciesView(id: string): DuelmonSpecies {
		const species = DuelmonCombatStartBuilder.catalog().findSpecies(id);

		if (!species) {
			throw new Error(`Missing catalog species "${id}"`);
		}

		return DuelmonSpecies.fromSpecies(species);
	}

	/**
	 * Resolves a start request against the dataset catalog.
	 *
	 * @param request - Start request.
	 * @returns The start result.
	 */
	static start(request: DuelmonCombatStartRequest): StartResult {
		return DuelmonCombatStart.fromContent(
			request,
			DuelmonCombatStartBuilder.catalog(),
			DuelmonCombatStartBuilder.DEFINITIONS
		);
	}

	/**
	 * Returns a deep mutable copy of the start request.
	 *
	 * @returns The mutable starting request.
	 */
	static valid(): MutableRequest {
		return structuredClone(DuelmonCombatStartBuilder.request()) as MutableRequest;
	}
}

/**
 * Scenario builder over the combat start contract.
 *
 * The neutral primitives path mutates a deep copy of the start primitives;
 * the content path resolves a deep copy of the start request against the
 * dataset catalog.
 */
class CombatStartBuilder {
	/**
	 * Reads the attributes of one combatant inside the mutable primitives.
	 *
	 * @param primitives - Mutable combat primitives.
	 * @param groupIndex - Group position.
	 * @returns The combatant attributes.
	 */
	static attributes(primitives: MutableCombat, groupIndex = 0): DeepMutable<AttributeValues> {
		return this.combatant(primitives, groupIndex).attributes;
	}

	/**
	 * Reads one combatant inside the mutable primitives.
	 *
	 * @param primitives - Mutable combat primitives.
	 * @param groupIndex - Group position.
	 * @param combatantIndex - Combatant position inside the group.
	 * @returns The combatant primitives.
	 */
	static combatant(
		primitives: MutableCombat,
		groupIndex: number,
		combatantIndex = 0
	): DeepMutable<CombatantPrimitives> {
		const value = this.group(primitives, groupIndex).combatants[combatantIndex];

		if (!value) {
			throw new Error(`Missing combatant at index ${String(combatantIndex)}`);
		}

		return value;
	}

	/**
	 * Resolves a start request against the dataset catalog.
	 *
	 * @param request - Start request.
	 * @returns The start result.
	 */
	static fromContent(request: DuelmonCombatStartRequest = DuelmonCombatStartBuilder.request()): StartResult {
		return CombatStartContentBuilder.start(request);
	}

	/**
	 * Builds mutable primitives into a combat.
	 *
	 * @param primitives - Mutable combat primitives.
	 * @returns The start result.
	 */
	static fromPrimitives(primitives: MutableCombat): ReturnType<typeof DuelmonCombatStart.create> {
		return DuelmonCombatStart.create(primitives, DuelmonCombatStartBuilder.DEFINITIONS);
	}

	/**
	 * Reads one group inside the mutable primitives.
	 *
	 * @param primitives - Mutable combat primitives.
	 * @param index - Group position.
	 * @returns The group primitives.
	 */
	static group(primitives: MutableCombat, index: number): DeepMutable<CombatantGroupPrimitives> {
		const value = primitives.groups[index];

		if (!value) {
			throw new Error(`Missing group at index ${String(index)}`);
		}

		return value;
	}

	/**
	 * Reads the Move PP records of one combatant inside the mutable primitives.
	 *
	 * @param primitives - Mutable combat primitives.
	 * @param groupIndex - Group position.
	 * @returns The mutable Move PP records.
	 */
	static movePp(primitives: MutableCombat, groupIndex = 0): AttributeRecord[] {
		const value = this.attributes(primitives, groupIndex)['movePp'];

		if (!Array.isArray(value) || value.some(entry => typeof entry !== 'object' || Array.isArray(entry))) {
			throw new Error('Missing Move PP records');
		}

		return value as AttributeRecord[];
	}

	/**
	 * Returns the start combat primitives.
	 *
	 * @returns The starting primitives.
	 */
	static primitives(): CombatPrimitives {
		return DuelmonCombatStartBuilder.primitives();
	}

	/**
	 * Returns the start request.
	 *
	 * @returns The starting request.
	 */
	static request(): DuelmonCombatStartRequest {
		return DuelmonCombatStartBuilder.request();
	}

	/**
	 * Requires one active combatant inside a group view.
	 *
	 * @param combatantGroup - Group view.
	 * @returns The active combatant.
	 */
	static requireActiveCombatant(combatantGroup: DuelmonCombatantGroup): DuelmonCombatant {
		const [value] = combatantGroup.activeCombatants();

		if (!value) {
			throw new Error(`Group "${combatantGroup.id}" has no active combatant`);
		}

		return value;
	}

	/**
	 * Requires one group inside the semantic combat view.
	 *
	 * @param combat - Combat view.
	 * @param id - Group identifier.
	 * @returns The group view.
	 */
	static requireGroup(combat: DuelmonCombat, id: string): DuelmonCombatantGroup {
		const value = combat.group(id);

		if (!value) {
			throw new Error(`Missing combat group "${id}"`);
		}

		return value;
	}

	/**
	 * Starts the builder content and returns the started combat.
	 *
	 * @returns The started neutral combat.
	 */
	static started(): Combat {
		const result = this.fromContent();

		if (result.isLeft()) {
			throw new Error(
				`Start content is invalid: ${result
					.getLeft()
					.map(error => error.reason)
					.join(', ')}`
			);
		}

		return result.getRight();
	}

	/**
	 * Returns a deep mutable copy of the start combat primitives.
	 *
	 * @returns The mutable starting primitives.
	 */
	static validPrimitives(): MutableCombat {
		return structuredClone(DuelmonCombatStartBuilder.primitives());
	}

	/**
	 * Returns a deep mutable copy of the start request.
	 *
	 * @returns The mutable starting request.
	 */
	static validRequest(): MutableRequest {
		return CombatStartContentBuilder.valid();
	}
}

export { CombatStartBuilder, CombatStartContentBuilder };
