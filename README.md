# Alpaka Discord MCP Bot

Alpaka is a Discord bot and MCP server that uses Ollama tool calling to operate a Discord server from natural-language prompts.

It supports:

- prompt-driven Discord actions from slash commands and message mentions
- MCP tools for Discord channel inspection and operations
- voice-channel join/leave tools so the assistant can be summoned into voice
- local Ollama models for command planning and response generation

## What It Does

The runtime has three layers:

1. `Discord bot`
   Watches for slash commands and message mentions.
2. `Ollama agent loop`
   Uses Ollama tool calling to decide when to call Discord actions.
3. `MCP server`
   Exposes the same Discord operations as MCP tools over stdio.

## Prompt Examples

Text prompts:

- `@Alpaka summarize the last 20 messages in #ops`
- `@Alpaka send a reminder to #general that deployment starts at 6 PM`
- `@Alpaka join my voice channel`
- `@Alpaka leave voice in this server`
Slash commands:

- `/ask prompt: summarize #support and tell me the top 3 open issues`
- `/voice-join`
- `/voice-leave`
- `/voice-ask prompt: join my voice channel and tell me what happened in #announcements`

Voice flow examples:

- User joins a voice channel, then runs `/voice-ask prompt: join my channel and post a summary of #ops`
- User says `@Alpaka join my voice channel and greet everyone in #general`

The current scaffold includes voice join/leave control and prompt-driven voice actions. Full speech-to-text capture from live voice audio is not implemented here because that requires an audio transcription layer in addition to Ollama. The bot is structured so you can add that next without replacing the command layer.

Prefix commands are disabled by default. If you want them back, set:

```env
ENABLE_PREFIX_COMMANDS=true
BOT_PREFIX=!alpaka
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy env file and fill values:

```bash
copy .env.example .env
```

3. Make sure Ollama is running and the selected model is available:

```bash
ollama pull qwen3
ollama serve
```

4. Start in development:

```bash
npm run dev
```

## Hosted Ollama API

If you are using a remote Ollama-compatible provider instead of local `ollama serve`, set:

```env
OLLAMA_BASE_URL=https://your-provider.example
OLLAMA_MODEL=your-model
OLLAMA_API_KEY=your-token
```

If the provider needs extra headers, set them as JSON:

```env
OLLAMA_HEADERS_JSON={"X-Custom-Header":"value"}
```

The runtime sends requests to `POST /api/chat`, so the hosted service must support the Ollama chat API and tool-calling payloads.

## Required Discord Permissions

Recommended bot permissions:

- `View Channels`
- `Send Messages`
- `Read Message History`
- `Connect`
- `Speak`
- `Use Slash Commands`

## MCP Usage

Run the server over stdio:

```bash
npm run dev
```

Then point an MCP client at:

```json
{
  "command": "node",
  "args": ["dist/index.js"],
  "env": {
    "MCP_TRANSPORT": "stdio"
  }
}
```

The MCP server exposes Discord tools such as:

- `discord_list_guilds`
- `discord_list_text_channels`
- `discord_list_voice_channels`
- `discord_read_recent_messages`
- `discord_send_message`
- `discord_join_voice_channel`
- `discord_leave_voice_channel`
- `discord_run_prompt`

## Notes

- The Ollama agent uses tool calling, not brittle regex command parsing.
- Tool execution is scoped to servers the bot can access.
- Restrict powerful actions with `ALLOWED_GUILD_IDS` and `BOT_OWNER_USER_IDS`.
- If you want live voice prompt transcription, add a speech-to-text stage and feed the transcript into the existing `discord_run_prompt` path.
