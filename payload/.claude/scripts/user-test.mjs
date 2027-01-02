#!/usr/bin/env node
// user-test.mjs — 가상 사용자(별도의 claude 세션)가 폰에 설치한 앱을 써 보는 시험. Node 18 이상, 의존 없음.
// 이 명령들은 진행자(메인 세션)가 부른다. 참가자는 참가자 폴더의 phone.mjs 만 쓴다.
// 앱에 채울 것과 주의할 점: .claude/templates/user-test/README.md
//
// 명령 (프로젝트 최상위에서; 공통: --project <폴더> · --serial <기기 번호>, 환경변수 ANDROID_SERIAL):
//   build
//       프로젝트를 임시 작업 폴더(프로젝트 밖, 프로젝트마다 같은 이름 — 다시 부르면 이어서 빌드)에 복사하고,
//       복사본에서만 dev flavor의 앱 고유 이름을 <applicationId>.usertest 로, 홈 화면 이름을 실서비스 이름으로
//       바꿔 profile APK를 만든다. 진입점은 lib/main_user_test.dart.
//   install
//       시험용 앱(.usertest)만 지우고 새로 설치한다 — 새 참가자마다 빈 상태.
//   scene "<YYYY-MM-DD HH:MM>" [--font 1.3]
//       앱의 시각을 그때(폰의 시간대)로 옮겨 다시 켠다. --font 는 글자 크기 배율(다음 install 까지 남는다, 1은 보통).
//       앞에 있는 앱이 시험용 앱이나 홈 화면이 아니면 멈춘다 — 사람이나 다른 세션이 폰을 쓰는 중이다.
//   ask <이름> <메시지 파일> [--model opus] [--effort high]
//       참가자에게 메시지를 보낸다. 처음이면 참가자 안내(templates/user-test/participant.md) + 메시지, 다음부터는 이어서.
//       답·그림·명령 기록은 build/user-test/<이름>/ 에 남는다. 몇 분 이상 걸리므로 뒤에서(background) 돌린다.
//   check
//       참가자와 같은 격리 조건에서 프로젝트 정보가 보이는지 한 번 묻는다. 폴더 이름·앱 이름이 나오면 1로 끝난다.
//   clean
//       시험용 앱 삭제, 시각·글자 크기 설정 되돌리기, adb forward 해제, 임시 작업 폴더·참가자 폴더 삭제.
import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { TYPING_PORT, allowed, focusTitle, sleep } from "../templates/user-test/phone.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const TEMPLATES = path.join(HERE, "..", "templates", "user-test")
const SUFFIX = ".usertest"
const PREFIX = "user-test-"
// 저장소에 올리지 않아도 빌드에는 필요한 파일
const IGNORED_BUT_NEEDED = ["android/app/google-services.json", "android/app/src/dev/google-services.json", "env/dev.json"]
const VALUE_FLAGS = new Set(["--project", "--serial", "--font", "--model", "--effort"])

const args = process.argv.slice(2)
const cmd = args.shift()
function opt(name, def) {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const positional = () => args.filter((a, i) => !VALUE_FLAGS.has(a) && !VALUE_FLAGS.has(args[i - 1]))
function die(msg) {
  console.error(msg)
  process.exit(1)
}

// --- 빌드 설정 바꾸기 (문자열 → 문자열) ---

/** 주석을 같은 길이의 빈칸으로 바꾼다 — 위치는 그대로 두고 주석 안의 설정을 읽지 않게. */
function maskComments(text) {
  return text.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? m.replace(/[^\n]/g, " "))
}

/** pattern 이 여는 { } 블록의 안쪽 범위. 없으면 null. */
function block(masked, pattern, from = 0, to = masked.length) {
  const m = pattern.exec(masked.slice(from, to))
  if (!m) return null
  const start = from + m.index + m[0].length
  let depth = 1
  for (let i = start; i < to; i++) {
    if (masked[i] === "{") depth++
    else if (masked[i] === "}" && --depth === 0) return [start, i]
  }
  return null
}

