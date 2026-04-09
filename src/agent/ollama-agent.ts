import { AppConfig } from "../config.js";
import { AgentRunResult, JsonSchema, OllamaMessage, RuntimeTool, ToolExecutionContext } from "../types.js";

type ToolSpec = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: JsonSchema;
  };
};

type OllamaChatResponse = {
  message: {
    content?: string;
    thinking?: string;
    tool_calls?: Array<{
      function: {
        name: string;
        arguments: Record<string, unknown>;
      };
    }>;
  };
};

const MAX_TOOL_ROUNDS = 6;

export class OllamaAgent {
  constructor(
    private readonly config: AppConfig,
    private readonly tools: RuntimeTool[]
  ) {}

  async runPrompt(prompt: string, context: ToolExecutionContext): Promise<AgentRunResult> {
    const toolTrace: AgentRunResult["toolTrace"] = [];
    const messages: OllamaMessage[] = [
      {
        role: "system",
        content: this.buildSystemPrompt(context)
      },
      {
        role: "user",
        content: prompt
      }
    ];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const response = await this.chat(messages, this.tools.map(toOllamaTool));
      const assistantMessage: OllamaMessage = {
        role: "assistant",
        content: response.message.content,
        thinking: response.message.thinking,
        tool_calls: response.message.tool_calls
      };
      messages.push(assistantMessage);

      const toolCalls = response.message.tool_calls ?? [];
      if (toolCalls.length === 0) {
        return {
          responseText: response.message.content?.trim() || "No response generated.",
          toolTrace
        };
      }

      for (const toolCall of toolCalls) {
        const tool = this.tools.find((candidate) => candidate.name === toolCall.function.name);
        if (!tool) {
          const summary = `Unknown tool: ${toolCall.function.name}`;
          toolTrace.push({ tool: toolCall.function.name, summary, ok: false });
          messages.push({
            role: "tool",
            tool_name: toolCall.function.name,
            content: JSON.stringify({ ok: false, summary })
          });
          continue;
        }

        try {
          const result = await tool.execute(toolCall.function.arguments, context);
          toolTrace.push({ tool: tool.name, summary: result.summary, ok: result.ok });
          messages.push({
            role: "tool",
            tool_name: tool.name,
            content: JSON.stringify(result)
          });
        } catch (error) {
          const summary = error instanceof Error ? error.message : String(error);
          toolTrace.push({ tool: tool.name, summary, ok: false });
          messages.push({
            role: "tool",
            tool_name: tool.name,
            content: JSON.stringify({ ok: false, summary })
          });
        }
      }
    }

    return {
      responseText: "Stopped after reaching the maximum tool-call rounds.",
      toolTrace
    };
  }

  private buildSystemPrompt(context: ToolExecutionContext): string {
    return [
      "You are Alpaka, a Discord server operations assistant.",
      "Use tools whenever the user asks you to inspect channels, read messages, post messages, or manage voice connections.",
      "Prefer tool calls over guessing channel ids or state.",
      "Stay scoped to the current guild when a guildId is available.",
      "If the user asks to join voice and memberVoiceChannelId is available, use the voice join tool.",
      "Do not claim to have completed an action unless the tool succeeded.",
      "After tool usage, provide a concise operator-style summary.",
      `Current context: ${JSON.stringify(context)}`
    ].join("\n");
  }

  private async chat(messages: OllamaMessage[], tools: ToolSpec[]): Promise<OllamaChatResponse> {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      ...this.config.ollamaHeaders
    };

    if (this.config.ollamaApiKey && !headers.authorization) {
      headers.authorization = `Bearer ${this.config.ollamaApiKey}`;
    }

    const response = await fetch(`${this.config.ollamaBaseUrl}/api/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: this.config.ollamaModel,
        messages,
        tools,
        think: "medium",
        stream: false,
        keep_alive: this.config.ollamaKeepAlive
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama request failed: ${response.status} ${response.statusText}`);
    }

    return (await response.json()) as OllamaChatResponse;
  }
}

function toOllamaTool(tool: RuntimeTool): ToolSpec {
  return {
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters
    }
  };
}
