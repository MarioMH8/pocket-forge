import type { AttributeValues } from '@pocket-forge/attribute/domain';
import type { Combatant } from '@pocket-forge/combat/domain';

import { DuelmonMove } from '../move/duelmon-move';
import { DuelmonSpecies } from '../species/duelmon-species';
import { DuelmonAttributeReader } from '../support/duelmon-attribute-reader';
import { DuelmonMoveAvailability } from './duelmon-move-availability';
import { DuelmonMovePp } from './duelmon-move-pp';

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
	 * Special attack and special defense stat.
	 */
	get special(): number {
		return this.attributes.special;
	}

	/**
	 * Speed stat.
	 */
	get speed(): number {
		return this.attributes.speed;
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

	private readAttributes(): DuelmonCombatantAttributes {
		const context = `DuelmonCombatant "${this.id}"`;

		return {
			attack: DuelmonAttributeReader.number(this.values, 'attack', context),
			defense: DuelmonAttributeReader.number(this.values, 'defense', context),
			hp: DuelmonAttributeReader.number(this.values, 'hp', context),
			level: DuelmonAttributeReader.number(this.values, 'level', context),
			maxHp: DuelmonAttributeReader.number(this.values, 'maxHp', context),
			special: DuelmonAttributeReader.number(this.values, 'special', context),
			speed: DuelmonAttributeReader.number(this.values, 'speed', context),
		};
	}
}

/**
 * Typed semantic battle attributes of a Combatant.
 */
interface DuelmonCombatantAttributes {
	readonly attack: number;
	readonly defense: number;
	readonly hp: number;
	readonly level: number;
	readonly maxHp: number;
	readonly special: number;
	readonly speed: number;
}

export type { DuelmonCombatantAttributes };
export { DuelmonCombatant };

export default DuelmonCombatant;
