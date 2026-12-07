import InvalidArgumentError from '@hexadrop/error/invalid-argument';
import type { AttributeDefinition, AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combatant } from '@pocket-forge/combat/domain';

import { DuelmonMove } from '../move/duelmon-move';
import { DuelmonSpecies } from '../species/duelmon-species';
import { DuelmonCombatAttributes } from '../support/combat-attributes';
import { DuelmonAttributeReader } from '../support/duelmon-attribute-reader';
import { DuelmonMoveAvailability } from './duelmon-move-availability';
import { DuelmonMovePp } from './duelmon-move-pp';
import type { Gen1Stat, Gen1Status } from './gen1-battle-state';
import { Gen1BattleState } from './gen1-battle-state';

/**
 * Semantic view of a neutral Combatant.
 *
 * The view assumes the combat start validated the battle attributes. It hides
 * the raw attribute map behind typed getters and never replaces the core
 * Combatant as the source of truth.
 */
class DuelmonCombatant {
	/**
	 * Owning combatant group identifier.
	 */
	readonly groupId: string;
	/**
	 * Stable combatant identifier.
	 */
	readonly id: string;
	private cachedAttributes: DuelmonCombatantAttributes | undefined;
	private cachedMovePp: DuelmonMovePp | undefined;
	private readonly combatant: Combatant;
	private readonly values: AttributeValues;

	private constructor(combatant: Combatant) {
		this.id = combatant.id;
		this.groupId = combatant.groupId;
		this.combatant = combatant;
		this.values = combatant.attributes.toPrimitives();
	}

	/**
	 * Physical attack stat.
	 */
	get attack(): number {
		return this.attributes.attack;
	}

	/**
	 * Attack stage in the -6..+6 range.
	 */
	get attackStage(): number {
		return this.attributes.attackStage;
	}

	/**
	 * Typed semantic battle attributes of the combatant.
	 */
	get attributes(): DuelmonCombatantAttributes {
		this.cachedAttributes ??= this.readAttributes();

		return this.cachedAttributes;
	}

	/**
	 * Physical defense stat.
	 */
	get defense(): number {
		return this.attributes.defense;
	}

	/**
	 * Defense stage in the -6..+6 range.
	 */
	get defenseStage(): number {
		return this.attributes.defenseStage;
	}

	/**
	 * Evasion stage in the -6..+6 range.
	 */
	get evasionStage(): number {
		return this.attributes.evasionStage;
	}

	/**
	 * Current hit points.
	 */
	get hp(): number {
		return this.attributes.hp;
	}

	/**
	 * Whether the combatant has no hit points left.
	 */
	get isFainted(): boolean {
		return this.attributes.hp <= 0;
	}

	/**
	 * Combatant level.
	 */
	get level(): number {
		return this.attributes.level;
	}

	/**
	 * Maximum hit points.
	 */
	get maxHp(): number {
		return this.attributes.maxHp;
	}

	/**
	 * Remaining sleep turns.
	 */
	get sleepTurns(): number {
		return this.attributes.sleepTurns;
	}

	/**
	 * Special attack and special defense stat.
	 */
	get special(): number {
		return this.attributes.special;
	}

	/**
	 * Special stage in the -6..+6 range.
	 */
	get specialStage(): number {
		return this.attributes.specialStage;
	}

	/**
	 * Speed stat.
	 */
	get speed(): number {
		return this.attributes.speed;
	}

	/**
	 * Speed stage in the -6..+6 range.
	 */
	get speedStage(): number {
		return this.attributes.speedStage;
	}

	/**
	 * Primary status condition.
	 */
	get status(): Gen1Status {
		return this.attributes.status;
	}

	/**
	 * Escalation counter of the toxic status.
	 */
	get toxicCounter(): number {
		return this.attributes.toxicCounter;
	}

	/**
	 * Builds a view from a neutral Combatant.
	 *
	 * @param combatant - Combatant already validated by the combat start.
	 * @returns The semantic view.
	 */
	static fromCombatant(combatant: Combatant): DuelmonCombatant {
		return new DuelmonCombatant(combatant);
	}

	/**
	 * Known Moves that can be declared in the current combat state.
	 *
	 * @returns The Moves with uses left, in loadout order.
	 */
	availableMoves(): readonly DuelmonMove[] {
		const movePp = this.optionalMovePp();

		return this.moves().filter(move => DuelmonMoveAvailability.isAvailable(movePp, move.id));
	}

	/**
	 * Whether one known Move can be declared in the current combat state.
	 *
	 * @param moveId - Move identifier.
	 * @returns `false` when the Move has no uses left.
	 */
	isMoveAvailable(moveId: string): boolean {
		return DuelmonMoveAvailability.isAvailable(this.optionalMovePp(), moveId);
	}

	/**
	 * Move PP state of the combatant.
	 *
	 * @returns One typed record per known Move.
	 * @throws {InvalidArgumentError} When the combatant has no valid `movePp` attribute.
	 */
	movePp(): DuelmonMovePp {
		this.cachedMovePp ??= DuelmonMovePp.fromValues(this.values, `DuelmonCombatant "${this.id}"`);

		return this.cachedMovePp;
	}

	/**
	 * Loadout moves embedded in the creature snapshot.
	 *
	 * @returns The semantic Move views.
	 */
	moves(): readonly DuelmonMove[] {
		return this.combatant.creature.moves.map(move => DuelmonMove.fromPrimitives(move));
	}

