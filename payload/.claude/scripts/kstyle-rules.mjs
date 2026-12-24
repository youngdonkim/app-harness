#!/usr/bin/env node
// kstyle-rules.mjs — idea-to-mvp 2단계의 세 곳(시안 HTML · 화면마다의 코멘트 screens.json policies · 기획서 intent.md)이 어긋나지 않았는지 검사한다.
// Node 18 이상, 의존 없음. 어긋남이 남으면 단계를 끝내지 못하게 하는 데 쓴다(kstyle-run.mjs teardown · stage-tag.sh).
//
// 보는 대상은 언제나 기록본 mvp/kstyle/out/ 이다. 확인 기록은 mvp/kstyle/review.json 하나에 둔다(기계 파일):
//   { "topics": {"login":"","pay":"","alert":"","delete":"","privacy":""},   // 답. 「해당 없음」도 답이다
//     "links": [{"screen","policy":"<코멘트 원문>","quote":"<기획서 문장 일부>"} 또는 {"screen","policy","screen_only":"<이 화면만의 세부인 이유>"}],
//     "intent_only": [{"quote":"<기획서 문장 일부>","why":"<화면이 없는 이유>"}],
//     "seen": {"<화면 id 또는 공용 파일 경로>": {"hash","texts","links","policies",…,"kind","note","date"}},
//     "gaps": {"<기본 화면 id>": {"sig":"<답할 때의 모습>","empty","error","confirm","wait","denied","offline","leave","go":["<답할 때의 가는 곳>"]}} }
//
// 명령 (프로젝트 최상위에서; --project <폴더>로 다른 프로젝트를 가리킬 수 있음):
//   check [--gate] [--all] [--counts]
//       어긋난 것 일곱 가지를 세어 목록으로 보인다 — ① 확인 안 된 화면 ② 확인 안 된 공용 파일(components.css·out/ 최상위 *.js)
//       ③ 연결 없는 코멘트 ④ 깨진 연결 ⑤ 화면과 이어지지 않은 기획서 문장 ⑥ 답 없는 주제 ⑦ 가져오지 않은 변경(루트 out/).
//       --gate 면 하나라도 있을 때 1로 끝난다. 목록은 종류마다 앞 15개(--all 이면 전부). --counts 는 종류별 개수만. 파일을 쓰지 않는다.
//   ack <id…> --rule|--wording|--look|--audit "<한 줄 이유>"
//       지금 모습을 확인한 것으로 적는다. id 는 화면 id 또는 공용 파일 경로(out/ 기준). 하나라도 거절되면 아무것도 쓰지 않는다.
//         --look    색·배치만 — 글자·가는 곳·코멘트가 지난 기록과 같아야 한다
//         --wording 글자만 다듬음 — 가는 곳·코멘트가 같고, 숫자가 든 글자가 바뀌지 않아야 한다
//         --rule    규칙이 바뀜 — 코멘트가 달라졌고, 기획서도 달라졌거나 달라진 코멘트가 모두 screen_only 여야 한다
//         --audit   세 곳을 직접 대조함 — 언제나 받는다
//       공용 파일은 비교할 내용이 없어 어느 것이든 이유만으로 받는다. 시안에서 사라진 화면의 기록은 이때 정리한다.
//   fill
//       빈 위치를 만든다 — review.json 이 없으면 만들고, 연결 없는 코멘트마다 {"screen","policy","quote":""} 를 더하고, 코멘트가 사라진 연결을 지운다.
//   show [--group <유저 플로우 이름 일부>] [<id…>]
//       다른 AI가 대조할 때 읽을 재료 — 화면마다 이름·목적·보이는 글자·버튼이 가는 곳·코멘트와 연결된 기획서 문장. 화면에서 숨겨지는지는 판단하지 않는다.
//   port
//       3단계 점검표 mvp/kstyle/RULES.md 를 만든다. 이미 있으면 채운 값(언제·확인)을 지키고 새 코멘트만 더하며 사라진 것은 지운다.
//   port-check [--all]
//       점검표의 줄마다 「언제」가 지금·4단계·다음 버전·화면으로 확인 중 하나인지, 지금이면 확인 열의 테스트가 실제로 있는지,
//       4단계면 이유가 있는지, 표와 기록본의 코멘트가 같은지 본다. 문제가 있으면 1로 끝난다.
//
//   빠진 화면 찾기 — 2-2(max)는 screens.json 의 traits 와 spec_inventory.json 의 규칙에 있는 상태 화면만 그린다. max 앞에서 기본 화면마다
//   일곱 질문(empty·error·confirm·wait·denied·offline·leave)에 답하고, 끝에 그 답대로 그려졌는지 본다. 대상은 「--」 없는 화면(「다음 버전」 유저 플로우 제외).
//   답은 셋 중 하나: 「그린다 <화면 id>」 · 「있음 <화면 id>」 · 「없음 — <이유>」 (id가 여럿이면 쉼표, 뒤에 「 — 설명」 가능)
//   gaps [--group <유저 플로우 이름 일부>] [--all] [<id…>]
//       빈 항목을 만들고(사라진 화면의 항목은 지운다, 있는 답은 그대로) 답이 덜 된 화면과 답한 뒤 모습이 바뀐 화면을 보인다.
//   gaps-set <파일.json>
//       {"<화면 id>": {"empty":"…", …}} 를 한꺼번에 넣는다. 일곱 답이 다 차면 지금 모습을 sig 로 적는다. 틀린 답이 하나라도 있으면 아무것도 쓰지 않는다.
//   gaps-ok <id…> "<이유>"
//       답은 그대로 두고 「바뀐 모습을 다시 봤음」만 적는다(일곱 답이 차 있어야 한다).
//   gaps-check [--drawn] [--all] [--counts]
//       빈 답 · 바뀐 모습 · 없는 화면을 가리키는 「있음」 · max가 안 그릴 「그린다」 · 답에 없는 파생 상태 · 화면당 상태 셋 이상을 본다.
//       --drawn 이면 「그린다」의 화면이 실제로 있는지도 본다. 문제가 있으면 1. 통과하면 더 그릴 화면 목록을 보인다. --counts 는 개수 한 줄만(늘 0).
//   --help · -h · 인자 없음 — 쓰는 법을 보인다.
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SELF = "node .claude/scripts/kstyle-rules.mjs"
// kstyle-run.mjs import 가 안 가져오는 이름 — 루트 out/ 과 기록본을 비교할 때 똑같이 뺀다(두 곳을 함께 고친다)
const IMPORT_EXCLUDE = new Set([".cands", ".shots", "__pycache__", ".DS_Store"])
const GENERATED_JS = new Set(["palette.js"]) // K-스타일(setup_out.py)이 vendor에서 그대로 복사해 넣는 파일 — 확인 대상이 아니다
const TOPICS = { login: "로그인", pay: "구독·결제", alert: "알림", delete: "삭제와 탈퇴", privacy: "사진과 개인정보" }
const KINDS = ["--rule", "--wording", "--look", "--audit"]
const WHEN = ["지금", "4단계", "다음 버전", "화면으로 확인"]
const LIMIT = 15
const MIN_QUOTE = 10 // 이보다 짧은 인용(「루틴」 같은 낱말)은 여러 문장에 걸려 연결로 치지 않는다(문장 전체와 같으면 된다)

class Stop extends Error {}
function die(msg) {
  throw new Stop(msg)
}

// ---- 인자 ----
const argv = process.argv.slice(2)
const cmd = argv.shift()
const flags = new Set()
const values = new Map()
const ids = []
const kinds = []
let argError = ""
for (let i = 0; i < argv.length; i++) {
  const a = argv[i]
  if (a === "--project" || a === "--group" || KINDS.includes(a)) {
    const v = argv[i + 1]
    const has = v !== undefined && !v.startsWith("--")
    if (has) i++
    values.set(a, has ? v : "")
    if (KINDS.includes(a)) kinds.push(a)
    else if (!has) argError = `${a} 뒤에 값이 없습니다`
  } else if (["--gate", "--all", "--counts", "--drawn"].includes(a)) flags.add(a)
  else if (a.startsWith("--")) argError = `모르는 옵션: ${a}`
  else ids.push(a)
}

