const username = "KaioAmim";
const displayName = "Kaio Amim";
const token = process.env.METRICS_TOKEN;

if (!token) throw new Error("A secret METRICS_TOKEN precisa estar configurada.");

const now = new Date();
const year = now.getUTCFullYear();
const from = `${year}-01-01T00:00:00Z`;
const to = now.toISOString();

const query = `
  query ProfileCards($after: String, $from: DateTime!, $to: DateTime!) {
    user(login: "${username}") {
      repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        pageInfo { hasNextPage endCursor }
        nodes {
          stargazerCount
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name color } }
          }
        }
      }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        totalPullRequestReviewContributions
        totalRepositoriesWithContributedCommits
      }
      followers { totalCount }
    }
  }
`;

async function fetchPage(after = null) {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "KaioAmim-profile-readme",
    },
    body: JSON.stringify({ query, variables: { after, from, to } }),
  });
  const payload = await response.json();
  if (!response.ok || payload.errors?.length) {
    throw new Error(`GitHub GraphQL falhou: ${payload.errors?.[0]?.message ?? response.statusText}`);
  }
  if (!payload.data?.user) throw new Error(`Usuário ${username} não encontrado.`);
  return payload.data.user;
}

const repositories = [];
let contributions;
let userFollowers = 0;
let cursor = null;
do {
  const user = await fetchPage(cursor);
  repositories.push(...user.repositories.nodes);
  contributions = user.contributionsCollection;
  userFollowers = user.followers.totalCount;
  cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (cursor);

const stars = repositories.reduce((sum, repository) => sum + repository.stargazerCount, 0);
const languageTotals = new Map();
for (const repository of repositories) {
  for (const { size, node } of repository.languages.edges) {
    const current = languageTotals.get(node.name) ?? { size: 0, color: node.color ?? "#8b949e" };
    current.size += size;
    languageTotals.set(node.name, current);
  }
}
const languages = [...languageTotals.entries()]
  .map(([name, stats]) => ({ name, ...stats }))
  .sort((a, b) => b.size - a.size)
  .slice(0, 8);

const colors = {
  background: "#141321",
  border: "#e4e2e2",
  pink: "#fe428e",
  cyan: "#a9fef7",
  yellow: "#f1e05a",
  muted: "#8b949e",
};
const escapeXml = (value) => String(value).replace(/[&<>\"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
}[char]));
const number = (value) => Number(value).toLocaleString("en-US");
const cardStart = (width, height) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="8" fill="${colors.background}" stroke="${colors.border}" stroke-width="1.5"/>`;
const title = (text, x, y, size = 20) => `<text x="${x}" y="${y}" fill="${colors.pink}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="600">${escapeXml(text)}</text>`;

