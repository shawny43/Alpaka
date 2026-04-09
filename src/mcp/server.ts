import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { RuntimeTool, ToolExecutionContext } from "../types.js";

export class DiscordMcpServer {
  private readonly server: McpServer;

  constructor(private readonly tools: RuntimeTool[]) {
    this.server = new McpServer(
      {
        name: "alpaka-discord-mcp",
        version: "0.1.0"
      },
      {
        capabilities: {
          logging: {}
        }
      }
    );
  }

  register(): void {
    for (const tool of this.tools) {
      this.server.registerTool(
        tool.name,
        {
          title: tool.name,
          description: tool.description,
          inputSchema: jsonSchemaToZod(tool.parameters)
        },
        async (args) => {
          try {
            const result = await tool.execute(args as Record<string, unknown>, {} satisfies ToolExecutionContext);
            return {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(result, null, 2)
                }
              ],
              structuredContent: result
            };
          } catch (error) {
            return {
              content: [
                {
                  type: "text",
                  text: error instanceof Error ? error.message : String(error)
                }
              ],
              isError: true
            };
          }
        }
      );
    }
  }

  async startStdio(): Promise<void> {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}

function jsonSchemaToZod(schema: RuntimeTool["parameters"]): Record<string, z.ZodTypeAny> {
  const shape: Record<string, z.ZodTypeAny> = {};
  const required = new Set(schema.required ?? []);

  for (const [name, value] of Object.entries(schema.properties)) {
    const typedValue = value as { type?: string };
    let field: z.ZodTypeAny;
    switch (typedValue.type) {
      case "number":
        field = z.number();
        break;
      case "boolean":
        field = z.boolean();
        break;
      case "string":
      default:
        field = z.string();
        break;
    }

    shape[name] = required.has(name) ? field : field.optional();
  }

  return shape;
}