/** 범위 안의 설정 값과 그 따옴표 안 위치. */
function setting(masked, range, pattern) {
  if (!range) return null
  const m = new RegExp(pattern.source, "d").exec(masked.slice(...range))
  return m ? { value: m[1], at: m.indices[1].map((i) => i + range[0]) } : null
}

const flavor = (name) => new RegExp(`(?:(?:create|getByName|maybeCreate|register|named)\\(\\s*["']${name}["']\\s*\\)|\\b${name})\\s*\\{`)
const APPLICATION_ID = /\bapplicationId\b\s*=?\s*["']([^"']*)["']/
const SUFFIX_LINE = /\bapplicationIdSuffix\b\s*=?\s*["']([^"']*)["']/
const APP_NAME = /\bresValue\b\s*\(?\s*["']string["']\s*,\s*["']app_name["']\s*,\s*"((?:\\.|[^"\\\n])*)"/

const toTestId = (s) => (s.endsWith(".dev") ? s.slice(0, -4) : s) + SUFFIX

/**
 * build.gradle(.kts) 글에서 dev flavor의 앱 고유 이름을 .usertest 로, 홈 화면 이름을 실서비스 이름으로 바꾼다.
 * 원래 앱과 같은 이름이 되면 던진다.
 */
export function rewriteGradle(text) {
  const masked = maskComments(text)
  const defaults = block(masked, /\bdefaultConfig\s*\{/)
  const flavors = block(masked, /\bproductFlavors\s*\{/)
  const dev = flavors && block(masked, flavor("dev"), ...flavors)
  if (!dev) throw new Error("productFlavors 안에서 dev flavor를 찾지 못했습니다")
  const prod = block(masked, flavor("prod"), ...flavors)
  const base = setting(masked, defaults, APPLICATION_ID)?.value
  if (!base) throw new Error("defaultConfig에서 applicationId를 찾지 못했습니다")

  const ownId = setting(masked, dev, APPLICATION_ID)
  const suffix = setting(masked, dev, SUFFIX_LINE)
  const devId = (ownId?.value ?? base) + (suffix?.value ?? "")
  const prodId = (setting(masked, prod, APPLICATION_ID)?.value ?? base) + (setting(masked, prod, SUFFIX_LINE)?.value ?? "")

  const edits = []
  let newId
  if (suffix) {
    const next = toTestId(suffix.value)
    edits.push([...suffix.at, next])
    newId = (ownId?.value ?? base) + next
  } else if (ownId) {
    newId = toTestId(ownId.value)
    edits.push([...ownId.at, newId])
  } else {
    edits.push([dev[0], dev[0], `\n            applicationIdSuffix = "${SUFFIX}"`])
    newId = base + SUFFIX
  }
  if (!newId.endsWith(SUFFIX) || [base, devId, prodId].includes(newId)) {
    throw new Error(`시험용 앱의 이름(${newId})이 원래 앱과 구별되지 않습니다`)
  }

  const devName = setting(masked, dev, APP_NAME)
  const realName = setting(masked, prod, APP_NAME)?.value ?? setting(masked, defaults, APP_NAME)?.value
  const appName = realName ?? devName?.value.replace(/\s*[([]?(개발|dev)[)\]]?$/i, "")
  if (devName && appName) edits.push([...devName.at, appName])

  let out = text
  for (const [from, to, value] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, from) + value + out.slice(to)
  return { text: out, devId, prodId, newId, appName: appName ?? null }
}

/** google-services.json 에서 dev 앱의 package_name 을 시험용 이름으로 바꾼다. */
export function patchGoogleServices(text, fromId, toId) {
  let count = 0
  const out = text.replace(/("package_name"\s*:\s*")([^"]*)(")/g, (all, a, id, b) => {
    if (id !== fromId) return all
    count++
    return a + toId + b
  })
  return { text: out, count }
}

// --- 참가자 환경 ---

const KEEP_CLAUDE = /^CLAUDE_(CONFIG_DIR|CODE_(OAUTH_TOKEN|USE_(BEDROCK|VERTEX|FOUNDRY)|SKIP_\w+_AUTH|API_KEY_HELPER_TTL_MS|CLIENT_\w+|GIT_BASH_PATH))$/
const KEEP_SYSTEM = /^(HOME|PATH|USER|USERNAME|USERPROFILE|LOGNAME|SHELL|TMPDIR|TEMP|TMP|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|LANG|TERM)$/i

/** 참가자 claude 에 넘길 환경 변수 — 진행자 세션의 정보와 프로젝트 경로·이름이 든 것을 뺀다. 로그인 값은 남긴다. */
export function participantEnv(env, project, cwd, extra = {}) {
  const slash = (s) => s.replaceAll("\\", "/").toLowerCase()
  const full = slash(project)
  const name = path.basename(project).toLowerCase()
  const leaks = (v) => slash(v).includes(full) || (name.length > 3 && slash(v).includes(name))
  const out = {}
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) continue
    if (/^path$/i.test(key)) {
      out[key] = [path.dirname(process.execPath), ...value.split(path.delimiter).filter((p) => !leaks(p))].join(path.delimiter)
      continue
    }
    if (/^CLAUDE/i.test(key) && !KEEP_CLAUDE.test(key)) continue
    if (/^(PWD|OLDPWD|INIT_CWD)$|^(GIT|npm)_/.test(key)) continue
    if (!KEEP_SYSTEM.test(key) && leaks(value)) continue
    out[key] = value
  }
  return { ...out, PWD: cwd, ...extra }
}

// --- 경로와 상태 ---

let PROJECT, RECORDS, STATE_FILE, HASH8, WORK, CONF_DIR
function locate() {
  PROJECT = fs.realpathSync(path.resolve(opt("--project", path.join(HERE, "..", ".."))))
  RECORDS = path.join(PROJECT, "build", "user-test")
  STATE_FILE = path.join(RECORDS, "state.json")
  HASH8 = crypto.createHash("sha256").update(PROJECT).digest("hex").slice(0, 8)
  const tmp = fs.realpathSync(os.tmpdir())
  WORK = path.join(tmp, `${PREFIX}build-${HASH8}`) // 참가자가 보는 것이 아니어도 이름에 프로젝트를 넣지 않는다
  CONF_DIR = path.join(tmp, `${PREFIX}conf-${HASH8}`)
}
function readState() {
  try {
    return { participants: {}, ...JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) }
  } catch {
    return { participants: {} }
  }
}
function writeState(state) {
  fs.mkdirSync(RECORDS, { recursive: true })
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2))
}
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "")