let PROJECT, KDIR, OUT, REVIEW, INTENT, RULES, ROOT_OUT
function setPaths() {
  const given = path.resolve(values.get("--project") || path.join(HERE, "..", ".."))
  if (!fs.existsSync(given)) die(`프로젝트 폴더가 없습니다: ${given}`)
  PROJECT = fs.realpathSync(given)
  KDIR = path.join(PROJECT, "mvp", "kstyle")
  OUT = path.join(KDIR, "out")
  REVIEW = path.join(KDIR, "review.json")
  INTENT = path.join(PROJECT, "mvp", "intent.md")
  RULES = path.join(KDIR, "RULES.md")
  ROOT_OUT = path.join(PROJECT, "out")
}

// ---- 읽기 ----
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex")
const read = (f) => fs.readFileSync(f, "utf8")
const norm = (s) => String(s || "").replace(/\*\*/g, "").replace(/\s+/g, "") // 공백과 굵게 표시는 무시하고 비교한다
const short = (s, n = 40) => (s.length > n ? s.slice(0, n - 1) + "…" : s)
const uniq = (a) => [...new Set(a)]

function loadScreens() {
  const f = path.join(OUT, "screens.json")
  if (!fs.existsSync(f)) die("mvp/kstyle/out/screens.json 이 없습니다 — 먼저 node .claude/scripts/kstyle-run.mjs import 로 시안을 가져오세요.")
  let j
  try {
    j = JSON.parse(read(f))
  } catch (e) {
    die(`mvp/kstyle/out/screens.json 을 읽지 못했습니다: ${e.message}`)
  }
  if (!Array.isArray(j.screens)) die("mvp/kstyle/out/screens.json 에 screens 목록이 없습니다.")
  return j.screens.map((s) => ({
    ...s,
    file: s.file || `screens/${s.id}.html`,
    policies: uniq((Array.isArray(s.policies) ? s.policies : []).filter((p) => typeof p === "string" && p.trim())),
  }))
}

const emptyReview = () => ({ topics: Object.fromEntries(Object.keys(TOPICS).map((k) => [k, ""])), links: [], intent_only: [], seen: {}, gaps: {} })
function loadReview() {
  if (!fs.existsSync(REVIEW)) return emptyReview()
  let j
  try {
    j = JSON.parse(read(REVIEW))
  } catch (e) {
    die(`mvp/kstyle/review.json 을 읽지 못했습니다(JSON 형식 오류): ${e.message}\n파일의 형식을 고친 뒤 다시 돌리세요.`)
  }
  if (!j || typeof j !== "object" || Array.isArray(j)) die("mvp/kstyle/review.json 의 맨 바깥이 객체({ })가 아닙니다.")
  const base = emptyReview()
  return {
    ...j,
    topics: { ...base.topics, ...(j.topics || {}) },
    links: Array.isArray(j.links) ? j.links : [],
    intent_only: Array.isArray(j.intent_only) ? j.intent_only : [],
    seen: j.seen && typeof j.seen === "object" ? j.seen : {},
    gaps: j.gaps && typeof j.gaps === "object" ? j.gaps : {},
  }
}
function saveReview(review) {
  fs.mkdirSync(KDIR, { recursive: true })
  fs.writeFileSync(REVIEW + ".tmp", JSON.stringify(review, null, 2) + "\n")
  fs.renameSync(REVIEW + ".tmp", REVIEW)
}

const intentText = () => (fs.existsSync(INTENT) ? read(INTENT) : null)
const intentHash = () => sha(norm(intentText() || ""))
const linkOf = (review, screen, policy) => review.links.find((l) => l.screen === screen && l.policy === policy)
const filled = (v) => typeof v === "string" && v.trim() !== ""

// ---- 화면 HTML에서 글자와 가는 곳 뽑기 ----
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== "#") return ENT[e.toLowerCase()] ?? m
    const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m
  })
const clean = (s) => decode(s).replace(/\s+/g, " ").trim()
const attrOf = (attrs, name) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"))
  return m ? clean(m[1] ?? m[2] ?? m[3] ?? "") : ""
}
const HTML_IN_JS = /["'`]([^"'`\s<>]*\.html(?:[?#][^"'`\s<>]*)?)["'`]/g
const TOKEN = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g

