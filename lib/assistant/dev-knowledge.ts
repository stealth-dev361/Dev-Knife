/**
 * Offline developer knowledge base.
 *
 * Curated, hand-written answers to the coding questions developers ask most
 * often — git, HTTP, regex, shell, CSS, JS/TS, networking. These need no model
 * and no network: they work in every browser, instantly and correctly, which
 * is exactly what a small in-browser LLM can't guarantee.
 *
 * They are checked *after* the real tool actions and the meta/knowledge
 * actions (see intent.ts), so a genuine "generate a password" still runs the
 * tool and "how many tools" still answers the meta question. When the optional
 * Gemini layer is enabled, anything not covered here falls through to a free-form
 * model answer (see engine.ts `answerWithLlm`).
 */
import type { ActionResult, AssistantAction, ResultBlock } from "@/lib/assistant/actions";

interface Entry {
  id: string;
  label: string;
  /** All regexes are tested against the lower-cased, trimmed message. */
  test: RegExp;
  title: string;
  blocks: ResultBlock[];
  note?: string;
}

const text = (value: string): ResultBlock => ({ type: "text", text: value });
const code = (snippet: string, label?: string): ResultBlock => ({ type: "code", code: snippet, label });
const list = (items: string[]): ResultBlock => ({ type: "list", items });

