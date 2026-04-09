export type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required?: string[];
  additionalProperties?: boolean;
};

export type ToolParameterSet = {
  type: "object";
  required?: string[];
  properties: Record<string, unknown>;
  additionalProperties?: boolean;
};

export type OllamaToolCall = {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
};

export type OllamaMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string;
  thinking?: string;
  tool_calls?: OllamaToolCall[];
  tool_name?: string;
};

export type ToolExecutionContext = {
  guildId?: string;
  channelId?: string;
  userId?: string;
  memberVoiceChannelId?: string;
};

export type ToolResult = {
  ok: boolean;
  summary: string;
  data?: unknown;
};

export type RuntimeTool = {
  name: string;
  description: string;
  parameters: ToolParameterSet;
  execute(args: Record<string, unknown>, context: ToolExecutionContext): Promise<ToolResult>;
};

export type AgentRunResult = {
  responseText: string;
  toolTrace: Array<{
    tool: string;
    summary: string;
    ok: boolean;
  }>;
};
