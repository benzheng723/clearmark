export type CopilotIssueType = "expression" | "structure" | "content" | "logic";
export type CopilotSeverity = "suggestion" | "warning";

export interface CopilotIssue {
  id: string;
  type: CopilotIssueType;
  severity: CopilotSeverity;
  range: { from: number; to: number }; // absolute ProseMirror positions
  originalText: string;
  suggestion: string;
  explanation: string;
}

export interface CopilotApiIssue {
  type: CopilotIssueType;
  severity: CopilotSeverity;
  range: { from: number; to: number }; // character offsets within paragraph
  originalText: string;
  suggestion: string;
  explanation: string;
}

export interface CopilotPluginState {
  enabled: boolean;
  issues: CopilotIssue[];
}

export interface CopilotApiResponse {
  issues: CopilotApiIssue[];
}
