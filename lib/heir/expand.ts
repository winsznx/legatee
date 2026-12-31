import type { TrainingFileReport } from "../schemas/heir";

export const trainerMinimum = 1000;

export interface Expansion {
  kept: number;
  missing: number;
  augment: number;
}

export function planExpansion({ kept }: Pick<TrainingFileReport, "kept">, letTrainerAdd: boolean): Expansion {
  const missing = Math.max(0, trainerMinimum - kept);
  return { kept, missing, augment: letTrainerAdd ? missing : 0 };
}
