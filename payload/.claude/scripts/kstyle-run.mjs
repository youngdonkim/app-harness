#!/usr/bin/env node
// kstyle-run.mjs — idea-to-mvp 2단계(K-스타일 목업 — 모바일 웹 시안 HTML, 폭 375)를 준비·해제하고, 결과를 기록 위치로 가져온다.
// Node 18 이상, 의존 없음. 화면은 HTML로 그리고, Flutter로 옮기는 일은 3단계가 한다.
//
// K-스타일 플러그인(.claude/vendor/k-style-ui-ux/ — 고치지 않는다)을 이 컴퓨터의 이 프로젝트에만(로컬 범위, .claude/settings.local.json) 등록한다.
// K-스타일은 프로젝트 루트의 out/ 에 쓰고(작업 위치, git에서 뺌), import 가 그것을 mvp/kstyle/out/ 으로 동결해 둔다(기록 위치).
// 설계: 웹 하네스(website-harness) docs/kstyle-in-session-design.md에서 가져왔고, 앱 버전 결정은 app-harness docs/harness-plan-kstyle-flutter.md.
//
// 명령 (프로젝트 최상위에서; --project <폴더>로 다른 프로젝트를 가리킬 수 있음):
//   setup [--no-register]
//       .gitignore 세 줄(/out/ · /.claude/settings.local.json · /.claude/vendor/.claude-plugin/) · 마켓플레이스 등록 파일
//       (.claude/vendor/.claude-plugin/marketplace.json, 이름 kstyle-<폴더 이름>-<절대 경로 해시 8자>) · 플러그인 로컬 범위 등록 ·
//       이미 된 것은 건너뛴다(몇 번 불러도 같은 결과). --no-register 는 등록을 빼고(자동 테스트용) 나머지만 한다.
//   teardown
//       플러그인 해제(uninstall --scope local) + 마켓플레이스 해제. 「2단계 끝:」을 적을 때 부른다. 이미 해제됐으면 건너뛴다.
//       로그인 버튼 검사(login-check)나 kstyle-rules.mjs check --gate(시안·코멘트·기획서가 맞는지)·gaps-check --drawn(빠진 화면이 없는지)이
//       걸리면 해제하지 않고 멈춘다(--force 로만 넘김).
//       이 검사가 생기기 전에 이미 3단계로 넘어간 프로젝트(pubspec.yaml 이나 ROUTES.md 가 있고 review.json 이 없음)는 결과를 알리기만 한다.
//   reset
//       루트 out/ 을 지운다(사람이 처음부터 다시 그리자고 할 때만).
//   import [--same] [--also <id,…>]
//       루트 out/ 을 mvp/kstyle/out/ 으로 복사(교체)한다. .cands/ .shots/ __pycache__ 는 뺀다. 지문(mvp/kstyle/out.sha256)과
//       mvp/kstyle/run-log.md 한 줄을 남긴다. out/screens.json 이 없으면 거부한다. stage 가 go 면 2-1 결과, max 면 2-2 결과라고 알리고, 둘 다 아니면 경고한다.
//       끝에 kstyle-rules.mjs check 의 종류별 개수를 보인다(stage 가 max 면 gaps-check --drawn 의 개수도). 알림일 뿐 — 걸린 것이 있어도 import 는 성공.
//       out/ 을 지우기 전에 이전 화면과 비교해 mvp/kstyle/flow/ 에 고치기 전 모습을 쌓고(실패하면 지우지 않고 멈춤), 끝에 시안 페이지를 만든다(kstyle-flow.mjs).
//       --same 은 사람에게 보이기 전 AI가 다듬은 것 — 새 수정안으로 세지 않고 마지막 버전을 바꾼다(새 화면·없어진 화면은 그대로 기록).
//       --also 는 화면(HTML·사진)이 그대로여도 수정안으로 남길 화면 — 공통 CSS·JS만 바뀌었을 때 쓴다.
//   verify
//       mvp/kstyle/out/ 이 import 때 적어 둔 지문과 같은지 본다. 바뀌었으면 바뀐·더해진·사라진 파일을 보이고 1로 끝난다.
//   login-check [--app]
//       mvp/kstyle/out/ 의 카카오·구글 로그인 버튼이 공식 안내대로인지 본다(클래스·로고 파일·문구·색, 로고가 공식 파일에서 나온 것인지).
//       다르면 무엇이 다른지 보이고 1로 끝난다. import 는 같은 검사를 알림으로만 하고, teardown 은 다르면 멈춘다(--force 로만 넘김).
//       --app 은 옮긴 앱 코드(lib/)가 KsLoginButton 을 쓰는지까지 본다(3단계 검사). 규정: idea-to-mvp references/login-buttons.md
//   headless [--isolated] [--model <모델>] [--sim-model <모델>] [--max-cost <달러>]
//       사람 없이 go → max 를 구동한다 — 사람이 「묻지 말고 진행」을 맡긴 자율 진행(2-kstyle.md)와 자동 테스트 전용. claude -p --plugin-dir 로
//       돌리고 [[ASK]]는 가상 사용자(vendor/sim_user.md)가 답한 뒤 import 까지 한다. 등록하지 않는다. 12~21분쯤 걸린다.
//       --isolated 가 없으면 프로젝트 루트에서 돌며 먼저 루트 out/ 을 지운다(reset) — 사람이 그리던 시안이 있으면 사라진다.
//       --model 기본값은 환경변수 KSTYLE_MODEL, 없으면 claude-opus-5-5. --sim-model(가상 사용자) 기본값은 KSTYLE_SIM_MODEL, 없으면 claude-sonnet-5-5.
//       --max-cost 는 이번 구동의 비용 상한(달러) — 매 턴 뒤 쓴 비용이 넘으면 멈추고 끝 상태를 cost_cap 으로 남긴다.
//   --isolated (import·headless) — 프로젝트 밖 격리 폴더(~/.cache/harness-kstyle/<폴더>-<해시>/work/, 환경변수
//       HARNESS_KSTYLE_HOME 이 바탕 폴더를 바꿈)에 기획서 사본(prd.md)만 두고 돌리고 거기서 가져온다. 프로젝트 규칙이 K-스타일 판단에
//       섞이지 않고 루트 out/ 을 건드리지 않는다 — 자율 진행의 기본. 격리 폴더는 구동마다 새로 만든다.
//   --help · -h · 인자 없음 — 쓰는 법을 보인다.
import { spawnSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { buildFlow, listFlow, recordFlow } from "./kstyle-flow.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const PLUGIN_NAME = "k-style-ui-ux"
const IMPORT_EXCLUDE = new Set([".cands", ".shots", "__pycache__", ".DS_Store"])
const GITIGNORE_LINES = [
  ["/out/", "2단계 K-스타일 작업 위치 — 기록은 mvp/kstyle/out/ (kstyle-run.mjs import)"],
  ["/.claude/settings.local.json", "이 컴퓨터만의 Claude Code 설정 (K-스타일 플러그인 로컬 등록)"],
  ["/.claude/vendor/.claude-plugin/", "K-스타일 마켓플레이스 등록 파일 — 프로젝트마다 kstyle-run.mjs setup이 만든다"],
]

const args = process.argv.slice(2)
const cmd = args.shift()
function opt(name, def) {
  const i = args.indexOf(name)
  return i >= 0 && args[i + 1] ? args[i + 1] : def
}
const ISOLATED = args.includes("--isolated")
const PROJECT = fs.realpathSync(path.resolve(opt("--project", path.join(HERE, "..", ".."))))
const VENDOR_ROOT = path.join(PROJECT, ".claude", "vendor")
const VENDOR = path.join(VENDOR_ROOT, PLUGIN_NAME)
const HASH8 = crypto.createHash("sha256").update(PROJECT).digest("hex").slice(0, 8) // 같은 이름의 다른 프로젝트와 안 섞이게
// 마켓플레이스 이름은 컴퓨터 전체에서 하나다 — 폴더 이름만으로는 테스트 장치의 work 폴더들이 겹친다
const FOLDER_SLUG = path.basename(PROJECT).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "project"
const MARKET = `kstyle-${FOLDER_SLUG}-${HASH8}`
const PLUGIN_ID = `${PLUGIN_NAME}@${MARKET}`
const MARKET_FILE = path.join(VENDOR_ROOT, ".claude-plugin", "marketplace.json")
const OUT = path.join(PROJECT, "out")
const KDIR = path.join(PROJECT, "mvp", "kstyle")
const INTENT = path.join(PROJECT, "mvp", "intent.md")
const GO_LINE = "/k-style-ui-ux:go mvp/intent.md가 기획서입니다"

function die(msg) {
  console.error(msg)
  process.exit(1)
}
function dirSize(dir) {
  let n = 0
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size
  }
  return n
}
function fileCount(dir) {
  let n = 0
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? fileCount(path.join(dir, e.name)) : 1
  return n
}
const mb = (b) => (b / 1024 / 1024).toFixed(1) + "MB"

