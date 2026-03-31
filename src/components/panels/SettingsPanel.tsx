"use client";

import { useState, useEffect, useCallback } from "react";
import { showToast } from "@/stores/toast-store";

interface SettingsData {
  completion_provider: string;
  completion_model: string;
  scoring_provider: string;
  scoring_model: string;
}

const PROVIDERS = [
  { value: "dashscope", label: "DashScope (Qwen)" },
  { value: "deepseek", label: "DeepSeek" },
  { value: "zhipu", label: "Zhipu (GLM)" },
];

const MODELS: Record<string, string[]> = {
  dashscope: ["qwen-plus", "qwen-max", "qwen-turbo", "qwen-long"],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
  zhipu: ["glm-4-plus", "glm-4", "glm-4-flash"],
};

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full text-sm px-3 py-2 rounded-md border bg-background appearance-none cursor-pointer"
        style={{ borderColor: "var(--border)" }}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function SettingsPanel() {
  const [settings, setSettings] = useState<SettingsData>({
    completion_provider: "dashscope",
    completion_model: "qwen-plus",
    scoring_provider: "dashscope",
    scoring_model: "qwen-max",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch settings");
        return res.json();
      })
      .then((data) => {
        if (data.settings) {
          setSettings((prev) => ({ ...prev, ...data.settings }));
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (error) {
      console.error("Save settings error:", error);
      showToast({ type: "error", message: "Failed to save settings" });
    } finally {
      setSaving(false);
    }
  }, [settings]);

  const update = (key: keyof SettingsData, value: string) => {
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      // Auto-set default model when provider changes
      if (key === "completion_provider") {
        const models = MODELS[value] || [];
        next.completion_model = models[0] || "";
      }
      if (key === "scoring_provider") {
        const models = MODELS[value] || [];
        next.scoring_model = models[0] || "";
      }
      return next;
    });
  };

  if (loading) {
    return (
      <div className="p-4 text-sm text-muted-foreground animate-pulse">
        Loading settings...
      </div>
    );
  }

  const completionModels = MODELS[settings.completion_provider] || [];
  const scoringModels = MODELS[settings.scoring_provider] || [];

  return (
    <div className="p-4 space-y-6" role="complementary" aria-label="Settings">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Settings</h3>
        <button
          onClick={save}
          disabled={saving}
          className="text-xs px-3 py-1.5 rounded-md bg-accent text-white hover:bg-accent/90 disabled:opacity-50 transition-colors"
        >
          {saving ? "Saving..." : saved ? "Saved" : "Save"}
        </button>
      </div>

      {/* Completion AI */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          AI Completion
        </h4>
        <SelectField
          label="Provider"
          value={settings.completion_provider}
          options={PROVIDERS}
          onChange={(v) => update("completion_provider", v)}
        />
        <SelectField
          label="Model"
          value={settings.completion_model}
          options={completionModels.map((m) => ({ value: m, label: m }))}
          onChange={(v) => update("completion_model", v)}
        />
      </div>

      {/* Scoring AI */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Scoring & Analysis
        </h4>
        <SelectField
          label="Provider"
          value={settings.scoring_provider}
          options={PROVIDERS}
          onChange={(v) => update("scoring_provider", v)}
        />
        <SelectField
          label="Model"
          value={settings.scoring_model}
          options={scoringModels.map((m) => ({ value: m, label: m }))}
          onChange={(v) => update("scoring_model", v)}
        />
      </div>

      {/* Keyboard shortcuts reference */}
      <div className="space-y-3">
        <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
          Keyboard Shortcuts
        </h4>
        <div className="space-y-2 text-xs">
          {[
            ["⌘+Shift+F", "Focus mode"],
            ["⌘+Shift+S", "Score panel"],
            ["⌘+K", "Knowledge panel"],
            ["⌘+E", "Export Markdown"],
            ["Tab", "Accept AI completion"],
            ["Esc", "Close panel / Dismiss"],
            ["/", "Slash commands"],
          ].map(([key, desc]) => (
            <div key={key} className="flex justify-between">
              <span className="text-muted-foreground">{desc}</span>
              <kbd
                className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                style={{
                  background: "var(--muted)",
                  border: "1px solid var(--border)",
                }}
              >
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
