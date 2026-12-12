/**
 * COMPAT-05: MCP config translation
 * Validates that .mcp.json entries translate correctly to config.toml [mcp_servers].
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');
const { execFileSync } = require('child_process');
const { isDeepStrictEqual } = require('util');

async function run() {
  const errors = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'citadel-mcp-test-'));

  try {
    const template = fs.readFileSync(path.join(__dirname, '../../.planning/_templates/.mcp.json'), 'utf8');
    const starter = JSON.parse(template);
    // Native clients can launch even underscore-prefixed entries in mcpServers.
    if (!isDeepStrictEqual(starter.mcpServers, {}) || template.includes('@modelcontextprotocol/server-github')) {
      errors.push('Keep all examples outside mcpServers and the archived GitHub package out of the starter template');
    }
    fs.mkdirSync(path.join(tmpDir, '.claude'), { recursive: true });

    const github = starter._examples?._github;
    const tokenVar = 'GITHUB_PERSONAL_ACCESS_TOKEN';
    const args = ['run', '-i', '--rm', '-e', tokenVar, 'ghcr.io/github/github-mcp-server'];
    if (github?.command !== 'docker' || !isDeepStrictEqual(github.args, args) || github.env) {
      errors.push('The GitHub example must run the official image with an inherited token, never an inline secret');
    }

    // Keep the disabled examples in place and explicitly opt into one copy.
    const mcpConfig = {
      ...starter,
      mcpServers: {
        github,
        example: {
          command: 'node',
          args: ['example-server.js'],
          env: { MCP_EXAMPLE_VAR: '${MCP_EXAMPLE_VAR}' },
        },
        filesystem: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
        },
        pluginServer: {
          command: 'node',
          args: ['${CLAUDE_PLUGIN_ROOT}/mcp-servers/codebase-memory/index.js'],
          cwd: '.',
        },
        _disabled: {
          command: 'should-not-appear',
        },
      },
    };
    fs.writeFileSync(path.join(tmpDir, '.mcp.json'), JSON.stringify(mcpConfig));

    // Run codex-compat.js
    const script = path.join(__dirname, '..', 'codex-compat.js');
    execFileSync(process.execPath, [script, tmpDir], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Read generated config.toml
    const configPath = path.join(tmpDir, '.codex', 'config.toml');
    if (!fs.existsSync(configPath)) {
      errors.push('config.toml was not generated');
    } else {
      const content = fs.readFileSync(configPath, 'utf8');
      if (content.includes('[mcp_servers._github]') || content.split('ghcr.io/github/github-mcp-server').length !== 2) {
        errors.push('Only the explicitly enabled GitHub entry should appear in Codex config');
      }
      const githubSection = content.split('[mcp_servers.github]')[1]?.split('\n[')[0] || '';
      if (!githubSection.includes('command = "docker"') ||
          !githubSection.includes('ghcr.io/github/github-mcp-server') ||
          !githubSection.includes('env_vars = ["GITHUB_PERSONAL_ACCESS_TOKEN"]') ||
          githubSection.includes('env =')) {
        errors.push('Opting in must forward the GitHub token by name to the Docker process');
      }

      // Active servers should be present
      if (!content.includes('[mcp_servers.example]')) {
        errors.push('Missing: [mcp_servers.example]');
      }
      if (!content.includes('[mcp_servers.filesystem]')) {
        errors.push('Missing: [mcp_servers.filesystem]');
      }
      // Disabled servers (prefixed with _) should NOT be present
      if (content.includes('[mcp_servers._disabled]') || content.includes('should-not-appear')) {
        errors.push('Disabled server (_disabled) should not appear in output');
      }
      // Check server details
      if (!content.includes('command = "npx"')) {
        errors.push('Missing: command = "npx"');
      }
      if (!content.includes('example-server.js')) {
        errors.push('Missing: example-server.js in args');
      }
      if (content.includes('${CLAUDE_PLUGIN_ROOT}')) {
        errors.push('Claude plugin root placeholder leaked into Codex config');
      }
      if (!content.includes('mcp-servers/codebase-memory/index.js')) {
        errors.push('Plugin-root MCP argument was not translated for Codex');
      }
      // Token env var should be mapped
      if (!content.includes('MCP_EXAMPLE_VAR')) {
        errors.push('Missing: MCP_EXAMPLE_VAR reference');
      }
    }

  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (errors.length > 0) {
    return { pass: false, message: errors.join('; ') };
  }
  return { pass: true, message: 'MCP servers correctly translated to config.toml' };
}

module.exports = { run };
