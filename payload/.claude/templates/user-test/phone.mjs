// phone.mjs — 사용자 테스트 참가자가 폰을 만지는 명령. Node 18 이상, 의존 없음.
// user-test.mjs ask 가 참가자 폴더에 이 파일을 그대로 복사한다(앱에 복사하거나 채우지 않는다).
// 참가자가 열어 볼 수 있는 파일이라 앱·프로젝트의 값을 적지 않는다 — 값은 USER_TEST_CONFIG 가 가리키는 파일에서 읽는다.
//
//   node phone.mjs look | tap X Y | hold X Y | swipe X1 Y1 X2 Y2 | back | type "글" | replace "글" | wait 초
//
// 좌표는 줄인 그림(가로 540) 기준이다. 시험용 앱이 앞에 없으면 아무것도 누르지 않고 그림도 남기지 않는다.
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"

export const SHOT_WIDTH = 540
export const TYPING_PORT = 18765 // 앱 안의 입력 서버 — user_test.dart 의 값과 같아야 한다
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

// --- PNG (screencap 결과를 줄이고 상태 표시줄을 지운다) ---

export function pngDecode(buf) {
  // 화면이 두 개인 폰은 PNG 앞에 경고 글을 붙여서 내보낸다
  const start = buf.indexOf(PNG_SIGNATURE)
  if (start < 0) throw new Error("PNG가 아닙니다")
  let p = start + 8
  let width = 0
  let height = 0
  let channels = 0
  const idat = []
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p)
    const type = buf.toString("ascii", p + 4, p + 8)
    const data = buf.subarray(p + 8, p + 8 + len)
    if (type === "IHDR") {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      if (data[8] !== 8 || (data[9] !== 2 && data[9] !== 6) || data[12] !== 0) throw new Error("지원하지 않는 PNG 형식입니다")
      channels = data[9] === 6 ? 4 : 3
    } else if (type === "IDAT") idat.push(data)
    else if (type === "IEND") break
    p += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * channels
  if (!stride || raw.length < (stride + 1) * height) throw new Error("PNG가 잘렸습니다")
  const pixels = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const src = y * (stride + 1) + 1
    const row = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[row + x - channels] : 0
      const b = y > 0 ? pixels[row - stride + x] : 0
      const c = y > 0 && x >= channels ? pixels[row - stride + x - channels] : 0
      let add = 0
      if (filter === 1) add = a
      else if (filter === 2) add = b
      else if (filter === 3) add = (a + b) >> 1
      else if (filter === 4) {
        const guess = a + b - c
        const pa = Math.abs(guess - a)
        const pb = Math.abs(guess - b)
        const pc = Math.abs(guess - c)
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      }
      pixels[row + x] = (raw[src + x] + add) & 255
    }
  }
  return { width, height, channels, pixels }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

export function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function pngEncode({ width, height, channels, pixels }) {
  const stride = width * channels
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length, 0)
    body.copy(out, 4)
    out.writeUInt32BE(crc32(body), body.length + 4)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 8
  head[9] = channels === 4 ? 6 : 2
  return Buffer.concat([PNG_SIGNATURE, chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))])
}

/** 위에서 rows 줄(상태 표시줄 — 실제 시각·알림 아이콘)을 바로 아래 색으로 덮는다. */
export function blankTop({ width, height, channels, pixels }, rows) {
  const n = Math.max(0, Math.min(rows, height - 1))
  const sample = (Math.min(n + 8, height - 1) * width + Math.min(5, width - 1)) * channels
  const color = Buffer.from(pixels.subarray(sample, sample + channels))
  for (let i = 0; i < n * width; i++) color.copy(pixels, i * channels)
}

/** 구역 평균으로 가로 target 까지 줄인다. 투명도는 버린다. */
export function shrink({ width, height, channels, pixels }, target = SHOT_WIDTH) {
  const w = Math.min(target, width)
  const h = Math.max(1, Math.round((height * w) / width))
  const out = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * height) / h)
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / h))
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * width) / w)
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / w))
      let r = 0
      let g = 0
      let b = 0
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * width + sx) * channels
          r += pixels[i]
          g += pixels[i + 1]
          b += pixels[i + 2]
        }
      }
      const count = (y1 - y0) * (x1 - x0)
      const o = (y * w + x) * 3
      out[o] = Math.round(r / count)
      out[o + 1] = Math.round(g / count)
      out[o + 2] = Math.round(b / count)
    }
  }
  return { width: w, height: h, channels: 3, pixels: out }
}

