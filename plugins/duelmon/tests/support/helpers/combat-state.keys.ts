/**
 * Battle-state attribute keys shared by the view, report, and history tests.
 *
 * The lists live here instead of in each test file so a new state attribute is
 * added once and every projection assertion sees it.
 */
class CombatStateKeys {
	/**
	 * Keys the semantic combatant view exposes, sorted.
	 */
	static readonly ATTRIBUTE_KEYS: readonly string[] = Object.freeze([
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

	/**
	 * Internal attribute keys a player-readable text must not expose, sorted.
	 */
	static readonly INTERNAL_KEYS: readonly string[] = Object.freeze([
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
}

export { CombatStateKeys };

export default CombatStateKeys;
