import type { Combat } from '@pocket-forge/combat/domain';

import { DuelmonCombat } from '../combat/duelmon-combat';
import { DuelmonMoveAvailability } from '../combat/duelmon-move-availability';
import { Gen1BattleState } from '../combat/gen1-battle-state';

/**
 * Human-readable projection of a Combat for the minimal Phase 1 screen.
 *
 * The report reads the same Combat as battle resolution through the semantic
 * views. It keeps no manual copy of the state and only renders the information
 * Phase 3 exposes: active combatants, current and maximum HP, types, stat
 * stages, primary status and counters, Moves, their remaining and maximum PP,
 * and whether a Move has no uses left.
 */
class DuelmonCombatReport {
	private readonly combat: DuelmonCombat;

	private constructor(combat: DuelmonCombat) {
		this.combat = combat;
	}

	/**
	 * Builds a report from a neutral Combat.
	 *
	 * @param combat - Combat already validated by the combat start.
	 * @returns The report.
	 */
	static fromCombat(combat: Combat): DuelmonCombatReport {
		return this.fromDuelmonCombat(DuelmonCombat.fromCombat(combat));
	}

	/**
	 * Builds a report from an existing Duelmon Combat view.
	 *
	 * @param combat - Semantic view over an already validated Combat.
	 * @returns The report.
	 */
	static fromDuelmonCombat(combat: DuelmonCombat): DuelmonCombatReport {
		return new DuelmonCombatReport(combat);
	}

	/**
	 * Formats a stage with its sign.
	 *
	 * @param value - Stage inside the -6..+6 range.
	 * @returns The readable stage.
	 */
	private static formatStage(value: number): string {
		return value > 0 ? `+${String(value)}` : String(value);
	}

	/**
	 * Readable lines that describe the combat state.
	 *
	 * @returns The report lines.
	 */
	lines(): readonly string[] {
		const lines: string[] = [`Combat "${this.combat.id}"`];

		for (const group of this.combat.groups()) {
			lines.push('', `Group "${group.id}" (active: ${group.activeCombatantIds.join(', ')})`);

			for (const combatant of group.activeCombatants()) {
				const species = combatant.species();
				const movePp = combatant.optionalMovePp();

				lines.push(
					`  * ${combatant.id} (${species.id}) [${species.types.join(', ')}] ` +
						`HP ${String(combatant.hp)}/${String(combatant.maxHp)}`,
					`      Status: ${combatant.status}, sleep turns ${String(combatant.sleepTurns)}, toxic counter ${String(combatant.toxicCounter)}`,
					`      Stages: ${Gen1BattleState.STATS.map(
						stat => `${stat} ${DuelmonCombatReport.formatStage(combatant.statStages()[stat])}`
					).join(', ')}`
				);

				for (const move of combatant.moves()) {
					const pp = movePp?.entry(move.id);
					const uses = pp === undefined ? '' : `, PP ${String(pp.current)}/${String(pp.max)}`;
					const unavailable = DuelmonMoveAvailability.isAvailable(movePp, move.id)
						? ''
						: `, ${DuelmonMoveAvailability.NO_USES_REASON}`;

					lines.push(
						`      - ${move.id} (${move.type} / ${move.category} / ${String(move.power)} power${uses}${unavailable})`
					);
				}
			}
		}

		return lines;
	}

	/**
	 * Readable text that describes the combat state.
	 *
	 * @returns The report lines joined by newlines.
	 */
	toString(): string {
		return this.lines().join('\n');
	}
}

export { DuelmonCombatReport };

export default DuelmonCombatReport;
