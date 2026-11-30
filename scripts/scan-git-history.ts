import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

interface Finding {
  commit: string;
  path: string;
  reason: string;
}

const FORBIDDEN_PATH_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'AI Studio internal artifact', regex: /(?:^|\/)\.aistudio(?:\/|$)/i },
  { label: 'Walkthrough / plan artifact', regex: /(?:walkthrough|implementation_plan|chat_history|system_instruction|paste_)/i },
  { label: 'Prompt dump file', regex: /prompt/i },
  { label: 'Private key / keystore file', regex: /(?:^|\/)(?:id_(?:rsa|ed25519|ecdsa|dsa)|.*\.(?:pem|key|p12|pfx|jks|keystore))(?:\..*)?$/i },
  { label: 'Secret env / dev.vars file', regex: /(?:^|\/)(?:\.env(?!\.example$)(?:\..*)?|\.dev\.vars(?:\..*)?)$/i },
  { label: 'Database dump / SQLite file', regex: /\.(?:db|sqlite|sqlite3|db-wal|db-shm|sql\.bak)$/i },
  { label: 'Credential JSON file', regex: /(?:^|\/)(?:credentials\.json|.*service[-_]?account.*\.json)$/i },
];

const SECRET_CONTENT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Private key block', regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { label: 'OpenAI/Anthropic/Stripe-style secret prefix', regex: /\b(?:sk-live-|sk_live_|rk_live_|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,})\b/ },
  { label: 'AWS access key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'Cloudflare API token literal', regex: /\bcfat_[A-Za-z0-9_-]{20,}\b/ },
];

const IGNORED_TEST_PATHS = [
  /^tests\//,
  /^scripts\/scan-git-history\.ts$/,
];

function runGit(args: string[], cwd: string): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
}

function main(): void {
  const cwd = process.cwd();
  const gitDir = path.join(cwd, '.git');
  if (!fs.existsSync(gitDir)) {
    console.error('[scan-git-history] UNVERIFIED: .git directory does not exist in workspace; Git history scan could not be executed.');
    process.exit(2);
  }

  // Prefer gitleaks if installed in CI/developer workstation, then also enforce forbidden-path policy across all refs.
  const gitleaksCheck = spawnSync('gitleaks', ['--version'], { encoding: 'utf8' });
  if (gitleaksCheck.status === 0) {
    const gl = spawnSync('gitleaks', ['detect', '--source', cwd, '--log-opts=--all', '--no-banner'], {
      cwd,
      stdio: 'inherit',
    });
    if (gl.status !== 0) {
      console.error('[scan-git-history] gitleaks detected potential secrets in Git history.');
      process.exit(1);
    }
  }

  const commitsRaw = runGit(['rev-list', '--all'], cwd).trim();
  const commits = commitsRaw ? commitsRaw.split(/\r?\n/).filter(Boolean) : [];
  const findings: Finding[] = [];
  const seenObjectIds = new Set<string>();

  for (const commit of commits) {
    const treeOut = runGit(['ls-tree', '-r', commit], cwd);
    for (const line of treeOut.split(/\r?\n/)) {
      if (!line) continue;
      const tabIdx = line.indexOf('\t');
      if (tabIdx === -1) continue;
      const metaParts = line.slice(0, tabIdx).split(/\s+/);
      const blobSha = metaParts[2];
      const filePath = line.slice(tabIdx + 1);

      for (const fp of FORBIDDEN_PATH_PATTERNS) {
        if (fp.regex.test(filePath)) {
          findings.push({ commit: commit.slice(0, 12), path: filePath, reason: fp.label });
        }
      }

      if (!blobSha || seenObjectIds.has(blobSha)) continue;
      seenObjectIds.add(blobSha);

      if (IGNORED_TEST_PATHS.some((re) => re.test(filePath))) {
        continue;
      }

      try {
        const content = runGit(['cat-file', '-p', blobSha], cwd);
        if (content.includes('\0')) continue; // skip binary blobs
        for (const sp of SECRET_CONTENT_PATTERNS) {
          if (sp.regex.test(content)) {
            findings.push({ commit: commit.slice(0, 12), path: filePath, reason: sp.label });
          }
        }
      } catch {
        // Ignore unreadable object
      }
    }
  }

  if (findings.length > 0) {
    console.error(`[scan-git-history] FAILED: ${findings.length} finding(s) detected across ${commits.length} commit(s):`);
    for (const f of findings.slice(0, 50)) {
      console.error(`  - ${f.commit} ${f.path}: ${f.reason}`);
    }
    console.error('[scan-git-history] Rotate exposed credentials immediately before rewriting history.');
    process.exit(1);
  }

  console.log(`[scan-git-history] PASSED: scanned ${commits.length} commit(s) and ${seenObjectIds.size} unique object(s) across all branches/tags.`);
}

main();
