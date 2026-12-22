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
        totalRepositoriesWithContributedCommits
      }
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
let cursor = null;
do {
  const user = await fetchPage(cursor);
  repositories.push(...user.repositories.nodes);
  contributions = user.contributionsCollection;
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
  ["☆", "Total Stars Earned:", stars],
  ["◷", `Total Commits (${year}):`, contributions.totalCommitContributions],
  ["⑂", "Total PRs:", contributions.totalPullRequestContributions],
  ["ⓘ", "Total Issues:", contributions.totalIssueContributions],
  ["▣", "Contributed to:", contributions.totalRepositoriesWithContributedCommits],
];
const statRows = stats.map(([icon, label, value], index) => {
  const y = 68 + index * 27;
  return `<text x="24" y="${y}" fill="${colors.yellow}" font-family="Arial, Helvetica, sans-serif" font-size="19">${icon}</text><text x="49" y="${y}" fill="${colors.cyan}" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700">${escapeXml(label)}</text><text x="${label.length > 19 ? 242 : 178}" y="${y}" fill="${colors.cyan}" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700">${number(value)}</text>`;
}).join("");

const rankScore = stars + contributions.totalCommitContributions * 0.5 + contributions.totalPullRequestContributions * 3 + contributions.totalIssueContributions + contributions.totalRepositoriesWithContributedCommits * 0.5;
const rank = rankScore >= 100 ? "A+" : rankScore >= 60 ? "A" : rankScore >= 30 ? "B+" : rankScore >= 15 ? "B" : "C";
const statsSvg = `${cardStart(480, 194)}${title(`${displayName}'s GitHub Stats`, 24, 31)}${statRows}<circle cx="397" cy="111" r="34" fill="none" stroke="#392238" stroke-width="7"/><circle cx="397" cy="111" r="34" fill="none" stroke="${colors.pink}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${Math.max(15, Math.min(205, rankScore * 1.4))} 214" transform="rotate(-90 397 111)"/><text x="397" y="118" fill="${colors.cyan}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="23" font-weight="700">${rank}</text></svg>`;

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