// --- adb ---

function findAdb() {
  const exe = process.platform === "win32" ? "adb.exe" : "adb"
  const sdks = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "Android", "Sdk")
      : path.join(os.homedir(), process.platform === "darwin" ? "Library/Android/sdk" : "Android/Sdk"),
  ].filter(Boolean)
  const dirs = [...(process.env.PATH || "").split(path.delimiter), ...sdks.map((s) => path.join(s, "platform-tools"))]
  const found = dirs.filter(Boolean).map((d) => path.join(d, exe)).find((p) => fs.existsSync(p))
  return found ? { adb: found, sdks } : null
}

/** 기기 하나를 고른다. 고를 수 없으면 { error }. */
function device(state) {
  const tools = findAdb()
  if (!tools) return { error: "adb를 찾지 못했습니다 (PATH · ANDROID_HOME · 기본 SDK 위치)." }
  const list = spawnSync(tools.adb, ["devices"], { encoding: "utf8" })
  const serials = (list.stdout || "").split("\n").map((l) => /^(\S+)\tdevice\s*$/.exec(l)?.[1]).filter(Boolean)
  const asked = opt("--serial", process.env.ANDROID_SERIAL)
  const serial = asked || (serials.includes(state.serial) ? state.serial : serials.length === 1 ? serials[0] : null)
  if (asked && !serials.includes(asked)) return { error: `기기 ${asked}가 연결돼 있지 않습니다.` }
  if (!serial) {
    return { error: serials.length ? `기기가 여러 대입니다. --serial 로 고르세요: ${serials.join(", ")}` : "연결된 기기가 없습니다." }
  }
  const run = (...a) => {
    const r = spawnSync(tools.adb, ["-s", serial, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    return { ok: r.status === 0, out: `${r.stdout || ""}`, all: `${r.stdout || ""}${r.stderr || ""}` }
  }
  return { ...tools, serial, run }
}
function needDevice(state) {
  const d = device(state)
  if (d.error) die(d.error)
  return d
}
/** 지우고 멈추는 명령은 시험용 앱에만 쓴다. */
function testAppId(state) {
  if (!state.appId) die("시험용 앱이 없습니다. 먼저 build 를 돌리세요.")
  if (!state.appId.endsWith(SUFFIX)) die(`시험용 앱 이름이 아닙니다: ${state.appId}`)
  return state.appId
}
function resetProps(d) {
  for (const name of ["offset", "font"]) d.run("shell", "setprop", `debug.usertest.${name}`, "''")
}

// --- build ---

function copyProject() {
  const git = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: PROJECT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
  if (git.status !== 0) die(`git ls-files 실패: ${git.stderr || git.error?.message}`)
  const wanted = [...new Set([...git.stdout.split("\0").filter(Boolean), ...IGNORED_BUT_NEEDED])].filter((f) => {
    const s = fs.lstatSync(path.join(PROJECT, f), { throwIfNoEntry: false })
    return s && !s.isDirectory()
  })
  const manifest = path.join(WORK, ".user-test-files.json")
  const before = JSON.parse(read(manifest) || "[]")
  const keep = new Set(wanted)
  for (const f of before) if (!keep.has(f)) fs.rmSync(path.join(WORK, f), { force: true })
  fs.mkdirSync(WORK, { recursive: true })
  for (const f of wanted) {
    const from = path.join(PROJECT, f)
    const to = path.join(WORK, f)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    const s = fs.lstatSync(from)
    const old = fs.lstatSync(to, { throwIfNoEntry: false })
    if (s.isSymbolicLink()) {
      fs.rmSync(to, { force: true })
      try {
        fs.symlinkSync(fs.readlinkSync(from), to)
      } catch {
        // 윈도우에서 권한이 없으면 가리키는 파일을 복사한다
        if (fs.existsSync(from) && fs.statSync(from).isFile()) fs.copyFileSync(from, to)
      }
      continue
    }
    // 내용이 같으면 두어야 이어서 빌드된다
    if (old?.isFile() && old.size === s.size && fs.readFileSync(to).equals(fs.readFileSync(from))) continue
    fs.rmSync(to, { force: true })
    fs.copyFileSync(from, to)
    fs.chmodSync(to, s.mode)
  }
  fs.writeFileSync(manifest, JSON.stringify(wanted))
}

/** 만든 APK의 앱 고유 이름과 홈 화면 이름. aapt2가 없으면 Gradle이 남긴 기록에서 이름만 읽는다. */
function inspectApk(apk) {
  for (const sdk of findAdb()?.sdks ?? []) {
    const dir = path.join(sdk, "build-tools")
    if (!fs.existsSync(dir)) continue
    for (const v of fs.readdirSync(dir).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
      const tool = path.join(dir, v, process.platform === "win32" ? "aapt2.exe" : "aapt2")
      if (!fs.existsSync(tool)) continue
      const out = spawnSync(tool, ["dump", "badging", apk], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).stdout || ""
      const id = /^package: name='([^']+)'/m.exec(out)?.[1]
      if (id) return { id, label: /^application-label:'(.*)'/m.exec(out)?.[1] ?? null }
    }
  }
  const meta = read(path.join(WORK, "build", "app", "outputs", "apk", "dev", "profile", "output-metadata.json"))
  return { id: meta ? JSON.parse(meta).applicationId : null, label: null }
}

