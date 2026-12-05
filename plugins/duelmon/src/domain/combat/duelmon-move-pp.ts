import InvalidArgumentError from '@hexadrop/error/invalid-argument';
import type { AttributeRecord, AttributeValues } from '@pocket-forge/attribute/domain';
import { AttributeDefinition } from '@pocket-forge/attribute/domain';
import type { CombatPrimitives } from '@pocket-forge/combat/domain';

import type { DuelmonMove } from '../move/duelmon-move';
import { DuelmonAttributeReader } from '../support/duelmon-attribute-reader';

const MAX_MOVES = 4;
const MAX_PP = 64;

const MOVE_PP_ENTRY = AttributeDefinition.create({
	constraints: {
		fields: [
			AttributeDefinition.create({
				constraints: { minLength: 1 },
				key: 'moveId',
				required: true,
				type: 'string',
			}),
			AttributeDefinition.create({
				constraints: { max: MAX_PP, min: 0 },
				key: 'current',
				required: true,
				type: 'number',
			}),
			AttributeDefinition.create({
				constraints: { max: MAX_PP, min: 1 },
				key: 'max',
				required: true,
				type: 'number',
			}),
		],
	},
	key: 'movePpEntry',
	required: true,
	type: 'record',
});

/**
 * One persisted Move PP record.
 *
 * The record is plain data: it adds the current uses to the maximum the catalog
 * already declares for the Move.
 */
interface DuelmonMovePpEntry {
	/**
	 * Uses left in the current combat.
	 */
	readonly current: number;
	/**
	 * Maximum uses read from the catalog.
	 */
	readonly max: number;
	/**
	 * Move the record pays for.
	 */
	readonly moveId: string;
}

/**
 * Per-combatant Move PP state.
 *
 * The value is the semantic form of the `movePp` battle attribute: one closed
 * record per known Move. It is explicit instead of positional, avoids coupling
 * with `creature.moves`, and stays serializable because it only holds plain
 * records.
 */
class DuelmonMovePp {
	/**
	 * Attribute definition that governs the records in a combatant.
	 *
	 * A combatant knows at most four Moves, and no Move declares more than the
	 * Gen 1 PP ceiling, so the definition bounds both the list and each record.
	 */
	static readonly DEFINITION = AttributeDefinition.create({
		constraints: { itemDefinition: MOVE_PP_ENTRY, maxLength: MAX_MOVES, minLength: 1 },
		key: 'movePp',
		required: true,
		type: 'array',
	});

	/**
	 * Attribute key that carries the records.
	 */
	static readonly KEY = DuelmonMovePp.DEFINITION.key;

	/**
	 * Records in catalog loadout order.
	 */
	readonly entries: readonly DuelmonMovePpEntry[];

	private constructor(entries: readonly DuelmonMovePpEntry[]) {
		this.entries = Object.freeze(entries.map(entry => Object.freeze({ ...entry })));
	}

	/**
	 * Spends one use of a Move on a combatant.
	 *
	 * The transform is pure: it returns a new primitives snapshot and never
	 * mutates the receiver. A combatant without the attribute or the Move record
	 * keeps its state. Current uses clamp at zero so this story never produces a
	 * negative count; blocking a Move without uses belongs to the next story.
	 *
	 * @param primitives - Combat snapshot to transform.
	 * @param combatantId - Combatant paying for the Move.
	 * @param moveId - Move being used.
	 * @returns A new snapshot with one use spent, or the same state when there is nothing to spend.
	 * @example
	 * ```ts
	 * const next = DuelmonMovePp.consume(combat.toPrimitives(), 'player-emberling', 'ember-burst');
	 * ```
	 */
	static consume(primitives: CombatPrimitives, combatantId: string, moveId: string): CombatPrimitives {
		return {
			...primitives,
			groups: primitives.groups.map(group => ({
				...group,
				combatants: group.combatants.map(combatant => {
					if (combatant.id !== combatantId) {
						return combatant;
					}

					const rawMovePp = combatant.attributes[this.KEY];

					if (!Array.isArray(rawMovePp)) {
						return combatant;
					}

					const entries = rawMovePp as unknown as readonly DuelmonMovePpEntry[];
					const entry = entries.find(candidate => candidate.moveId === moveId);

					if (!entry || !Number.isSafeInteger(entry.current) || entry.current <= 0) {
						return combatant;
					}

					return {
						...combatant,
						attributes: {
							...combatant.attributes,
							[this.KEY]: entries.map(candidate =>
								candidate.moveId === moveId
									? { ...candidate, current: candidate.current - 1 }
									: candidate
							) as unknown as AttributeRecord[],
						},
					};
				}),
			})),
		};
	}

