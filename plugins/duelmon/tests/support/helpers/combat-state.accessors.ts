const ATTRIBUTE_KEYS: readonly string[] = Object.freeze([
	'accuracyStage',
	'attack',
	'attackStage',
	'defense',
	'defenseStage',
	'evasionStage',
	'hp',
	'level',
	'maxHp',
	'sleepTurns',
	'special',
	'specialStage',
	'speed',
	'speedStage',
	'status',
	'toxicCounter',
]);

const INTERNAL_KEYS: readonly string[] = Object.freeze([
	'accuracyStage',
	'attackStage',
	'defenseStage',
	'evasionStage',
	'movePp',
	'sleepTurns',
	'specialStage',
	'speedStage',
	'toxicCounter',
]);

/**
 * Battle-state key expectations shared by the view, report, and history tests.
 *
 * `attributeKeys` is the semantic view surface. `internalKeys` is what a
 * player-readable text must not print: the Phase 3 keys plus `movePp`, without
 * the visible `status`. The two lists are explicit because the view surface and
 * the hidden surface differ by more than a filter.
 */
class CombatStateAccessors {
	/**
	 * Keys the semantic combatant view exposes, sorted.
	 *
	 * @returns The exposed attribute keys.
	 */
	static attributeKeys(): readonly string[] {
		return ATTRIBUTE_KEYS;
	}

	/**
	 * Internal attribute keys a player-readable text must not expose, sorted.
	 *
	 * @returns The hidden attribute keys.
	 */
	static internalKeys(): readonly string[] {
		return INTERNAL_KEYS;
	}
}

export { CombatStateAccessors };

export default CombatStateAccessors;