const stats = [
  ["star", "Total Stars Earned:", stars],
  ["clock", `Total Commits (${year}):`, contributions.totalCommitContributions],
  ["branch", "Total PRs:", contributions.totalPullRequestContributions],
  ["issue", "Total Issues:", contributions.totalIssueContributions],
  ["repo", "Contributed to:", contributions.totalRepositoriesWithContributedCommits],
];
const iconSvg = (name, x, y) => {
  const paths = {
    star: '<path d="m9 1.7 2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L1.8 6.9l5-.7L9 1.7Z"/>',
    clock: '<circle cx="9" cy="9" r="7"/><path d="M9 4.5V9l3.2 2"/>',
    branch: '<circle cx="5" cy="3" r="1.5"/><circle cx="5" cy="15" r="1.5"/><circle cx="13" cy="6" r="1.5"/><path d="M5 4.5v9M13 7.5a4 4 0 0 1-4 4H6.5"/>',
    issue: '<circle cx="9" cy="9" r="7"/><path d="M9 5v4.5M9 12.5v.1"/>',
    repo: '<rect x="3" y="2" width="12" height="14" rx="1.5"/><path d="M6 5h6M6 8h6M6 11h4"/>',
  };
  return `<svg x="${x}" y="${y - 17}" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="${colors.yellow}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
};
const statRows = stats.map(([icon, label, value], index) => {
  const y = 68 + index * 27;
  return `${iconSvg(icon, 25, y)}<text x="49" y="${y}" fill="${colors.cyan}" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700">${escapeXml(label)}</text><text x="${label.length > 19 ? 242 : 178}" y="${y}" fill="${colors.cyan}" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700">${number(value)}</text>`;
}).join("");

const exponentialCdf = (value) => 1 - 2 ** -value;
const logNormalCdf = (value) => value / (1 + value);
const rankPercentile = 100 * (1 - (
  2 * exponentialCdf(contributions.totalCommitContributions / 250) +
  3 * exponentialCdf(contributions.totalPullRequestContributions / 50) +
  exponentialCdf(contributions.totalIssueContributions / 25) +
  exponentialCdf(contributions.totalPullRequestReviewContributions / 2) +
  4 * logNormalCdf(stars / 50) +
  logNormalCdf(userFollowers / 10)
) / 12);
const rankLevels = ["S", "A+", "A", "A-", "B+", "B", "B-", "C+", "C"];
const rankThresholds = [1, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100];
const rankIndex = rankThresholds.findIndex((threshold) => rankPercentile <= threshold);
const rank = rankLevels[rankIndex < 0 ? rankLevels.length - 1 : rankIndex];
const ringProgress = Math.max(0, Math.min(100, 100 - rankPercentile));
const statsSvg = `${cardStart(480, 194)}${title(`${displayName}'s GitHub Stats`, 24, 31)}${statRows}<circle cx="397" cy="111" r="34" fill="none" stroke="#392238" stroke-width="7"/><circle cx="397" cy="111" r="34" fill="none" stroke="${colors.pink}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(ringProgress * 2.14).toFixed(2)} 214" transform="rotate(-90 397 111)"/><text x="397" y="118" fill="${colors.cyan}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="23" font-weight="700">${rank}</text></svg>`;

const languageSize = languages.reduce((sum, language) => sum + language.size, 0) || 1;
const barX = 24;
const barY = 57;
const barWidth = 302;
let barCursor = barX;
const languageBar = languages.map((language) => {
  const width = (language.size / languageSize) * barWidth;
  const segment = `<rect x="${barCursor.toFixed(2)}" y="${barY}" width="${width.toFixed(2)}" height="7" fill="${escapeXml(language.color)}"/>`;
  barCursor += width;
  return segment;
}).join("");
const languageRows = languages.map((language, index) => {
  const column = index < 4 ? 0 : 1;
  const row = index % 4;
  const x = 25 + column * 158;
  const y = 87 + row * 19;
  const percentage = ((language.size / languageSize) * 100).toFixed(2);
  return `<circle cx="${x + 4}" cy="${y - 4}" r="4" fill="${escapeXml(language.color)}"/><text x="${x + 15}" y="${y}" fill="${colors.cyan}" font-family="Arial, Helvetica, sans-serif" font-size="11">${escapeXml(language.name)}</text><text x="${x + 138}" y="${y}" fill="${colors.muted}" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="10">${percentage}%</text>`;
}).join("");
const languagesSvg = `${cardStart(350, 164)}${title("Most Used Languages", 24, 30, 18)}<clipPath id="bar-clip"><rect x="24" y="57" width="302" height="7" rx="3.5"/></clipPath><g clip-path="url(#bar-clip)">${languageBar}</g>${languageRows}</svg>`;

await import("node:fs/promises").then(async ({ mkdir, writeFile }) => {
  await mkdir("assets", { recursive: true });
  await Promise.all([
    writeFile("assets/github-stats.svg", statsSvg),
    writeFile("assets/github-languages.svg", languagesSvg),
  ]);
});

console.log(`Cartões atualizados: ${repositories.length} repositórios, ${languages.length} linguagens, dados de ${year}.`);
