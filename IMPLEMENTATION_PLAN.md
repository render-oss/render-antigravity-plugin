# Render plugin for the Antigravity Marketplace

**Recommendation.** Create `render-oss/render-antigravity-plugin` as a private repository. Ship a standalone plugin named `render` that bundles Render’s public skills and connects to Render’s hosted MCP server. Start OAuth client registration in parallel with packaging. It is the main dependency for a user to sign in and see their own services.

## What the references establish

| Source | Finding | Decision for Antigravity |
| --- | --- | --- |
| [Google’s authoring guide](https://antigravity.google/docs/build-plugins/) | A standalone plugin uses a root manifest. The loader discovers skills in `skills/` and MCP servers in `mcp_config.json`. Each skill is available as a slash command. | Use one plugin at the repository root. Expose `/render-deploy`, `/render-debug`, and `/render-monitor` through their existing skills. |
| [Render skills at `8f74e78`](https://github.com/render-oss/skills/tree/8f74e7804c4551f1822ff400168badf0e10a6e9f/skills) · [mirror configuration](https://github.com/render-oss/skills/blob/8f74e7804c4551f1822ff400168badf0e10a6e9f/copy.bara.sky) | The tree contains 22 skills, although the README says 21. Skills include local references, Blueprint templates, and workflow fixtures. Render exports this public mirror from its internal source and excludes its evaluation suite. | Import complete skill directories from the public repo. Derive the inventory from the pinned tree and add Antigravity-specific checks here. Route shared content fixes through the upstream authoring workflow. |
| [Claude Code plugin at `13f38ff`](https://github.com/render-oss/render-plugin-claude-code/tree/13f38ff27d4e9b04de3d20cf33c4cacdc8c6e014) · [exporter](https://github.com/render-oss/render-plugin-claude-code/blob/13f38ff27d4e9b04de3d20cf33c4cacdc8c6e014/scripts/export-skills.py) | It bundles a Render assistant, deploy/status shortcuts, and a Blueprint-validation reminder. Its exporter rewrites installer examples, consolidates references, and checks links. | Reuse the starter workflows and link checks. Keep the references beside each skill so the original paths resolve in the bundle. |
| [Cursor plugin at `a4cad87`](https://github.com/render-oss/render-cursor-plugin/tree/a4cad87982f39f64bdc828424c17f38310c89517) · [sync workflow](https://github.com/render-oss/render-cursor-plugin/blob/a4cad87982f39f64bdc828424c17f38310c89517/.github/workflows/sync-skills.yml) | Cursor nests the plugin under `plugins/render/`, copies whole skill directories, and opens a sync PR on a daily schedule or manual run. It also ships Cursor rules and an after-edit Blueprint hook. | Adopt the sync PR pattern. For v1, use the Blueprint skill for validation. Consider a native hook or assistant later if pilot users need automatic checks or delegation. |

**Compatibility check, December 3, 2026.** I ran `agy plugin validate --strict --json` with CLI 1.5.23 on a temporary standalone plugin containing the unmodified upstream directories, the Render SVG, and an MCP entry for the hosted URL. It exited successfully with **22 skills, one MCP server, and zero findings**. This establishes that the loader recognizes the proposed layout. Sign-in, installed skill behavior, and Marketplace delivery still need testing.

## 1. Create the private repository and native package

Use the repository root as the local install target. Give Render maintainers access, and keep the optional manifest `repository` field unset while the repo is private. Google defines that field as a public source URL. Use a public Render documentation URL for `homepage`. [Manifest reference](https://antigravity.google/docs/build-plugins/#field-reference)

```text
plugin.json                        Antigravity manifest
mcp_config.json                    Hosted Render MCP server and OAuth client ID
README.md                          Installation, sign-in, workspace selection, examples
LICENSE                            Include the upstream Render MIT notice
assets/logo.svg                    Render Marketplace icon
skills/<skill-name>/               Complete directories from the pinned public revision
upstream-skills.lock               Full render-oss/skills commit used by this release
tools/sync-skills                  Local and CI entry point for importing that revision
.github/workflows/sync-skills.yml  Scheduled and manual upstream update PRs
.github/workflows/validate.yml     PR validation for the package
```

Set `name` to `render`, `displayName` to `Render`, and include Google’s schema URL, a semantic version, description, Render author attribution, bundled logo, and suggested prompts. Start with “Draft a Render Blueprint for this repository,” “List services in my Render workspace,” and “Explain the latest failed deploy for my service.” The Claude plugin’s SVG has an 800 × 800 viewBox and an opaque white background. Prepare a Marketplace version with Google’s recommended transparent margin and check it in both themes. [Google’s manifest and asset guidance](https://antigravity.google/docs/build-plugins/#manifest-file-pluginjson) · [Render logo source](https://github.com/render-oss/render-plugin-claude-code/blob/13f38ff27d4e9b04de3d20cf33c4cacdc8c6e014/assets/logo.svg) · [upstream license](https://github.com/render-oss/skills/blob/8f74e7804c4551f1822ff400168badf0e10a6e9f/LICENSE)

## 2. Import the skills and make updates reproducible

1. Bootstrap from `8f74e7804c4551f1822ff400168badf0e10a6e9f`. Fetch the recorded commit, stage all upstream `skills/<name>/` directories containing `SKILL.md`, preserve nested files and modes, then replace the generated inventory. This handles additions, renames, and deletions. Keep Antigravity onboarding in the plugin README so a resync preserves it. The shared MCP skill currently gives manual setup examples for other clients. [Pinned skill tree](https://github.com/render-oss/skills/tree/8f74e7804c4551f1822ff400168badf0e10a6e9f/skills) · [shared MCP skill](https://github.com/render-oss/skills/blob/8f74e7804c4551f1822ff400168badf0e10a6e9f/skills/render-mcp/SKILL.md)
2. Add a daily and manually triggered GitHub Action. Resolve upstream `main` to one SHA, run the importer, and push a validated update to `automation/sync-render-skills` when the skill payload changes. The run summary includes the old and new SHAs, a summary of affected skills, and a link for a maintainer to open the PR. This implements the private repository’s decision to keep GitHub’s combined Actions PR creation and approval switch disabled. A maintainer can run the same importer against a specific revision to reproduce a release. [Cursor sync script](https://github.com/render-oss/render-cursor-plugin/blob/a4cad87982f39f64bdc828424c17f38310c89517/scripts/sync-skills.sh)
3. Validate the staged import before replacing the existing files. In CI, regenerate from the lock and compare trees, verify that each folder matches its frontmatter name, and check local references, templates, and fixtures. Run these checks on bot-generated changes as well as human PRs. A second sync at the same SHA must produce an empty diff.

## 3. Register and test Render sign-in

Ask Render’s OAuth owners to confirm or register a **public PKCE client for Antigravity**. Render’s discovery metadata advertises S256 and omits a dynamic registration endpoint. The Claude and Cursor plugins each specify a client ID for their own app. Configure the confirmed Render-issued ID under `mcpServers.render.oauth.clientId` in `mcp_config.json`, alongside `url` set to `https://mcp.render.com/mcp`. Antigravity exposes this server as `render_render`. [Render protected-resource metadata](https://mcp.render.com/.well-known/oauth-protected-resource/mcp) · [Render authorization metadata](https://api.render.com/.well-known/oauth-authorization-server) · [Claude configuration](https://github.com/render-oss/render-plugin-claude-code/blob/13f38ff27d4e9b04de3d20cf33c4cacdc8c6e014/.mcp.json) · [Cursor configuration](https://github.com/render-oss/render-cursor-plugin/blob/a4cad87982f39f64bdc828424c17f38310c89517/plugins/render/.mcp.json)

Register Google’s exact callbacks for the surfaces under test. Local App, CLI, and IDE use `https://antigravity.google/oauth-callback`. Remote Agents use `https://antigravity.google.com/oauth/callback`. Keep the shipped configuration OAuth-only so users can invoke skills before connecting their account. Link Render’s manual API-key instructions for users who need noninteractive access. A required API-key variable in the bundle would leave the CLI-installed plugin disabled until configured. [Google OAuth guidance](https://antigravity.google/docs/build-plugins/#mcp-servers) · [Render MCP setup](https://render.com/docs/mcp-server)

## 4. Pilot and release criteria

| Check | Passing result |
| --- | --- |
| Package validation | `agy plugin validate --strict .` passes in CI. Stage the manifest, MCP config, README, license, assets, and complete skills into a release bundle. Run strict validation on that bundle too and compare its inventory with the lock. |
| Private install | A tester with repository access clones the chosen tag, runs `agy plugin install .` from its root, and inspects `agy plugin list --json`. The expected version, every synced skill, and one Render MCP server appear. |
| Skill behavior | In a sample service repo, invoke `/render-deploy` and request only a draft Blueprint. The agent uses the packaged references and produces a suitable `render.yaml` without provisioning infrastructure. Try a suggested prompt from the App as well. |
| Authenticated MCP | In a clean profile, sign in, list workspaces, select a test workspace, and list its services. Request recent logs for a known test service. Verify the results belong to that workspace and repeat the sign-in on each advertised surface, including Remote Agents if listed. |
| Update | Install an older pilot release, install the candidate, and verify its manifest version and skill inventory. Include a removed or renamed skill in a sync fixture to catch stale files. Preserve the previous tag and upstream SHA so maintainers can rebuild it. |

Google documents local installs, inventory inspection, and strict validation. Render documents workspace selection and service/log queries. [Antigravity CLI plugin management](https://antigravity.google/docs/plugins/#cli-shell-subcommands-agy-plugin) · [Render MCP operations](https://render.com/docs/mcp-server)

## 5. Submit to the partner Marketplace

Prepare a public Render setup page and support contact. Google’s current intake asks for company and technical-contact details, a description, support, and a documentation URL. It does not specify a private-source handoff or provide a bundle upload field. Confirm the delivery method with Google, then supply the validated, versioned package from the private repo. Treat partner acceptance as an external milestone. [Google’s publishing guide](https://antigravity.google/docs/build-plugins/#publish-to-the-antigravity-marketplace) · [partner intake](https://forms.gle/2EX5RFYPoJe1UgxR9)

After Google lists the plugin, verify installation from the Render card in the App and with `agy plugin install render@antigravity-plugins-partners` in a signed-in CLI. Publish the verified install command and card link in Render’s docs. For each subsequent release, update the manifest version, tag the tested commit, and verify that a Marketplace user receives the update. [Partner installation and deep links](https://antigravity.google/docs/build-plugins/#share-deep-links-to-your-plugin)