const ENTRIES: Entry[] = [
  /* ------------------------------- git ------------------------------- */
  {
    id: "dk-git-undo",
    label: "Undo a commit",
    test: /\b(undo|revert|cancel|annuler).{0,24}(last |latest |previous |my )?(commit|commits)\b|\bgit\b.{0,16}\bundo\b/,
    title: "Undo the last commit",
    blocks: [
      text("Keep the changes staged (most common — you just want to redo the commit):"),
      code("git reset --soft HEAD~1", "keep changes staged"),
      text("Keep the changes but unstage them:"),
      code("git reset --mixed HEAD~1   # or just: git reset HEAD~1", "keep changes, unstaged"),
      text("Throw the changes away entirely (destructive):"),
      code("git reset --hard HEAD~1", "discard changes"),
      text("Already pushed? Prefer a revert — it's safe on shared branches:"),
      code("git revert HEAD", "new commit that undoes it"),
    ],
  },
  {
    id: "dk-git-discard",
    label: "Discard changes",
    test: /\b(discard|throw away|reset|undo|revert|annuler|jeter).{0,24}(local |uncommitted |working |my )?(changes?|edits?|modifications?)\b|\bgit\b.{0,12}\bdiscard\b/,
    title: "Discard uncommitted changes",
    blocks: [
      text("One tracked file:"),
      code("git restore path/to/file      # modern\ngit checkout -- path/to/file  # older git", "revert a file"),
      text("Everything (tracked), plus remove new untracked files:"),
      code("git restore .\ngit clean -fd   # deletes untracked files & dirs — careful", "wipe working tree"),
    ],
  },
  {
    id: "dk-git-branch",
    label: "Branches",
    test: /\b(create|make|new|switch|change|rename|delete).{0,16}\bbranch(es)?\b|\bgit branch\b|\bgit checkout\b|\bgit switch\b/,
    title: "Git branches",
    blocks: [
      code(
        "git switch -c feature/x     # create + switch (modern)\n" +
          "git checkout -b feature/x   # same, older syntax\n" +
          "git switch main             # switch to existing branch\n" +
          "git branch -m old new       # rename\n" +
          "git branch -d feature/x     # delete (merged)\n" +
          "git push -u origin feature/x  # publish + track",
        "branch commands",
      ),
    ],
  },
  {
    id: "dk-git-stash",
    label: "Stash",
    test: /\bgit stash\b|\bstash\b.{0,16}(changes?|work)|put .{0,12}(changes?) aside/,
    title: "Git stash",
    blocks: [
      code(
        "git stash            # shelve current changes\n" +
          "git stash -u         # include untracked files\n" +
          "git stash list       # see stashes\n" +
          "git stash pop        # re-apply + drop the latest\n" +
          "git stash apply      # re-apply, keep it in the list",
        "stash commands",
      ),
    ],
  },

  /* ------------------------------- http ------------------------------- */
  {
    id: "dk-http-status",
    label: "HTTP status codes",
    test: /\bhttp\b.{0,16}(status|code|error)|status cod|\b(401|403|404|500|502|301|302|429)\b|\bwhat is a? ?\d{3}\b/,
    title: "HTTP status codes",
    blocks: [
      list([
        "2xx success — 200 OK, 201 Created, 204 No Content",
        "3xx redirect — 301 Moved Permanently, 302 Found, 304 Not Modified",
        "4xx client error — 400 Bad Request, 401 Unauthorized (not logged in), 403 Forbidden (logged in, not allowed), 404 Not Found, 409 Conflict, 422 Unprocessable, 429 Too Many Requests",
        "5xx server error — 500 Internal, 502 Bad Gateway, 503 Unavailable, 504 Gateway Timeout",
      ]),
      text("401 vs 403: 401 means “who are you?” (authenticate), 403 means “I know who you are, you still can't.”"),
    ],
  },

  /* ------------------------------- regex ------------------------------ */
  {
    id: "dk-regex",
    label: "Regex cheatsheet",
    test: /\bregex\b|\bregexp?\b|regular expression/,
    title: "Regex quick reference",
    blocks: [
      list([
        "\\d digit · \\w word char · \\s whitespace · . any char",
        "^ start · $ end · \\b word boundary",
        "* 0+ · + 1+ · ? 0-1 · {2,5} range · ? after a quantifier = lazy",
        "[abc] set · [^abc] negated · (…) group · (?:…) non-capturing · a|b alt",
        "Flags: g global, i ignore-case, m multiline, s dotAll",
      ]),
      code(
        "// email-ish, capture the domain\n" +
          "const re = /([\\w.+-]+)@([\\w-]+\\.[\\w.-]+)/i;\n" +
          "\"a@b.com\".match(re)?.[2]; // \"b.com\"",
        "JS example",
      ),
      text("Test patterns interactively with the Regex Tester tool (⌘K → “regex”)."),
    ],
  },

  /* ------------------------------- shell ------------------------------ */
  {
    id: "dk-find-grep",
    label: "find / grep",
    test: /\b(find|search|grep)\b.{0,20}(files?|text|recursively|in (a )?(folder|directory))|how .{0,12}grep/,
    title: "Find files & search text (shell)",
    blocks: [
      code(
        "find . -name '*.ts'              # files by name\n" +
          "find . -type f -newermt '-1 day' # changed in last day\n" +
          "grep -rn 'TODO' src/             # recursive, with line numbers\n" +
          "grep -rli 'apikey' .             # files only, case-insensitive\n" +
          "rg 'pattern' src/                # ripgrep: faster, respects .gitignore",
        "bash",
      ),
    ],
  },
  {
    id: "dk-chmod",
    label: "chmod / permissions",
    test: /\bchmod\b|file permissions?|\b(755|644|777|600)\b|permission denied/,
    title: "Unix permissions (chmod)",
    blocks: [
      text("Three digits = owner, group, others. Each is read(4)+write(2)+execute(1)."),
      list([
        "755 = rwx r-x r-x — scripts, directories",
        "644 = rw- r-- r-- — normal files",
        "600 = rw- --- --- — private (SSH keys, secrets)",
        "+x  = make executable: chmod +x script.sh",
      ]),
      code("chmod 755 script.sh\nchmod -R 644 assets/   # recursive", "bash"),
    ],
  },
  {
    id: "dk-curl",
    label: "curl",
    test: /\bcurl\b|http request from (the )?(terminal|command line|cli)/,
    title: "curl requests",
    blocks: [
      code(
        "curl https://api.example.com/users\n\n" +
          "# POST JSON\n" +
          "curl -X POST https://api.example.com/users \\\n" +
          "  -H 'Content-Type: application/json' \\\n" +
          "  -d '{\"name\":\"Ada\"}'\n\n" +
          "# with a bearer token, follow redirects, show headers\n" +
          "curl -L -i -H 'Authorization: Bearer TOKEN' https://api.example.com/me",
        "bash",
      ),
    ],
  },
  {
    id: "dk-ssh-keygen",
    label: "SSH keys",
    test: /\bssh\b.{0,16}(key|keygen)|generate .{0,12}ssh|\bssh-keygen\b/,
    title: "Generate an SSH key",
    blocks: [
      code(
        "ssh-keygen -t ed25519 -C 'you@example.com'\n" +
          "# press enter for the default path (~/.ssh/id_ed25519)\n\n" +
          "cat ~/.ssh/id_ed25519.pub   # the public key to paste into GitHub/GitLab",
        "bash",
      ),
      text("Never share the private key (the file without .pub). Only the .pub goes to servers."),
    ],
  },

  /* ---------------------------- css / frontend ---------------------------- */
  {
    id: "dk-center-div",
    label: "Center a div",
    test: /center.{0,16}(a )?(div|element|box|content|item)|how .{0,12}center|centrer/,
    title: "Center an element with CSS",
    blocks: [
      text("Flexbox — centers a child both ways:"),
      code(".parent { display: flex; align-items: center; justify-content: center; }", "flexbox"),
      text("Grid — the shortest version:"),
      code(".parent { display: grid; place-items: center; }", "grid"),
      text("Just horizontally, for a block with a width:"),
      code(".child { margin-inline: auto; }", "margin auto"),
    ],
  },

  /* ------------------------------- js / ts ------------------------------- */
  {
    id: "dk-dedupe",
    label: "Dedupe array",
    test: /\b(dedup|deduplicate|remove duplicates?|unique (values?|items?|elements?))\b/,
    title: "Remove duplicates from an array (JS)",
    blocks: [
      code(
        "const unique = [...new Set(arr)];\n\n" +
          "// by a key, keeping the first seen\n" +
          "const seen = new Set();\n" +
          "const byKey = arr.filter(x => !seen.has(x.id) && seen.add(x.id));",
        "javascript",
      ),
    ],
  },
  {
    id: "dk-copy",
    label: "Copy an object/array",
    test: /\b(deep|shallow)?\s*(copy|clone)\b.{0,16}(object|array|obj)|\bclone\b.{0,12}(object|array)/,
    title: "Copy objects & arrays (JS)",
    blocks: [
      code(
        "const shallow = { ...obj };     // or [...arr]\n" +
          "const deep = structuredClone(obj); // modern, handles nested + Dates/Maps\n" +
          "const deepJson = JSON.parse(JSON.stringify(obj)); // loses Dates/functions",
        "javascript",
      ),
    ],
  },
  {
    id: "dk-async",
    label: "async / await",
    test: /\basync\b.{0,8}\bawait\b|\bawait\b.{0,16}(example|work|fetch)|promise.{0,12}(example|chain)|how .{0,12}fetch\b/,
    title: "async / await + fetch",
    blocks: [
      code(
        "async function getUser(id) {\n" +
          "  try {\n" +
          "    const res = await fetch(`/api/users/${id}`);\n" +
          "    if (!res.ok) throw new Error(`HTTP ${res.status}`);\n" +
          "    return await res.json();\n" +
          "  } catch (err) {\n" +
          "    console.error('getUser failed', err);\n" +
          "    throw err;\n" +
          "  }\n" +
          "}\n\n" +
          "// run several in parallel\n" +
          "const [a, b] = await Promise.all([getUser(1), getUser(2)]);",
        "javascript",
      ),
    ],
  },
  {
    id: "dk-debounce",
    label: "Debounce",
    test: /\bdebounce\b|\bthrottle\b/,
    title: "Debounce a function (JS/TS)",
    blocks: [
      code(
        "function debounce<A extends unknown[]>(fn: (...a: A) => void, ms = 300) {\n" +
          "  let t: ReturnType<typeof setTimeout>;\n" +
          "  return (...args: A) => {\n" +
          "    clearTimeout(t);\n" +
          "    t = setTimeout(() => fn(...args), ms);\n" +
          "  };\n" +
          "}",
        "typescript",
      ),
      text("Throttle instead runs at most once per interval; debounce waits for a pause."),
    ],
  },
  {
    id: "dk-type-interface",
    label: "type vs interface",
    test: /\btype\b.{0,12}\b(vs|versus|or|ou)\b.{0,12}\binterface\b|\binterface\b.{0,12}\b(vs|versus|or|ou)\b.{0,12}\btype\b|difference.{0,16}(type|interface)/,
    title: "TypeScript: type vs interface",
    blocks: [
      list([
        "interface — object shapes; can be re-opened (declaration merging) and extended; best for public APIs/props",
        "type — anything: unions, tuples, primitives, mapped/conditional types; can't be merged",
        "Rule of thumb: interface for object shapes, type when you need unions or composition",
      ]),
      code("interface Props { id: string }\ntype Status = 'idle' | 'loading' | 'done';", "typescript"),
    ],
  },

  /* ------------------------------- tooling ------------------------------- */
  {
    id: "dk-npm",
    label: "npm basics",
    test: /\bnpm\b|\bpnpm\b|\byarn\b.{0,16}(install|add|run)|install .{0,12}(package|dependency|dependencies)/,
    title: "npm / pnpm / yarn basics",
    blocks: [
      code(
        "npm install            # install everything in package.json\n" +
          "npm install axios      # add a dependency\n" +
          "npm install -D vitest  # add a dev dependency\n" +
          "npm run build          # run a script from package.json\n" +
          "npx <tool>             # run a package without installing it\n\n" +
          "# pnpm: pnpm add axios · yarn: yarn add axios",
        "bash",
      ),
    ],
  },
  {
    id: "dk-gitignore",
    label: ".gitignore (Node)",
    test: /\bgitignore\b|ignore .{0,12}(node_modules|files? in git)/,
    title: "A sensible Node .gitignore",
    blocks: [
      code(
        "node_modules/\n.env\n.env.local\ndist/\nbuild/\n.next/\ncoverage/\n*.log\n.DS_Store",
        ".gitignore",
      ),
      text("Already committed something you want ignored? Add it here, then: git rm -r --cached <path>"),
    ],
  },
];

export const DEV_KNOWLEDGE: AssistantAction[] = ENTRIES.map((e) => ({
  id: e.id,
  label: e.label,
  toolSlug: "",
  description: e.title,
  params: [],
  match(input: string) {
    return e.test.test(input.trim().toLowerCase()) ? {} : null;
  },
  run(): ActionResult {
    return { title: e.title, blocks: e.blocks, note: e.note };
  },
}));

export const DEV_KNOWLEDGE_IDS = DEV_KNOWLEDGE.map((a) => a.id);
