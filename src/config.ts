import { config as loadEnv } from "dotenv";

loadEnv();

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function list(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export type AppConfig = {
  discordToken: string;
  discordClientId: string;
  discordGuildId?: string;
  botPrefix?: string;
  enablePrefixCommands: boolean;
  ollamaBaseUrl: string;
  ollamaModel: string;
  ollamaKeepAlive: string;
  ollamaApiKey?: string;
  ollamaHeaders: Record<string, string>;
  allowedGuildIds: string[];
  ownerUserIds: string[];
  mcpTransport: "stdio";
};

function parseHeaderMap(name: string): Record<string, string> {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${name} must be valid JSON`);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`${name} must be a JSON object of string headers`);
  }

  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== "string") {
      throw new Error(`${name} header "${key}" must have a string value`);
    }
    headers[key] = value;
  }

  return headers;
}

export function loadConfig(): AppConfig {
  const enablePrefixCommands = process.env.ENABLE_PREFIX_COMMANDS?.trim().toLowerCase() === "true";
  const botPrefix = process.env.BOT_PREFIX?.trim() || "!alpaka";

  return {
    discordToken: required("DISCORD_TOKEN"),
    discordClientId: required("DISCORD_CLIENT_ID"),
    discordGuildId: process.env.DISCORD_GUILD_ID?.trim() || undefined,
    botPrefix: enablePrefixCommands ? botPrefix : undefined,
    enablePrefixCommands,
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434",
    ollamaModel: process.env.OLLAMA_MODEL?.trim() || "qwen3",
    ollamaKeepAlive: process.env.OLLAMA_KEEP_ALIVE?.trim() || "10m",
    ollamaApiKey: process.env.OLLAMA_API_KEY?.trim() || undefined,
    ollamaHeaders: parseHeaderMap("OLLAMA_HEADERS_JSON"),
    allowedGuildIds: list("ALLOWED_GUILD_IDS"),
    ownerUserIds: list("BOT_OWNER_USER_IDS"),
    mcpTransport: "stdio"
  };
}
