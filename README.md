# Render for Antigravity

Use Render’s skills in Antigravity to draft Blueprints, plan deployments, and troubleshoot services. The plugin also includes Render’s hosted MCP server for workspace discovery, service logs, and metrics.

**Private pilot.** You can draft a Blueprint for a local repository before connecting a Render account. Connect the bundled MCP server when you want to work with your Render services.

## Install from the private repository

With the Antigravity CLI (`agy`) installed and access to this repository, clone and install the plugin from its root.

```sh
git clone https://github.com/render-oss/render-antigravity-plugin.git
cd render-antigravity-plugin
agy plugin validate --strict .
agy plugin install .
agy plugin list --json
```

Look for the enabled `render` plugin, its skills, and the bundled MCP server. Open an application repository in Antigravity and try this prompt.

> /render-deploy Draft a render.yaml for this repository and show me the proposed services. Stop before deploying.

You can also invoke `/render-debug` to diagnose a failed build or `/render-monitor` to investigate service health. For the full skill catalog, see [Render’s public skills](https://github.com/render-oss/skills/tree/main/skills).

## Connect a Render workspace

Connect the bundled `render_render` server in Antigravity and complete Render sign-in in your browser. The plugin supplies the public client ID. Ask “List my Render workspaces,” then “Select my staging workspace and list its services.” After selecting a service, try “Show the build logs for its latest failed deploy.” For noninteractive access during the pilot, you can configure a separate personal MCP connection using a workspace-scoped Render API key. Keep that credential in your local client configuration. [Render MCP setup and supported actions](https://render.com/docs/mcp-server)

### OAuth registration for maintainers

Render registered the public client `antigravity` for `https://mcp.render.com/mcp`. The plugin sets `mcpServers.render.oauth.clientId` in `mcp_config.json` and uses the authorization code flow with PKCE S256. The production registration includes both callbacks below. [Render authorization metadata](https://api.render.com/.well-known/oauth-authorization-server) · [Antigravity OAuth requirements](https://antigravity.google/docs/build-plugins/#mcp-servers)

| Antigravity surface | Redirect URI |
| --- | --- |
| Local App, CLI, and IDE | `https://antigravity.google/oauth-callback` |
| Remote Agents | `https://antigravity.google.com/oauth/callback` |

Before publishing, install the candidate in a clean profile, complete sign-in, and verify workspace selection, service listing, and a log read against a known test service. Repeat for each supported surface.

## Maintain the skills

The plugin vendors each complete skill directory from the `render-oss/skills` revision in `upstream-skills.lock`. Make shared skill changes upstream so the next sync can bring them here. The [Sync skills workflow](https://github.com/render-oss/render-antigravity-plugin/actions/workflows/sync-skills.yml) runs daily and on demand. When the payload changes, it validates the update, pushes `automation/sync-render-skills`, and adds a **Review the changes and open a pull request** link to the run summary. A maintainer opens the PR. Later syncs update that same branch. The [validation workflow](https://github.com/render-oss/render-antigravity-plugin/actions/workflows/validate.yml) publishes the tested plugin ZIP as a run artifact.

```sh
# Reproduce the locked import and verify the vendored files.
tools/sync-skills
tools/sync-skills --check

# Validate skill structure and the plugin as installed from this checkout.
tools/check-skills
agy plugin validate --strict .
```

To import a chosen upstream revision, run `tools/sync-skills <full-commit-sha>` and review the skills, license, and lockfile changes together. To build a distributable ZIP from the checkout, run `tools/package-plugin /tmp/render-plugin.zip`. The package command validates both the checkout and the resulting ZIP with `agy`.