// --- 앞에 있는 화면 ---

/** `dumpsys window` 출력에서 지금 누를 수 있는 창의 이름(「패키지/액티비티」 또는 「NotificationShade」 같은 이름). */
export function focusTitle(dump) {
  const current = /mCurrentFocus=Window\{\S+ u\d+ ([^}\n]+)\}/.exec(dump)
  if (!current) return ""
  const title = current[1].trim()
  // 앱 안의 작은 팝업 창은 이름에 패키지가 없다 — 앞에 있는 앱으로 본다
  if (title.startsWith("PopupWindow")) return /mFocusedApp=.*? u\d+ ([^\s}]+)/.exec(dump)?.[1] ?? ""
  return title.replace(/^Splash Screen /, "")
}

/** 참가자가 눌러도 되는 화면인가 — 시험용 앱, 권한 창, 설정, 공유 창, 유튜브. */
export function allowed(title, appId) {
  const [pkg, activity = ""] = title.split("/")
  if (pkg === appId) return true
  if (/^com(\.google|\.samsung)?\.android\.(permissioncontroller|packageinstaller)$/.test(pkg)) return true
  if (/^com(\.google)?\.android\.intentresolver$/.test(pkg)) return true
  if (pkg === "android") return /(Chooser|Resolver)Activity/.test(activity)
  return pkg === "com.android.settings" || pkg === "com.google.android.youtube"
}

export function statusBarHeight(dump, screenHeight) {
  const found = [...dump.matchAll(/InsetsSource[^\n]*?(?:statusBars|ITYPE_STATUS_BAR)[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]/g)]
    .map((m) => Number(m[1]))
    .filter((n) => n > 0 && n < screenHeight * 0.12)
  return found.length ? Math.max(...found) : Math.round(screenHeight * 0.048)
}

export const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// --- 명령 ---

const OUTSIDE = 3

