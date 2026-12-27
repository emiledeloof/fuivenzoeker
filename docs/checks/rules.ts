import assert from "node:assert/strict";
import { test } from "node:test";
import { plan } from "../src/lib/capacity.ts";
import { asEnvFile, asSecret, check, newSecret, values, type Answers } from "../src/lib/env.ts";
import { sees } from "../src/lib/privacy.ts";
import { actions, refusal, type Role, type State } from "../src/lib/roles.ts";
import { claim, giveBack, left, scan, scanned, start, total } from "../src/lib/ticket-sim.ts";

test("roles: who may do what, and when", () => {
  const may = (what: string, role: Role, state: State) =>
    refusal(actions.find((action) => action.what.en === what)!, role, state) === null;
  assert.ok(may("Publish this party", "editor", "draft"));
  assert.ok(!may("Publish this party", "admin", "waiting"));
  assert.ok(!may("Publish this party", "scanner", "draft"));
  assert.ok(may("Cancel this party", "admin", "published"));
  assert.ok(!may("Cancel this party", "editor", "published"));
  assert.ok(!may("Cancel this party", "admin", "past"));
  assert.ok(may("Scan tickets and look up guests by name", "scanner", "past"));
  assert.ok(!may("Scan tickets and look up guests by name", "admin", "draft"));
  assert.ok(!may("See and download the full guest list", "editor", "published"));
  assert.ok(actions.every((action) => refusal(action, "none", "published")));
});

test("privacy: a stranger sees only the username of a private profile", () => {
  assert.ok(sees("stranger", false, "username") && !sees("stranger", false, "name") && !sees("stranger", false, "photo"));
  assert.ok(sees("stranger", true, "name") && !sees("stranger", true, "going"));
  assert.ok(sees("friend", false, "photo") && sees("friend", false, "going"));
  assert.ok(sees("door", false, "name") && !sees("door", false, "photo"));
  assert.ok(!sees("blocked", true, "username"));
});

test("tickets: from claim to scan", () => {
  const sim = start();
  assert.equal(claim(sim, "you"), "claimed");
  assert.equal(claim(sim, "you"), "claimed");
  assert.equal(claim(sim, "you"), "maximum");
  assert.equal(claim(sim, "other"), "claimed");
  assert.equal(claim(sim, "other"), "sold_out");
  assert.ok(giveBack(sim, 1) && !giveBack(sim, 1));
  assert.equal(left(sim), 1);
  assert.equal(scan(sim, 1, "21:00"), "cancelled");
  assert.equal(scan(sim, 2, "21:00"), "valid");
  assert.equal(scan(sim, 2, "21:05"), "already");
  assert.equal(sim.tickets[1].scannedAt, "21:00");
  assert.ok(!giveBack(sim, 2));
  assert.deepEqual([scanned(sim), total(sim)], [1, 2]);
  sim.cancelled = true;
  assert.equal(scan(sim, 3, "21:10"), "no_access");
  assert.equal(claim(sim, "you"), "closed");
});

const answers: Answers = {
  url: "https://parties.example.org",
  dbHost: "db.example.org",
  dbPort: "5432",
  dbName: "fuivenzoeker",
  dbUser: "fuivenzoeker",
  dbPassword: `a@b:c/d?e#f$g"h'i %`,
  smtpHost: "smtp.example.org",
  smtpPort: "587",
  smtpUser: "mail@example.org",
  smtpPassword: "p#w",
  mailName: "Fuivenzoeker",
  mailAddress: "noreply@example.org",
  secret: newSecret(),
};

test("env: awkward passwords survive, and nothing needs quotes", () => {
  assert.deepEqual(check(answers), {});
  const all = values(answers);
  assert.equal(decodeURIComponent(new URL(all.DATABASE_URL).password), answers.dbPassword);
  assert.equal(decodeURIComponent(new URL(all.SMTP_URL).username), answers.smtpUser);
  assert.doesNotMatch(asEnvFile(all), /["'$#\\]/);
  assert.equal(JSON.parse(asSecret(all).match(/DATABASE_URL: (.*)/)![1]), all.DATABASE_URL);
  assert.equal(values({ ...answers, smtpUser: "", smtpPort: "465" }).SMTP_URL, "smtps://smtp.example.org:465");
});

test("env: mistakes are pointed out", () => {
  for (const url of ["", "http://x.example.org", "https://x.example.org/app", "x.example.org", "https://a$b.example.org"]) {
    assert.ok(check({ ...answers, url }).url, url);
  }
  assert.ok(check({ ...answers, mailName: 'A "quoted" name' }).mailName);
  assert.ok(check({ ...answers, dbHost: "postgres://db" }).dbHost);
  assert.ok(check({ ...answers, secret: "short" }).secret);
  assert.ok(check({ ...answers, smtpPort: "99999" }).smtpPort);
});

test("capacity: an update needs room for twice the instances", () => {
  const input = { instances: 3, maxConnections: 100, otherConnections: 10, ticketHolders: 600, secondsPerMail: 0.5, preStop: 5 };
  assert.deepEqual(plan(input), { free: 90, normal: 30, update: 60, fits: true, mostInstances: 4, mails: 300, grace: 335 });
  assert.ok(!plan({ ...input, instances: 5 }).fits);
  assert.equal(plan({ ...input, ticketHolders: 0 }).grace, 120);
});
