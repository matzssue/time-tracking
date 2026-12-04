import { execFileSync } from "node:child_process";
import path from "node:path";

const MIGRATIONS_DIRECTORY = "apps/api/drizzle/";

function readStdin() {
  return new Promise((resolve) => {
    let input = "";
    process.stdin.on("data", (chunk) => (input += chunk));
    process.stdin.on("end", () => resolve(input));
  });
}

function isCommitted(relativePath, projectDirectory) {
  try {
    execFileSync("git", ["-C", projectDirectory, "cat-file", "-e", `HEAD:${relativePath}`], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

const event = JSON.parse(await readStdin());
const filePath = event.tool_input?.file_path;
const projectDirectory = process.env.CLAUDE_PROJECT_DIR ?? event.cwd ?? process.cwd();
const workingDirectory = event.cwd ?? projectDirectory;

if (typeof filePath === "string") {
  const absolutePath = path.resolve(workingDirectory, filePath);
  const relativePath = path.relative(projectDirectory, absolutePath).split(path.sep).join("/");

  if (
    relativePath.startsWith(MIGRATIONS_DIRECTORY) &&
    isCommitted(relativePath, projectDirectory)
  ) {
    process.stderr.write(
      `${relativePath} is already committed. Committed migrations are never edited. Create a new migration with pnpm db:generate.\n`,
    );
    process.exit(2);
  }
}
