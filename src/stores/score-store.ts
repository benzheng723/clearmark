import { create } from "zustand";

export interface DimensionScore {
  score: number;
  explanation: string;
  issues: string[];
}

export interface Challenge {
  level: "info" | "warning" | "critical";
  title: string;
  description: string;
  suggestion: string;
  location: string;
}

export interface ScoreResult {
  expression: {
    clarity: DimensionScore;
    completeness: DimensionScore;
    structure: DimensionScore;
    consistency: DimensionScore;
  };
  engineering: {
    complexity: DimensionScore;
    robustness: DimensionScore;
    maintainability: DimensionScore;
    feasibility: DimensionScore;
  };
  challenges: Challenge[];
  overallScore: number;
}

interface ScoreState {
  score: ScoreResult | null;
  isScoring: boolean;
  lastScoredHash: string;
  challengeCount: number;

  setScore: (score: ScoreResult) => void;
  setScoring: (v: boolean) => void;
  setLastScoredHash: (hash: string) => void;
  clearScore: () => void;
}

export const useScoreStore = create<ScoreState>((set) => ({
  score: null,
  isScoring: false,
  lastScoredHash: "",
  challengeCount: 0,

  setScore: (score) =>
    set({ score, challengeCount: score.challenges.length }),
  setScoring: (isScoring) => set({ isScoring }),
  setLastScoredHash: (lastScoredHash) => set({ lastScoredHash }),
  clearScore: () =>
    set({ score: null, challengeCount: 0, lastScoredHash: "" }),
}));