async function main(argv) {
  const say = (msg, code = 0) => {
    console.log(msg)
    process.exitCode = code
  }
  const usage = '쓰는 법: node phone.mjs look | tap X Y | hold X Y | swipe X1 Y1 X2 Y2 | back | type "글" | replace "글" | wait 초'
  let cfg
  try {
    cfg = JSON.parse(fs.readFileSync(process.env.USER_TEST_CONFIG, "utf8"))
  } catch {
    return say("멈춤: 준비가 안 됐습니다. 진행자에게 알리세요.", 1)
  }
  const [cmd, ...rest] = argv
  const log = (line) => fs.appendFileSync(cfg.log, `${new Date().toTimeString().slice(0, 8)} ${line}\n`)
  const here = path.dirname(fileURLToPath(import.meta.url))
  const shots = path.join(here, "shots")
  const screenFile = path.join(shots, ".screen.json")

  const adb = (...a) => {
    const r = spawnSync(cfg.adb, ["-s", cfg.serial, ...a], { maxBuffer: 128 * 1024 * 1024 })
    if (r.status !== 0) throw new Error(`adb ${a.join(" ")}: ${r.error?.message || r.stderr}`)
    return r.stdout
  }
  const look = () => {
    let dump = ""
    // 화면이 바뀌는 중에는 잠깐 아무 창도 없다
    for (let i = 0; i < 4; i++) {
      dump = adb("shell", "dumpsys", "window").toString()
      if (focusTitle(dump)) break
      sleep(300)
    }
    return { dump, ok: allowed(focusTitle(dump), cfg.appId), title: focusTitle(dump) }
  }
  const leftApp = (title) => {
    log(`  밖: ${title}`)
    say("앱 밖으로 나왔습니다. 진행자에게 알리세요.", OUTSIDE)
  }

  const shoot = () => {
    const before = look()
    if (!before.ok) return leftApp(before.title)
    const png = adb("exec-out", "screencap", "-p")
    // 찍는 사이에 알림 등으로 다른 앱이 올라왔으면 버린다
    const after = look()
    if (!after.ok) return leftApp(after.title)
    const img = pngDecode(png)
    const bar = statusBarHeight(after.dump, img.height)
    blankTop(img, bar)
    const small = shrink(img)
    fs.mkdirSync(shots, { recursive: true })
    const n = fs.readdirSync(shots).filter((f) => f.endsWith(".png")).length + 1
    const file = path.join(shots, `${String(n).padStart(3, "0")}.png`)
    fs.writeFileSync(file, pngEncode(small))
    const scale = img.width / small.width
    fs.writeFileSync(screenFile, JSON.stringify({ scale, width: small.width, height: small.height, bar: Math.ceil(bar / scale) }))
    say(`화면: ${file}`)
  }

  try {
    log(`${cmd ?? ""} ${rest.join(" ")}`)
    const arity = { look: 0, tap: 2, hold: 2, swipe: 4, back: 0, type: 1, replace: 1, wait: 1 }
    if (!(cmd in arity) || rest.length !== arity[cmd]) return say(usage, 1)
    const start = look()
    if (!start.ok) {
      log(`  멈춤: ${start.title}`)
      return say("멈춤: 시험하는 앱이 앞에 있지 않습니다. 진행자에게 알리세요.", OUTSIDE)
    }
    if (cmd === "look") return shoot()
    if (cmd === "wait") {
      const seconds = Number(rest[0])
      if (!(seconds >= 0 && seconds <= 60)) return say("wait 는 0~60초입니다.", 1)
      sleep(seconds * 1000)
      return shoot()
    }
    if (cmd === "tap" || cmd === "hold" || cmd === "swipe") {
      if (!fs.existsSync(screenFile)) return say("먼저 look 으로 화면을 보세요.", 1)
      const screen = JSON.parse(fs.readFileSync(screenFile, "utf8"))
      const nums = rest.map(Number)
      const inside = nums.every((v, i) => v >= 0 && v < (i % 2 ? screen.height : screen.width))
      if (!inside) return say(`좌표는 가로 0~${screen.width - 1}, 세로 0~${screen.height - 1}입니다.`, 1)
      // 상태 표시줄에서 아래로 밀면 알림창(남의 사생활)이 열린다
      if (cmd === "swipe" && nums[1] <= screen.bar) return say(`맨 위에서는 밀 수 없습니다. y를 ${screen.bar + 1} 이상으로 하세요.`, 1)
      const [x1, y1, x2, y2] = nums.map((v) => String(Math.round(v * screen.scale)))
      if (cmd === "tap") adb("shell", "input", "tap", x1, y1)
      else if (cmd === "hold") adb("shell", "input", "swipe", x1, y1, x1, y1, "900")
      else adb("shell", "input", "swipe", x1, y1, x2, y2, "350")
    } else if (cmd === "back") adb("shell", "input", "keyevent", "4")
    else {
      // tcp:0 은 비어 있는 포트를 골라 알려 준다 — 다른 작업의 연결과 겹치지 않는다
      const port = adb("forward", "tcp:0", `tcp:${TYPING_PORT}`).toString().trim()
      let answer = ""
      try {
        const res = await fetch(`http://127.0.0.1:${port}/${cmd === "type" ? "add" : "set"}`, {
          method: "POST",
          body: rest[0],
          signal: AbortSignal.timeout(5000),
        })
        answer = await res.text()
      } finally {
        adb("forward", "--remove", `tcp:${port}`)
      }
      if (answer !== "ok") say("글이 들어갈 입력란이 없습니다. 입력란을 먼저 tap 하세요.")
    }
    sleep(1300)
    shoot()
  } catch (e) {
    // 원래 오류 글에는 앱 이름이나 경로가 들어 있어 참가자에게 보이지 않는다
    log(`  오류: ${e.message}`)
    say("명령을 실행하지 못했습니다. 진행자에게 알리세요.", 1)
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