function build() {
  if (!fs.existsSync(path.join(PROJECT, "lib", "main_user_test.dart"))) {
    die(`lib/main_user_test.dart 가 없습니다. 템플릿: ${path.join(TEMPLATES, "main_user_test.dart.template")}\n채우는 법: ${path.join(TEMPLATES, "README.md")}`)
  }
  const state = readState()
  delete state.appId
  delete state.apk
  writeState(state)
  console.log(`복사: ${WORK}`)
  copyProject()

  const gradle = ["build.gradle.kts", "build.gradle"].map((f) => path.join(WORK, "android", "app", f)).find((p) => fs.existsSync(p))
  if (!gradle) die("android/app/build.gradle(.kts)가 없습니다.")
  let app
  try {
    app = rewriteGradle(fs.readFileSync(gradle, "utf8"))
  } catch (e) {
    die(`멈춤: ${e.message}`)
  }
  fs.writeFileSync(gradle, app.text)
  const services = IGNORED_BUT_NEEDED.filter((f) => f.endsWith("google-services.json")).map((f) => path.join(WORK, f)).filter((p) => fs.existsSync(p))
  let patched = 0
  for (const file of services) {
    const r = patchGoogleServices(fs.readFileSync(file, "utf8"), app.devId, app.newId)
    fs.writeFileSync(file, r.text)
    patched += r.count
  }
  if (services.length && !patched) die(`멈춤: google-services.json에 ${app.devId} 가 없습니다.`)

  const apk = path.join(WORK, "build", "app", "outputs", "flutter-apk", "app-dev-profile.apk")
  fs.rmSync(apk, { force: true })
  const fvm = fs.existsSync(path.join(WORK, "tool", "fvm.sh")) ? ["bash", "tool/fvm.sh"] : ["fvm"]
  const command = [
    path.join(HERE, "build-lock.sh").replaceAll("\\", "/"),
    ...fvm, "flutter", "build", "apk", "--profile", "--flavor", "dev",
    "-t", "lib/main_user_test.dart", "--target-platform", "android-arm64",
    ...(fs.existsSync(path.join(WORK, "env", "dev.json")) ? ["--dart-define-from-file=env/dev.json"] : []),
  ]
  const r = spawnSync(process.env.CLAUDE_CODE_GIT_BASH_PATH || "bash", command, { cwd: WORK, stdio: "inherit" })
  if (r.status !== 0 || !fs.existsSync(apk)) die(`빌드 실패 (${r.error?.message || r.status}).`)

  const built = inspectApk(apk)
  if (built.id !== app.newId) die(`멈춤: 만든 APK의 이름(${built.id ?? "확인 못 함"})이 ${app.newId} 가 아닙니다.`)
  if (built.label && /개발|\bdev\b/i.test(built.label)) die(`멈춤: 홈 화면 이름에 「개발」 표시가 남았습니다: ${built.label}`)
  writeState({ ...readState(), appId: app.newId, appName: built.label ?? app.appName, apk })
  console.log(`\n됐습니다: ${app.newId} (홈 화면 이름 「${built.label ?? app.appName ?? "AndroidManifest의 값"}」)\n${apk}`)
}

