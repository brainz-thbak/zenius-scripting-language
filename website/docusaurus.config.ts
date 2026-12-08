import type { Config, Plugin } from '@docusaurus/types'
import type { Options, ThemeConfig } from '@docusaurus/preset-classic'
import packageManifest from '../package.json'
import {
  organizationName,
  projectName,
  repositoryOnlyFiles,
  repositoryOnlyFolders,
  resolveRepositoryLinks,
  writePublishedDocs,
} from '../scripts/published-docs'

// writePublishedDocs가 원문을 `docs/`에 쓰므로 문서 페이지도 같은 경로에 둔다.
const docsRoute = 'docs'
const basePath = process.env.ZSL_BASE_URL?.replace(/^\/+|\/+$/g, '')
const baseUrl = basePath ? `/${basePath}/` : '/'

function publishMarkdownSources(): Plugin {
  return {
    name: 'zsl-markdown-sources',
    async postBuild({ outDir }) {
      writePublishedDocs(outDir)
    },
  }
}

function excludeMonacoFromServer(): Plugin {
  return {
    name: 'zsl-browser-only-monaco',
    configureWebpack(_config, isServer) {
      if (isServer) {
        return { resolve: { alias: { './ZslMonacoEditor$': false } } }
      }
      return {}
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
  plugins: [publishMarkdownSources, excludeMonacoFromServer],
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
