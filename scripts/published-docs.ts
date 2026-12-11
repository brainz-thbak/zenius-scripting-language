import {
  copyFileSync,
  globSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Root } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { visit } from 'unist-util-visit'

export const repositoryOnlyFolders = ['adr', 'roadmap']
export const repositoryOnlyFiles = ['verification.md']

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const docsRoot = resolve(repositoryRoot, 'docs')

// 사이트 페이지가 아닌 문법 원문. 문서가 상대 경로로 가리키므로 함께 배포한다.
const grammarPath = 'spec/zsl.ebnf'

function toRepoPath(path: string) {
  return relative(repositoryRoot, path).split(sep).join('/')
}

function toLinkedRepoPath(source: string, url: string) {
  const linkPath = /^[^?#]+/.exec(url)?.[0]
  if (!linkPath || /^(?:[a-z][a-z\d+.-]*:|\/)/i.test(url)) return undefined

  return toRepoPath(resolve(dirname(source), linkPath))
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

interface LinkSpan {
  start: number
  end: number
  label: string
  published: boolean
}

function collectLinks(source: string, markdown: string) {
  const links: LinkSpan[] = []

  visit(fromMarkdown(markdown), (node) => {
    if (node.type !== 'link' && node.type !== 'definition') return

    const repoPath = toLinkedRepoPath(source, node.url)
    const published =
      repoPath === undefined ||
      repoPath === grammarPath ||
      isPublishedDoc(repoPath)
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (node.type === 'definition' || start === undefined || !end) {
      if (published) return
      throw new Error(`${source}: 링크를 지울 수 없다: ${node.url}`)
    }
    const label = markdown.slice(start + 1, markdown.lastIndexOf('](', end))
    links.push({ start, end, label, published })
  })

  return links
}

// 줄 끝에 ` · `로 늘어놓은 참고 링크는 통째로 지우고, 문장 안의 링크는 글자만 남긴다.
function stripLine(line: string, offset: number, links: LinkSpan[]) {
  const text = (link: LinkSpan) =>
    line.slice(link.start - offset, link.end - offset)
  const references: LinkSpan[] = []
  let head = line.trimEnd().length

  for (const link of [...links].reverse()) {
    if (link.end - offset !== head) break
    references.unshift(link)
    head = line
      .slice(0, link.start - offset)
      .replace(/\s*(?:·\s*)?$/, '').length
  }

  let body = line.slice(0, head)
  for (const link of [...links].reverse()) {
    if (link.published || references.includes(link)) continue
    body =
      body.slice(0, link.start - offset) +
      link.label +
      body.slice(link.end - offset)
  }

  const kept = references.filter((link) => link.published).map(text)
  return [body, kept.join(' · ')].filter(Boolean).join(' ')
}

/**
 * 배포하는 문서는 함께 배포하는 파일만 가리키므로, 그 밖의 대상을 가리키는 상대 링크는 지운다.
 * 패키지의 원문과 사이트 페이지에 같은 규칙을 적용한다.
 */
export function stripUnpublishedLinks(source: string, markdown: string) {
  const links = collectLinks(source, markdown)
  let offset = 0

  const lines = markdown.split('\n').map((line) => {
    const start = offset
    offset += line.length + 1
    const inLine = links.filter((l) => l.start >= start && l.start < offset)
    if (inLine.every((link) => link.published)) return line

    const stripped = stripLine(line, start, inLine)
    return /^\s*(?:[-*])?$/.test(stripped) ? undefined : stripped
  })

  return lines
    .filter((line) => line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n*$/, '\n')
}

/**
 * 공개 문서의 원문을 `outDir/docs/`에, 문법을 `outDir/spec/`에, `llms.txt`를 `outDir/`에 쓴다.
 * 서로를 상대 경로로 가리키므로 세 위치의 관계를 유지해야 한다.
 */
export function writePublishedDocs(outDir: string) {
  copyFileSync(resolve(repositoryRoot, 'llms.txt'), resolve(outDir, 'llms.txt'))

  for (const file of globSync('**/*.md', { cwd: docsRoot })) {
    const source = resolve(docsRoot, file)
    if (!isPublishedDoc(toRepoPath(source))) continue

    const output = resolve(outDir, 'docs', file)
    mkdirSync(dirname(output), { recursive: true })
    writeFileSync(
      output,
      stripUnpublishedLinks(source, readFileSync(source, 'utf8')),
    )
  }

  mkdirSync(resolve(outDir, 'spec'), { recursive: true })
  copyFileSync(
    resolve(repositoryRoot, grammarPath),
    resolve(outDir, grammarPath),
  )
}