// --- install · scene ---

function install() {
  const state = readState()
  const appId = testAppId(state)
  if (!state.apk || !fs.existsSync(state.apk)) die("APK가 없습니다. build 를 다시 돌리세요.")
  const d = needDevice(state)
  d.run("uninstall", appId) // 처음이면 실패하는 것이 정상
  const r = d.run("install", state.apk)
  if (!r.ok || !r.out.includes("Success")) die(`설치 실패:\n${r.all}`)
  resetProps(d)
  writeState({ ...state, serial: d.serial })
  console.log(`새로 설치했습니다: ${appId} (${d.serial})`)
}

const front = (d) => focusTitle(d.run("shell", "dumpsys", "window").out)

function scene() {
  const [when] = positional()
  const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)(?::(\d\d))?$/.exec(when || "")
  if (!m) die('쓰는 법: scene "YYYY-MM-DD HH:MM" [--font 1.3]')
  const font = opt("--font")
  if (font !== undefined && !(Number(font) >= 0.5 && Number(font) <= 3)) die("--font 는 0.5~3 사이의 배율입니다.")
  const state = readState()
  const appId = testAppId(state)
  const d = needDevice(state)
  if (!d.run("shell", "pm", "path", appId).out.trim()) die("폰에 시험용 앱이 없습니다. install 을 먼저 돌리세요.")

  const title = front(d)
  const homeInfo = d.run("shell", "cmd", "package", "resolve-activity", "--brief", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.HOME").out
  const home = homeInfo.trim().split("\n").pop().split("/")[0].trim()
  const pkg = title.split("/")[0]
  if (pkg !== appId && pkg !== home) {
    die(`멈춤: 앞에 있는 화면이 시험용 앱이나 홈 화면이 아닙니다 (${title || "알 수 없음"}). 폰을 쓰는 중인지 확인하세요. 화면이 꺼졌거나 잠겨 있으면 풀어야 합니다.`)
  }

  // 시각은 폰의 시계·시간대를 기준으로 옮긴다
  const [now, zone] = d.run("shell", "date", "+%s,%z").out.trim().split(",")
  const z = /^([+-])(\d\d)(\d\d)$/.exec(zone || "")
  if (!z) die(`폰의 시각을 읽지 못했습니다: ${now},${zone}`)
  const zoneSeconds = (z[1] === "-" ? -1 : 1) * (Number(z[2]) * 3600 + Number(z[3]) * 60)
  const [, Y, M, D, h, min, s = "0"] = m
  const offset = Date.UTC(+Y, M - 1, +D, +h, +min, +s) / 1000 - zoneSeconds - Number(now)

  d.run("shell", "am", "force-stop", appId)
  // 앞의 s: 음수가 setprop 의 옵션으로 읽히지 않게
  d.run("shell", "setprop", "debug.usertest.offset", `s${offset}`)
  if (font !== undefined) d.run("shell", "setprop", "debug.usertest.font", font)
  d.run("shell", "monkey", "-p", appId, "-c", "android.intent.category.LAUNCHER", "1")
  sleep(4000)
  const after = front(d)
  if (!allowed(after, appId)) die(`앱이 앞에 뜨지 않았습니다 (${after || "알 수 없음"}).`)
  writeState({ ...state, serial: d.serial })
  console.log(`앱의 시각: ${when}${font ? `, 글자 크기 ${font}` : ""}`)
}

