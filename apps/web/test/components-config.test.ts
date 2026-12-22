import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("shadcn setup", () => {
  it("can install React Bits components through the shadcn CLI and MCP server", () => {
    const config = JSON.parse(readFileSync("components.json", "utf8")) as { registries?: Record<string, string> };
    expect(config.registries?.["@react-bits"]).toBe("https://reactbits.dev/r/{name}.json");
    expect(config.registries?.["@calendarcn"]).toBe("https://calendarcn.xyz/r/{name}.json");
    const mcp = JSON.parse(readFileSync("../../.mcp.json", "utf8")) as { mcpServers: Record<string, { args: string[] }> };
    expect(mcp.mcpServers.shadcn?.args).toEqual(["shadcn@latest", "mcp"]);
  });
});
