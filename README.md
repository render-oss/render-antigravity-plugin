# Render for Google Antigravity

Use the Render skills to draft a Blueprint, troubleshoot a failed deploy, or configure a service. The bundled Render MCP server lets you inspect your Render workspace from Antigravity.

## Install from a checkout

Run these commands from the plugin directory with the Antigravity CLI installed.

```sh
agy plugin validate --strict .
agy plugin install .
agy plugin list --json
```

Open an application repository in Antigravity and ask `/render-deploy Draft a render.yaml for this app`. To inspect live services, connect the Render MCP server, sign in through your browser, and ask Antigravity to list your Render workspaces. Select a workspace before asking for service logs or metrics.

[Antigravity plugin documentation](https://antigravity.google/docs/plugins/) · [Render MCP documentation](https://render.com/docs/mcp-server)
