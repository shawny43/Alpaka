import { ChatInputCommandInteraction, Message } from "discord.js";
import { DiscordService } from "./discord/service.js";
import { OllamaAgent } from "./agent/ollama-agent.js";
import { ToolExecutionContext } from "./types.js";

export class AlpakaBot {
  constructor(
    private readonly discord: DiscordService,
    private readonly agent: OllamaAgent,
    private readonly prefix?: string
  ) {}

  async start(): Promise<void> {
    await this.discord.start();
    await this.discord.registerCommands();

    this.discord.onMessage(async (message) => {
      await this.handleMessage(message);
    });

    this.discord.onInteraction(async (interaction) => {
      await this.handleInteraction(interaction);
    });
  }

  private async handleMessage(message: Message): Promise<void> {
    if (message.author.bot || !message.guildId) {
      return;
    }

    const clientUser = this.discord.client.user;
    const mentioned = clientUser ? message.mentions.users.has(clientUser.id) : false;
    const prefixed = this.prefix ? message.content.startsWith(this.prefix) : false;
    if (!mentioned && !prefixed) {
      return;
    }

    const prompt = prefixed
      ? message.content.slice(this.prefix!.length).trim()
      : message.content.replace(new RegExp(`<@!?${clientUser?.id}>`, "g"), "").trim();

    if (!prompt) {
      await message.reply("Provide a prompt. Example: `@Alpaka join my voice channel and summarize #ops`.");
      return;
    }

    if ("sendTyping" in message.channel) {
      await message.channel.sendTyping();
    }
    const result = await this.agent.runPrompt(prompt, this.buildContext(message));
    await message.reply(this.renderAgentReply(result.responseText, result.toolTrace));
  }

  private async handleInteraction(interaction: ChatInputCommandInteraction): Promise<void> {
    const context = this.buildContext(interaction);

    if (interaction.commandName === "voice-join") {
      await interaction.deferReply();
      const result = await this.agent.runPrompt("Join my voice channel.", context);
      await interaction.editReply(this.renderAgentReply(result.responseText, result.toolTrace));
      return;
    }

    if (interaction.commandName === "voice-leave") {
      await interaction.deferReply();
      const result = await this.agent.runPrompt("Leave the current voice channel in this server.", context);
      await interaction.editReply(this.renderAgentReply(result.responseText, result.toolTrace));
      return;
    }

    if (interaction.commandName === "ask" || interaction.commandName === "voice-ask") {
      const prompt = interaction.options.getString("prompt", true);
      await interaction.deferReply();
      const result = await this.agent.runPrompt(prompt, context);
      await interaction.editReply(this.renderAgentReply(result.responseText, result.toolTrace));
    }
  }

  private buildContext(source: Message | ChatInputCommandInteraction): ToolExecutionContext {
    return {
      guildId: source.guildId ?? undefined,
      channelId: source.channelId,
      userId: source instanceof Message ? source.author.id : source.user.id,
      memberVoiceChannelId: this.discord.getMemberVoiceChannelId(source)
    };
  }

  private renderAgentReply(
    responseText: string,
    toolTrace: Array<{ tool: string; summary: string; ok: boolean }>
  ): string {
    if (toolTrace.length === 0) {
      return responseText;
    }

    const traceText = toolTrace.map((item) => `- ${item.tool}: ${item.ok ? "ok" : "error"} | ${item.summary}`).join("\n");
    return `${responseText}\n\nTool trace:\n${traceText}`;
  }
}
