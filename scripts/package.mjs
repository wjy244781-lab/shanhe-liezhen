import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))
const label = name + '-v' + version
const out = resolve('release')
await mkdir(out, { recursive: true })
// Only distribute known build outputs. Never copy a live data directory or a local save.
const temp = await mkdtemp(join(out, '.package-'))
try {
  const path = join(temp, label)
  await mkdir(path)
  await cp('dist/web', join(path, 'web'), { recursive: true })
  await cp('dist/server.mjs', join(path, 'server.mjs'))
  await cp('scripts/backup.mjs', join(path, 'backup.mjs'))
  await cp('docs/ROSTER.md', join(path, 'ROSTER.md'))
  await cp('docs/PLAY.md', join(path, 'PLAY.md'))
  await cp('docs/OPERATIONS.md', join(path, 'OPERATIONS.md'))
  await cp('android/RELEASE_CERT_SHA256', join(path, 'RELEASE_CERT_SHA256'))
  await writeFile(
    join(path, 'ANDROID.md'),
    (await readFile('docs/ANDROID.md', 'utf8')).replace(
      '../android/RELEASE_CERT_SHA256',
      'RELEASE_CERT_SHA256',
    ),
  )
  await writeFile(
    join(path, 'START.txt'),
    '\uFEFF山河列阵  v' +
      version +
      '\r\n\r\n' +
      [
        '安卓用户请单独下载同版本 APK，安装与迁移见 ANDROID.md。',
        '请先完整解压。单人游戏可直接在新版 Chrome 或 Edge 打开 web/index.html。',
        '进入后选择单人征战，按左侧任务提示出征。详细玩法见 PLAY.md。',
        '单人存档保存在当前浏览器内。升级、移动目录或清空浏览器前，请从设置中导出存档。',
        '',
        '想和朋友联机，请安装 Node.js 22.14 或更高版本。无需安装其他依赖。',
        'Windows 可运行 start.cmd，Linux 或 macOS 在本目录运行 ./start.sh。',
        '启动后浏览器打开 http://127.0.0.1:4180/ 。邀请其他设备前先阅读 OPERATIONS.md。',
        '网页离线可在标题右上角下载，需 HTTPS 或本机回环地址。详情见 OPERATIONS.md。',
        '账号和联机存档在 data 目录。关闭服务可在服务窗口按 Ctrl+C。',
        '',
        '备份联机战局可运行 node backup.mjs create。校验和恢复步骤见 OPERATIONS.md。',
        '所有充值均为模拟操作，不会收取费用。',
      ].join('\r\n') +
      '\r\n',
  )
  await writeFile(
    join(path, 'start.sh'),
    '#!/bin/sh\nset -eu\ncd "$(dirname "$0")"\nexec node server.mjs\n',
    { mode: 0o755 },
  )
  await writeFile(
    join(path, 'start.cmd'),
    '@echo off\r\ncd /d "%~dp0"\r\nnode server.mjs\r\nif errorlevel 1 pause\r\n',
  )
  const file = label + '.zip'
  execFileSync('zip', ['-q', '-X', '-r', file, label], { cwd: temp })
  const hash = createHash('sha256')
    .update(await readFile(join(temp, file)))
    .digest('hex')
  await rename(join(temp, file), join(out, file))
  await writeFile(join(out, file + '.sha256'), hash + '  ' + file + '\n')
  console.log('release/' + file, 'SHA-256', hash)
} finally {
  await rm(temp, { recursive: true, force: true })
}