// ---- claude plugin 명령 (stdin을 닫아야 경고 없이 돈다; 로컬 범위는 작업 폴더에 따라 달라지므로 늘 프로젝트에서 부른다) ----
function cli(a) {
  const r = spawnSync("claude", a, { cwd: PROJECT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  if (r.error) die(`claude 명령을 부르지 못했습니다(${r.error.code || r.error.message}) — Claude Code가 설치돼 있는지 확인하세요.`)
  return { ok: r.status === 0, out: (r.stdout || "") + (r.stderr || "") }
}
function cliJson(a) {
  const r = cli(a)
  if (!r.ok) die(`claude ${a.join(" ")} 실패:\n${r.out}`)
  try {
    return JSON.parse(r.out.slice(r.out.search(/[[{]/)))
  } catch {
    die(`claude ${a.join(" ")} 의 출력을 읽지 못했습니다:\n${r.out}`)
  }
}
function samePath(a) {
  try {
    return fs.realpathSync(a) === PROJECT
  } catch {
    return path.resolve(a) === PROJECT
  }
}
function pluginInstalled() {
  const list = cliJson(["plugin", "list", "--json"])
  const items = Array.isArray(list) ? list : list.plugins || list.installed || []
  return items.some((p) => p.id === PLUGIN_ID && p.scope === "local" && (!p.projectPath || samePath(p.projectPath)))
}
function marketKnown() {
  const list = cliJson(["plugin", "marketplace", "list", "--json"])
  const items = Array.isArray(list) ? list : list.marketplaces || []
  return items.some((m) => m.name === MARKET)
}

// ---- setup / teardown / reset ----

function ensureGitignore() {
  const gi = path.join(PROJECT, ".gitignore")
  const cur = fs.existsSync(gi) ? fs.readFileSync(gi, "utf8") : ""
  const have = new Set(cur.split("\n").map((l) => l.trim().replace(/^\//, "")))
  const add = GITIGNORE_LINES.filter(([l]) => !have.has(l.replace(/^\//, "")))
  if (!add.length) return console.log(".gitignore: 그대로 (세 줄 있음)")
  fs.writeFileSync(gi, `${cur}${cur && !cur.endsWith("\n") ? "\n" : ""}${cur ? "\n" : ""}# 2단계 K-스타일 (kstyle-run.mjs setup)\n${add.map(([l, why]) => `# ${why}\n${l}`).join("\n")}\n`)
  console.log(`.gitignore: ${add.length}줄 추가`)
}

function ensureMarketFile() {
  const want = JSON.stringify(
    {
      name: MARKET,
      owner: { name: "app-harness" },
      description: "K-스타일 UI/UX 플러그인을 이 프로젝트에만 등록하려고 kstyle-run.mjs setup이 만든 파일 — git에서 뺀다",
      plugins: [{ name: PLUGIN_NAME, source: `./${PLUGIN_NAME}` }],
    },
    null,
    2,
  ) + "\n"
  if (fs.existsSync(MARKET_FILE) && fs.readFileSync(MARKET_FILE, "utf8") === want) return console.log(`등록 파일: 그대로 (${MARKET})`)
  fs.mkdirSync(path.dirname(MARKET_FILE), { recursive: true })
  fs.writeFileSync(MARKET_FILE, want)
  console.log(`등록 파일: 생성 (${path.relative(PROJECT, MARKET_FILE)}, 이름 ${MARKET})`)
}

function register() {
  if (!marketKnown()) {
    const r = cli(["plugin", "marketplace", "add", VENDOR_ROOT, "--scope", "local"])
    if (!r.ok) die(`마켓플레이스 등록 실패:\n${r.out}`)
    console.log(`마켓플레이스: 등록 (${MARKET})`)
  } else console.log(`마켓플레이스: 그대로 (${MARKET})`)
  if (!pluginInstalled()) {
    const r = cli(["plugin", "install", PLUGIN_ID, "--scope", "local"])
    if (!r.ok) die(`플러그인 등록 실패:\n${r.out}`)
    if (!pluginInstalled()) die(`플러그인 등록 뒤에도 claude plugin list에 ${PLUGIN_ID}(local)이 보이지 않습니다:\n${r.out}`)
    console.log(`플러그인: 로컬 범위로 등록 (${PLUGIN_ID})`)
  } else console.log(`플러그인: 그대로 (${PLUGIN_ID}, local)`)
}

// intent.md 이전 문서 상단 안내문(디자인 값의 기준이 브리프라고 단계 구분 없이 적힌 문장)을 새 문서 상단 안내문(「3단계부터 …」)로 고친다.
// 지금 하네스는 브리프를 만들지 않는다 — 브리프가 남아 있는 이전 프로젝트만을 위한 함수다(옮기는 법은 idea-to-mvp SKILL.md §1.2).
// 이전 문서 상단 안내문을 본 프로젝트 안 K-스타일이 design-brief.md를 읽고 가짜 표지 가정을 따라간 사고(웹 하네스 eval 187) 때문.
// 지금 1-intent.md 템플릿(§4.1)은 처음부터 새 문서 상단 안내문이라, 이 함수는 그 전에 1단계를 마친 프로젝트에만 닿는다. 「>」로 시작하는 맨 위 20줄 안에서만, 멱등.
function fixIntentHeader() {
  if (!fs.existsSync(INTENT)) return
  const lines = fs.readFileSync(INTENT, "utf8").split("\n")
  const pre = "3단계부터 "
  const rules = [
    [/(?<!3단계부터 )(화면 문구·미감\(색·서체·모션\)·UI 패턴의 정본은 `mvp\/design-brief\.md`)/g, pre + "$1"],
    [/(?<!3단계부터 )(디자인 값\(색·서체·문구·모션\)(?:이 어긋나면|은 `identity))/g, pre + "$1"],
    [/두 문서가 어긋나면 브리프가 이깁니다/g, pre + "디자인 값(색·서체·문구·모션)이 어긋나면 브리프가 이깁니다"],
  ]
  let changed = false
  for (let i = 0; i < Math.min(lines.length, 20); i++) {
    if (!lines[i].startsWith(">") || !/design-brief|브리프가 이깁니다/.test(lines[i])) continue
    let l = lines[i]
    for (const [re, to] of rules) l = l.replace(re, to)
    if (l !== lines[i]) { lines[i] = l; changed = true }
  }
  if (changed) {
    fs.writeFileSync(INTENT, lines.join("\n"))
    console.log("intent.md 머리말: 옛 문장을 「3단계부터 …」 새 머리말로 고침")
  }
}

function setup() {
  if (!fs.existsSync(VENDOR)) die(`K-스타일 플러그인이 없습니다: ${VENDOR}`)
  ensureGitignore()
  ensureMarketFile()
  fixIntentHeader()
  if (args.includes("--no-register")) console.log("플러그인 등록: 건너뜀 (--no-register)")
  else register()
  // 이 출력은 메인이 읽는다 — 사람에게 명령을 치라고 전하지 않는다(2-kstyle.md §2.2)
  console.log(
    fs.existsSync(INTENT)
      ? "준비 끝 — 무엇을 하는지 사람에게 알린 뒤 메인이 2-1(go)을 직접 부른다. 기획서는 mvp/intent.md 하나다 (2-kstyle.md §2.2)"
      : "준비 끝 — 1단계(mvp/intent.md)가 아직 없다. 1단계를 마친 뒤 메인이 2-1(go)을 직접 부른다 (2-kstyle.md §2.2)",
  )
}

// ---- 로그인 버튼 — 카카오·구글 공식 안내 (references/login-buttons.md) ----
const LOGIN = {
  kakao: {
    who: /카카오|kakao/i, logo: "kakao-symbol.svg", name: "카카오", css: "#FEE500",
    label: /^(카카오 로그인|Login with Kakao)$/, labels: "「카카오 로그인」", widget: "KsLoginButton.kakao",
  },
  google: {
    who: /구글|google/i, logo: "google-g.png", name: "구글", css: "#747775",
    label: /^(Google 계정으로 (로그인|가입|계속하기)|(Sign in|Sign up|Continue) with Google)$/,
    labels: "「Google 계정으로 로그인」(가입·계속하기)", widget: "KsLoginButton.google",
  },
}
const LOGIN_DO = /로그인|가입|계속|시작|login|log in|sign|continue/i
const LOGIN_NOT = /로그아웃|해제|끊기|탈퇴|약관|방침|logout|log out|sign out|disconnect/i

// 화면 HTML에서 로그인 버튼을 찾아 공식 안내와 다른 점을 모은다. 반환하는 값: { used: 쓰는 회사, bad: 다른 점, note: 알릴 것 }
function loginProblems(dir) {
  const used = new Set()
  const bad = []
  const note = []
  const sdir = path.join(dir, "screens")
  if (!fs.existsSync(sdir)) return { used, bad, note }
  for (const f of fs.readdirSync(sdir).filter((x) => x.endsWith(".html")).sort()) {
    const html = fs.readFileSync(path.join(sdir, f), "utf8").replace(/<!--[\s\S]*?-->/g, "")
    const full = new Map()
    for (const m of html.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const attr = (n) => (m[2].match(new RegExp(`\\b${n}="([^"]*)"`, "i")) || [])[1] || ""
      const text = m[3].replace(/<svg[\s\S]*?<\/svg>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
      const cls = attr("class").split(/\s+/)
      const said = text || attr("aria-label")
      const marked = cls.includes("btn") && (cls.includes("kakao") || cls.includes("google"))
      if (!marked && (said.length > 30 || !LOGIN_DO.test(said) || LOGIN_NOT.test(said))) continue
      if (/네이버|naver|애플|apple/i.test(said)) note.push(`${f}: 「${said}」 — 이 회사의 공식 버튼 안내를 먼저 찾아 그대로 만듭니다`)
      for (const [key, L] of Object.entries(LOGIN)) {
        if (!(L.who.test(said) || cls.includes(key))) continue
        used.add(key)
        full.set(key, cls.includes("full"))
        const wrong = []
        if (!cls.includes("btn") || !cls.includes(key)) wrong.push(`class="btn ${key}"가 아님`)
        if (!m[3].includes(`src="../assets/brand/${L.logo}"`)) wrong.push(`공식 로고(assets/brand/${L.logo})가 없음`)
        if (!L.label.test(text)) wrong.push(`문구는 ${L.labels}으로 써야 함`)
        if (wrong.length) bad.push(`${f}: 「${said}」 — ${wrong.join(" · ")}`)
      }
    }
    if (full.size === 2 && full.get("kakao") !== full.get("google")) bad.push(`${f}: 두 로그인 버튼의 크기가 다름(둘 다 full이거나 둘 다 아니어야 함)`)
  }
  if (used.size) {
    const cssFile = path.join(dir, "components.css")
    const css = fs.existsSync(cssFile) ? fs.readFileSync(cssFile, "utf8") : ""
    let src = {}
    try { src = JSON.parse(fs.readFileSync(path.join(dir, "assets", "brand", "source.json"), "utf8")) } catch { /* 아래에서 알린다 */ }
    for (const key of used) {
      const L = LOGIN[key]
      const rule = (css.match(new RegExp(`\\.btn\\.${key} \\{[^}]*\\}`)) || [])[0] || ""
      if (!rule.toUpperCase().includes(L.css)) bad.push(`components.css: .btn.${key}에 공식 색(${L.css})이 없음`)
      const file = path.join(dir, "assets", "brand", L.logo)
      if (!fs.existsSync(file)) bad.push(`assets/brand/${L.logo}: 파일이 없음`)
      else if (src[L.logo]?.sha256 !== crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"))
        bad.push(`assets/brand/${L.logo}: ${L.name} 공식 파일에서 꺼낸 로고인지 알 수 없음(source.json과 다름)`)
    }
  }
  return { used, bad, note }
}

const LOGIN_FIX = "고치는 법: idea-to-mvp references/login-buttons.md — login-buttons.py setup out 뒤 버튼을 바꾸고 다시 import"

function loginCheck() {
  const dir = path.join(KDIR, "out")
  if (!fs.existsSync(path.join(dir, "screens"))) die("mvp/kstyle/out/ 이 없습니다 — import를 먼저 돌리세요.")
  const { used, bad, note } = loginProblems(dir)
  note.forEach((x) => console.log(`알림: ${x}`))
  if (args.includes("--app")) {
    const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : []
    const code = walk(path.join(PROJECT, "lib")).filter((x) => x.endsWith(".dart") && !x.endsWith("ks_login_button.dart")).map((x) => fs.readFileSync(x, "utf8")).join("\n")
    for (const key of used) if (!code.includes(`${LOGIN[key].widget}(`)) bad.push(`lib/: ${LOGIN[key].name} 로그인 버튼이 ${LOGIN[key].widget}가 아님`)
  }
  if (bad.length) {
    console.error("로그인 버튼이 공식 안내와 다릅니다")
    bad.forEach((x) => console.error(`  ${x}`))
    console.error(LOGIN_FIX)
    process.exit(1)
  }
  console.log(used.size ? `로그인 버튼: 공식 안내대로입니다 (${[...used].map((k) => LOGIN[k].name).join("·")})` : "로그인 버튼: 카카오·구글 로그인이 없는 화면입니다")
}

// ---- 시안·코멘트·기획서 맞춤 — kstyle-rules.mjs ----
const RULES_SCRIPT = path.join(HERE, "kstyle-rules.mjs")
const runRules = (...a) => spawnSync(process.execPath, [RULES_SCRIPT, ...a, "--project", PROJECT], { encoding: "utf8" })

// import 끝의 알림 — 검사를 못 돌려도 import 는 성공한다
function showRuleCounts() {
  const r = fs.existsSync(RULES_SCRIPT) ? runRules("check", "--counts") : null
  if (!r || r.status !== 0) return console.log("알림: 시안·코멘트·기획서 맞춤 검사(kstyle-rules.mjs)를 돌리지 못했습니다" + (r?.stderr ? `\n${r.stderr.trim()}` : ""))
  console.log(`시안·코멘트·기획서 맞춤 — 걸린 것 (목록: node .claude/scripts/kstyle-rules.mjs check)\n${r.stdout.trimEnd()}`)
  let stage = ""
  try {
    stage = JSON.parse(fs.readFileSync(path.join(KDIR, "out", "screens.json"), "utf8")).stage
  } catch {
    return
  }
  if (stage !== "max") return
  const g = runRules("gaps-check", "--drawn", "--counts")
  if (g.status === 0) console.log(g.stdout.trimEnd())
  else console.log(`알림: 빠진 화면 검사(kstyle-rules.mjs gaps-check)를 돌리지 못했습니다${g.stderr ? `\n${g.stderr.trim()}` : ""}`)
}

// 2단계를 끝내기 전의 문 — 걸리면 멈춘다
function rulesGate() {
  if (!fs.existsSync(path.join(KDIR, "out", "screens.json"))) return // 가져온 시안이 없으면 검사할 것이 없다
  // 이 검사가 생기기 전에 이미 3단계로 넘어간 프로젝트만 알리기로 끝낸다. 「2단계 끝:」은 teardown 직전에 적어서 구분에 못 쓴다
  const passed = ["pubspec.yaml", "mvp/kstyle/ROUTES.md"].some((f) => fs.existsSync(path.join(PROJECT, f)))
  if (passed && !fs.existsSync(path.join(KDIR, "review.json"))) {
    console.log("알림: 확인 기록(mvp/kstyle/review.json) 없이 끝낸 프로젝트라 시안·코멘트·기획서 맞춤 검사는 알리기만 합니다")
    return showRuleCounts()
  }
  const gates = [
    [["check", "--gate"], "맞춤 검사", "시안·코멘트·기획서가 어긋나", "check --all"],
    [["gaps-check", "--drawn"], "빠진 화면 검사", "빠진 화면 검사에 걸려", "gaps-check --drawn --all"],
  ]
  for (const [cmdArgs, name, why, list] of gates) {
    const r = runRules(...cmdArgs)
    if (r.status === 0) continue
    const out = `${r.stdout || ""}${r.stderr || ""}`.trim()
    if (args.includes("--force")) console.warn(`경고: ${name}에 걸렸지만 --force 로 넘어갑니다\n${out}`)
    else die(`${out}\n\n${why} 2단계를 끝내지 않습니다 — 목록: node .claude/scripts/kstyle-rules.mjs ${list}`)
  }
}

function teardown() {
  const login = loginProblems(path.join(KDIR, "out")).bad
  if (login.length && !args.includes("--force"))
    die(`로그인 버튼이 카카오·구글 공식 안내와 달라 2단계를 끝내지 않습니다\n  ${login.join("\n  ")}\n${LOGIN_FIX}`)
  rulesGate()
  if (pluginInstalled()) {
    const r = cli(["plugin", "uninstall", PLUGIN_ID, "--scope", "local"])
    if (!r.ok) die(`플러그인 해제 실패:\n${r.out}`)
    console.log(`플러그인: 해제 (${PLUGIN_ID})`)
  } else console.log("플러그인: 이미 해제됨")
  if (marketKnown()) {
    const r = cli(["plugin", "marketplace", "remove", MARKET])
    if (!r.ok) die(`마켓플레이스 해제 실패:\n${r.out}`)
    console.log(`마켓플레이스: 해제 (${MARKET})`)
  } else console.log("마켓플레이스: 이미 해제됨")
  // 해제해도 설치 복사본은 남는다 — 이 프로젝트 이름의 것만 지운다(세션은 vendor 폴더를 바로 읽어 이 복사본을 쓰지 않는다)
  const cache = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "plugins", "cache", MARKET)
  if (fs.existsSync(cache)) {
    fs.rmSync(cache, { recursive: true, force: true })
    console.log(`설치 복사본: 삭제 (${cache})`)
  }
}

function reset() {
  if (!fs.existsSync(OUT)) return console.log("루트 out/ 이 없습니다 — 지울 것 없음")
  fs.rmSync(OUT, { recursive: true, force: true })
  console.log(`삭제: ${OUT} (mvp/kstyle/out/ 기록은 그대로)`)
}

// ---- import / verify ----

function copyOut(src, dst) {
  fs.mkdirSync(dst, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (IMPORT_EXCLUDE.has(e.name)) continue
    const s = path.join(src, e.name)
    const d = path.join(dst, e.name)
    if (e.isDirectory()) copyOut(s, d)
    else fs.copyFileSync(s, d)
  }
}

const HASHFILE = path.join(KDIR, "out.sha256")
function listFiles(dir, rel = "") {
  let r = []
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    if (IMPORT_EXCLUDE.has(e.name)) continue // import가 안 가져오는 이름은 지문에서도 뺀다(.DS_Store 등)
    const q = rel ? rel + "/" + e.name : e.name
    if (e.isDirectory()) r = r.concat(listFiles(dir, q))
    else r.push(q)
  }
  return r
}
function hashMap(dir) {
  const m = new Map()
  for (const f of listFiles(dir).sort()) m.set(f, crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex"))
  return m
}
function hashLines(dir) {
  return [...hashMap(dir)].map(([f, h]) => `${h}  ${f}`)
}

function verify() {
  const dst = path.join(KDIR, "out")
  if (!fs.existsSync(HASHFILE) || !fs.existsSync(dst)) die("지문(mvp/kstyle/out.sha256) 또는 out/ 이 없습니다 — import를 먼저 돌리세요.")
  const old = new Map(fs.readFileSync(HASHFILE, "utf8").split("\n").filter(Boolean).map((l) => {
    const i = l.indexOf("  ")
    return [l.slice(i + 2), l.slice(0, i)]
  }))
  const now = hashMap(dst)
  const changed = [...now].filter(([f, h]) => old.has(f) && old.get(f) !== h).map(([f]) => f)
  const added = [...now.keys()].filter((f) => !old.has(f))
  const removed = [...old.keys()].filter((f) => !now.has(f))
  if (!changed.length && !added.length && !removed.length) return console.log(`2단계 결과 그대로입니다 (파일 ${now.size}개)`)
  console.error("2단계 결과가 바뀌었습니다 — 2단계 HTML은 고치지 않습니다. 사람에게 알리고 kstyle-run.mjs import로 되살립니다. 화면을 고칠 일이면 앱 코드에서 고칩니다")
  for (const [t, a] of [["바뀜", changed], ["더해짐", added], ["사라짐", removed]]) for (const f of a) console.error(`  ${t}: ${f}`)
  process.exit(1)
}

function importOut(src, extra = "") {
  const sj = path.join(src, "screens.json")
  if (!fs.existsSync(sj)) die(`거부: ${sj} 가 없습니다 — K-스타일 go가 아직 끝나지 않았습니다.`)
  let screens = 0
  let stage = "?"
  try {
    const j = JSON.parse(fs.readFileSync(sj, "utf8"))
    screens = Array.isArray(j) ? j.length : Array.isArray(j.screens) ? j.screens.length : Object.keys(j.screens || {}).length
    stage = j.stage ?? "?"
  } catch (e) {
    die("screens.json을 읽지 못했습니다: " + e.message)
  }
  if (stage === "go") console.log("2-1 결과입니다(기본 화면) — 사람이 다 고쳤다고 하면 2-2(오류·빈 화면)를 더합니다. 3단계는 2-2까지 끝나야 갑니다.")
  else if (stage === "max") console.log("2-2 결과입니다(오류·빈 화면까지)")
  else console.warn(`경고: stage가 "${stage}"입니다 — go 나 max 가 끝까지 돌지 않았습니다. out/screens.json 을 확인하세요.`)
  const dst = path.join(KDIR, "out")
  let says
  try {
    says = recordFlow(PROJECT, src, { same: args.includes("--same"), also: opt("--also", "").split(",").filter(Boolean) })
  } catch (e) {
    die(`시안 기록(mvp/kstyle/flow/)에 실패해 mvp/kstyle/out/ 을 지우지 않았습니다: ${e.message}`)
  }
  fs.rmSync(dst, { recursive: true, force: true })
  copyOut(src, dst)
  const total = dirSize(dst)
  const assets = path.join(dst, "assets")
  if (fs.existsSync(assets)) console.log(`assets/: 파일 ${fileCount(assets)}개, ${mb(dirSize(assets))}`)
  else console.log("assets/: 없음")
  console.log(`가져옴: ${dst} (화면 ${screens}장, stage=${stage}, 전체 ${mb(total)})`)
  const login = loginProblems(dst)
  login.note.forEach((x) => console.log(`알림: ${x}`))
  if (login.bad.length) console.warn(`경고: 로그인 버튼이 카카오·구글 공식 안내와 다릅니다 — 고쳐야 2단계를 끝낼 수 있습니다\n  ${login.bad.join("\n  ")}\n${LOGIN_FIX}`)
  fs.writeFileSync(HASHFILE, hashLines(dst).join("\n") + "\n")
  console.log(`지문: ${HASHFILE}`)
  const log = path.join(KDIR, "run-log.md")
  if (!fs.existsSync(log)) fs.writeFileSync(log, "# K-스타일 실행 기록\n\n")
  const date = new Date().toISOString().slice(0, 16).replace("T", " ")
  fs.appendFileSync(log, `- ${date} · 화면 ${screens}장 · stage ${stage} · 전체 ${mb(total)}${extra ? " · " + extra : ""}\n`)
  showRuleCounts()
  try {
    says.forEach((x) => console.log(`알림: ${x}`))
    console.log(`시안 페이지: ${buildFlow(PROJECT)}\n${listFlow(PROJECT)}`)
  } catch (e) {
    console.warn(`경고: 시안 페이지를 만들지 못했습니다(다시: node .claude/scripts/kstyle-flow.mjs build): ${e.message}`)
  }
}

// ---- --isolated: 비교 테스트용 이전 동작 (격리 폴더) — 비교 테스트가 끝나면 지운다 ----
const BASE = path.resolve(process.env.HARNESS_KSTYLE_HOME || path.join(os.homedir(), ".cache", "harness-kstyle"))
const WORK = path.join(BASE, path.basename(PROJECT) + "-" + HASH8, "work")
// K-스타일 loop/harness-CLAUDE.md 와 같은 한 줄 — 격리 폴더에만 쓴다
const ISOLATED_CLAUDE_MD = "사용자 메시지가 `/k-style-ui-ux:go` 또는 `/k-style-ui-ux:max`로 시작하면 그 스킬의 지시를 그대로 따른다. 되묻지 말고 스킬의 턴 구조를 따른다.\n"
function prepareIsolated() {
  const rel = path.relative(PROJECT, WORK)
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) die(`거부: 격리 폴더가 프로젝트 안입니다 (${WORK}). HARNESS_KSTYLE_HOME을 프로젝트 밖으로 두세요.`)
  if (!fs.existsSync(INTENT)) die(`mvp/intent.md가 없습니다 (${INTENT})`)
  fs.rmSync(WORK, { recursive: true, force: true })
  fs.mkdirSync(WORK, { recursive: true })
  fs.writeFileSync(path.join(WORK, "CLAUDE.md"), ISOLATED_CLAUDE_MD)
  fs.copyFileSync(INTENT, path.join(WORK, "prd.md"))
  const g = spawnSync("git", ["init", "-q"], { cwd: WORK }) // 위 폴더의 규칙 파일이 섞이는 것을 막는 경계
  if (g.status !== 0) die("git init 실패: " + (g.stderr || g.error))
  console.log(`격리 폴더: ${WORK}`)
}

// ---- headless (loop 전용) ----

/** claude -p --output-format json 의 출력: 객체 하나일 수도, 이벤트 배열일 수도 있다(배열이면 type=="result" 마지막 것) */
export function parseClaudeJson(stdout) {
  let j
  try {
    j = JSON.parse(stdout)
  } catch {
    return null
  }
  if (Array.isArray(j)) {
    const r = j.filter((e) => e && e.type === "result").pop()
    return r || null
  }
  return j && typeof j === "object" ? j : null
}

function claude(prompt, { model, resume, cwd, tools, plugin = true }) {
  const a = ["-p", "--model", model, "--permission-mode", "acceptEdits", "--output-format", "json"]
  a.push("--allowedTools", ...tools)
  if (plugin) a.push("--plugin-dir", VENDOR)
  if (resume) a.push("--resume", resume)
  const r = spawnSync("claude", a, { input: prompt, cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
  const j = parseClaudeJson(r.stdout || "")
  if (!j) return { result: (r.stdout || "") + (r.stderr || ""), session_id: resume, is_error: true, total_cost_usd: 0 }
  return j
}

const BUILD_TOOLS = ["Read", "Write", "Edit", "Glob", "Grep", "Agent", "Bash(python3:*)", "Bash(ls:*)", "Bash(cp:*)", "Bash(mkdir:*)"]

function shoot(html, png) {
  // 화면을 보여 주는 질문용 — Playwright가 없으면 그림 없이 간다
  const py = `import sys\nfrom playwright.sync_api import sync_playwright\nwith sync_playwright() as p:\n b=p.chromium.launch(channel="chrome");pg=b.new_page(viewport={"width":1440,"height":900});pg.goto(sys.argv[1]);pg.wait_for_timeout(1500);pg.screenshot(path=sys.argv[2],full_page=True);b.close()`
  const r = spawnSync("python3", ["-c", py, pathToFileURL(html).href, png], { encoding: "utf8" })
  return r.status === 0
}

function headless() {
  const model = opt("--model", process.env.KSTYLE_MODEL || "claude-opus-5-5")
  const simModel = opt("--sim-model", process.env.KSTYLE_SIM_MODEL || "claude-sonnet-5-5")
  const maxCostArg = opt("--max-cost", "")
  const maxCost = maxCostArg === "" ? Infinity : Number(maxCostArg)
  if (Number.isNaN(maxCost) || maxCost <= 0) die(`--max-cost 는 0보다 큰 숫자(달러)여야 합니다: ${maxCostArg}`)
  const simPath = path.join(VENDOR_ROOT, "sim_user.md")
  if (!fs.existsSync(simPath)) die(`가상 사용자 지시문이 없습니다: ${simPath}`)
  if (!fs.existsSync(VENDOR)) die(`K-스타일 플러그인이 없습니다: ${VENDOR}`)
  if (!fs.existsSync(INTENT)) die(`mvp/intent.md가 없습니다 — 1단계를 먼저 끝내세요 (${INTENT})`)
  const SIM = fs.readFileSync(simPath, "utf8")
  // 프로젝트 안 버전: 작업 폴더 = 프로젝트 루트(AGENTS.md·훅·rules가 포함된다 — 그것이 테스트 대상), 기획서는 mvp/intent.md를 그대로 읽힌다
  // 격리 버전(--isolated): 이전 동작 그대로 — 격리 폴더에 prd.md 사본, 기획서 원문을 메시지에 붙인다
  let cwd, outDir, msg
  if (ISOLATED) {
    prepareIsolated()
    cwd = WORK
    outDir = path.join(WORK, "out")
    msg = "/k-style-ui-ux:go\n\n" + fs.readFileSync(path.join(WORK, "prd.md"), "utf8")
  } else {
    reset() // 구동마다 새로 그린다 — 루트 out/ 을 지운다(자율 진행은 --isolated 를 써서 이 줄을 타지 않는다)
    cwd = PROJECT
    outDir = OUT
    msg = GO_LINE
  }
  // 가상 사용자는 프로젝트 규칙이 섞이지 않게 프로젝트 밖 빈 폴더에서 묻는다(질문 그림도 여기)
  const simDir = fs.mkdtempSync(path.join(os.tmpdir(), "kstyle-sim-"))
  let sid = null
  let cost = 0
  let status = "max_turns"
  const t0 = Date.now()
  const t = { go: 0, max: 0 }
  for (let turn = 1; turn <= 4; turn++) {
    const s = Date.now()
    const res = claude(msg, { model, resume: sid, cwd, tools: BUILD_TOOLS })
    t.go += Date.now() - s
    cost += res.total_cost_usd || 0
    sid = res.session_id || sid
    const text = res.result || ""
    console.log(`[turn ${turn}] ${Math.round((Date.now() - s) / 1000)}s · 누적 $${cost.toFixed(2)} :: ${JSON.stringify(text.slice(-200))}`)
    if (cost >= maxCost) {
      status = "cost_cap"
      break
    }
    if (text.includes("[[DONE")) {
      status = "done"
      break
    }
    const m = /\[\[ASK(?: ([^\]]+))?\]\]([\s\S]*)/.exec(text)
    if (!m) {
      status = "no_marker"
      break
    }
    let img = "(없음)"
    let q
    if (m[1]) {
      q = m[2].trim()
      const png = path.join(simDir, `ask-${turn}.png`)
      if (shoot(path.join(cwd, m[1].trim()), png)) img = png
    } else {
      q = text.slice(0, m.index).trim().slice(-1200)
    }
    const simPrompt = SIM.replace("{{QUESTION}}", q).replace("{{IMAGE}}", img).replace("{{ASSISTANT}}", text.slice(-1500))
    const ans = claude(simPrompt, { model: simModel, cwd: simDir, tools: ["Read"], plugin: false })
    cost += ans.total_cost_usd || 0
    msg = (ans.result || "").trim().split("\n").pop().trim()
  }
  if (status === "done" && cost >= maxCost) status = "cost_cap"
  if (status === "done") {
    const s = Date.now()
    const res = claude("/k-style-ui-ux:max", { model, resume: sid, cwd, tools: BUILD_TOOLS })
    t.max = Date.now() - s
    cost += res.total_cost_usd || 0
    const text = res.result || ""
    console.log(`[max] ${Math.round(t.max / 1000)}s :: ${JSON.stringify(text.slice(-200))}`)
    status = text.includes("[[DONE") ? "done" : "max_no_marker"
  }
  fs.rmSync(simDir, { recursive: true, force: true })
  const min = (ms) => (ms / 60000).toFixed(1)
  const extra = `headless${ISOLATED ? " isolated" : ""} ${status}${maxCost < Infinity ? ` (상한 $${maxCost})` : ""} · 소요 ${min(Date.now() - t0)}분(go ${min(t.go)} + max ${min(t.max)}) · 비용 $${cost.toFixed(2)}`
  console.log(extra)
  importOut(outDir, extra)
  if (status !== "done") process.exitCode = 1
}

const USAGE =
  "쓰는 법: kstyle-run.mjs setup [--no-register] | teardown [--force] | reset | import [--isolated] [--same] [--also <id,…>] | verify |\n" +
  "        login-check [--app] | headless [--isolated] [--model <모델>] [--sim-model <모델>] [--max-cost <달러>]   (공통: --project <폴더>)\n" +
  "명령마다 하는 일은 이 파일 상단 주석에 있습니다."
if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") console.log(USAGE)
else if (cmd === "setup") setup()
else if (cmd === "teardown") teardown()
else if (cmd === "reset") reset()
else if (cmd === "import") importOut(ISOLATED ? path.join(WORK, "out") : OUT)
else if (cmd === "verify") verify()
else if (cmd === "login-check") loginCheck()
else if (cmd === "headless") headless()
else die(`모르는 명령: ${cmd}\n${USAGE}`)
