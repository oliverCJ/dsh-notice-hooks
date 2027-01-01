import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { satisfies } from 'semver'
import { describe, expect, it } from 'vitest'

interface PackageManifest {
  engines?: { dsh?: string }
  dependencies?: Record<string, string>
  repository?: { type?: string; url?: string }
  homepage?: string
  bugs?: { url?: string }
  keywords?: string[]
  publishConfig?: { access?: string; registry?: string }
  scripts?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
  dsh?: { client?: { inject?: string[] } }
}

const manifestPath = fileURLToPath(new URL('../package.json', import.meta.url))
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as PackageManifest
const bundlePatch = readFileSync(fileURLToPath(new URL('../cordis.patch.yml', import.meta.url)), 'utf8')

describe('npm package manifest', () => {
  it('does not impose the native helper’s Cordis minor on host installations', () => {
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-native-command')
    expect(readFileSync('THIRD_PARTY_NOTICES', 'utf8')).toContain('Copyright (c) 2026 DeepSeek')
  })

  it('points package metadata at the public repository', () => {
    expect(manifest.repository).toEqual({
      type: 'git',
      url: 'git+https://github.com/oliverCJ/dsh-notice-hooks.git',
    })
    expect(manifest.homepage).toBe('https://github.com/oliverCJ/dsh-notice-hooks#readme')
    expect(manifest.bugs).toEqual({ url: 'https://github.com/oliverCJ/dsh-notice-hooks/issues' })
    expect(manifest.keywords).toEqual(expect.arrayContaining(['dsh', 'dsh-plugin', 'hooks', 'workflow']))
  })

  it('always publishes publicly through the canonical npm registry', () => {
    expect(manifest.publishConfig).toEqual({
      access: 'public',
      registry: 'https://registry.npmjs.org/',
    })
  })

  it('builds before packing and exposes explicit check and publish commands', () => {
    expect(manifest.scripts?.prepack).toBe('pnpm run build')
    expect(manifest.scripts?.['release:check']).toBe(
      'pnpm run check && npm publish --dry-run --access public --registry=https://registry.npmjs.org/',
    )
    expect(manifest.scripts?.['release:publish']).toBe(
      'pnpm run release:check && npm publish --access public --registry=https://registry.npmjs.org/',
    )
  })

  it('declares the DSH range and leaves both Session runtimes to the host', () => {
    const range = manifest.engines?.dsh ?? ''
    const peers = manifest.peerDependencies ?? {}
    for (const version of ['0.2.1-rc.1', '0.2.2-rc.1', '0.2.3-alpha.4', '0.3.0-rc.5', '0.4.0-rc.2', '0.4.1-alpha.1']) {
      expect(satisfies(version, range, { includePrerelease: true }), version).toBe(true)
      expect(satisfies(version, peers['@deepseek-ai/dsh-session']!), version).toBe(true)
      if (satisfies(version, '>=0.2.3-alpha.4', { includePrerelease: true })) {
        expect(satisfies(version, peers['@deepseek-ai/dsh-session-store']!), version).toBe(true)
      }
    }
    for (const version of ['0.2.0-rc.2', '0.2.1-alpha.5', '0.5.0-alpha.1', '0.5.0']) {
      expect(satisfies(version, range, { includePrerelease: true }), version).toBe(false)
    }
    for (const name of ['@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-store']) {
      expect(manifest.peerDependenciesMeta?.[name]?.optional).toBe(true)
    }
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-session')
    expect(manifest.dependencies).not.toHaveProperty('@deepseek-ai/dsh-session-store')
    for (const version of ['4.0.5', '4.1.0', '4.2.1', '4.3.0', '4.3.1-alpha.2']) expect(satisfies(version, peers['@deepseek-ai/cordis']!)).toBe(true)
    for (const version of ['18.3.1', '19.3.1']) expect(satisfies(version, peers.react!)).toBe(true)
    expect(manifest.peerDependencies).not.toHaveProperty('@deepseek-ai/dsh-workspace')
  })

  it('ships only the Hook plugin row without a fallback Workspace provider', () => {
    expect(bundlePatch).not.toContain('dsh-notice-hooks-workspace')
    expect(bundlePatch).not.toContain('@deepseek-ai/dsh-workspace')
    expect(bundlePatch.match(/id:\s*dsh-notice-hooks\s*$/gm)).toHaveLength(1)
  })

  it('injects the Conversation and Chat runtimes that own the activity flow contracts', () => {
    expect(manifest.dsh?.client?.inject).toEqual(expect.arrayContaining([
      '@deepseek-ai/dsh-client-ui-conversation',
      '@deepseek-ai/dsh-client-ui-chat',
      '@deepseek-ai/dsh-client-ui-layout',
      '@deepseek-ai/dsh-client-ui-session',
      '@deepseek-ai/dsh-client-ui-workspace',
      '@deepseek-ai/dsh-api-workspace-controller',
    ]))
    expect(manifest.peerDependencies).not.toHaveProperty('@deepseek-ai/dsh-client-ui-conversation')
    expect(manifest.peerDependencies).not.toHaveProperty('@deepseek-ai/dsh-client-ui-chat')
  })

  it('keeps release scripts free of credentials, privilege escalation, and Git mutations', () => {
    const scripts = [manifest.scripts?.prepack, manifest.scripts?.['release:check'], manifest.scripts?.['release:publish']].join('\n')

    expect(scripts).not.toMatch(/token|password|sudo|git\s+(?:commit|push|tag)|npm\s+version/i)
  })
})
