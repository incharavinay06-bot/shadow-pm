export interface Task {
  task_title: string;
  assignee: string;
  priority: "High" | "Medium" | "Low";
  timeline: string;
  technical_description: string;
  automation_trigger_message: string;
  // Optional client-only states for interactive check-off
  completed_steps?: boolean[];
  is_checked?: boolean;
}

export interface WebhookStatus {
  success?: boolean;
  status?: number;
  statusText?: string;
  responseBody?: string;
  loading?: boolean;
  error?: string;
}

export type SampleTranscriptKey = "startup_pivot" | "react_refactor" | "downtime_retro";