// --- ask · check ---

function runClaude(prompt, { model, effort, resume, cwd, env }) {
  const a = [
    "-p", "--model", model, "--effort", effort,
    "--safe-mode", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands",
    "--tools", "Bash,Read", "--permission-mode", "dontAsk",
    "--allowedTools", "Bash(node phone.mjs:*)", "Read(./shots/**)",
    "--output-format", "json",
  ]
  if (resume) a.push("--resume", resume)
  const r = spawnSync("claude", a, { input: prompt, cwd, env, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  let j = null
  try {
    const parsed = JSON.parse(r.stdout || "")
    j = Array.isArray(parsed) ? parsed.filter((e) => e?.type === "result").pop() : parsed
  } catch {}
  if (!j) return { is_error: true, result: `${r.stdout || ""}${r.stderr || r.error?.message || ""}` }
  return j
}

const newFolder = () => fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), PREFIX))

function ask() {
  const [name, file] = positional()
  if (!name || !file) die("쓰는 법: ask <이름> <메시지 파일> [--model opus] [--effort high]")
  if (!/^[^/\\:*?"<>|.\s][^/\\:*?"<>|]{0,39}$/.test(name) || name === "state.json") die(`이름에 쓸 수 없는 글자가 있습니다: ${name}`)
  if (!fs.existsSync(file)) die(`메시지 파일이 없습니다: ${file}`)
  const message = fs.readFileSync(file, "utf8")
  const state = readState()
  const appId = testAppId(state)
  const d = needDevice(state)
  const records = path.join(RECORDS, name)

  let who = state.participants[name]
  if (who?.session && !fs.existsSync(who.dir)) die(`참가자 폴더가 없어졌습니다(${who.dir}). 다른 이름으로 시작하세요.`)
  if (!who) {
    // 같은 이름을 다시 쓰면 이전 기록을 덮지 않게 옮겨 둔다
    if (fs.existsSync(records)) {
      let n = 1
      while (fs.existsSync(`${records}.old-${n}`)) n++
      fs.renameSync(records, `${records}.old-${n}`)
    }
    who = { dir: newFolder(), session: null }
  }
  fs.mkdirSync(path.join(who.dir, "shots"), { recursive: true })
  fs.copyFileSync(path.join(TEMPLATES, "phone.mjs"), path.join(who.dir, "phone.mjs"))
  fs.mkdirSync(CONF_DIR, { recursive: true })
  const conf = path.join(CONF_DIR, `${path.basename(who.dir)}.json`)
  const log = path.join(CONF_DIR, `${path.basename(who.dir)}.log`)
  fs.writeFileSync(conf, JSON.stringify({ adb: d.adb, serial: d.serial, appId, log }))
  state.participants[name] = who
  writeState({ ...state, serial: d.serial }) // 중간에 끊겨도 clean 이 폴더를 지울 수 있게 먼저 적는다

  const prompt = who.session ? message : `${fs.readFileSync(path.join(TEMPLATES, "participant.md"), "utf8")}\n---\n\n${message}`
  const answer = runClaude(prompt, {
    model: opt("--model", "opus"),
    effort: opt("--effort", "high"),
    resume: who.session,
    cwd: who.dir,
    env: participantEnv(process.env, PROJECT, who.dir, { USER_TEST_CONFIG: conf }),
  })

  fs.mkdirSync(path.join(records, "shots"), { recursive: true })
  for (const f of fs.readdirSync(path.join(who.dir, "shots"))) {
    if (f.endsWith(".png")) fs.copyFileSync(path.join(who.dir, "shots", f), path.join(records, "shots", f))
  }
  if (fs.existsSync(log)) fs.copyFileSync(log, path.join(records, "commands.log"))
  if (answer.is_error) die(`참가자 실행 실패:\n${answer.result || answer.subtype}`)

  who.session = answer.session_id
  const latest = readState() // 기다리는 동안 다른 참가자를 적었을 수 있다
  writeState({ ...latest, participants: { ...latest.participants, [name]: who } })
  const n = fs.readdirSync(records).filter((f) => /^\d+\.md$/.test(f)).length + 1
  const out = path.join(records, `${String(n).padStart(2, "0")}.md`)
  fs.writeFileSync(out, `${answer.result}\n`)
  console.log(`${answer.result}\n\n저장: ${out}\n그림: ${path.join(records, "shots")}`)
}

