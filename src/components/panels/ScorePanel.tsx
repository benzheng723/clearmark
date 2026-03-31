"use client";

import { useCallback } from "react";
import { useScoreStore, type DimensionScore, type Challenge } from "@/stores/score-store";
import { useEditorStore } from "@/stores/editor-store";
import { hashContent } from "@/lib/utils";
import { showToast } from "@/stores/toast-store";

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 80
      ? "bg-green-500"
      : score >= 60
        ? "bg-yellow-500"
        : "bg-red-500";

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-28 text-muted-foreground">{label}</span>
      <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="w-8 text-right font-medium">{score}</span>
    </div>
  );
}

function DimensionDetail({ label, data }: { label: string; data: DimensionScore }) {
  return (
    <div className="space-y-1">
      <ScoreBar label={label} score={data.score} />
      <p className="text-xs text-muted-foreground ml-[124px]">
        {data.explanation}
      </p>
      {data.issues.length > 0 && (
        <ul className="text-xs text-muted-foreground ml-[124px] list-disc list-inside space-y-0.5">
          {data.issues.map((issue, i) => (
            <li key={i}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ChallengeCard({ challenge }: { challenge: Challenge }) {
  const colors = {
    info: {
      bg: "bg-blue-50 dark:bg-blue-950/30",
      border: "border-blue-200 dark:border-blue-800",
      badge: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
    },
    warning: {
      bg: "bg-amber-50 dark:bg-amber-950/30",
      border: "border-amber-200 dark:border-amber-800",
      badge: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
    },
    critical: {
      bg: "bg-red-50 dark:bg-red-950/30",
      border: "border-red-200 dark:border-red-800",
      badge: "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300",
    },
  };

  const style = colors[challenge.level];

  return (
    <div className={`rounded-lg border p-3 space-y-2 ${style.bg} ${style.border}`}>
      <div className="flex items-center gap-2">
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${style.badge}`}>
          {challenge.level.toUpperCase()}
        </span>
        <span className="text-sm font-medium">{challenge.title}</span>
      </div>
      <p className="text-xs text-muted-foreground">{challenge.description}</p>
      <p className="text-xs">
        <span className="font-medium">Suggestion: </span>
        {challenge.suggestion}
      </p>
      {challenge.location && (
        <p className="text-[10px] text-muted-foreground">
          Section: {challenge.location}
        </p>
      )}
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const circumference = 2 * Math.PI * 40;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 80 ? "#22c55e" : score >= 60 ? "#f59e0b" : "#ef4444";

  return (
    <div className="flex items-center justify-center">
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke="var(--border)"
          strokeWidth="8"
        />
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 50 50)"
          className="transition-all duration-700"
        />
        <text
          x="50"
          y="50"
          textAnchor="middle"
          dominantBaseline="central"
          className="text-2xl font-bold"
          fill="var(--foreground)"
        >
          {score}
        </text>
      </svg>
    </div>
  );
}

export default function ScorePanel() {
  const { score, isScoring, setScore, setScoring } = useScoreStore();
  const { content } = useEditorStore();

  const runScoring = useCallback(async () => {
    if (!content?.trim() || isScoring) return;

    setScoring(true);
    try {
      const contentHash = hashContent(content);
      const res = await fetch("/api/ai/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, contentHash }),
      });
      const data = await res.json();
      if (data.score) {
        setScore(data.score);
      }
    } catch (error) {
      console.error("Scoring error:", error);
      showToast({ type: "error", message: "Scoring analysis failed" });
    } finally {
      setScoring(false);
    }
  }, [content, isScoring, setScore, setScoring]);

  return (
    <div className="p-4 space-y-6" role="complementary" aria-label="Document score">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Document Score</h3>
        <button
          onClick={runScoring}
          disabled={isScoring || !content?.trim()}
          className="text-xs px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isScoring ? "Analyzing..." : "Analyze"}
        </button>
      </div>

      {!score && !isScoring && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          Click &quot;Analyze&quot; to score your document
        </div>
      )}

      {isScoring && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          <div className="animate-pulse">Analyzing document...</div>
        </div>
      )}

      {score && !isScoring && (
        <>
          {/* Overall score ring */}
          <ScoreRing score={score.overallScore} />

          {/* Layer 1: Expression Quality */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Expression Quality (40%)
            </h4>
            <DimensionDetail label="Clarity" data={score.expression.clarity} />
            <DimensionDetail label="Completeness" data={score.expression.completeness} />
            <DimensionDetail label="Structure" data={score.expression.structure} />
            <DimensionDetail label="Consistency" data={score.expression.consistency} />
          </div>

          {/* Layer 2: Engineering Challenge */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Engineering Challenge (60%)
            </h4>
            <DimensionDetail label="Complexity" data={score.engineering.complexity} />
            <DimensionDetail label="Robustness" data={score.engineering.robustness} />
            <DimensionDetail label="Maintainability" data={score.engineering.maintainability} />
            <DimensionDetail label="Feasibility" data={score.engineering.feasibility} />
          </div>

          {/* Challenges */}
          {score.challenges.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Challenges ({score.challenges.length})
              </h4>
              {score.challenges.map((challenge, i) => (
                <ChallengeCard key={i} challenge={challenge} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
