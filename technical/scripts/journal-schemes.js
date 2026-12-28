/* global hexo */
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const render = require('hexo-renderer-stylus/lib/renderer')

// Keep Hexo's own Muse output intact. Give each other render its own NexT config.
hexo.extend.generator.register('journal-schemes', async () => {
  const file = path.join(hexo.theme_dir, 'source/css/main.styl')
  const text = fs.readFileSync(file, 'utf8')
  const routes = []
  for (const scheme of ['Mist', 'Pisces', 'Gemini']) {
    const context = {
      config: hexo.config,
      theme: { config: { ...hexo.theme.config, scheme } },
      execFilterSync: hexo.execFilterSync.bind(hexo)
    }
    const data = await new Promise((resolve, reject) => {
      render.call(context, { path: file, text }, {}, (error, css) => error ? reject(error) : resolve(css))
    })
    routes.push({ path: 'journal-ui/next-' + scheme + '.css', data })
  }
  return routes
})
