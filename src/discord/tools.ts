import { DiscordService } from "./service.js";
import { AgentRunResult, RuntimeTool, ToolResult } from "../types.js";
import { OllamaAgent } from "../agent/ollama-agent.js";

function asString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Expected non-empty string for ${field}`);
  }
  return value.trim();
}

function asNumber(value: unknown, field: string, fallback: number): number {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== "number") {
    throw new Error(`Expected number for ${field}`);
  }
  return value;
}

export function createDiscordTools(discord: DiscordService, getAgent: () => OllamaAgent): RuntimeTool[] {
  return [
    {
      name: "discord_list_guilds",
      description: "List Discord servers that the bot can access",
      parameters: {
        type: "object",
        properties: {},
        additionalProperties: false
      },
      async execute(): Promise<ToolResult> {
        const guilds = discord.listGuilds();
        return {
          ok: true,
          summary: `Found ${guilds.length} guilds`,
          data: guilds
        };
      }
    },
    {
      name: "discord_list_text_channels",
      description: "List text channels in a Discord server",
      parameters: {
        type: "object",
        properties: {
          guildId: { type: "string", description: "Discord guild id" }
        },
        required: ["guildId"],
        additionalProperties: false
      },
      async execute(args): Promise<ToolResult> {
        const guildId = asString(args.guildId, "guildId");
        const channels = await discord.listTextChannels(guildId);
        return {
          ok: true,
          summary: `Found ${channels.length} text channels`,
          data: channels
        };
      }
    },
    {
      name: "discord_list_voice_channels",
      description: "List voice channels in a Discord server",
      parameters: {
        type: "object",
        properties: {
          guildId: { type: "string", description: "Discord guild id" }
        },
        required: ["guildId"],
        additionalProperties: false
      },
      async execute(args): Promise<ToolResult> {
        const guildId = asString(args.guildId, "guildId");
        const channels = await discord.listVoiceChannels(guildId);
        return {
          ok: true,
          summary: `Found ${channels.length} voice channels`,
          data: channels
        };
      }
    },
    {
      name: "discord_read_recent_messages",
      description: "Read recent messages from a text channel",
      parameters: {
        type: "object",
        properties: {
          channelId: { type: "string", description: "Text channel id" },
          limit: { type: "number", description: "Number of messages to read" }
        },
        required: ["channelId"],
        additionalProperties: false
      },
      async execute(args): Promise<ToolResult> {
        const channelId = asString(args.channelId, "channelId");
        const limit = asNumber(args.limit, "limit", 20);
        const messages = await discord.readRecentMessages(channelId, limit);
        return {
          ok: true,
          summary: `Read ${messages.length} messages from ${channelId}`,
          data: messages
        };
      }
    },
    {
      name: "discord_send_message",
      description: "Send a message to a text channel",
      parameters: {
        type: "object",
        properties: {
          channelId: { type: "string", description: "Text channel id" },
          content: { type: "string", description: "Message to send" }
        },
        required: ["channelId", "content"],
        additionalProperties: false
      },
      async execute(args): Promise<ToolResult> {
        const channelId = asString(args.channelId, "channelId");
        const content = asString(args.content, "content");
        const message = await discord.sendMessage(channelId, content);
        return {
          ok: true,
          summary: `Sent message to ${channelId}`,
          data: message
        };
      }
    },
    {
      name: "discord_join_voice_channel",
      description: "Join a specific voice channel by guild and channel id",
      parameters: {
        type: "object",
        properties: {
          guildId: { type: "string", description: "Guild id" },
          channelId: { type: "string", description: "Voice channel id" }
        },
        required: ["guildId", "channelId"],
        additionalProperties: false
      },
      async execute(args): Promise<ToolResult> {
        const guildId = asString(args.guildId, "guildId");
        const channelId = asString(args.channelId, "channelId");
        const channelName = await discord.joinVoiceChannel(guildId, channelId);
        return {
          ok: true,
          summary: `Joined voice channel ${channelName}`,
          data: { guildId, channelId, channelName }
        };
      }
    },
    {
      name: "discord_join_member_voice_channel",
      description: "Join the current voice channel for the active user in the current guild",
      parameters: {
        type: "object",
        properties: {
          guildId: { type: "string", description: "Guild id" },
          userId: { type: "string", description: "Discord user id" }
        },
        required: ["guildId", "userId"],
        additionalProperties: false
      },
      async execute(args, context): Promise<ToolResult> {
        const guildId = asString(args.guildId ?? context.guildId, "guildId");
        const userId = asString(args.userId ?? context.userId, "userId");
        const channelName = await discord.joinMemberVoiceChannel(guildId, userId);
        return {
          ok: true,
          summary: `Joined ${channelName} for the requesting member`,
          data: { guildId, userId, channelName }
        };
      }
    },
    {
      name: "discord_leave_voice_channel",
      description: "Leave the voice channel in the current guild",
      parameters: {
        type: "object",
        properties: {
          guildId: { type: "string", description: "Guild id" }
        },
        required: ["guildId"],
        additionalProperties: false
      },
      async execute(args, context): Promise<ToolResult> {
        const guildId = asString(args.guildId ?? context.guildId, "guildId");
        await discord.leaveVoiceChannel(guildId);
        return {
          ok: true,
          summary: `Left voice channel for guild ${guildId}`
        };
      }
    },
    {
      name: "discord_run_prompt",
      description: "Run a nested AI prompt against Discord tools for multi-step actions",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "Prompt to execute" }
        },
        required: ["prompt"],
        additionalProperties: false
      },
      async execute(args, context): Promise<ToolResult> {
        const prompt = asString(args.prompt, "prompt");
        const result: AgentRunResult = await getAgent().runPrompt(prompt, context);
        return {
          ok: true,
          summary: result.responseText,
          data: result
        };
      }
    }
  ];
}