// 반환: visible(화면의 글자), texts(비교용 — 화면 글자 + 화면 안 스크립트의 한글 문자열), links([{label, href}]), files(함께 쓰는 css·js 이름)
function parseScreen(html) {
  const links = []
  const scriptTexts = []
  const files = new Set()
  let src = html.replace(/<!--[\s\S]*?-->/g, "")
  for (const m of src.matchAll(/<(?:script|link)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    const ref = attrOf(m[1], "src") || attrOf(m[1], "href")
    if (ref) files.add(path.posix.basename(ref.split(/[?#]/)[0]))
  }
  src = src.replace(/<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/script\s*>/gi, (_, attrs, body) => {
    if (attrOf(attrs, "src")) return " "
    for (const m of body.matchAll(HTML_IN_JS)) links.push({ label: "(화면 안 스크립트)", href: m[1] })
    for (const m of body.matchAll(/(["'`])((?:\\[\s\S]|(?!\1)[^\\])*)\1/g)) if (/[가-힣]/.test(m[2])) scriptTexts.push(clean(m[2]))
    return " "
  })
  src = src.replace(/<(style|svg|head)\b[\s\S]*?<\/\1\s*>/gi, " ")

  const visible = []
  const open = [] // 열려 있는 <a>·<button> — 링크 이름을 모은다
  const push = (t) => {
    if (!t) return
    visible.push(t)
    for (const o of open) o.words.push(t)
  }
  let last = 0
  for (const m of src.matchAll(TOKEN)) {
    push(clean(src.slice(last, m.index).replace(/<![^>]*>/g, " ")))
    last = m.index + m[0].length
    const [, closing, rawTag, attrs] = m
    const tag = rawTag.toLowerCase()
    if (closing) {
      const i = open.map((o) => o.tag).lastIndexOf(tag)
      if (i >= 0) {
        const o = open.splice(i, 1)[0]
        const label = o.words.join(" ") || "(글자 없음)"
        for (const href of o.hrefs) links.push({ label, href, words: o.words })
      }
      continue
    }
    const aria = attrOf(attrs, "aria-label")
    const hrefs = []
    if (tag === "a" || tag === "area") hrefs.push(attrOf(attrs, "href"))
    hrefs.push(attrOf(attrs, "formaction"), attrOf(attrs, "data-href"))
    if (tag === "form") hrefs.push(attrOf(attrs, "action"))
    for (const x of attrOf(attrs, "onclick").matchAll(HTML_IN_JS)) hrefs.push(x[1])
    const go = hrefs.filter((h) => h && h !== "#")
    if (tag === "a" || tag === "button") {
      open.push({ tag, hrefs: go, words: [] })
    } else for (const href of go) links.push({ label: aria || `<${tag}>`, href })
    push(aria)
    push(attrOf(attrs, "placeholder"))
    if (tag === "img") push(attrOf(attrs, "alt"))
    if (tag === "input" && !/^(hidden|radio|checkbox)$/i.test(attrOf(attrs, "type"))) push(attrOf(attrs, "value"))
  }
  push(clean(src.slice(last)))
  for (const o of open) for (const href of o.hrefs) links.push({ label: o.words.join(" ") || "(글자 없음)", href, words: o.words })
  return { visible, texts: [...visible, ...scriptTexts], links, files }
}

const linkStr = (l) => `${l.label} → ${l.href}`
const linkObj = (s) => {
  const i = String(s).lastIndexOf(" → ")
  return { label: String(s).slice(0, i), href: String(s).slice(i + 3) }
}

// 지금 화면의 모습. HTML 파일이 없으면 null
function snapshot(screen) {
  const f = path.join(OUT, screen.file)
  if (!fs.existsSync(f)) return null
  const raw = fs.readFileSync(f)
  const p = parseScreen(raw.toString("utf8"))
  return { hash: sha(raw), texts: p.texts, links: p.links.map(linkStr), policies: screen.policies }
}

// 여러 번 나오는 글자까지 세는 차집합
function minus(a, b) {
  const n = new Map()
  for (const x of b) n.set(x, (n.get(x) || 0) + 1)
  return a.filter((x) => {
    if (!n.get(x)) return true
    n.set(x, n.get(x) - 1)
    return false
  })
}

// 지난 기록(prev)과 지금(now)의 다른 점
function diffScreen(prev, now) {
  const d = {
    textAdd: minus(now.texts, prev.texts || []),
    textDel: minus(prev.texts || [], now.texts),
    polAdd: now.policies.filter((p) => !(prev.policies || []).includes(p)),
    polDel: (prev.policies || []).filter((p) => !now.policies.includes(p)),
    go: [],
  }
  const a = (prev.links || []).map(linkObj)
  const b = now.links.map(linkObj)
  for (const h of minus(b.map((x) => x.href), a.map((x) => x.href))) d.go.push(`더해짐 ${h}`)
  for (const h of minus(a.map((x) => x.href), b.map((x) => x.href))) d.go.push(`없어짐 ${h}`)
  // 주소 목록은 같아도 같은 이름의 버튼이 가는 곳이 바뀐 것(두 버튼의 주소가 서로 바뀜)
  for (const label of uniq(a.map((x) => x.label))) {
    const x = a.filter((l) => l.label === label).map((l) => l.href).sort()
    const y = b.filter((l) => l.label === label).map((l) => l.href).sort()
    if (x.length === y.length && x.join("\n") !== y.join("\n")) d.go.push(`「${short(label, 30)}」 ${x.join(", ")} → ${y.join(", ")}`)
  }
  return d
}
function describe(d) {
  const list = (a) => a.slice(0, 4).map((x) => `「${short(x, 30)}」`).join(" ") + (a.length > 4 ? ` 외 ${a.length - 4}개` : "")
  const parts = []
  if (d.textAdd.length) parts.push(`더해진 글자 ${list(d.textAdd)}`)
  if (d.textDel.length) parts.push(`없어진 글자 ${list(d.textDel)}`)
  if (d.go.length) parts.push(`가는 곳: ${d.go.slice(0, 4).join(" · ")}${d.go.length > 4 ? ` 외 ${d.go.length - 4}개` : ""}`)
  if (d.polAdd.length) parts.push(`더해진 코멘트 ${list(d.polAdd)}`)
  if (d.polDel.length) parts.push(`없어진 코멘트 ${list(d.polDel)}`)
  return parts.join(" / ") || "모습만 달라짐(글자·가는 곳·코멘트는 그대로)"
}

// ---- 공용 파일 ----
function sharedFiles() {
  if (!fs.existsSync(OUT)) return []
  return fs
    .readdirSync(OUT, { withFileTypes: true })
    .filter((e) => e.isFile() && (e.name === "components.css" || (e.name.endsWith(".js") && !GENERATED_JS.has(e.name))))
    .map((e) => e.name)
    .sort()
}
const sharedHash = (name) => sha(fs.readFileSync(path.join(OUT, name)))

// ---- 기획서 문장 ----
function sectionLines(md, n) {
  const lines = md.split("\n")
  const start = lines.findIndex((l) => new RegExp(`^##\\s+${n}\\.`).test(l))
  if (start < 0) return null
  const end = lines.findIndex((l, i) => i > start && /^##\s/.test(l))
  return lines.slice(start + 1, end < 0 ? lines.length : end)
}
function bullets(lines) {
  const out = []
  let cur = false
  for (const l of lines) {
    const m = /^\s*-\s+(.*)$/.exec(l)
    if (m) {
      out.push(m[1].trim())
      cur = true
    } else if (cur && /^\s+\S/.test(l)) out[out.length - 1] += " " + l.trim()
    else cur = false
  }
  return out
}
// 마침표 뒤가 공백이거나 끝일 때 자른다. 백틱·괄호·「」 안의 마침표에서는 자르지 않는다
function sentences(text) {
  const out = []
  let depth = 0
  let tick = false
  let from = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === "`") tick = !tick
    else if (tick) continue
    else if ("([（「『".includes(c)) depth++
    else if (")]）」』".includes(c)) depth = Math.max(0, depth - 1)
    else if (c === "." && depth === 0 && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
      out.push(text.slice(from, i))
      from = i + 1
    }
  }
  out.push(text.slice(from))
  return out
}
// 끝에 붙은 출처 괄호 — (사용자 확정, 날짜)·(가정 …) — 를 뗀다. 내용인 괄호(「(말일 포함)」)는 둔다
function stripMark(s) {
  let t = s.trim()
  for (;;) {
    t = t.replace(/[.\s]+$/, "")
    if (!t.endsWith(")")) return t
    let depth = 0
    let i = t.length - 1
    for (; i >= 0; i--) {
      if (t[i] === ")") depth++
      else if (t[i] === "(" && --depth === 0) break
    }
    if (i < 0 || !/사용자|가정|위임|확정|채택|\d{4}-\d{2}-\d{2}/.test(t.slice(i))) return t
    t = t.slice(0, i)
  }
}
function intentSentences() {
  const md = intentText()
  const notes = []
  const out = []
  if (md === null) return { out, notes, missing: true }
  const take = (text) => {
    for (const s of sentences(text).map(stripMark)) if (norm(s) && !s.includes("추후 결정")) out.push(s)
  }
  const s1 = sectionLines(md, 1)
  if (!s1) notes.push("기획서에 「## 1.」 절이 없어 가입·돈 줄을 검사하지 못했습니다")
  else
    for (const b of bullets(s1)) {
      const m = /^\*\*(가입|돈)\*\*\s*:?\s*([\s\S]*)$/.exec(b)
      if (m) take(m[2])
    }
  const s6 = sectionLines(md, 6)
  if (!s6) notes.push("기획서에 「## 6.」 절이 없어 「함께 정한 것」을 검사하지 못했습니다")
  else for (const b of bullets(s6)) take(b)
  return { out: uniq(out), notes, missing: false }
}

// ---- 루트 out/ 과 기록본 비교 ----
function hashMap(dir, rel = "", m = new Map()) {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    if (IMPORT_EXCLUDE.has(e.name)) continue
    const q = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) hashMap(dir, q, m)
    else m.set(q, sha(fs.readFileSync(path.join(dir, q))))
  }
  return m
}
function notImported() {
  if (!fs.existsSync(path.join(ROOT_OUT, "screens.json"))) return []
  const a = hashMap(ROOT_OUT)
  const b = hashMap(OUT)
  const out = []
  for (const [f, h] of a) if (!b.has(f)) out.push(`더해짐: out/${f}`)
  else if (b.get(f) !== h) out.push(`바뀜: out/${f}`)
  for (const f of b.keys()) if (!a.has(f)) out.push(`없어짐: out/${f}`)
  return out.sort()
}

// ---- check ----
function inspect() {
  const screens = loadScreens()
  const review = loadReview()
  const notes = []
  const unseen = []
  const snaps = new Map()
  for (const s of screens) {
    const now = snapshot(s)
    const who = `${s.id} 「${s.title || ""}」`
    if (!now) {
      unseen.push(`${who}: 화면 HTML 파일이 없습니다(mvp/kstyle/out/${s.file})`)
      continue
    }
    snaps.set(s.id, parseScreen(read(path.join(OUT, s.file))))
    const prev = review.seen[s.id]
    if (!prev) unseen.push(`${who}: 확인 기록 없음`)
    else {
      const d = diffScreen(prev, now)
      if (prev.hash !== now.hash || d.polAdd.length || d.polDel.length) unseen.push(`${who}: ${describe(d)}`)
    }
  }

  const shared = []
  const files = sharedFiles()
  for (const name of files) {
    const prev = review.seen[name]
    if (prev && prev.hash === sharedHash(name)) continue
    const users = [...snaps.values()].filter((p) => p.files.has(name)).length
    shared.push(`${name} (쓰는 화면 ${users}장): ${prev ? "지난 확인 뒤 바뀜" : "확인 기록 없음"}`)
  }

  const gone = Object.keys(review.seen).filter((k) => !screens.some((s) => s.id === k) && !files.includes(k))
  if (gone.length) notes.push(`사라진 화면·파일 ${gone.length}개의 확인 기록이 남아 있습니다(다음 ack 때 정리): ${gone.slice(0, LIMIT).join(", ")}${gone.length > LIMIT ? " …" : ""}`)

  const unlinked = []
  for (const s of screens)
    for (const p of s.policies)
      if (!review.links.some((l) => l.screen === s.id && l.policy === p && (filled(l.quote) || filled(l.screen_only)))) unlinked.push(`${s.id}: 「${p}」`)

  const md = intentText()
  const hay = norm(md || "")
  if (md === null) notes.push("mvp/intent.md 가 없습니다")
  const si = intentSentences()
  const usable = (q) => norm(q).length >= MIN_QUOTE || si.out.some((s) => norm(s) === norm(q))
  const broken = []
  for (const l of review.links) {
    const s = screens.find((x) => x.id === l.screen)
    if (!s || !s.policies.includes(l.policy)) broken.push(`${l.screen}: 코멘트가 사라진 연결 「${l.policy}」`)
    else if (filled(l.quote) && !hay.includes(norm(l.quote))) broken.push(`${l.screen}: 「${l.policy}」에 연결한 문장이 기획서에 없음 — 「${short(l.quote, 60)}」`)
    else if (filled(l.quote) && !usable(l.quote)) broken.push(`${l.screen}: 「${l.policy}」에 연결한 문장이 너무 짧음(${MIN_QUOTE}자 이상) — 「${l.quote}」`)
  }
  for (const x of review.intent_only)
    if (filled(x.quote) && !hay.includes(norm(x.quote))) notes.push(`intent_only 문장이 기획서에 없습니다 — 「${short(x.quote, 60)}」`)

  const quotes = [...review.links, ...review.intent_only.filter((x) => filled(x.why))].filter((x) => filled(x.quote) && usable(x.quote)).map((x) => norm(x.quote))
  const uncovered = si.missing
    ? ["mvp/intent.md 가 없어 검사할 수 없습니다"]
    : [
        ...si.notes, // 절이 없으면 검사할 수 없으니 걸린 것으로 센다
        ...si.out.filter((s) => {
          const n = norm(s)
          return !quotes.some((q) => q.includes(n) || n.includes(q))
        }),
      ]

  const topics = Object.entries(TOPICS)
    .filter(([k]) => !filled(review.topics[k]))
    .map(([k, name]) => `${k} (${name})`)

  return {
    notes,
    groups: [
      ["확인 안 된 화면", unseen, `show <id>로 읽고 시안·코멘트·기획서를 맞춘 뒤 ${SELF} ack <id…> --rule|--wording|--look|--audit "<이유>"`],
      ["확인 안 된 공용 파일", shared, `바뀐 것이 화면에 맞는지 본 뒤 ${SELF} ack <파일 이름> --audit "<이유>"`],
      ["연결 없는 코멘트", unlinked, `${SELF} fill 뒤 mvp/kstyle/review.json 의 links 에 quote(기획서 문장) 또는 screen_only(이유)를 채웁니다`],
      ["깨진 연결", broken, `quote 를 지금 기획서 문장으로 고치거나 기획서를 맞춥니다. 코멘트가 사라진 연결은 ${SELF} fill 이 지웁니다`],
      ["화면과 이어지지 않은 기획서 문장", uncovered, "화면 코멘트에 연결(links 의 quote)하거나, 화면이 없는 이유를 review.json 의 intent_only 에 적습니다"],
      ["답 없는 주제", topics, "mvp/kstyle/review.json 의 topics 에 답을 적습니다(해당 없으면 「해당 없음」)"],
      ["가져오지 않은 변경", notImported(), "node .claude/scripts/kstyle-run.mjs import 로 루트 out/ 을 가져옵니다"],
    ],
  }
}

function printList(items) {
  const all = flags.has("--all")
  for (const x of all ? items : items.slice(0, LIMIT)) console.log(`  - ${x}`)
  if (!all && items.length > LIMIT) console.log(`  - 외 ${items.length - LIMIT}개 (전부 보려면 --all)`)
}

function check() {
  const { notes, groups } = inspect()
  const total = groups.reduce((n, [, items]) => n + items.length, 0)
  if (flags.has("--counts")) {
    for (const [name, items] of groups) console.log(`  ${name}: ${items.length}개`)
  } else {
    for (const [name, items, fix] of groups) {
      if (!items.length) continue
      console.log(`\n■ ${name} ${items.length}개`)
      printList(items)
      console.log(`  할 일: ${fix}`)
    }
    if (notes.length) console.log("")
    notes.forEach((x) => console.log(`알림: ${x}`))
    if (total) console.log(`\n시안·코멘트·기획서에서 걸린 것이 ${total}개 있습니다.`)
    else console.log("시안·코멘트·기획서가 맞습니다 — 걸린 것 없음")
  }
  if (flags.has("--gate") && total) {
    console.error("걸린 것이 남아 있어 단계를 끝낼 수 없습니다 — 위 「할 일」을 마친 뒤 다시 돌리세요.")
    process.exitCode = 1
  }
}

// ---- ack ----
function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
function ack() {
  if (kinds.length !== 1) die(`ack 에는 ${KINDS.join(" · ")} 중 하나만 붙입니다: ${SELF} ack <id…> --audit "<한 줄 이유>"`)
  const kind = kinds[0].slice(2)
  const note = (values.get(kinds[0]) || "").replace(/\s+/g, " ").trim()
  if (!note) die(`이유가 비어 있어 적지 않았습니다 — ${kinds[0]} "<한 줄 이유>" 처럼 적으세요.`)
  if (!ids.length) die("확인한 화면 id(또는 공용 파일 이름)를 하나 이상 적으세요.")
  const screens = loadScreens()
  const review = loadReview()
  const files = sharedFiles()
  const ih = intentHash()
  const refused = []
  const entries = []
  for (const raw of uniq(ids)) {
    const id = raw.replace(/^(\.\/)?(mvp\/kstyle\/)?out\//, "")
    const screen = screens.find((s) => s.id === id)
    if (!screen) {
      if (!files.includes(id)) refused.push(`${raw}: 이런 화면 id나 공용 파일이 없습니다`)
      else entries.push([id, { hash: sharedHash(id), kind, note, date: today() }])
      continue
    }
    const now = snapshot(screen)
    if (!now) {
      refused.push(`${id}: 화면 HTML 파일이 없습니다(mvp/kstyle/out/${screen.file})`)
      continue
    }
    const prev = review.seen[id]
    if (kind !== "audit") {
      if (!prev) {
        refused.push(`${id}: 지난 확인 기록이 없어 비교할 수 없습니다 — 시안·코멘트·기획서를 직접 대조하고 --audit 로 적으세요`)
        continue
      }
      const d = diffScreen(prev, now)
      const why = []
      if (kind === "look") {
        if (d.textAdd.length || d.textDel.length) why.push("글자")
        if (d.go.length) why.push("버튼·링크가 가는 곳")
        if (d.polAdd.length || d.polDel.length) why.push("코멘트")
        if (why.length) refused.push(`${id}: --look(색·배치만)인데 ${why.join("·")} 쪽이 달라졌습니다 — ${describe(d)} → 바뀐 내용에 맞는 --wording·--rule·--audit 로 적으세요`)
      } else if (kind === "wording") {
        if (d.go.length) why.push("버튼·링크가 가는 곳")
        if (d.polAdd.length || d.polDel.length) why.push("코멘트")
        const numbers = [...d.textAdd, ...d.textDel].filter((t) => /\p{Nd}/u.test(t))
        if (why.length) refused.push(`${id}: --wording(글자만 다듬음)인데 ${why.join("·")} 쪽이 달라졌습니다 — ${describe(d)} → 바뀐 내용에 맞는 --rule·--audit 로 적으세요`)
        else if (numbers.length)
          refused.push(`${id}: 숫자가 든 글자가 바뀌었습니다(${numbers.slice(0, 4).map((t) => `「${short(t, 30)}」`).join(" ")}) — 규칙이 바뀐 것이면 코멘트·기획서를 맞추고 --rule 로 적으세요`)
      } else {
        // 기획서가 그대로여도 되는 것은 「이 화면만」의 코멘트가 달라진 경우뿐이다(없어진 코멘트는 지난 확인 때의 연결로 본다)
        const shared = [
          ...d.polAdd.filter((p) => !filled(linkOf(review, id, p)?.screen_only)),
          ...d.polDel.filter((p) => !(prev.screen_only || []).includes(p) && !filled(linkOf(review, id, p)?.screen_only)),
        ]
        if (!d.polAdd.length && !d.polDel.length)
          refused.push(`${id}: --rule 인데 코멘트가 지난 확인 때와 같습니다 — 바뀐 규칙에 맞게 screens.json 의 코멘트를 고치고 다시 import 하세요`)
        else if (prev.intent_hash === ih && shared.length)
          refused.push(
            `${id}: --rule 인데 기획서(mvp/intent.md)가 그대로입니다(달라진 코멘트 ${shared.map((p) => `「${short(p, 30)}」`).join(" ")}) — ` +
              "기획서를 고치거나, 이 화면만의 세부라면 review.json 에서 screen_only 로 연결하세요(전에 기획서 문장에 연결했던 코멘트를 고치거나 지웠으면 기획서를 고칩니다)",
          )
      }
    }
    entries.push([
      id,
      { ...now, screen_only: screen.policies.filter((p) => filled(linkOf(review, id, p)?.screen_only)), intent_hash: ih, kind, note, date: today() },
    ])
  }
  if (refused.length) die(`적지 않았습니다 — 아래를 거절해 아무것도 쓰지 않았습니다\n  - ${refused.join("\n  - ")}`)
  for (const [id, e] of entries) review.seen[id] = e
  const gone = Object.keys(review.seen).filter((k) => !screens.some((s) => s.id === k) && !files.includes(k))
  for (const k of gone) delete review.seen[k]
  saveReview(review)
  console.log(`확인으로 적었습니다(${kind}): ${entries.map(([id]) => id).join(", ")}`)
  if (gone.length) console.log(`사라진 화면·파일의 기록 정리: ${gone.join(", ")}`)
}

// ---- fill ----
function fill() {
  const screens = loadScreens()
  const existed = fs.existsSync(REVIEW)
  const review = loadReview()
  const removed = []
  review.links = review.links.filter((l) => {
    const keep = screens.some((s) => s.id === l.screen && s.policies.includes(l.policy))
    if (!keep) removed.push(l)
    return keep
  })
  let added = 0
  for (const s of screens)
    for (const p of s.policies)
      if (!linkOf(review, s.id, p)) {
        review.links.push({ screen: s.id, policy: p, quote: "" })
        added++
      }
  saveReview(review)
  console.log(`${existed ? "review.json 을 맞췄습니다" : "review.json 을 만들었습니다"}: 빈 연결 ${added}개 추가, 코멘트가 사라진 연결 ${removed.length}개 삭제`)
  for (const l of removed) console.log(`  삭제: ${l.screen} 「${l.policy}」${filled(l.quote) ? ` — quote 「${l.quote}」` : filled(l.screen_only) ? ` — screen_only 「${l.screen_only}」` : ""}`)
  console.log("다음: mvp/kstyle/review.json 의 빈 quote 를 기획서 문장으로 채우거나 screen_only 로 바꾸고, topics 다섯 개에 답합니다.")
}

// ---- show ----
function show() {
  const screens = loadScreens()
  const review = loadReview()
  const group = values.get("--group")
  const unknown = ids.filter((id) => !screens.some((s) => s.id === id))
  if (unknown.length) die(`이런 화면 id가 없습니다: ${unknown.join(", ")}`)
  let list = ids.length ? screens.filter((s) => ids.includes(s.id)) : screens
  if (group) list = list.filter((s) => (s.group || "").includes(group))
  if (!list.length) die(`보일 화면이 없습니다. 유저 플로우 이름: ${uniq(screens.map((s) => s.group)).join(" · ")}`)
  console.log(`화면 ${list.length}장 (시안 mvp/kstyle/out/ · 화면에서 숨겨지는 글자도 함께 나올 수 있습니다)`)
  for (const s of list) {
    console.log(`\n## ${s.id} — ${s.title || ""}`)
    console.log(`유저 플로우: ${s.group || "-"}${s.state_of ? ` · ${s.state_of} 화면의 다른 모습(${s.state || ""})` : ""}`)
    console.log(`목적: ${s.purpose || "-"}`)
    const f = path.join(OUT, s.file)
    if (!fs.existsSync(f)) {
      console.log(`화면 HTML 파일이 없습니다: mvp/kstyle/out/${s.file}`)
      continue
    }
    const p = parseScreen(read(f))
    console.log(`보이는 글자: ${p.visible.filter((t, i) => t !== p.visible[i - 1]).join(" / ") || "-"}`)
    const go = uniq(p.links.map((l) => `「${short(l.label, 30)}」→${l.href}`))
    console.log(`가는 곳: ${go.join(" · ") || "-"}`)
    const scripts = sharedFiles().filter((n) => n.endsWith(".js") && p.files.has(n))
    if (scripts.length) console.log(`함께 쓰는 스크립트(눌렀을 때의 모습은 여기 있음): ${scripts.map((n) => `mvp/kstyle/out/${n}`).join(", ")}`)
    console.log(s.policies.length ? "코멘트:" : "코멘트: 없음")
    for (const x of s.policies) {
      const l = linkOf(review, s.id, x)
      const to = filled(l?.quote) ? `기획서: ${l.quote}` : filled(l?.screen_only) ? `이 화면만: ${l.screen_only}` : "연결 없음"
      console.log(`  - ${x}  [${to}]`)
    }
  }
}

// ---- port / port-check ----
const cell = (s) => String(s || "").replace(/\s*\r?\n\s*/g, " ").replace(/\|/g, "\\|").trim()
const rowKey = (screen, rule) => `${screen}\u0000${rule}`
const NO_SCREEN = "(화면 없음)"

// 점검표가 있어야 할 줄 — 화면 코멘트마다 한 줄, 화면 없는 기획서 문장마다 한 줄
function wantedRows(screens, review) {
  const rows = []
  for (const s of screens)
    for (const p of s.policies) {
      const l = linkOf(review, s.id, p)
      rows.push({
        screen: s.id,
        rule: cell(p),
        quote: cell(filled(l?.quote) ? l.quote : filled(l?.screen_only) ? `(이 화면만) ${l.screen_only}` : ""),
        when: (s.group || "").includes("다음 버전") ? "다음 버전" : "",
      })
    }
  for (const x of review.intent_only) if (filled(x.quote)) rows.push({ screen: NO_SCREEN, rule: cell(x.quote), quote: cell(x.quote), when: "" })
  const seen = new Set()
  return rows.filter((r) => !seen.has(rowKey(r.screen, r.rule)) && seen.add(rowKey(r.screen, r.rule)))
}
function readRules() {
  const lines = read(RULES).split("\n")
  const head = lines.findIndex((l) => /^\|\s*화면\s*\|\s*규칙\s*\|/.test(l))
  if (head < 0) die("mvp/kstyle/RULES.md 에서 「| 화면 | 규칙 | …」 표를 찾지 못했습니다 — 파일을 지우고 port 로 다시 만드세요.")
  const rows = []
  let i = head + 1
  for (; i < lines.length && lines[i].trim().startsWith("|"); i++) {
    const body = lines[i].trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "")
    const c = body.split(/(?<!\\)\|/).map((x) => x.trim())
    if (c.every((x) => /^:?-+:?$/.test(x))) continue
    rows.push({ screen: c[0] || "", rule: c[1] || "", quote: c[2] || "", when: c[3] || "", proof: c.slice(4).join("\\|"), line: i + 1 })
  }
  return { rows, after: lines.slice(i).join("\n").trim() }
}

function port() {
  const screens = loadScreens()
  const review = loadReview()
  if (!fs.existsSync(REVIEW)) console.log(`알림: mvp/kstyle/review.json 이 없어 「기획서 문장」 열이 비어 있습니다 — ${SELF} fill 뒤 연결을 채우면 port 를 다시 돌리세요.`)
  const old = fs.existsSync(RULES) ? readRules() : { rows: [], after: "" }
  const had = new Map(old.rows.map((r) => [rowKey(r.screen, r.rule), r]))
  const want = wantedRows(screens, review)
  let added = 0
  const lines = want.map((r) => {
    const o = had.get(rowKey(r.screen, r.rule))
    if (!o) added++
    had.delete(rowKey(r.screen, r.rule))
    return `| ${cell(r.screen)} | ${r.rule} | ${r.quote} | ${o?.when || r.when} | ${o?.proof || ""} |`
  })
  const text = [
    "# 3단계 점검표 — 화면 규칙",
    "",
    `> \`${SELF} port\`가 만든 표입니다. 「언제」와 「확인」 두 열만 채웁니다. 다른 열은 다시 만들 때 덮어씁니다.`,
    `> - 언제: ${WHEN.map((w) => `\`${w}\``).join(" · ")}`,
    "> - 언제가 `지금`이면 확인 열에 `test/….dart · <테스트 이름 일부>`, `4단계`면 4단계로 미루는 이유를 적습니다.",
    `> - 다 채웠으면 \`${SELF} port-check\`로 확인합니다.`,
    "",
    "| 화면 | 규칙 | 기획서 문장 | 언제 | 확인 |",
    "|---|---|---|---|---|",
    ...lines,
    "",
  ].join("\n")
  fs.mkdirSync(KDIR, { recursive: true })
  fs.writeFileSync(RULES, text + (old.after ? `\n${old.after}\n` : ""))
  console.log(`점검표: mvp/kstyle/RULES.md — ${want.length}줄 (새로 ${added}줄, 지움 ${had.size}줄)`)
  for (const r of had.values()) console.log(`  지움: ${r.screen} 「${r.rule}」${r.when || r.proof ? ` — 언제 「${r.when}」 확인 「${r.proof}」` : ""}`)
}

function proofProblem(proof) {
  const m = /^(test\/.+?\.dart)\s*·\s*(.+)$/.exec(proof.replace(/`/g, "").trim())
  if (!m) return "확인 열이 `test/….dart · <테스트 이름 일부>` 꼴이 아닙니다"
  const [, file, rawName] = m
  const name = rawName.trim().replace(/^[「"']|[」"']$/g, "").replace(/\\\|/g, "|")
  const full = path.join(PROJECT, file)
  if (file.split("/").includes("..") || !fs.existsSync(full)) return `테스트 파일이 없습니다: ${file}`
  if (!name || !read(full).includes(name)) return `${file} 안에 「${name}」 이름의 테스트가 없습니다`
  return ""
}
function portCheck() {
  if (!fs.existsSync(RULES)) die(`mvp/kstyle/RULES.md 가 없습니다 — 먼저 ${SELF} port 로 점검표를 만들고 「언제」·「확인」을 채우세요.`)
  const screens = loadScreens()
  const review = loadReview()
  const { rows } = readRules()
  const want = wantedRows(screens, review)
  const wantKeys = new Set(want.map((r) => rowKey(r.screen, r.rule)))
  const haveKeys = new Set(rows.map((r) => rowKey(r.screen, r.rule)))
  const bad = []
  for (const r of want) if (!haveKeys.has(rowKey(r.screen, r.rule))) bad.push(`표에 빠진 줄: ${r.screen} 「${short(r.rule, 60)}」 — port 를 다시 돌리세요`)
  for (const r of rows) {
    const who = `${r.line}째 줄 ${r.screen} 「${short(r.rule, 40)}」`
    if (!wantKeys.has(rowKey(r.screen, r.rule))) bad.push(`${who}: 지금 시안에 없는 코멘트입니다 — port 를 다시 돌리세요`)
    else if (!WHEN.includes(r.when)) bad.push(`${who}: 「언제」가 ${r.when ? `「${r.when}」` : "비어 있음"} — ${WHEN.join("·")} 중 하나를 적으세요`)
    else if (r.when === "지금") {
      const p = proofProblem(r.proof)
      if (p) bad.push(`${who}: ${p}`)
    } else if (r.when === "4단계" && !r.proof) bad.push(`${who}: 4단계로 미루는 이유를 확인 열에 적으세요`)
  }
  if (!bad.length) return console.log(`점검표가 맞습니다 — ${rows.length}줄`)
  console.log(`■ 점검표에서 걸린 것 ${bad.length}개 (mvp/kstyle/RULES.md)`)
  printList(bad)
  console.error("걸린 것이 남아 있어 단계를 끝낼 수 없습니다 — 점검표를 고친 뒤 다시 돌리세요.")
  process.exitCode = 1
}

// ---- 빠진 화면 찾기 (gaps) ----
const QUESTIONS = {
  empty: "처음이라 비어 있으면",
  error: "잘못 넣거나 실패하면",
  confirm: "되돌릴 수 없는 일인가",
  wait: "사용자가 지켜봐야 하는 긴 작업인가(잠깐 기다림은 아님)",
  denied: "카메라·마이크·알림·위치 같은 권한을 거부하면",
  offline: "인터넷이 끊기면",
  leave: "하다가 중간에 나가면",
}
const STATES = "empty|error|confirm|done|progress"
const STATE_ID = new RegExp(`^(.+?)--(${STATES})$`)
const NEW_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const STATE_LINK = new RegExp(`--(${STATES})\\.html(?:[?#]|$)`)
// vendor core/scripts/expand_states.py 와 같은 파생 규칙 — 플러그인을 갱신하면 함께 맞춘다
const TRAIT_STATE = { list_first_use: "empty", form: "error", shares: "done", long_task: "progress" }
const RULE_STATES = ["error", "confirm", "done"]
const STATE_SOURCE = {
  empty: "screens.json 의 traits.list_first_use",
  error: "traits.form 또는 spec_inventory.json 의 규칙(kind rule, state error)",
  done: "traits.shares 또는 spec_inventory.json 의 규칙(kind rule, state done)",
  confirm: "spec_inventory.json 의 규칙(kind rule, state confirm)",
  progress: "screens.json 의 traits.long_task",
}

const isBase = (s) => !s.id.includes("--")
const nextVersion = (s) => (s.group || "").includes("다음 버전")
const gapTargets = (screens) => screens.filter((s) => isBase(s) && !nextVersion(s))

// 답 한 줄을 읽는다. 세 꼴이 아니면 { error }
function parseAnswer(value) {
  if (typeof value !== "string" || !value.trim()) return { error: "빈 답" }
  const text = value.trim()
  const cut = text.indexOf("—")
  const head = (cut < 0 ? text : text.slice(0, cut)).trim()
  const desc = cut < 0 ? "" : text.slice(cut + 1).trim()
  if (head === "없음") return desc ? { kind: "없음", ids: [], desc } : { error: "「없음」에는 이유가 필요합니다(「없음 — <이유>」)" }
  const m = /^(그린다|있음)\s+(.+)$/.exec(head)
  if (!m) return { error: "「그린다 <화면 id>」·「있음 <화면 id>」·「없음 — <이유>」 중 하나가 아닙니다" }
  const list = m[2].split(",").map((x) => x.trim())
  if (list.some((x) => !x || /\s/.test(x))) return { error: "화면 id를 읽지 못했습니다(여럿이면 쉼표로 잇고, 설명은 「 — 」 뒤에 적습니다)" }
  if (m[1] === "그린다") {
    const bad = list.find((x) => !(x.includes("--") ? STATE_ID.test(x) : NEW_ID.test(x)))
    if (bad) return { error: `「${bad}」는 쓸 수 없는 id입니다 — 상태 화면(<기본>--${STATES}) 또는 새 화면 id(영문 소문자·숫자·하이픈)` }
  }
  return { kind: m[1], ids: list, desc }
}
const missingAnswers = (entry) => Object.keys(QUESTIONS).filter((q) => parseAnswer(entry?.[q]).error)

// 지금 모습의 지문. knownGo(답할 때의 가는 곳)에 없던 상태 화면 링크는 max가 더한 한 줄이라 그 글자를 빼고 만든다
function gapSnapshot(screen, knownGo) {
  const f = path.join(OUT, screen.file)
  if (!fs.existsSync(f)) return null
  const p = parseScreen(read(f))
  const added = knownGo ? p.links.filter((l) => STATE_LINK.test(l.href) && !knownGo.includes(l.href)) : []
  const texts = minus(p.texts, added.flatMap((l) => l.words || []))
  return { sig: sha(JSON.stringify([[...texts].sort(), [...screen.policies].sort()])), go: uniq(p.links.map((l) => l.href)).sort() }
}

// 답한 뒤 모습이 바뀌었으면 그 설명, 아니면 ""
function changedSince(screen, entry, review) {
  if (!entry.sig) return "답할 때의 모습이 적혀 있지 않음"
  const known = Array.isArray(entry.go) ? entry.go : []
  const now = gapSnapshot(screen, known)
  if (!now) return `화면 HTML 파일이 없습니다(mvp/kstyle/out/${screen.file})`
  const gone = known.filter((h) => !now.go.includes(h))
  if (now.sig === entry.sig && !gone.length) return ""
  const parts = []
  if (gone.length) parts.push(`없어진 가는 곳 ${gone.join(", ")}`)
  if (now.sig !== entry.sig) {
    const prev = review.seen[screen.id]
    const d = prev && { ...diffScreen(prev, snapshot(screen)), go: [] }
    parts.push(d && [d.textAdd, d.textDel, d.polAdd, d.polDel].some((a) => a.length) ? describe(d) : "바뀜")
  }
  return parts.join(" / ")
}

// 목록(traits·규칙)에서 파생되는 상태 — 기본 화면 id → 상태 이름들
function derivedStates(screens) {
  const f = path.join(OUT, "spec_inventory.json")
  let inv = {}
  if (fs.existsSync(f)) {
    try {
      inv = JSON.parse(read(f))
    } catch (e) {
      die(`mvp/kstyle/out/spec_inventory.json 을 읽지 못했습니다: ${e.message}`)
    }
  }
  const base = screens.filter(isBase)
  const states = new Map(base.map((s) => [s.id, Object.entries(TRAIT_STATE).filter(([k]) => s.traits?.[k]).map(([, v]) => v)]))
  const notes = []
  for (const it of Array.isArray(inv.items) ? inv.items : []) {
    if (it.kind !== "rule" || !it.target) continue
    const st = it.state || "error"
    if (!RULE_STATES.includes(st)) notes.push(`규칙 ${it.id}: state ${st} 는 쓸 수 없습니다(${RULE_STATES.join("·")}) — max가 실패합니다`)
    else if (!states.has(it.target)) notes.push(`규칙 ${it.id}: 없는 화면 ${it.target} 을 가리킵니다 — max가 실패합니다`)
    else if (!states.get(it.target).includes(st)) states.get(it.target).push(st)
  }
  return { states, notes }
}

function gapsFill() {
  const screens = loadScreens()
  const review = loadReview()
  const unknown = ids.filter((id) => !screens.some((s) => s.id === id))
  if (unknown.length) die(`이런 화면 id가 없습니다: ${unknown.join(", ")}`)
  const targets = gapTargets(screens)
  let added = 0
  for (const s of targets)
    if (!review.gaps[s.id]) {
      review.gaps[s.id] = { sig: "", ...Object.fromEntries(Object.keys(QUESTIONS).map((q) => [q, ""])) }
      added++
    }
  const gone = Object.keys(review.gaps).filter((k) => !screens.some((s) => s.id === k && isBase(s)))
  for (const k of gone) delete review.gaps[k]
  saveReview(review)
  console.log(`빠진 화면 찾기 — 대상 ${targets.length}장 (빈 항목 ${added}개 추가, 사라진 화면 ${gone.length}개 삭제)`)

  const group = values.get("--group")
  let list = ids.length ? targets.filter((s) => ids.includes(s.id)) : targets
  if (group) list = list.filter((s) => (s.group || "").includes(group))
  if (!list.length) die(`대상 화면이 없습니다(상태 화면과 「다음 버전」 화면은 대상이 아닙니다). 유저 플로우 이름: ${uniq(targets.map((s) => s.group)).join(" · ")}`)
  const open = []
  const changed = []
  for (const s of list) {
    const entry = review.gaps[s.id]
    const miss = missingAnswers(entry)
    const who = `${s.id} 「${s.title || ""}」`
    if (miss.length) open.push(`${who}: ${miss.length === Object.keys(QUESTIONS).length ? "일곱 질문 모두" : miss.join("·")}`)
    else {
      const c = changedSince(s, entry, review)
      if (c) changed.push(`${who}: ${c}`)
    }
  }
  if (open.length) {
    console.log(`\n■ 답이 덜 된 화면 ${open.length}개`)
    printList(open)
    console.log("  질문:")
    for (const [q, text] of Object.entries(QUESTIONS)) console.log(`    ${q} — ${text}`)
    console.log("  답: 「그린다 <화면 id>」·「있음 <화면 id>」·「없음 — <이유>」")
    console.log(`  할 일: show <id>로 화면을 읽고 {"<화면 id>": {"empty": "…", …}} 파일을 만들어 ${SELF} gaps-set <파일.json>`)
  }
  if (changed.length) {
    console.log(`\n■ 답한 뒤 모습이 바뀐 화면 ${changed.length}개 (답은 그대로 있습니다)`)
    printList(changed)
    console.log(`  할 일: 답이 그대로 맞으면 ${SELF} gaps-ok <id…> "<이유>", 아니면 gaps-set 으로 고칩니다`)
  }
  if (!open.length && !changed.length) console.log("답이 덜 되었거나 모습이 바뀐 화면이 없습니다")
}

// gaps-set · gaps-ok 가 답할 수 있는 화면인지 — 아니면 거절 이유
function notTarget(screens, id) {
  const s = screens.find((x) => x.id === id)
  if (!s) return `${id}: 이런 화면 id가 없습니다`
  if (!isBase(s)) return `${id}: 상태 화면은 대상이 아닙니다(기본 화면에 답합니다)`
  if (nextVersion(s)) return `${id}: 「다음 버전」 화면은 대상이 아닙니다`
  if (!fs.existsSync(path.join(OUT, s.file))) return `${id}: 화면 HTML 파일이 없습니다(mvp/kstyle/out/${s.file})`
  return ""
}

function gapsSet() {
  if (ids.length !== 1) die(`쓰는 법: ${SELF} gaps-set <파일.json>`)
  if (!fs.existsSync(ids[0])) die(`파일이 없습니다: ${ids[0]}`)
  let input
  try {
    input = JSON.parse(read(ids[0]))
  } catch (e) {
    die(`${ids[0]} 을 읽지 못했습니다(JSON 형식 오류): ${e.message}`)
  }
  const isObject = (x) => x && typeof x === "object" && !Array.isArray(x)
  if (!isObject(input) || !Object.keys(input).length) die('파일은 {"<화면 id>": {"empty": "…", …}} 꼴이어야 합니다')
  const screens = loadScreens()
  const review = loadReview()
  const refused = []
  for (const [id, answers] of Object.entries(input)) {
    const no = notTarget(screens, id)
    if (no) refused.push(no)
    else if (!isObject(answers) || !Object.keys(answers).length) refused.push(`${id}: 질문과 답이 없습니다`)
    else
      for (const [q, v] of Object.entries(answers)) {
        if (!(q in QUESTIONS)) {
          refused.push(`${id}: 모르는 질문 「${q}」 — ${Object.keys(QUESTIONS).join("·")}`)
          continue
        }
        const a = parseAnswer(v)
        if (a.error) {
          refused.push(`${id}.${q}: ${a.error}`)
          continue
        }
        for (const x of a.ids) {
          if (a.kind === "있음" && !screens.some((s) => s.id === x))
            refused.push(`${id}.${q}: 「있음」의 화면 ${x} 이(가) screens.json 에 없습니다 — 아직 없으면 「그린다 ${x}」`)
          const st = a.kind === "그린다" && STATE_ID.exec(x)
          if (st && !screens.some((s) => s.id === st[1] && isBase(s))) refused.push(`${id}.${q}: ${x} 의 기본 화면 ${st[1]} 이(가) screens.json 에 없습니다`)
        }
      }
  }
  if (refused.length) die(`적지 않았습니다 — 아래를 거절해 아무것도 쓰지 않았습니다\n  - ${refused.join("\n  - ")}`)
  const partial = []
  for (const [id, answers] of Object.entries(input)) {
    const { ok_note, ok_date, ...old } = review.gaps[id] || {}
    const entry = { sig: "", ...old }
    for (const [q, v] of Object.entries(answers)) entry[q] = v.trim()
    if (missingAnswers(entry).length) partial.push(id)
    else Object.assign(entry, gapSnapshot(screens.find((s) => s.id === id)))
    review.gaps[id] = entry
  }
  saveReview(review)
  console.log(`답을 적었습니다: 화면 ${Object.keys(input).length}개`)
  if (partial.length) console.log(`일곱 답이 다 차지 않은 화면 ${partial.length}개: ${partial.join(", ")}`)
}

function gapsOk() {
  const reason = ids.length > 1 ? ids[ids.length - 1].replace(/\s+/g, " ").trim() : ""
  const screens = loadScreens()
  if (!reason || screens.some((s) => s.id === reason)) die(`이유가 필요합니다: ${SELF} gaps-ok <id…> "<한 줄 이유>"`)
  const review = loadReview()
  const list = uniq(ids.slice(0, -1))
  const refused = []
  for (const id of list) {
    const no = notTarget(screens, id)
    if (no) refused.push(no)
    else if (missingAnswers(review.gaps[id]).length) refused.push(`${id}: 일곱 답이 다 차 있지 않습니다(${missingAnswers(review.gaps[id]).join("·")}) — gaps-set 으로 먼저 답합니다`)
  }
  if (refused.length) die(`적지 않았습니다 — 아래를 거절해 아무것도 쓰지 않았습니다\n  - ${refused.join("\n  - ")}`)
  for (const id of list) Object.assign(review.gaps[id], gapSnapshot(screens.find((s) => s.id === id)), { ok_note: reason, ok_date: today() })
  saveReview(review)
  console.log(`다시 본 것으로 적었습니다: ${list.join(", ")}`)
}

function gapsCheck() {
  const screens = loadScreens()
  const review = loadReview()
  const drawn = flags.has("--drawn")
  const { states, notes } = derivedStates(screens)
  const targets = gapTargets(screens)
  const exists = (id) => screens.some((s) => s.id === id)
  const open = []
  const changed = []
  const missingThere = []
  const notDerived = []
  const notDrawn = []
  const named = new Set() // 「그린다」·「있음」에 나온 화면
  const more = new Map() // 더 그릴 화면 id → {group, why[]}
  for (const s of targets) {
    const entry = review.gaps[s.id]
    const miss = missingAnswers(entry)
    if (miss.length) open.push(`${s.id} 「${s.title || ""}」: ${miss.length === Object.keys(QUESTIONS).length ? "일곱 질문 모두" : miss.join("·")}`)
    else {
      const c = changedSince(s, entry, review)
      if (c) changed.push(`${s.id}: ${c}`)
    }
    for (const q of Object.keys(QUESTIONS)) {
      const a = parseAnswer(entry?.[q])
      if (a.error) continue
      for (const x of a.ids) {
        named.add(x)
        const at = `${s.id}.${q}`
        if (a.kind === "있음") {
          if (!exists(x)) missingThere.push(`${at}: 「있음 ${x}」인데 screens.json 에 없음`)
          continue
        }
        const st = STATE_ID.exec(x)
        if (st && !states.has(st[1])) notDerived.push(`${at}: 「그린다 ${x}」의 기본 화면 ${st[1]} 이 없음`)
        else if (st && !states.get(st[1]).includes(st[2])) notDerived.push(`${at}: 「그린다 ${x}」 — ${STATE_SOURCE[st[2]]} 에 표시가 없음`)
        if (!more.has(x)) more.set(x, { group: s.group || "-", why: [] })
        more.get(x).why.push(`${s.id} · ${QUESTIONS[q]}${a.desc ? ` — ${a.desc}` : ""}`)
      }
    }
  }
  if (drawn)
    for (const x of more.keys()) {
      const s = screens.find((y) => y.id === x)
      if (!s) notDrawn.push(`${x}: screens.json 에 없음`)
      else if (!fs.existsSync(path.join(OUT, s.file))) notDrawn.push(`${x}: 화면 HTML 파일이 없음(mvp/kstyle/out/${s.file})`)
    }
  const unasked = []
  const tooMany = []
  for (const s of screens.filter(isBase)) {
    const list = states.get(s.id)
    if (!nextVersion(s)) for (const st of list) if (!named.has(`${s.id}--${st}`)) unasked.push(`${s.id}--${st}: ${STATE_SOURCE[st]} 때문에 그려지는데 어느 답에도 없음`)
    if (list.length > 2) tooMany.push(`${s.id}: 상태 ${list.length}개(${list.join("·")})`)
  }
  const groups = [
    ["답이 빈 화면", open, `${SELF} gaps 로 확인하고 gaps-set 으로 답합니다`],
    ["답한 뒤 모습이 바뀐 화면", changed, `답이 맞으면 ${SELF} gaps-ok <id…> "<이유>", 아니면 gaps-set 으로 고칩니다`],
    ["「있음」의 화면이 없음", missingThere, "있는 화면 id로 고치거나 「그린다」·「없음 — <이유>」로 바꿉니다"],
    ["max가 그리지 않을 「그린다」", notDerived, "루트 out/ 의 screens.json(traits)·spec_inventory.json(규칙)에 표시를 더하고 다시 import 합니다"],
    ["답에 없는 상태 화면", unasked, "그 화면의 답에 「그린다 <id>」(이미 있으면 「있음 <id>」)를 적거나, 필요 없으면 traits·규칙에서 뺍니다"],
    ["상태가 셋 이상인 화면", tooMany, "K-스타일은 화면마다 상태 2개까지입니다 — 일부를 별도 화면(새 화면 id로 「그린다」)으로 나누고 traits·규칙에서 뺍니다"],
    ["답대로 그려지지 않은 화면", notDrawn, "루트 out/ 에 그 화면을 그려 screens.json 에 넣고 다시 import 합니다"],
  ]
  const total = groups.reduce((n, [, items]) => n + items.length, 0)
  if (flags.has("--counts")) return console.log(`  빠진 화면 검사: 걸린 것 ${total}개 (목록: ${SELF} gaps-check${drawn ? " --drawn" : ""})`)
  for (const [name, items, fix] of groups) {
    if (!items.length) continue
    console.log(`\n■ ${name} ${items.length}개`)
    printList(items)
    console.log(`  할 일: ${fix}`)
  }
  if (notes.length) console.log("")
  notes.forEach((x) => console.log(`알림: ${x}`))
  if (total) {
    console.log(`\n빠진 화면 검사에서 걸린 것이 ${total}개 있습니다.`)
    process.exitCode = 1
    return
  }
  console.log(`더 그릴 화면 ${more.size}장${drawn && more.size ? " (모두 그려져 있음)" : ""}`)
  for (const group of uniq(screens.map((s) => s.group || "-"))) {
    const list = [...more].filter(([, v]) => v.group === group)
    if (!list.length) continue
    console.log(`\n[${group}]`)
    for (const [id, v] of list) console.log(`  - ${id}: ${v.why.join(" / ")}`)
  }
}

const USAGE =
  "쓰는 법: kstyle-rules.mjs check [--gate] [--all] [--counts] | ack <id…> --rule|--wording|--look|--audit \"<이유>\" | fill |\n" +
  "        show [--group <유저 플로우 이름 일부>] [<id…>] | port | port-check [--all] |\n" +
  "        gaps [--group …] [<id…>] | gaps-set <파일.json> | gaps-ok <id…> \"<이유>\" | gaps-check [--drawn] [--all]   (공통: --project <폴더>)\n" +
  "명령마다 하는 일은 이 파일 상단 주석에 있습니다."
const COMMANDS = { check, ack, fill, show, port, "port-check": portCheck, gaps: gapsFill, "gaps-set": gapsSet, "gaps-ok": gapsOk, "gaps-check": gapsCheck }
try {
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") console.log(USAGE)
  else if (!COMMANDS[cmd]) die(`모르는 명령: ${cmd}\n${USAGE}`)
  else if (argError) die(`${argError}\n${USAGE}`)
  else {
    setPaths()
    COMMANDS[cmd]()
  }
} catch (e) {
  if (!(e instanceof Stop)) throw e
  console.error(e.message)
  process.exitCode = 1
}
