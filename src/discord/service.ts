import {
  ChannelType,
  ChatInputCommandInteraction,
  Client,
  GatewayIntentBits,
  Guild,
  Message,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  TextBasedChannel
} from "discord.js";
import {
  VoiceConnection,
  createAudioPlayer,
  entersState,
  joinVoiceChannel,
  VoiceConnectionStatus
} from "@discordjs/voice";
import { AppConfig } from "../config.js";

type RegisterCommandsOptions = {
  clientId: string;
  token: string;
  guildId?: string;
};

export class DiscordService {
  readonly client: Client;
  private ready = false;
  private readonly voiceConnections = new Map<string, VoiceConnection>();

  constructor(private readonly config: AppConfig) {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.MessageContent
      ],
      partials: [Partials.Channel]
    });
  }

  async start(): Promise<void> {
    if (this.ready) {
      return;
    }

    this.client.once("ready", () => {
      this.ready = true;
      console.log(`Discord bot logged in as ${this.client.user?.tag ?? "unknown"}`);
    });

    await this.client.login(this.config.discordToken);
    await this.waitUntilReady();
  }

  async stop(): Promise<void> {
    for (const connection of this.voiceConnections.values()) {
      connection.destroy();
    }
    this.voiceConnections.clear();
    this.client.destroy();
    this.ready = false;
  }

  private async waitUntilReady(): Promise<void> {
    if (this.client.isReady()) {
      return;
    }

    await new Promise<void>((resolve) => {
      this.client.once("ready", () => resolve());
    });
  }

  onMessage(handler: (message: Message) => Promise<void>): void {
    this.client.on("messageCreate", (message) => {
      void handler(message);
    });
  }

  onInteraction(handler: (interaction: ChatInputCommandInteraction) => Promise<void>): void {
    this.client.on("interactionCreate", (interaction) => {
      if (!interaction.isChatInputCommand()) {
        return;
      }
      void handler(interaction);
    });
  }

  async registerCommands(): Promise<void> {
    const commands = [
      new SlashCommandBuilder()
        .setName("ask")
        .setDescription("Ask Alpaka to operate the Discord server with AI")
        .addStringOption((option) =>
          option.setName("prompt").setDescription("What the assistant should do").setRequired(true)
        ),
      new SlashCommandBuilder()
        .setName("voice-join")
        .setDescription("Join the voice channel you are currently in"),
      new SlashCommandBuilder()
        .setName("voice-leave")
        .setDescription("Leave the current server voice channel"),
      new SlashCommandBuilder()
        .setName("voice-ask")
        .setDescription("Join your voice channel and execute a prompt")
        .addStringOption((option) =>
          option.setName("prompt").setDescription("Voice-related prompt for Alpaka").setRequired(true)
        )
    ].map((command) => command.toJSON());

    const options: RegisterCommandsOptions = {
      clientId: this.config.discordClientId,
      token: this.config.discordToken,
      guildId: this.config.discordGuildId
    };

    const rest = new REST({ version: "10" }).setToken(options.token);
    if (options.guildId) {
      await rest.put(Routes.applicationGuildCommands(options.clientId, options.guildId), { body: commands });
      return;
    }

    await rest.put(Routes.applicationCommands(options.clientId), { body: commands });
  }

  listGuilds(): Array<{ id: string; name: string }> {
    return this.client.guilds.cache.map((guild) => ({ id: guild.id, name: guild.name }));
  }

  async listTextChannels(guildId: string): Promise<Array<{ id: string; name: string }>> {
    const guild = await this.getGuild(guildId);
    const channels = await guild.channels.fetch();
    return channels
      .filter((channel) => channel?.type === ChannelType.GuildText)
      .map((channel) => ({ id: channel.id, name: channel.name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async listVoiceChannels(guildId: string): Promise<Array<{ id: string; name: string }>> {
    const guild = await this.getGuild(guildId);
    const channels = await guild.channels.fetch();
    return channels
      .filter((channel) => channel?.type === ChannelType.GuildVoice || channel?.type === ChannelType.GuildStageVoice)
      .map((channel) => ({ id: channel.id, name: channel.name }))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async readRecentMessages(
    channelId: string,
    limit = 20
  ): Promise<Array<{ author: string; content: string; createdAt: string }>> {
    const channel = await this.getTextChannel(channelId);
    const messages = await channel.messages.fetch({ limit: Math.min(Math.max(limit, 1), 50) });
    return messages
      .sort((left, right) => left.createdTimestamp - right.createdTimestamp)
      .map((message) => ({
        author: message.author.username,
        content: message.content,
        createdAt: message.createdAt.toISOString()
      }));
  }

  async sendMessage(channelId: string, content: string): Promise<{ id: string; url: string }> {
    const channel = await this.getSendableTextChannel(channelId);
    const message = await channel.send(content);
    return { id: message.id, url: message.url };
  }

  async joinVoiceChannel(guildId: string, channelId: string): Promise<string> {
    const guild = await this.getGuild(guildId);
    const rawChannel = await guild.channels.fetch(channelId);
    if (!rawChannel || !rawChannel.isVoiceBased()) {
      throw new Error(`Channel ${channelId} is not a voice channel`);
    }

    const existing = this.voiceConnections.get(guildId);
    if (existing) {
      existing.destroy();
      this.voiceConnections.delete(guildId);
    }

    const connection = joinVoiceChannel({
      guildId,
      channelId,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: false
    });

    connection.subscribe(createAudioPlayer());
    await entersState(connection, VoiceConnectionStatus.Ready, 15_000);
    this.voiceConnections.set(guildId, connection);
    return rawChannel.name;
  }

  async joinMemberVoiceChannel(guildId: string, userId: string): Promise<string> {
    const guild = await this.getGuild(guildId);
    const member = await guild.members.fetch(userId);
    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
      throw new Error("User is not in a voice channel");
    }
    await this.joinVoiceChannel(guildId, voiceChannel.id);
    return voiceChannel.name;
  }

  async leaveVoiceChannel(guildId: string): Promise<void> {
    const connection = this.voiceConnections.get(guildId);
    if (!connection) {
      throw new Error("Bot is not connected to a voice channel in this guild");
    }
    connection.destroy();
    this.voiceConnections.delete(guildId);
  }

  getMemberVoiceChannelId(message: Message | ChatInputCommandInteraction): string | undefined {
    if (!message.guildId || !("member" in message) || !message.member) {
      return undefined;
    }

    const voice = "voice" in message.member ? message.member.voice : undefined;
    return voice?.channelId ?? undefined;
  }

  private async getGuild(guildId: string): Promise<Guild> {
    const guild = await this.client.guilds.fetch(guildId);
    if (!guild) {
      throw new Error(`Guild ${guildId} not found`);
    }

    if (this.config.allowedGuildIds.length > 0 && !this.config.allowedGuildIds.includes(guildId)) {
      throw new Error(`Guild ${guildId} is not allowed by configuration`);
    }

    return guild;
  }

  private async getTextChannel(channelId: string): Promise<TextBasedChannel & { messages: { fetch: Function } }> {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased() || !("messages" in channel)) {
      throw new Error(`Channel ${channelId} is not a text channel`);
    }
    return channel as TextBasedChannel & { messages: { fetch: Function } };
  }

  private async getSendableTextChannel(channelId: string): Promise<TextBasedChannel & { send: Function }> {
    const channel = await this.client.channels.fetch(channelId);
    if (!channel || !channel.isTextBased() || !("send" in channel)) {
      throw new Error(`Channel ${channelId} is not a sendable text channel`);
    }
    return channel as TextBasedChannel & { send: Function };
  }
}