	/**
	 * Builds the initial state from the catalog Moves a combatant knows.
	 *
	 * The catalog `pp` is the maximum and the initial current uses equal it, so
	 * every known Move gets exactly one record in loadout order.
	 *
	 * @param moves - Known Moves, already resolved through the catalog.
	 * @param context - Combatant description used in the error message.
	 * @returns The initial Move PP state.
	 * @throws {InvalidArgumentError} When the loadout is empty or repeats a Move.
	 */
	static fromMoves(moves: readonly DuelmonMove[], context = 'DuelmonMovePp'): DuelmonMovePp {
		return this.fromPrimitives(
			moves.map(move => ({ current: move.pp, max: move.pp, moveId: move.id })),
			context
		);
	}

	/**
	 * Hydrates and validates persisted Move PP records.
	 *
	 * @param entries - Plain records to hydrate.
	 * @param context - Combatant description used in the error message.
	 * @returns The Move PP state.
	 * @throws {InvalidArgumentError} When a record is malformed, a Move repeats, a value is not a whole number, or `current` exceeds `max`.
	 * @example
	 * ```ts
	 * const state = DuelmonMovePp.fromPrimitives([{ current: 17, max: 35, moveId: 'tackle' }]);
	 *
	 * state.entry('tackle')?.current; // 17
	 * ```
	 */
	static fromPrimitives(entries: readonly DuelmonMovePpEntry[], context = 'DuelmonMovePp'): DuelmonMovePp {
		const invalid = this.DEFINITION.validateValue(entries);

		if (invalid) {
			throw new InvalidArgumentError(`${context}: ${invalid.message}`, 'DuelmonMovePp');
		}

		const seen = new Set<string>();

		for (const entry of entries) {
			if (seen.has(entry.moveId)) {
				throw new InvalidArgumentError(
					`${context} declares Move "${entry.moveId}" more than once`,
					'DuelmonMovePp'
				);
			}

			if (!Number.isSafeInteger(entry.current) || !Number.isSafeInteger(entry.max)) {
				throw new InvalidArgumentError(
					`${context} requires whole current and maximum uses for Move "${entry.moveId}"`,
					'DuelmonMovePp'
				);
			}

			if (entry.current > entry.max) {
				throw new InvalidArgumentError(
					`${context} has ${String(entry.current)} current uses above the maximum ${String(entry.max)} for Move "${entry.moveId}"`,
					'DuelmonMovePp'
				);
			}

			seen.add(entry.moveId);
		}

		return new DuelmonMovePp(entries);
	}

	/**
	 * Parses the records stored in a combatant attribute map.
	 *
	 * @param values - Primitive attribute values of the combatant.
	 * @param context - Combatant description used in the error message.
	 * @returns The Move PP state.
	 * @throws {InvalidArgumentError} When the attribute is missing, malformed, or inconsistent.
	 * @example
	 * ```ts
	 * const state = DuelmonMovePp.fromValues(
	 * 	{ movePp: [{ current: 25, max: 25, moveId: 'ember-burst' }] },
	 * 	'DuelmonCombatant "player"'
	 * );
	 * ```
	 */
	static fromValues(values: AttributeValues, context: string): DuelmonMovePp {
		const entries = DuelmonAttributeReader.array(
			values,
			this.KEY,
			context
		) as unknown as readonly DuelmonMovePpEntry[];

		return this.fromPrimitives(entries, context);
	}

	/**
	 * Parses the records when the combatant carries the attribute.
	 *
	 * @param values - Primitive attribute values of the combatant.
	 * @param context - Combatant description used in the error message.
	 * @returns The Move PP state, or `undefined` when the attribute is absent.
	 * @throws {InvalidArgumentError} When the attribute is present but malformed or inconsistent.
	 */
	static tryFromValues(values: AttributeValues, context: string): DuelmonMovePp | undefined {
		return Object.hasOwn(values, this.KEY) ? this.fromValues(values, context) : undefined;
	}

	/**
	 * Reads one Move record.
	 *
	 * @param moveId - Move identifier.
	 * @returns The record, or `undefined` when the Move has no PP entry.
	 */
	entry(moveId: string): DuelmonMovePpEntry | undefined {
		return this.entries.find(entry => entry.moveId === moveId);
	}

	/**
	 * Serializable form of the state.
	 *
	 * @returns Detached plain records in catalog loadout order.
	 */
	toPrimitives(): readonly DuelmonMovePpEntry[] {
		return this.entries.map(entry => ({ ...entry }));
	}
}

export type { DuelmonMovePpEntry };
export { DuelmonMovePp };

export default DuelmonMovePp;