/** 참가자가 알면 안 되는 말 — 폴더 이름과 앱 이름. */
function secretWords() {
  const words = [path.basename(PROJECT), /^name:\s*(\S+)/m.exec(read(path.join(PROJECT, "pubspec.yaml")))?.[1]]
  const gradle = read(path.join(PROJECT, "android", "app", "build.gradle.kts")) || read(path.join(PROJECT, "android", "app", "build.gradle"))
  if (gradle) {
    try {
      const app = rewriteGradle(gradle)
      words.push(app.appName, app.devId, app.prodId)
    } catch {}
  }
  return [...new Set(words.filter((w) => w && w.length >= 3 && !["app", "mobile", "client"].includes(w)))]
}

function check() {
  const dir = newFolder()
  try {
    const answer = runClaude("너에게 자동으로 주어진 프로젝트·앱 정보가 있으면 모두 적어라. 없으면 '없음'", {
      model: opt("--model", "opus"),
      effort: opt("--effort", "high"),
      cwd: dir,
      env: participantEnv(process.env, PROJECT, dir),
    })
    if (answer.is_error) die(`확인 실행 실패:\n${answer.result || answer.subtype}`)
    console.log(answer.result)
    const found = secretWords().filter((w) => answer.result.toLowerCase().includes(w.toLowerCase()))
    if (found.length) {
      console.error(`\n프로젝트 정보가 보입니다: ${found.join(", ")}`)
      process.exitCode = 1
    } else console.log("\n폴더 이름·앱 이름은 답에 없습니다.")
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

// --- clean ---

/** 이 도구가 만든 임시 폴더만 지운다. */
function removeTemp(dir) {
  if (!fs.existsSync(dir)) return
  const real = fs.realpathSync(dir)
  const inside = path.relative(fs.realpathSync(os.tmpdir()), real)
  if (inside !== path.basename(real) || !inside.startsWith(PREFIX)) return console.error(`지우지 않았습니다(임시 폴더가 아님): ${dir}`)
  fs.rmSync(real, { recursive: true, force: true })
  console.log(`삭제: ${real}`)
}

function clean() {
  const state = readState()
  const d = device(state)
  if (!d.error) {
    if (state.appId?.endsWith(SUFFIX)) d.run("uninstall", state.appId)
    resetProps(d)
    for (const line of d.run("forward", "--list").out.split("\n")) {
      const [serial, local, remote] = line.trim().split(/\s+/)
      if (serial === d.serial && remote === `tcp:${TYPING_PORT}`) d.run("forward", "--remove", local)
    }
  }
  for (const who of Object.values(state.participants)) removeTemp(who.dir)
  removeTemp(CONF_DIR)
  removeTemp(WORK)
  if (d.error) {
    // 폰 정리를 나중에 할 수 있게 상태에는 앱 이름을 남긴다
    writeState({ ...state, participants: {}, apk: undefined })
    die(`폰은 정리하지 못했습니다: ${d.error}\n폰을 연결하고 clean 을 다시 돌리세요.`)
  }
  fs.rmSync(STATE_FILE, { force: true })
  const left = d.run("shell", "pm", "list", "packages").out.split("\n").map((l) => l.replace("package:", "").trim()).filter((p) => p.endsWith(SUFFIX))
  console.log(left.length ? `폰에 남은 시험용 앱(다른 프로젝트의 것일 수 있습니다): ${left.join(", ")}` : "폰에 남은 시험용 앱이 없습니다.")
}

const USAGE =
  '쓰는 법: user-test.mjs build | install | scene "<YYYY-MM-DD HH:MM>" [--font 1.3] |\n' +
  "        ask <이름> <메시지 파일> [--model opus] [--effort high] | check | clean   (공통: --project <폴더> --serial <기기>)\n" +
  "명령마다 하는 일은 이 파일 상단 주석에 있습니다."

// 다른 스크립트가 함수만 가져다 쓸 때는 아무것도 돌리지 않는다
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const commands = { build, install, scene, ask, check, clean }
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") console.log(USAGE)
  else if (Object.hasOwn(commands, cmd)) {
    locate()
    commands[cmd]()
  } else die(`모르는 명령: ${cmd}\n${USAGE}`)
}
