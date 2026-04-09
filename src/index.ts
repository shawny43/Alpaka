import { loadConfig } from "./config.js";
import { OllamaAgent } from "./agent/ollama-agent.js";
import { AlpakaBot } from "./bot.js";
import { DiscordService } from "./discord/service.js";
import { createDiscordTools } from "./discord/tools.js";
import { DiscordMcpServer } from "./mcp/server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const discord = new DiscordService(config);

  let agent: OllamaAgent | undefined;
  const tools = createDiscordTools(discord, () => {
    if (!agent) {
      throw new Error("Agent requested before initialization");
    }
    return agent;
  });
  const agentTools = tools.filter((tool) => tool.name !== "discord_run_prompt");

  agent = new OllamaAgent(config, agentTools);

  const mcpServer = new DiscordMcpServer(tools);
  mcpServer.register();

  const bot = new AlpakaBot(discord, agent, config.botPrefix);

  await bot.start();
  await mcpServer.startStdio();

  const shutdown = async () => {
    await discord.stop();
    process.exit(0);
  };

  process.on("SIGINT", () => {
    void shutdown();
  });
  process.on("SIGTERM", () => {
    void shutdown();
  });
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
