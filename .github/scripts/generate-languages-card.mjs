const username = "KaioAmim";
const token = process.env.PROFILE_TOKEN;

if (!token) throw new Error("O token do workflow não foi fornecido.");

const query = `
  query ProfileLanguages($after: String) {
    user(login: "${username}") {
      repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
        pageInfo { hasNextPage endCursor }
        nodes {
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges { size node { name color } }
          }
        }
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
    body: JSON.stringify({ query, variables: { after } }),
  });
  const payload = await response.json();
  if (!response.ok || payload.errors?.length) {
    throw new Error(`GitHub GraphQL falhou: ${payload.errors?.[0]?.message ?? response.statusText}`);
  }
  if (!payload.data?.user) throw new Error(`Usuário ${username} não encontrado.`);
  return payload.data.user;
}

const repositories = [];
let cursor = null;
do {
  const user = await fetchPage(cursor);
  repositories.push(...user.repositories.nodes);
  cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (cursor);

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
  muted: "#8b949e",
};
const escapeXml = (value) => String(value).replace(/[&<>\"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;",
}[char]));
const cardStart = (width, height) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img"><rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="8" fill="${colors.background}" stroke="${colors.border}" stroke-width="2.25"/>`;
const title = (text, x, y, size = 20) => `<text x="${x}" y="${y}" fill="${colors.pink}" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="600">${escapeXml(text)}</text>`;

const languageSize = languages.reduce((sum, language) => sum + language.size, 0) || 1;
const barWidth = 302;
let barCursor = 24;
const languageBar = languages.map((language) => {
  const width = (language.size / languageSize) * barWidth;
  const segment = `<rect x="${barCursor.toFixed(2)}" y="57" width="${width.toFixed(2)}" height="7" fill="${escapeXml(language.color)}"/>`;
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
  await writeFile("assets/github-languages.svg", languagesSvg);
});

console.log(`Cartão de linguagens atualizado: ${repositories.length} repositórios, ${languages.length} linguagens.`);
