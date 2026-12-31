import Either from '@hexadrop/either';
import type { CombatResolutionError } from '@pocket-forge/combat-engine/domain';
import type RandomPocket from '@pocket-forge/rng/domain';

import { DuelmonCombatant } from '../../../combat/duelmon-combatant';
import { Gen1StatStages } from '../../../combat/gen1-stat-stages';
import type { UseMoveInput, UseMoveMechanics, UseMoveOutcome } from '../use-move.mechanics';
import { Gen1BattleStats } from './battle-stats';
import { Gen1Damage } from './damage';

const MIN_RANDOM_FACTOR = 217;
const MAX_RANDOM_FACTOR = 255;
const PERCENT = 100;

/**
 * Gen 1 implementation of the `useMove` mechanics seam.
 *
 * Gen 1 reads level, HP, Attack, Defense, and Special from combatant
 * attributes and their stat stages, checks accuracy with the combined accuracy
 * and evasion stages, and calculates damage with the original integer
 * truncation order and the 217–255 random factor.
 */
class Gen1UseMoveMechanics implements UseMoveMechanics {
	/**
	 * Resolves one Gen 1 damaging hit.
	 *
	 * @param input - Combatants, move attributes, and type data already resolved.
	 * @param randomPocket - Randomness state at the start of the hit.
	 * @returns The hit result and the advanced randomness.
	 */
	resolve(input: UseMoveInput, randomPocket: RandomPocket): Either<CombatResolutionError[], UseMoveOutcome> {
		const stats = Gen1BattleStats.fromCombatant(input.attacker);
		const defender = Gen1BattleStats.fromCombatant(input.target);
		const attackerStages = DuelmonCombatant.fromCombatant(input.attacker).statStages();
		const defenderStages = DuelmonCombatant.fromCombatant(input.target).statStages();
		const accuracy = Gen1StatStages.accuracy(input.move.accuracy, attackerStages.accuracy, defenderStages.evasion);

		let nextRandomPocket = randomPocket;

		// A full-accuracy Move cannot fail, so it must not burn the draw.
		if (!input.move.alwaysHits && accuracy < PERCENT) {
			const [hit, afterAccuracy] = nextRandomPocket.chance(accuracy / PERCENT);
			nextRandomPocket = afterAccuracy;

			if (!hit) {
				return Either.right({ damage: 0, hit: false, randomPocket: nextRandomPocket });
			}
		}

		// A Status Move changes state without damage, so it draws no random factor.
		if (input.move.category === 'Status') {
			return Either.right({ damage: 0, hit: true, randomPocket: nextRandomPocket });
		}

		const [randomFactor, afterDamage] = nextRandomPocket.nextInt(MIN_RANDOM_FACTOR, MAX_RANDOM_FACTOR);
		const isPhysical = input.move.category === 'Physical';
		const attack = Gen1StatStages.stat(
			isPhysical ? stats.attack : stats.special,
			isPhysical ? attackerStages.attack : attackerStages.special
		);
		const defense = Gen1StatStages.stat(
			isPhysical ? defender.defense : defender.special,
			isPhysical ? defenderStages.defense : defenderStages.special
		);
		const damage = Gen1Damage.calculate({
			attack,
			defense,
			level: stats.level,
			power: input.move.power,
			randomFactor,
			stab: input.attackerTypes.includes(input.move.type),
			typeMultipliers: input.typeMultipliers,
		}).amount;

		return Either.right({ damage, hit: true, randomPocket: afterDamage });
	}
}

export { Gen1UseMoveMechanics };

export default Gen1UseMoveMechanics;