	/**
	 * Move PP state of the combatant when the snapshot carries it.
	 *
	 * @returns The typed records, or `undefined` when the combat has no `movePp` attribute.
	 * @throws {InvalidArgumentError} When the attribute is present but invalid.
	 */
	optionalMovePp(): DuelmonMovePp | undefined {
		return DuelmonMovePp.tryFromValues(this.values, `DuelmonCombatant "${this.id}"`);
	}

	/**
	 * Species embedded in the creature snapshot.
	 *
	 * @returns The semantic Species view.
	 */
	species(): DuelmonSpecies {
		return DuelmonSpecies.fromPrimitives(this.combatant.creature.species);
	}

	/**
	 * Every stat stage keyed by its stat.
	 *
	 * @returns The six stages in the report order.
	 */
	statStages(): Readonly<Record<Gen1Stat, number>> {
		return {
			accuracy: this.attributes.accuracyStage,
			attack: this.attributes.attackStage,
			defense: this.attributes.defenseStage,
			evasion: this.attributes.evasionStage,
			special: this.attributes.specialStage,
			speed: this.attributes.speedStage,
		};
	}

	private readAttributes(): DuelmonCombatantAttributes {
		const context = `DuelmonCombatant "${this.id}"`;

		return {
			accuracyStage: this.readStage('accuracy'),
			attack: DuelmonAttributeReader.number(this.values, 'attack', context),
			attackStage: this.readStage('attack'),
			defense: DuelmonAttributeReader.number(this.values, 'defense', context),
			defenseStage: this.readStage('defense'),
			evasionStage: this.readStage('evasion'),
			hp: DuelmonAttributeReader.number(this.values, 'hp', context),
			level: DuelmonAttributeReader.number(this.values, 'level', context),
			maxHp: DuelmonAttributeReader.number(this.values, 'maxHp', context),
			sleepTurns: this.readCounter(Gen1BattleState.SLEEP_TURNS_DEFINITION),
			special: DuelmonAttributeReader.number(this.values, 'special', context),
			specialStage: this.readStage('special'),
			speed: DuelmonAttributeReader.number(this.values, 'speed', context),
			speedStage: this.readStage('speed'),
			status: this.readStatus(),
			toxicCounter: this.readCounter(Gen1BattleState.TOXIC_COUNTER_DEFINITION),
		};
	}

	/**
	 * Reads a counter with the shared saturation rule.
	 *
	 * @param definition - Definition that governs the counter.
	 * @returns The counter inside its declared range.
	 */
	private readCounter(definition: AttributeDefinition): number {
		return this.readSaturated(definition.key, definition);
	}

	/**
	 * Reads a bounded state value, saturating a raw snapshot.
	 *
	 * The combat start rejects an out-of-range value, so saturation only applies
	 * to a snapshot hydrated without validation. A wrong-typed value is a broken
	 * invariant instead of a silent default.
	 *
	 * @param key - Attribute key.
	 * @param definition - Definition that governs the value.
	 * @returns The value inside its declared range.
	 * @throws {InvalidArgumentError} When the value is present but not a finite number.
	 */
	private readSaturated(key: string, definition: AttributeDefinition): number {
		const raw = this.values[key];

		if (raw === undefined) {
			return 0;
		}

		if (typeof raw !== 'number' || !Number.isFinite(raw)) {
			throw new InvalidArgumentError(`DuelmonCombatant "${this.id}" has an invalid "${key}"`, 'DuelmonCombatant');
		}

		return DuelmonCombatAttributes.saturate(raw, definition);
	}

	/**
	 * Reads a stage with the shared saturation rule.
	 *
	 * @param stat - Stat whose stage is read.
	 * @returns The stage inside the -6..+6 range.
	 */
	private readStage(stat: Gen1Stat): number {
		return this.readSaturated(Gen1BattleState.STAGE_ATTRIBUTE_KEYS[stat], Gen1BattleState.STAGE_DEFINITIONS[stat]);
	}

	/**
	 * Reads the primary status of the combatant.
	 *
	 * @returns The status, or `none` when the snapshot predates the state.
	 * @throws {InvalidArgumentError} When the status is present but malformed or unknown.
	 */
	private readStatus(): Gen1Status {
		const raw = this.values[Gen1BattleState.STATUS_DEFINITION.key];

		if (raw === undefined) {
			return 'none';
		}

		if (typeof raw === 'string' && Gen1BattleState.isStatus(raw)) {
			return raw;
		}

		const description = typeof raw === 'string' ? `"${raw}"` : `of type ${typeof raw}`;

		throw new InvalidArgumentError(
			`DuelmonCombatant "${this.id}" has an invalid status ${description}`,
			'DuelmonCombatant'
		);
	}
}

/**
 * Typed semantic battle attributes of a Combatant.
 */
interface DuelmonCombatantAttributes {
	readonly accuracyStage: number;
	readonly attack: number;
	readonly attackStage: number;
	readonly defense: number;
	readonly defenseStage: number;
	readonly evasionStage: number;
	readonly hp: number;
	readonly level: number;
	readonly maxHp: number;
	readonly sleepTurns: number;
	readonly special: number;
	readonly specialStage: number;
	readonly speed: number;
	readonly speedStage: number;
	readonly status: Gen1Status;
	readonly toxicCounter: number;
}

export type { DuelmonCombatantAttributes };
export { DuelmonCombatant };

export default DuelmonCombatant;
