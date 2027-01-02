#!/usr/bin/env node
// kstyle-flow.mjs — 2단계 시안(mvp/kstyle/out/)으로 「전체 사용자 플로우 시안」 페이지를 만들고, 고치기 전 화면을 쌓는다.
// Node 18 이상, 의존 없음. 틀은 옆의 kstyle-flow.html.
//
// 저장 위치는 모두 mvp/kstyle/flow/ 다(out/ 에는 아무것도 더하지 않는다 — 지문과 3단계가 out/ 만 본다).
//   flow.json           기록 — 화면마다 번호(한 번 정하면 안 바뀜)·설명·이전 버전
//   old/<id>.<n>.html   이전 버전. old/css-<8자>/ 에 그때의 CSS·JS, old/assets/<8자>.<확장자> 에 그 화면이 쓰던 사진
//   index.html          만들어지는 페이지. 보기: python3 -m http.server -d mvp/kstyle <포트> → http://localhost:<포트>/flow/
//
// 기록은 kstyle-run.mjs import 가 out/ 을 바꾸기 직전에 한다(--same · --also 는 거기 상단 주석).
//
// 앱을 만든 뒤의 시안 — 화면을 바꾸기 전에 같은 형식의 시안으로 먼저 볼 때 쓴다(3-kstyle-port.md §2.5.6).
//   mvp/kstyle/drafts/<주제>/ 아래에 work/(고치는 곳) · out/(마지막으로 저장한 것) · flow/(위와 같음)를 둔다. 2단계 기록은 건드리지 않는다.
//
// 명령 (프로젝트 최상위에서; --project <폴더>로 다른 프로젝트를 가리킬 수 있음):
//   build                       페이지를 다시 만든다. 기록이 없으면 지금 out/ 을 처음 상태로 적는다.
//   note <id> "<한 줄>"         화면의 지금 버전(뺀 화면이면 뺀 이유)에 무엇을 왜 바꿨는지 적고 다시 만든다.
//   draft <주제> [<id,…>]        2단계 화면(또는 고른 화면만)을 work/ 에 복사한다. 지금 앱과 같게 고친 뒤 save 한 것이 처음 상태다.
//   save <주제> [--same] [--also <id,…>]   work/ 를 저장한다 — 바뀐 화면이 수정안·추가안으로 쌓인다.
//   done <주제> "<묶음 이름의 앞부분>" [--undo]   검토와 구현이 끝난 묶음을 흐리게 한다. 그 묶음의 화면을 다시 고쳐 저장하면 저절로 풀린다.
//   list                        이번에 바뀐 화면(수정안·추가안·되살린 화면·뺀 화면)과 설명 없는 것.
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const HERE = path.dirname(fileURLToPath(import.meta.url))

// root — out/ 과 flow/ 가 들어 있는 폴더(mvp/kstyle 또는 mvp/kstyle/drafts/<주제>)
function paths(root) {
  const flow = path.join(root, "flow")
  return { out: path.join(root, "out"), flow, json: path.join(flow, "flow.json") }
}
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex")
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))
  } catch (e) {
    throw new Error(`${file} 을(를) 읽지 못했습니다: ${e.message}`)
  }
}

// out/assets 의 파일 — 긴 이름부터(바꿔 쓸 때 짧은 이름이 앞부분만 먼저 걸리지 않게)
function assetFiles(out, rel = "") {
  const dir = path.join(out, "assets", rel)
  if (!fs.existsSync(dir)) return []
  const found = fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? assetFiles(out, `${rel}${e.name}/`) : [rel + e.name],
  )
  return found.sort((a, b) => b.length - a.length)
}

