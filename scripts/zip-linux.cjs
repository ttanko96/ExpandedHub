// Packs dist/linux-unpacked (electron-builder --linux --dir) with scripts/linux/install.sh
// and README-LINUX.txt into dist/ExpandedHub-<version>-linux-x64.zip. Windows cannot
// make the AppImage (it needs symlinks; CI builds it), but this zip can be made here:
// it stores Unix modes, so the programs and install.sh stay executable when unzipped.
const { closeSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeSync, existsSync } = require('node:fs')
const { join, relative } = require('node:path')
const { crc32, deflateRawSync } = require('node:zlib')

const { version } = require('../package.json')
const repo = join(__dirname, '..')
const app = join(repo, 'dist', 'linux-unpacked')
const out = join(repo, 'dist', `ExpandedHub-${version}-linux-x64.zip`)
const root = `ExpandedHub-${version}-linux-x64`
const EXEC = new Set(['expandedhub', 'chrome_crashpad_handler', 'chrome-sandbox', 'install.sh'])

if (!existsSync(join(app, 'expandedhub'))) {
  console.error(`zip-linux: ${app} not found; run electron-builder --linux --dir first.`)
  process.exit(1)
}

const files = [
  [join(__dirname, 'linux', 'install.sh'), `${root}/install.sh`],
  [join(__dirname, 'linux', 'README-LINUX.txt'), `${root}/README-LINUX.txt`],
  [join(repo, 'resources', 'icon.png'), `${root}/icon.png`]
]
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).forEach((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : files.push([join(dir, e.name), `${root}/app/${relative(app, join(dir, e.name)).replace(/\\/g, '/')}`])
  )
walk(app)

rmSync(out, { force: true })
const fd = openSync(out, 'w')
let offset = 0
const write = (buf) => {
  writeSync(fd, buf)
  offset += buf.length
}
const dosTime = (d) => ({
  time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
  date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
})
const central = []
for (const [path, arc] of files) {
  let data = readFileSync(path)
  // Scripts and text with Unix line ends, whatever git checked out.
  if (/\.(sh|txt)$/.test(arc)) data = Buffer.from(data.toString('utf8').replace(/\r\n/g, '\n'))
  const base = arc.split('/').pop()
  const exec = EXEC.has(base) || /\.so(\.|$)/.test(base)
  const crc = crc32(data) >>> 0
  const packed = deflateRawSync(data, { level: 9 })
  const name = Buffer.from(arc, 'utf8')
  const { time, date } = dosTime(statSync(path).mtime)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt16LE(0x0800, 6) // UTF-8 names
  local.writeUInt16LE(8, 8) // deflate
  local.writeUInt16LE(time, 10)
  local.writeUInt16LE(date, 12)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(packed.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(name.length, 26)
  const at = offset
  write(local)
  write(name)
  write(packed)
  const c = Buffer.alloc(46)
  c.writeUInt32LE(0x02014b50, 0)
  c.writeUInt16LE((3 << 8) | 20, 4) // made by Unix: the modes below count
  c.writeUInt16LE(20, 6)
  c.writeUInt16LE(0x0800, 8)
  c.writeUInt16LE(8, 10)
  c.writeUInt16LE(time, 12)
  c.writeUInt16LE(date, 14)
  c.writeUInt32LE(crc, 16)
  c.writeUInt32LE(packed.length, 20)
  c.writeUInt32LE(data.length, 24)
  c.writeUInt16LE(name.length, 28)
  c.writeUInt32LE(((exec ? 0o100755 : 0o100644) << 16) >>> 0, 38)
  c.writeUInt32LE(at, 42)
  central.push(c, name)
}
const cdStart = offset
central.forEach(write)
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50, 0)
end.writeUInt16LE(files.length, 8)
end.writeUInt16LE(files.length, 10)
end.writeUInt32LE(offset - cdStart, 12)
end.writeUInt32LE(cdStart, 16)
write(end)
closeSync(fd)
console.log(`zip-linux: ${out} (${files.length} files, ${(offset / 1048576).toFixed(0)} MB)`)
