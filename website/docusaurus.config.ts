import {
  globSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import type { Config, Plugin } from '@docusaurus/types'
import type { Options, ThemeConfig } from '@docusaurus/preset-classic'
import type { Root } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { visit } from 'unist-util-visit'
import packageManifest from '../package.json'

const organizationName = 'brainz-thbak'
const projectName = 'zenius-scripting-language'
const repositoryUrl = `https://github.com/${organizationName}/${projectName}`
const repositoryRoot = resolve(__dirname, '..')
const docsRoot = resolve(repositoryRoot, 'docs')
const docsRoute = 'docs'
const repositoryOnlyFolders = ['adr', 'roadmap']
const repositoryOnlyFiles = ['ebnf.md', 'verification.md']
const basePath = process.env.ZSL_BASE_URL?.replace(/^\/+|\/+$/g, '')
const baseUrl = basePath ? `/${basePath}/` : '/'

interface RelativeLink {
  target: string
  repoPath: string
  suffix: string
}

function parseRelativeLink(
  source: string,
  url: string,
): RelativeLink | undefined {
  const match = /^([^?#]+)(.*)$/.exec(url)
  if (!match || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(url)) return undefined

  const [, linkPath, suffix] = match
  const target = resolve(dirname(source), linkPath)
  const repoPath = relative(repositoryRoot, target).split(sep).join('/')
  return { target, repoPath, suffix }
}

function isRepositoryOnlyDoc(repoPath: string) {
  return (
    repositoryOnlyFiles.some((name) => repoPath === `docs/${name}`) ||
    repositoryOnlyFolders.some(
      (name) =>
        repoPath === `docs/${name}` || repoPath.startsWith(`docs/${name}/`),
    )
  )
}

function isPublishedDoc(repoPath: string) {
  return (
    repoPath.startsWith('docs/') &&
    repoPath.endsWith('.md') &&
    !isRepositoryOnlyDoc(repoPath)
  )
}

function toRepositoryUrl({ target, repoPath, suffix }: RelativeLink) {
  const entry = statSync(target, { throwIfNoEntry: false })
  if (!entry) return undefined

  const view = entry.isDirectory() ? 'tree' : 'blob'
  return `${repositoryUrl}/${view}/main/${repoPath}${suffix}`
}

function resolveRepositoryLinks() {
  return (tree: Root, file: { path?: string }) => {
    const source = file.path
    if (!source) return

    visit(tree, (node) => {
      if (node.type !== 'link' && node.type !== 'definition') return

      const link = parseRelativeLink(source, node.url)
      if (!link) return

      if (
        isRepositoryOnlyDoc(link.repoPath) ||
        /^(?:package\.json$|(?:src|tests)\/)/.test(link.repoPath)
      ) {
        node.url = toRepositoryUrl(link) ?? node.url
      }
    })
  }
}

// 원문 Markdown은 사이트에서 문서 페이지끼리만 상대 경로로 이어지므로,
// 그 밖의 대상을 가리키는 상대 링크는 GitHub 주소로 바꿔야 404가 나지 않는다.
function rewriteSourceLinks(source: string, markdown: string) {
  const edits: { start: number; end: number; url: string }[] = []

  visit(fromMarkdown(markdown), (node) => {
    if (node.type !== 'link' && node.type !== 'definition') return

    const link = parseRelativeLink(source, node.url)
    if (!link || isPublishedDoc(link.repoPath)) return

    const url = toRepositoryUrl(link)
    const start = node.position?.start.offset ?? -1
    const end = node.position?.end.offset ?? -1
    const at = markdown.lastIndexOf(node.url, end - node.url.length)
    if (!url || at < start) {
      throw new Error(`${source}: 링크를 바꿀 수 없다: ${node.url}`)
    }
    edits.push({ start: at, end: at + node.url.length, url })
  })

  return edits
    .sort((a, b) => b.start - a.start)
    .reduce(
      (text, edit) =>
        text.slice(0, edit.start) + edit.url + text.slice(edit.end),
      markdown,
    )
}

function publishMarkdownSources(): Plugin {
  return {
    name: 'zsl-markdown-sources',
    async postBuild({ outDir }) {
      for (const file of globSync('**/*.md', { cwd: docsRoot })) {
        const source = resolve(docsRoot, file)
        const repoPath = relative(repositoryRoot, source).split(sep).join('/')
        if (!isPublishedDoc(repoPath)) continue

        const output = resolve(outDir, docsRoute, file)
        mkdirSync(dirname(output), { recursive: true })
        writeFileSync(
          output,
          rewriteSourceLinks(source, readFileSync(source, 'utf8')),
        )
      }
    },
  }
}

const config: Config = {
  title: 'ZSL',
  url: process.env.ZSL_SITE_URL || `https://${organizationName}.github.io`,
  baseUrl,
  organizationName,
  projectName,
  customFields: {
    zslVersion: packageManifest.version,
  },
  i18n: {
    defaultLocale: 'ko',
    locales: ['ko'],
  },
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    format: 'detect',
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },
  presets: [
    [
      'classic',
      {
        docs: {
          path: '../docs',
          routeBasePath: docsRoute,
          sidebarPath: './sidebars.ts',
          exclude: [
            ...repositoryOnlyFolders.map((name) => `${name}/**`),
            ...repositoryOnlyFiles,
          ],
          beforeDefaultRemarkPlugins: [resolveRepositoryLinks],
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Options,
    ],
  ],
  plugins: [publishMarkdownSources],
  themeConfig: {
    colorMode: {
      defaultMode: 'dark',
    },
    navbar: {
      title: 'ZSL',
      items: [
        { to: '/', label: 'Playground', exact: true, position: 'right' },
        {
          type: 'docSidebar',
          sidebarId: 'docsSidebar',
          label: '문서',
          position: 'right',
        },
      ],
    },
  } satisfies ThemeConfig,
}

export default config