// 화면을 유저 플로우(groups) 순서로. 상태 화면(state_of 또는 <id>--…)은 screens.json 어디에 있든 원래 화면 바로 뒤.
// sig 는 모습의 지문 — HTML과 그 화면이 쓰는 사진 내용
function readScreens(out) {
  const meta = readJson(path.join(out, "screens.json"))
  if (!Array.isArray(meta.screens)) throw new Error(`${out}/screens.json 에 screens 목록이 없습니다`)
  const originOf = (s) => s.state_of || (s.id.includes("--") ? s.id.split("--")[0] : "")
  const roots = new Set(meta.screens.filter((s) => !originOf(s)).map((s) => s.id))
  const isState = (s) => roots.has(originOf(s))
  const base = meta.screens.filter((s) => !isState(s))
  const groupOf = (s) => s.group || "기타"
  const groups = [...new Set([...(meta.groups || []), ...base.map(groupOf)])]
  const list = groups.flatMap((group) =>
    base.filter((s) => groupOf(s) === group).flatMap((b) =>
      [b, ...meta.screens.filter((x) => isState(x) && originOf(x) === b.id)].map((s) => {
        const file = s.file || `screens/${s.id}.html`
        return { ...s, group, file, origin: s === b ? "" : b.id, html: fs.readFileSync(path.join(out, file)) }
      }),
    ),
  )
  const files = assetFiles(out)
  for (const s of list) {
    const text = s.html.toString("utf8")
    s.assets = files.filter((f) => text.includes(`../assets/${f}`))
    s.sig = sha([sha(s.html), ...s.assets.map((f) => `${f} ${sha(fs.readFileSync(path.join(out, "assets", f)))}`)].join("\n"))
  }
  return { meta, list }
}

// ---- 이전 버전 남기기 ----

const assetNames = (out) => fs.readdirSync(out).filter((f) => /\.(css|js)$/.test(f)).sort()

