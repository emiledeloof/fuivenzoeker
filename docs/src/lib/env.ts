export type Answers = {
  url: string;
  dbHost: string;
  dbPort: string;
  dbName: string;
  dbUser: string;
  dbPassword: string;
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPassword: string;
  mailName: string;
  mailAddress: string;
  secret: string;
};

export type Problems = Partial<Record<keyof Answers, string>>;

/** What each variable is for. The names are checked against .env.example. */
export const variables = {
  DATABASE_URL: "Connection string of the Postgres database. Percent-encode special characters in the user name and password.",
  BETTER_AUTH_URL: "Public address of the site, starting with https:// and without a slash at the end. The links in mails are built from it.",
  BETTER_AUTH_SECRET: "Signs the sessions and the links in account mails. At least 32 random characters, the same for every instance. Changing it signs everyone out.",
  SMTP_URL: "Mail server. smtps:// encrypts from the start (usually port 465); smtp:// switches to encryption when the server offers it (usually port 587).",
  MAIL_FROM: "Sender of every mail, as a name with an address.",
  UPLOAD_DIR: "Directory for photos, logos and posters. The image sets it to /data/uploads, so you can leave it out there. Mount a volume on it.",
};

/** 32 random bytes, like `openssl rand -base64 32`. */
export const newSecret = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));

const HOST = /^([a-z0-9]([a-z0-9_-]*[a-z0-9])?)(\.[a-z0-9]([a-z0-9_-]*[a-z0-9])?)*$/i;
const isPort = (value: string) => /^\d{1,5}$/.test(value) && Number(value) >= 1 && Number(value) <= 65535;

export function check(a: Answers): Problems {
  const problems: Problems = {};
  const url = URL.canParse(a.url) ? new URL(a.url) : null;
  if (!url || url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.username || !HOST.test(url.hostname)) {
    problems.url = "Enter only https:// and the domain, for example https://parties.example.org";
  }
  for (const key of ["dbHost", "smtpHost"] as const) {
    if (!HOST.test(a[key])) problems[key] = "Enter a host name, without a scheme or a port.";
  }
  for (const key of ["dbPort", "smtpPort"] as const) {
    if (!isPort(a[key])) problems[key] = "Enter a port between 1 and 65535.";
  }
  for (const key of ["dbName", "dbUser", "dbPassword"] as const) {
    if (!a[key]) problems[key] = "Fill this in.";
  }
  if (a.smtpPassword && !a.smtpUser) problems.smtpUser = "A password needs a user name.";
  // Quotes, dollars and hashes mean something else to every program that reads a .env file.
  if (!/^[\p{L}\d][\p{L}\d .-]*$/u.test(a.mailName)) problems.mailName = "Use only letters, digits, spaces, dots and hyphens.";
  if (!/^[\w.+-]+@[a-z\d-]+(\.[a-z\d-]+)+$/i.test(a.mailAddress)) problems.mailAddress = "Enter an email address.";
  if (a.secret.length < 32 || !/^[\w+/=-]+$/.test(a.secret)) problems.secret = "Use at least 32 letters, digits or + / = _ -";
  return problems;
}

export function values(a: Answers): Record<keyof typeof variables, string> {
  const encode = (text: string) => encodeURIComponent(text).replaceAll("'", "%27");
  const login = a.smtpUser ? `${encode(a.smtpUser)}:${encode(a.smtpPassword)}@` : "";
  return {
    DATABASE_URL: `postgres://${encode(a.dbUser)}:${encode(a.dbPassword)}@${a.dbHost}:${a.dbPort}/${encode(a.dbName)}`,
    BETTER_AUTH_URL: new URL(a.url).origin,
    BETTER_AUTH_SECRET: a.secret,
    SMTP_URL: `${a.smtpPort === "465" ? "smtps" : "smtp"}://${login}${a.smtpHost}:${a.smtpPort}`,
    MAIL_FROM: `${a.mailName.trim()} <${a.mailAddress}>`,
    UPLOAD_DIR: "/data/uploads",
  };
}

/** No quotes: `docker run --env-file` would make them part of the value. */
export const asEnvFile = (all: Record<string, string>) =>
  Object.entries(all).map(([name, value]) => `${name}=${value}\n`).join("");

/** JSON strings are valid YAML. */
export const asSecret = (all: Record<string, string>) =>
  `apiVersion: v1\nkind: Secret\nmetadata:\n  name: fuivenzoeker\nstringData:\n` +
  Object.entries(all).map(([name, value]) => `  ${name}: ${JSON.stringify(value)}\n`).join("");