// 그때의 CSS·JS를 내용 해시 폴더에 한 번만 복사한다
function keepAssets(out, flowDir) {
  const names = assetNames(out)
  const h = sha(names.map((f) => `${f}\n${sha(fs.readFileSync(path.join(out, f)))}`).join("\n"))
  const dir = `css-${h.slice(0, 8)}`
  const to = path.join(flowDir, "old", dir)
  if (!fs.existsSync(to)) {
    fs.mkdirSync(to, { recursive: true })
    for (const f of names) {
      const src = fs.readFileSync(path.join(out, f))
      const moved = f.endsWith(".css") ? src.toString("utf8").replace(/url\((['"]?)(?!data:|https?:|\/|#)(?:\.\/)?/g, "url($1../../../out/") : src
      fs.writeFileSync(path.join(to, f), moved)
    }
  }
  return dir
}

// 화면 하나를 old/ 에 남긴다 — CSS·JS와 사진은 그때 것을 복사해 가리킨다
function snapshot(flowDir, out, screen, cssDir) {
  const { id, html, assets } = screen
  let n = 1
  while (fs.existsSync(path.join(flowDir, "old", `${id}.${n}.html`))) n++
  const file = `old/${id}.${n}.html`
  let text = html.toString("utf8").replace(/((?:src|href)=["'])\.\.\/([^"'/]+\.(?:css|js))(?=["'?])/g, `$1${cssDir}/$2`)
  for (const f of assets) {
    const data = fs.readFileSync(path.join(out, "assets", f))
    const name = sha(data).slice(0, 8) + path.extname(f)
    fs.mkdirSync(path.join(flowDir, "old", "assets"), { recursive: true })
    fs.writeFileSync(path.join(flowDir, "old", "assets", name), data)
    text = text.replaceAll(`../assets/${f}`, `assets/${name}`)
  }
  text = text
    .replaceAll("../assets/", "../../out/assets/") // 원래부터 없던 파일
    .replace(/(href=["'])(?![./#])([^"':?#/]+\.html)/g, "$1../../out/screens/$2")
  fs.writeFileSync(path.join(flowDir, file), text)
  return file
}

// ---- 기록 ----

// src(새 out)와 지금 mvp/kstyle/out 을 비교해 flow.json 과 old/ 에 적는다. out 을 바꾸기 전에 부른다. 반환: 알릴 말
export function recordFlow(root, src, { same = false, also = [] } = {}) {
  const p = paths(root)
  const next = readScreens(src)
  const hasPrev = fs.existsSync(path.join(p.out, "screens.json"))
  const prev = hasPrev ? readScreens(p.out) : next
  const flow = fs.existsSync(p.json) ? readJson(p.json) : { round: 1, screens: {} }
  const fresh = !fs.existsSync(p.json)
  const before = new Map(prev.list.map((s) => [s.id, s]))
  const after = new Map(next.list.map((s) => [s.id, s]))
  for (const id of also) if (!before.has(id) || !after.has(id)) throw new Error(`--also: ${unknownId(id, [...after.keys()])}`)

  let no = Math.max(0, ...Object.values(flow.screens).map((r) => r.no))
  const register = (s, kind) => (flow.screens[s.id] ||= { no: ++no, kind, note: "", round: flow.round, revs: [] })
  prev.list.forEach((s) => register(s, fresh ? "base" : "add")) // 기록에 없던 화면도 비교 전에 번호를 준다

  const changed = next.list.filter((s) => before.has(s.id) && before.get(s.id).sig !== s.sig)
  const added = next.list.filter((s) => !before.has(s.id))
  const removed = prev.list.filter((s) => !after.has(s.id))
  const cssFiles = hasPrev
    ? assetNames(p.out).filter((f) => !fs.existsSync(path.join(src, f)) || !fs.readFileSync(path.join(src, f)).equals(fs.readFileSync(path.join(p.out, f))))
    : []
  const different = changed.length + added.length + removed.length + cssFiles.length > 0
  if (different && !same) flow.round++
  const round = flow.round
  const says = []

  fs.mkdirSync(path.join(p.flow, "old"), { recursive: true })
  let assets
  const prevAssets = () => (assets ||= keepAssets(p.out, p.flow))
  const revise = (s, cssDir) => {
    const r = flow.screens[s.id]
    r.revs.push({ file: snapshot(p.flow, p.out, s, cssDir), title: s.title, purpose: s.purpose, note: r.note, round: r.round })
    Object.assign(r, { note: "", round })
  }

  if (!same) changed.forEach((s) => revise(before.get(s.id), prevAssets()))
  for (const id of also) {
    if (!same && changed.some((s) => s.id === id)) continue
    const r = flow.screens[id]
    if (!different && r.round === round && r.revs.length) says.push(`${id}: 이번 수정안이 이미 있어 더하지 않았습니다`)
    // 공통 CSS가 바뀐 import 뒤에 따로 부른 --also 는 그 import 전의 CSS로 남긴다
    else revise(before.get(id), !cssFiles.length && flow.cssRound === round ? flow.prevCss : prevAssets())
  }
  if (cssFiles.length && !same) {
    Object.assign(flow, { prevCss: prevAssets(), cssRound: round })
    if (!also.length) says.push(`${cssFiles.join("·")}가 바뀌어 모든 화면의 모습이 함께 바뀌었습니다. 수정안으로 남길 화면이 있으면 kstyle-run.mjs import --also <id,…>`)
  }
  for (const s of removed) {
    const i = prev.list.indexOf(s)
    const left = prev.list[i - 1]
    if (flow.screens[s.id])
      flow.screens[s.id].removed = {
        file: snapshot(p.flow, p.out, s, prevAssets()), sig: s.sig, title: s.title, purpose: s.purpose,
        group: s.group, after: left?.group === s.group ? left.id : "", note: "", round,
      }
  }
  for (const s of added) {
    const r = flow.screens[s.id]
    if (!r?.removed) continue
    const gone = r.removed // 되살리기 — 모습이 달라졌으면 뺄 때 모습이 이전 버전이 된다
    if (!same && gone.sig !== s.sig) {
      r.revs.push({ file: gone.file, title: gone.title, purpose: gone.purpose, note: r.note, round: r.round })
      Object.assign(r, { note: "", round })
    } else fs.rmSync(path.join(p.flow, gone.file), { force: true })
    r.back = round
    delete r.removed
  }
  next.list.forEach((s) => register(s, "add"))
  if (!same && flow.done) {
    const reopened = flow.done.filter((g) => [...changed, ...added, ...also.map((id) => after.get(id))].some((s) => s.group === g))
    flow.done = flow.done.filter((g) => !reopened.includes(g))
    reopened.forEach((g) => says.push(`「${g}」에 다시 볼 화면이 생겨 「검토 끝」 표시를 풀었습니다`))
  }

  fs.writeFileSync(p.json + ".tmp", JSON.stringify(flow, null, 2) + "\n")
  fs.renameSync(p.json + ".tmp", p.json)
  return says
}

// ---- 페이지 ----

// 화면 순서대로, 뺀 화면은 있던 자리에 — 화면마다 versions(맨 처음 → 지금)
function model(root) {
  const p = paths(root)
  const flow = readJson(p.json)
  const { meta, list } = readScreens(p.out)
  const version = ({ file, title, purpose, note }) => ({ file, title, purpose, note })
  const screens = list.map((s) => {
    const r = flow.screens[s.id]
    return {
      id: s.id, no: r.no, kind: r.kind, group: s.group, origin: s.origin, policies: s.policies || [], branches: s.branches || [],
      versions: [...r.revs.map(version), { file: `../out/${s.file}`, title: s.title, purpose: s.purpose, note: r.note }],
    }
  })
  const gone = Object.entries(flow.screens)
    .filter(([, r]) => r.removed)
    .map(([id, r]) => ({
      id, no: r.no, kind: r.kind, group: r.removed.group, after: r.removed.after, removed: true, policies: [], branches: [],
      versions: [...r.revs.map(version), version(r.removed)],
    }))
    .sort((a, b) => a.no - b.no)
  while (gone.length) {
    const i = Math.max(0, gone.findIndex((e) => !e.after || screens.some((s) => s.id === e.after)))
    const [e] = gone.splice(i, 1)
    let at = screens.findIndex((s) => s.id === e.after)
    if (at >= 0) while (screens[at + 1]?.origin === e.after) at++
    else {
      const first = screens.findIndex((s) => s.group === e.group)
      at = first < 0 ? screens.length - 1 : first - 1
    }
    screens.splice(at + 1, 0, e)
  }
  const extra = (f) => {
    const file = path.join(p.out, f)
    return fs.existsSync(file) ? readJson(file) : null
  }
  return {
    title: root.includes(`${path.sep}drafts${path.sep}`) ? meta.title : "", screens, done: flow.done || [], round: flow.round, cssChanged: flow.cssRound === flow.round, changes: roundChanges(flow, screens),
    guides: [["색 · 글자 · 여백", "foundation.html"], ["버튼 · 입력칸 같은 부품", "components.html"]]
      .filter(([, f]) => fs.existsSync(path.join(p.out, f))).map(([title, f]) => [title, `../out/${f}`]),
    story: meta.story, people: meta.people || [], decisions: extra("decisions.json")?.items || [], palettes: extra("palettes.json"),
  }
}

function roundChanges(flow, screens) {
  return screens.flatMap((s) => {
    const r = flow.screens[s.id]
    const k = s.versions.length - 1
    const row = (type, label) => [{ type, label, id: s.id, k, title: s.versions[k].title, note: s.versions[k].note }]
    if (r.removed) return r.removed.round === flow.round ? row("뺀 화면", `${r.no}`) : []
    if (r.round === flow.round && r.revs.length) return row("수정안", `${r.no}-${k}`)
    if (r.round === flow.round && r.kind === "add") return row("추가안", `${r.no}`)
    return r.back === flow.round ? row("되살린 화면", `${r.no}`) : []
  })
}

export function buildFlow(root) {
  const p = paths(root)
  const data = JSON.stringify(model(root)).replace(/</g, "\\u003c")
  const page = path.join(p.flow, "index.html")
  fs.writeFileSync(page, fs.readFileSync(path.join(HERE, "kstyle-flow.html"), "utf8").replace("__DATA__", () => data))
  return page
}

export function listFlow(root) {
  const m = model(root)
  const lines = [m.changes.length ? `이번에 바뀐 화면 ${m.changes.length}개` : "이번에 바뀐 화면: 없음"]
  for (const c of m.changes) lines.push(`  ${c.type}  ${c.label}  ${c.title} (${c.id}) — ${c.note || "설명 없음"}`)
  if (m.cssChanged) lines.push("  모든 화면의 공통 모양(CSS·JS)이 함께 바뀜")
  if (m.changes.some((c) => !c.note)) lines.push(`설명 적기: node .claude/scripts/kstyle-flow.mjs note <id> "무엇을 왜 바꿨는지 한 줄"${m.title ? ` --draft ${path.basename(root)}` : ""}`)
  return lines.join("\n")
}

// ---- note · 명령 ----

function distance(a, b) {
  let row = [...Array(b.length + 1).keys()]
  for (let i = 1; i <= a.length; i++)
    row = row.reduce((out, _, j) => (j ? [...out, Math.min(out[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]))] : [i]), [])
  return row[b.length]
}
function unknownId(id, ids) {
  const near = ids.filter((x) => x.includes(id) || id.includes(x))
  const best = near.length ? near : [...ids].sort((a, b) => distance(id, a) - distance(id, b)).slice(0, 3)
  return `「${id}」 화면이 없습니다. 비슷한 id: ${best.join(", ")}`
}

function note(root, id, text) {
  if (!id || !text) throw new Error('쓰는 법: kstyle-flow.mjs note <id> "<한 줄>"')
  const p = paths(root)
  recordFlow(root, p.out)
  const flow = readJson(p.json)
  const r = flow.screens[id]
  if (!r) throw new Error(unknownId(id, Object.keys(flow.screens)))
  ;(r.removed || r).note = text
  fs.writeFileSync(p.json, JSON.stringify(flow, null, 2) + "\n")
  buildFlow(root)
  console.log(`설명 저장: ${id} — ${text}`)
}

function done(root, prefix, undo) {
  if (!prefix) throw new Error('쓰는 법: kstyle-flow.mjs done <주제> "<묶음 이름의 앞부분>" [--undo]')
  const p = paths(root)
  const groups = [...new Set(readScreens(p.out).list.map((s) => s.group))]
  const hit = groups.filter((g) => g.startsWith(prefix))
  if (hit.length !== 1) throw new Error(`「${prefix}」(으)로 시작하는 묶음이 ${hit.length}개입니다. 지금 묶음: ${groups.join(" / ")}`)
  const flow = readJson(p.json)
  const rest = (flow.done || []).filter((g) => groups.includes(g) && g !== hit[0])
  flow.done = undo ? rest : [...rest, hit[0]]
  fs.writeFileSync(p.json, JSON.stringify(flow, null, 2) + "\n")
  buildFlow(root)
  console.log(`${undo ? "다시 엶" : "검토 끝"}: ${hit[0]}`)
}

// 2단계 화면을 시안의 work/ 로. 화면을 골랐으면 그 화면과 거기 쓰인 사진만
function startDraft(from, root, ids) {
  if (fs.existsSync(root)) throw new Error(`이미 있는 시안입니다: ${root} — 이어서 고치려면 work/ 를 고치고 save 하세요`)
  const { meta, list } = readScreens(from)
  for (const id of ids) if (!list.some((s) => s.id === id)) throw new Error(unknownId(id, list.map((s) => s.id)))
  const picked = list.filter((s) => !ids.length || ids.includes(s.id))
  const copy = (f) => {
    const to = path.join(root, "work", f)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.copyFileSync(path.join(from, f), to)
  }
  const css = assetNames(from).filter((f) => f.endsWith(".css")).map((f) => fs.readFileSync(path.join(from, f), "utf8")).join("\n")
  const shared = assetFiles(from).filter((f) => css.includes(`assets/${f}`))
  const files = [...assetNames(from), ...picked.map((s) => s.file), ...[...new Set([...shared, ...picked.flatMap((s) => s.assets)])].map((f) => `assets/${f}`)]
  if (fs.existsSync(path.join(from, "palettes.json"))) files.push("palettes.json")
  files.forEach(copy)
  const keep = new Set(picked.map((s) => s.id))
  const screens = meta.screens.filter((s) => keep.has(s.id))
  const groups = (meta.groups || []).filter((g) => picked.some((s) => s.group === g))
  fs.writeFileSync(path.join(root, "work", "screens.json"), JSON.stringify({ title: `${path.basename(root)} 시안`, groups, screens }, null, 2) + "\n")
  console.log(`시안 준비: ${path.join(root, "work")} (화면 ${screens.length}장)\n다음: 지금 앱과 같은 모습으로 고친 뒤 kstyle-flow.mjs save ${path.basename(root)}`)
}

function saveDraft(root, options) {
  const work = path.join(root, "work")
  if (!fs.existsSync(path.join(work, "screens.json"))) throw new Error(`${work}/screens.json 이 없습니다 — 먼저 kstyle-flow.mjs draft <주제>`)
  const p = paths(root)
  const says = recordFlow(root, work, options) // 실패하면 out/ 을 지우지 않는다
  fs.rmSync(p.out, { recursive: true, force: true })
  fs.cpSync(work, p.out, { recursive: true })
  says.forEach((x) => console.log(`알림: ${x.replace("kstyle-run.mjs import", `kstyle-flow.mjs save ${path.basename(root)}`)}`))
  console.log(`시안 페이지: ${buildFlow(root)}\n${listFlow(root)}`)
}

const USAGE = `쓰는 법: kstyle-flow.mjs build | note <id> "<한 줄>" | list   (앱을 만든 뒤의 시안이면 뒤에 --draft <주제>)
        kstyle-flow.mjs draft <주제> [<id,…>] | save <주제> [--same] [--also <id,…>] | done <주제> "<묶음>" [--undo]   (공통: --project <폴더>)`

function main(args) {
  const take = (name) => {
    const i = args.indexOf(name)
    return i >= 0 ? args.splice(i, 2)[1] || "" : ""
  }
  const kstyle = path.join(path.resolve(take("--project") || path.join(HERE, "..", "..")), "mvp", "kstyle")
  const also = take("--also").split(",").filter(Boolean)
  let topic = take("--draft")
  const [cmd, ...rest] = args
  if (!["build", "note", "list", "draft", "save", "done"].includes(cmd)) throw new Error(USAGE)
  if (["draft", "save", "done"].includes(cmd)) {
    topic = rest[0]
    if (!topic) throw new Error(USAGE)
  }
  if (topic && (/[\\/\s]/.test(topic) || /^[.-]/.test(topic))) throw new Error("주제는 폴더 이름으로 씁니다 — 띄어쓰기와 / 없이, . 이나 - 로 시작하지 않게 적습니다")
  const root = topic ? path.join(kstyle, "drafts", topic) : kstyle
  const missing = (dir) => !fs.existsSync(path.join(dir, "out", "screens.json"))
  if (cmd !== "save" && missing(cmd === "draft" ? kstyle : root))
    throw new Error(topic && cmd !== "draft" ? `저장한 시안이 없습니다: ${root} — 먼저 kstyle-flow.mjs save ${topic}` : "mvp/kstyle/out/screens.json 이 없습니다 — 먼저 kstyle-run.mjs import 로 시안을 가져오세요.")
  if (cmd === "draft") return startDraft(path.join(kstyle, "out"), root, (rest[1] || "").split(",").filter(Boolean))
  if (cmd === "save") return saveDraft(root, { same: args.includes("--same"), also })
  if (cmd === "note") return note(root, rest[0], rest[1])
  if (cmd === "done") return done(root, rest[1], args.includes("--undo"))
  recordFlow(root, paths(root).out) // out 끼리 비교 — 기록이 없으면 처음 상태를 적는다
  if (cmd === "list") return console.log(listFlow(root))
  console.log(`시안 페이지: ${buildFlow(root)}`)
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    console.error(e.message)
    process.exit(1)
  }
}
